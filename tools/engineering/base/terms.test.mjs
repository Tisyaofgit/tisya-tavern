import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compileTerms,stateTerms,gaugeTerms,bookTerms} from './terms.mjs'
import {termQuery} from './term-query.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',p)))
const {normalizeIdentityName:normalize}=await load('engine/object-identity.mjs')
const {FATE_FIELD_ALIASES:fields}=await load('engine/fate-effects.mjs')
const {Runtime}=await load('engine/runtime.mjs')
const {bindKnowledge}=await load('engine/knowledge-evidence.mjs')
const {validateStateRegistry,levelStatePreset,registerStateDefinitions:register,projectStateVocabulary:project,
 proposeStateValues:propose}=await load('tables/state-registry.js')
const current=()=>true
const entries=[
 {id:'east',within:'east-bank',label:'东岸夜校',aliases:['夜校','Evening School','ＥＶＥＮＩＮＧ　ＳＣＨＯＯＬ']},
 {id:'west',within:'west-bank',label:'西岸夜校',aliases:['夜校']}
]
test('object homonyms survive, qualifiers disambiguate, priority cannot pick a referent',()=>{
 for(const input of [entries,entries.toReversed()]){
  const terms=compileTerms({entries:input,mode:'object',normalize,current})
  assert.deepEqual(terms.resolve('夜校'),{status:'ambiguous'})
  assert.throws(()=>terms.requireId('夜校'),{code:'TERM_AMBIGUOUS'})
  assert.deepEqual(terms.resolve('夜校','west-bank'),{status:'matched',id:'west'})
  assert.equal(terms.requireId(' evening   School '),'east')
  assert.equal(terms.report().duplicates,1)
  assert.equal(terms.report().ambiguous,1)
  assert.equal(terms.resolve('夜校','other').status,'unavailable')
 }
})
test('field conflicts fail at registration. No implicit rename, chaining, unit conversion or token expansion',()=>{
 const before=structuredClone(entries)
 assert.throws(()=>compileTerms({entries:entries.map(({within,...rest})=>rest),normalize,current}),{code:'TERM_COLLISION'})
 assert.deepEqual(entries,before)
 const names=compileTerms({entries:[{id:'name',label:'显示名称',aliases:['姓名','名字']}],normalize,current})
 assert.equal(names.requireId('名字'),'name')
 for(const value of ['{名字}','{{user}}','真名','名','name','__proto__','名字是…'])assert.equal(names.resolve(value).status,'unavailable')
 const units=compileTerms({entries:[{id:'metre',label:'m'},{id:'molar',label:'M'}],normalize:v=>v.trim(),current})
 assert.notEqual(units.requireId('m'),units.requireId('M'))
})
test('native field registration and condition addresses agree, two worlds and two object kinds stay separate',()=>{
 function data(world){
  return register(levelStatePreset(world),'别名／技能／熟练程度：技能水平\n人物／熟练程度：布尔')
 }
 const registry=data('岸'),def=kind=>stateTerms({registry,kind,validateStateRegistry,current,normalize})
 const skill=def('skill'),key=skill.requireId('熟练程度')
 assert.equal(key,skill.requireId('技能水平'))
 assert.notEqual(key,def('character').requireId('熟练程度'))
 assert.notEqual(key,stateTerms({registry:data('山'),kind:'skill',validateStateRegistry,current,normalize}).requireId('技能水平'))
 const v=project(registry,[{id:'one',kind:'skill',name:'修船'}],{writeDefinitionIds:[key]})
 const fill=line=>propose(line,v,{ownerId:'crew'}).changes
 assert.deepEqual(fill('熟练程度[修船]：3'),fill('技能水平[修船]：3'))
 assert.throws(()=>fill('熟练程度[修船]：3\n技能水平[修船]：2'))
 registry.revision++
 assert.equal(skill.resolve('技能水平').status,'unavailable')
})
test('a world label keeps the original gauge. A complement and a separate fact remain distinct',()=>{
 const book=gaugeTerms({fields,display:{'cognition.rationality':'清明'},normalize,current})
 for(const name of ['清明','理智','理性值'])assert.equal(book.requireId(name),'cognition.rationality')
 for(const name of ['饥饿','进食欲'])assert.equal(book.requireId(name),'needs.food')
 for(const name of ['饱足','饥饿度','对他的信任'])assert.equal(book.resolve(name).status,'unavailable')
})
test('registered terms use the book reference and lose access after revocation or withdrawal',()=>{
 const engine=new Runtime()
 engine.data.runtime.scope={world_ref:'w',session_ref:'s',branch_ref:'b'}
 engine.data.runtime.calendar={hour:6,minute:0}
 let allowed=true
 const book=bindKnowledge(engine,{id:'world',authorize:()=>allowed,
  capture:()=>({origin:'page',title:'雾汐',body:'PRIVATE_EXPLANATION'})})
 const send=(action,key,data={})=>{
  const rev=engine.data.runtime.revision
  const result=book.execute('op'+rev,rev,'editor',{action,key,proof:'proof',...data})
  assert.equal(result.status,'COMMITTED',result.error?.code)
 }
 send('register','start')
 send('original','tide')
 send('index','tide',{aliases:['雾汐','白潮','Veil Tide'],topic:false})
 const terms=bookTerms({book,actor:'editor',current})
 for(const name of ['雾汐','白潮','ＶＥＩＬ ＴＩＤＥ'])
  assert.deepEqual(terms.resolve(name),{status:'matched',id:book.ref('tide')})
 allowed=false
 assert.deepEqual(terms.resolve('白潮'),terms.resolve('未登记'))
 allowed=true
 send('withdraw','tide',{reason:'obsolete'})
 assert.equal(terms.resolve('白潮').status,'unavailable')
})
test('aliases collapse before the field read. Output ordering survives and a changed grant cancels delivery',async()=>{
 const ctl=new AbortController()
 const workspace=createWorkspace({signal:ctl.signal,allowed:()=>false,load:()=>assert.fail()})
 const d=createDispatcher({workspace,owners:['WORLD'],allow:()=>true})
 let allowed=true,change=false,loads=0
 const terms=compileTerms({mode:'object',entries:entries.slice(0,1),normalize,current:()=>allowed})
 const id='world.term.read'
 const unit=termQuery({id,owner:'WORLD',terms,grant:()=>allowed,load:async ids=>{
  loads++
  assert.deepEqual(ids,['east'])
  const rows=ids.map(id=>({id,values:{label:terms.label(id)}}))
  if(change)allowed=false
  return {revision:1,rows}
 }})
 await d.preview([unit]).apply()
 const read=()=>d.call(id,{terms:['夜校','Evening school','东岸夜校']})
 assert.deepEqual(await read(),{revision:1,items:[{label:'东岸夜校'}],positions:[0,0,0]})
 assert.equal(loads,1)
 change=true
 await assert.rejects(read(),{code:'TERM_UNAVAILABLE'})
 await assert.rejects(read(),{code:'TERM_UNAVAILABLE'})
 assert.equal(loads,2)
 assert.equal(terms.report(),null)
 assert.equal(terms.label('east'),undefined)
 ctl.abort()
 await d.dispose()
})
test('two names for one parameter join the same priority queue and retain both occurrences',async()=>{
 const {Timeline}=await load('engine/timeline.mjs')
 const {createWork}=await import('../dispatch/work.mjs')
 let live=true
 const terms=gaugeTerms({fields,display:{'cognition.rationality':'清明'},normalize,current:()=>live})
 const key=terms.requireId('理性值')
 const seen=[],saved=[]
 function task(id,alias,priority,change){
  const field=terms.requireId(alias)
  return {id,owner:'RULE',priority,needs:[],reads:[field],writes:[field],when:()=>true,
   run({values}){
    seen.push(values[field])
    return {changes:{[field]:change(values[field])},records:[{kind:'history',code:'GAUGE_CHANGED',count:1}]}
   }}
 }
 const work=createWork({Timeline,parameters:{[key]:{owner:'RULE',check:Number.isSafeInteger}},
  tasks:[task('second','理智',10,n=>n*2),task('first','清明',20,n=>n+5)],
  open:()=>({values:{[key]:35},commit:result=>saved.push(result)})})
 const guard=()=>terms.requireId('理智')
 await work({intentRef:'first-turn'},guard)
 assert.deepEqual(seen,[35,40])
 assert.equal(saved.length,1)
 assert.deepEqual(saved[0].changes,{'cognition.rationality':80})
 assert.equal(saved[0].records.length,2)
 live=false
 await assert.rejects(work({intentRef:'late'},guard),{code:'TERM_UNAVAILABLE'})
 assert.equal(saved.length,1)
})
