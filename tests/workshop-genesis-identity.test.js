import test from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import {Runtime} from '../engine/runtime.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}
import {initializeState} from '../engine/materials.mjs'
import {genesisForms} from '../engine/genesis-forms.mjs'
import {genesisPanel} from '../engine/atelier/genesis-panel.js'
import {registerSheet,newDraft,revise,confirmCore,setPartEnabled} from '../engine/atelier/genesis.mjs'
import {mountWorkshop} from '../engine/world-workshop.mjs'
import {workshopObjectSources as find} from '../engine/workshop-actors.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

const secret='P02_HIDDEN_CANARY',hold='T_DYN_HOLDINGS_INVENTORY',entity='T_SYS_ENTITIES',asset='T_STATIC_ITEMS_SKILLS'
const org='T_STATIC_ORGANIZATIONS',place='T_STATIC_PLACES',list='M_LIST_VALUES'
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
function fixture(){
 const e=new Runtime(initializeState(catalog,{world_ref:'world',session_ref:'chat',branch_ref:'main'}))
 const put=(table,id,values)=>e.newRecord(table,values,id)
 put(place,'one',{name:'正厅'})
 put(place,'two',{name:'别院'})
 put(place,'room',{name:'展台',parent_place_ref:'one'})
 put(place,'annex',{name:'展台',parent_place_ref:'two'})
 put(asset,'cloth',{name:'衣料',tradeable:false,usage:'演出'})
 put(entity,'owner',{kind:'character',name:'店主'})
 put(entity,'copy',{kind:'item',name:'布料',instance_name:'绣边',origin_record_ref:'origin',aliases:'蓝边'})
 put('M_FIELD_REFERENCES','origin',{owner_table:entity,owner_row_uuid:'copy',owner_field:'origin_record_ref',target_table:asset,target_row_uuid:'cloth',reference_kind:'record',resolution_status:'resolved'})
 put(hold,'a',{item_ref:'cloth',item_instance_ref:'copy',instance_name:'围巾',owner_ref:['o'],holder_ref:['b'],location_ref:'one'})
 put(hold,'c',{item_ref:'cloth',instance_name:'围巾',location_ref:'two'})
 put(hold,'ended',{item_ref:'cloth',instance_name:secret,holding_end:'ended'})
 put(list,'o',{owner_table:hold,owner_row_uuid:'a',owner_field:'owner_ref',item_type:'reference',target_table:entity,target_row_uuid:'owner',value_state:'known'})
 put(list,'b',{owner_table:hold,owner_row_uuid:'a',owner_field:'holder_ref',item_type:'text',text_value:'领班',value_state:'known'})
 put(org,'guild',{name:'戏社',full_name:'城南戏社',aliases:['aka'],duty:'排练',power_source:'当班成员推举',leader_ref:'owner'})
 put(list,'aka',{owner_table:org,owner_row_uuid:'guild',owner_field:'aliases',item_type:'text',text_value:'南社',value_state:'known'})
 put('T_DYN_TASKS','task',{name:'巡演',responsible_ref:'owner',status:'接受'})
 put('T_DYN_EVENTS','event',{title:'巡演',location_ref:'two'})
 return {state:e.data,contextKey:'test',revision:4}
}
const read=(db,id,term='',n=0)=>find(db,id,term,find(db,id,term).choices[n]?.token).detail
test('P02 labels never bind two copies or a definition; declared owner, actual holder and location stay separate',()=>{
 const db=fixture(),before=JSON.stringify(db.state.tables)
 const a=find(db,'O04','围巾')
 assert.equal(a.choices.length,2);assert(a.choices.every(x=>x.same))
 assert.notEqual(a.choices[0].token,a.choices[1].token)
 assert(!JSON.stringify(a).includes('店主'));assert(!JSON.stringify(a).includes(secret))
 assert.deepEqual(Object.fromEntries(read(db,'O04','围巾').values),{定义:'衣料',实例:'绣边',所有者:'店主',实际保管:'领班',存放地点:'正厅'})
 assert.deepEqual(Object.fromEntries(read(db,'O04','围巾',1).values),{定义:'衣料',存放地点:'别院'})
 assert.deepEqual(Object.fromEntries(read(db,'O04','衣料',2).values),{用途:'演出',定义允许交易:'否'})
 assert.equal(find(db,'O04',secret).choices.length,0)
 assert(find(db,'O04','围巾','围巾').stale)
 assert.equal(JSON.stringify(db.state.tables),before)
})
test('P02 aliases, nested places, organization duties, responsibilities and instances use their original references',()=>{
 const db=fixture()
 for(const m of ['O01','O06']){
  const v=read(db,m,'蓝边')
  assert.deepEqual(Object.fromEntries(v.values),{原点档案:'衣料',通称:'布料',别称:'蓝边'})
 }
 assert.equal(find(db,'O03','展台').choices.length,2)
 assert.equal(read(db,'O03','别院',1).values[0][1],'别院')
 assert.equal(Object.fromEntries(read(db,'O02','南社').values).权力来源,'当班成员推举')
 assert.equal(Object.fromEntries(read(db,'O05','巡演').values).负责者,'店主')
 assert.equal(find(db,'O05','巡演').choices.length,2)
 assert.throws(()=>find(db,'P02'),/GENESIS_PART/)
})
test('P02 skips hidden, inactive, unowned and mismatched children, repeated reads recheck scope and evidence',()=>{
 const db=fixture(),t=db.state.tables
 const token=find(db,'O04','围巾').choices[0].token
 for(const k of ['session_ref','branch_ref','world_ref']){
  const s=db.state.runtime.scope,old=s[k];s[k]='changed'
  assert(find(db,'O04','围巾',token).stale);s[k]=old
 }
 t[entity].owner.values.lock_level='L3'
 t[list].b.values.owner_field='owner_ref'
 assert(find(db,'O04','围巾',token).stale)
 const v=JSON.stringify(read(db,'O04','围巾'))
 assert(!/店主|领班|所有者|实际保管/.test(v))
 t[hold].a.values.scope_branch_id='else'
 assert.equal(find(db,'O04','围巾').choices.length,1)
 delete t[hold].a.values.scope_branch_id
 t.M_FIELD_REFERENCES.origin.values.target_row_uuid='different'
 assert.equal(find(db,'O04','围巾').choices.length,1)
 t[org].guild.values.lock_level='E'
 assert.equal(find(db,'O02','南社').choices.length,0)
})
test('P02 reads only on request, locks out changed choices and clears the temporary comparison on leaving the part',async t=>{
 const db=fixture(),registry=genesisForms(db.state),win=new Window(),root=win.document.body
 globalThis.window=win
 const d=registerSheet(newDraft('O04'),registry.forms)
 for(const k of ['plan','anchor','tags','unique'])revise(d,k,k)
 confirmCore(d);setPartEnabled(d,'P02',true)
 const book={active:'O04',drafts:{O04:d},library:[]},before=structuredClone(book)
 let calls=0,late,delay=false,live=true
 const errors=[]
 const options={current:()=>live,genesis:async()=>registry,changed(){},objectSources:async(...args)=>{
  calls++;if(delay)await new Promise(r=>{late=r})
  return find(db,...args)
 }}
 const panel=genesisPanel({root,get:()=>({genesis:book}),options,leave(){},toast:x=>errors.push(x)})
 t.after(()=>{panel.dispose();win.close();delete globalThis.window})
 const select=k=>{const el=root.querySelector('[data-sel=part]');el.value=k;el.dispatchEvent(new win.Event('change',{bubbles:true}))}
 const click=k=>root.querySelector('[data-g="'+k+'"]').click()
 await panel.open();select('P02')
 assert.equal(calls,0)
 const term=root.querySelector('[data-identity-query]');term.value='围巾'
 click('identitySearch');await tick()
 assert.equal(calls,1);assert(root.textContent.includes('同名'));assert(!root.textContent.includes('领班'))
 click('identityPick:0');await tick()
 assert(root.textContent.includes('领班'));assert(root.textContent.includes('店主'));assert.equal(panel.report().identity.detail,true)
 click('identityList');db.revision++;click('identityPick:0');await tick()
 assert(root.textContent.includes('已变化'));assert(!root.textContent.includes('领班'))
 assert(panel.report().identity.stale)
 select('O04');select('P02')
 assert(!root.textContent.includes('围巾'));assert.equal(panel.report().identity.matches,0)
 delay=true;click('identitySearch');assert.equal(panel.report().identity.stage,'collecting')
 live=false;late();await tick()
 assert(!root.textContent.includes('围巾'));assert.equal(panel.report().identity,null)
 assert.deepEqual(errors,[]);assert.deepEqual(book,before)
})
test('P02 diagnostic remains count-only through stale, timeout, error, and empty states',()=>{
 for(const stage of ['available','collecting','timeout','unavailable','empty','error']){
  const identity={stage,stale:true,token:secret,term:secret,matches:2,same:2,detail:true}
  const report=safeRuntimeInspection({workshop:{stage,flow:{stage,genesis:{stage,identity}}}})
  assert.equal(report.genesisIdentity.stage,stage);assert.equal(report.genesisIdentity.matches,2)
  assert(!JSON.stringify(report).includes(secret))
 }
})
test('P02 service reuses the live world check on both sides of a read',async()=>{
 const w=new Window(),body=w.document.body,db=fixture()
 let guard=1,cfg,finish,reads=0
 const service={scope:()=>guard,read:async()=>++reads===1?db:new Promise(r=>{finish=r}),name:()=>'',load:async()=>({openAtelier:(frame,options)=>{cfg=options;return {dispose(){},dirty:()=>false}}})}
 const panel=mountWorkshop(body,{assetBase:'',service,current:()=>true})
 try{
  body.querySelector('[data-workshop=map]').click();await panel.settled()
  assert.equal(reads,1)
  const late=cfg.objectSources('O04','');guard=2;finish(db)
  await assert.rejects(late,{code:'CHAT_CHANGED'})
  await assert.rejects(cfg.objectSources('O04',''),{code:'CHAT_CHANGED'})
  assert.equal(reads,2)
 }finally{panel.dispose();await w.happyDOM.close()}
})
test('P02 active claims on a single instance require review; a past claim or another branch cannot make a conflict',()=>{
 const db=fixture(),holds=db.state.tables[hold]
 holds.c.values.item_instance_ref='copy';holds.c.states.item_instance_ref='known'
 const old=read(db,'O04','围巾')
 assert(Object.fromEntries(old.values).待核)
 assert(!JSON.stringify(old).includes('店主'))
 holds.c.values.scope_branch_id='else'
 assert.equal(Object.fromEntries(read(db,'O04','围巾').values).所有者,'店主')
 delete holds.c.values.scope_branch_id;holds.c.values.holding_end='done'
 assert.equal(Object.fromEntries(read(db,'O04','围巾').values).实际保管,'领班')
})
test('P02 named search works beyond the first results and a new revision invalidates even the same label',()=>{
 const db=fixture(),rows=db.state.tables[org]
 for(let n=0;n<55;n++){
  const o=rows['org'+n]=structuredClone(rows.guild)
  o.values.name='社团'+n
 }
 const a=find(db,'O02')
 assert.equal(a.choices.length,40);assert(a.more)
 const b=find(db,'O02','社团54')
 assert.equal(b.choices.length,1);assert(!b.more)
 db.revision++
 assert.equal(find(db,'O02','社团54',b.choices[0].token).detail,null)
})
