import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {initializeState,materials} from '../engine/materials.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {parseReply} from '../engine/reply.mjs';
import {recallNarrativePassages} from '../engine/narrative-recall.mjs';
import {prepareReviewHistory,prepareReviewHistoryAsync} from '../engine/review-history.mjs';
import {sha256} from '../engine/common.mjs';
import {createRecallRanker} from '../engine/recall-ranking.mjs';
import {taskSlots,slotText} from '../tables/slots.js';
import {historySendFixture} from './fixtures/history-send.mjs';
import {prepareMatrixSheets} from '../tables/foundation/engine.js';
import {describeReviewForms,editReviewDocument} from '../engine/review-form-document.mjs';

test('narrative read distinguishes the bound protagonist, focus, minor and offstage characters and keeps write forms identical',()=>{
 const scope={world_ref:'world',session_ref:'chat',branch_ref:'main'};
 const e=new Runtime(initializeState(catalog,scope));
 const actors=[
  ['player','沈川','主控','主控详档'],
  ['focus','陆弥','在场焦点','因果详档'],
  ['minor','候船人','在场次要','次要人物计划'],
  ['absent','离场人','离场索引','未公开离场动机']
 ];
 e.newRecord('T_STATIC_PLACES',{name:'候船棚'},'shed');
 e.newRecord('T_DYN_SCENE_SPACE',{name:'候船',place_ref:'shed',weather:'薄雾'},'scene');
 for(const [id,name,focus_level,short_term_plans]of actors){
  e.newRecord('T_CHAR_DOSSIER',{name,public_identity:id==='minor'?'暂避风的旅人':name,short_term_plans},id);
  e.newRecord('T_SYS_ENTITIES',{name,kind:'character'},id);
  e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:id,focus_level,...(id==='focus'?{position:'木案旁'}:{})},'presence-'+id);
 }
 e.newRecord('T_CHAR_ANCHORS',{name:'敲木案',char_ref:'focus',actions:'焦点锚点证据'},'anchor');
 e.newRecord('T_DYN_ENTITY_STATE',{name:'当前状态',entity_id:'absent',inner_thought:'离场私密心声',thought_authorization:'用户曾允许'},'state');
 e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'已废弃物品'},'removed');
 const removed=Object.entries(e.rows('X_RECORD_META')).find(([,r])=>r.values.record_id==='removed');
 e.set(['X_RECORD_META',removed[0],'record_status',[]],'废弃');
 const slots=materials(e,{...scope,narrativeReading:true,playerBinding:{database:true,entityId:'player',dossierId:'player'}});
 assert.match(slots.tisya_material_player_archive,/主控详档/);
 assert.doesNotMatch(slots.tisya_material_player_archive,/公开身份：沈川/);
 assert.match(slots.tisya_material_character_archives,/因果详档[\s\S]*记忆锚点：[\s\S]*焦点锚点证据/);
 assert.match(slots.tisya_material_present_entities,/暂避风的旅人/);
 assert.equal(slots.tisya_material_cast_registry,'<CastRegistry>\n【Ch04】离场人（简介版）\n</CastRegistry>');
 assert.match(slots.tisya_material_current_state,/陆弥，木案旁。/);
 assert.doesNotMatch(slots.tisya_material_current_state,/在场站位与视听|焦点层级|场景：候船|沈川。|候船人。/);
 assert.doesNotMatch(Object.values(slots).join('\n'),/未公开离场动机|次要人物计划|离场私密心声|已废弃物品/);
 assert.match(slots.tisya_material_location_context,/^<SceneAndSpace>\n【Sc01】当前场景在候船棚。[\s\S]*薄雾/);
 assert.doesNotMatch(slots.tisya_material_location_context,/地点底档／已有|｜当前地点：/);
 assert.equal(slots.tisya_material_cell_prompts,materials(e,scope).tisya_material_cell_prompts);
});

test('the final model request receives narrative sentences and the event spine separately from the writable forms',async()=>{
 const e=new Runtime(initializeState(catalog));
 e.newRecord('T_STATIC_PLACES',{name:'候船棚'},'shed');
 e.newRecord('T_DYN_SCENE_SPACE',{name:'夜渡',place_ref:'shed',weather:'河面有雾'},'scene');
 e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'封信',category:'信件',shape:'信背写有青鹭三叩'},'letter');
 e.newRecord('T_SYS_ENTITIES',{instance_name:'陆弥',kind:'unclassified'},'keeper');
 e.newRecord('T_DYN_ENTITY_STATE',{name:'实时状态',entity_id:'keeper',location_ref:'shed',posture:'守着木案'},'state');
 e.newRecord('T_DYN_EVENTS',{short_code:'01',title:'送信索引',time_original_text:'入夜',spine_digest:'陆弥验封后收下了信。',full_process:'冗长过程仅留在归档底表'},'event');
 const fixture=await historySendFixture({initialState:e.data});
 const {accepted,payload}=await fixture.send();
 assert.equal(accepted,true);
 const messages=payload.messages.map(({content})=>content);
 const scene=messages.filter(text=>text.startsWith('<SceneAndSpace>\n'));
 const asset=messages.find(text=>text.startsWith('<AssetContext>\n'));
 const state=messages.find(text=>text.startsWith('<CurrentState>\n'));
 const history=messages.find(text=>text.startsWith('<history_record>\n'));
 const forms=messages.find(text=>text.startsWith('[CELL_PROMPTS]\n<cells>'));
 assert.equal(scene.length,1);
 assert.match(scene[0],/当前场景在候船棚。\n天气天象：河面有雾/);
 assert.match(asset,/封信（信件）。\n形态：信背写有青鹭三叩/);
 assert.match(state,/陆弥在候船棚，守着木案。/);
 assert.match(history,/^<history_record>\n\[ARCHIVED_RECORDS\]\n/);
 assert.match(history,/e01\[入夜\]：陆弥验封后收下了信。/);
 assert.doesNotMatch([scene[0],asset,state,history].join('\n'),/／已有：|unclassified|送信索引|冗长过程仅留在归档底表/);
 assert.match(forms,/@TABLE\(当前场景与时钟\)\n【sc】/);
});

test('colon forms confirm a custom unit once and expose it in the next model request',async()=>{
 const e=new Runtime(initializeState(catalog)),f=await historySendFixture({initialState:e.data});
 const forms=prepareMatrixSheets({state:e.data},{task:'main',operationId:'braced-template'});
 const section=(id,values)=>{const t=forms.catalog.templates.find(table=>table.id===id);return '【'+t.label+'／1】\n'+Object.entries(values).map(([key,value])=>t.fields.find(field=>field.key===key).row+'：'+value+' | P1').join('\n');};
 const dossier=forms.formSections.find(group=>group.tableId==='T_CHAR_DOSSIER').text;
 assert.match(dossier,/^3：角色对外显示名称（角色当前对外使用的名称/m);
 assert.match(dossier,/^4：角色真名（有来源支持的真名/m);
 assert.match(dossier,/只知晓姓氏时可暂存，后续有依据可补全或修正；真名不是身份键，修改不改变人物与关联/);
 assert.match(dossier,/^5：真名知情锁级（@ENUM\(知情锁级\)）$/m);
 assert.match(dossier,/^14：年龄原值（@AGE）$/m);
 const write=async(cells,readArchive=false)=>{
  const archive=readArchive?'<archive>'+section('T_DYN_EVENTS',{spine_digest:'沙桥来客以潮年记龄。'})+'</archive>':'<archive/>';
  f.ctx.chat.push({mes:'<reply><body>1 沙桥来客以潮年记龄。</body><cells>'+cells+'</cells>'+archive+'</reply>'});
  await f.host.sync();const d=await f.host.listTurnReviews();
  await f.host.confirmTurn({...d.reviews.findLast(row=>row.status==='pending'),contextKey:d.contextKey,expectedRevision:d.revision});
 };
 const first=section('T_CHAR_DOSSIER',{name:'沙桥来客',age_raw:'18 潮年'})+'\n'+section('M_UNITS',{label:'潮年',dimension:'time',narrative:'沙桥当地的记龄单位'});
 const editor=describeReviewForms(e.data,{cells:first}).cells,age=editor.groups[0].rows.find(row=>row.key==='age_raw');
 assert.equal(editReviewDocument(editor,{[age.start]:'19 潮年'}),first.replace('18 潮年','19 潮年'));
 await write(first,true);
 f.ctx.chat.push({is_user:true,mes:'继续核对另一位人物。'});
 const next=await f.send(),contract=next.payload.messages.find(msg=>msg.content.startsWith('[CELL_PROMPTS]\n<cells>')).content;
 assert(next.accepted);
 assert.match(contract,/单位表\n时间与年龄单位：[^\n]*潮年/);
 assert.equal((contract.match(/^知情锁级：L1，L2，L3$/gm)??[]).length,1);
 assert(contract.indexOf('单位表\n')<contract.indexOf('@TABLE(人物原点档案)\n【ch】'));
 await write(section('T_CHAR_DOSSIER',{name:'沙桥长者',age_raw:'60潮年'}));
 const {state} = await f.host.export(),units=Object.entries(state.tables.M_UNITS);
 assert.equal(units.length,1);assert.equal(units[0][1].values.label,'潮年');
 assert.deepEqual(Object.values(state.tables.M_QUANTITIES).filter(row=>row.values.unit_ref===units[0][0]).map(row=>row.values.value).sort(),[18,60]);
});

test('recall returns only the approved matching paragraph from a selected source outside the window',()=>{
 const scope={branch_ref:'main'};
 const e=new Runtime(initializeState(catalog,scope));
 const reply='<reply><body>1 青鹭三叩是暗号。\n\n2 青鹭三叩不是要展示的第二段私话。</body><cells/><archive/></reply>';
 const source={...parseReply(reply,'old',1),branch:'main'};
 const key='main/old@1';
 e.data.runtime.sources[key]=source;
 e.data.runtime.archive_queue.push({status:'formal',source_key:key});
 e.newRecord('T_DYN_EVENTS',{title:'交接',short_code:'07',timeline_domain:'渡口主线',time_original_text:'雪夜'},'event');
 e.record('T_DYN_EVENTS','event').metadata.archive_source={source_key:key,entry_id:'old',revision:1,body_sha256:source.body_sha256,paragraphs:['P1']};
 const history={window:{sourceIds:[]},recentSituation:{currentUser:{text:'青鹭三叩。当时说了什么？'}}};
 const message={id:'old',role:'assistant',floor:2,text:reply};
 const result=recallNarrativePassages(e.data,scope,history,[message]);
 assert.equal(result.split("若本轮问起旧事").length,2);
 assert.equal(result.split('\n')[1],'若本轮问起旧事，先在下文找到那个人当时的原话。正文第一次回答这个问题时，让知情人用自己的口气说清谁当时怎么说，原话中指向答案的物件和缘由一起保留。等这句话落地，再让旁人反驳、改口或开玩笑。原文没给的答案就留疑，别拿新细节补成旧证词。遵守各自的知情范围。');
 assert.match(result,/e07〈渡口主线〉\[雪夜\] 第 2 层 P1/);
 assert.match(result,/青鹭三叩是暗号/);
 assert.match(recallNarrativePassages(e.data,scope,{...history,recentSituation:{currentUser:{text:'雪夜那段当时说了什么？'}}},[message]),/^\[RECALLED_PASSAGES\]\n/);
 assert.doesNotMatch(result,/第二段|第 2 层 P2/);
 assert.equal(recallNarrativePassages(e.data,{branch_ref:'fork'},history,[message]),'');
 assert.equal(recallNarrativePassages(e.data,scope,{...history,window:{sourceIds:['old']}},[message]),'');
 assert.equal(recallNarrativePassages(e.data,scope,history,[{...message,hidden:true}]),'');
});

test('auxiliary slots preserve explicitly named external source and selected template once',()=>{
 const source='具名原始证据\n第二行';
 const slots=taskSlots('tableGenesis',{formContract:'tisya.simple-form/1',template:'所选引导',externalEvidence:[{name:'档案 A',text:source},{text:'无名资料'}]});
 assert.deepEqual(slots.evidence,[{name:'档案 A',text:source}]);
 assert.match(slotText('evidence',slots.evidence),/档案 A/);
 assert.equal(slots.genesis,'所选引导');
 assert.equal(slots.source.template,undefined);
});

test('history coverage and recall share one evidence index per snapshot without sharing review grants',async()=>{
 const e=new Runtime(initializeState(catalog,{branch_ref:'main'}));
 const reply='<reply><body>1 旧渡口的暗号。\n\n2 不可见的私话。\n\n3 末班船起航。</body><cells/><archive/></reply>';
 const key='main/old@1',selected='改写后的原文',source={...parseReply(reply,'old',1),branch:'main',host_message_sha256:sha256(reply)};
 e.data.runtime.sources[key]=source;
 e.data.runtime.archive_queue.push({status:'formal',source_key:key});
 const archives=['01','02','03'].map((id,i)=>{
  e.newRecord('T_DYN_EVENTS',{title:'交接',short_code:id,time_original_text:i?'雪夜':'白昼',lock_level:i===2?'L2':'L1'},id);
  const metadata=e.record('T_DYN_EVENTS',id).metadata;
  metadata.archive_source={source_key:key,entry_id:'old',revision:1,body_sha256:source.body_sha256,paragraphs:i===2?['P2']:['P3','P1','P3']};
  return {id,text:'归档'+id,metadata};
 });
 const messages=[{uid:'old',role:'assistant',text:selected},{uid:'head',role:'assistant',text:'灯亮。'},{uid:'now',role:'user',text:'雪夜发生了什么？'}];
 let scans=0,indexes=0,proofs=0;
 const fragments=source.fragments;
 Object.defineProperty(source,'fragments',{get(){indexes++;return fragments;}});
 const edit={uid:'old',reply,get sourceHash(){proofs++;return sha256(selected);}};
 const decisions=new Proxy({edit},{ownKeys(target){scans++;return Reflect.ownKeys(target);}});
 const bundle={state:e.data,turn_review:{decisions}};
 const read=fn=>fn(bundle,messages,'room',2,{archives:archives.slice(0,2)});
 const result=read(prepareReviewHistory);
 assert.deepEqual([scans,indexes],[1,1]);
 assert.deepEqual(result.archiveUnits[0].coverage.map(link=>link.quote),['旧渡口的暗号。','末班船起航。']);
 assert.deepEqual(result.recallTrace.picked.map(hit=>hit.number),[1,3]);
 assert.match(result.memoryExcerpt,/e02\[雪夜\]/);
 assert.doesNotMatch(result.memoryExcerpt,/不可见|e01|e03/);
 assert.deepEqual(await read(prepareReviewHistoryAsync),result);
 assert.deepEqual([scans,indexes],[2,2]);
 assert.equal(proofs,4,'one coverage test and one recall proof per projection');
 // The selected message alone establishes coverage. A different archived
 // reply still needs its own matching review before it can be recalled.
 decisions.edit={uid:'old',reply:selected,sourceHash:sha256(selected)};
 decisions.inactive={...edit,active:false};
 const changed=read(prepareReviewHistory);
 assert.equal(changed.archiveUnits[0].coverage.length,2);
 assert.equal(changed.memoryExcerpt,'');
 assert.deepEqual([scans,indexes],[3,3]);
});

test('local vectors recover a reworded cue, still require formal, visible, byte-verified evidence',()=>{
 const scope={branch_ref:'main'},e=new Runtime(initializeState(catalog,scope));
 const reply='<reply><body>1 他轻叩杯口两下，窗外下起了雨。</body><cells/><archive/></reply>';
 const source={...parseReply(reply,'old',1),branch:'main'},key='main/old@1';
 e.data.runtime.sources[key]=source;
 e.newRecord('T_DYN_EVENTS',{title:'点心',short_code:'09'},'event');
 const row=e.record('T_DYN_EVENTS','event');row.metadata.archive_source={source_key:key,entry_id:'old',revision:1,body_sha256:source.body_sha256,paragraphs:['P1']};
 const history={window:{sourceIds:[]},recentSituation:{currentUser:{text:'她敲杯沿两下。'}}};
 const message={id:'old',role:'assistant',floor:2,text:reply};
 const trace={},read=(view=scope)=>recallNarrativePassages(e.data,view,history,[message],{},{trace});
 assert.equal(read(),'');
 e.data.runtime.archive_queue.push({status:'formal',source_key:key});
 assert.match(read(),/他轻叩杯口两下/);
 assert.equal(trace.picked[0].kind,'词组相似');
 assert.equal(trace.picked[0].shape,0);
 assert.equal(read({...scope,subject_ref:'actor',audience:'character'}),'');
 row.values.lock_level='L2';row.states.lock_level='known';assert.equal(read(),'');
 row.values.lock_level='L3';assert.equal(read(),'');
 delete row.values.lock_level;delete row.states.lock_level;
 message.text+='改';assert.equal(read(),'');message.text=reply;
 source.fragments[0].sha256='damaged';
 assert.throws(()=>read(),err=>err.code==='SOURCE_INTEGRITY');
});
test('a verified older scene can displace a recent match only with relevant, known axes and explicitly accepted preferences',()=>{
 const scope={branch_ref:'main'},e=new Runtime(initializeState(catalog,scope));
 e.newRecord('T_SYS_ENTITIES',{name:'卡斯特',kind:'character'},'cast');
 e.newRecord('T_CHAR_DOSSIER',{name:'卡斯特',persona_coordinates_json:'{"内敛":70,"迂回":70}',coordinate_growth_json:'{"内敛":5}'},'cast');
 const messages=[];
 for(let i=1;i<=4;i++){
  const id='m'+i,key='main/'+id+'@1',text='<reply><body>1 卡斯特在灯塔下交接。'+(i===1?'冷淡控场':'风平浪静')+'。</body><cells/><archive/></reply>';
  const source={...parseReply(text,id,1),branch:'main'};e.data.runtime.sources[key]=source;
  e.data.runtime.archive_queue.push({status:'formal',source_key:key});
  e.newRecord('T_DYN_EVENTS',{title:'交接',short_code:'0'+i},id);
  e.record('T_DYN_EVENTS',id).metadata.archive_source={source_key:key,entry_id:id,revision:1,body_sha256:source.body_sha256,paragraphs:['P1']};
  messages.push({id,role:'assistant',floor:i,text});
 }
 const pref={enabled:true,confirmation_state:'用户明确',contrib_id:'tisya.preference-editor/1',owner_type:'user',scope_type:'global',tag_id:'dynamic.cold_control',strength:'必须'};
 const globalState={tables:{T_PREF_SCOPES:{p:{values:pref}}}},trace={};
 const history={window:{sourceIds:[]},recentSituation:{currentUser:{text:'卡斯特在灯塔下交接。'}}};
 const read=()=>recallNarrativePassages(e.data,scope,history,messages,[],{globalState,trace});
 const text=read();assert.equal(text.split('若本轮问起旧事').length,2);assert.ok(text.startsWith('[RECALLED_PASSAGES]'));assert.doesNotMatch(text,/semantic|shape|四极|确认偏好/);
 assert.deepEqual(trace.picked.map(x=>x.floor),[1,4,3]);assert.equal(trace.picked[0].shape,20);assert.equal(trace.picked[0].preference,10);
 assert.equal(trace.picked[0].axes[0].value,75);
 for(const deny of [{confirmation_state:'pending'},{confirmation_state:'用户确认候选'},{confirmation_state:undefined},{strength:'禁止'},{enabled:false},{exceptions:'夜间'},{owner_type:'character'},{subject_ref:'someone'}]){
  e.data.tables.T_PREF_SCOPES.p={values:{...pref,scope_type:'story',...deny}};
  read();assert.equal(trace.picked[0].preference,0);
 }
 e.data.tables.M_ACCESS_RULES={deny:{values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'cast',owner_field:'persona_coordinates_json',audience_kind:'public',decision:'deny'}}};
 read();assert.deepEqual(trace.picked.map(x=>x.floor),[4,3,2]);
 delete e.data.tables.M_ACCESS_RULES.deny;
 e.data.tables.T_CHAR_DOSSIER.cast.values.persona_coordinates_json='{"内敛":75}';
 read();assert.equal(trace.picked[0].shape,0);assert.deepEqual(trace.picked.map(x=>x.floor),[4,3,2]);
});

test('historical tag preferences share one canonical bonus, never supply textual evidence or override a scoped zero',()=>{
 const scope={branch_ref:'main'},e=new Runtime(initializeState(catalog,scope));
 const pref=(tag_id,strength,scope_type='global')=>({values:{enabled:true,confirmation_state:'用户明确',
  contrib_id:'tisya.preference-editor/1',owner_type:'user',scope_type,tag_id,strength}});
 const globalState={tables:{T_PREF_SCOPES:{past:pref('plot.childhood_sweethearts',3),alias:pref('幼驯染',1)}}};
 const text='在旧码头送行的是他的青梅竹马';
 const read=(passage=text)=>createRecallRanker(e.data,scope,{},'在旧码头送行',globalState)(passage,false);
 assert.equal(read().preference,10);
 assert.equal(read().tagLabel,'青梅竹马');
 assert.equal(read('他的青梅竹马'),null);
 assert.equal(read('在旧码头送行 plot.childhood_sweethearts').preference,0);
 e.data.tables.T_PREF_SCOPES.story=pref('relation.childhood','禁止','story');
 assert.equal(read().preference,0);
 e.data.tables.T_PREF_SCOPES.story=pref('relation.childhood',1,'story');
 assert.equal(read().preference,3);
 e.data.tables.T_PREF_SCOPES.old=pref('plot.childhood_sweethearts',0,'story');
 assert.equal(read().preference,0);
});

test('recall cannot infer hidden preference strengths or names from global or story overrides',()=>{
 const scope={branch_ref:'main'},e=new Runtime(initializeState(catalog,scope));
 const pref=scope_type=>({values:{enabled:true,confirmation_state:'用户明确',contrib_id:'tisya.preference-editor/1',
  tag_id:'plot.childhood_sweethearts',strength:'必须',scope_type}});
 const globalState={tables:{T_PREF_SCOPES:{p:pref('global')}}},story=e.data.tables.T_PREF_SCOPES;
 const deny=(owner_field,owner_row_uuid='p')=>({rule:{values:{owner_table:'T_PREF_SCOPES',
  audience_kind:'public',permission:'read',decision:'deny',value_state:'known',owner_row_uuid,owner_field}}});
 const read=()=>createRecallRanker(e.data,scope,{},'在旧码头送行',globalState)('在旧码头送行的是他的青梅竹马',false);
 assert.equal(read().preference,10);
 globalState.tables.M_ACCESS_RULES=deny('strength');
 assert.equal(read().preference,0);
 delete globalState.tables.M_ACCESS_RULES;
 story.p=pref('story');
 for(const key of ['','tag_id','strength','scope_type','confirmation_state']){
  e.data.tables.M_ACCESS_RULES=deny(key);
  assert.equal(read().preference,0);
  assert.equal(read().tagLabel,'');
 }
 story.p.states={tag_id:'unknown'};
 e.data.tables.M_ACCESS_RULES=deny('strength','other');
 assert.equal(read().preference,0);
 story.p.states={tag_id:'known'};
 assert.equal(read().preference,10);
 story.p.values.evidence_quote='irrelevant';
 e.data.tables.M_ACCESS_RULES=deny('evidence_quote');
 assert.equal(read().preference,10);
 let calls=0;
 Object.defineProperty(story.p.values,'tag_id',{get(){calls++;return 'relation.childhood'}});
 e.data.tables.M_ACCESS_RULES=deny('tag_id');
 assert.equal(read().preference,0);
 assert.equal(calls,0);
});

test('a name alone never retrieves prose, a spoken cue can rank local behavior without borrowing another actor’s axes',()=>{
 const scope={branch_ref:'main'},e=new Runtime(initializeState(catalog,scope)),trace={};
 for(const [id,name]of [['a','明月松间'],['b','林下清泉']]){
  e.newRecord('T_SYS_ENTITIES',{name,kind:'character'},id);
  e.newRecord('T_CHAR_DOSSIER',{name,persona_coordinates_json:'{"外放":75,"迂回":65}'},id);
 }
 const messages=['明月松间眼中闪过狡黠，打趣林下清泉当年撑伞送行。','明月松间没有坏笑，也没打趣，只在门前撑伞送行。','明月松间看向林下清泉，林下清泉强忍笑意打趣他当年撑伞送行。'].map((body,i)=>{
  const id='m'+i,key='main/'+id+'@1',text='<reply><body>1 '+body+'</body><cells/><archive/></reply>';
  const source={...parseReply(text,id,1),branch:'main'};e.data.runtime.sources[key]=source;
  e.data.runtime.archive_queue.push({status:'formal',source_key:key});
  e.newRecord('T_DYN_EVENTS',{title:'回忆',short_code:'0'+(i+1)},id);
  e.record('T_DYN_EVENTS',id).metadata.archive_source={source_key:key,entry_id:id,revision:1,body_sha256:source.body_sha256,paragraphs:['P1']};
  return {id,role:'assistant',floor:i+1,text};
 });
 const read=text=>recallNarrativePassages(e.data,scope,{window:{sourceIds:[]},recentSituation:{currentUser:{text}}},messages,[],{trace});
 assert.equal(read('明月松间'),'');
 assert.equal(read('明月松间，你怎么了？'),'');
 const recalled=read('我悄悄在他衣袋里塞了一枚铜板，朝明月松间眨眼。「那把纸伞，送别时呢？」');
 assert.match(recalled,/狡黠/);
 assert.equal(trace.picked.length,3);
 assert.equal(trace.picked[0].floor,1);
 assert.equal(trace.picked[0].kind,'词组相似');
 assert.deepEqual(trace.picked.map(x=>x.shape),[20,0,0]);
});
