// A single approved physical action per receipt. Sibling requests for
// that action collapse before splitting or writing any row.
import {commitments} from './claims.mjs'
import {product} from '../rebirth/product.mjs'
import {check,positive,word,H,E,T,L,R,I,inventory,layout,workspaceFacts} from './inventory.mjs'
const {digest}=await product('engine/common.mjs')
const only=(x,keys)=>x && Object.getPrototypeOf(x)===Object.prototype &&
  Object.keys(x).length===keys.length && keys.every(k=>Object.hasOwn(x,k))
const place=x=>[x.container,x.holder,x.location]
function sameStock(items){
  const totals=new Map()
  for(const x of items.values()){
    const k=JSON.stringify([x.item,x.lot??x.id])
    const n=(totals.get(k)??0)+x.mass
    check(positive(n))
    totals.set(k,n)
  }
  return digest([...totals].sort(([a],[b])=>a<b?-1:a>b?1:0))
}
function apply(ctx,view,action,make,exchange=false){
  const {items,scale,tree}=view, next=new Map(items)
  const x=items.get(action.id)
  check(x)
  const touched=new Set([x.id]), transfers=[], created=[]
  const sent=(reason,from,to,mass)=>transfers.push({reason,from,to,mass})
  if(exchange){
    const {mass,from,to,reason}=action
    const origin=tree.locate(x.id)
    check(x.lot && positive(mass) && mass<=x.mass && from!==to &&
      ['购买','归还'].includes(reason) && origin.owner===from && origin.holder===from,'CARGO_DENIED')
    const partial=mass<x.mass
    const id=partial?make('batch',0):x.id
    if(partial){
      check(reason==='购买'&&!next.has(id))
      next.set(x.id,{...x,mass:x.mass-mass})
      created.push(id)
      touched.add(id)
    }
    const y={...x,id,mass,unit:ctx.base,h:null,container:null,location:origin.location,
      owner:view.person(to),holder:to}
    next.set(id,y)
    sent(reason,x,y,mass)
  }else if(action.type==='split'){
    check(only(action,['id','type','cuts'])&&x.lot&&Array.isArray(action.cuts)&&action.cuts.length>0)
    let rest=x.mass
    for(const [i,cut] of action.cuts.entries()){
      check(only(cut,['quantity','unit']))
      const mass=scale.convert(cut.quantity,cut.unit,ctx.base)
      check(positive(mass) && rest>mass,'CARGO_QUANTITY')
      const id=make('batch',i)
      check(!next.has(id))
      const child={...x,id,h:null,mass,unit:cut.unit}
      next.set(id,child)
      touched.add(id)
      created.push(id)
      rest-=mass
      sent('拆分',x,child,mass)
    }
    next.set(x.id,{...x,mass:rest})
  }else if(action.type==='merge'){
    const other=items.get(action.take)
    check(only(action,['type','id','take'])&&other&&x.id!==other.id&&x.lot&&
      x.lot===other.lot&&x.item===other.item&&x.owner===other.owner&&
      digest(place(x))===digest(place(other)),'CARGO_INCOMPATIBLE')
    const into={...x,mass:x.mass+other.mass}
    check(positive(into.mass))
    next.set(x.id,into)
    next.delete(other.id)
    touched.add(other.id)
    sent('合并',other,into,other.mass)
  }else if(action.type==='move'){
    const {reason,to}=action
    check(only(action,['type','id','reason','to'])&&['偷窃','寄存','归还','借用'].includes(reason))
    const y={...x,container:null,location:null,holder:null}
    if(only(to,['container'])){
      check(word(to.container))
      tree.checkMove(x.id,to.container)
      y.container=to.container
    }else{
      check(only(to,['holder','location']))
      y.location=view.place(to.location)
      y.holder=view.person(to.holder)
    }
    check(digest(place(x))!==digest(place(y)),'CARGO_NO_CHANGE')
    next.set(x.id,y)
    sent(reason,x,y,x.mass)
  }else{
    check(action.type==='gift'&&only(action,['type','id','owner'])&&action.owner!==x.owner)
    const y={...x,owner:view.person(action.owner)}
    next.set(x.id,y)
    sent('赠送',x,y,x.mass)
  }
  check(sameStock(items)===sameStock(next),'CARGO_BALANCE')
  const after=layout(next)
  return {next,after,touched,transfers,created}
}
function patches(ctx,view,result,make){
  const {next,after,touched,transfers,created}=result
  const changes=[], writes=new Set()
  function write(tableId,recordId,values,existing=false){
    const key=JSON.stringify([tableId,recordId])
    check(!writes.has(key)&&Object.hasOwn(ctx.state.tables[tableId],recordId)===existing,'CARGO_COLLISION')
    writes.add(key)
    changes.push({tableId,recordId,values})
  }
  function owned(t,parent,field,extra){
    const ref=make(field,parent)
    write(t,ref,{owner_table:H,owner_row_uuid:parent,owner_field:field,value_state:'known',...extra})
    return ref
  }
  const when=(h,k)=>owned(T,h,k,{precision:'tick',tick:ctx.tick})
  const who=(h,k,p)=>[owned(L,h,k,{item_type:'reference',sequence:1,target_table:E,target_row_uuid:p})]
  const amount=(x,mass)=>x.lot?{quantity:view.scale.convert(mass,ctx.base,x.unit),unit:x.unit}:{quantity:1}
  const holding=id=>make('hold',id)
  const links=new Map()
  for(const id of created){
    const ref=make('origin',id)
    write(E,id,{kind:'item',origin_record_ref:ref})
    write('M_FIELD_REFERENCES',ref,{owner_table:E,owner_row_uuid:id,owner_field:'origin_record_ref',
      target_table:I,target_row_uuid:next.get(id).item,reference_kind:'record',resolution_status:'resolved'})
  }
  for(const [i,{reason,from,to,mass}] of transfers.entries()){
    const a=view.tree.locate(from.id), b=after.tree.locate(to.id), ref=make('transfer',i)
    links.set(to.id,ref)
    const values={direction:reason,instance_ref:to.id,holding_ref:holding(to.id),
      from_owner_ref:a.owner,to_owner_ref:b.owner,from_place_ref:a.location,to_place_ref:b.location,
      from_holder_ref:a.holder,to_holder_ref:b.holder,...amount(to,mass)}
    if(from.container)values.from_container_ref=from.container
    if(to.container)values.to_container_ref=to.container
    if(to.id!==from.id)values.source_batch_ref=from.id
    write(R,ref,values)
  }
  for(const id of touched){
    const old=view.items.get(id), x=next.get(id)
    if(old)write(H,old.h,{holding_end:when(old.h,'holding_end')},true)
    if(!x)continue
    const h=holding(id)
    const values={item_ref:x.item,item_instance_ref:id,instance_name:x.name,...amount(x,x.mass),
      owner_ref:who(h,'owner_ref',x.owner),holding_start:when(h,'holding_start')}
    if(x.container)values.container_ref=x.container
    else Object.assign(values,{location_ref:x.location,holder_ref:who(h,'holder_ref',x.holder)})
    if(links.has(id))values.last_transfer_ref=links.get(id)
    write(H,h,values)
  }
  return changes
}

// Internal planner for the dispatcher. No independent operation or commit.
// It consumes the very same view as the reservation and account checks.
export function exchangePatches(ctx,view,action,operationId){
  const make=(type,index)=>'cargo-'+digest([operationId,type,index])
  const result=apply(ctx,view,action,make,true)
  return {changes:patches(ctx,view,result,make),
    parcel:result.transfers[0].to.id,transfer:make('transfer',0)}
}

// All calls originate inside the trusted dispatcher. The current() lease
// covers the snapshot, binding, history, policy and approved world rules.
// Keep the original request for retries. Never replay a new action from a UI row.
export function cargo(ctx){
  const {owner,revision,contextKey,state,tick}=ctx
  let view,facts,claims,checks=0,errors=0
  const guard=()=>ctx.owner===owner&&ctx.revision===revision&&ctx.contextKey===contextKey&&
    ctx.state===state&&ctx.tick===tick&&ctx.current()===true
  function run(work){
    checks++
    try{
      check(guard()&&word(owner)&&word(contextKey)&&positive(revision)&&
        ctx.authorize('inventory')===true,'CARGO_DENIED')
      facts??=workspaceFacts(state)
      view??=inventory(ctx,facts)
      const out=work(view)
      check(guard()&&ctx.authorize('inventory')===true,'CARGO_DENIED')
      return out
    }catch(error){
      errors++
      const code=allowed.has(error?.code)?error.code:'CARGO_INVALID'
      throw Object.assign(Error(code),{code})
    }
  }
  return {
    inspect(ids,unit=ctx.base){
      return run(({tree,items,load,scale})=>{
        const unique=tree.expand(ids)
        const rows=unique.map(id=>{
          const x=items.get(id)
          return {...tree.locate(id),container:x.container,item:x.item,
            ...(x.box?{load:load.get(id)??0,capacity:x.capacity,unit:ctx.base}:{}),
            ...(x.lot?{lot:x.lot,quantity:scale.convert(x.mass,ctx.base,x.unit),unit:x.unit}:{})}
        })
        check(ctx.authorize('inspect',unique)===true,'CARGO_DENIED')
        const bulk=scale.sum(rows.filter(r=>r.lot),unit)
        return {rows,bulk,unit}
      })
    },
    prepare(receipt,requests){
      return run(v=>{
        check(word(receipt)&&Array.isArray(requests)&&requests.length>0)
        const action=structuredClone(requests[0])
        const hash=digest(action)
        check(requests.every(x=>digest(x)===hash),'CARGO_DISAGREEMENT')
        const operationId='cargo-'+digest([owner,receipt])
        const make=(type,index)=>'cargo-'+digest([operationId,type,index])
        if(action.type!=='move'){
          claims??=commitments(ctx,facts)
          const {stock}=claims
          check(!stock.has(action.id)&&!stock.has(action.take),'CARGO_RESERVED')
        }
        const result=apply(ctx,v,action,make)
        const request={operationId,expectedRevision:revision,contextKey,changes:patches(ctx,v,result,make)}
        const stamp=digest(request)
        const effect={action,previous:v.tree.locate(action.id),next:result.after.tree.locate(action.id),
          affected:action.type==='move'?v.tree.expand([action.id]):[...result.touched]}
        const valid=()=>guard() && ctx.authorize('inventory')===true &&
          ctx.authorize('settle',structuredClone(effect))===true &&
          digest(request)===stamp && guard()
        check(valid(),'CARGO_DENIED')
        return {request,valid,created:result.created}
      })
    },
    report:()=>({checks,errors})
  }
}
const allowed=new Set(['CARGO_RESERVED','CARGO_INVALID','CARGO_UNIT_INVALID','CARGO_CAPACITY','CARGO_LINEAGE','CARGO_TIME',
  'CARGO_INCOMPATIBLE','CARGO_UNSUPPORTED','CARGO_DENIED','CARGO_COLLISION','CARGO_QUANTITY','CARGO_JOINT',
  'CARGO_NO_CHANGE','CARGO_BALANCE','CARGO_DISAGREEMENT','CONTAINMENT_CYCLE','CONTAINMENT_INVALID'])
