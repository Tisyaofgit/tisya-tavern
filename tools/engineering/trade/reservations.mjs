import {isDeepStrictEqual as equal} from 'node:util'
import {createWork} from '../dispatch/work.mjs'
import {product} from '../rebirth/product.mjs'
import {check,word} from '../cargo/inventory.mjs'
import {P,B} from '../cargo/claims.mjs'
import {freezeFunds} from './funds.mjs'
const {Timeline}=await product('engine/timeline.mjs')
const {digest}=await product('engine/common.mjs')
const natural=x=>Number.isSafeInteger(x)&&x>=0
const owner='TRADE'

// One world instant, one lot. Only trusted, individually valid proposals
// enter the contention set. The schedule comes from the world, not the UI.
export async function reservations(ctx,refs,prepare,available){
  check(Array.isArray(refs)&&refs.length&&refs.every(word),'TRADE_PROOF')
  const jobs=new Map(), orders=new Set()
  let lot
  for(const ref of new Set(refs)){
    const job=prepare([ref])
    const patch=job.request.changes.find(row=>row.tableId===P)
    const {events,order,terms:q}=patch.metadata.trade
    const {type,id,tender}=events[0]
    check(type==='reserve'&&events.length===1,'TRADE_ORDER')
    lot??=q.stock
    check(q.stock===lot,'TRADE_ORDER')
    if(jobs.has(id)){
      check(equal(jobs.get(id).job.request,job.request),'TRADE_DISAGREEMENT')
      jobs.get(id).aliases.push(job)
      continue
    }
    check(!orders.has(order),'TRADE_ORDER')
    orders.add(order)
    const rank=structuredClone(ctx.rank(id))
    check(rank&&Number.isSafeInteger(rank.priority)&&Number.isSafeInteger(rank.order),'TRADE_RANK')
    jobs.set(id,{id,job,patch,q,tender,rank,aliases:[]})
  }
  const rows=[...jobs.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const parameters={stock:{owner,check:natural}}, values={stock:available(lot)}
  const accounts=new Map()
  const tasks=rows.map(({id,q,tender,rank},slot)=>{
    const k='balance_'+digest(q.buyerAccount)
    if(!accounts.has(k)){
      const {balance,frozen_deposit}=ctx.state.tables[B][q.buyerAccount].values
      accounts.set(k,q.buyerAccount)
      parameters[k]={owner,check:x=>natural(x.balance)&&natural(x.frozen_deposit)}
      values[k]={balance,frozen_deposit}
    }
    const mass=q.size*q.quantity, amount=q.price*q.quantity
    return {id:'claim_'+digest(id),owner,needs:[],priority:rank.priority,order:rank.order,
      reads:['stock',k],writes:['stock',k],
      when:({values:v})=>v.stock>=mass&&v[k].balance>=tender,
      run:({values:v})=>({
        changes:{stock:v.stock-mass,[k]:freezeFunds(v[k],amount,tender)},
        records:[{kind:'history',code:'RESERVED',count:1,slot}]
      })}
  })
  const operationId='orders-'+digest([ctx.owner,rows.map(x=>x.id)])
  const live=()=>rows.every(x=>x.job.valid()&&x.aliases.every(job=>job.valid())&&equal(ctx.rank(x.id),x.rank))
  // The scheduler finishes a proposal here. Only the caller writes Matrix.
  const run=createWork({parameters,tasks,Timeline,open:()=>({values,
    commit:({changes,records})=>({changes,slots:records.map(x=>x.slot)})})})
  const plan=await run({intentRef:operationId},()=>check(ctx.current()===true,'TRADE_DENIED'))
  check(plan.slots?.length,'TRADE_STOCK')
  const changes=[]
  for(const [key,recordId] of accounts)if(Object.hasOwn(plan.changes,key))
    changes.push({tableId:B,recordId,values:plan.changes[key]})
  for(const n of plan.slots)changes.push(structuredClone(rows[n].patch))
  const request={operationId,expectedRevision:ctx.revision,contextKey:ctx.contextKey,changes}
  const original=structuredClone(request)
  const valid=()=>{
    try{return live()&&equal(original,request)}
    catch{return false}
  }
  check(valid(),'TRADE_DENIED')
  const filled=new Set(plan.slots)
  return {request,valid,approved:plan.slots.map(i=>rows[i].id),
    unfilled:rows.filter((_,i)=>!filled.has(i)).map(x=>x.id)}
}
