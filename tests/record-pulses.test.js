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
const gate=(id,macro,compare='eq',value='1')=>({id,name:id,when:{all:[{macro,compare,value}]}});
const time=(name,output)=>({name,mode:'calendar',field:'tide',output});
const dice={pulseDice:'d2',pulseBonus:'pay',pulseTest:'gte',pulseTarget:'3',onMiss:'补发'};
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
 for(const patch of [{pulseRef:'missing'},{onMiss:'补发'},{...dice,pulseTest:'gt'},{...dice,pulseBonus:'潮名'},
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
