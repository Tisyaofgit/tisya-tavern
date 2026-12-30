// Synthetic end-to-end probe. The three cooperating modules have the SAME
// author-facing display purpose. Operation/recipient-specific grants still apply.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {compose,provide} from '../base/base.mjs'
import {personFixture} from '../base/person.mjs'
import {workspaceFixture} from '../base/cells.mjs'
import {personQuery} from '../base/fields.mjs'
import {createWorkspace} from './workspace.mjs'

const root=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
assert.equal(git('status','--porcelain','-uno'),'')
const person=await personFixture(root)
const db=await workspaceFixture(root,person)
const allowed=k=>['name','age'].includes(k)
const host=new AbortController()
const store=createWorkspace({signal:host.signal,allowed,load:db.load})
const delta=before=>Object.fromEntries(Object.entries(db.stats()).map(([k,v])=>[k,v-before[k]]))
const io=(heads,cells)=>({heads,keys:heads,cells,bundles:0,scans:0,writes:0,other:0})
const aliases=new Map([['main',person.entityId],['focus',person.entityId]])
const queries=[
 ['READ','read.title.read',['main'],['name']],
 ['WORLD','world.roster.read',['main','focus'],['name','age']],
 ['SHEETS','sheets.age.read',['focus'],['age']]
]
async function wire(signal,read){
 const grants=new Map(queries.map(([owner,,_,fields])=>[owner,fields]))
 grants.set('CAST',['name','age'])
 const c=compose({signal,owners:grants.keys(),slots:[],allow:(owner,id,p)=>
  ['display','read-visible-person-fields'].includes(p)||grants.get(owner).some(k=>p==='person-'+k)})
 const cast=personQuery({
  resolve:ref=>aliases.get(ref),
  grant:(ref,id,field)=>aliases.get(ref)===id&&id===person.entityId&&allowed(field),
  async load(ids,fields){
   assert.deepEqual(ids,[person.entityId])
   const {revision,values}=await read(fields)
   return {revision,rows:[{id:ids[0],values}]}
  }
 })
 const callers=queries.map(([owner,id,people,fields])=>provide({
  id,owner,kind:'query',scope:'story',version:1,inputs:[],returns:['revision','items','positions'],
  permissions:['display'],reads:['person-fields'],writes:[],receipt:'none',onDisable:'release',
  dependsOn:{'cast.person.read':1},checks:['minimal-slice']
 },({use})=>use['cast.person.read']({people,fields})))
 await c.preview([cast,...callers]).apply()
 for(const [,id,,fields] of queries)assert.deepEqual(Object.keys(c.describe(id)[0].selects),fields)
 return c
}
const calls=c=>queries.map(([,id])=>c.call(id))
const age={value:0,unit:'潮年'}
function verify(rows,name='青禾',revision=1){
 assert.deepEqual(rows,[
  {revision,items:[{name}],positions:[0]},
  {revision,items:[{name,age}],positions:[0,0]},
  {revision,items:[{age}],positions:[0]}
 ])
 assert.ok(!JSON.stringify(rows).includes('SYNTHETIC_PRIVATE'))
}
async function measure(c,heads,cells,name,revision){
 const before=db.stats()
 const rows=await Promise.all(calls(c))
 verify(rows,name,revision)
 rows[1].items[0].age.value=8
 assert.equal(rows[2].items[0].age.value,0)
 const stats=delta(before)
 assert.deepEqual(stats,io(heads,cells))
 return stats
}

const baseline=await wire(host.signal,db.read)
const independent=await measure(baseline,3,4)
await baseline.dispose()
const first=await wire(store.signal,store.read)
const opening=await measure(first,1,2)
const warm=await measure(first,0,0)
const beforeRepeat=db.stats()
for(const [,id] of queries)await first.call(id)
assert.deepEqual(delta(beforeRepeat),io(0,0))
const state=structuredClone(person.state)
state.tables.T_CHAR_DOSSIER[person.dossierId].values.name='新名'
assert.ok(await db.commit(1,state))
// A silent other writer is invisible to a pinned display. Require a new
// generation on resume, explicit refresh or operations needing fresh data.
const missed=await measure(first,0,0)
store.invalidate()
assert.equal(first.report().ended,true)
assert.throws(()=>first.call(queries[0][1]),{code:'BASE_UNKNOWN'})
const second=await wire(store.signal,store.read)
const refreshed=await measure(second,1,2,'新名',2)
await db.drop('age')
store.invalidate()
const third=await wire(store.signal,store.read)
const beforeBroken=db.stats()
const broken=await Promise.allSettled(calls(third))
assert.deepEqual(delta(beforeBroken),io(1,2))
assert.deepEqual(broken[0].value,{revision:2,items:[{name:'新名'}],positions:[0]})
for(const r of broken.slice(1))assert.equal(r.reason.code,'FIELD_UNAVAILABLE')
assert.ok(await db.commit(2,state))
store.invalidate()
const repaired=await wire(store.signal,store.read)
await measure(repaired,1,2,'新名',3)
// An old writer erases the binding even at the same revision.
await db.replace(3,person.state)
store.invalidate()
const replaced=await wire(store.signal,store.read)
const beforeStale=db.stats()
for(const r of await Promise.allSettled(calls(replaced)))assert.equal(r.reason.code,'BASE_STALE')
assert.deepEqual(delta(beforeStale),io(1,2))
assert.equal(store.report().retained,0)
assert.ok(await db.commit(3,state))
store.invalidate()
const last=await wire(store.signal,store.read)
await measure(last,1,2,'新名',4)
await db.remove()
store.invalidate()
const deleted=await wire(store.signal,store.read)
const beforeDeleted=db.stats()
for(const r of await Promise.allSettled(calls(deleted)))assert.equal(r.reason.code,'BASE_STALE')
assert.deepEqual(delta(beforeDeleted),io(1,2))
host.abort()
assert.equal(store.report().closed,true)
for(const c of [first,second,third,repaired,replaced,last,deleted]){
 await c.dispose()
 assert.equal(c.report().live,0)
}
console.log(JSON.stringify({independent,opening,warm,missed,refreshed,isolatedMissing:true,
 sameRevisionRejected:true,deletedRejected:true,store:store.report()}))
