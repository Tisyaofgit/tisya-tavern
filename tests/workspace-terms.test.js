import test from 'node:test'
import assert from 'node:assert/strict'
import {compileTerms,stateTerms,gaugeTerms,bookTerms,termQuery} from '../engine/parameter-registry.mjs'
import {createWorkspaceProgram as createWork} from '../engine/workspace-program.mjs'
import {normalizeIdentityName as normalize} from '../engine/object-identity.mjs'
import {FATE_FIELD_ALIASES as fields} from '../engine/fate-effects.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {bindKnowledge} from '../engine/knowledge-evidence.mjs'
import {validateStateRegistry,levelStatePreset,registerStateDefinitions as register,
 projectStateVocabulary as project,proposeStateValues as propose} from '../tables/state-registry.js'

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
 assert.deepEqual(terms.resolve('白潮',null,'write'),{status:'unavailable'})
 allowed=false
 assert.deepEqual(terms.resolve('白潮'),terms.resolve('未登记'))
 allowed=true
 send('withdraw','tide',{reason:'obsolete'})
 assert.equal(terms.resolve('白潮').status,'unavailable')
})
test('aliases collapse before the field read. Output ordering survives and a changed grant cancels delivery',async()=>{
 let allowed=true,change=false,loads=0
 const terms=compileTerms({mode:'object',entries:entries.slice(0,1),normalize,current:()=>allowed})
 const query=termQuery({terms,grant:()=>allowed,load:async ids=>{
  loads++
  assert.deepEqual(ids,['east'])
  const rows=ids.map(id=>({id,values:{label:terms.label(id)}}))
  if(change)allowed=false
  return {revision:1,rows}
 }})
 const read=()=>query(['夜校','Evening school','东岸夜校'])
 assert.deepEqual(await read(),{revision:1,items:[{label:'东岸夜校'}],positions:[0,0,0]})
 assert.equal(loads,1)
 change=true
 await assert.rejects(read(),{code:'TERM_UNAVAILABLE'})
 await assert.rejects(read(),{code:'TERM_UNAVAILABLE'})
 assert.equal(loads,2)
 assert.equal(terms.report(),null)
 assert.equal(terms.label('east'),undefined)
})
test('two names for one parameter join the same priority queue and retain both occurrences',async()=>{
 let live=true
 const terms=gaugeTerms({fields,display:{'cognition.rationality':'清明'},normalize,current:()=>live,permit:()=>true})
 const key=terms.requireId('理性值')
 const seen=[],saved=[]
 function task(id,alias,priority,change){
  const field=terms.requireId(alias,null,'write')
  return {id,owner:'RULE',priority,needs:[],reads:[field],writes:[field],when:()=>true,
   run({values}){
    seen.push(values[field])
    return {changes:{[field]:change(values[field])},records:[{kind:'history',code:'GAUGE_CHANGED',count:1}]}
   }}
 }
 const work=createWork({parameters:{[key]:{owner:'RULE',check:Number.isSafeInteger}},
  tasks:[task('second','理智',10,n=>n*2),task('first','清明',20,n=>n+5)],
  open:()=>({values:{[key]:35},commit:result=>saved.push(result)})})
 const guard=()=>terms.requireId('理智',null,'write')
 await work({intentRef:'first-turn'},guard)
 assert.deepEqual(seen,[35,40])
 assert.equal(saved.length,1)
 assert.deepEqual(saved[0].changes,{'cognition.rationality':80})
 assert.equal(saved[0].records.length,2)
 live=false
 await assert.rejects(work({intentRef:'late'},guard),{code:'TERM_UNAVAILABLE'})
 assert.equal(saved.length,1)
})

const hidden={code:'TERM_UNAVAILABLE'}
const conflict={code:'TERM_AMBIGUOUS'}
test('one stable ID keeps its historical names, with separate branch, domain and half-open validity',()=>{
 const old={id:'ferry',domain:'people',history:'left',label:'船夫',until:5}
 const local=[old,{...old,label:'明舟',from:5,until:null,aliases:[
  {name:'阿明',from:8,until:12},{name:'礼官',history:'right'},{name:'津口',domain:'place'}
 ]},{...old,history:'right',label:'摆渡人',until:null},{...old,domain:'place',label:'渡口',until:null}]
 const original=structuredClone(local)
 const at=(at,domain='people',history='left')=>compileTerms({entries:local,domain,history,at,current})
 assert.equal(at(4).requireId('船夫'),'ferry')
 assert.equal(at(5).requireId('明舟'),'ferry')
 assert.throws(()=>at(5).requireId('船夫'),hidden)
 assert.throws(()=>at(7).requireId('阿明'),hidden)
 assert.equal(at(8).requireId('阿明'),'ferry')
 assert.throws(()=>at(12).requireId('阿明'),hidden)
 for(const name of ['摆渡人','礼官','津口','渡口'])assert.throws(()=>at(8).requireId(name),hidden)
 assert.equal(at(6,'people','right').label('ferry'),'摆渡人')
 assert.equal(at(6,'place').label('ferry'),'渡口')
 assert.equal(at(null).resolve('船夫').status,'unavailable')
 assert.deepEqual(local,original)
 for(const range of [{from:-1},{until:1.2},{until:3,from:3},{history:''}]){
  assert.throws(()=>compileTerms({entries:[{...old,...range}],current}),{code:'TERM_DEFINITION'})
 }
})

test('one writable homonym does not override other readable names. An explicit qualifier is evidence',()=>{
 const terms=compileTerms({entries,current,mode:'object',
  permit:(id,action)=>action==='read'||id==='east'})
 assert.throws(()=>terms.requireId('夜校',null,'write'),conflict)
 assert.throws(()=>terms.requireId('夜校','west-bank','write'),hidden)
 assert.equal(terms.requireId('夜校','east-bank','write'),'east')
 const projected=terms.select(['夜校','东岸夜校','ＥＶＥＮＩＮＧ　ＳＣＨＯＯＬ'],{action:'write',within:'east-bank'})
 assert.deepEqual(projected,{ids:['east'],positions:[0,0,0]})
 assert.throws(()=>{projected.ids[0]='west'},TypeError)
 const denied=compileTerms({entries,current,mode:'object'})
 assert.throws(()=>denied.requireId('东岸夜校',null,'write'),hidden)
 const noEvidence=compileTerms({entries,current,mode:'object',permit:(id,action)=>action==='read'?true:null})
 assert.throws(()=>noEvidence.requireId('东岸夜校',null,'write'),hidden)
 assert.throws(()=>compileTerms({entries,current,mode:'object',permit:()=>null}),hidden)
})

test('authorization precedes name indexing. Revocation retires the selector instead of silently redirecting a write',()=>{
 const skip={id:'secret',get label(){assert.fail('private label loaded')}}
 const source=structuredClone(entries)
 let valid=true,grant=true
 const terms=compileTerms({entries:[...source,skip],mode:'object',current:()=>valid,
  permit:id=>id!=='secret'&&(grant||id!=='west')})
 source[0].aliases.push('新名')
 assert.throws(()=>terms.requireId('新名'),hidden)
 const hits=terms.candidates('夜校')
 hits.pop()
 assert.deepEqual(terms.candidates('夜校'),['east','west'])
 grant=false
 assert.throws(()=>terms.requireId('夜校',null,'write'),hidden)
 grant=true
 assert.deepEqual(terms.candidates('夜校'),[])
 assert.equal(terms.report(),null)
 const fresh=compileTerms({entries:source,mode:'object',current:()=>valid})
 assert.equal(fresh.requireId('新名'),'east')
 assert.doesNotMatch(JSON.stringify(fresh.report()),/east|west|secret|夜校|新名/)
 valid=false
 assert.throws(()=>fresh.requireId('新名'),hidden)
 valid=true
 assert.equal(fresh.label('east'),undefined)
})

test('public queries collapse equivalent names, keep distinct entities, and mask failed grants or altered targets',async()=>{
 let target='east',loaded=0
 const terms=compileTerms({entries,current,mode:'object',normalize:v=>
  v==='本校'?(target==='east'?'东岸夜校':'西岸夜校'):normalize(v)})
 const load=async(ids,fields)=>{
  loaded++
  assert.deepEqual(fields,['label'])
  return {revision:2,rows:ids.map(id=>({id,values:{label:terms.label(id)}}))}
 }
 const read=termQuery({terms,grant:()=>true,load})
 assert.deepEqual(await read(['本校','西岸夜校','Evening School']),{
  revision:2,items:[{label:'东岸夜校'},{label:'西岸夜校'}],positions:[0,1,0]})
 for(const name of ['夜校','不存在','东岸','{{user}}'])await assert.rejects(read([name]),hidden)
 await assert.rejects(read(['本校'],{history:'unauthorized'}),hidden)
 await assert.rejects(termQuery({terms,grant:()=>false,load})(['本校']),hidden)
 assert.equal(loaded,1)
 const scoped=await read(['夜校'],{within:'west-bank'})
 assert.deepEqual(scoped.items,[{label:'西岸夜校'}])
 assert.doesNotMatch(JSON.stringify(scoped),/west|east|id|aliases/)
 const change=termQuery({terms,grant:()=>true,load:async(...args)=>{
  const result=await load(...args)
  target='west'
  return result
 }})
 await assert.rejects(change(['本校']),hidden)
 assert.equal(loaded,3)
})

test('malformed or stale label projections cannot expose rows or candidate identities',async()=>{
 const terms=compileTerms({entries,current,mode:'object'})
 for(const rows of [[],[{id:'east',values:{label:'好',body:'SECRET'}}],
  [{id:'west',values:{label:'西岸夜校'}}],[{id:'east',values:{label:5}}]]){
  const read=termQuery({terms,grant:()=>true,load:async()=>({revision:2,rows})})
  await assert.rejects(read(['东岸夜校']),{...hidden,message:'TERM_UNAVAILABLE'})
 }
 const wait=Promise.withResolvers()
 const read=termQuery({terms,grant:()=>true,load:()=>wait.promise})
 const result=read(['东岸夜校'])
 terms.dispose()
 let inspected=false
 wait.resolve({revision:2,get rows(){inspected=true;throw Error('SECRET')}})
 await assert.rejects(result,{...hidden,message:'TERM_UNAVAILABLE'})
 assert.equal(inspected,false)
})
