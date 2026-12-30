// Candidate only. Run with Node >= 22.15 and a clean f3469974 checkout.
// No product files, global IDB prototypes or existing databases are modified.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createRequire,registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const owner='b0000000-0000-4000-8000-000000000001'
const headKey='workspace:head:'+owner
const audience='author'
const fields=['name','age']
const fail=code=>{throw Object.assign(Error(code),{code})}

// Hook only this uniquely addressed copy. Keep the product CAS, transaction,
// schema and existing put paths. A set() by an old writer will invalidate cells.
async function candidate(root){
  const file=resolve(root,'engine/controller.mjs')
  const url=pathToFileURL(file).href+'?cell-probe='+randomUUID()
  let source=readFileSync(file,'utf8')
  function patch(search,replacement){
    assert.equal(source.split(search).length,2,'Unexpected controller version')
    source=source.replace(search,replacement)
  }
  patch('function indexedStorage(indexedDB){','function indexedStorage(indexedDB,project){')
  // Only the successful getKey + valid head path proves the previous owner
  // existed. Never infer an old projection from the caller's optional before.
  patch('const apply=(revision,current,previousHead)=>',
    'const apply=(revision,current,previousHead,verifiedHead=null)=>')
  patch('apply(previousHead.revision,undefined,previousHead);',
    'apply(previousHead.revision,undefined,previousHead,previousHead);')
  patch('const writeHead=()=>{s.put(nextHead,headKey(key));committedToken=nextHead.token;};',
    `const abortIndex=error=>{tx.abort();reject(error)};
      let writeCells;
      try{writeCells=project(s,key,value,nextHead,verifiedHead,abortIndex)}
      catch(error){abortIndex(error);return}
      const writeHead=()=>writeCells(()=>{
        s.put(nextHead,headKey(key));committedToken=nextHead.token;
      });`)
  const hook=registerHooks({load(id,context,next){
    return id===url?{format:'module',source,shortCircuit:true}:next(id,context)
  }})
  try{return (await import(url)).indexedStorage}finally{hook.deregister()}
}

// Count accepted IDB requests on this factory alone, including unsuccessful reads
// and any put scheduled in an aborted transaction. getKey never counts as get.
function monitor(factory,cellKeys,counters,onWrite){
  const open=factory.open.bind(factory)
  factory.open=(...args)=>{
    const request=open(...args)
    request.addEventListener('success',()=>{
      const db=request.result
      const transaction=db.transaction.bind(db)
      db.transaction=(...args)=>{
        const tx=transaction(...args)
        const s=tx.objectStore('chats')
        for(const method of ['get','getKey','put','delete','getAll','getAllKeys','openCursor']){
          const call=s[method].bind(s)
          s[method]=(...args)=>{
            const r=call(...args),key=args[0]
            const counter=method==='get'?
              (key===owner?'bundles':key===headKey?'heads':cellKeys.has(key)?'cells':'other'):
              method==='getKey'?'keys':method==='put'||method==='delete'?'writes':'scans'
            counters[counter]++
            if(counter==='writes')onWrite?.(method,method==='put'?args[1]:key)
            return r
          }
        }
        return tx
      }
    })
    return request
  }
}

const valid=(field,value)=>field==='name'?typeof value==='string'&&value.trim().length>0:
  value&&Object.keys(value).length===2&&Number.isFinite(value.value)&&value.value>=0&&
  typeof value.unit==='string'&&value.unit.trim().length>0

// Only opaque version tokens travel in the head. The commit token ties this
// particular pair of field witnesses to the current owner head. A reused cell
// keeps its own earlier revision. A read still reports the current revision.
const binding=head=>head.revision+':'+head.token
function proof(head){
  if(head?.format!=='tisya.workspace-head/1'||head.owner!==owner||
     !Number.isSafeInteger(head.revision)||head.revision<0||typeof head.token!=='string'||!head.token||
     head.baseCellsV2?.commit!==binding(head))return null
  return head.baseCellsV2
}
const equalValue=(field,a,b)=>field==='name'?a===b:Object.is(a.value,b.value)&&a.unit===b.unit

async function setup(root,{state,entityId,select},onWrite){
  const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
  const {openExistingDatabase,transact}=await import(pathToFileURL(resolve(root,'engine/idb-framework.mjs')))
  const keys=new Map(fields.map(f=>[f,'derived:base-cell:v2:'+JSON.stringify([owner,audience,entityId,f])]))
  const counters={bundles:0,cells:0,writes:0,heads:0,keys:0,other:0,scans:0}
  const stats=()=>({...counters})
  const factory=new IDBFactory()
  monitor(factory,new Set(keys.values()),counters,onWrite)
  const indexedStorage=await candidate(root)
  function trusted(head,field,cell){
    const token=proof(head)?.[field]
    return typeof token==='string'&&cell?.token===token&&cell.owner===owner&&
      cell.audience===audience&&cell.entityId===entityId&&cell.field===field&&
      Number.isSafeInteger(cell.revision)&&cell.revision>=0&&cell.revision<=head.revision&&
      token.startsWith(cell.revision+':')&&valid(field,cell.value)
  }
  const storage=indexedStorage(factory,(store,id,bundle,head,previous,abort)=>{
    assert.equal(id,owner)
    // Project both values synchronously alongside the owner's put, before
    // waiting for the product's shared directory or any old cell requests.
    const next=fields.map(field=>{
      const value=select(bundle.state,entityId,field)
      if(value!==null&&!valid(field,value))fail('CELL_VALUE_INVALID')
      return {field,value,key:keys.get(field)}
    })
    const old=previous&&head.revision===previous.revision+1?proof(previous):null
    return writeHead=>{
      try{
        // Queue real old-value reads in the product's readwrite transaction.
        // No prior witness, no reuse. Deletions require no prior read.
        let last
        for(const x of next)if(old?.[x.field]&&x.value!==null)last=x.read=store.get(x.key)
        const finish=()=>{
          try{
            const versions=head.baseCellsV2={commit:binding(head)}
            for(const {field,key,value,read} of next){
              if(value===null){store.delete(key);continue}
              const prior=read?.result
              if(trusted(previous,field,prior)&&equalValue(field,prior.value,value)){
                versions[field]=prior.token
                continue
              }
              const token=versions[field]=head.revision+':'+randomUUID()
              store.put({owner,audience,entityId,field,revision:head.revision,token,value},key)
            }
            writeHead()
          }catch(error){abort(error)}
        }
        if(last)last.onsuccess=finish
        else finish()
      }catch(error){abort(error)}
    }
  })
  assert.equal(await storage.commit(owner,0,{state,local_revision:1}),true)
  // A fresh connection per query. The head, owner existence and all cells share
  // one readonly snapshot. Neither a miss nor a malformed result loads the owner.
  async function use(mode,work){
    const db=await openExistingDatabase({indexedDB:factory,name:'tisya-engine-v1',requireStores:['chats']})
    if(!db)fail('CELL_UNAVAILABLE')
    try{return await transact(db,'chats',mode,work)}finally{db.close()}
  }
  // Trusted STORE input only. Separate per-key misses from an invalid head.
  // Consumers still get all requested fields or fail, never a partial reply.
  async function load(request){
    if(!Array.isArray(request))fail('CELL_FIELD_INVALID')
    const wanted=[...new Set(request)]
    if(!wanted.length||!wanted.every(f=>keys.has(f)))fail('CELL_FIELD_INVALID')
    const {stamp,check,rows}=await use('readonly',(store,finish)=>finish({
      stamp:store.get(headKey),check:store.getKey(owner),
      rows:wanted.map(f=>store.get(keys.get(f)))
    }))
    const h=stamp.result
    if(check.result!==owner||!proof(h))fail('CELL_UNAVAILABLE')
    const values={}
    for(const [i,f] of wanted.entries()){
      const cell=rows[i].result
      if(trusted(h,f,cell))values[f]=cell.value
    }
    return {revision:h.revision,token:h.token,values}
  }
  async function read(request){
    const {revision,values}=await load(request)
    if(!request.every(k=>Object.hasOwn(values,k)))fail('CELL_UNAVAILABLE')
    return {revision,values}
  }
  return {read,load,stats,storage,use,keys,factory}
}

export async function cellFixture(root,person){
  const {read,stats}=await setup(root,person)
  return Object.freeze({read,stats})
}

// Isolated, single-person STORE probes only. Never export this to a page.
export async function workspaceFixture(root,person){
  const {read,load,stats,storage,use,keys}=await setup(root,person)
  return Object.freeze({
    read,load,stats,
    commit:(expected,state)=>storage.commit(owner,expected,{state,local_revision:expected+1}),
    replace:(revision,state)=>storage.set(owner,{state,local_revision:revision}),
    drop:field=>use('readwrite',store=>store.delete(keys.get(field))),
    remove:()=>use('readwrite',store=>store.delete(owner))
  })
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const root=resolve(process.argv[2])
  const {personFixture}=await import('./person.mjs')
  const person=await personFixture(root)
  const {select,entityId,dossierId}=person
  const writes=[]
  let fault=false
  const {read,stats,storage,use,keys,factory}=await setup(root,person,(method,key)=>{
    writes.push([method,key])
    // Fail after all puts have been scheduled, including the new head.
    if(fault&&key===headKey)fail('INJECTED_FAILURE')
  })
  const {indexedStorage}=await import(pathToFileURL(resolve(root,'engine/controller.mjs')))
  const legacy=indexedStorage(factory)
  const seed=stats()
  const delta=before=>Object.fromEntries(Object.entries(stats()).map(([k,v])=>[k,v-before[k]]))
  assert.equal(seed.writes,4)
  const baseline=await storage.get(owner)
  const full=delta(seed)
  assert.equal(full.bundles,1)
  const compare=async (request,expect)=>{
    const start=stats()
    assert.deepEqual(await read(request),expect)
    const measured=delta(start)
    assert.deepEqual(measured,{bundles:0,cells:Object.keys(expect.values).length,writes:0,
      heads:1,keys:1,other:0,scans:0})
    return measured
  }
  const name=select(baseline.state,entityId,'name'),age=select(baseline.state,entityId,'age')
  assert.equal(name,'青禾')
  assert.deepEqual(age,{value:0,unit:'潮年'})
  const one=await compare(['name','name'],{revision:1,values:{name}})
  const zero=await compare(['age'],{revision:1,values:{age}})
  const both=await compare(['age','name'],{revision:1,values:{name,age}})
  const beforeBad=stats()
  for(const bad of [[],['constructor'],['name',owner],'age',['age','missing']])
    await assert.rejects(read(bad),{code:'CELL_FIELD_INVALID'})
  assert.deepEqual(stats(),beforeBad)
  const next=structuredClone(baseline)
  next.state.tables.T_CHAR_DOSSIER[dossierId].values.name='新名'
  next.local_revision=2
  const firstHead=await storage.stat(owner)
  assert.deepEqual(Object.keys(proof(firstHead)).sort(),['age','commit','name'])
  const writeSet=[['put',owner],['put',keys.get('name')],['put',headKey]]
  writes.length=0
  fault=true
  await assert.rejects(storage.commit(owner,1,next),{code:'INJECTED_FAILURE'})
  fault=false
  assert.deepEqual(writes,writeSet)
  assert.deepEqual(await storage.stat(owner),firstHead)
  assert.equal(select((await storage.get(owner)).state,entityId,'name'),name)
  await compare(['name'],{revision:1,values:{name}})
  writes.length=0
  const start=stats()
  assert.ok(await storage.commit(owner,1,next))
  const rename=delta(start)
  assert.deepEqual(rename,{bundles:0,cells:2,writes:3,heads:1,keys:1,other:1,scans:0})
  assert.deepEqual(writes,writeSet)
  const renamePuts=writes.map(([,key])=>key===owner?'owner':key===headKey?'head':'name')
  const previous=stats()
  assert.equal(await storage.commit(owner,1,baseline),false)
  assert.equal(await storage.commit(owner,2,{...baseline,local_revision:2}),false)
  assert.equal(await storage.commit(owner,2,next),true)
  assert.equal(delta(previous).writes,0)
  const fresh=await storage.stat(owner)
  assert.equal(proof(firstHead).age,proof(fresh).age)
  assert.notEqual(proof(firstHead).name,proof(fresh).name)
  assert.notEqual(firstHead.token,fresh.token)
  let projectionHead
  const oldView=await legacy.get(owner,{onProjectionHead:h=>{projectionHead=h}})
  assert.deepEqual(projectionHead,fresh)
  assert.equal(oldView.local_revision,projectionHead.revision)
  await compare(['name','age'],{revision:2,values:{name:'新名',age}})
  const unavailable=async()=>{
    const current=stats()
    await assert.rejects(read(['name','age']),{code:'CELL_UNAVAILABLE'})
    assert.deepEqual(delta(current),both)
  }
  // A plain product set() can replace the owner at the same revision.
  await legacy.set(owner,{...baseline,local_revision:2})
  const replaced=await storage.stat(owner)
  assert.equal(fresh.revision,replaced.revision)
  assert.notEqual(fresh.token,replaced.token)
  assert.equal(replaced.baseCellsV2,undefined)
  await unavailable()
  // Copying an old witness onto a replacement at the same revision must fail.
  await use('readwrite',s=>s.put({...replaced,baseCellsV2:fresh.baseCellsV2},headKey))
  await unavailable()
  const invalid=stats()
  assert.ok(await storage.commit(owner,2,{...baseline,local_revision:3}))
  const rebuild=delta(invalid)
  assert.equal(rebuild.cells,0)
  assert.equal(rebuild.writes,4)
  assert.notEqual(proof(await storage.stat(owner)).age,proof(fresh).age)
  await compare(['name'],{revision:3,values:{name}})
  // Revoke visibility in the state used by the real selector. The next
  // successful CAS must remove the previously visible cell, even at rest.
  const hidden=structuredClone(baseline)
  hidden.local_revision=4
  hidden.state.tables.M_UNITS[person.unitId].values.deleted=true
  writes.length=0
  const hideStart=stats()
  assert.ok(await storage.commit(owner,3,hidden))
  const revoke=delta(hideStart)
  assert.equal(revoke.cells,1)
  assert.deepEqual(writes,[['put',owner],['delete',keys.get('age')],['put',headKey]])
  assert.equal(proof(await storage.stat(owner)).age,undefined)
  await unavailable()
  await compare(['name'],{revision:4,values:{name}})
  const absent=await use('readonly',(s,set)=>set(s.getKey(keys.get('age'))))
  assert.equal(absent.result,undefined)
  assert.ok(await storage.commit(owner,4,{...baseline,local_revision:5}))
  const ageRequest=await use('readonly',(s,set)=>set(s.get(keys.get('age'))))
  const original=ageRequest.result
  for(const mismatch of [{entityId:'elsewhere'},{owner:'other'},{audience:'reader'},
                         {field:'name'},{revision:4},{token:firstHead.token}]){
    await use('readwrite',s=>s.put({...original,...mismatch},keys.get('age')))
    await unavailable()
  }
  await use('readwrite',store=>store.delete(keys.get('age')))
  await unavailable()
  await compare(['name'],{revision:5,values:{name}})
  // An index miss cannot be reused, even when the new projection would equal
  // the missing value. The next trusted commit recreates just the lost cell.
  writes.length=0
  assert.ok(await storage.commit(owner,5,{...baseline,local_revision:6}))
  assert.deepEqual(writes,[['put',owner],['put',keys.get('age')],['put',headKey]])
  await compare(fields,{revision:6,values:{name,age}})
  const ageOnly=structuredClone(baseline)
  ageOnly.local_revision=7
  ageOnly.state.tables.M_UNITS[person.unitId].values.label='新潮年'
  writes.length=0
  const unitStart=stats()
  assert.ok(await storage.commit(owner,6,ageOnly))
  const changeUnit=delta(unitStart)
  assert.deepEqual(writes,[['put',owner],['put',keys.get('age')],['put',headKey]])
  await compare(fields,{revision:7,values:{name,age:{value:0,unit:'新潮年'}}})
  const sameStart=stats()
  assert.ok(await storage.commit(owner,7,{...ageOnly,local_revision:8}))
  const unchanged=delta(sameStart)
  assert.equal(unchanged.cells,2)
  assert.equal(unchanged.writes,2)
  await compare(fields,{revision:8,values:{name,age:{value:0,unit:'新潮年'}}})
  assert.ok(await legacy.commit(owner,8,{...baseline,local_revision:9}))
  assert.equal((await storage.stat(owner)).baseCellsV2,undefined)
  await unavailable()
  assert.ok(await storage.commit(owner,9,{...baseline,local_revision:10}))
  await compare(fields,{revision:10,values:{name,age}})
  await use('readwrite',store=>store.delete(owner))
  const noOwner=stats()
  await assert.rejects(read(['name']),{code:'CELL_UNAVAILABLE'})
  assert.deepEqual(delta(noOwner),one)
  console.log(JSON.stringify({seed,full,one,zero,both,rename,rebuild,revoke,changeUnit,unchanged,
    renamePuts,passed:['deduplicated','zero age','bad input before IDB',
      'abort after head put','CAS conflict','equal revision conflict and replay','age token reused',
      'legacy get, set and commit','same revision replacement','stale witness','visibility revoked',
      'six mismatched coordinates','missing cell repair on commit','unit change','missing owner',
      'no full fallback']}))
}
