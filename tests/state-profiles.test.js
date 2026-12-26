import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}
import {initializeState} from '../engine/materials.mjs'
import {characterOriginValues} from '../engine/character-identity.mjs'
import {characterCodexView} from '../engine/codex-character-view.mjs'
import {objectArchiveIdentity,advanceObjectArchive} from '../engine/object-archive.mjs'
import {bindStateDomains,stateDomainsDataReader} from '../engine/state-domains.mjs'
import {inspectStateTopology} from '../engine/state-topology.mjs'
import {safeDataInspection} from '../inspection-report.js'
const D='T_CHAR_DOSSIER',S='T_CHAR_SKILLS',H='T_DYN_HOLDINGS_INVENTORY',I='T_STATIC_ITEMS_SKILLS'
const M='T_CHAR_MEASURES',G='T_DYN_ENTITY_GAUGES',world={world_ref:'world',session_ref:'session',branch_ref:'branch'}
const gate={key:'skill',owner:'archive',values:['start','ready'],level:1,visible:{flag:'read'},adopt:{flag:'use'}}
const bands=[{value:'start',min:0,below:60},{value:'ready',min:60,max:100}]
const skill={...gate,binding:{table:S,record:'s',field:'proficiency',cases:bands}}
const life={...gate,key:'life',binding:{field:'life_stage',cases:[{value:'start',is:'early'},{value:'ready',is:'late'}]},
 profiles:['start','ready'].map(value=>({value,marker:value,detail:'CANARY_'+value,close:{flag:'near'},offer:'offer_'+value}))}
const base=initializeState(catalog,world)
function setup(domains=[life,skill],table=D,record='p'){
 const e=new Runtime(structuredClone(base))
 const put=(t,k,v)=>e.newRecord(t,v,k)
 for(const key of ['p','q'])put(D,key,{name:'same',life_stage:'early'})
 put(I,'item',{name:'tool',max_durability:100,base_value:3})
 put(S,'s',{char_ref:'p',asset_ref:'item',proficiency:59})
 for(const [id,durability] of [['x',0],['y',80]])put(H,id,{item_ref:'item',durability})
 const flags={read:true,use:true,near:true},scope={...world,scenario:'a',instance:'b',archive:objectArchiveIdentity(e.data,table,record).archive_id}
 const viewer={actor:'p',purpose:'story',epoch:'1',now:1}
 const cfg={object:{table,record},domains,scope,
  frame:()=>({...viewer,...scope,state:e.data,revision:e.data.runtime.revision}),
  access:(key,value,version,f)=>({...f,key,value,version,flags,clearance:2,allowed:true,revoked:false,adopt:true})}
 const edit=(t,r,k,v)=>{const tx=e.transaction('edit-'+e.data.runtime.revision,{t,r,k,v},()=>{e.set([t,r,k,[]],v);return true});assert.equal(tx.status,'COMMITTED',tx.code)}
 return {e,put,cfg,view:bindStateDomains(cfg),viewer,flags,edit}
}
test('one dossier edit switches the portrait and the graph, leaves one archive change and no stage table',()=>{
 const {e,view,edit}=setup()
 const old=advanceObjectArchive({state:e.data,local_revision:1})
 const graph=inspectStateTopology(life,{domain:'life',start:'a',nodes:[{id:'a',value:'start',next:['b']},{id:'b',value:'ready',next:[],end:true}]})
 assert.equal(view.get('life').profile.detail,'CANARY_start')
 assert(graph.accepts(view,'a'));assert(!graph.accepts(view,'b'))
 const tables=Object.keys(e.data.tables)
 edit(D,'p','life_stage','late')
 assert.equal(view.get('life').profile.marker,'ready')
 assert(!JSON.stringify(view.list()).includes('CANARY_start'))
 assert(!graph.accepts(view,'a'));assert(graph.accepts(view,'b'))
 assert.equal(view.get('skill').value,'start')
 const now=advanceObjectArchive({state:e.data,local_revision:2},old)
 assert.equal(now.dossiers.filter(d=>d.versions.length===2).length,1)
 assert(!JSON.stringify(now).includes('CANARY_'))
 assert.deepEqual(Object.keys(e.data.tables),tables)
})
test('one owned skill changes at a decimal boundary and rolls back without aging anyone',()=>{
 const {view,edit,e,cfg}=setup()
 for(const [n,want] of [[0,'start'],[59.99,'start'],[60,'ready'],[100,'ready'],[101,null],[59,'start']]){
  edit(S,'s','proficiency',n)
  assert.equal(view.get('skill')?.value??null,want)
  assert.equal(view.get('life').value,'start')
 }
 e.record(S,'s').values.char_ref='q'
 assert.equal(view.get('skill'),null)
 e.record(S,'s').values.char_ref='p'
 e.record(S,'s').states.proficiency='unknown'
 let calls=0;cfg.readOwner=()=>{calls++;throw Error()}
 assert.equal(bindStateDomains(cfg).get('skill'),null);assert.equal(calls,0)
})
test('numeric values stay on one copy, zero differs from absence and the definition maximum',()=>{
 const make=id=>({...gate,key:id,binding:{table:H,record:id,field:'durability',cases:[{value:'start',min:0,max:0},{value:'ready',above:0}]}})
 const {e,view}=setup([make('x'),make('y'),{...gate,key:'price',binding:{field:'base_value',cases:bands}}],I,'item')
 assert.deepEqual(view.list().map(r=>r.value),['start','ready','start'])
 e.record(H,'x').states.durability='cleared';assert.equal(view.get('x'),null)
 e.record(H,'y').values.durability=101;assert.equal(view.get('y'),null)
 e.record(H,'y').values.durability='80';assert.equal(view.get('y'),null)
 e.record(H,'y').values.durability=0.01;assert.equal(view.get('y').value,'ready')
 e.record(H,'y').values.holding_end='time';assert.equal(view.get('y'),null);delete e.record(H,'y').values.holding_end
 e.record(H,'y').values.item_ref='other';assert.equal(view.get('y'),null)
})
test('existing character measures and their scale are shared with the character codex',()=>{
 const domain={...gate,binding:{table:M,record:'m',field:'value',axis:'speed',cases:bands}}
 const {view,put,e}=setup([domain])
 put('T_TYPE_ATTRIBUTES','speed',{axis_key:'attribute.AGI',axis_label:'speed',minimum:0,maximum:80})
 put(M,'m',{char_ref:'p',axis_ref:'speed',value:60})
 assert.equal(characterCodexView(e.data,'p').attributes.AGI.value,60)
 assert.equal(view.get('skill')?.value,'ready')
 e.record(M,'m').values.value=81;assert.equal(view.get('skill'),null)
 e.record(M,'m').values.value=70;e.record(M,'m').values.axis_ref='other';assert.equal(view.get('skill'),null)
})
test('entity gauges require exact origin, field, validity and a current reading',()=>{
 const {view,put,e}=setup([{...gate,binding:{table:G,record:'g',field:'value',axis:'energy',cases:bands}}])
 put('T_SYS_ENTITIES','ent',{kind:'character',origin_record_ref:'link'})
 put('M_FIELD_REFERENCES','link',characterOriginValues('ent','p'))
 put(G,'g',{entity_id:'ent',name:'energy',field_key:'energy',value:70,minimum:0,maximum:100,validity:'有效'})
 assert.equal(view.get('skill')?.value,'ready')
 for(const [k,v]of Object.entries({effective_to:'time',unknown_status:'?',field_key:'other',validity:'失效',maximum:50})){
  const values=e.record(G,'g').values,old=values[k];values[k]=v;assert.equal(view.get('skill'),null,k);values[k]=old
 }
 e.record('M_FIELD_REFERENCES','link').values.target_row_uuid='q';assert.equal(view.get('skill'),null)
})
test('visibility, close observation and permission to act are checked separately on each read',()=>{
 const {viewer,view,flags,e,cfg}=setup()
 flags.use=false;assert(!view.get('life').profile.offer)
 flags.near=false;assert.deepEqual(view.get('life').profile,{marker:'start'})
 flags.read=false;assert.deepEqual(view.list(),[])
 flags.read=true;viewer.actor='q';assert.equal(view.get('life'),null)
 viewer.actor='p';e.record(D,'p').states.life_stage='unknown';assert.equal(view.get('life'),null)
 e.record(D,'p').states.life_stage='known';e.record(D,'p').values.life_stage='not recorded';assert.equal(view.get('life'),null)
 e.record(D,'p').values.life_stage='late'
 const prior=cfg.access;cfg.access=(...args)=>{viewer.epoch+='1';return prior(...args)}
 assert.deepEqual(bindStateDomains(cfg).list(),[])
 e.data.runtime.scope.branch_ref='elsewhere';assert.deepEqual(view.list(),[])
})
test('locked columns, mismatched schema, foreign metadata, unknown relations and duplicates cannot grant a node',()=>{
 const {cfg,e,view}=setup()
 const f=e.data.schema[S].fields.find(f=>f.key==='proficiency')
 f.lock_level='L2';assert.equal(view.get('skill'),null);delete f.lock_level
 f.type='TEXT';assert.equal(view.get('skill'),null);f.type='NUMBER'
 e.record(S,'s').states.char_ref='unknown';assert.equal(view.get('skill'),null)
 e.record(S,'s').states.char_ref='known';e.record(S,'s').values.scope_world_id='else';assert.equal(view.get('skill'),null)
 for(const cases of [[{value:'start',max:60},bands[1]],[bands[0],bands[0]],[bands[0],{value:'ready',min:NaN}],[bands[0]]]){
  assert.throws(()=>bindStateDomains({...cfg,domains:[{...skill,binding:{...skill.binding,cases}}]}),{code:'STATE_DOMAIN_RULE'})
 }
 for(const change of [{owner:'copy'},{profiles:[{value:'ready',marker:'m',detail:'unrestricted'}]},{binding:{...life.binding,record:'q'}}])
  assert.throws(()=>bindStateDomains({...cfg,domains:[{...life,...change}]}),{code:'STATE_DOMAIN_RULE'})
})
test('inspection exports counts only, including empty, error and timeout states',async()=>{
 const {view,flags,e}=setup(),before=JSON.stringify(e.data)
 const read=stateDomainsDataReader(view)
 const report=await read()
 assert.equal(report.stateDomains.profiles,1)
 for(const stage of ['available','empty','timeout','error','unavailable']){
  const out=safeDataInspection({stateDomains:{...report.stateDomains,stage,code:'CANARY',private:'CANARY'}})
  assert.equal(out.stateDomains.stage,stage);assert.doesNotMatch(JSON.stringify(out),/CANARY|offer_start/)
 }
 flags.read=false;assert.equal((await read()).stateDomains.stage,'empty')
 assert.equal(JSON.stringify(e.data),before)
})
test('typed child quantities require both ownership directions and the same unit and never infer life stage',()=>{
 const table='M_QUANTITIES',binding={table,record:'n',field:'value',axis:'height',unit:'cm',cases:bands}
 const {put,e,view}=setup([life,{...gate,binding}])
 put(table,'n',{owner_table:D,owner_row_uuid:'p',owner_field:'height',value:80,quantity_mode:'exact',value_state:'known',unit_ref:'cm'})
 e.set([D,'p','height',[]],'n')
 assert.equal(view.get('skill')?.value,'ready')
 for(const [k,v] of Object.entries({unit_ref:'inch',owner_field:'weight',owner_row_uuid:'q',quantity_mode:'range',value_state:'unknown'})){
  const values=e.record(table,'n').values,old=values[k];values[k]=v;assert.equal(view.get('skill'),null,k);values[k]=old
 }
 e.record(D,'p').values.height='different';assert.equal(view.get('skill'),null)
 assert.equal(view.get('life').value,'start')
})
