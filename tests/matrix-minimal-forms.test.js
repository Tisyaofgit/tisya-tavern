import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState,materials,materialFormTables} from '../engine/materials.mjs';
import {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges,sheetSections} from '../tables/foundation/engine.js';
import {describeReviewForms,editReviewDocument} from '../engine/review-form-document.mjs';
import {acceptReply,recall} from '../engine/reply.mjs';
import {compileWorkbookPayload} from '../engine/mechanical_runtime.mjs';

const scope={world_ref:'tisya-world-a',session_ref:'session',branch_ref:'main',audience:'author'};
const engine=()=>new Runtime(initializeState(catalog,scope));
const context=(e,options={})=>prepareMatrixSheets({state:e.data},{operationId:'minimal-test',kind:'rows',mode:'revise',task:'main',...options});
test('review and acceptance resolve alternate punctuation on the exact existing item',()=>{
 const e=engine(),table='T_STATIC_ITEMS_SKILLS';
 e.newRecord(table,{name:'渡口/旧刀'},'fixture-item');
 e.newRecord(table,{name:'渡口／旧刀'},'different-item');
 const form=context(e),fields={name:'渡口/旧刀'};
 const code=form.references.find(r=>r.recordId==='fixture-item').formCode;
 assert.equal(code,'It01');
 for(const heading of [code,'物品技能配方/'+code,'物品技能配方／It０１']){
  const cells=section(form,table,fields,{heading});
  const result=acceptMatrixSheets(form,{state:e.data},{blocks:{cells}});
  assert.equal(result.bindings[0].recordId,'fixture-item');
  assert.equal(result.bindings[0].heading,heading);
 }
 for(const heading of ['物品技能配方/已有：渡口/旧刀〔1〕','物品技能配方／已有: 渡口/旧刀 [1]','物品技能配方/已有：渡口/旧刀（1）','物品技能配方/已有：渡口/旧刀〔2〕']){
  assert.throws(()=>acceptMatrixSheets(form,{state:e.data},{blocks:{cells:section(form,table,fields,{heading})}}),/表单标题/);
 }
});
function section(c,id,values,{number=1,heading,legacy=false}={}){const t=c.catalog.templates.find(t=>t.id===id);assert(t,id);return '【'+(heading??t.label+'／'+number)+'】\n'+Object.entries(values).map(([key,value])=>{const f=t.fields.find(f=>f.key===key);assert(f,key);return (legacy?t.fields.indexOf(f)+1:f.row)+' '+f.label+'：'+value;}).join('\n');}
const reply=cells=>'<reply><title>渡口记录</title><body>1 渡口登记了来客的姓名。\n\n2 账目归零，灯尚未点亮。</body><cells>'+cells+'</cells><archive/></reply>';
function apply(e,c,text){const accepted=acceptMatrixSheets(c,{state:e.data},{blocks:{title:'渡口记录',body:'有据资料',cells:text}});applyMatrixChanges(e,accepted.proposal.matrix.changes);return accepted;}
test('mixed-width form punctuation reaches preview, editing, acceptance and evidence without changing values',()=>{
 const e=engine();
 e.registerTable('PUNCT_ROWS',[{key:'name',label:'名称',type:'TEXT'}],'混合符号表');
 const form=context(e),row=form.catalog.templates.find(t=>t.id==='PUNCT_ROWS').fields.find(f=>f.key==='name').row;
 const digits=String(row).replace(/\d/g,n=>String.fromCharCode(0xff10+Number(n)));
 const text='**［混合符号表 / １］**\n- '+digits+'｛名称: 渡口/旧刀［原文］｝ ｜ P2';
 const model=describeReviewForms(e.data,{cells:text}).cells,field=model.groups[0].rows[0];
 assert.equal(field.value,'渡口/旧刀［原文］');assert.equal(field.evidence,'P2');
 const result=acceptReply(e,reply(text),'mixed-wire');
 assert.equal(result.result.operations[0].status,'COMMITTED',JSON.stringify(result.result.operations));
 const stored=Object.values(e.rows('PUNCT_ROWS'))[0];assert.equal(stored.values.name,'渡口/旧刀［原文］');
 assert.equal(stored.metadata.name.source_pointer.paragraph_reference,'P2');
});
const child=(e,parent,field,table)=>e.rows(table)[parent.values[field]].values;

test('empty main forms retain canonical creation and empty custom business tables, and expand enabled apps without a dictionary',()=>{
 const e=engine();e.registerTable('TRAVEL_JOURNAL',[{key:'name',label:'标题',type:'TEXT'},{key:'count',label:'计数',type:'NUMBER'}],'行旅见闻');
 let slots=materials(e),form=slots.tisya_material_cell_prompts;
 for(const label of ['人物原点档案','地点底档','双层历史事件','行旅见闻'])assert(form.includes('@TABLE('+label+')\n'),label);
 for(const marker of ['用途：','关联说明：','字段：','@TIME:','owner_table','source_key','sha256=','@TABLE(格位引用)\n【fr】','@TABLE(列表原子与关联)\n【lv】','@TABLE(读取与披露规则)\n【ar】','@TABLE(新参数注册表单)\n【tv】'])assert(!form.includes(marker),marker);
 assert(!materialFormTables(e,{},scope).includes('R_TYPED_VALUES'));
 const social=e.data.schema.X_SOCIAL_POSTS.label;assert(!form.includes('@TABLE('+social+')\n'));
 e.newRecord('X_PHONE_WORLD_CONFIG',{world_ref:'tisya-world-a',apps:['weibo','music']},'apps');form=materials(e).tisya_material_cell_prompts;
 assert(form.includes('@TABLE('+social+')\n'));assert(materialFormTables(e,{},scope).some(id=>id.startsWith('X_MEDIA_')));
 const creation=context(e,{task:'tableGenesis'}).form;assert(creation.includes('【qt】 数值与量纲'));assert(creation.includes('【eff】 效果与数值变化'));
});

for(const legacy of [false,true])test('schema row gaps and '+(legacy?'legacy compact':'canonical')+' rows preserve typed cells and exact paragraph evidence',()=>{
 const e=engine();e.registerTable('NEUTRAL_ROWS',[
  {key:'hidden',label:'内部',type:'TEXT',prompt_omit:true},{key:'name',label:'名称',type:'TEXT',required:true},
  {key:'count',label:'数目',type:'NUMBER'},{key:'active',label:'点亮',type:'BOOLEAN'},
  {key:'empty',label:'备注',type:'TEXT'},{key:'pending',label:'待核',type:'NUMBER'},{key:'derived',label:'计算项',type:'NUMBER',read_only:true}
 ],'中性行表');const c=context(e),t=c.catalog.templates.find(t=>t.id==='NEUTRAL_ROWS');
 assert.equal(t.fields.find(f=>f.key==='name').row,e.data.schema.NEUTRAL_ROWS.fields.findIndex(f=>f.key==='name')+1);
 assert(!t.fields.some(f=>['row_uuid','hidden','derived'].includes(f.key)));
 const raw=reply(section(c,'NEUTRAL_ROWS',{name:'阿青 | P1',count:'0 | P2',active:'否 | P2',empty:'"" | P1',pending:'? | P2'},{legacy})),result=acceptReply(e,raw,'typed-'+legacy);
 assert.equal(result.result.operations[0].status,'COMMITTED',JSON.stringify(result.result));const row=Object.values(e.rows('NEUTRAL_ROWS'))[0];
 assert.equal(row.values.count,0);assert.equal(row.values.active,false);assert.equal(row.values.empty,'');assert.equal(row.values.pending,null);assert.equal(row.states.pending,'unknown');assert.equal(row.values.hidden,undefined);
 assert.equal(row.metadata.name.source_pointer.paragraph_reference,'P1');assert.equal(row.metadata.count.source_pointer.paragraph_reference,'P2');assert.equal(row.metadata.active.source_pointer.paragraph_reference,'P2');assert.equal(row.metadata.empty.source_pointer.paragraph_reference,'P1');
 assert.equal(e.data.runtime.sources['main/typed-'+legacy+'@1'].reply_raw,raw);assert.match(recall(e,'渡口')[0].fragments[0].raw_block,/来客的姓名/);
 const projected=materials(e,scope,'渡口');assert.match(projected.tisya_material_memory_excerpt,/第1条已接纳回复.*P1/s);assert.doesNotMatch(projected.tisya_material_memory_excerpt,/sha256|typed-(?:true|false)@/);
});

test('bare local group ordinals resolve only against the declared reference target',()=>{
 const e=engine();e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'油灯'},'lamp');const c=context(e);
 for(const id of ['T_DYN_EVENT_PARTICIPANTS','T_DYN_COGNITION','T_STATIC_FACTS'])assert.match(c.formSections.find(s=>s.tableId===id).text.split('\n')[2],/段号选填/);
 assert.match(c.form,/@事件号照抄已有编号；本块新事件引用填【e】/);
 assert.match(c.form,/3：事件（@事件号；段号选填/);
 assert.doesNotMatch(c.form,/@REF\(双层历史事件\)/);
 assert.match(c.form,/最近流转（同批填资产流转历史组号，无则省略）/);
 assert.doesNotMatch(context(e,{task:'tableGenesis'}).form,/同批填资产流转历史组号/);
 const cells=section(c,'T_DYN_HOLDINGS_INVENTORY',{item_ref:'油灯',instance_name:'旧油灯',last_transfer_ref:'1'})+'\n'+section(c,'T_DYN_TRANSFERS',{holding_ref:'1',quantity:1,unit:'个'});
 apply(e,c,cells);const holding=Object.values(e.rows('T_DYN_HOLDINGS_INVENTORY'))[0],transfer=Object.values(e.rows('T_DYN_TRANSFERS'))[0];
 assert.equal(holding.values.last_transfer_ref,Object.keys(e.rows('T_DYN_TRANSFERS'))[0]);assert.equal(transfer.values.holding_ref,Object.keys(e.rows('T_DYN_HOLDINGS_INVENTORY'))[0]);
 const wrong=context(e);assert.throws(()=>apply(e,wrong,section(wrong,'T_DYN_TRANSFERS',{event_ref:'1'})),/关联名称不存在|事件/);
});

test('transfer requires a unique same-batch definition and instance pair when the holding name was omitted',()=>{
 const e=engine(),c=context(e);
 const holding=section(c,'T_DYN_HOLDINGS_INVENTORY',{item_ref:'纸灯',item_instance_ref:'灯甲',instance_name:'修复后的灯'});
 const transfer=instance=>section(c,'T_DYN_TRANSFERS',{holding_ref:'纸灯',...(instance?{instance_ref:instance}:{}),quantity:1,unit:'个'});
 for(const name of ['','灯乙'])assert.throws(()=>apply(e,c,holding+'\n'+transfer(name)),/关联名称不存在/);
 assert.throws(()=>apply(e,c,[holding,holding.replace('／1】','／2】').replace('修复后的灯','第二盏灯'),transfer('灯甲')].join('\n')),/关联名称不存在|重复|同一|冲突/);
 apply(e,c,holding+'\n'+transfer('灯甲'));
 assert.equal(Object.values(e.rows('T_DYN_TRANSFERS'))[0].values.holding_ref,Object.keys(e.rows('T_DYN_HOLDINGS_INVENTORY'))[0]);
});

test('duplicate field labels remain stable across author and ordinary scopes',()=>{
 const e=engine();e.registerTable('SAME_LABEL',[{key:'private',label:'说明',type:'TEXT',lock_level:'D'},{key:'public',label:'说明',type:'TEXT'}],'双说明');
 const author=context(e,{scope:{...scope,audience:'author'}}),reader=context(e,{scope:{...scope,audience:'character'}}),get=c=>c.catalog.templates.find(t=>t.id==='SAME_LABEL').fields.find(f=>f.key==='public');
 assert.deepEqual([get(author).row,get(author).label],[get(reader).row,get(reader).label]);assert.equal(get(reader).label,'说明〔2〕');
});

test('same-batch new actors, non-character instances and named references round trip with ambiguity rejected',()=>{
 const e=engine();e.registerTable('ASSIGNMENTS',[{key:'name',label:'事项',type:'TEXT'},{key:'person',label:'来客',type:'REF',ref:'T_SYS_ENTITIES'},{key:'object',label:'物件',type:'REF',ref:'T_SYS_ENTITIES'}],'登记事项');const c=context(e);
 const text=[section(c,'ASSIGNMENTS',{name:'搬运',person:'阿青',object:'木箱'}),section(c,'T_CHAR_DOSSIER',{name:'阿青',core_personality_tags:'审慎；数值：0；布尔：否；关联：人物原点档案／2'}),section(c,'T_CHAR_DOSSIER',{name:'阿白'},{number:2}),section(c,'T_SYS_ENTITIES',{kind:'item',instance_name:'木箱'})].join('\n');
 apply(e,c,text);const assignment=Object.values(e.rows('ASSIGNMENTS'))[0];assert.equal(e.rows('T_SYS_ENTITIES')[assignment.values.person].values.name,'阿青');assert.equal(e.rows('T_SYS_ENTITIES')[assignment.values.object].values.instance_name,'木箱');
 const items=Object.values(e.rows('M_LIST_VALUES')).map(r=>r.values);assert(items.some(v=>v.number_value===0));assert(items.some(v=>v.boolean_value===false));assert(items.some(v=>v.item_type==='reference'));
 const old=Object.entries(e.rows('T_SYS_ENTITIES')).find(([,r])=>r.values.name==='阿青')[1];e.newRecord('T_SYS_ENTITIES',{kind:'character',instance_name:'阿青'},'duplicate');e.set('T_SYS_ENTITIES#duplicate.name','阿青','derived');
 const anchored=context(e,{operationId:'dossier-anchored-test'}),target=anchored.references.find(r=>r.tableId==='T_SYS_ENTITIES'&&r.recordId!=='duplicate'&&r.name==='阿青');
 apply(e,anchored,section(anchored,'ASSIGNMENTS',{name:'档案原点锚定',person:'阿青'}));assert.equal(Object.values(e.rows('ASSIGNMENTS')).at(-1).values.person,target.recordId);
 apply(e,anchored,section(anchored,'ASSIGNMENTS',{name:'明确对象',person:target.display}));
 e.newRecord('T_CHAR_DOSSIER',{name:'阿青'},'duplicate-dossier');e.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'duplicate',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'duplicate-dossier',reference_kind:'record',resolution_status:'resolved'},'duplicate-origin');e.set('T_SYS_ENTITIES#duplicate.origin_record_ref','duplicate-origin');
 const trulyAmbiguous=context(e,{operationId:'two-valid-dossiers'});assert.throws(()=>apply(e,trulyAmbiguous,section(trulyAmbiguous,'ASSIGNMENTS',{name:'两个有效档案仍重名',person:'阿青'})),/重名/);assert.equal(old.values.name,'阿青');
});

test('a dossier reuses its unique explicit same-batch subject in either registration order',()=>{
 for(const reverse of [false,true]){
  const e=engine();e.registerTable('ASSIGNMENTS',[{key:'name',label:'事项',type:'TEXT'},{key:'person',label:'来客',type:'REF',ref:'T_SYS_ENTITIES'}],'登记事项');const c=context(e,{operationId:'shared-subject-'+reverse});
  const dossier=section(c,'T_CHAR_DOSSIER',{name:'合成来客'}),entity=section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客'}),assignment=section(c,'ASSIGNMENTS',{name:'迎接',person:'合成来客'}),registrations=reverse?[entity,dossier]:[dossier,entity];
  apply(e,c,[assignment,...registrations].join('\n'));const subjects=Object.entries(e.rows('T_SYS_ENTITIES')),dossiers=Object.values(e.rows('T_CHAR_DOSSIER')),row=Object.values(e.rows('ASSIGNMENTS'))[0];assert.equal(subjects.length,1);assert.equal(dossiers.length,1);assert.equal(row.values.person,subjects[0][0]);assert.equal(subjects[0][1].values.instance_name,'合成来客');
  const link=Object.values(e.rows('M_FIELD_REFERENCES')).find(r=>r.values.target_row_uuid===dossiers[0].values.row_uuid);assert(link);assert.equal(link.values.owner_row_uuid,subjects[0][0]);
 }
 const e=engine();e.registerTable('ASSIGNMENTS',[{key:'name',label:'事项',type:'TEXT'},{key:'person',label:'来客',type:'REF',ref:'T_SYS_ENTITIES'}],'登记事项');const c=context(e,{operationId:'shared-subject-ambiguous'}),text=[section(c,'ASSIGNMENTS',{name:'迎接',person:'合成来客'}),section(c,'T_CHAR_DOSSIER',{name:'合成来客'}),section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客'}),section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客'},{number:2})].join('\n');assert.throws(()=>apply(e,c,text),/人物主体重名/);assert.equal(Object.keys(e.rows('T_SYS_ENTITIES')).length,0);
});

test('a same-batch subject with an explicit origin pointing to its dossier stays the unique reference target',()=>{
 const variants=[['人物原点档案／合成来客','character'],['人物原点档案／1','character'],['人物原点档案／已有：合成来客〔1〕','character'],['人物原点档案／合成来客〔1〕','character'],['人物原点档案／合成来客','unclassified']];
 for(const [index,[origin,kind]] of variants.entries()){
  const e=engine(),c=context(e,{operationId:'explicit-origin-'+index}),skill=section(c,'T_STATIC_ITEMS_SKILLS',{name:'测试技艺',bound_owner_ref:'合成来客'}),dossier=section(c,'T_CHAR_DOSSIER',{name:'合成来客'}),entity=section(c,'T_SYS_ENTITIES',{kind,instance_name:'合成来客',origin_record_ref:origin}),reverse=index%2===1;
  apply(e,c,[skill,...(reverse?[entity,dossier]:[dossier,entity])].join('\n'));const subjects=Object.entries(e.rows('T_SYS_ENTITIES')),dossiers=Object.entries(e.rows('T_CHAR_DOSSIER')),items=Object.values(e.rows('T_STATIC_ITEMS_SKILLS'));assert.equal(subjects.length,1,origin);assert.equal(dossiers.length,1);assert.equal(items.length,1);assert.equal(items[0].values.bound_owner_ref,subjects[0][0]);assert.equal(subjects[0][1].values.kind,'character');
  const link=child(e,subjects[0][1],'origin_record_ref','M_FIELD_REFERENCES');assert.equal(link.target_table,'T_CHAR_DOSSIER');assert.equal(link.target_row_uuid,dossiers[0][0]);
 }
 const e=engine(),c=context(e,{operationId:'explicit-origin-conflict'}),text=[section(c,'T_STATIC_ITEMS_SKILLS',{name:'测试技艺',bound_owner_ref:'合成来客'}),section(c,'T_CHAR_DOSSIER',{name:'合成来客'}),section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客',origin_record_ref:'人物原点档案／其他档案'})].join('\n');assert.throws(()=>apply(e,c,text),/关联名称|重名/);assert.equal(Object.keys(e.rows('T_SYS_ENTITIES')).length,0);
});

test('scope filtering matches visible materials, permits local same-name creation and rejects foreign headings',()=>{
 const e=engine();e.registerTable('SCOPE_PEOPLE',[{key:'name',label:'名称',type:'TEXT'},{key:'count',label:'数值',type:'NUMBER'}],'同行登记');e.data.runtime.scope={...scope,world_ref:'tisya-world-b'};e.newRecord('SCOPE_PEOPLE',{name:'同名',count:9},'foreign');const foreign=context(e).references.find(r=>r.recordId==='foreign').display;e.data.runtime.scope=scope;
 const c=context(e);assert(!c.references.some(r=>r.recordId==='foreign'));assert(!Object.values(materials(e)).join('\n').includes(foreign));
 let result=acceptReply(e,reply(section(c,'SCOPE_PEOPLE',{count:'1'},{heading:foreign})),'foreign-write');assert.equal(result.result.operations[0].status,'FAILED');assert.equal(e.rows('SCOPE_PEOPLE').foreign.values.count,9);assert.equal(Object.keys(e.rows('SCOPE_PEOPLE')).length,1);
 result=acceptReply(e,reply(section(c,'SCOPE_PEOPLE',{name:'同名',count:'0'})),'local-create');assert.equal(result.result.operations[0].status,'COMMITTED');const local=Object.entries(e.rows('SCOPE_PEOPLE')).find(([id])=>id!=='foreign');assert(local);assert.equal(local[1].values.count,0);
 const meta=Object.values(e.rows('X_RECORD_META')).find(r=>r.values.table_id==='SCOPE_PEOPLE'&&r.values.record_id===local[0]);assert.equal(meta.values.scope_world_id,'tisya-world-a');
});

test('explicit inline business descriptions, zero quantities, false observations and disclosure preserve canonical child storage',()=>{
 const e=engine();e.newRecord('M_UNITS',{scope_world_id:'tisya-world-a',label:'岁',dimension:'time'},'years');const c=context(e);
 const text=section(c,'T_CHAR_DOSSIER',{name:'阿青',age_raw:'数值：0；单位：岁',birth_time:'原文：约在上一次春汛',negotiation_conditions:'否，P1'})+'\n'+section(c,'T_CHAR_SECRETS',{name:'旧门钥匙',char_ref:'阿青',fact_proposition:'钥匙还在匣中',allowed_disclosure_positions:'受众：阿青；动作：披露；决定：禁止；依据：本人尚未告知旁人'});
 const accepted=apply(e,c,text),person=Object.values(e.rows('T_CHAR_DOSSIER'))[0];assert.equal(child(e,person,'age_raw','M_QUANTITIES').value,0);assert.equal(child(e,person,'age_raw','M_QUANTITIES').quantity_mode,'exact');assert.equal(child(e,person,'birth_time','M_WORLD_TIME').original_text,'约在上一次春汛');assert.equal(child(e,person,'birth_time','M_WORLD_TIME').year,undefined);assert.equal(child(e,person,'negotiation_conditions','M_CONDITIONS').observed_result,false);
 const secret=Object.values(e.rows('T_CHAR_SECRETS'))[0],access=child(e,secret,'allowed_disclosure_positions','M_ACCESS_RULES');assert.equal(access.decision,'deny');assert.equal(access.permission,'disclose');assert.equal(access.audience_kind,'character');assert(accepted.proposal.matrix.changes.every(v=>!Object.hasOwn(v.values,'row_uuid')));
 const edit=context(e),heading=edit.references.find(r=>r.tableId==='T_CHAR_DOSSIER').formCode;
 for(const value of ['0','数值：0','数值：0；单位：不存在'])assert.throws(()=>apply(e,edit,section(edit,'T_CHAR_DOSSIER',{age_raw:value},{heading})));
 assert.throws(()=>apply(e,edit,section(edit,'T_CHAR_DOSSIER',{age_raw:'描述：仍然年幼'},{heading})),/已有精确值/);
 assert.throws(()=>apply(e,edit,section(edit,'T_CHAR_DOSSIER',{negotiation_conditions:'未知，P1'},{heading})),/条件写|须明确/);
 assert.throws(()=>apply(e,edit,section(edit,'T_CHAR_SECRETS',{name:'未定',allowed_disclosure_positions:'受众：公开；动作：披露；依据：不详'})),/明确决定/);
});

test('description adapters preserve explicit prose without executing it and reject replacement of executable rules',()=>{
 const e=engine(),c=context(e),text=[section(c,'T_STATIC_PLACES',{name:'渡口',spatial_scale:'描述：两岸相望',resource_transition_rules:'描述：雨季木材较少'}),section(c,'T_STATIC_WORLD_RULES',{name:'航行规则',effect:'描述：逆风时旗面展开'}),section(c,'T_DYN_EVENTS',{title:'验票',time_span:'起始轮次：0；结束轮次：2'})].join('\n');apply(e,c,text);
 const place=Object.entries(e.rows('T_STATIC_PLACES'))[0],rule=Object.values(e.rows('T_STATIC_WORLD_RULES'))[0],event=Object.values(e.rows('T_DYN_EVENTS'))[0];assert.equal(child(e,place[1],'spatial_scale','M_QUANTITIES').narrative,'两岸相望');assert.equal(child(e,place[1],'resource_transition_rules','M_POLICY_RULES').implementation_kind,'narrative_only');assert.equal(child(e,rule,'effect','M_EFFECTS').operation,'narrative_only');assert.equal(child(e,event,'time_span','M_TIME_RANGES').start_turn,0);
 const policy=place[1].values.resource_transition_rules;e.set(['M_POLICY_RULES',policy,'implementation_kind',[]],'registered_script');e.set(['M_POLICY_RULES',policy,'script_key',[]],'TIMER_TICK');const edit=context(e),heading=edit.references.find(r=>r.tableId==='T_STATIC_PLACES'&&r.recordId===place[0]).formCode;assert.throws(()=>apply(e,edit,section(edit,'T_STATIC_PLACES',{resource_transition_rules:'描述：现在改口了'},{heading})),/已有精确值或执行规则/);assert.equal(e.rows('M_POLICY_RULES')[policy].values.script_key,'TIMER_TICK');
});

test('direct record and field names compile canonical reference rows while wrong or ambiguous fields fail',()=>{
 const e=engine(),c=context(e),text=section(c,'T_STATIC_ITEMS_SKILLS',{name:'青铜钥匙'})+'\n'+section(c,'T_SYS_ENTITIES',{kind:'item',instance_name:'小钥匙',origin_record_ref:'物品技能配方／1'});apply(e,c,text);const entity=Object.values(e.rows('T_SYS_ENTITIES'))[0],ref=child(e,entity,'origin_record_ref','M_FIELD_REFERENCES');assert.equal(ref.target_table,'T_STATIC_ITEMS_SKILLS');assert.equal(ref.reference_kind,'record');assert.equal(e.rows('T_STATIC_ITEMS_SKILLS')[ref.target_row_uuid].values.name,'青铜钥匙');
 const edit=context(e),heading=edit.references.find(r=>r.tableId==='T_SYS_ENTITIES').formCode,target=edit.references.find(r=>r.tableId==='T_STATIC_ITEMS_SKILLS').display;apply(e,edit,section(edit,'T_SYS_ENTITIES',{type_ref:target+' → 名称'},{heading}));assert.equal(child(e,entity,'type_ref','M_FIELD_REFERENCES').target_field,'name');assert.throws(()=>apply(e,edit,section(edit,'T_SYS_ENTITIES',{type_ref:target+' → 不存在'},{heading})),/字段名称/);
});

test('visible duplicate names keep their original full-table reference suffix across scope changes',()=>{
 const e=engine();e.registerTable('SCOPE_LABELS',[{key:'name',label:'名称',type:'TEXT'},{key:'count',label:'数值',type:'NUMBER'}],'重名登记');e.data.runtime.scope={...scope,world_ref:'tisya-world-b'};e.newRecord('SCOPE_LABELS',{name:'同名',count:1},'foreign');e.data.runtime.scope=scope;e.newRecord('SCOPE_LABELS',{name:'同名',count:2},'local');
 const full=context(e,{task:'tableGenesis'}).references.find(r=>r.tableId==='SCOPE_LABELS'&&r.recordId==='local'),c=context(e),visible=c.references.find(r=>r.tableId==='SCOPE_LABELS'&&r.recordId==='local');assert.equal(visible.display,full.display);assert.match(visible.display,/〔2〕$/);assert(!c.references.some(r=>r.recordId==='foreign'));
 const raw=reply(section(c,'SCOPE_LABELS',{count:'0 | P2'},{heading:visible.formCode})),result=acceptReply(e,raw,'visible-code');assert.equal(result.result.operations[0].status,'COMMITTED');assert.equal(e.rows('SCOPE_LABELS').local.values.count,0);assert.equal(e.rows('SCOPE_LABELS').foreign.values.count,1);
});

test('inline exact atoms reject embedded unknown markers, while a whole unknown cell preserves its state',()=>{
 for(const marker of ['?','~','!','∅','—']){const e=engine();e.newRecord('M_UNITS',{scope_world_id:'tisya-world-a',label:'岁',dimension:'time'},'years');const c=context(e);
  for(const values of [{name:'阿青',age_raw:'数值：'+marker+'；单位：岁'},{name:'阿青',negotiation_conditions:marker+'，P1'}])assert.throws(()=>apply(e,c,section(c,'T_CHAR_DOSSIER',values)),/条件写|须明确/);
  assert.throws(()=>apply(e,c,section(c,'T_DYN_EVENTS',{title:'验票',time_span:'起始轮次：'+marker+'；结束轮次：'+marker})),/条件写|须明确/);
  assert.equal(Object.keys(e.rows('T_CHAR_DOSSIER')).length,0);assert.equal(Object.keys(e.rows('M_QUANTITIES')).length,0);
 }
 const e=engine(),c=context(e);apply(e,c,section(c,'T_CHAR_DOSSIER',{name:'阿青',age_raw:'?'}));const row=Object.values(e.rows('T_CHAR_DOSSIER'))[0];assert.equal(row.values.age_raw,null);assert.equal(row.states.age_raw,'unknown');assert.equal(Object.keys(e.rows('M_QUANTITIES')).length,0);
});

test('locked rows and fields cannot reenter main acceptance by saved headings or legacy row numbers',()=>{
 const e=engine();e.registerTable('LOCKED_ROWS',[{key:'name',label:'名称',type:'TEXT'},{key:'private',label:'密项',type:'TEXT',lock_level:'D'},{key:'count',label:'数值',type:'NUMBER'},{key:'lock_level',label:'锁级',type:'TEXT'}],'受限登记');e.newRecord('LOCKED_ROWS',{name:'私密',private:'原值',count:7,lock_level:'D'},'hidden');e.newRecord('LOCKED_ROWS',{name:'公开',private:'原值',count:1},'public');const author=context(e),hidden=author.references.find(r=>r.recordId==='hidden').display,publicHeading=author.references.find(r=>r.recordId==='public').display;e.data.runtime.scope={...scope,audience:'character'};
 for(const cells of [section(author,'LOCKED_ROWS',{count:'0'},{heading:hidden}),section(author,'LOCKED_ROWS',{private:'改值'},{heading:publicHeading,legacy:true})]){const result=acceptReply(e,reply(cells),'locked-'+cells.length);assert.equal(result.result.operations[0].status,'FAILED');}
 assert.equal(e.rows('LOCKED_ROWS').hidden.values.count,7);assert.equal(e.rows('LOCKED_ROWS').public.values.private,'原值');assert.equal(Object.keys(e.rows('LOCKED_ROWS')).length,2);
});

test('repeated inline edits reuse the canonical child and unknown state survives the mechanical compiler without a downgrade bypass',()=>{
 const e=engine();e.registerTable('T_PERIOD_NOTES',[{key:'name',label:'名称',type:'TEXT'},{key:'period',label:'期间',type:'CHILD_REF',ref:'M_TIME_RANGES',source_type:'LONG_TEXT'}],'期间记录');let childId;
 const values=['起始轮次：0；结束轮次：1','起始轮次：0；结束轮次：2','?','描述：一段时间','起始轮次：0；结束轮次：3'];
 for(const [i,value]of values.entries()){
  const c=context(e),heading=i?c.references.find(r=>r.tableId==='T_PERIOD_NOTES').formCode:undefined,cells=section(c,'T_PERIOD_NOTES',{...(!i?{name:'渡口值守'}:{}),period:value+' | P2'},{heading}),result=acceptReply(e,reply(cells),'period-edit-'+i);
  assert.equal(result.result.operations[0].status,i===3?'FAILED':'COMMITTED',JSON.stringify(result.result));
  const children=Object.entries(e.rows('M_TIME_RANGES'));assert.equal(children.length,1);childId??=children[0][0];assert.equal(children[0][0],childId);
  const compiled=compileWorkbookPayload(e.mechanicalPayload()).tables.T_PERIOD_NOTES[0];
  if(i===2||i===3){assert.equal(compiled.__value_states.period,'unknown');assert.equal(compiled.period,null);assert.equal(children[0][1].values.end_turn,2);}
  else{assert.equal(compiled.__value_states.period,'known');assert.equal(compiled.period.start_turn,0);assert.equal(compiled.period.end_turn,i===4?3:i+1);assert.equal(children[0][1].metadata.end_turn.source_pointer.paragraph_reference,'P2');}
 }
});

test('an explicit quantity edit cannot retain a stale range branch or clear a registered formula into a plain number',()=>{
 const e=engine();e.newRecord('M_UNITS',{scope_world_id:'tisya-world-a',unit_key:'years',label:'岁',dimension:'time'},'years');e.registerTable('T_QUANTITY_NOTES',[{key:'name',label:'名称',type:'TEXT'},{key:'amount',label:'年龄资料',type:'CHILD_REF',ref:'M_QUANTITIES',source_type:'LONG_TEXT'}],'数值记录');
 e.newRecord('T_QUANTITY_NOTES',{name:'有界资料',amount:'quantity'},'note');e.newRecord('M_QUANTITIES',{owner_table:'T_QUANTITY_NOTES',owner_row_uuid:'note',owner_field:'amount',quantity_mode:'range',minimum:0,maximum:2,unit_ref:'years',value_state:'known'},'quantity');
 const c=context(e),heading=c.references.find(r=>r.tableId==='T_QUANTITY_NOTES').formCode;apply(e,c,section(c,'T_QUANTITY_NOTES',{amount:'数值：0；单位：岁'},{heading}));assert.equal(Object.keys(e.rows('M_QUANTITIES')).length,1);assert.equal(e.rows('M_QUANTITIES').quantity.states.minimum,'unset');const compiled=compileWorkbookPayload(e.mechanicalPayload()).tables.T_QUANTITY_NOTES[0];assert.equal(compiled.amount.value,0);
 e.set('M_QUANTITIES#quantity.quantity_mode','formula');e.set('M_QUANTITIES#quantity.formula_ref','registered-formula');assert.throws(()=>apply(e,context(e),section(context(e),'T_QUANTITY_NOTES',{amount:'数值：1；单位：岁'},{heading})),/已有精确值或执行规则/);assert.equal(e.rows('M_QUANTITIES').quantity.values.formula_ref,'registered-formula');
});

test('empty and replaced lists stay empty/current through mechanical export and canonical save/load while historical rows remain',()=>{
 const e=engine();e.registerTable('T_LIST_NOTES',[{key:'name',label:'名称',type:'TEXT'},{key:'items',label:'条目',type:'CHILD_REF',ref:'M_LIST_VALUES'}],'行旅列表');let parentId;
 const cases=[['甲；数值：0；布尔：否',['甲',0,false]],['无',[]],['乙；丙',['乙','丙']]];
 for(const [index,[value,expected]]of cases.entries()){
  const c=context(e),heading=index?c.references.find(r=>r.tableId==='T_LIST_NOTES').formCode:undefined,result=acceptReply(e,reply(section(c,'T_LIST_NOTES',{...(!index?{name:'渡口清单'}:{}),items:value},{heading})),'tisya-list-turn-'+index);assert.equal(result.result.operations[0].status,'COMMITTED');parentId??=Object.keys(e.rows('T_LIST_NOTES'))[0];
  const stored=JSON.stringify(e.data),payload=e.mechanicalPayload(),compiled=compileWorkbookPayload(payload);assert.deepEqual(compiled.tables.T_LIST_NOTES[0].items,expected);assert.deepEqual(compileWorkbookPayload(JSON.parse(JSON.stringify(payload))).tables.T_LIST_NOTES[0].items,expected);const restored=new Runtime(JSON.parse(stored));assert.deepEqual(compileWorkbookPayload(restored.mechanicalPayload()).tables.T_LIST_NOTES[0].items,expected);assert.equal(JSON.stringify(e.data),stored);
 }
 assert.equal(Object.keys(e.rows('M_LIST_VALUES')).length,5);assert.equal(e.rows('T_LIST_NOTES')[parentId].values.items.length,2);
});

test('mechanical export distinguishes absent legacy parent cells from explicit null states and honors multi-item child references',()=>{
 const e=engine();e.registerTable('T_IMPORT_NOTES',[{key:'name',label:'名称',type:'TEXT'},{key:'items',label:'条目',type:'CHILD_REF',ref:'M_LIST_VALUES'},{key:'description',label:'说明',type:'TEXT'}],'导入记录');e.newRecord('T_IMPORT_NOTES',{name:'旧来源'},'note');
 for(const [index,text]of ['甲','乙'].entries())e.newRecord('M_LIST_VALUES',{owner_table:'T_IMPORT_NOTES',owner_row_uuid:'note',owner_field:'items',sequence:index+1,item_type:'text',text_value:text,value_state:'known'},'item-'+index);
 const compile=()=>compileWorkbookPayload(e.mechanicalPayload()).tables.T_IMPORT_NOTES[0];assert.deepEqual(compile().items,['甲','乙']);
 for(const state of ['unset','unknown','none','cleared','not_applicable']){e.set('T_IMPORT_NOTES#note.items',null,state);const row=compile();assert.equal(row.items,null);assert.equal(row.__value_states.items,state);assert.equal(Object.keys(e.rows('M_LIST_VALUES')).length,2);const restored=new Runtime(JSON.parse(JSON.stringify(e.data)));assert.equal(compileWorkbookPayload(restored.mechanicalPayload()).tables.T_IMPORT_NOTES[0].__value_states.items,state);}
 e.set('T_IMPORT_NOTES#note.items',['item-1'],'known');assert.deepEqual(compile().items,['乙']);e.set('T_IMPORT_NOTES#note.items',['item-0','item-1'],'known');assert.deepEqual(compile().items,['甲','乙']);
 // A scalar field never becomes a CHILD_REF selector solely because its value
 // happens to look like a child ID.
 e.set('T_IMPORT_NOTES#note.description','unrelated');e.newRecord('M_LIST_VALUES',{owner_table:'T_IMPORT_NOTES',owner_row_uuid:'note',owner_field:'description',sequence:1,item_type:'text',text_value:'旧结构来源',value_state:'known'},'legacy-scalar');assert(e.mechanicalPayload().child_tables.M_LIST_VALUES.some(row=>row.row_uuid==='legacy-scalar'));
});


test('custom partition business tables remain writable when empty, including journal/receipt names, and round trip real typed values',()=>{
 for(const [index,id]of ['NEUTRAL_CUSTOM','TRAVEL_JOURNAL','TRAVEL_RECEIPT'].entries()){
  const e=engine(),label='自定义业务'+index;e.registerTable(id,[{key:'name',label:'名称',type:'TEXT',required:true},{key:'amount',label:'金额',type:'NUMBER'},{key:'active',label:'启用',type:'BOOLEAN'}],label);Object.assign(e.data.schema[id],{partition:'CUSTOM',sheet:'规则与执行'});
  assert(materials(e).tisya_material_cell_prompts.includes('@TABLE('+label+')\n'));
  const c=context(e),result=acceptReply(e,reply(section(c,id,{name:'中性业务'+index+' | P1',amount:'0 | P2',active:'否 | P2'})),'custom-business-'+index);assert.equal(result.result.operations[0].status,'COMMITTED',JSON.stringify(result.result));const row=Object.values(e.rows(id))[0];assert.equal(row.values.amount,0);assert.equal(row.values.active,false);assert.equal(row.metadata.amount.source_pointer.paragraph_reference,'P2');
  const slots=materials(e);assert(slots.tisya_material_cell_prompts.includes('@TABLE('+label+')\n'));assert(Object.values(slots).join('\n').includes('中性业务'+index));
  e.data.schema[id].program_owned=true;assert(!materials(e).tisya_material_cell_prompts.includes('@TABLE('+label+')\n'));assert.equal(Object.values(e.rows(id))[0].values.amount,0);
 }
});


test('main inline cell references share field visibility while readable derived fields and authorized author/creation paths remain available',()=>{
 const e=engine();e.data.runtime.scope={...scope,audience:'character'};
 e.registerTable('T_COORD_TARGET',[{key:'name',label:'名称',type:'TEXT'},{key:'secret',label:'保密数值',type:'NUMBER',lock_level:'D'},{key:'computed',label:'汇总值',type:'NUMBER',read_only:true},{key:'internal',label:'程序数值',type:'NUMBER',program_owned:true},{key:'omitted',label:'未公开数值',type:'NUMBER',prompt_omit:true},{key:'true_name',label:'真名',type:'TEXT'},{key:'true_name_lock',label:'真名锁级',type:'TEXT'}],'中性坐标对象');
 e.newRecord('T_COORD_TARGET',{name:'对象甲',secret:9,computed:0,internal:4,omitted:3,true_name:'密名甲',true_name_lock:'D'},'target');e.set('T_COORD_TARGET#target.computed',0,'derived');
 e.registerTable('T_COORD_OWNER',[{key:'name',label:'名称',type:'TEXT'},{key:'link',label:'关联格',type:'CHILD_REF',ref:'M_FIELD_REFERENCES',source_type:'TEXT'}],'中性坐标引用');
 const c=context(e),target=c.references.find(r=>r.tableId==='T_COORD_TARGET').display;
 assert(!Object.values(materials(e)).join('\n').includes('密名甲'));
 for(const [index,label]of ['保密数值','程序数值','未公开数值','真名'].entries()){
  const result=acceptReply(e,reply(section(c,'T_COORD_OWNER',{name:'受限引用'+index,link:target+' → '+label})),'blocked-coordinate-'+index);assert.equal(result.result.operations[0].status,'FAILED');assert.match(result.result.operations[0].error.message,/本次不可读/);
 }
 assert.equal(Object.keys(e.rows('T_COORD_OWNER')).length,0);assert.equal(Object.keys(e.rows('M_FIELD_REFERENCES')).length,0);
 let result=acceptReply(e,reply(section(c,'T_COORD_OWNER',{name:'可读汇总',link:target+' → 汇总值'})),'readable-coordinate');assert.equal(result.result.operations[0].status,'COMMITTED');assert(Object.values(e.rows('M_FIELD_REFERENCES')).some(r=>r.values.target_field==='computed'));
 e.data.runtime.scope={...scope,audience:'author'};const author=context(e);result=acceptReply(e,reply(section(author,'T_COORD_OWNER',{name:'作者核对',link:target+' → 真名'})),'author-coordinate');assert.equal(result.result.operations[0].status,'COMMITTED');assert(Object.values(e.rows('M_FIELD_REFERENCES')).some(r=>r.values.target_field==='true_name'));
 e.data.runtime.scope={...scope,audience:'character'};const creation=context(e,{task:'tableGenesis',operationId:'explicit-creation-coordinate'});apply(e,creation,section(creation,'T_COORD_OWNER',{name:'授权创作资料',link:target+' → 保密数值'}));assert(Object.values(e.rows('M_FIELD_REFERENCES')).some(r=>r.values.target_field==='secret'));
});


test('canonical headings that collide with legacy aliases are rejected instead of selecting the first record',()=>{
 const e=engine();e.registerTable('T_ALIAS_FIXTURE',[{key:'name',label:'名称',type:'TEXT'},{key:'instance_name',label:'实例名',type:'TEXT'},{key:'count',label:'计数',type:'NUMBER'}],'中性别名业务');e.newRecord('T_ALIAS_FIXTURE',{instance_name:'甲',count:11},'first-row');e.newRecord('T_ALIAS_FIXTURE',{name:'第1项',count:22},'second-row');e.newRecord('T_ALIAS_FIXTURE',{instance_name:'乙',count:33},'third-row');
 const c=context(e),refs=c.references.filter(r=>r.tableId==='T_ALIAS_FIXTURE'),first=refs.find(r=>r.recordId==='first-row'),second=refs.find(r=>r.recordId==='second-row'),third=refs.find(r=>r.recordId==='third-row');assert.equal(first.legacyDisplay,second.display);
 const before=structuredClone(e.rows('T_ALIAS_FIXTURE'));
 for(const [i,heading] of [second.display,third.legacyDisplay].entries()){
  const raw=reply(section(c,'T_ALIAS_FIXTURE',{count:'0 | P1'},{heading}));
  const result=acceptReply(e,raw,'alias-'+i);
  assert.equal(result.result.operations[0].status,'FAILED');
  assert.match(result.result.operations[0].error.message,/已有记录ID或新增表ID/);
  assert.deepEqual(e.rows('T_ALIAS_FIXTURE'),before);
  assert.equal(e.data.runtime.sources['main/alias-'+i+'@1'].reply_raw,raw);
 }
 const actual=acceptReply(e,reply(section(c,'T_ALIAS_FIXTURE',{count:'0 | P2'},{heading:third.formCode})),'unique-code');
 assert.equal(actual.result.operations[0].status,'COMMITTED');assert.equal(e.rows('T_ALIAS_FIXTURE')['third-row'].values.count,0);
 // In a corrupt index two different records may claim one number. Block only the ambiguous group.
 const partial=context(e,{operationId:'alias-partial'});
 partial.references.find(r=>r.recordId==='first-row').formCode=second.formCode;
 const accepted=acceptMatrixSheets(partial,{state:e.data},{partial:true,blocks:{title:'局部修订',body:'中性依据',
  cells:section(partial,'T_ALIAS_FIXTURE',{count:'1'},{heading:second.formCode})+'\n'+section(partial,'T_ALIAS_FIXTURE',{count:'5'},{heading:third.formCode})}});
 assert.equal(accepted.acceptance.acceptedCount,1);assert.equal(accepted.acceptance.pending.length,1);
 assert.match(accepted.acceptance.pending[0].reason,/标题有歧义/);assert.equal(accepted.acceptance.pending[0].tableId,null);
 applyMatrixChanges(e,accepted.proposal.matrix.changes);
 assert.equal(e.rows('T_ALIAS_FIXTURE')['first-row'].values.count,11);assert.equal(e.rows('T_ALIAS_FIXTURE')['second-row'].values.count,22);
 assert.equal(e.rows('T_ALIAS_FIXTURE')['third-row'].values.count,5);
});

test('approved form projection exposes 697 root fields, every common unit and shared aliases without default units',()=>{
 const e=engine(),ids=['cells','archive','proposals'].flatMap(block=>materialFormTables(e,{},scope,block));
 const forms=['cells','archive','proposals'].map(block=>context(e,{tableIds:materialFormTables(e,{},scope,block)}));
 const roots=[...new Map(forms.flatMap(c=>c.catalog.templates.filter(t=>ids.includes(t.id))).map(t=>[t.id,t])).values()];
 assert.equal(roots.reduce((n,t)=>n+t.fields.length,0),697);
 const added=new Set(['plot_lines','arc_nodes','motif_kind']);
 const projected=roots.flatMap(t=>t.fields.filter(f=>added.has(f.key)).map(f=>[t.id,f.row,f.key,f.label]));
 assert.deepEqual(projected,[
  ['T_DYN_EVENTS',47,'plot_lines','所属剧情线'],
  ['T_DYN_EVENTS',48,'arc_nodes','关联纲要节点'],
  ['T_DYN_CLUES',26,'motif_kind','照应类型']
 ]);
 const form=forms[0].form;
 // Inline cross-references in the guide are not section boundaries.
 const sections=[...form.matchAll(/^\[FORM\.(\w+)\]$/gm)];
 assert.deepEqual(sections.map(match=>match[1]),['GUIDE','DICTIONARY','ENUMS','ALL_TABLES']);
 const [guideAt,dictionaryAt,enumsAt,allTablesAt]=sections.map(match=>match.index);
 const formatsAt=form.indexOf('公共@格式'),unitsAt=form.indexOf('\n单位表\n');
 const registerAt=form.indexOf('@TABLE(单位定义)\n【un】',allTablesAt),ratioAt=form.indexOf('@TABLE(单位换算比率)\n【ur】',allTablesAt);
 assert(formatsAt>guideAt&&formatsAt<dictionaryAt);assert(unitsAt>dictionaryAt&&unitsAt<enumsAt);assert(registerAt>allTablesAt&&registerAt<ratioAt);
 for(const unit of ['纳秒','光年','微克','英亩','液量盎司','视口高度单位','百万分比','开尔文','美元'])assert(form.includes(unit),unit);
 for(const marker of ['3米（推荐）','7岁（推荐）','单位 米','各归','另填','不复写'])assert(!form.includes(marker),marker);
 for(const label of ['身高（@QTY；稳定身高）','体重（@QTY；稳定体重）','发色（稳定发色）','瞳色（稳定瞳色）','语速（惯常说话快慢）'])assert(form.includes(label),label);
 for(const old of ['overall_physique','fatal_fracture_points','emotion_handling','ability_costs_limits','unique_narrative_role','past_current_boundary','promises_tacit','stage_validity','relative_anchor'])assert(!e.data.schema.T_CHAR_DOSSIER?.fields.some(f=>f.key===old)&&!Object.values(e.data.schema).some(t=>t.fields.some(f=>f.key===old)),old);
});

test('current observations store exact P evidence and reject unknown paragraphs without business writes',()=>{
 const e=engine(),c=context(e),cells=section(c,'T_CHAR_DOSSIER',{name:'阿青',negotiation_conditions:'否，P2'});
 const result=acceptReply(e,reply(cells),'condition-p2');assert.equal(result.result.operations[0].status,'COMMITTED',JSON.stringify(result.result));
 const person=Object.values(e.rows('T_CHAR_DOSSIER'))[0],condition=child(e,person,'negotiation_conditions','M_CONDITIONS');assert.equal(condition.observed_result,false);assert.equal(condition.narrative,'P2');assert.equal(person.metadata.negotiation_conditions.source_pointer.paragraph_reference,'P2');
 const before=JSON.stringify({people:e.data.tables.T_CHAR_DOSSIER,conditions:e.data.tables.M_CONDITIONS}),bad=acceptReply(e,reply(section(context(e), 'T_CHAR_DOSSIER',{name:'阿白',negotiation_conditions:'是，P9'})),'condition-p9');assert.equal(bad.result.operations[0].status,'FAILED');assert.equal(JSON.stringify({people:e.data.tables.T_CHAR_DOSSIER,conditions:e.data.tables.M_CONDITIONS}),before);
});


test('visible history removes repeated event prose and excerpts without mutating authority',()=>{
 const e=engine(),raws=[];
 for(const [id,values] of [
  ['visible-meta',{title:'有元数据',spine_digest:'已经可见的过程',fact_adoption_status:'来源明示'}],
  ['visible-only',{title:'无补充',spine_digest:'已经可见的另一过程'}],
  ['outside',{title:'窗口外',spine_digest:'旧过程只写一次',impact:'旧影响只写一次'}]
 ]){
  const raw=reply('').replace('渡口登记了来客的姓名。',values.title+'登记了来客的姓名。');
  acceptReply(e,raw,id);raws.push(raw);
  e.newRecord('T_DYN_EVENTS',{...values,short_code:id},id);
  const sourceKey='main/'+id+'@1';
  e.rows('T_DYN_EVENTS')[id].metadata.spine_digest={source_pointer:{source_key:sourceKey,paragraph_reference:'P1'}};
 }
 const visible=e.rows('T_DYN_EVENTS')['visible-meta'];
 const sourceKey=visible.metadata.spine_digest.source_pointer.source_key;
 const before=structuredClone({events:e.rows('T_DYN_EVENTS'),fragments:e.rows('T_SYS_SOURCE_FRAGMENTS'),sources:e.data.runtime.sources});
 const projected=materials(e,{...scope,visible_history:raws.slice(0,2)},'登记');
 const archive=projected.tisya_material_memory_archive,excerpt=projected.tisya_material_memory_excerpt;
 assert(archive.includes('visible-meta')&&archive.includes('来源明示'));
 assert(!archive.includes('已经可见的过程'));
 assert(!archive.includes('无补充'));
 assert(archive.includes('outside')&&archive.includes('旧过程只写一次'));
 assert.equal(archive.split('旧影响只写一次').length-1,1);
 assert(!excerpt.includes('有元数据登记')&&!excerpt.includes('无补充登记'));
 assert(excerpt.includes('窗口外登记'));
 const still=materials(e,{...scope,visible_history:[]},'登记');
 assert(still.tisya_material_memory_excerpt.includes('有元数据登记'));
 assert(still.tisya_material_memory_archive.includes('已经可见的过程'));
 assert.deepEqual({events:e.rows('T_DYN_EVENTS'),fragments:e.rows('T_SYS_SOURCE_FRAGMENTS'),sources:e.data.runtime.sources},before);
 assert(sourceKey);
});

test('brace-free colon templates are actual accepted reply syntax while legacy braces remain replayable',()=>{
 const e=engine();e.registerTable('COLON_FORM',[{key:'name',label:'名称',type:'TEXT',required:true},{key:'count',label:'计数',type:'NUMBER'}],'冒号表');
 const c=context(e),form=c.form,t=c.catalog.templates.find(t=>t.id==='COLON_FORM'),name=t.fields.find(f=>f.key==='name'),count=t.fields.find(f=>f.key==='count');assert(!/[{}]/.test(form));assert.match(form,/每行写“序号：值”/);assert.match(form,/枚举表[\s\S]*类别：/);
 const raw=reply('【冒号表／1】\n'+name.row+'：阿青 | P1\n'+count.row+'：0 | P1'),result=acceptReply(e,raw,'colon-current');assert.equal(result.result.operations[0].status,'COMMITTED',JSON.stringify(result.result));assert.equal(e.rows('COLON_FORM')['main/colon-current@1']?.values?.name??Object.values(e.rows('COLON_FORM'))[0]?.values.name,'阿青');
 const legacy=reply('【冒号表／2】\n'+name.row+'{旧记录} | P1\n'+count.row+'{2} | P1'),old=acceptReply(e,legacy,'colon-legacy');assert.equal(old.result.operations[0].status,'COMMITTED',JSON.stringify(old.result));
});

test('four form blocks are unique, ordered and do not duplicate cells sections',()=>{
 const e=engine(),form=materials(e).tisya_material_cell_prompts;
 for(const marker of ['[FORM.GUIDE]','[FORM.DICTIONARY]','[FORM.ENUMS]','[FORM.ALL_TABLES]'])assert.equal(form.split('\n').filter(line=>line===marker).length,1,marker);
 assert.equal(form.split('公共@格式').length-1,1);assert.equal(form.split('@TABLE(人物原点档案)\n【ch】').length-1,1);const allTables=form.slice(form.indexOf('[FORM.ALL_TABLES]'));assert.equal(allTables.split('@TABLE(单位定义)\n【un】').length-1,1);
 const positions=['[FORM.GUIDE]','[FORM.DICTIONARY]','[FORM.ENUMS]','[FORM.ALL_TABLES]'].map(marker=>form.split('\n').indexOf(marker));assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
});

test('six-step guide preserves identity semantics and uses description as the only new source prefix',()=>{
 const e=engine(),c=context(e),guide=c.instructions;
 for(const marker of ['1 @WRITE','2 @MISSING','3 @IDENTITY','4 @REFERENCE','5 @OWN','6 @TYPE'])assert(guide.includes(marker),marker);
 for(const marker of ['关系不拟名称','态度标签、证据、生效时间随剧情更新','旧节点保留当时状态','物品模板共用一份','当前场景延续','新增只写【表ID】','修订照抄已有记录ID，如【Ch01】','修订只填变化字段','表现、当前值、有效性或时效','唯一同名场景按修订只填本轮变化','@RULE、@EFFECT 的原文用“描述：”起头'])assert(guide.includes(marker),marker);
 assert(!guide.includes('原文：当晚'));assert(!guide.includes('只填本轮已发生的变化'));assert.equal(guide.split('\n').filter(line=>/^\d @/.test(line)).length,6);
});

test('forward table-only origin and type references bind to same-batch same-name registrations',()=>{
 const e=engine(),c=context(e,{operationId:'forward-table-labels'}),registrations=[],expected=[];
 for(const name of ['合成甲','合成乙','合成丙','合成丁']){
  registrations.push(section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:name,origin_record_ref:'人物原点档案'},{number:registrations.length+1}));expected.push(name);
 }
 registrations.push(section(c,'T_SYS_ENTITIES',{kind:'item',instance_name:'合成物品',origin_record_ref:'物品技能配方',type_ref:'物品技能配方'},{number:5}));
 const later=[...expected.map((name,index)=>section(c,'T_CHAR_DOSSIER',{name},{number:index+1})),section(c,'T_STATIC_ITEMS_SKILLS',{name:'合成物品'})];
 apply(e,c,[...registrations,...later].join('\n'));const dossiers=Object.values(e.rows('T_CHAR_DOSSIER'));
 for(const name of expected){const entity=Object.values(e.rows('T_SYS_ENTITIES')).find(row=>row.values.name===name),dossier=dossiers.find(row=>row.values.name===name),origin=child(e,entity,'origin_record_ref','M_FIELD_REFERENCES');assert.equal(origin.target_row_uuid,dossier.values.row_uuid);}
 const item=Object.values(e.rows('T_SYS_ENTITIES')).find(row=>row.values.instance_name==='合成物品'),skill=Object.values(e.rows('T_STATIC_ITEMS_SKILLS'))[0];assert.equal(child(e,item,'type_ref','M_FIELD_REFERENCES').target_row_uuid,skill.values.row_uuid);
});

test('forward table-only references still reject missing or ambiguous same-name registrations',()=>{
 for(const duplicate of [false,true]){
  const e=engine(),c=context(e,{operationId:'forward-invalid-'+duplicate}),cells=[section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客',origin_record_ref:'人物原点档案'}),section(c,'T_CHAR_DOSSIER',{name:duplicate?'合成来客':'其他档案'}),...(duplicate?[section(c,'T_CHAR_DOSSIER',{name:'合成来客'},{number:2})]:[])].join('\n');assert.throws(()=>apply(e,c,cells),/关联名称|重名/);
 }
});

test('collectErrors reports numeric and all independent forward-reference failures in one pass',()=>{
 const e=engine(),c=context(e,{operationId:'all-independent-errors'}),cells=[
  section(c,'T_DYN_HOLDINGS_INVENTORY',{item_ref:'合成物品',instance_name:'背包',quantity:'不是数字'}),
  section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'缺失甲',origin_record_ref:'人物原点档案'},{number:1}),
  section(c,'T_SYS_ENTITIES',{kind:'character',instance_name:'缺失乙',origin_record_ref:'人物原点档案'},{number:2}),
  section(c,'T_SYS_ENTITIES',{kind:'item',instance_name:'缺失物品',type_ref:'物品技能配方'},{number:3})
 ].join('\n');
 let error;try{acceptMatrixSheets(c,{state:e.data},{blocks:{title:'错误汇总',body:'有据资料',cells},collectErrors:true});}catch(caught){error=caught;}
 assert(error);assert(error.details.issues.length>=4,JSON.stringify(error.details));assert.match(error.message,/数量/);assert.match(error.message,/对象与实例注册／1/);assert.match(error.message,/对象与实例注册／2/);assert.match(error.message,/物品技能配方/);
});

test('same-batch character registration binds its own named dossier once, in either order and on the next turn',()=>{
 for(const reverse of [false,true]){
  const e=engine();
  for(let i=1;i<=2;i++){
   const c=context(e,{operationId:'named-character-'+i});
   const dossier=section(c,'T_CHAR_DOSSIER',{name:'青禾'});
   const subject=section(c,'T_SYS_ENTITIES',{kind:'人物',instance_name:'青禾',origin_record_ref:'青禾'});
   apply(e,c,(reverse?[subject,dossier]:[dossier,subject]).join('\n'));
   const subjects=Object.values(e.rows('T_SYS_ENTITIES')),dossiers=Object.entries(e.rows('T_CHAR_DOSSIER'));
   assert.equal(subjects.length,1);assert.equal(dossiers.length,1);
   assert.equal(subjects[0].values.kind,'character');
   const link=child(e,subjects[0],'origin_record_ref','M_FIELD_REFERENCES');
   assert.equal(link.target_table,'T_CHAR_DOSSIER');assert.equal(link.target_row_uuid,dossiers[0][0]);
   assert.equal(Object.values(e.rows('M_FIELD_REFERENCES')).filter(x=>x.values.owner_field==='origin_record_ref').length,1);
  }
 }
});

test('a named character origin cannot silently collapse ambiguous dossiers',()=>{
 const e=engine(),c=context(e),before=structuredClone(e.data);
 const text=[section(c,'T_SYS_ENTITIES',{kind:'人物',instance_name:'青禾',origin_record_ref:'青禾'}),
   section(c,'T_CHAR_DOSSIER',{name:'青禾'}),section(c,'T_CHAR_DOSSIER',{name:'青禾'},{number:2})].join('\n');
 assert.throws(()=>apply(e,c,text),/重名|重复|同一|不唯一/);assert.deepEqual(e.data,before);
});

test('observation punctuation is normalized only inside evidence and survives acceptance',()=>{
 for(const [i,raw] of ['是, P1,P2','是，Ｐ１、P２','是 , P1， P2','是，P1．.P2','？','?'].entries()){
  const e=engine(),c=context(e),name='甲，乙,丙？';
  assert.doesNotMatch(c.form,/中文逗号/);
  const cells=section(c,'T_CHAR_DOSSIER',{name:name+' ｜ P1．．P2',negotiation_conditions:raw});
  const result=acceptReply(e,reply(cells),'width-'+i).result.operations[0];
  assert.equal(result.status,'COMMITTED',JSON.stringify(result));
  const person=Object.values(e.rows('T_CHAR_DOSSIER'))[0];
  assert.equal(person.values.name,name);
  if(i>=4){assert.equal(Object.keys(e.rows('M_CONDITIONS')).length,0);continue;}
  const condition=child(e,person,'negotiation_conditions','M_CONDITIONS');
  assert.equal(condition.observed_result,true);
  assert.equal(condition.narrative,i===3?'P1..P2':'P1、P2');
  assert.equal(person.metadata.negotiation_conditions.source_pointer.paragraph_reference,condition.narrative);
 }
});
test('observation syntax rejects prose, doubled commas and out-of-range short endpoints',()=>{
 for(const raw of ['描述：P1','是,,P2','否，P1．．9','是，P1,P3','否, P2，']){
  const e=engine(),cells=section(context(e),'T_CHAR_DOSSIER',{name:'阿青',negotiation_conditions:raw});
  assert.equal(acceptReply(e,reply(cells),'bad-width').result.operations[0].status,'FAILED',raw);
  assert.equal(Object.keys(e.rows('T_CHAR_DOSSIER')).length,0);
 }
});

test('scene festival only appears for a visible calendar or a writable same-batch table',()=>{
 const e=engine(),scene='T_DYN_SCENE_SPACE',calendar='T_STATIC_CALENDAR_CYCLES';
 const send=(ids=[scene])=>context(e,{tableIds:ids,expandReferences:'children'}).form;
 assert.doesNotMatch(send(),/^12：生效节庆/m);
 assert.match(send([scene,calendar]),/^12：生效节庆/m);
 assert.match(context(e).form,/披露权限（授权明确才填全四项/);
 e.newRecord(calendar,{name:'灯会'},'festival');
 assert.match(send(),/^12：生效节庆/m);
 e.rows(calendar).festival.values.deleted=true;
 assert.doesNotMatch(send(),/^12：生效节庆/m);
});

test('main scene emits row 9 only with a visible time anchor and keeps manual validation',()=>{
 const e=engine(),scene='T_DYN_SCENE_SPACE',anchors='T_SYS_TIME_ANCHORS';
 const sectionFor=c=>c.formSections.find(s=>s.tableId===scene).text;
 const c=context(e);
 assert.doesNotMatch(sectionFor(c),/^9：/m);
 assert.match(sectionFor(c),/^10：精确时间来源/m);
 assert.equal(c.catalog.templates.find(t=>t.id===scene).fields.find(f=>f.key==='time_anchor_id').row,9);
 assert.match(sectionFor(context(e,{task:'tableGenesis'})),/^9：时间锚身份/m);
 const invalid=acceptReply(e,reply('【当前场景与时钟／1】\n3：清晨\n9：虚构锚'),'invalid-anchor');
 assert.equal(invalid.result.operations[0].status,'FAILED');
 assert.equal(Object.keys(e.rows(scene)).length,0);
 e.newRecord(anchors,{},'sample-anchor');
 assert.match(sectionFor(context(e)),/^9：时间锚身份/m);
 e.rows(anchors)['sample-anchor'].values.deleted=true;
 assert.doesNotMatch(sectionFor(context(e)),/^9：/m);
});

test('bracketed references resolve visible numbers and exact same-batch headings, never guessed names',()=>{
 const e=engine();
 e.registerTable('ASSIGNMENTS',[{key:'name',label:'事项',type:'TEXT'},{key:'person',label:'来客',type:'REF',ref:'T_SYS_ENTITIES'},{key:'item',label:'货物',type:'REF',ref:'T_STATIC_ITEMS_SKILLS'}],'登记事项');
 const first=context(e);
 apply(e,first,section(first,'T_CHAR_DOSSIER',{name:'小荷'}));
 const [entity]=Object.keys(e.rows('T_SYS_ENTITIES')),c=context(e);
 const assignment=(person,item)=>section(c,'ASSIGNMENTS',{name:'签收',person,item});
 const full=assignment('【Fr01】','［物品技能配方/１］')+'\n'+section(c,'T_STATIC_ITEMS_SKILLS',{name:'纸包'});
 assert.doesNotMatch(materials(e).tisya_material_cell_prompts,/【Fr01】/);
 apply(e,c,full);
 const row=Object.values(e.rows('ASSIGNMENTS'))[0];
 assert.equal(row.values.person,entity);
 assert.equal(e.rows('T_STATIC_ITEMS_SKILLS')[row.values.item].values.name,'纸包');
 const next=context(e);
 const check=(person,item)=>acceptMatrixSheets(next,{state:e.data},{blocks:{cells:assignment(person,item)}});
 for(const person of ['【En01】','【Ch01】','【Fr01】'])assert.doesNotThrow(()=>check(person,'【It01】'));
 for(const person of ['【Fr99】','【It01】','【不存在／1】'])assert.throws(()=>check(person,'【It01】'));
 assert.throws(()=>check('【Ch01】','【物品技能配方／1】'));
 assert.equal(Object.keys(e.rows('T_SYS_ENTITIES')).length,1);
 e.rows('T_SYS_ENTITIES')[entity].values.origin_record_ref='mismatch';
 assert.throws(()=>check('【Fr01】','【It01】'));
});

test('an explicit age unit after a separator remains an exact age without guessing units',()=>{
 for(const raw of ['数值：16；岁','数值: 16; 岁']){
  const e=engine(),c=context(e);
  apply(e,c,section(c,'T_CHAR_DOSSIER',{name:'旅客',age_raw:raw}));
  const person=Object.values(e.rows('T_CHAR_DOSSIER'))[0];
  assert.equal(child(e,person,'age_raw','M_QUANTITIES').value,16);
 }
 for(const raw of ['数值：16；','数值：16；岁；未知','数值：16；千米']){
  const e=engine(),c=context(e);
  assert.throws(()=>apply(e,c,section(c,'T_CHAR_DOSSIER',{name:'旅客',age_raw:raw})));
 }
});

test('cells do not offer future archive refs but archive can link a new event in the same group',()=>{
 const e=engine(),contextFor=tableIds=>context(e,{tableIds,expandReferences:'children'}).form;
 const cells=['T_DYN_RELATION_AXES'];
 assert.doesNotMatch(contextFor(cells),/依据事件（/);
 assert.match(contextFor(['T_DYN_EVENTS','T_DYN_COGNITION']),/相关事件（@事件号/);
 e.newRecord('T_DYN_EVENTS',{short_code:'01',title:'晨雨'},'rain');
 assert.match(contextFor(cells),/依据事件（@事件号/);
});

test('quantity labels require an explicit matching dimension and an exact numeric value',()=>{
 const e=engine(),c=context(e);
 apply(e,c,section(c,'T_CHAR_DOSSIER',{name:'小荷',height:'长度：175；单位：厘米',weight:'质量:62;单位:千克'}));
 const person=Object.values(e.rows('T_CHAR_DOSSIER'))[0];
 assert.equal(child(e,person,'height','M_QUANTITIES').value,175);
 assert.equal(child(e,person,'weight','M_QUANTITIES').value,62);
 for(const height of ['质量：175；单位：厘米','长度：175','备注：175；单位：厘米','长度：约175；单位：厘米']){
  const x=engine(),y=context(x);
  assert.throws(()=>apply(x,y,section(y,'T_CHAR_DOSSIER',{name:'小荷',height})));
 }
});

test('inline decision fields show evidence format only on the main model sheet',()=>{
 const e=engine(),c=context(e);
 for(const label of ['8：接受条件','9：完成条件','19：物理状态'])assert.ok(c.form.includes(label+'（是/否，段号选填）'),label);
 assert.ok(context(e,{task:'tableGenesis'}).form.includes('（@OBS）'));
});

test('dossier location resolves a place and never a same-name character',()=>{
 const e=engine(),c=context(e);
 assert.ok(c.form.includes('当前位置（@REF(地点底档)'));
 apply(e,c,[section(c,'T_CHAR_DOSSIER',{name:'青桥',current_location_ref:'青桥',current_sub_location:'门口'}),section(c,'T_STATIC_PLACES',{name:'青桥'})].join('\n'));
 const person=Object.values(e.rows('T_CHAR_DOSSIER'))[0].values;
 assert.equal(person.current_location_ref,Object.keys(e.rows('T_STATIC_PLACES'))[0]);
 assert.equal(person.current_sub_location,'门口');
 const next=context(e);
 apply(e,next,section(next,'T_CHAR_DOSSIER',{name:'小江',current_location_ref:'石桥'}));
 const other=Object.values(e.rows('T_CHAR_DOSSIER')).find(r=>r.values.name==='小江');
 assert.equal(e.rows('T_STATIC_PLACES')[other.values.current_location_ref].values.name,'石桥');
});

test('main sheets constrain field numbers and reject a spurious inventory row without writing',()=>{
 const e=engine(),c=context(e),before=structuredClone(e.data.tables);
 assert.ok(c.form.includes('只填本表列出的行号，禁止补号。'));
 const cells='【持有与分级背包／1】\n31：是';
 assert.throws(()=>acceptMatrixSheets(c,{state:e.data},{blocks:{cells}}),/字段行号未开放/);
 assert.deepEqual(e.data.tables,before);
});

test('matching ordinal echoes retain evidence, conflicting or repeated ordinals fail',()=>{
 const heading='【人物原点档案／1】\n',name='3：小荷';
 const group=sheetSections(heading+'行号：１ | P1..P2\n'+name)[0];
 assert.equal(group.ordinalEvidence.trim(),'| P1..P2');
 assert.deepEqual(group.lines,[name]);
 const e=engine(),c=context(e);
 for(const prefix of ['序号：2','序号：1\n序号：1','序号：1 附注'])assert.throws(()=>apply(e,c,heading+prefix+'\n'+name),/无法识别字段行/);
 apply(e,c,heading+'序号:1\n'+name);
 assert.equal(Object.keys(e.rows('T_CHAR_DOSSIER')).length,1);
});

test('observation note preserves wording separately from its bounded source pointer',()=>{
 for(const raw of ['是,P1；行人通行','否,P1;今日闭门','是,P1;否,P2','是,P1；另看P99','否,P9；闭门']){
  const e=engine(),cells=section(context(e),'T_STATIC_PLACES',{name:'西关',access_conditions:raw,resource_pool_ref:'无'});
  const op=acceptReply(e,reply(cells),'obs-note').result.operations[0];
  if(raw.includes('P2')||raw.includes('P9')){assert.equal(op.status,'FAILED');continue;}
  assert.equal(op.status,'COMMITTED');
  const r=Object.values(e.rows('T_STATIC_PLACES'))[0];
  assert.equal(child(e,r,'access_conditions','M_CONDITIONS').narrative,'P1；'+raw.slice(-4));
  assert.equal(r.metadata.access_conditions.source_pointer.paragraph_reference,'P1');
  assert.equal(r.values.resource_pool_ref,null);
 }
});

test('archive resolves visible committed cell groups for this reply only',()=>{
 const e=engine(),c=context(e),place=section(c,'T_STATIC_PLACES',{name:'石桥'});
 const event=section(c,'T_DYN_EVENTS',{title:'行经桥头',spine_digest:'行人过桥',location_ref:'【地点底档／1】'}).replace('】\n','】\n行号：1 | P1\n');
 const raw=cells=>reply(cells).replace('<archive/>','<archive>'+event+'</archive>');
 acceptReply(e,raw(place),'bridge-a');
 const batch=e.data.runtime.archive_queue[0];
 assert.equal(batch.status,'staged',JSON.stringify(batch.error));
 const change=batch.plan.changes.find(x=>x.tableId==='T_DYN_EVENTS');
 assert.equal(change.values.location_ref,Object.keys(e.rows('T_STATIC_PLACES'))[0]);
 acceptReply(e,raw(''),'bridge-b');
 assert.equal(e.data.runtime.archive_queue[1].status,'blocked');
});

test('only an exact new dossier name echo is omitted in review and on save',()=>{
 const e=engine(),c=context(e),text='【人物原点档案／1】\r\n序号：小荷\r\n3：小荷\r\n4：花儿';
 const doc=describeReviewForms(e.data,{cells:text}).cells,rows=doc.groups[0].rows;
 assert.equal(rows.length,2);assert.ok(rows.every(r=>!r.error));
 assert.equal(doc.text,text);
 const changed=editReviewDocument(doc,{[rows[0].start]:'青莲'});
 assert.equal(changed,'【人物原点档案／1】\r\n3：青莲\r\n4：花儿');
 for(const variant of [text.replace('序号：小荷','序号：甲'),text.replace('3：小荷','5：小荷'),text.replace('3：小荷','序号：小荷\n3：小荷')])assert.throws(()=>apply(e,c,variant),/无法识别字段行/);
 apply(e,c,text);assert.equal(Object.values(e.rows('T_CHAR_DOSSIER'))[0].values.name,'小荷');
});

test('an active holding confirmed by both ends of a transfer cannot be silently cloned when the instance link is supplied later',()=>{
 const e=engine(),H='T_DYN_HOLDINGS_INVENTORY',T='T_DYN_TRANSFERS',c=context(e);
 apply(e,c,section(c,H,{item_ref:'相纸',instance_name:'北门合照',last_transfer_ref:'1'})+'\n'+section(c,T,{holding_ref:'1',instance_ref:'北门合照',quantity:1,unit:'张'}));
 const [[id,h]]=Object.entries(e.rows(H)),transfer=e.rows(T)[h.values.last_transfer_ref];
 assert.equal(transfer.values.holding_ref,id);
 assert.ok(transfer.values.instance_ref);assert.ok(!h.values.item_instance_ref);
 const next=context(e,{operationId:'late-instance'}),name='北门合照',incoming=section(next,H,{item_ref:name,item_instance_ref:name,instance_name:name});
 const before=JSON.stringify(e.data.tables);
 assert.throws(()=>apply(e,next,incoming),/流转已关联/);
 assert.equal(JSON.stringify(e.data.tables),before);
 const code=next.references.find(r=>r.tableId===H&&r.recordId===id).formCode;
 apply(e,next,section(next,H,{item_instance_ref:name},{heading:code}));
 assert.equal(Object.keys(e.rows(H)).length,1);assert.equal(e.rows(H)[id].values.item_instance_ref,transfer.values.instance_ref);
 const another=context(e,{operationId:'second-instance'});apply(e,another,section(another,H,{item_ref:'相纸',item_instance_ref:'别的底片',instance_name:name}));
 assert.equal(Object.keys(e.rows(H)).length,2);
});

test('initial observations accept yes and no without inventing a cited paragraph',()=>{
 for(const [answer,expected] of [['是',true],['否',false]]){
  const e=engine(),c=context(e),cells=section(c,'T_CHAR_DOSSIER',{name:'临时来客',negotiation_conditions:answer});
  const result=acceptReply(e,reply(cells),'init').result.operations[0];
  assert.equal(result.status,'COMMITTED',JSON.stringify(result.error));
  const row=Object.values(e.rows('T_CHAR_DOSSIER'))[0],v=child(e,row,'negotiation_conditions','M_CONDITIONS');
  assert.equal(v.observed_result,expected);assert.equal(v.narrative??'','');
  assert.equal(row.metadata.negotiation_conditions.source_pointer.paragraph_reference,null);
 }
});
