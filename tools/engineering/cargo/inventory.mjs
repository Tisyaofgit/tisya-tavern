// Trusted author projection. Only a complete, pinned world snapshot may
// establish uniqueness, capacity or lineage. No inventory cache is persisted.
import {evidence,absent} from '../atlas/evidence.mjs'
import {readScope} from '../atlas/sources.mjs'
import {product} from '../rebirth/product.mjs'
import {containment} from './containment.mjs'
import {measure} from './units.mjs'
const api=await product('engine/prompt-boundary.mjs')
const {objectIdentity}=await product('engine/object-identity.mjs')

export const H='T_DYN_HOLDINGS_INVENTORY', E='T_SYS_ENTITIES', L='M_LIST_VALUES',
  T='M_WORLD_TIME', R='T_DYN_TRANSFERS', P='T_STATIC_PLACES', I='T_STATIC_ITEMS_SKILLS'
export const word=x=>typeof x==='string' && !!x.trim()
export function check(ok,code='CARGO_INVALID'){
  if(!ok)throw Object.assign(Error(code),{code})
}
export const positive=n=>Number.isSafeInteger(n)&&n>0

// Compute loads bottom up. A box carries child boxes including their tare,
// but its own tare is not charged against its own capacity.
export function layout(items) {
  const ids=[...items.keys()], tree=containment([...items.values()])
  const load=new Map()
  for(const id of tree.expand(ids).reverse()){
    const x=items.get(id), childMass=load.get(id)??0
    if(x.box)check(childMass<=x.capacity,'CARGO_CAPACITY')
    const gross=childMass+x.mass
    check(positive(gross))
    if(x.container!==null){
      const total=(load.get(x.container)??0)+gross
      check(positive(total))
      load.set(x.container,total)
    }
  }
  return {tree,load}
}

// Bind once. Releasing a reservation needs account and pact evidence,
// but must not require a full physical manifest to be representable.
export function workspaceFacts(state){
  const scope=readScope(state,{...state.runtime.scope,audience:'author'})
  const meta=api.matrixRecordIndex(state)
  check(scope && meta.size===Object.keys(state.tables.X_RECORD_META??{}).length)
  return {state,scope,...evidence({state,scope,meta,api})}
}

export function inventory(ctx,facts=workspaceFacts(ctx.state)){
  const {state,base,units,ratios,kinds,tick}=ctx
  check(facts.state===state && Number.isSafeInteger(tick)&&tick>=0)
  const {scope,record,read,owned,time}=facts
  const scale=measure({state,world:scope.world_ref,units,ratios})
  const items=new Map(),parents=new Map()
  function get(t,id,k){
    const r=record(t,id), value=read(t,id,k)
    check(r && value!=null && !r.formulas?.[k])
    return value
  }
  function person(id){check(get(E,id,'kind')==='character');return id}
  function place(id){check(record(P,id));return id}
  function actor(h,field){
    const a=get(H,h,field), refs=Array.isArray(a)?a:[a]
    check(refs.length===1,'CARGO_JOINT')
    const link=refs[0], row=record(L,link)
    check(row && owned(row,H,h,field) && get(L,link,'item_type')==='reference' &&
      get(L,link,'value_state')==='known' && get(L,link,'target_table')===E)
    return person(get(L,link,'target_row_uuid'))
  }
  function at(id,field){
    const t=time(H,id,field)
    check(Number.isSafeInteger(t) && t>=0 && t<=tick,'CARGO_TIME')
    return t
  }
  for(const [id,r] of Object.entries(state.tables[R])){
    check(record(R,id))
    const direction=get(R,id,'direction')
    if(direction!=='拆分' && (direction!=='购买'||absent(r,'source_batch_ref')))continue
    const child=get(R,id,'instance_ref'), parent=get(R,id,'source_batch_ref')
    check(!parents.has(child)&&get(E,parent,'kind')==='item'&&get(E,child,'kind')==='item')
    parents.set(child,parent)
  }
  const roots=new Map()
  function lotOf(id){
    const path=new Set()
    while(parents.has(id)&&!roots.has(id)){
      check(!path.has(id),'CARGO_LINEAGE')
      path.add(id)
      id=parents.get(id)
    }
    const root=roots.get(id)??id
    for(const member of path)roots.set(member,root)
    return root
  }
  for(const id of parents.keys())lotOf(id)
  for(const [h,row] of Object.entries(state.tables[H])){
    check(record(H,h))
    const start=absent(row,'holding_start')?0:at(h,'holding_start')
    if(!absent(row,'holding_end')){
      check(at(h,'holding_end')>=start && !objectIdentity(state,H,row.values))
      continue
    }
    const id=get(H,h,'item_instance_ref'), item=get(H,h,'item_ref'), kind=kinds.get(item)
    check(record(I,item) && get(E,id,'kind')==='item' && !items.has(id) &&
      objectIdentity(state,H,row.values) && ['lot','box','piece'].includes(kind))
    // Fail closed for other representations. Do not silently erase state
    // such as expiry, identification, charges, or special storage rules.
    const allowed=['row_uuid','holding_id','item_ref','item_instance_ref','instance_name','owner_ref',
      'container_ref','location_ref','holder_ref','quantity','unit','last_transfer_ref','holding_start']
    check(Object.keys(row.values).every(k=>allowed.includes(k)) && absent(record(E,id),'parent_container_ref'),
      'CARGO_UNSUPPORTED')
    const x={id,h,item,name:get(H,h,'instance_name'),owner:actor(h,'owner_ref'),
      box:kind==='box',container:null,location:null,holder:null}
    if(!absent(row,'container_ref')){
      x.container=get(H,h,'container_ref')
      check(absent(row,'location_ref')&&absent(row,'holder_ref'))
    }else{
      x.location=place(get(H,h,'location_ref'))
      x.holder=actor(h,'holder_ref')
    }
    const q=get(H,h,'quantity')
    if(kind==='lot'){
      x.unit=get(H,h,'unit')
      x.mass=scale.convert(q,x.unit,base)
      x.lot=lotOf(id)
    }else{
      check(q===1 && absent(row,'unit'))
      x.mass=scale.convert(get(I,item,'weight'),get(I,item,'weight_unit'),base)
      if(x.box){
        x.capacity=scale.convert(get(E,id,'capacity'),get(E,id,'capacity_unit'),base)
        check(positive(x.capacity))
      }
    }
    check(positive(x.mass)&&word(x.name))
    items.set(id,x)
  }
  return {items,scale,person,place,...layout(items)}
}
