// The caller owns the original Matrix CAS and a live source lease. This
// trial extends the existing one-person plan, never the shared directory.
import {sharedProfile} from '../adoption/shared.mjs'
import {planPeople,livePeople} from '../adoption/person.mjs'
import {D,fields,reader,translate,check} from './parts.mjs'

function compose(input) {
  const checks = []
  const ctx = {...input,
    grant(...args) {
      const ok = input.grant(...args)===true
      if (ok) checks.push(()=>input.grant(...args)===true)
      return ok
    },
    resolve(...args) {
      const binding = input.resolve(...args)
      if (binding) {
        const stamp = input.api.digest(binding)
        checks.push(()=>input.api.digest(input.resolve(...args)??null)===stamp)
      }
      return binding
    }
  }
  const {source:s,target:t,api,grant,current} = ctx
  const {owner:origin, bundle, entityId} = s
  const {owner:destination, state, token, principal} = t
  const selected = [...new Set(ctx.fields)]
  check(current()===true && s.owner!==t.owner && Array.isArray(ctx.fields) && selected.length &&
    selected.every(k=>Object.hasOwn(fields,k)))
  const source = s.bundle.state
  const id = api.characterDossierId(source,s.entityId)
  const profile = sharedProfile({...s,api,current,grant:k=>grant('source',D,id,k)})
  check(profile.sourceId===api.digest([s.owner,id]))
  const step = {action:'adopt',kind:'person',namespace:'shared',sourceKey:profile.sourceId}
  const access = {
    profile:()=>profile,coverage:()=>current(),target:(e,k)=>input.grant('write-person',e,null,k),
    live:(ns,key,v,stamp)=>current() && s.bundle.local_revision===v && stamp===api.digest(profile)
  }
  const plan = planPeople({...t,scope:{...t.state.runtime.scope,audience:'author'},current,api,access},[step])
  check(!plan.blocked,'PART_CONFLICT')
  const [association] = plan.adoptions
  const cards = t.state.tables[D]
  let edit = plan.changes.find(c=>c.tableId===D)
  const dossier = edit?.recordId ?? Object.keys(cards).find(k=>cards[k].metadata?.personAdoption?.association===association)
  check(dossier)
  const card = cards[dossier], previous = card?.metadata?.adoptedParts ?? {}
  const src = reader(ctx,source,'source'), dst = reader(ctx,t.state,'target')
  const result = {}, meta = {...previous}, changes = plan.changes
  const writes = []
  for (const key of selected) {
    const table = fields[key], original = src.select(id,key)
    check(original,'PART_REVIEW')
    const incoming = translate(ctx,src,dst,dossier,key,original)
    const local = dst.select(dossier,key)
    const old = previous[key]
    const sourceStamp = api.digest([association,key,original])
    const stamp = api.digest(incoming), version = profile.version
    if (Object.hasOwn(previous,key)) {
      check(old && ['stamp','sourceStamp'].every(k=>typeof old[k]==='string' && /^[0-9a-f]{64}$/.test(old[k])))
      check(old.association===association && Number.isSafeInteger(old.version) && version>=old.version &&
        (version!==old.version || old.sourceStamp===sourceStamp && old.stamp===stamp),'PART_STALE')
    }
    const here = local && api.digest(local)
    if (old?.stamp===stamp && old.sourceStamp===sourceStamp) {
      result[key] = here===stamp?'same':'local'
      continue
    }
    check(here===stamp || (old ? here===old.stamp : !local),'PART_CONFLICT')
    // Only explicit, complete selections may replace a list. An absent or
    // partially readable field never clears the target.
    const byId = new Map(local?.rows.map(x=>[x.id,x.v]))
    const gone = [...byId.keys()].some(x=>!incoming.rows.some(r=>r.id===x))
    if (gone) writes.push(['detach',D,dossier,key])
    writes.push(['write',D,dossier,key])
    for (const {id:recordId,v} of incoming.rows) {
      const before = byId.get(recordId)
      if (before && api.digest(before)===api.digest(v)) continue
      check(before || (!Object.hasOwn(t.state.tables[table],recordId) && !dst.meta.has(table+'#'+recordId)))
      const values = {owner_table:D,owner_row_uuid:dossier,owner_field:key,value_state:'known',...v}
      for (const field of Object.keys(values)) writes.push(['write',table,recordId,field])
      changes.push({tableId:table,recordId,values})
    }
    if (!edit) {
      edit = {tableId:D,recordId:dossier,values:{},metadata:{}}
      changes.push(edit)
    }
    if (api.digest(local?.ref??null)!==api.digest(incoming.ref)) edit.values[key]=incoming.ref
    meta[key] = {association,version,sourceStamp,stamp}
    edit.metadata.adoptedParts = meta
    result[key] = old?'updated':'bound'
  }
  const valid = () => input.current===current && current()===true && s.owner===origin && s.bundle===bundle && s.entityId===entityId &&
    t.owner===destination && t.state===state && t.token===token && t.principal===principal &&
    livePeople(access,plan.leases) && checks.every(fn=>fn()) &&
    writes.every(args=>input.grant(...args)===true) && current()===true
  check(valid(),'PART_DENIED')
  return {changes,valid,result}
}

// One pinned workspace per call. The trusted host checks valid() again at
// its storage boundary and never exposes the raw changes to a model.
export function partPlanner() {
  let checks = 0, errors = 0
  return {
    plan(ctx) {
      checks++
      try { return compose(ctx) }
      catch(e) {
        errors++
        const code = e.code==='ADOPTION_STALE'?'PART_STALE':
          ['ADOPTION_DENIED','SHARED_PROFILE_DENIED'].includes(e.code)?'PART_DENIED':
          ['PART_STALE','PART_DENIED','PART_MAPPING','PART_CONFLICT'].includes(e.code)?e.code:'PART_REVIEW'
        throw Object.assign(Error(code),{code})
      }
    },
    report:()=>({checks,errors})
  }
}
