import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneWorkspace,phoneDeskInspection} from '../engine/phone-workspace.mjs';
import {anchor,activity,readHandset,parsePlan,mainProjection,inlineHandset} from '../engine/companion-policy.mjs';
import {phonePersona,phonePlanningContext} from '../engine/phone-prompt.mjs';
import {envelope} from '../engine/reply.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {sha256} from '../engine/common.mjs';
import {fixture} from './fixtures/turn-review-host.js';
const sample={主线:'复航',章节:[{章名:'潮声',目标:'找到旧船',分拍:['雾起','灯灭'],高潮:'决定是否救人',转向:'放弃则改走陆路'}],
 伏笔:[{埋设:'绳结',回收:'再见船长'}],人物:[{姓名:'阿青',现状:'守夜',行动:'请求修灯',成长:'独担责任',高光:'冒雨点灯',交集:'向主控求援'}],
 局势:'CANARY幕后',引导:'渡口亮起一盏灯。'};
const planner='<reply><plan>'+JSON.stringify(sample)+'</plan></reply>';
const sms='<handset><sms>到码头找我。分机 019。</sms><memo>【手机纪要／1】\n1 交流：约在码头见面\n【手机联络档案／1】\n2 电话：019</memo></handset>';
const card={name:'阿青',avatar:'a',data:{extensions:{tisya_phone:{format:'tisya.phone/1',apps:[{type:'feed',id:'harbor',name:'港讯',items:[{title:'潮汐',body:'涨潮'}]}]}}}};
function setup({globals={},onRead=()=>{},binding}={}){
 const scope={binding,key:'a',chat:[],selection:'me',user:'主控',anchor:'x',tail:'y'};
 const db={contextKey:'a',revision:1,state:{runtime:{scope:{branch_ref:'main',world_ref:'w'},turn_order:[],sources:{}},tables:{T_STATIC_WORLDS:{w:{values:{name:'白帆港'}}}}}};
 const calls=[];let handler=async({route})=>route.connection==='profile:p'?planner:'<reply>'+sms+'</reply>';
 const open=()=>createPhoneWorkspace({getScope:()=>scope,database:{read:async()=>structuredClone(db),commit:async(p,g)=>{
  g();assert.equal(p.expectedRevision,db.revision);db.revision++;
  const keys=p.changes.map(c=>c.recordId);assert.equal(new Set(keys).size,keys.length);
  for(const {tableId,recordId,values,remove} of p.changes){
   const rows=db.state.tables[tableId]??={};if(remove)delete rows[recordId];else rows[recordId]={values:structuredClone(values)};
  }return structuredClone(db);
 }},getCards:()=>[card,{name:'甲',avatar:'b'}],getPersona:async()=>phonePersona({story:{},prompts:{}},{},{}),
 getPlanningContext:async(state,binding)=>{onRead();return phonePlanningContext({story:{},prompts:{}},state,globals,binding)},
 connections:()=>[{id:'profile:p'},{id:'profile:b'}],request:r=>{calls.push(r);return handler(r)}});
 const desk=open(),api=desk.companion,thread=['builtin/sms',desk.catalog.contacts[0].key],errors=[];
 function accept(){
  const rt=db.state.runtime,uid='m'+rt.turn_order.length,key='main/'+uid+'@1',body_raw='渡口重开。';
  rt.sources[key]={entry_id:uid,body_raw,body_sha256:sha256(body_raw),branch:'main',settlement:{}};rt.turn_order.push(key);db.revision++;
  return {uid,guard:()=>{},onFailure:(...a)=>errors.push(a)};
 }
 async function configure(patch){
  const {options,token}=await api.preferences();Object.assign(options,patch);await api.configure(options,token);
 }
 return {db,desk,open,scope,calls,api,accept,thread,configure,errors,request:f=>handler=f};
}
test('default sends no auxiliary calls, inline reply has unique ownership and review occurs separately',async()=>{
 const {db,api,accept,desk,calls,thread,open}=setup();
 await api.settle(db,accept());assert.equal(calls.length,0);
 await desk.defer(...thread,'今晚来吗','main');
 const before=api.before(db);assert.equal(before.directions.length,1);
 assert.match(before.directions[0].content,/今晚来吗/);
 const turn={...accept(),signature:before.signature,extra:sms};
 await api.settle(db,turn);await api.settle(db,turn);
 assert.equal((await api.preferences()).queue,0);assert.equal(calls.length,0);
 const rows=(await open().messages(...thread)).rows;assert.equal(rows.length,2);
 assert.equal(rows[1].archive.status,'pending');assert.equal(rows[1].archive.fields.phone_number,'019');
 const draft=await desk.reviewSms(...thread,0,rows[1].id);await desk.resolveSms(draft,draft.proposals,draft.memo);
 assert.equal(phoneDeskInspection(db).phones,1);assert.equal(db.state.runtime.turn_order.length,2);
});
test('two accepted turns, two private threads, one batch and independent planning, no catch-up',async()=>{
 const {api,desk,db,calls,thread,configure,accept,open}=setup();
 await desk.saveRoute('profile:b','');
 await configure({every:2,planner:{connection:'profile:p',model:'p'},planEvery:2,guide:true,intent:'海岸'});
 await desk.defer(...thread,'等船','aux');
 await desk.defer('builtin/sms',desk.catalog.contacts[1].key,'CANARY其他私聊','aux');
 await api.settle(db,accept());assert.equal(calls.length,0);
 const second=accept();await api.settle(db,second);await api.settle(db,second);
 assert.deepEqual(calls.map(r=>r.route.connection),['profile:b','profile:p']);
 assert.equal(calls[0].messages.length,23);assert.doesNotMatch(JSON.stringify(calls),/CANARY其他私聊/);
 assert.match(JSON.stringify(calls[1].messages),/渡口重开/);assert.doesNotMatch(JSON.stringify(calls[1].messages),/等船/);
 const view=await open().companion.preferences();assert.equal(view.queue,1);assert.deepEqual(view.plan,sample);
 const next=JSON.stringify(api.before(db).directions);assert.match(next,/亮起一盏灯/);assert.doesNotMatch(next,/CANARY|绳结/);
 assert.doesNotMatch(JSON.stringify(phoneDeskInspection(db)),/CANARY|阿青|profile:|等船|绳结/);
 await api.settle(db,accept());assert.equal(api.before(db).directions.length,0);
 db.state.runtime.turn_order.length=1;assert.equal((await api.preferences()).plan,null);
});
test('one public batch updates the allowed app feed. Invalid packets, edited sources and stopped calls stay local',async()=>{
 const {desk,api,db,request,accept,thread,calls,errors,scope}=setup();
 await desk.saveRoute('profile:b','');
 const {options,token}=await api.preferences();options.every=1;options.views.phone='aux';await api.configure(options,token);
 request(async()=>'<reply><handset><item n="1">港口停航</item></handset></reply>');
 await api.settle(db,accept());assert.equal(calls.length,1);
 const key=desk.catalog.apps[0].key;
 assert.equal((await desk.feedUpdates(key)).rows[0].text,'港口停航');
 await desk.defer(...thread,'收到吗','aux');
 request(async()=>'<reply><body>旧交付</body></reply>');
 await api.settle(db,accept());assert.equal(errors[0][0],'aux');assert.equal((await api.preferences()).paused.aux,true);
 await api.settle(db,accept());assert.equal(calls.length,2);
 const v=await api.preferences();request(async()=>{scope.key='b';return '<reply>'+sms+'</reply>'});
 await assert.rejects(api.run('aux',v.token),{code:'PHONE_DESK_CHANGED'});
 scope.key='a';assert.equal((await api.preferences()).queue,1);
 const last=(await desk.messages(...thread)).rows.at(-1);await desk.retract(...thread,last.id);
 assert.equal((await api.preferences()).queue,0);
});
test('turn sent through main keeps only selected views, never mutates original plans or accepts another envelope',()=>{
 const prefs={forum:{values:{view_id:'forum'}},danmaku:{values:{view_id:'danmaku'}}};
 const db={state:{tables:{T_PREF_EXTENSION_PRESENTATION:prefs}}};
 assert.deepEqual(Object.keys(mainProjection(db,{forum:'aux',danmaku:'main'}).state.tables.T_PREF_EXTENSION_PRESENTATION),['danmaku']);
 assert.equal(Object.keys(prefs).length,2);assert.throws(()=>inlineHandset(sms+sms));
 assert.throws(()=>readHandset('<reply>'+sms+'</reply>',{targets:[],privateTexts:[]}));
 assert.throws(()=>parsePlan(planner.replace('"引导"','"事件"')));assert.deepEqual(parsePlan(planner),sample);
 const {blocks}=envelope('<reply><body>1 天亮了。</body><extra>'+sms+'<cells/></extra><archive/><actions/></reply>');
 assert.equal(inlineHandset(blocks.extra),sms);
});
test('scene slots are opt-in, where ownership and branch constrain the available candidates',()=>{
 const {db}=setup(),tables=db.state.tables;
 tables.T_SYS_ENTITIES={n:{values:{name:'阿青',world_ref:'w'}}};
 tables.T_DYN_ACTIVITIES_LIFELINES={a:{metadata:{offstage_slot_task:true},values:{subject_ref:'n',status:'等待',action:'寻船'}}};
 assert.equal(activity(db,'w','me')[0].行动,'寻船');assert.equal(activity(db,'w','n').length,0);assert.equal(activity(db,'other','me').length,0);
});
test('Matrix confirms first, then supplies a committed turn to the phone once with no check-only dispatch',async()=>{
 const f=await fixture(),events=[];
 const host=createMatrixHost({...f.options,onReviewed:(db,uid)=>events.push({db,uid})});
 const scope={key:(await host.readDatabase()).contextKey,selection:'me',user:'主控'};
 const desk=createPhoneWorkspace({getScope:()=>scope,getCards:()=>[card],database:{read:host.readDatabase,commit:(patch,guard)=>host.commitDatabase(patch,{assertCurrent:guard})}});
 const api=desk.companion,thread=['builtin/sms',desk.catalog.contacts[0].key];
 await desk.defer(...thread,'约好了吗','main');
 const before=api.before(await host.readDatabase());
 f.ctx.chat.push({mes:f.reply().replace('<cells>','<extra>'+sms+'</extra><cells>')});
 await host.sync();const input=await f.draft();assert.equal(events.length,0);
 await host.confirmTurn(input);assert.equal(events.length,1);
 const {db,uid}=events[0];assert.equal(db.state.runtime.sources[anchor(db).source]?.entry_id,uid);
 await api.settle(db,{uid,signature:before.signature,extra:sms,guard:()=>{}});
 assert.equal((await desk.messages(...thread)).rows.at(-1).archive.status,'pending');
 await createMatrixHost(f.options).sync();assert.equal((await desk.messages(...thread)).rows.length,2);
});
test('no automatic resend after a missed inline response. A queued message can be held without sending it',async()=>{
 const {db,api,desk,calls,accept,thread}=setup();
 await desk.defer(...thread,'只带一次','main');
 assert.equal(api.before(db,false).directions.length,0);
 const {signature}=api.before(db);await api.settle(db,{...accept(),signature,extra:''});
 assert.equal(api.before(db).directions.length,0);
 const last=(await desk.messages(...thread)).rows.at(-1);
 assert.equal(last.pending,true);assert.equal(last.lane,undefined);
 await desk.retract(...thread,last.id);
 await desk.defer(...thread,'不要重发','aux');
 const v=await api.preferences();await api.hold(0,v.token);
 assert.equal((await api.preferences()).queue,0);
 assert.equal(calls.length,0);
});
test('a failed plan leaves the last future intact and pauses billing until a successful manual retry',async()=>{
 const {db,api,calls,request,configure,accept}=setup();
 await configure({planner:{connection:'profile:p',model:''},planEvery:1,intent:'复航'});
 await api.settle(db,accept());
 request(async()=>'<reply><plan>{}</plan></reply>');
 await api.settle(db,accept());await api.settle(db,accept());
 const failed=await api.preferences();
 assert.deepEqual(failed.plan,sample);assert.equal(failed.paused.plan,true);assert.equal(calls.length,2);
 request(async()=>planner);await api.run('plan',failed.token);
 assert.equal((await api.preferences()).paused.plan,false);assert.equal(calls.length,3);
});

const axis={编号:'潮',来源:'潮汐表',期限:'午后',必然:'涨潮',先兆:'',可变:'乘哪条船',消息:'',余波:''};
const draftDesign={复盘:'',时间主线锚:[axis],整卷:'CANARY幕后设计',本段:'撑船的孩子',照应:''};
const draftOutline={当前:'渡口',相关节点:[{编号:'潮',期限:'午后',机会:'潮要来了'}],长线:'去另一岸',本段:'问船钱',
 条目:[{编号:'船',节点:['潮'],方向:'看水线',条件:'走到渡口',收手:'不替人上船'}],笔意:'听渡口的声音',已落实:[]};
const draftPacket=(d=draftDesign,o=draftOutline)=>'<reply><design>'+JSON.stringify(d)+'</design><plan>'+JSON.stringify(sample)+'</plan><outline>'+JSON.stringify(o)+'</outline></reply>';
const progressRow={条目:'船',状态:'推进',变化:'船夫摇铃',段号:[1],未决:'谁来渡',关联节点:['潮']};
async function writing(){
 const f=setup();
 f.request(async()=>draftPacket());
 await f.configure({planner:{connection:'profile:p',model:''},planEvery:2,design:true,intent:'河上'});
 await f.api.run('plan',(await f.api.preferences()).token);
 f.next=async(text,extra='<arcprogress>'+JSON.stringify([progressRow])+'</arcprogress>')=>{
  const {edition}=f.api.before(f.db),turn=f.accept(),rt=f.db.state.runtime,key=rt.turn_order.at(-1);
  f.scope.chat.push({is_user:true,mes:text},{is_system:true,mes:'CANARY系统'},{mes:'稿',extra:{tisya_engine:{uid:turn.uid}}});
  rt.sources[key].fragments=[{chunk_text:'渡口重开。'}];
  (rt.archive??=[]).push({source_key:key,status:'formal',sequence:rt.turn_order.length,raw:'归档'+text});
  const data={...turn,edition,extra};await f.api.settle(f.db,data);return data;
 };
 return f;
}
test('a private design reaches the writer only as one outline, then replans from accepted turns, notes and formal archives',async()=>{
 const {api,db,next,calls,desk,thread,open}=await writing();
 assert.equal(calls[0].messages.length,23);
 const b=api.before(db);assert.equal(b.directions.length,1);
 assert.match(b.directions[0].content,/潮要来了/);assert.doesNotMatch(b.directions[0].content,/CANARY|绳结|给场外的创作者/);
 assert.equal(api.before(db,false).edition,null);
 await desk.defer(...thread,'CANARY待回','aux');
 const event=await next('不坐船');await api.settle(db,event);
 let v=await api.preferences();assert.deepEqual(v.progress.rows,[progressRow]);assert.equal(v.progress.input,'不坐船');
 await api.editProgress([progressRow],'CANARY请留在岸边',v.token);
 v=await api.preferences();await api.editPlan(JSON.stringify(v.plan),v.token);
 assert.match(api.before(db).directions[0].content,/船夫摇铃/);
 db.state.runtime.archive.push({...db.state.runtime.archive[0],status:'pending',raw:'CANARY待审'});
 await next('找船夫','<arcprogress/>');
 assert.equal(calls.length,2);
 const sent=JSON.stringify(calls[1].messages);
 for(const str of ['CANARY请留在岸边','船夫摇铃','归档不坐船','归档找船夫','渡口重开','CANARY幕后设计'])assert.ok(sent.includes(str),str);
 assert.doesNotMatch(sent,/CANARY系统|CANARY待审|CANARY待回/);
 assert.doesNotMatch(JSON.stringify(phoneDeskInspection(db)),/CANARY|船夫|留在岸边|profile:/);
 assert.deepEqual((await open().companion.preferences()).outline,draftOutline);
 const done=await api.preferences();await api.editProgress([],'迟到的反馈',done.token);
 await api.run('plan',(await api.preferences()).token);
 assert.match(JSON.stringify(calls[2].messages),/迟到的反馈/);
 db.state.runtime.scope.branch_ref='fork';
 assert.equal((await api.preferences()).progress,null);assert.equal(api.before(db).directions.length,0);
});
test('unusable progress is isolated from the story and can be corrected with a fresh revision',async()=>{
 const {api,db,next,errors}=await writing();
 await next('等船','<arcprogress/><arcprogress/>');
 const before=structuredClone(db),v=await api.preferences();
 assert.equal(v.progress.issue,'PHONE_PROGRESS_INVALID');assert.equal(errors[0][0],'progress');
 assert.match(JSON.stringify(phoneDeskInspection(db)),/PHONE_PROGRESS_INVALID/);
 for(const bad of [{段号:[2]},{条目:'其他'},{状态:'结局'},{关联节点:['旧潮']}])
  await assert.rejects(api.editProgress([{...progressRow,...bad}],'',v.token),{code:'PHONE_PROGRESS_INVALID'});
 assert.deepEqual(db,before);
 await api.editProgress([progressRow],'手动核对',v.token);
 assert.equal((await api.preferences()).progress.issue,undefined);
 await assert.rejects(api.editProgress([],'',v.token),{code:'PHONE_COMPANION_STALE'});
 assert.deepEqual(db.state.runtime,before.state.runtime);
});
test('a broken replacement cannot displace the approved time axis or leak an old guide when turned off',async()=>{
 const {api,db,next,request,configure}=await writing();
 const v=await api.preferences();
 await assert.rejects(api.editOutline(JSON.stringify({...draftOutline,相关节点:[]}),v.token),{code:'PHONE_PLAN_INVALID'});
 await next('留在岸上');
 request(async()=>draftPacket({...draftDesign,时间主线锚:[]}));
 await next('太阳落山');const result=await api.preferences();
 assert.equal(result.paused.plan,true);assert.deepEqual(result.design,draftDesign);assert.equal(db.state.runtime.turn_order.length,2);
 await configure({design:false});assert.deepEqual(api.before(db).directions,[]);
});

const pref=(text,values={})=>({values:{contrib_id:'tisya.preference-editor/1',name:'PRIVATE_NAME',evidence_quote:'PRIVATE_EVIDENCE',
 enabled:true,compiled_directive:text,confirmation_state:'用户明确',owner_type:'user',...values}});
test('only confirmed applicable plain instructions enter an explicitly linked creative plan',async()=>{
 const global={tables:{T_PREF_SCOPES:{g:pref('SHARED_VISIBLE_TEXT'),a:pref('PRIVATE_GLOBAL'),b:pref('PRIVATE_DISABLED')}}};
 let reads=0;
 const f=setup({globals:global,onRead:()=>reads++});
 const {api,db,request,calls,configure,open}=f;
 const planner={connection:'profile:p',model:''};
 db.state.tables.T_PREF_SCOPES={
  a:pref('STORY_VISIBLE_TEXT'),b:pref('PRIVATE_SKIP',{enabled:false}),c:pref('PRIVATE_PENDING',{confirmation_state:'用户确认候选'}),
  d:pref('PRIVATE_GUESS',{confirmation_state:'机器推测'}),e:pref('PRIVATE_CONDITION',{applicable_context:'下雨'}),
  r:pref('PRIVATE_OTHER',{scope_type:'character',subject_ref:'other'}),t:pref('PRIVATE_TAG',{tag_id:'tag'}),
  u:pref('PRIVATE_UNKNOWN',{confirmation_state:undefined}),x:pref('PRIVATE_MACRO {{user_custom_wish_raw_text}}'),
  y:pref('PRIVATE_SCOPE',{pref_id:'filter'}),z:pref('SHARED_VISIBLE_TEXT')};
 db.state.tables.T_PREF_SCOPE_TARGETS={one:{values:{pref_ref:'filter'}}};
 request(async()=>draftPacket());assert.equal((await api.preferences()).options.sharePreferences,false);
 const run=async()=>{await api.run('plan',(await api.preferences()).token);return calls.at(-1).messages};
 await configure({planner,intent:'渡口',design:true});const off=await run();
 assert.doesNotMatch(JSON.stringify(off),/"适用偏好":|PRIVATE_|SHARED_VISIBLE_TEXT|STORY_VISIBLE_TEXT/);assert.equal(reads,0);
 await configure({sharePreferences:true});assert.equal((await open().companion.preferences()).options.sharePreferences,true);
 const on=await run();assert.equal(reads,1);assert.equal(on.length,23);
 const packet=JSON.parse(on[10].content.slice('[规划资料] '.length));assert.deepEqual(packet.适用偏好,['SHARED_VISIBLE_TEXT','STORY_VISIBLE_TEXT']);
 assert.doesNotMatch(JSON.stringify(on),/PRIVATE_/);assert.doesNotMatch(JSON.stringify(api.before(db).directions),/SHARED_VISIBLE_TEXT|STORY_VISIBLE_TEXT|PRIVATE_/);
 const diag=phoneDeskInspection(db);assert.equal(diag.companion.preferenceSharing,1);assert.doesNotMatch(JSON.stringify(diag),/SHARED_VISIBLE_TEXT|STORY_VISIBLE_TEXT|PRIVATE_/);
 await configure({planner:{connection:'profile:b',model:''}});assert.equal((await api.preferences()).options.sharePreferences,false);
 assert.doesNotMatch(JSON.stringify(await run()),/"适用偏好":|SHARED_VISIBLE_TEXT|STORY_VISIBLE_TEXT/);
 await configure({design:false,sharePreferences:true});request(async()=>'<reply><plan>'+JSON.stringify(sample)+'</plan></reply>');
 assert.doesNotMatch(JSON.stringify(await run()),/"适用偏好":|SHARED_VISIBLE_TEXT|STORY_VISIBLE_TEXT|近期已完成/);assert.equal(reads,1);
});

test('selected character is exact, revocation omits the field and a cycle samples the current settings',async()=>{
 const f=setup({binding:{character:{entityId:'hero'}}});
 const row=pref('SCOPED',{scope_type:'character',owner_type:'character',subject_ref:'hero'});
 f.db.state.tables.T_PREF_SCOPES={a:row};
 f.request(async()=>draftPacket());await f.configure({planner:{connection:'profile:p',model:''},intent:'河上',design:true,sharePreferences:true,planEvery:1});
 await f.api.settle(f.db,f.accept());assert.equal(f.calls.length,1);assert.match(f.calls[0].messages[10].content,/SCOPED/);
 row.values.enabled=false;
 await f.api.settle(f.db,f.accept());assert.equal(f.calls.length,2);assert.doesNotMatch(JSON.stringify(f.calls[1].messages),/SCOPED|"适用偏好":/);
});

test('review only shows current settled outcomes and counts a contradictory to-do without disclosing it',async()=>{
 const f=await writing();await f.configure({planEvery:0});
 const result={...progressRow,状态:'改道',变化:'改走岸边',未决:'PRIVATE_TICKET'};
 await f.next('PRIVATE_INPUT','<arcprogress>'+JSON.stringify([result])+'</arcprogress>');
 const untouched=structuredClone(f.db),v=await f.open().companion.preferences();
 assert.deepEqual(v.closed,[{条目:'船',状态:'改道',变化:'改走岸边'}]);
 assert.equal(v.progress.rows[0].未决,'PRIVATE_TICKET');
 const diag=phoneDeskInspection(f.db);
 assert.equal(diag.outline.closedRows,1);assert.equal(diag.outline.closedWithPending,1);
 assert.doesNotMatch(JSON.stringify(diag),/PRIVATE_|岸边|问船钱/);
 assert.deepEqual(f.db,untouched);
 await f.api.editProgress([progressRow],'PRIVATE_NOTE',v.token);
 assert.deepEqual((await f.api.preferences()).closed,[]);
 await f.api.editProgress([result],'',(await f.api.preferences()).token);
 await f.next('听风','<arcprogress/>');
 assert.deepEqual((await f.open().companion.preferences()).closed,v.closed);
 const rt=f.db.state.runtime,src=rt.sources[rt.turn_order[0]],original=structuredClone(src);
 for(const edit of [{settlement:null},{branch:'side'},{world_ref:'other'},{host_message_sha256:'edited'}]){
  rt.sources[rt.turn_order[0]]={...original,...edit};
  assert.deepEqual((await f.api.preferences()).closed,[]);
 }
 rt.sources[rt.turn_order[0]]=original;
 await f.api.run('plan',(await f.api.preferences()).token);
 assert.deepEqual((await f.api.preferences()).closed,[]);
});

const reported=(status,patch={})=>'<arcprogress>'+JSON.stringify([{...progressRow,状态:status,变化:'岸上改道',未决:'PRIVATE_CLOSED_TICKET',...patch}])+'</arcprogress>';
const writerView=f=>f.api.before(f.db).directions.find(d=>d.content.startsWith('[世界纲要')).content;
const activeOutline=f=>JSON.parse(writerView(f).split('\n')[1]);
const materialAt=f=>JSON.parse(f.calls.at(-1).messages[10].content.slice('[规划资料] '.length));

for(const state of ['改道','失效','兑现']){
 test('closed topic '+state+' stays off the writer through empty turns and cold reopen, with the original review preserved',async()=>{
  const f=await writing();await f.configure({planEvery:0});
  await f.next('PRIVATE_QUESTION',reported(state));
  const original=await f.api.preferences();
  assert.equal(original.progress.rows[0].未决,'PRIVATE_CLOSED_TICKET');
  const text=writerView(f);
  assert.doesNotMatch(text,/PRIVATE_|问船钱|去另一岸|看水线|潮要来了|CANARY/);
  assert.equal(text.split('[本段收手] ').length,2);
  assert.deepEqual(activeOutline(f).条目,[]);
  assert.deepEqual(JSON.parse(text.split('[本段收手] ')[1].split('\n')[0]),[{条目:'船',状态:state,变化:'岸上改道'}]);
  const before=structuredClone(f.db);
  const summary=phoneDeskInspection(f.db);
  assert.equal(summary.outline.closedRows,1);
  assert.doesNotMatch(JSON.stringify(summary),/PRIVATE_|岸上改道|船夫/);
  assert.deepEqual(f.db,before);
  await f.next('歇脚','<arcprogress/>');
  assert.deepEqual((await f.api.preferences()).progress.topics,[]);
  const reopened=f.open().companion;
  assert.equal(reopened.before(f.db).directions[0].content.includes('岸上改道'),true);
  assert.doesNotMatch(writerView(f),/PRIVATE_|潮要来了/);
  await f.api.run('plan',(await f.api.preferences()).token);
  const p=materialAt(f);
  assert.deepEqual(p.本段收手,[{条目:'船',状态:state,变化:'岸上改道'}]);
  assert.equal(p.整段进度[0].实施[0].未决,'');
  assert.equal(p.整段进度[0].核对,'格式通过，实绩待核');
  assert.doesNotMatch(JSON.stringify(p),/PRIVATE_CLOSED_TICKET/);
  assert.equal(activeOutline(f).条目.length,1);
  assert.doesNotMatch(writerView(f),/岸上改道/);
 });
}
test('a revoked or edited source cannot keep a topic closed and an inactive edition cannot affect another branch',async()=>{
 const f=await writing();await f.configure({planEvery:0});
 await f.next('退票',reported('失效'));
 const v=await f.api.preferences(),rt=f.db.state.runtime,key=rt.turn_order[0],src=rt.sources[key];
 const saved=structuredClone(src);
 src.host_message_sha256='different';assert.equal(activeOutline(f).条目.length,1);
 Object.assign(rt.sources,{[key]:{...saved,settlement:null}});assert.equal(activeOutline(f).条目.length,1);
 rt.sources[key]={...saved,world_ref:'another'};assert.equal(activeOutline(f).条目.length,1);
 rt.sources[key]=saved;assert.equal(activeOutline(f).条目.length,0);
 rt.scope.branch_ref='fork';assert.equal(f.api.before(f.db).directions.length,0);rt.scope.branch_ref='main';
 rt.turn_order.pop();assert.equal(activeOutline(f).条目.length,1);rt.turn_order.push(key);
 await f.api.editProgress([progressRow],'PRIVATE_NOTE',v.token);
 assert.equal(activeOutline(f).条目.length,1);
 assert.doesNotMatch(writerView(f),/PRIVATE_|岸上改道/);
 await f.api.run('plan',(await f.api.preferences()).token);
 const packet=materialAt(f);assert.equal(packet.本段收手,undefined);
 assert.equal(packet.整段进度[0].核对,'已手动修订');
});
test('closing one entry preserves a second route and its deadline, not the old opportunity or stale to-do',async()=>{
 const f=await writing();await f.configure({planEvery:0});
 const o=structuredClone(draftOutline);o.条目.push({...o.条目[0],编号:'岸',方向:'修桥',条件:'动工',收手:'竣工'});
 await f.api.editOutline(JSON.stringify(o),(await f.api.preferences()).token);
 await f.next('修桥',reported('改道'));
 const active=activeOutline(f);
 assert.deepEqual(active.条目,[o.条目[1]]);assert.deepEqual(active.相关节点,[{编号:'潮',期限:'午后'}]);
 assert.doesNotMatch(writerView(f),/PRIVATE_|问船钱|潮要来了/);
 await f.next('搭好桥面',reported('推进',{条目:'岸',未决:'等木料',变化:'铺好桥面'}));
 assert.match(writerView(f),/等木料/);
 await f.next('桥上看船',reported('推进'));
 const view=await f.api.preferences();
 assert.equal(view.progress.issue,'PHONE_PROGRESS_INVALID');
 assert.deepEqual(view.progress.topics,[{编号:'岸',节点:['潮']}]);
 assert.deepEqual(activeOutline(f).条目,[o.条目[1]]);
 await assert.rejects(f.api.editProgress([progressRow],'',view.token),{code:'PHONE_PROGRESS_INVALID'});
});
test('a blocked opportunity is still visible and a rejected record never closes it',async()=>{
 const f=await writing();await f.configure({planEvery:0});
 await f.next('缓一缓',reported('受阻',{未决:'等人'}));
 assert.match(writerView(f),/等人/);assert.equal(activeOutline(f).条目.length,1);
 await f.next('未决定',reported('改道',{段号:[17]}));
 assert.equal(activeOutline(f).条目.length,1);assert.doesNotMatch(writerView(f),/PRIVATE_CLOSED_TICKET/);
 await f.api.run('plan',(await f.api.preferences()).token);
 assert.equal(materialAt(f).本段收手,undefined);
});

test('a mismatched planning anchor is identified without guessing the intended link or replacing the saved outline',async()=>{
 const f=await writing();
 const prior=await f.api.preferences();
 for(const [patch,hint] of [
  [{相关节点:[{...draftOutline.相关节点[0],编号:'SECRET_ID'}]},/时间主线锚/],
  [{条目:[{...draftOutline.条目[0],节点:['SECRET_ID']}]},/条目的节点/]
 ]){
  f.request(async()=>draftPacket(draftDesign,{...draftOutline,...patch}));
  await assert.rejects(f.api.run('plan',(await f.api.preferences()).token),
   e=>e.code==='PHONE_PLAN_INVALID'&&hint.test(e.message)&&!e.message.includes('SECRET_ID'));
  assert.deepEqual((await f.api.preferences()).outline,prior.outline);
 }
});

test('planning review uses only the verified body of this head, never candidate fragments, another world or an old goal',async()=>{
 const f=await writing();await f.configure({planEvery:0});
 const {edition}=f.api.before(f.db),turn=f.accept(),rt=f.db.state.runtime,source=rt.sources[rt.turn_order.at(-1)];
 const raw='1 他递了碗。\n\n2 她还在喝汤。';
 Object.assign(source,{body_raw:raw,body_sha256:sha256(raw),fragments:[{chunk_text:'CANARY_DRAFT'},{}],title:'题|下午|北门|白帆港'});
 await f.api.settle(f.db,{...turn,edition,extra:reported('兑现',{未决:''})});
 const read=()=>f.api.preferences({reviewProgress:true}),old=structuredClone(f.db);
 assert.equal((await f.api.preferences()).review,undefined);
 const view=await read();
 assert.deepEqual(view.review.paragraphs,['他递了碗。','她还在喝汤。']);
 assert.deepEqual(view.review.targets,draftOutline.条目);
 assert.equal(phoneDeskInspection(f.db).outline.closedBeforeLast,1);
 assert.doesNotMatch(JSON.stringify(phoneDeskInspection(f.db)),/CANARY|递了碗|喝汤|北门/);
 assert.deepEqual(f.db,old);
 source.body_raw='私自改动的正文';
 assert.equal((await read()).review.paragraphs,null);
 source.body_raw=raw;
 for(const [key,value] of [['world_ref','another'],['branch','side'],['settlement',null]]){
  const previous=source[key];source[key]=value;
  const v=await read();
  assert.equal(v.progress,null);assert.equal(v.review,undefined);
  assert.doesNotMatch(writerView(f),/上轮成稿时地|岸上改道/);
  await assert.rejects(f.api.editProgress([],'跨来源反馈',v.token),{code:'PHONE_COMPANION_STALE'});
  source[key]=previous;
 }
 await f.api.run('plan',(await read()).token);
 assert.equal((await read()).review.targets,undefined);
 assert.equal(f.calls.length,2);
});

test('archive review is local to the saved planning view and rejects a stale token',async()=>{
 const f=await writing(),v=await f.api.preferences();
 const before=structuredClone(f.db);
 assert.deepEqual((await f.api.archiveReview(v.token)).事件,[]);
 assert.deepEqual(f.db,before);assert.equal(f.calls.length,1);
 await f.next('去渡口');
 await assert.rejects(f.api.archiveReview(v.token),{code:'PHONE_COMPANION_STALE'});
 assert.equal(f.calls.length,1);
});

test('one recipient roster for direct, batched and inline media, shared grants are revocable and universal grants stay',async()=>{
 const {desk,thread,db,api,accept,configure,calls,request,open}=setup();
 const [a,b]=desk.catalog.contacts.map(c=>c.key);
 const draft=await desk.media(),stale=await desk.media();
 for(const [owner,name,description,shared]of [[null,'探头','猫咪',false],[a,'拒绝','冷漠小狗',false],[b,'跳舞','共享描述',true],[b,'CANARY独占','不可见描述',false]]){
  const id=crypto.randomUUID();
  draft.profile.images.push({id,name:'CANARY文件名.png'});
  draft.profile.stickers.push({id,name,description,owner,shared});
 }
 const saved=await desk.saveMedia(draft);
 await assert.rejects(desk.saveMedia(stale),{code:'PHONE_DESK_CONFLICT'});
 assert.deepEqual((await open().media()).profile,draft.profile);
 await desk.saveRoute('profile:b','');
 await configure({every:1});
 request(async()=>'<reply><extra><sms>〔表情〕探头</sms></extra><archive/></reply>');
 await desk.reply(...thread,'直接发');
 const direct=JSON.stringify(calls[0].messages);
 assert.match(direct,/表情包：探头（猫咪），拒绝（冷漠小狗），跳舞（共享描述）/);
 assert.doesNotMatch(direct,/CANARY|不可见描述/);
 assert.ok(draft.profile.images.every(img=>!direct.includes(img.id)));
 await desk.defer(...thread,'随正文','main');
 const before=api.before(db),text=before.directions[0].content;
 assert.equal(text.match(/表情包：/g).length,1);
 assert.match(text,/〔拍一拍〕/);assert.doesNotMatch(text,/CANARY|不可见描述/);
 const turn={...accept(),signature:before.signature,extra:'<handset><sms>〔拍一拍〕</sms></handset>'};
 await api.settle(db,turn);await api.settle(db,turn);
 assert.equal((await desk.inbox()).data.rows.length,4);
 assert.equal(calls.length,1);
 saved.profile.stickers[2].shared=false;
 await desk.saveMedia(saved);
 await desk.defer(...thread,'下一批','aux');
 request(async()=>'<reply><handset><sms>〔语音｜8秒〕码头见。</sms></handset></reply>');
 await api.settle(db,accept());
 assert.equal(calls.length,2);
 const batch=JSON.stringify(calls[1].messages);
 assert.match(batch,/表情包：探头（猫咪），拒绝（冷漠小狗）/);
 assert.doesNotMatch(batch,/CANARY|不可见描述|共享描述/);
 assert.equal((await desk.inbox()).data.rows.length,6);
 const report=phoneDeskInspection(db);
 assert.equal(report.multimedia.universal,1);assert.equal(report.multimedia.personal,3);
 assert.equal(report.multimedia.unread,1);assert.doesNotMatch(JSON.stringify(report),/CANARY|猫咪|码头|拒绝/);
 const row=Object.values(db.state.tables.X_PHONE_DESK).find(r=>r.values.kind==='media');
 row.values.value.stickers[0].description='<sms>CANARY';
 assert.deepEqual(phoneDeskInspection(db),{status:'error',error:'PHONE_MEDIA_INVALID'});
});
test('read acknowledgements only clear the displayed thread and never clear later messages',async()=>{
 const {desk,thread,open,db,api,accept}=setup(),other=['builtin/sms',desk.catalog.contacts[1].key];
 await desk.record(...thread,'一','in');await desk.record(...other,'二','in');
 const latest=await open().inbox();
 assert.equal(latest.recipient.key,other[1]);
 const first=await desk.inbox();
 await desk.record(...other,'三','in');
 await assert.rejects(desk.markRead(first.data));
 assert.equal((await desk.inbox()).data.rows.at(-1).text,'三');
 assert.equal(await desk.markRead((await desk.inbox()).data),true);
 assert.equal((await desk.inbox()).recipient.key,thread[1]);
 await desk.markRead(await desk.messages(...thread));assert.equal(await open().inbox(),null);
 for(let i=0;i<18;i++)await desk.record(...thread,'四','out');
 await desk.defer(...thread,'五','main');
 await api.settle(db,{...accept(),signature:api.before(db).signature,extra:sms});
 assert.equal((await desk.inbox()).data.page,1);
 assert.equal(await desk.markRead(await desk.messages(...thread,0)),false);
 db.state.runtime.scope.branch_ref='elsewhere';
 assert.equal(await desk.inbox(),null);
});

test('an inline exchange belongs to its own formal branch and never reappears after switching the source',async()=>{
 const {db,desk,api,thread,accept}=setup(),rt=db.state.runtime;
 await desk.defer(...thread,'留票','main');
 const before=api.before(db),turn=accept(),source=rt.turn_order.at(-1);
 rt.archive=[{source_key:source,sequence:1,status:'formal'}];
 await api.settle(db,{...turn,signature:before.signature,extra:sms});
 const view=()=>desk.archiveMessages(db.contextKey,thread);
 assert.equal((await view()).rows.length,2);assert.equal((await view()).rows[1].ready,true);
 rt.sources[source].body_sha256='other';
 assert.deepEqual((await view()).rows,[]);assert.deepEqual((await desk.messages(...thread)).rows,[]);
 assert.equal(phoneDeskInspection(db).smsArchive.messages,0);
});
