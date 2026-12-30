import {readScope} from '../atlas/sources.mjs'
import {evidence, absent} from '../atlas/evidence.mjs'

const H='T_DYN_HOLDINGS_INVENTORY', E='T_SYS_ENTITIES', L='M_LIST_VALUES'
const check=ok=>{if(!ok)throw Error('CUSTODY_UNVERIFIED')}

// Private author probe over a pinned, complete local snapshot. A new history,
// grant or revision requires a new probe. Neither memories nor names are keys.
export function custody({state,api,scope,meta,actor,current,canUse}){
  let access, periods, checks=0, errors=0
  function guard(){
    check(scope.audience==='author' && current(actor)===true)
  }
  function build(){
    const local=readScope(state,scope)
    check(local)
    const index=meta??api.matrixRecordIndex(state)
    check(index.size===Object.keys(state.tables.X_RECORD_META).length)
    access=evidence({state,api,scope:local,meta:index})
    const {record}=access, next=new Map()
    for(const [id,row] of Object.entries(state.tables[H]??{})){
      if(!record(H,id))continue
      const instance=row.values.item_instance_ref
      if(!instance)continue // Only individually identified copies.
      if(!next.has(instance))next.set(instance,[])
      next.get(instance).push(id)
    }
    guard()
    periods=next
  }
  function linked(id,field){
    const {record,read,owned}=access
    const value=read(H,id,field)
    if(value===undefined)return null
    const refs=Array.isArray(value)?value:[value]
    const people=new Set()
    for(const ref of refs){
      const link=record(L,ref)
      check(link && owned(link,H,id,field) && read(L,ref,'item_type')==='reference' &&
        read(L,ref,'target_table')===E)
      const person=read(L,ref,'target_row_uuid')
      check(record(E,person) && read(E,person,'kind')==='character')
      people.add(person)
    }
    return people.size?people.has(actor):null
  }
  function inspect(instance){
    checks++
    try{
      guard()
      if(!periods)build()
      const {record,read,owned}=access
      check(read(E,actor,'kind')==='character' && read(E,instance,'kind')==='item')
      const matches=(periods.get(instance)??[]).filter(id=>{
        const row=record(H,id)
        check(row && read(H,id,'item_instance_ref')===instance)
        if(!absent(row,'holding_end')){
          const ref=read(H,id,'holding_end'), end=record('M_WORLD_TIME',ref)
          check(end && owned(end,H,id,'holding_end') && read('M_WORLD_TIME',ref,'value_state')==='known')
        }
        return !!api.objectIdentity(state,H,row.values)
      })
      check(matches.length===1)
      const [id]=matches
      const get=key=>read(H,id,key)
      const item=get('item_ref'), quantity=get('quantity')??null
      check(record('T_STATIC_ITEMS_SKILLS',item))
      check(quantity===null || (Number.isFinite(quantity) && quantity>=0))
      const place=get('location_ref'), tier=get('storage_tier')??null
      const location=record('T_STATIC_PLACES',place)?place:null
      const facts={instance,item,quantity,tier,location,owned:linked(id,'owner_ref'),held:linked(id,'holder_ref')}
      let usable=quantity===0?false:null
      if(quantity>0 && facts.held!==null && facts.owned!==null && tier && location && canUse){
        guard()
        const decision=canUse(Object.freeze({actor,...facts}))
        if(typeof decision==='boolean')usable=decision
      }
      guard()
      return {...facts,usable}
    }catch{
      errors++
      throw Error('CUSTODY_UNAVAILABLE')
    }
  }
  return {read:inspect,report:()=>({checks,errors})}
}
