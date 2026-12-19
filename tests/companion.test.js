import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneWorkspace,phoneDeskInspection} from '../engine/phone-workspace.mjs';
import {anchor,activity,readHandset,parsePlan,mainProjection,inlineHandset} from '../engine/companion-policy.mjs';
import {phonePersona} from '../engine/phone-prompt.mjs';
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
function setup(){
 const scope={key:'a',chat:[],selection:'me',user:'主控',anchor:'x',tail:'y'};
 const db={contextKey:'a',revision:1,state:{runtime:{scope:{branch_ref:'main',world_ref:'w'},turn_order:[],sources:{}},tables:{T_STATIC_WORLDS:{w:{values:{name:'白帆港'}}}}}};
 const calls=[];let handler=async({route})=>route.connection==='profile:p'?planner:'<reply>'+sms+'</reply>';
 const open=()=>createPhoneWorkspace({getScope:()=>scope,database:{read:async()=>structuredClone(db),commit:async(p,g)=>{
  g();assert.equal(p.expectedRevision,db.revision);db.revision++;
  const keys=p.changes.map(c=>c.recordId);assert.equal(new Set(keys).size,keys.length);
  for(const {tableId,recordId,values,remove} of p.changes){
   const rows=db.state.tables[tableId]??={};if(remove)delete rows[recordId];else rows[recordId]={values:structuredClone(values)};
  }return structuredClone(db);
 }},getCards:()=>[card,{name:'甲',avatar:'b'}],getPersona:async()=>phonePersona({story:{},prompts:{}},{},{}),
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
