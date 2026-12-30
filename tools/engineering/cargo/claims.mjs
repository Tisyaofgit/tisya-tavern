// Stock and deposits are claims on existing records, never copies of them.
import {check,positive,word,R} from './inventory.mjs'
import {product} from '../rebirth/product.mjs'
const {digest}=await product('engine/common.mjs')
export const P='T_DYN_PACTS', B='T_DYN_CURRENCY_BALANCES'
// Cross-check the private decision against the physical handover. A fork
// retains the original link without adopting the old storage owner's key.
export const linkFor=(order,terms,event)=>digest([order,terms,event])
export const keyFor=order=>'purchase-'+digest(order)
const requireTerm=ok=>check(ok,'TRADE_PACT')
export function validateTerms(q,base){
  const refs=['seller','buyer','currency','buyerAccount','sellerAccount','label','stock','item']
  requireTerm(q && Object.getPrototypeOf(q)===Object.prototype && Object.keys(q).length===refs.length+5 &&
    refs.every(k=>word(q[k])) && q.unit===base && q.seller!==q.buyer &&
    [q.price,q.quantity,q.size,q.quantity*q.size,q.quantity*q.price,q.until].every(positive))
}

// Replay the small, ordered evidence list. The quantities remaining, the
// open parcels and the status can all be rebuilt after a branch change.
export function project({order,terms:q,events},ctx,view,seen=new Set(),transfers=new Set()){
  validateTerms(q,ctx.base)
  requireTerm(word(order)&&Array.isArray(events)&&events.length>0)
  let due=q.quantity, status='生效', end=-1, accepted=0, returned=0
  const parcels=new Map()
  let release=''
  for(const [i,e] of events.entries()){
    requireTerm(word(e.id)&&!seen.has(e.id)&&Number.isSafeInteger(e.tick)&&
      e.tick>=0&&e.tick>=end&&e.tick<=ctx.tick)
    seen.add(e.id)
    end=e.tick
    if(!i){
      requireTerm(e.type==='reserve'&&end<q.until&&positive(e.tender)&&e.tender>=q.price*q.quantity)
      continue
    }
    if(e.type==='expire'||e.type==='reject'){
      requireTerm(due>0 && (e.type==='expire')===(end>=q.until))
      status=e.type==='expire'?'失效':'解除'
      release=(e.type==='expire'?'到期未收':'拒收')+due+'份，'
      due=0
      continue
    }
    const sale=e.type==='accept'
    requireTerm(positive(e.quantity))
    if(sale){
      requireTerm(end<q.until&&e.quantity<=due)
      due-=e.quantity
      accepted+=e.quantity
      status=due?'履行中':'已履行'
      parcels.set(e.id,e)
    }else{
      const first=parcels.get(e.against)
      requireTerm(e.type==='return'&&first&&first.parcel===e.parcel&&first.quantity===e.quantity)
      parcels.delete(e.against)
      returned+=e.quantity
      if(!due&&returned===accepted)status='解除'
    }
    if(view){
      const get=k=>view.read(R,e.transfer,k)
      requireTerm(word(e.transfer)&&!transfers.has(e.transfer)&&
        view.record(R,e.transfer)?.metadata?.tradeLink===linkFor(order,q,e)&&get('direction')===(sale?'购买':'归还')&&
        get('instance_ref')===e.parcel&&get('unit')===q.unit&&get('quantity')===q.size*e.quantity&&
        get('from_owner_ref')===(sale?q.seller:q.buyer)&&get('to_owner_ref')===(sale?q.buyer:q.seller))
      if(sale&&q.stock!==e.parcel)requireTerm(get('source_batch_ref')===q.stock)
      transfers.add(e.transfer)
    }
  }
  return {due,status,parcels,accepted,returned,release}
}

export function fields(pact,summary){
  const q=pact.terms
  return {name:'货单·'+q.label+'（'+pact.order+'）',party_a_ref:q.buyer,party_b_ref:q.seller,
    content:'共'+q.quantity+'份，每份'+q.size+q.unit+'，每份价款'+q.price+'。按份验收结款。',
    status:summary.status,fulfillment_evidence:'已收'+summary.accepted+'份，退回'+summary.returned+
      '份，'+summary.release+'待收'+summary.due+'份。'}
}

export function commitments(ctx,view){
  const orders=new Map(), stock=new Map(), deposits=new Map(), seen=new Set(), transfers=new Set()
  function add(map,key,n){
    n+=(map.get(key)??0)
    requireTerm(positive(n))
    map.set(key,n)
  }
  for(const [id,row] of Object.entries(ctx.state.tables[P])){
    if(!/^purchase-[0-9a-f]{64}$/.test(id)&&!Object.hasOwn(row.metadata??{},'trade'))continue
    const pact=row.metadata?.trade
    requireTerm(view.record(P,id)&&pact&&keyFor(pact.order)===id)
    const summary=project(pact,ctx,view,seen,transfers)
    for(const [k,v] of Object.entries(fields(pact,summary)))
      requireTerm(view.read(P,id,k)===v&&!row.formulas?.[k])
    orders.set(pact.order,{pact,...summary})
    if(!summary.due)continue
    const q=pact.terms
    add(stock,q.stock,summary.due*q.size)
    add(deposits,q.buyerAccount,summary.due*q.price)
    requireTerm(view.read(B,q.buyerAccount,'owner_ref')===q.buyer&&
      view.read(B,q.buyerAccount,'currency_ref')===q.currency)
  }
  for(const [account,amount] of deposits){
    const frozen=view.read(B,account,'frozen_deposit')
    check(positive(frozen)&&amount<=frozen,'TRADE_DEPOSIT')
  }
  return {orders,stock,deposits,seen}
}
