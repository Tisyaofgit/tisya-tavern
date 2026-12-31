import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {baseline} from '../engine/config.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {checkProgram} from '../engine/record-macros.mjs';
import {safeDataInspection} from '../inspection-report.js';

const table='T_DYN_TASKS',field='progress_current';
const initial={clock:100,open:1,pause:0,pay:0,gate:0,other:0,otherGate:0,stock:0};
const raw=(name,recordId=name)=>({name,table,recordId,field,mode:'value',subject:'record'});
const command=(name,recordId,value,op='add')=>({name,table,recordId,field,op,value});
const dynamic=(name,recordId,valueMacro,op='add')=>({name,table,recordId,field,op,valueMacro});
const gate=(id,macro,compare='eq',value='1')=>({id,name:id,when:{all:[{macro,compare,value}]}});
const time=(name,output)=>({name,mode:'calendar',field:'tide',output});
const dice={pulseDice:'d2',pulseBonus:'pay',pulseTest:'gte',pulseTarget:'3',onMiss:'补发'};
const difficulty={pulseDice:'d2',pulseTargetMacro:'难度',pulseTest:'gte',onMiss:'补发',pulseRef:'start'};
function program(patch={}){
 return {
  macros:[...Object.keys(initial).map(k=>raw(k)),raw('刻度','clock'),time('潮名','label'),time('潮次','total'),
   {name:'现价',mode:'effective',base:'pay',steps:[{op:'add',value:'3',when:{macro:'潮名',compare:'eq',value:'夜'}}]}],
  calendarFields:[{id:'beat',name:'拍',step:'2',offset:'100',source:'macro',ref:'刻度'},
   {id:'tide',name:'潮',source:'field',ref:'beat',parts:[{label:'昼',size:'2'},{label:'夜',size:'1'}]}],
  commands:[command('开始','gate','1','set'),command('结束','gate','0','set'),command('发放','pay','1'),
   command('补发','pay','2'),command('上岗','otherGate','1','set'),command('下岗','otherGate','0','set'),command('积存','stock','1')],
  rules:[gate('start','open'),gate('hold','pause'),gate('quota','现价','lt','3'),
   {id:'can',name:'允许',when:{all:[{ruleRef:'quota'},{macro:'gate',compare:'eq',value:'1'}]}}],
  triggers:[{name:'逐次判定',enabled:true,mode:'state',activate:'开始',deactivate:'结束',ruleRef:'start',pauseRef:'hold',
   clock:'macro',clockMacro:'clock',budget:'90000',every:'2',onPulse:'发放',pulseRef:'can',...patch}],
  templates:[{name:'账本',enabled:true,template:'存量 {{pay}} 现价 {{现价}}'}]
 };
}
const second={name:'攒存量',enabled:true,mode:'state',activate:'上岗',deactivate:'下岗',ruleRef:'start',
 clock:'macro',clockMacro:'刻度',budget:'12',every:'2',onPulse:'积存'};
const row=(recordId,v)=>({tableId:table,recordId,values:{name:recordId,[field]:v}});
async function setup(config,links=[]){
 const storage=indexedStorage(new IDBFactory()),macros=new Map();
 const ctx={extensionSettings:{},chatMetadata:{integrity:'good'},chatId:'pulse-test',characterId:0,characters:[{name:'测试'}],
  chat:[{is_user:true,mes:'开场。'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>true};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'测试':k==='char'?'角色':raw);
 const subset={tables:catalog.tables.filter(t=>[table,'T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS','T_CHAR_DOSSIER','M_ACCESS_RULES'].includes(t.id))};
 const create=()=>{
  const h=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>subset,
   lowMemory:true,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand});
  h.register();return h;
 };
 let host=create(),n=0;
 await host.initialize();
 const database=()=>host.readDatabase();
 async function write(changes){
  const {contextKey,revision}=await database();
  await host.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),changes});
 }
 const save=async()=>{
  const panel=host.recordMacros.open();
  try{await panel.save(config,(await panel.read()).version);}finally{panel.dispose();}
 };
 await write(Object.entries(initial).map(([k,v])=>row(k,v)));
 if(links.length)await write(links);
 await save();
 async function turn(type='normal'){
  try{
   await host.before(type);
   const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
   const request={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim())
    .map(p=>({role:p.role,content:expand(p.content)}))};
   await host.payloadReady(request);
   return request.messages.find(m=>m.role==='user'&&m.content?.startsWith('<WorldContext>'))?.content;
  }finally{await host.event('GENERATION_STOPPED');}
 }
 async function tick(at,...changes){
  ctx.chat.push({is_user:false,mes:'记录 '+(++n)},{is_user:true,mes:'继续。'});
  await write([row('clock',at),...changes]);
 }
 const advance=async(...args)=>{await tick(...args);return turn();};
 const value=async(name='pay')=>(await database()).state.tables[table][name].values[field];
 const report=()=>safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 const restart=()=>{host=create();};
 return {turn,advance,tick,report,value,database,storage,restart,save,write,story:ctx.chatMetadata.tisya_engine.chat_uid};
}

test('step and jump agree on effective formulas, aliases, calendar reads and prior pulse writes',async()=>{
 const a=await setup(program()),b=await setup(program());
 await a.turn();await b.turn();
 const before=await a.database();
 const out=await a.advance(110);
 assert.equal((await a.database()).revision,before.revision+2); // one clock edit, one settlement
 const counts=a.report();
 assert.deepEqual([counts.pulses,counts.pulseChecks,counts.pulseApplied,counts.pulseSkipped,counts.pulseUnknown],[5,5,3,2,0]);
 assert.doesNotMatch(JSON.stringify(counts),/现价|补发|发放|pay|progress_current|tide/);
 for(const at of [102,104,106,108])await b.advance(at);
 assert.equal(out,await b.advance(110));
 assert.match(out,/存量 3 现价 6/);
 assert.equal(await a.value(),await b.value());
 const saved=await a.database();a.restart();
 assert.equal(await a.turn(),out);
 assert.deepEqual(await a.database(),saved);
});

test('pulse dice choose one command per boundary, with pause, retry and transactional rollback',async()=>{
 const f=await setup(program({...dice,pulseRef:'start'}));
 await f.turn();
 await f.tick(105,row('pause',1));
 const before=await f.database(),commit=f.storage.commit;
 f.storage.commit=async(id,...args)=>id===f.story?false:commit(id,...args);
 try{await assert.rejects(f.turn(),{code:'SAVE_CONFLICT'});}finally{f.storage.commit=commit;}
 assert.deepEqual(await f.database(),before);
 const first=await f.turn(); // 1..2 cannot reach 3. Bonus is then +2, so every subsequent roll succeeds.
 assert.match(first,/存量 3/);
 assert.equal(f.report().pulseRolls,2);
 const done=await f.database();f.restart();
 assert.equal(await f.turn(),first);
 assert.equal(f.report().pulseRolls,0);
 assert.deepEqual(await f.database(),done);
 await f.advance(115,row('pause',0));
 assert.equal(await f.value(),3);
 await f.advance(116);
 assert.equal(await f.value(),4);
});

test('parallel timers split fixed runs only at observed boundaries, same-instant readers see one balance',async()=>{
 const p=program({pulseRef:'stocked'});
 p.triggers.push(second);
 p.rules.push(gate('stocked','stock','lt','2'));
 const f=await setup(p);
 await f.turn();await f.advance(112);
 assert.equal(await f.value(),2);
 assert.equal(await f.value('stock'),5);
 assert.equal(await f.value('otherGate'),0);
 assert.equal(f.report().pulseChecks,6);
});

test('a cumulative clock reverses each boundary before sampling a sibling or the raw counter',async()=>{
 const p=program({clockMacro:'潮次',every:'1',pulseRef:'late'});
 p.rules.push(gate('late','clock','gte','110'));
 const f=await setup(p);
 await f.turn();await f.advance(116); // 104, 106, 110, 112, 116
 assert.equal(f.report().pulseChecks,5);
 assert.equal(await f.value(),3);
 p.commands.find(c=>c.name==='发放').value='7';
 await f.save();
 await f.advance(124);
 assert.equal(await f.value(),3);
 assert.equal(f.report().timeRebased,1);
 await f.advance(128);
 assert.equal(await f.value(),10);
});

test('an inaccessible pulse prerequisite cannot produce a roll, and restored data does not price a missing interval',async()=>{
 const f=await setup(program({...dice,pulseRef:'quota'}));
 await f.turn();
 await f.advance(105,{tableId:'M_ACCESS_RULES',recordId:'deny',values:{owner_table:table,owner_row_uuid:'pay',owner_field:field,
  permission:'read',audience_kind:'public',decision:'deny',value_state:'known'}});
 assert.equal(f.report().pulseUnknown,2);assert.equal(f.report().pulseRolls,0);
 await f.advance(109,{tableId:'M_ACCESS_RULES',recordId:'deny',remove:true});
 assert.equal(await f.value(),0);
 await f.advance(110);
 assert.equal(f.report().pulseRolls,0); // night: quota is false
 await f.advance(112);
 assert.equal(await f.value(),2);
});

test('excessive per-wake work rejects the whole batch instead of paying a prefix',async()=>{
 const f=await setup(program({every:'1'}));
 await f.turn();await f.tick(8293);
 const before=await f.database();
 await assert.rejects(f.turn(),{code:'MACRO_TIME_LIMIT'});
 assert.deepEqual(await f.database(),before);
 assert.equal(f.report().code,'MACRO_TIME_LIMIT');
});

test('pulse declaration checks both command branches, typed modifiers and nested rules',()=>{
 assert.doesNotThrow(()=>checkProgram(program({...dice,pulseBonus:'现价'})));
 assert.doesNotThrow(()=>checkProgram(program({...difficulty,pulseTargetMacro:'潮次'})));
 for(const patch of [{pulseRef:'missing'},{onMiss:'补发'},{...dice,pulseTest:'gt'},{...dice,pulseBonus:'潮名'},
   {pulseTargetMacro:'open'},{...dice,pulseTargetMacro:'open'},difficulty,{...difficulty,pulseTargetMacro:'潮名'},
   {...dice,onMiss:'发放'},{...dice,onMiss:'开始'},{...dice,pulseTarget:3},{...dice,pulseDice:'eval(1)'}])
  assert.throws(()=>checkProgram(program(patch)));
 const p=program(dice);
 p.triggers.push({name:'重复',mode:'turn',enabled:true,onPass:'补发'});
 assert.throws(()=>checkProgram(p),{code:'MACRO_TIME_CONFLICT'});
});

test('expiry precedes a same-time refresh, then both refresh predicates share the same pre-effect facts',async()=>{
 const p=program({pulseRef:'up'});
 p.rules.push(gate('up','otherGate'));
 p.triggers.push({...second,budget:'4',pulseRef:'start'});
 const f=await setup(p);
 await f.turn();await f.advance(108);
 assert.equal(await f.value(),1); // 102 only; at 104 the other state has already expired
 assert.equal(await f.value('stock'),1);
 assert.equal(f.report().pulseChecks,5);
 assert.equal(f.report().pulseBatches,4);
});

test('display renames preserve pending time, changed formulas anchor new rates and keep earlier wages',async()=>{
 const p=program();
 const f=await setup(p);
 await f.turn();
 p.macros.find(m=>m.name==='现价').name='调整后';
 p.rules.find(r=>r.id==='quota').when.all[0].macro='调整后';
 p.templates[0].template='存量 {{pay}} 现价 {{调整后}}';
 await f.save();await f.advance(102);
 assert.equal(await f.value(),1);
 assert.equal(f.report().timeRebased,0);
 p.macros.find(m=>m.name==='调整后').steps[0].value='0';
 await f.save();await f.advance(106);
 assert.equal(f.report().timeRebased,1);
 assert.equal(f.report().pulseChecks,0);
 assert.equal(await f.value(),1);
 await f.advance(108);
 assert.equal(await f.value(),2);
});

test('independent counters cannot order a write consumed by a concurrent pulse',async()=>{
 const p=program({pulseRef:'funded'});
 p.rules.push(gate('funded','stock','gte','1'));
 p.triggers.push({...second,clockMacro:'other'});
 const f=await setup(p);
 await f.turn();await f.tick(106,row('other',6));
 const before=await f.database();
 await assert.rejects(f.turn(),{code:'MACRO_TIME_CONFLICT'});
 assert.deepEqual(await f.database(),before);
});

test('a sibling calendar cannot read a root that a concurrent pulse also changes',async()=>{
 const p=program({pulseRef:'otherClock'});
 p.calendarFields.push({id:'fund',name:'资金期',source:'macro',ref:'stock',step:'2'});
 p.macros.push({name:'资金期数',mode:'calendar',field:'fund',output:'total'});
 p.rules.push(gate('otherClock','资金期数','lt','1'));
 p.triggers.push({...second,clockMacro:'other'});
 const f=await setup(p);
 await f.turn();await f.tick(106,row('other',6));
 const before=await f.database();
 await assert.rejects(f.turn(),{code:'MACRO_TIME_CONFLICT'});
 assert.deepEqual(await f.database(),before);
});

test('same effective value on a different linked subject fires, changing only the bonus subject does not',async()=>{
 const linked=(name,recordId)=>({name,table,field,mode:'value',subject:'linked',
  via:{subject:'record',table,recordId,field:'prerequisite_ref'}});
 const link=(recordId,id)=>({tableId:table,recordId,values:{prerequisite_ref:id}});
 const p={commands:[command('标记','pay','1')],rules:[],templates:[
  {enabled:true,name:'出站',template:'结果 {{接受.合计}}'}],
  macros:[linked('当前','gate'),linked('加值','otherGate'),
   {name:'一级',mode:'effective',base:'当前',steps:[{op:'add',value:'2'}]},
   {name:'二级',mode:'effective',base:'一级',steps:[]}],
  triggers:[{name:'接受',mode:'change',enabled:true,macro:'二级',bonus:'加值',dice:'d6',onPass:'标记'}]};
 const f=await setup(p,[link('gate','stock'),link('otherGate','stock')]);
 assert.equal(await f.turn(),undefined);
 assert.equal(await f.advance(101,link('otherGate','other')),undefined);
 assert.equal(await f.value(),0);
 const text=await f.advance(102,link('gate','other'));
 assert.match(text,/结果 [1-6]/);
 assert.equal(await f.value(),1);
 await f.write([link('gate','stock')]);
 assert.equal(await f.turn(),undefined);
 assert.equal(await f.value(),1);
});

test('formula payments consume the previous balance and the clock at each shared boundary without a gate',async()=>{
 const p=program({onPulse:'结算'});
 delete p.triggers[0].pulseRef;
 const amount={name:'当期',mode:'effective',base:'pay',steps:[{op:'add',value:'1'},
  {op:'add',value:'1',when:{macro:'潮名',compare:'eq',value:'夜'}}]};
 p.macros.push(amount);
 p.commands.push(dynamic('结算','pay','当期'),dynamic('留底','stock','pay'));
 p.triggers.push({...second,onPulse:'留底',budget:'90'});
 const a=await setup(p),b=await setup(p);
 await a.turn();await b.turn();
 const before=await a.database(),text=await a.advance(110);
 assert.equal((await a.database()).revision,before.revision+2);
 assert.equal(await a.value(),40); // 0 -> 1 -> 4 -> 9 -> 19 -> 40
 assert.equal(await a.value('stock'),33); // 0 + 1 + 4 + 9 + 19
 assert.equal(a.report().valueApplications,10);
 assert.equal(a.report().pulseBatches,5);
 for(const at of [102,104,106,108])await b.advance(at);
 assert.equal(await b.advance(110),text);
 assert.equal(await b.value('stock'),33);
 a.restart();
 const saved=await a.database();
 assert.equal(await a.turn(),text);
 assert.deepEqual(await a.database(),saved);
 amount.steps[0].value='2';
 await a.save();await a.advance(114);
 assert.equal(await a.value(),40);
 assert.equal(await a.value('stock'),113); // only the edited stream rebases
 assert.equal(a.report().timeRebased,1);
});

test('dynamic expiry takes its own instant, then ordinary actions share the post-period readout',async()=>{
 const p=program({budget:'6',onPulse:'逐潮',onLeave:'记录时刻'});
 delete p.triggers[0].pulseRef;
 p.commands.push(dynamic('逐潮','pay','潮次'),dynamic('记录时刻','other','刻度','set'),
  dynamic('结账','stock','合计','set'),dynamic('备份','pause','stock','set'));
 p.macros.push({name:'合计',mode:'effective',base:'other',steps:[{op:'add',macro:'pay'}]});
 p.triggers.push({name:'核算',enabled:true,mode:'turn',onPass:'结账'},{name:'复查',enabled:true,mode:'turn',onPass:'备份'});
 const f=await setup(p);
 await f.turn();await f.advance(112);
 assert.equal(await f.value(),1); // 102 -> 0, 104 -> 1, no payout at 106
 assert.equal(await f.value('other'),106);
 assert.equal(await f.value('stock'),107);
 assert.equal(await f.value('pause'),0);
});

test('changing an external amount cannot retroactively alter an exit or cancel unrelated fixed credits',async()=>{
 const p=program({budget:'6',onLeave:'加奖'});
 delete p.triggers[0].pulseRef;
 p.commands.push(dynamic('加奖','pay','other'));
 const f=await setup(p);
 await f.turn();await f.advance(112,row('other',9));
 assert.equal(await f.value(),2);
 assert.equal(await f.value('gate'),0);
 assert.equal(f.report().exitUnknown,1);
 assert.equal(f.report().pulseChecks,0);
});

test('an uncertain historical exit cannot consume a separate current selection of the same command',async()=>{
 const p=program({budget:'6',onLeave:'加奖'});
 delete p.triggers[0].pulseRef;
 p.commands.push(dynamic('加奖','pay','other'));
 p.triggers.push({name:'独立奖',enabled:true,mode:'turn',onPass:'加奖'});
 const f=await setup(p);
 await f.turn();await f.advance(112,row('other',9));
 assert.equal(await f.value(),11);
 assert.equal(f.report().exitUnknown,1);
 assert.equal(f.report().valueApplications,1);
});

test('calendar amounts follow changed roots both at final selection and in the next proof',async()=>{
 const p=program({onPulse:'按次'});
 delete p.triggers[0].pulseRef;
 p.calendarFields.push({id:'rate',name:'份额',source:'macro',ref:'other',offset:'2',step:'2'},
  {id:'paid',name:'超额',source:'macro',ref:'pay',offset:'1',step:'1'});
 p.macros.push({name:'份额',mode:'calendar',field:'rate',output:'total'},
  {name:'超额',mode:'calendar',field:'paid',output:'total'});
 p.commands.push(command('增加','other','4'),dynamic('按次','pay','份额'),dynamic('记账','stock','超额','set'));
 p.rules.push(gate('late','clock','gte','106'));
 p.triggers.push({name:'增加份额',enabled:true,mode:'turn',onPass:'增加'},
  {name:'核算',enabled:true,mode:'condition',ruleRef:'late',onPass:'记账'});
 const f=await setup(p);
 await f.turn();await f.advance(106);
 assert.equal(await f.value(),3); // 3 * ((4 - 2) / 2)
 assert.equal(await f.value('stock'),2);
 await f.advance(110);
 assert.equal(await f.value(),9); // 3 + 2 * ((8 - 2) / 2)
 assert.equal(await f.value('stock'),8);
 assert.equal(f.report().pulseUnknown,0);
});

test('a dynamic miss amount uses the current observation only when the historical amount is uncertain',async()=>{
 const p=program({...dice,pulseRef:'start',onMiss:'另发'});
 delete p.triggers[0].pulseBonus;
 p.commands.push(dynamic('另发','pay','other'));
 const f=await setup(p);
 await f.turn();await f.advance(106,row('other',4));
 assert.equal(await f.value(),4);
 assert.equal(f.report().pulseUnknown,2);
 assert.equal(f.report().pulseRolls,1);
 await f.advance(110);
 assert.equal(await f.value(),12);
 assert.equal(f.report().pulseRolls,2);
});

test('a missing operand half way through a jump aborts earlier writes and timer advancement',async()=>{
 const p=program({onPulse:'按期'});
 delete p.triggers[0].pulseRef;
 p.macros.push({name:'问题数',mode:'effective',base:'open',steps:[
  {op:'divide',value:'0',when:{macro:'潮名',compare:'eq',value:'夜'}}]});
 p.commands.push(dynamic('按期','pay','问题数'));
 const f=await setup(p);
 await f.turn();await f.tick(106);
 const before=await f.database();
 await assert.rejects(f.turn(),{code:'COMMAND_SOURCE'});
 assert.equal(f.report().code,'COMMAND_SOURCE');
 assert.deepEqual(await f.database(),before);
});

test('an amount alone can make two independent timelines conflict',async()=>{
 const p=program({onPulse:'调拨'});
 delete p.triggers[0].pulseRef;
 p.commands.push(dynamic('调拨','pay','stock'));
 p.triggers.push({...second,clockMacro:'other'});
 const f=await setup(p);
 await f.turn();await f.tick(106,row('other',6));
 const before=await f.database();
 await assert.rejects(f.turn(),{code:'MACRO_TIME_CONFLICT'});
 assert.deepEqual(await f.database(),before);
});

test('a shared pulse reads both sides before same-instant writes regardless of timer order',async()=>{
 const p=program({budget:'12'});
 p.rules.find(r=>r.id==='quota').when={all:[{macro:'pay',compare:'lt',valueMacro:'stock'}]};
 p.rules.push({id:'restock',name:'补库',when:{any:[{ruleRef:'quota'},{ruleRef:'start'}]}});
 p.commands.push(dynamic('续存','stock','open'));
 p.triggers.unshift({...second,pulseRef:'restock',onPulse:'续存'});
 const a=await setup(p),b=await setup({...p,triggers:[...p.triggers].reverse()});
 await a.turn();await b.turn();
 const out=await a.advance(110);
 for(const at of [102,104,106,108])await b.advance(at);
 assert.equal(await b.advance(110),out);
 for(const f of [a,b]){
  assert.equal(await f.value(),4); // 102 sees 0 < 0, then four periods see a one-unit lead
  assert.equal(await f.value('stock'),5);
 }
 assert.equal(a.report().pulseBatches,5);
 assert.equal(a.report().pulseApplied,9);
 assert.equal(a.report().macroComparisons,5); // the first boundary still sees the initial pair
 assert.deepEqual([a.report().durationPlanBuilds,a.report().durationPlanHits],[1,1]);
 assert.ok(a.report().ruleHits>=5);
 const settled=await a.database();
 a.restart();
 assert.equal(await a.turn(),out);
 assert.deepEqual(await a.database(),settled);
});

test('renaming a right-hand formula preserves accrual, editing it cannot reprice elapsed periods',async()=>{
 const p=program(),quota={macro:'pay',compare:'lt',valueMacro:'额度'};
 const limit={name:'额度',mode:'effective',base:'open',steps:[{op:'add',value:'2'}]};
 p.macros.push(limit);
 p.rules.find(r=>r.id==='quota').when={all:[quota]};
 const f=await setup(p);
 await f.turn();
 limit.name=quota.valueMacro='上限';
 await f.save();await f.advance(104);
 assert.equal(await f.value(),2);
 assert.equal(f.report().timeRebased,0);
 limit.steps[0].value='8';
 await f.save();await f.advance(108);
 assert.equal(f.report().timeRebased,1);
 assert.equal(f.report().pulseChecks,0);
 assert.equal(await f.value(),2);
 await f.advance(110);
 assert.equal(await f.value(),3);
});

test('a right-hand calendar in a command modifier resolves on each boundary and tracks its real source',async()=>{
 const p=program({onPulse:'加发'});
 delete p.triggers[0].pulseRef;
 const when={macro:'open',compare:'lte',valueMacro:'潮次'};
 p.macros.push({name:'当期',mode:'effective',base:'open',steps:[{op:'add',value:'2',when}]});
 p.commands.push(dynamic('加发','pay','当期'));
 const f=await setup(p);
 await f.turn();
 p.macros.find(m=>m.name==='潮次').name=when.valueMacro='潮序';
 await f.save();await f.advance(110); // tide totals 0, 1, 2, 2, 3
 assert.equal(await f.value(),13);
 assert.equal(f.report().timeRebased,0);
 p.calendarFields[1].parts[0].size='1';
 await f.save();await f.advance(114);
 assert.equal(f.report().timeRebased,1);
 assert.equal(await f.value(),13);
 await f.advance(116);
 assert.equal(await f.value(),16);
});

test('a changed or revoked right operand cannot authorize earlier dice rolls',async()=>{
 const p=program({pulseDice:'d2',pulseTarget:'1',pulseTest:'gte'});
 p.rules.find(r=>r.id==='quota').when={all:[{macro:'open',compare:'lte',valueMacro:'stock'}]};
 const f=await setup(p);
 await f.turn();await f.advance(106,row('stock',1));
 assert.equal(f.report().pulseUnknown,2);
 assert.equal(f.report().pulseRolls,1);
 assert.equal(await f.value(),1);
 const deny={tableId:'M_ACCESS_RULES',recordId:'deny'};
 await f.advance(110,{...deny,values:{owner_table:table,owner_row_uuid:'stock',owner_field:field,
  permission:'read',audience_kind:'public',decision:'deny',value_state:'known'}});
 assert.equal(f.report().pulseUnknown,2);
 assert.equal(f.report().comparisonUnknown,1); // the current boundary reuses the turn's unknown pair
 assert.deepEqual([f.report().macroComparisons,f.report().ruleHits],[1,2]);
 assert.equal(f.report().pulseRolls,0);
 await f.advance(113,{...deny,remove:true});
 assert.equal(f.report().pulseRolls,0);
 await f.advance(114);
 assert.equal(await f.value(),2);
});

test('a right operand alone can conflict with a writer on a different counter',async()=>{
 for(const modifier of [false,true]){
  const p=program(),when={macro:'open',compare:'gt',valueMacro:'stock'};
  if(modifier){
   delete p.triggers[0].pulseRef;
   p.triggers[0].onPulse='加发';
   p.macros.push({name:'当期',mode:'effective',base:'open',steps:[{op:'add',value:'1',when}]});
   p.commands.push(dynamic('加发','pay','当期'));
  }else p.rules.find(r=>r.id==='quota').when={all:[when]};
  p.triggers.push({...second,clockMacro:'other'});
  const f=await setup(p);
  await f.turn();await f.tick(106,row('other',6));
  const before=await f.database();
  await assert.rejects(f.turn(),{code:'MACRO_TIME_CONFLICT'});
  assert.deepEqual(await f.database(),before);
 }
});

test('pulse difficulty reads the calendar and pre-write balance at each instant, independent of jump and timer order',async()=>{
 const p=program(difficulty);
 delete p.triggers[0].pulseRef;
 p.macros.push({name:'难度',mode:'effective',base:'open',steps:[
  {op:'add',value:'2',when:{macro:'stock',compare:'gte',value:'3'}},
  {op:'add',value:'2',when:{macro:'潮名',compare:'eq',value:'夜'}}]});
 p.triggers.push(second);
 const a=await setup(p),b=await setup({...p,triggers:[...p.triggers].reverse()});
 await a.turn();await b.turn();
 const text=await a.advance(110);
 // At stock 0..4, targets are 1, 3, 1, 3, 5. Every d2 has the same outcome.
 for(const [i,total] of [1,3,4,6,8].entries()){
  const next=await b.advance(102+i*2);
  assert.equal(await b.value(),total);
  if(i===4)assert.equal(next,text);
 }
 assert.equal(await a.value(),8);
 assert.equal(await a.value('stock'),5);
 const counts=a.report();
 assert.deepEqual([counts.targetReads,counts.targetUnknown,counts.pulseRolls],[5,0,5]);
 assert.doesNotMatch(JSON.stringify(counts),/难度|stock|潮名/);
 const saved=await a.database();
 a.restart();
 assert.equal(await a.turn(),text);
 assert.deepEqual(await a.database(),saved);
 assert.equal(a.report().pulseRolls,0);
});

test('a renamed target keeps accrual while a new formula or a return to fixed difficulty rebases once',async()=>{
 const p=program(difficulty);
 const limit={name:'难度',mode:'effective',base:'open',steps:[{op:'add',value:'0'}]};
 p.macros.push(limit);
 const f=await setup(p);
 await f.turn();
 limit.name=p.triggers[0].pulseTargetMacro='门槛';
 await f.save();await f.advance(104);
 assert.equal(f.report().timeRebased,0);
 assert.equal(await f.value(),2);
 limit.steps[0].value='2';
 await f.save();await f.advance(108);
 assert.equal(f.report().timeRebased,1);
 assert.equal(f.report().pulseRolls,0);
 await f.advance(110);
 assert.equal(await f.value(),4);
 delete p.triggers[0].pulseTargetMacro;
 p.triggers[0].pulseTarget='1';
 await f.save();await f.advance(114);
 assert.equal(f.report().timeRebased,1);
 assert.equal(f.report().pulseRolls,0);
 await f.advance(116);
 assert.equal(await f.value(),5);
 assert.equal(f.report().targetReads,0);
});

test('revoked and changed external targets do not issue rolls or miss payments for unobserved periods',async()=>{
 const f=await setup(program({...difficulty,pulseTargetMacro:'stock'}));
 await f.turn();await f.advance(106,row('stock',3));
 assert.equal(f.report().pulseUnknown,2);
 assert.equal(f.report().targetReads,1);
 assert.equal(f.report().pulseRolls,1);
 assert.equal(await f.value(),2);
 const deny={tableId:'M_ACCESS_RULES',recordId:'deny'};
 await f.advance(110,{...deny,values:{owner_table:table,owner_row_uuid:'stock',owner_field:field,
  permission:'read',audience_kind:'public',decision:'deny',value_state:'known'}});
 assert.equal(f.report().pulseUnknown,2);
 assert.equal(f.report().targetUnknown,1); // 108 is excluded before evaluating a target at 110
 assert.equal(f.report().pulseRolls,0);
 await f.advance(113,{...deny,remove:true});
 assert.equal(f.report().pulseRolls,0);
 assert.equal(await f.value(),2);
 await f.advance(114);
 assert.equal(await f.value(),4);
});

test('a fractional difficulty skips only its own periods without drawing or choosing the miss branch',async()=>{
 const p=program(difficulty);
 p.macros.push({name:'难度',mode:'effective',base:'open',steps:[
  {op:'divide',value:'2',when:{macro:'潮名',compare:'eq',value:'夜'}}]});
 const f=await setup(p);
 await f.turn();await f.advance(110);
 const report=f.report();
 assert.deepEqual([report.targetReads,report.targetUnknown,report.pulseRolls,report.pulseUnknown],[5,2,3,2]);
 assert.equal(await f.value(),3);
});

test('a target formula alone prevents unordered cross-clock writes before any settlement',async()=>{
 const p=program(difficulty);
 p.macros.push({name:'难度',mode:'effective',base:'stock',steps:[{op:'add',value:'1'}]});
 p.triggers.push({...second,clockMacro:'other'});
 const f=await setup(p);
 await f.turn();await f.tick(106,row('other',6));
 const before=await f.database();
 await assert.rejects(f.turn(),{code:'MACRO_TIME_CONFLICT'});
 assert.deepEqual(await f.database(),before);
});
