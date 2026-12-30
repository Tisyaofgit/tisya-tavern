// Trusted workspace coordinator. Callers submit only references to decisions
// already authorized by the host. One proof yields one atomic Matrix request.
import {isDeepStrictEqual as equal} from 'node:util'
import {product} from '../rebirth/product.mjs'
import {check,word,positive,workspaceFacts,inventory,H,R} from '../cargo/inventory.mjs'
import {keyFor,linkFor,P,commitments,validateTerms,project,fields} from '../cargo/claims.mjs'
import {exchangePatches} from '../cargo/settle.mjs'
import {reservations} from './reservations.mjs'
import {funds} from './funds.mjs'
const {digest}=await product('engine/common.mjs')
const allowed=new Set(['TRADE_RANK','TRADE_DENIED','TRADE_STOCK','TRADE_PROOF','TRADE_USED','TRADE_ORDER',
  'TRADE_PACT','TRADE_DEPOSIT','TRADE_ACCOUNT','TRADE_AMOUNT','TRADE_REFUND','TRADE_TENDER',
  'TRADE_TIME','TRADE_HANDOVER','TRADE_RETURN','TRADE_CLOSED','TRADE_DISAGREEMENT'])

function verify(a){
  const extra=new Map([['reserve',['tender']],['accept',['quantity']],['return',['against']],
    ['expire',[]],['reject',[]]]).get(a?.type)
  check(extra&&word(a.id)&&word(a.order)&&
    equal(Object.keys(a).sort(),['order','id','type',...extra].sort()),'TRADE_PROOF')
}

export function trade(ctx){
  const {owner,contextKey,state,revision,tick}=ctx
  const live=()=>word(owner)&&word(contextKey)&&positive(revision)&&Number.isSafeInteger(tick)&&tick>=0&&
    ctx.owner===owner&&
    ctx.contextKey===contextKey&&ctx.state===state&&ctx.revision===revision&&ctx.tick===tick&&
    ctx.current()===true&&ctx.authorize('inventory')===true&&ctx.authorize('trade')===true
  let checks=0, errors=0, snapshot
  function prepare(refs){
    check(live(),'TRADE_DENIED')
    check(Array.isArray(refs)&&word(refs[0])&&refs.every(k=>k===refs[0]),'TRADE_DISAGREEMENT')
    const ref=refs[0]
    const a=structuredClone(ctx.proof(ref))
    verify(a)
    if(!snapshot){
      const facts=workspaceFacts(state)
      snapshot={facts,...commitments(ctx,facts)}
    }
    const {facts,orders,stock,seen}=snapshot
    check(!seen.has(a.id),'TRADE_USED')
    const {order,type}=a, recordId=keyFor(order)
    const old=orders.get(order), booking=type==='reserve'
    check(booking?!old&&!Object.hasOwn(state.tables[P],recordId):!!old,'TRADE_ORDER')
    const pact=booking?{order,terms:structuredClone(ctx.quote(order)),events:[]}:structuredClone(old.pact)
    const q=pact.terms
    validateTerms(q,ctx.base)
    const permission=()=>live()&&equal(ctx.proof(ref),a)&&(!booking||equal(ctx.quote(order),q))&&
      ctx.authorize('settleTrade',structuredClone({decision:a,terms:q}))===true
    check(permission(),'TRADE_DENIED')
    if(type!=='reject'&&type!=='expire')snapshot.view??=inventory(ctx,facts)
    const view=snapshot.view
    const operationId='trade-'+digest([owner,a.id])
    const event={id:a.id,type,tick}
    let money, parcel, goods=[], present=()=>true
    const held=id=>stock.get(id)??0
    function sellerStock(extra=0){
      const x=view.items.get(q.stock)
      check(x?.lot&&x.item===q.item&&x.owner===q.seller&&
        x.mass-held(q.stock)>=extra,'TRADE_STOCK')
      return x
    }
    function pass(x,from,to,n,reason){
      const origin=view.tree.locate(x.id)
      present=()=>ctx.present(from,origin.location)===true&&ctx.present(to,origin.location)===true
      check(origin.holder===from&&present(),'TRADE_HANDOVER')
      const effect=exchangePatches(ctx,view,{id:x.id,from,to,reason,mass:n*q.size},operationId)
      parcel=effect.parcel
      goods=effect.changes
      Object.assign(event,{parcel,transfer:effect.transfer,quantity:n})
      const handover=goods.find(row=>row.tableId===R&&row.recordId===effect.transfer)
      handover.metadata={tradeLink:linkFor(order,q,event)}
    }
    if(booking){
      check(tick<q.until,'TRADE_TIME')
      const x=sellerStock(q.size*q.quantity)
      check(view.tree.locate(x.id).holder===q.seller,'TRADE_HANDOVER')
      event.tender=a.tender
      money={type:'reserve',amount:q.quantity*q.price,tender:a.tender}
    }else if(type==='return'){
      const prior=old.parcels.get(a.against), x=view.items.get(prior?.parcel)
      check(prior&&x?.lot&&x.owner===q.buyer&&x.item===q.item&&x.mass===q.size*prior.quantity&&
        !held(x.id)&&facts.read(H,x.h,'last_transfer_ref')===prior.transfer,'TRADE_RETURN')
      event.against=a.against
      pass(x,q.buyer,q.seller,prior.quantity,'归还')
      money={type:'refund',amount:q.price*prior.quantity}
    }else{
      check(old.due>0,'TRADE_CLOSED')
      check((type==='expire')===(tick>=q.until),'TRADE_TIME')
      if(type==='accept'){
        check(positive(a.quantity)&&a.quantity<=old.due,'TRADE_AMOUNT')
        pass(sellerStock(),q.seller,q.buyer,a.quantity,'购买')
        money={type:'pay',amount:q.price*a.quantity}
      }else money={type:'release',amount:q.price*old.due}
    }
    const {changes,change}=funds({...q,state},money,facts)
    pact.events.push(event)
    const values=fields(pact,project(pact,ctx))
    changes.push(...goods,{tableId:P,recordId,values,metadata:{trade:pact}})
    const request={operationId,contextKey,expectedRevision:revision,changes}
    const original=structuredClone(request)
    const valid=()=>{
      try{return permission()&&present()&&equal(original,request)&&live()}
      catch{return false}
    }
    check(valid(),'TRADE_DENIED')
    return {request,valid,change,parcel}
  }
  function fail(e){
    errors++
    const code=allowed.has(e?.code)?e.code:'TRADE_INVALID'
    throw Object.assign(Error(code),{code})
  }
  return {
    prepare(refs){
      checks++
      try{return prepare(refs)}catch(e){fail(e)}
    },
    async reserveTogether(refs){
      checks++
      const free=id=>snapshot.view.items.get(id).mass-(snapshot.stock.get(id)??0)
      try{return await reservations(ctx,refs,prepare,free)}catch(e){fail(e)}
    },
    report:()=>({checks,errors})
  }
}
