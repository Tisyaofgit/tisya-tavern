// Same three display requests on the same synthetic projection. Measure IDB
// requests and actual formatting runs separately, excluding setup and writes.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {compose,provide} from '../base/base.mjs'
import {personFixture} from '../base/person.mjs'
import {workspaceFixture} from '../base/cells.mjs'
import {personQuery} from '../base/fields.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from './dispatcher.mjs'

const root=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
assert.equal(git('status','--porcelain','-uno'),'')
const person=await personFixture(root)
const db=await workspaceFixture(root,person)
const host=new AbortController()
const fields={CAST:['name','age'],READ:['name'],WORLD:['name','age'],SHEETS:['age'],FORM:[]}
const aliases=new Map([['main',person.entityId],['focus',person.entityId]])
const allowed=key=>fields.CAST.includes(key)
const open=()=>createWorkspace({signal:host.signal,allowed,load:db.load})
const options={owners:Object.keys(fields),slots:[],allow:(owner,id,p)=>
 p==='format-age'?['FORM','WORLD','SHEETS'].includes(owner):
 ['display','read-visible-person-fields'].includes(p)||fields[owner].some(key=>p==='person-'+key)}
const spec={kind:'query',scope:'story',version:1,writes:[],receipt:'none',onDisable:'release'}
const tool={...spec,id:'form.age.format',owner:'FORM',inputs:['value','unit'],returns:['text'],
 permissions:['format-age'],reads:[],checks:['zero-with-unit']}
let requests=0,runs=0
function format({value,unit}){
 runs++
 assert.deepEqual({value,unit},{value:0,unit:'潮年'})
 return {text:value+' '+unit}
}
async function wire(workspace,dispatch=false){
 const api=dispatch?createDispatcher({...options,workspace}):
  compose({...options,signal:workspace?.signal??host.signal})
 const read=dispatch?api.read:workspace?.read??db.read
 const cast=personQuery({
  resolve:ref=>aliases.get(ref),
  grant:(ref,id,k)=>aliases.get(ref)===id&&id===person.entityId&&allowed(k),
  async load(ids,keys){
   assert.deepEqual(ids,[person.entityId])
   const {revision,values}=await read(keys)
   return {revision,rows:[{id:ids[0],values}]}
  }
 })
 const age=dispatch?api.pure(tool,format):provide(tool,({input})=>format(input))
 function panel(owner,id,returns,run){
  const dependsOn={'cast.person.read':1}
  if(fields[owner].includes('age'))dependsOn[tool.id]=1
  return provide({...spec,owner,id,inputs:owner==='READ'?['fields']:[],returns,
   permissions:['display'],reads:['person-fields'],checks:['minimal-slice'],dependsOn},run)
 }
 const title=panel('READ','read.title.read',['name'],async({use,input})=>{
  const {items}=await use['cast.person.read']({people:['main'],fields:input.fields})
  return {name:items[0].name}
 })
 const label=async(use,value)=>{
  requests++
  return (await use[tool.id](value)).text
 }
 const roster=panel('WORLD','world.roster.read',['revision','items','positions'],async({use})=>{
  const {revision,items,positions}=await use['cast.person.read']({people:['main','focus'],fields:fields.WORLD})
  assert.equal(items.length,1)
  const row=items[0]
  return {revision,items:[{name:row.name,age:await label(use,row.age)}],positions}
 })
 const badge=panel('SHEETS','sheets.age.read',['age'],async({use})=>{
  const {items}=await use['cast.person.read']({people:['focus'],fields:fields.SHEETS})
  assert.deepEqual(Object.keys(items[0]),['age'])
  return {age:await label(use,items[0].age)}
 })
 await api.preview([cast,age,title,roster,badge]).apply()
 const [visible,...extra]=api.describe(title.spec.id)
 assert.deepEqual(Object.keys(visible.selects),['name'])
 assert.deepEqual(extra,[])
 return api
}

async function measure(api,mode,mask=7,name='青禾',revision=1){
 const before=db.stats(),calls=requests,started=runs
 const selected=(_,i)=>!!(mask&(1<<i))
 const rows=await Promise.all([
  ()=>api.call('read.title.read',{fields:['name']}),
  ()=>api.call('world.roster.read'),
  ()=>api.call('sheets.age.read')
 ].filter(selected).map(call=>call()))
 const age='0 潮年'
 assert.deepEqual(rows,[{name},{revision,items:[{name,age}],positions:[0,0]},{age}].filter(selected))
 const io=Object.fromEntries(Object.entries(db.stats()).map(([k,v])=>[k,v-before[k]]))
 const raw=mode==='independent',warm=mode==='warm'
 const ageCalls=Number(!!(mask&2))+Number(!!(mask&4))
 const nameCalls=Number(!!(mask&1))+Number(!!(mask&2))
 const heads=warm?0:raw?rows.length:1
 const cells=warm?0:raw?ageCalls+nameCalls:Number(ageCalls>0)+Number(nameCalls>0)
 const executions=warm?0:raw||mode==='storeOnly'?ageCalls:Number(ageCalls>0)
 assert.deepEqual(io,{heads,keys:heads,cells,bundles:0,scans:0,writes:0,other:0})
 assert.equal(requests-calls,ageCalls)
 assert.equal(runs-started,executions)
 return {...io,toolRequests:requests-calls,toolRuns:runs-started}
}
// Reuse the same database for all seven nonempty selections. Each cold sample
// receives a separate workspace. The only warm-up is the preceding opening.
const selections={}
for(let mask=1;mask<7;mask++){
 const plain=await wire(),prior=open(),shared=await wire(prior)
 const probe=open(),current=await wire(probe,true)
 selections[mask]={
  independent:await measure(plain,'independent',mask),
  storeOnly:await measure(shared,'storeOnly',mask),
  opening:await measure(current,'opening',mask),
  warm:await measure(current,'warm',mask)
 }
 await Promise.all([plain.dispose(),shared.dispose(),current.dispose()])
 prior.dispose()
 probe.dispose()
}
const plain=await wire()
const independent=await measure(plain,'independent')
await plain.dispose()
const previous=open(),shared=await wire(previous)
const storeOnly=await measure(shared,'storeOnly')
await shared.dispose()
previous.dispose()

const workspace=open(),first=await wire(workspace,true)
const opening=await measure(first,'opening')
const warm=await measure(first,'warm')
// Neither a loaded age nor a finished formatter grants READ access to age.
const check=db.stats()
await assert.rejects(first.call('read.title.read',{fields:['name','age']}),{code:'BASE_SELECT'})
assert.deepEqual(db.stats(),check)
const next=structuredClone(person.state)
next.tables.T_CHAR_DOSSIER[person.dossierId].values.name='新名'
assert.ok(await db.commit(1,next))
workspace.invalidate()
const beforeStale=db.stats()
await assert.rejects(async()=>first.call('world.roster.read'))
assert.deepEqual(db.stats(),beforeStale)
const second=await wire(workspace,true)
const refreshed=await measure(second,'opening',7,'新名',2)
host.abort()
await Promise.all([first.dispose(),second.dispose()])
assert.equal(workspace.report().retained,0)
selections[7]={independent,storeOnly,opening,warm}
console.log(JSON.stringify({selections,refreshed,
 deniedAfterWarm:true,staleRejected:true}))
