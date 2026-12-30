import test from 'node:test'
import assert from 'node:assert/strict'
import {createDerivedFields,createMatrixFields} from '../engine/factor-registry.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {inversePatch,matrixChanges} from '../engine/journal.mjs'

const formula=(key,needs,compute,timed=false)=>({key,needs,compute,timed})
const apply=(graph,patch)=>{const plan=graph.plan(patch);graph.accept(plan);return plan}
const twice=formula('twice',['a'],s=>2*s.a)
const basic=(rules=[twice])=>createDerivedFields({sources:{a:2},rules})

test('definitions reject cycles, ambiguity, undeclared reads and direct input to a computed field',()=>{
 assert.throws(()=>basic([twice,twice]),{code:'DERIVED_DUPLICATE'})
 assert.throws(()=>basic([{...twice,key:'a'}]),{code:'DERIVED_DUPLICATE'})
 assert.throws(()=>basic([{...twice,needs:['other']}]),{code:'DERIVED_MISSING'})
 assert.throws(()=>basic([formula('first',['second'],()=>1),formula('second',['first'],()=>1)]),{code:'DERIVED_CYCLE'})
 assert.throws(()=>basic([{...twice,compute:s=>s.other}]),{code:'DERIVED_UNDECLARED'})
 assert.throws(()=>basic().plan({twice:10}),{code:'DERIVED_READ_ONLY'})
 assert.throws(()=>basic().plan({other:1}),{code:'DERIVED_READ_ONLY'})
})

test('diamond converges once in dependency order, equal output stops propagation',()=>{
 const graph=createDerivedFields({sources:{a:2,b:3},rules:[
  formula('label',['sum'],s=>String(s.sum)),formula('sum',['other','twice'],s=>s.other+s.twice),
  formula('other',['a','b'],s=>s.a+s.b),twice
 ]})
 const plan=graph.plan({a:3,b:4})
 assert.deepEqual(plan.evaluated,['other','twice','sum','label'])
 assert.equal(plan.read('label'),'13')
 assert.equal(graph.read('label'),'9')
 graph.accept(plan)
 assert.equal(graph.read('label'),'13')
 assert.deepEqual(apply(graph,{a:4,b:1}).evaluated,['other','twice','sum'])
 assert.deepEqual(apply(graph,{a:4}).evaluated,[])
 assert.equal(graph.report().evaluated,7)
})

test('same-value source replacement still rebinds dependencies, and plans cannot cross owners',()=>{
 const g=createDerivedFields({sources:{who:'A',A:3,B:3},rules:[
  formula('selected',['A','B','who'],s=>s[s.who]),formula('label',['selected'],s=>'v'+s.selected)]})
 const move=g.plan({who:'B'}),old=g.plan({A:4})
 assert.deepEqual(move.changed,['who'])
 assert.throws(()=>basic().accept(move),{code:'DERIVED_STALE'})
 g.accept(move)
 assert.throws(()=>g.accept(move),{code:'DERIVED_STALE'})
 assert.throws(()=>g.accept(old),{code:'DERIVED_STALE'})
 assert.throws(()=>old.read('label'),{code:'DERIVED_STALE'})
 assert.deepEqual(apply(g,{A:5}).evaluated,[])
 assert.deepEqual(apply(g,{B:6}).evaluated,['selected','label'])
 assert.equal(g.read('label'),'v6')
})

test('values are canonical, typed and immutable across views, failed calculations do not change the graph',()=>{
 let escaped
 const source={state:'known',unit:'year',value:0}
 const graph=createDerivedFields({sources:{age:source,on:false,empty:null},rules:[
  formula('n',['age'],s=>{escaped=s;if(s.age.value>9)throw Error('PRIVATE');return s.age.value})]})
 source.value=44
 assert.throws(()=>escaped.age)
 assert.equal(graph.read('age').value,0)
 graph.read('age').value=8
 assert.deepEqual(apply(graph,{age:{value:0,unit:'year',state:'known'}}).changed,[])
 assert.deepEqual(apply(graph,{on:0,empty:false,age:{...source,value:0,unit:'month'}}).changed,['on','empty','age'])
 assert.throws(()=>graph.plan({age:source}),e=>e.code==='DERIVED_FORMULA'&&!e.message.includes('PRIVATE'))
 const loop={};loop.loop=loop
 for(const value of [undefined,[undefined],NaN,Infinity,new Date(),Array(5),loop]){
  assert.throws(()=>graph.plan({empty:value}),{code:'DERIVED_VALUE'})
 }
 assert.equal(graph.read('n'),0)
})

test('one notice per subscription, selection is checked again, errors and reentry cannot roll back the update',async()=>{
 let permission=true,current=true
 const graph=createDerivedFields({sources:{a:2},rules:[twice],current:()=>current,permit:key=>key==='twice'||permission})
 const notices=[],off=graph.subscribe(['a','twice'],event=>notices.push({...event,value:graph.read('twice')}))
 const errors=[]
 graph.subscribe(['twice'],()=>{try{graph.plan({a:22})}catch(e){errors.push(e.code)}})
 graph.subscribe(['twice'],async()=>{throw Error('PRIVATE')})
 const plan=graph.plan({a:3})
 assert.equal(notices.length,0)
 permission=false
 assert.throws(()=>graph.read('a'),{code:'DERIVED_DENIED'})
 assert.throws(()=>plan.read('a'),{code:'DERIVED_DENIED'})
 assert.throws(()=>graph.subscribe(['a'],()=>{}),{code:'DERIVED_DENIED'})
 graph.accept(plan)
 await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(errors,['DERIVED_BUSY'])
 assert.deepEqual(notices,[{changed:['twice'],value:6}])
 assert.equal(graph.report().deliveryErrors,1)
 assert.doesNotMatch(JSON.stringify(graph.report()),/PRIVATE|twice/)
 off();off()
 const next=graph.plan({a:9})
 current=false
 assert.throws(()=>graph.accept(next),{code:'DERIVED_STALE'})
 current=true
 assert.throws(()=>graph.read('twice'),{code:'DERIVED_STALE'})
 assert.equal(graph.report().disposed,true)
})

test('an uncommitted date cannot consume deadlines, a changed birthday reschedules even when age is unchanged',()=>{
 const rules=[formula('period',['today','start'],s=>{
  const n=Math.floor((s.today-s.start)/10)
  return {value:n,at:s.start+10*(n+1)}
 },true)]
 const g=createDerivedFields({sources:{today:20,start:1},clock:'today',rules})
 assert.equal(g.read('period'),1)
 assert.equal(g.next(),21)
 assert.equal(g.plan({today:21}).wakeups,1)
 assert.equal(g.next(),21)
 assert.deepEqual(apply(g,{start:3}).changed,['start'])
 assert.equal(g.next(),23)
 assert.deepEqual(apply(g,{today:21}).evaluated,[])
 assert.deepEqual(apply(g,{today:23,start:2}).evaluated,['period'])
 assert.equal(g.next(),32)
 assert.equal(g.read('period'),2)
 assert.throws(()=>g.plan({today:9}),{code:'DERIVED_TIME'})
 assert.throws(()=>createDerivedFields({sources:{time:9},clock:'time',
  rules:[formula('next',['time'],s=>({value:true,at:s.time}),true)]}),{code:'DERIVED_TIME'})
})

const granted={current:()=>true,permit:()=>true}
const scalar=(tableId,recordId,field)=>({tableId,recordId,field,select:cell=>cell.value})
const empty={complete:true,fields:[],records:[]}
const snapshot=(state,revision)=>({contextKey:'PRIVATE_CONTEXT',state,revision})

test('the Matrix adapter reads only fields in complete receipts, including additions, removals, and merged revisions',()=>{
 const e=new Runtime()
 e.registerTable('PERSON',[{key:'n',type:'INTEGER'},{key:'other',type:'TEXT'}])
 e.newRecord('PERSON',{n:11},'a')
 const input=scalar('PERSON','a','n')
 const view=createMatrixFields({...granted,bindings:{a:input,alias:input,b:scalar('PERSON','b','n')},
  rules:[formula('sum',['a','b'],s=>s.a+(s.b??0))]})
 assert.throws(()=>view.read('sum'),{code:'DERIVED_UNBOUND'})
 const report=view.refresh(snapshot(e.data,1))
 assert.equal(report.sourceReads,2)
 let revision=1
 function commit(fn){
  const before=structuredClone(e.data)
  fn()
  const delta=matrixChanges(inversePatch(e.data,before),before,e.data)
  assert.equal(delta.complete,true)
  return view.refresh(snapshot(e.data,++revision),delta)
 }
 const notices=[]
 view.subscribe(['sum','a','alias'],note=>notices.push({...note,n:view.read('sum')}))
 assert.equal(commit(()=>e.set('PERSON#a.other','PRIVATE_NOTE')).sourceReads,2)
 assert.equal(commit(()=>e.set('PERSON#a.n',16)).sourceReads,3)
 assert.equal(commit(()=>e.newRecord('PERSON',{n:4},'b')).sourceReads,4)
 assert.equal(commit(()=>e.removeRecord('PERSON','b')).sourceReads,5)
 assert.deepEqual(notices,[{changed:['a','alias','sum'],n:16},{changed:['sum'],n:20},{changed:['sum'],n:16}])
 const saved=structuredClone(e.data)
 assert.equal(view.refresh(snapshot(e.data,4+revision),{...empty,baseRevision:revision,revision:revision+4}).sourceReads,5)
 assert.deepEqual(e.data,saved)
 assert.doesNotMatch(JSON.stringify(view.report()),/PRIVATE|PERSON|alias|sum/)
})

test('verified same token is idle, a replacement, gap or failed projection forces reread, and a branch change retires the view',()=>{
 const e=new Runtime()
 e.registerTable('T',[{key:'k',type:'INTEGER'}])
 e.newRecord('T',{k:2},'a')
 const view=createMatrixFields({...granted,bindings:{a:scalar('T','a','k')},
  rules:[formula('calc',['a'],s=>{if(s.a===0)throw Error('PRIVATE');return 10/s.a})]})
 view.refresh(snapshot(e.data,1))
 assert.equal(view.refresh(snapshot(e.data,1),{...empty,baseRevision:1,revision:1}).sourceReads,1)
 e.set('T#a.k',5)
 assert.equal(view.refresh(snapshot(e.data,1),null).sourceReads,2)
 assert.equal(view.read('calc'),2)
 e.set('T#a.k',0)
 assert.throws(()=>view.refresh(snapshot(e.data,7),empty),{code:'DERIVED_FORMULA'})
 assert.throws(()=>view.read('calc'),{code:'DERIVED_UNBOUND'})
 e.set('T#a.k',10)
 assert.equal(view.refresh(snapshot(e.data,8),empty).fullReads,4)
 assert.equal(view.read('calc'),1)
 e.data.runtime.scope.branch_ref='next'
 assert.throws(()=>view.refresh(snapshot(e.data,9),empty),{code:'DERIVED_STALE'})
 assert.throws(()=>view.read('calc'),{code:'DERIVED_STALE'})
})

test('one thousand bound timers read one clock cell, wake one due rule, then skip every rule on the following day',()=>{
 const e=new Runtime()
 e.registerTable('CAL',[{key:'n',type:'INTEGER'}])
 e.newRecord('CAL',{n:0},'day')
 const bindings={day:scalar('CAL','day','n')},rules=[]
 for(let i=1;i<=1000;i++){
  const id='i'+i
  e.newRecord('CAL',{n:i===1?1:3+i},id)
  bindings[id]=scalar('CAL',id,'n')
  rules.push(formula('done'+i,[id,'day'],s=>s.day>=s[id]?{value:true,at:null}:{value:false,at:s[id]},true))
 }
 const view=createMatrixFields({...granted,bindings,rules,clock:'day'})
 assert.equal(view.refresh(snapshot(e.data,0)).initialized,1000)
 const day=n=>{
  e.set('CAL#day.n',n)
  return view.refresh(snapshot(e.data,n),{...empty,fields:[{tableId:'CAL',recordId:'day',field:'n'}]})
 }
 const first=day(1),next=day(2)
 assert.equal(first.wakeups,1)
 assert.equal(first.evaluated,1)
 assert.equal(first.sourceReads,1002)
 assert.equal(next.scheduled,999)
 assert.equal(next.evaluated,1)
 assert.equal(next.sourceReads,1003)
 assert.equal(view.next(),5)
 view.dispose()
 assert.equal(view.report().scheduled,0)
})
