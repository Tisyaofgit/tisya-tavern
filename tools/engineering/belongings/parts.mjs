// Trusted dispatcher only. Owners, pinned snapshots, grants and explicit
// cross-world mappings come from the host, never the model or a name match.
import {readScope} from '../atlas/sources.mjs'
import {evidence,absent} from '../atlas/evidence.mjs'
import {containsLockedName} from '../atlas/origins.mjs'

export const D='T_CHAR_DOSSIER', L='M_LIST_VALUES', Q='M_QUANTITIES', T='M_WORLD_TIME'
const P='T_STATIC_PLACES', U='M_UNITS', C='M_CALENDAR_RULES'
export const fields = Object.freeze({languages:L, interests:L, height:Q, weight:Q, birth_time:T, birth_place_ref:P})
const int = Number.isSafeInteger
const word = v => typeof v==='string' && v.trim().length>0 && v.length<=8000
export function check(ok,code='PART_REVIEW') {
  if (!ok) throw Object.assign(Error(code),{code})
}

export function reader(ctx, state, side) {
  const {api} = ctx
  const scope = readScope(state,{...state.runtime.scope,audience:side==='source'?'reader':'author'})
  const meta = api.matrixRecordIndex(state)
  check(scope && meta.size===Object.keys(state.tables.X_RECORD_META).length)
  const see = evidence({state,api,scope,meta})
  function row(t,id) {
    const x = see.record(t,id), m = meta.get(t+'#'+id)
    check(word(id) && x && m?.scope_session_id && m.scope_branch_id)
    return x
  }
  function value(t,id,key) {
    check(ctx.grant(side,t,id,key)===true,'PART_DENIED')
    const x = row(t,id), v = see.read(t,id,key)
    check(v!=null && x.states[key]==='known' && !x.formulas?.[key])
    return v
  }
  function take(t,id,keys) {
    return Object.fromEntries(keys.map(k=>[k,value(t,id,k)]))
  }
  function fixed(id) {
    // This trial maps equal uniform calendars only. Even FIXED calendars
    // may declare a leap exception. Never silently drop one of these rules.
    const ids = new Set([id,row(C,id).values.calendar_id].filter(word))
    for (const table of ['M_CALENDAR_EXCEPTIONS','M_CALENDAR_MONTHS'])
      check(!Object.values(state.tables[table]??{}).some(r=>ids.has(r.values.calendar_ref)),'PART_MAPPING')
    const c = take(C,id,['world_ref','mode','year_numbering','value_state',
      'epoch_year','months_per_year','days_per_month'])
    check(c.world_ref===scope.world_ref && c.mode==='FIXED' && c.year_numbering==='astronomical' &&
      c.value_state==='known' && int(c.epoch_year) && [c.months_per_year,c.days_per_month].every(n=>int(n)&&n>0))
    return [c.epoch_year,c.months_per_year,c.days_per_month]
  }
  function unit(id,key) {
    check(value(U,id,'scope_world_id')===scope.world_ref &&
      value(U,id,'dimension')===(key==='height'?'length':'mass'))
  }
  function select(dossier,key) {
    const t = fields[key]
    const spec = state.schema[D].fields.find(s=>s.key===key)
    check(spec?.ref===t && spec.type===(t===P?'REF':'CHILD_REF') &&
      !spec.read_only && !spec.formula && !spec.alias_of)
    if (!Object.hasOwn(state.tables[D],dossier)) return
    const parent = row(D,dossier)
    if (absent(parent,key)) return
    const ref = value(D,dossier,key)
    if (t===P) {
      check(word(value(P,ref,'name')))
      return {ref,rows:[]}
    }
    const ids = Array.isArray(ref) ? ref : [ref]
    check(ids.length && new Set(ids).size===ids.length && (t===L || ids.length===1))
    const rows = ids.map((id,i)=>{
      const child = row(t,id)
      check(see.owned(child,D,dossier,key) && value(t,id,'value_state')==='known')
      const keys = t===L?['sequence','item_type','text_value']:t===Q?['quantity_mode','value','unit_ref']:
        ['calendar_ref','precision','year','month','day']
      // Never silently discard a secondary payload or leave stale content
      // in a reused target child. Extended shapes require separate review.
      const allowed = ['row_uuid','owner_table','owner_row_uuid','owner_field','value_state',...keys]
      check(Object.keys(child.values).every(k=>allowed.includes(k)) && !Object.keys(child.formulas??{}).length)
      const v = take(t,id,keys)
      if (t===L) {
        check(v.sequence===i+1 && v.item_type==='text' && word(v.text_value) &&
          !containsLockedName(parent,v.text_value))
      } else if (t===Q) {
        check(v.quantity_mode==='exact' && int(v.value) && v.value>0)
        unit(v.unit_ref,key)
      } else {
        const [,months,days] = fixed(v.calendar_ref)
        check(v.precision==='day' && [v.year,v.month,v.day].every(int) &&
          v.month>0 && v.month<=months && v.day>0 && v.day<=days)
      }
      return {id,v}
    })
    return {ref:t===L?ids:ids[0],rows}
  }
  return {select, fixed, unit, value, meta}
}

export function translate(ctx, src, dst, dossier, key, part) {
  const table = fields[key], {api} = ctx
  const map = (t,id) => {
    const x = ctx.resolve(t,id,ctx.source.owner,ctx.target.owner)
    check(word(x?.id),'PART_MAPPING')
    return x
  }
  if (table===P) {
    const {id} = map(P,part.ref)
    check(word(dst.value(P,id,'name')))
    return {ref:id,rows:[]}
  }
  const parent = ctx.target.state.tables[D][dossier]
  const rows = part.rows.map(({id,v})=>{
    const next = {...v}
    if (table===Q) {
      const binding = map(U,v.unit_ref)
      dst.unit(binding.id,key)
      check(int(binding.factor) && binding.factor>0 && int(v.value*binding.factor),'PART_MAPPING')
      next.value = v.value*binding.factor
      next.unit_ref = binding.id
    } else if (table===T) {
      const binding = map(C,v.calendar_ref)
      const from = src.fixed(v.calendar_ref), to = dst.fixed(binding.id)
      check(from.every((n,i)=>n===to[i]),'PART_MAPPING')
      next.calendar_ref = binding.id
    } else if (parent) check(!containsLockedName(parent,v.text_value))
    return {id:'part-'+api.digest([dossier,key,ctx.source.owner,id]),v:next}
  })
  const ids = rows.map(x=>x.id)
  return {ref:table===L?ids:ids[0], rows}
}
