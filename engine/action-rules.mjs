// R03 is a plan inside the original S05 transaction. A rule can price an
// existing line and issue one weighted outcome, never add a write address.
import {digest,own} from './common.mjs'
import {validKey,validateCondition} from './condition-engine.mjs'
import {knowledgeConditionValue as truth} from './knowledge-retrieval.mjs'
import {compilePools} from './event-pools.mjs'
import {registerCalculations} from './factor-registry.mjs'

const check=x=>{if(!x)throw Object.assign(Error('Invalid action rule'),{code:'ACTION_RULE_INVALID'})}
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype
const shape=(x,list)=>plain(x)&&Object.keys(x).every(k=>list.includes(k))
const integer=x=>Number.isSafeInteger(x)&&x>=0
export function compileActionRule({profile,registry,observe},members){
 const definition=structuredClone(profile)
 check(shape(definition,['inputs','calculations','score','when','pool'])&&typeof observe==='function')
 const {inputs,calculations,score,when,pool}=definition
 const calc=registerCalculations(calculations,registry)
 const attrs=Object.keys(calculations.attributes)
 check(plain(inputs)&&Object.keys(inputs).length===attrs.length&&attrs.every(k=>own(inputs,k)&&members.has(inputs[k])))
 check(calc.has(score))
 const stats=[...attrs,score]
 validateCondition(when,{stats})
 let library,selection
 if(own(definition,'pool')){
  check(shape(pool,['definition','only','owner'])&&typeof pool.owner==='string'&&pool.owner.trim()&&pool.owner.length<=160)
  library=compilePools(pool.definition,{registry,stats,calculations:calc})
  selection=pool.definition.pools.find(x=>x.id===pool.only)
  check(selection?.mode==='weighted')
 }
 const gates=new Map(selection?.items.map(x=>[x.id,x.when]))
 const version=digest(definition)
 function prepare(db,now,balances,lines){
  const facts=observe(db,now)
  check(plain(facts)&&plain(facts.tag))
  const values=Object.fromEntries(attrs.map(id=>[id,balances.get(inputs[id])]))
  const results=new Map()
  const get=name=>{
   if(!results.has(name))results.set(name,calc.calculate(name,values,facts.tag))
   return results.get(name)
  }
  const value=get(score).value
  const frame={...facts,now,inputs:values,stat:{...values,[score]:value}}
  if(truth(when,frame)!==true)return null
  const amounts=[]
  for(const [line,x] of lines){
   const amount=x.formula?get(x.formula).value:x.value
   if(!integer(amount)||!amount)return null
   amounts.push({line,kind:x.kind,value:amount})
   x.value=amount
  }
  let draw
  if(library){
   if(selection.when&&truth(selection.when,frame)!==true)return null
   const allowed=(_,k)=>!gates.get(k)||truth(gates.get(k),frame)===true
   draw=library.prepareWeighted(db.state,pool.owner,pool.only,frame,allowed,(k,result)=>results.set(k,result))
   if(!draw)return null
  }
  // Store only the named numbers needed for arithmetic and the bands at
  // issue. No grant, unrelated tag, raw archive or generator state is copied.
  const terms=new Map()
  for(const result of results.values())for(const p of result.trace)terms.set(p.id,p.value)
  const record={score:value,terms:Object.fromEntries(terms),amounts,bands:draw?.bands??[]}
  const stamp=digest([version,now,record])
  return {stamp,settle(e){
   check(e.inTransaction)
   const answer={...record,...(draw?draw.settle(e):{die:null,pick:null})}
   return {answer,stamp:digest([version,answer])}
  }}
 }
 function review(receipt){
  const {answer,stamp}=receipt?.result?.ruling??{}
  check(answer&&stamp===digest([version,answer]))
  const {bands,pick,die}=answer
  if(!library)check(!bands.length&&die===null&&pick===null)
  else{
   let high=0
   const ids=new Set(selection.items.map(i=>i.id))
   for(const b of bands){
    check(ids.delete(b.key)&&b.from===high+1&&integer(b.to)&&b.to>=b.from)
    high=b.to
   }
   check(bands.length===1?die===null&&pick===bands[0].key:
    integer(die)&&die>0&&die<=high&&bands.find(x=>die<=x.to)?.key===pick)
  }
  return structuredClone(answer)
 }
 return Object.freeze({version,has:calc.has,prepare,review})
}
