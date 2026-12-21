import {readFileSync} from 'node:fs';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {acceptReply} from '../engine/reply.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {designContext,parseDesign} from '../engine/arc-design.mjs';
import {storyIndex,storyIndexInspection} from '../engine/story-index.mjs';
import {routeNarrativeRecord} from '../engine/narrative-material.mjs';
import {safeDataInspection} from '../inspection-report.js';
import {arcMessages,designDirection} from '../engine/companion-prompt.mjs';
import {phonePersona} from '../engine/phone-prompt.mjs';
const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
function init(){
 const e=new Runtime(initializeState(catalog,{world_ref:'W',session_ref:'fixture',branch_ref:'main'}));
 return e;
}
function turn(e,archive,body='他们重逢了。',manualConfirmed=true,uid='m'+(1+e.data.runtime.turn_order.length)){
 const raw='<reply><task/><anchor phase="before"/><title>港口|三月|东门|海边</title><body>1 '+body+'</body><anchor phase="after"/><extra/><cells/><vars/><archive>'+archive+'</archive><actions/></reply>';
 const res=acceptReply(e,raw,uid,1,'main',{manualConfirmed});
 const q=e.data.runtime.archive_queue.at(-1);
 if(q?.status==='blocked'||res.status==='FAILED')throw new Error(JSON.stringify(q?.error??res.error).slice(0,700));
 return q;
}
const open='【e】\n8：三月十六日 | P1\n20：三人在接机口碰头。\n27：门缝里递进来一张票。\n47：主线/归航、支线/有人等我\n48：港一\n【cl】\n3：两趟 | P1\n4：他在门外等了两趟。\n5：已埋下\n6：仅读者可见\n8：【e】\n26：伏笔\n【cl】\n3：门缝 | P1\n4：票从门缝伸进来。\n5：已埋下\n6：全体公开\n8：【e】\n26：意象';
const close='【e】\n20：他承认委屈。 | P1\n47：支线/有人等我\n【Cl01】\n5：已兑现 | P1\n22：【e】\n23：他亲口说了委屈。';

const db=e=>({state:e.data});
const progress=()=>({topics:[{节点:['港一']}]});
const pick=e=>storyIndex(db(e),{readProgressAt:progress});
const route=(values,table_id='T_DYN_CLUES')=>routeNarrativeRecord({values,table_id},'other',{}, {},{people:new Map()});
const body='他在门外等了两趟。门缝里伸进来一张票。';

test('event and clue rows are additive, one shared incident is linked to two lines, anchors require source topics',()=>{
 const e=init(),t=e.data.schema;
 assert.deepEqual(t.T_DYN_EVENTS.fields.slice(45).map(f=>f.key),['lifecycle_status','plot_lines','arc_nodes']);
 assert.equal(t.T_DYN_CLUES.fields[25].key,'motif_kind');
 turn(e,open.replace('6：全体公开','6：全体公开\n7：是,P1'),body,false);
 assert.deepEqual(pick(e).事件,[]);
 turn(e,'','第一日。',false);turn(e,'','第二日。',false);
 const x=pick(e);
 assert.equal(x.事件.length,1);assert.deepEqual(x.主线,[{线:'归航',事件:['e01']}]);
 assert.deepEqual(x.支线,[{线:'有人等我',事件:['e01']}]);
 assert.deepEqual(x.事件[0].节点,['港一']);assert.equal(x.事件[0].发生时间,'三月十六日');
 assert.deepEqual(x.待核,[]);assert.equal(x.伏笔池[0].事件,'e01');assert.equal(x.意象池[0].类型,'意象');assert.equal(x.意象池[0].推进条件已满足,true);
 const other=storyIndex(db(e),{readProgressAt:()=>({topics:[{节点:['别的']}]})});
 assert.equal(other.待核.length,1);assert.equal(other.事件[0].节点,undefined);
 for(const [k,v] of [['branch','other'],['world','elsewhere']]){
  const result=storyIndex(db(e),{[k]:v});assert.equal(result.事件.length+result.伏笔池.length+result.意象池.length,0);
 }
});
test('partial reveal, payoff, expiry, cold read and rewind preserve separate identities and original evidence',()=>{
 const e=init();turn(e,open,body);
 turn(e,'【Cl01】\n5：部分揭示 | P1\n23：他说等过。','他说等过。');
 const prev=structuredClone(e.data);
 assert.equal(pick(e).伏笔池[0].阶段,'部分揭示');assert.equal(pick(e).伏笔池[0].出现轮,1);
 turn(e,close,'他承认委屈。');
 assert.equal(pick(e).伏笔池.length,0);assert.equal(pick(e).意象池.length,1);
 turn(e,'【Cl02】\n5：失效 | P1\n25：旧门已拆除。\n【cl】\n3：最后一扇窗 | P1\n4：还剩个窗格。\n5：已埋下\n18：Cl02\n26：默契梗','旧门拆了，还剩个窗格。');
 const cold=new Runtime(JSON.parse(JSON.stringify(e.data))),x=pick(cold);
 assert.equal(x.伏笔池[0].前置,'Cl02');assert.equal(x.伏笔池[0].编号,'Cl03');
 assert.equal(x.意象池.length,0);assert.equal(x.核销.length,2);
 assert.equal(Object.keys(cold.rows('T_DYN_CLUES')).length,3);
 assert.equal(Object.values(cold.rows('T_DYN_EVENTS'))[0].values.core_imagery,'门缝里递进来一张票。');
 const revised=new Runtime(prev);turn(revised,'','这一次他没有提起。');
 assert.equal(pick(revised).伏笔池[0].阶段,'部分揭示');assert.equal(pick(revised).意象池[0].编号,'Cl02');
 assert.equal(pick(revised).核销.length,0);
});
test('bare terminal stages cannot consume a partial clue or commit a sibling event',()=>{
 const e=init();turn(e,open,body);
 turn(e,'【Cl01】\n5：部分揭示 | P1\n23：看到了字。');
 for(const stage of ['已兑现','失效']){
  assert.throws(()=>turn(e,'【e】\n20：不能留下。 | P1\n【Cl01】\n5：'+stage+' | P1'),/ARCHIVE_CLUE_EVIDENCE/);
  assert.equal(pick(e).伏笔池[0].阶段,'部分揭示');
  assert.equal(Object.keys(e.rows('T_DYN_EVENTS')).length,1);
 }
});
test('long history does not trim the open pool to eight archive excerpts or 24 future proposals; no hidden answer travels',()=>{
 const e=init();
 const list=Array.from({length:27},(_,i)=>'【cl】\n3：线索'+i+' | P1\n4：见闻'+i+'\n5：已埋下\n6：仅读者可见\n14：CANARY未揭示').join('\n');
 turn(e,list);
 const rt=e.data.runtime;
 for(let i=2;i<=180;i++){
  const key='tail'+i;
  rt.sources[key]={entry_id:key,branch:'main',settlement:{},body_raw:'下一页'};
  rt.turn_order.push(key);rt.archive.push({source_key:key,sequence:i,status:'formal',raw:'第'+i+'次归档'});
 }
 const input=designContext(db(e),{chat:[]},null,progress,'W');
 assert.equal(input.归档.length,8);assert.equal(input.叙事索引.伏笔池.length,27);
 const messages=arcMessages(phonePersona({story:{},prompts:{}},{},{}),input,true),request=JSON.stringify(messages);
 assert.equal(messages.length,23);assert.equal(messages.filter(x=>x.content.includes('叙事索引":')).length,1);
 assert.match(request,/见闻26/);assert.doesNotMatch(request,/CANARY未揭示/);
 assert.doesNotMatch(designDirection({当前:'港口'},null),/见闻26|CANARY未揭示/);
 assert.equal(route({visibility:'全体公开',stage:'已兑现'}),null);
 assert.equal(route({visibility:'全体公开',stage:'失效'}),null);
 assert.equal(route({visibility:'仅读者可见',stage:'已埋下'}),null);
 assert.equal(route({visibility:'全体公开',stage:'可推进',hidden_remainder:'CANARY'}).row.values.hidden_remainder,undefined);
 assert.deepEqual(route({plot_lines:'CANARY',arc_nodes:'CANARY',core_imagery:'门'},'T_DYN_EVENTS').row.values,{core_imagery:'门'});
});
test('unified index counts are private, read-only and reject stale origins and discarded records',()=>{
 const e=init();turn(e,open.replace('两趟','CANARY_PRIVATE'),body);
 const snapshot=structuredClone(e.data),x=safeDataInspection({database:db(e)}).storyIndex;
 assert.equal(x.clues,1);assert.equal(x.motifs,1);assert.equal(x.lines,2);assert.doesNotMatch(JSON.stringify(x),/CANARY|支线|港一|Cl01|e01/);
 assert.deepEqual(e.data,snapshot);assert.equal(storyIndexInspection(null).status,'unavailable');
 const t=e.data.tables;
 Object.values(t.X_RECORD_META).find(r=>r.values.table_id==='T_DYN_CLUES').values.record_status='废弃';
 assert.equal(pick(e).伏笔池.length,0);
 e.data.runtime.turn_order[0]='different-revision';assert.equal(pick(e).意象池.length,0);
 assert.equal(storyIndexInspection({state:{tables:{},schema:{},runtime:{archive:[null]}}}).code,'STORY_INDEX_INVALID');
});


test('manual journal patches apply to the saved pre-extension schema exactly once, including custom tails and rewind',async()=>{
 const {reconcile,inversePatch}=await import('../engine/journal.mjs');
 const old=init().data,ev='T_DYN_EVENTS',cl='T_DYN_CLUES';
 old.schema[ev].fields.splice(46);old.schema[cl].fields.splice(25);
 const next=new Runtime(old);
 next.declareField(ev,{key:'local_note',type:'TEXT',label:'保存在原位置'});
 const patch=inversePatch(next.data,old);
 const base={state:old,manual_edits:[{uid:'database:setup',patch}]};
 const result=reconcile(base,[]).bundle;
 for(const bundle of [result,reconcile(result,[]).bundle]){
  assert.deepEqual(bundle.state.schema[cl].fields,next.data.schema[cl].fields);
  assert.deepEqual(bundle.state.schema[ev].fields,next.data.schema[ev].fields);
 }
 const restored=reconcile({...result,manual_edits:[]},[]).bundle;
 assert.deepEqual(restored.state.schema[ev].fields,old.schema[ev].fields);
 assert.deepEqual(restored.state.schema[cl].fields,old.schema[cl].fields);
});

test('long form design separates its three JSON documents and leaves basic planning alone',()=>{
 const persona=phonePersona({story:{},prompts:{}},{},{});
 const render=design=>arcMessages(persona,{},design).map(m=>m.content).join('\n');
 const full=render(true),basic=render(false);
 const blocks=full.match(/<reply>\n<design>\n(.*)\n<\/design>\n<plan>\n(.*)\n<\/plan>\n<outline>\n(.*)\n<\/outline>\n<\/reply>/);
 assert.ok(blocks);
 for(const obj of blocks.slice(1))assert.doesNotThrow(()=>JSON.parse(obj));
 assert.match(full,/至少四章、三处伏笔/);assert.match(full,/要的结果已经拿到了，就划掉/);
 assert.doesNotMatch(basic,/至少四章|<design>|<outline>|老朋友最难写/);
 const note=designDirection({},null);
 assert.match(note,/新增事件用【e】，新增线索用【cl】/);
 assert.doesNotMatch(note,/轮到赢家|至少四章|老朋友最难写/);
});

test('design feedback keeps reference syntax and empty node guidance confined to the writer',()=>{
 const guide=designDirection({条目:[{编号:'甲一',节点:[]}]},null);
 assert.match(guide,/“关联节点”是字符串数组，只取这个条目自己的节点，没涉及就写 \[\]/);assert.match(guide,/5：【fa】/);assert.match(guide,/8：【e】/);
 assert.match(guide,/才把任务填成已接或进行/);assert.doesNotMatch(guide,/先在复盘开头列“近期已完成”/);
 const plan=arcMessages(phonePersona({story:{},prompts:{}},{},{}),{},true).map(x=>x.content).join('\n');
 assert.match(plan,/先在复盘开头列“近期已完成”/);assert.doesNotMatch(plan,/5：【fa】/);
});

test('an echoed example leaves progress pending without inventing implementation, explicit empties remain valid',async()=>{
 const {readProgress,parseProgress}=await import('../engine/arc-design.mjs');
 const topics=[{编号:'甲一',节点:[]}],outline={条目:topics,相关节点:[]},src={fragments:[{}]};
 const rows=[{条目:'甲一',状态:'推进',变化:' 成稿事实 ',段号:[1],未决:'',关联节点:[]}];
 const note=readProgress('<arcprogress>'+JSON.stringify(rows)+'</arcprogress>',outline,src);
 assert.equal(note.issue,'PHONE_PROGRESS_INVALID');assert.deepEqual(note.rows,[]);
 assert.throws(()=>parseProgress(rows,topics,1),{code:'PHONE_PROGRESS_INVALID'});
 rows[0].变化='他没有应约，船已离岸。';assert.deepEqual(parseProgress(rows,topics,1),rows);
 assert.equal(readProgress('<arcprogress/>',outline,src).issue,undefined);
});

test('long-range samples and visible implementation guidance remain in their own channels',async()=>{
 const persona=phonePersona({story:{},prompts:{}},{},{});
 const designed=arcMessages(persona,{},true).map(m=>m.content).join('\n');
 const usual=arcMessages(persona,{},false).map(m=>m.content).join('\n');
 const example=JSON.parse(designed.match(/<plan>\s*([^<>]+)\s*<\/plan>/)[1]);
 const outline=JSON.parse(designed.match(/<outline>\s*([^<>]+)\s*<\/outline>/)[1]);
 assert.equal(example.伏笔.length,3);assert.equal(outline.条目.length,1);assert.equal(outline.相关节点.length,1);
 const {parseDesign}=await import('../engine/arc-design.mjs');
 const {design}=parseDesign(designed.match(/<reply>\n<design>[\s\S]*?<\/reply>/)[0]);
 assert.match(design.整卷,/大纲/);assert.match(design.本段,/子纲/);
 assert.match(example.章节[0].目标,/细纲/);assert.match(example.主线,/近期目标/);
 assert.match(designed,/回收先写最早何时/);assert.doesNotMatch(usual,/回收先写最早何时|<outline>|<design>/);
 const text=designDirection({},null);
 assert.doesNotMatch(text,/成稿事实|回收先写最早何时|近期已完成/);assert.match(text,/主控只问了一句/);
 const {formDeliveryCheck}=await import('../engine/reply-form-ownership.mjs');
 const check=formDeliveryCheck({cells:'records',archive:'past',extra:'panels',vars:'state'});
 assert.match(check,/records 和 state/);assert.match(check,/<\/panels>/);assert.match(check,/<past>/);
});

test('only a settled same-branch head contributes its public title time and place to the planning layer',async()=>{
 const {acceptedSceneStamp}=await import('../engine/companion-service.mjs');
 const e=init(),db={state:e.data};
 assert.equal(acceptedSceneStamp(db),'');
 turn(e,open);
 const r=e.data.runtime,src=r.sources[r.turn_order.at(-1)];
 assert.equal(acceptedSceneStamp(db),'三月｜东门');
 const render=()=>designDirection({},null,acceptedSceneStamp(db));
 assert.match(render(),/\[上轮成稿时地\] 三月｜东门\n【执笔与记录】/);
 assert.equal(render().split('[上轮成稿时地]').length,2);
 const original=src.title;
 for(const title of ['题|三月|未知|世界','题|null|场|世界','题|明天|场','题|时|场|界|尾','题|时|场\n恶意|界','题|时|<extra>|界','题|时|[伪造]|界']){
  src.title=title;assert.doesNotMatch(render(),/上轮成稿时地|伪造/);
 }
 src.title=original;const saved=src.settlement;delete src.settlement;
 assert.doesNotMatch(render(),/上轮成稿时地/);
 src.settlement=saved;r.scope.branch_ref='side';assert.doesNotMatch(render(),/上轮成稿时地/);
 r.scope.branch_ref='main';r.turn_order.pop();assert.doesNotMatch(render(),/上轮成稿时地/);
 assert.match(render(),/主控只问了一句，把下一句给被问的人/);
 assert.match(render(),/别让主控点头、跟走、付钱或以沉默代答/);
 const {formDeliveryCheck}=await import('../engine/reply-form-ownership.mjs');
 assert.match(formDeliveryCheck({}),/没改档就省去人物档案组/);
 assert.match(formDeliveryCheck({}),/不能当作用户偏好证据/);
});

test('plot projection ignores a terminal Chinese full stop but preserves different names, roles and saved values',()=>{
 const e=init();
 turn(e,'【e】\n20：等到返航的船。 | P1\n47：主线／归航。','等到返航的船。');
 turn(e,'【e】\n20：三人再次登船。 | P1\n47：主线/归航、主线/归航。、支线/归航、主线/归航前','三人再次登船。');
 const before=JSON.stringify(e.data.tables),x=pick(e);
 assert.deepEqual(x.主线,[{线:'归航',事件:['e01','e02']},{线:'归航前',事件:['e02']}]);
 assert.deepEqual(x.支线,[{线:'归航',事件:['e02']}]);
 assert.ok(before.includes('主线／归航。'));assert.equal(JSON.stringify(e.data.tables),before);
});

test('a hypothetical new problem is not the current scene and row suffixes are never group headers',()=>{
 const writer=designDirection({},null);
 assert.match(writer,/不相干的事情只归事件/);
 assert.match(writer,/三个组头一字不差/);
 assert.match(writer,/带双方署名的方头括号/);
 const full=arcMessages(phonePersona({story:{},prompts:{}},{},{}),{},true).map(m=>m.content).join('\n');
 assert.match(full,/首轮从世界开场最后的位置起笔/);
 assert.match(full,/别让新设想提前改变当前地点/);
});

test('when no topic remains the only implementation instruction is the empty form',()=>{
 const text=designDirection({条目:[]},null,'',[{条目:'甲一',状态:'失效',变化:'已过期'}]);
 assert.equal(text.split('<arcprogress/>').length,2);
 assert.doesNotMatch(text,/<arcprogress>|一条对象依次写六键/);
 assert.match(text,/本轮可填条目为零/);
 assert.match(text,/未获得明确授权就留空披露权限/);
});

test('the requested handoff ends the scene and every action column is plain text',()=>{
 for(const 条目 of [[],[{编号:'甲一'}]]){
  const w=designDirection({条目},null);
  assert.match(w,/三个栏都不要尖括号/);
  assert.match(w,/别追加主控的回绝、离场或下一步/);
  assert.match(w,/能写到交接就不写使用与事后/);
 }
});

test('diagnose a missing plan field and a missing boundary without leaking draft text',()=>{
 const incomplete={主线:'secret',章节:[],伏笔:[],局势:'',引导:''};
 const r='<reply><design>{}</design><plan>'+JSON.stringify(incomplete)+'</plan><outline>{}</outline></reply>';
 for(const [raw,hint] of [[r,/缺少人物/],[r.replace('</plan><outline>',''),/区块边界/]]){
  assert.throws(()=>parseDesign(raw),e=>e.code==='PHONE_PLAN_INVALID'&&hint.test(e.message)&&!e.message.includes('secret'));
 }
 const w=designDirection({条目:[]},null);
 assert.match(w,/署名为匿名就照写匿名/);
 assert.doesNotMatch(w,/双方真名/);
});

test('design ties success to player intent and reserves implementation before any optional letter',()=>{
 const msgs=arcMessages(phonePersona({story:{},prompts:{}},{},{}),{创作意图:'PRIVATE_TEST'},true);
 assert.match(msgs.map(m=>m.content).join(' '),/同方向的收手结果/);
 assert.equal(msgs.filter(m=>m.content.includes('PRIVATE_TEST')).length,1);
 const w=designDirection({条目:[]},null);
 assert.match(w,/第一项固定是实施表/);
 assert.match(w,/若后文有投递要求/);
 assert.doesNotMatch(w,/PRIVATE_TEST/);
});

test('completed outcomes are read-only and the planning start cannot reset a later scene',()=>{
 const outline={当前:'EARLY_PLACE',长线:'OPEN_ROUTE',条目:[{编号:'T1'}],已落实:['DONE_ONCE']};
 const before=structuredClone(outline);
 const first=designDirection(outline,null);
 const later=designDirection(outline,null,'今夜｜河畔');
 assert.equal(JSON.parse(first.split('\n')[1]).当前,'EARLY_PLACE');
 assert.equal(JSON.parse(later.split('\n')[1]).当前,undefined);
 assert.match(later,/旧场景，仅作前情.*EARLY_PLACE/);
 assert.match(later,/今夜｜河畔/);
 for(const value of [first,later]){
  const active=JSON.parse(value.split('\n')[1]);
  assert.equal(active.长线,'OPEN_ROUTE');
  assert.equal(active.已落实,undefined);
  assert.equal(value.split('DONE_ONCE').length,2);
  assert.match(value,/近期已完成 · 仅供核对，不再派发/);
 }
 assert.deepEqual(outline,before);
});

test('a visible image can stand alone on the archive desk but is never manufactured into a motif, quest or clue',()=>{
 const e=init();turn(e,'【e】\n20：在柜台碰头。 | P1\n27：CANARY票根');
 const before=structuredClone(e.data),x=pick(e);
 assert.equal(x.事件.length,1);assert.equal(x.事件[0].核心意象,'CANARY票根');
 for(const key of ['主线','支线','意象池','伏笔池'])assert.equal(x[key].length,0);
 const counts=storyIndexInspection(db(e));
 assert.equal(counts.eventImages,1);assert.doesNotMatch(JSON.stringify(counts),/CANARY/);
 assert.deepEqual(e.data,before);
 const other=storyIndex(db(e),{branch:'elsewhere'});assert.equal(other.事件.length,0);
 const event=Object.values(e.rows('T_DYN_EVENTS'))[0];
 event.metadata.core_imagery.source_pointer.revision++;
 assert.equal(pick(e).事件.length,0);
});
