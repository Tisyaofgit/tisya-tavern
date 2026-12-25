import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {objectArchiveIdentity} from '../engine/object-archive.mjs'
import {bindKnowledgeAtlas,knowledgeAtlasDataReader} from '../engine/knowledge-atlas.mjs'
const domain={world_ref:'w',session_ref:'s',branch_ref:'b'},scope={...domain,channel:'catalog'}
const table='T_STATIC_ITEMS_SKILLS'
const secret='CANARY_NOT_ALLOWED'
function create(){
 const e=new Runtime()
 e.data.runtime.scope={...domain};e.data.runtime.calendar={hour:5,minute:30}
 assert.equal(e.transaction('setup',{},()=>{
  e.registerTable(table,[{key:'name',type:'TEXT'},{key:'description',type:'TEXT'}])
  for(const id of ['x','y'])e.newRecord(table,{name:'Repeated',description:secret},id)
  return true
 }).status,'COMMITTED')
 const object=record=>({table,record,archive:objectArchiveIdentity(e.data,table,record).archive_id})
 const f={...scope,actor:'reader',now:8}
 const common={group:'objects',level:1,when:{all:[{flag:'seen'},{flag:'blocked',is:false}]},
  detailWhen:{all:[{stat:'proofs',min:1},{flag:'verified'}]}}
 const entries=[{...common,key:'first',pin:'slot',object:object('x'),links:['other']},
  {...common,key:'second',object:object('y')},{...common,key:'other',group:'events'},
  {...common,key:'nested',parent:'first',group:'events'}]
 const log=[],config={},base={version:'1',allowed:true,revoked:false,clearance:2,object:true,map:true,detail:true,
  flags:{seen:true,verified:true,blocked:false},stat:{proofs:1}}
 let position={id:'slot',x:5,y:2,title:secret}
 const options={id:'world',entries,scope,registry:{stats:['proofs']},
  frame:()=>({...f,state:e.data,revision:e.data.runtime.revision}),
  access:(key,a)=>{log.push('access-'+key);return {...a,key,...base,...config[key]}},
  cover:key=>{log.push('cover-'+key);return {title:key==='other'?'Secondary':'Same',summary:'brief-'+key,aliases:['Alias-'+key],hidden:secret}},
  point:()=>position,
  connect:()=>true,
  detail:key=>{log.push('detail-'+key);return 'detail-'+key+'-'+secret}}
 const atlas=bindKnowledgeAtlas(options)
 return {e,f,entries,base,config,log,options,atlas,move:x=>position=x}
}
test('the same object is reached from cover, pin, archive and aliases; names are not keys',()=>{
 const {atlas,log}=create(),rows=atlas.list()
 assert.equal(rows.length,4);assert.notEqual(rows[0].id,rows[1].id)
 assert.equal(atlas.list('repeated','objects').length,2)
 for(const hit of [atlas.list('','map'),atlas.list('ＡＬＩＡＳ－ＦＩＲＳＴ'),atlas.list('brief-first','objects')])
  assert.deepEqual(hit,[rows[0]])
 assert(!JSON.stringify(rows).includes(secret));assert(!log.some(x=>x.startsWith('detail-')))
 assert.deepEqual(atlas.list(secret),[])
 const item=atlas.open(rows[0].id)
 assert.equal(item.body,'detail-first-'+secret)
 assert.deepEqual(item.related.map(x=>x.id),[rows[2].id,rows[3].id])
 assert.equal(atlas.open(rows[2].id).related[0].id,rows[0].id)
})
test('a complete cover can survive loss of one detail gate; no full text indexing',()=>{
 const {atlas,base,log}=create(),id=atlas.list()[0].id
 for(const p of [{stat:{proofs:0}},{stat:{proofs:'1'}},{flags:{seen:true,blocked:false}},{detail:false}]){
  Object.assign(base,{stat:{proofs:1},flags:{seen:true,blocked:false,verified:true}},p)
  assert.equal(atlas.open(id).body,undefined)
 }
 assert(!log.includes('detail-first'));assert.equal(atlas.list('detail-first').length,0)
})
test('a missing false stamp is unknown and high clearance cannot turn it into a pass',()=>{
 const {atlas,base,log}=create()
 for(const flags of [{seen:true},{blocked:false},{seen:1,blocked:false},{seen:true,blocked:true}]){
  base.flags=flags;base.clearance=99;assert.deepEqual(atlas.list(),[])
 }
 assert(!log.some(x=>x.startsWith('cover-')))
})
test('denial removes counts, descendants, keys, reverse links, map and stale detail links',()=>{
 const {atlas,config,log}=create(),rows=atlas.list()
 log.length=0;config.first={revoked:true}
 assert.equal(atlas.list().length,2);assert.deepEqual(atlas.list('','map'),[])
 assert.equal(atlas.list('','objects').length,1)
 for(const row of [rows[0],rows[3]])assert.equal(atlas.open(row.id),null)
 assert.equal(atlas.open(rows[2].id).related.length,0)
 assert(!log.includes('cover-first'));assert(!log.includes('access-nested'))
 assert.deepEqual(atlas.list('alias-first'),[])
})
test('identity binding rejects changed permissions, destination and credential data',()=>{
 for(const k of ['actor','channel','world_ref','session_ref','branch_ref','now','revision','key']){
  const {atlas,config}=create()
  config.first={[k]:'different'};assert.deepEqual(atlas.list('brief-first'),[])
 }
 for(const patch of [{revoked:undefined},{version:''},{clearance:'2'},{allowed:1},{clearance:0}]){
  const {atlas,config}=create();config.first=patch;assert.equal(atlas.list().length,2)
 }
})
test('catalog is scoped before permissions, old handles never cross viewers or source versions',()=>{
 const {atlas,log,f,config}=create(),old=atlas.list()[0].id
 f.actor='visitor';assert.equal(atlas.open(old),null);assert.notEqual(atlas.list()[0].id,old)
 f.actor='reader';config.first={version:'2'};assert.equal(atlas.open(old),null)
 log.length=0
 for(const k of Object.keys(scope)){const v=f[k];f[k]='other';assert.deepEqual(atlas.list(),[]);f[k]=v}
 assert.deepEqual(log,[])
})
test('a locked, replaced or deleted Matrix object cannot be reached through an old bookmark',()=>{
 for(const mode of ['lock','replace','remove']){
  const {atlas,e}=create(),id=atlas.list()[0].id
  const row=e.data.tables[table].x
  if(mode==='lock')row.values.lock_level='L3'
  if(mode==='remove')row.values.deleted=true
  if(mode==='replace')row.metadata.sourceDefinition={book:'world',uid:1,definitionId:'new'}
  assert.equal(atlas.open(id),null);assert.deepEqual(atlas.list('alias-first'),[])
 }
})
test('a point follows its stable place identity, never a new occupant of the same cell',()=>{
 const {atlas,move,config}=create(),id=atlas.list()[0].id
 move({id:'slot',x:3,y:7});assert.deepEqual(atlas.open(id).point,{x:3,y:7})
 for(const pos of [{id:'new',x:3,y:7},{id:'slot',x:0,y:2},{id:'slot',x:4.5,y:3}]){
  move(pos);assert.deepEqual(atlas.list('','map'),[])
 }
 config.first={object:false,map:false};assert(!atlas.open(id).object);assert.equal(atlas.list('repeated').length,1)
})
test('a hidden relationship needs explicit permission even with both covers visible',()=>{
 const {options}=create()
 for(const connect of [undefined,()=>false]){
  const index=bindKnowledgeAtlas({...options,connect})
  assert.equal(index.list().length,3);for(const x of index.list())assert.deepEqual(index.open(x.id).related,[])
 }
})
test('malformed, cross-version and stale requests return nothing without partial output',()=>{
 const {options,atlas,f,e}=create(),id=atlas.list()[0].id
 for(const x of [undefined,{},'',id+'x'])assert.equal(atlas.open(x),null)
 const changed=bindKnowledgeAtlas({...options,detail(){f.actor='other';return secret}})
 assert.equal(changed.open(id),null)
 const shift=bindKnowledgeAtlas({...options,cover(){e.data.runtime.revision++;return {title:'a',summary:secret}}})
 assert.deepEqual(shift.list(),[])
})
test('invalid registry structures and cycles fail at registration',()=>{
 const {options,entries}=create(),one=entries[0]
 for(const patch of [{parent:'first'},{parent:'unknown'},{links:['ghost']},{when:{stat:'unregistered',min:1}},{level:-1},{object:{table:'X_INDEX'}},{show:true}]){
  assert.throws(()=>bindKnowledgeAtlas({...options,entries:[{...one,...patch},...entries.slice(1)]}))
 }
 assert.throws(()=>bindKnowledgeAtlas({...options,entries:[...entries,one]}))
})
test('targeted detail follows adjacent entries without scanning unrelated pages',()=>{
 const {options,entries,log}=create()
 const more=Array.from({length:1200},(_,i)=>({...entries[2],key:'large_'+i}))
 const index=bindKnowledgeAtlas({...options,entries:[...entries,...more]})
 const id=index.list()[0].id;log.length=0
 assert(index.open(id).body);assert.equal(log.filter(x=>x.startsWith('access-')).length,3)
 assert(!log.some(x=>x.includes('large_')))
})
test('unified inspection is read only and outputs visible totals without names or IDs',async()=>{
 const {atlas,e,base}=create(),before=JSON.stringify(e.data)
 const read=knowledgeAtlasDataReader(atlas,()=>({existing:true}))
 assert.deepEqual(await read(),{existing:true,knowledgeAtlas:{code:'KNOWLEDGE_ATLAS_SUMMARY',stage:'available',visible:4,points:1,objects:2}})
 base.revoked=true;assert.equal((await read()).knowledgeAtlas.stage,'empty')
 assert.equal((await knowledgeAtlasDataReader({list(){throw Error(secret)}})()).knowledgeAtlas.stage,'error')
 assert.equal(JSON.stringify(e.data),before)
})
test('folder pagination has no holes, hidden counts, stale-parent fallback or sibling scans',()=>{
 const {atlas,config,log}=create(),a=atlas.list()
 config.second={allowed:false}
 const page=atlas.page({limit:1})
 assert.deepEqual(page,{rows:[a[0]],more:true})
 assert.deepEqual(atlas.page({limit:1,offset:1}),{rows:[a[2]],more:false})
 config.other={allowed:false}
 assert.deepEqual(atlas.page({limit:1}),{rows:[a[0]],more:false})
 log.length=0
 assert.deepEqual(atlas.page({parent:a[0].id}),{rows:[a[3]],more:false})
 assert(!log.includes('access-second'));assert(!log.includes('access-other'))
 config.first={version:'B'};assert.deepEqual(atlas.page({parent:a[0].id}),{rows:[],more:false})
 assert.deepEqual(atlas.page({parent:'invalid'}),{rows:[],more:false})
})
