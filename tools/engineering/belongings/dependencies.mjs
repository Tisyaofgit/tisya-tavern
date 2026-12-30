// Trusted scheduler only. Immutable snapshots, complete journal patches.
// IDs mark dirty candidates, never a read grant. null retires this index.
const D='T_CHAR_DOSSIER', Q='M_QUANTITIES', L='M_LIST_VALUES', T='M_WORLD_TIME'
const U='M_UNITS', C='M_CALENDAR_RULES', P='T_STATIC_PLACES'
const children=new Set([Q,L,T])
const calendarParts=new Set(['M_CALENDAR_MONTHS','M_CALENDAR_EXCEPTIONS'])
const watched=new Set([...children,...calendarParts,D,U,C,P,'M_UNIT_RATIOS','X_RECORD_META','M_ACCESS_RULES'])
const text=s=>typeof s==='string' && !!s.trim()
const check=ok=>{ if(!ok)throw Error('DEPENDENCY_UNBOUNDED') }
const key=(table,id)=>{check(text(id));return JSON.stringify([table,id])}
const row=(bundle,t,id)=>Object.hasOwn(bundle.state.tables[t]??{},id)?bundle.state.tables[t][id].values:null

function scope(bundle){
  const {journal,state}=bundle
  check(Array.isArray(journal.entries)&&state.tables[D]&&Number.isSafeInteger(bundle.local_revision))
  const keys=['world_ref','session_ref','branch_ref']
  check(keys.every(k=>text(journal.scope[k])&&journal.scope[k]===state.runtime.scope[k]))
  return JSON.stringify(keys.map(k=>journal.scope[k]))
}

export function dossierDependencies(owner,initial,changedSharedDossiers){
  const reverse=new Map(), forward=new Map()
  let previous=initial, domain
  function bind(bundle,id){
    for(const ref of forward.get(id)??[]){
      const parents=reverse.get(ref)
      parents.delete(id)
      if(!parents.size)reverse.delete(ref)
    }
    forward.delete(id)
    const parent=row(bundle,D,id)
    if(!parent)return
    const refs=new Set()
    function add(table,target){
      if(target==null)return
      const ref=key(table,target)
      refs.add(ref)
      if(!reverse.has(ref))reverse.set(ref,new Set())
      reverse.get(ref).add(id)
    }
    add(P,parent.birth_place_ref)
    for(const {key:field,ref:t} of bundle.state.schema[D].fields){
      if(!children.has(t)||parent[field]==null)continue
      for(const childId of [parent[field]].flat()){
        add(t,childId)
        const v=row(bundle,t,childId)
        check(v&&v.owner_table===D&&v.owner_row_uuid===id&&v.owner_field===field)
        if(t===Q){
          add(U,v.unit_ref)
          if(v.unit_ref)add(C,row(bundle,U,v.unit_ref)?.calendar_ref)
        }
        if(t===T)add(C,v.calendar_ref)
      }
    }
    forward.set(id,refs)
  }
  try{
    check(text(owner))
    domain=scope(initial)
    for(const id of Object.keys(initial.state.tables[D]))bind(initial,id)
  }catch{retire()}
  return (currentOwner,next)=>{
    try{
      check(previous&&currentOwner===owner&&scope(next)===domain&&next.local_revision>previous.local_revision)
      const a=previous.journal.entries,b=next.journal.entries
      let i=0
      while(i<a.length&&i<b.length&&a[i].uid===b[i].uid&&a[i].signature===b[i].signature){
        check(text(a[i].uid)&&text(a[i].signature)&&a[i].revision===b[i].revision)
        i++
      }
      check(i<a.length||i<b.length)
      const dirty=changedSharedDossiers(previous,next,i)
      check(dirty instanceof Set)
      const touch=(t,id)=>{for(const parent of reverse.get(key(t,id))??[])dirty.add(parent)}
      for(const entry of [...a.slice(i),...b.slice(i)]){
        check(text(entry.uid)&&text(entry.signature))
        const patches=entry.pre_turn_snapshot?.inverse_patch
        check(Array.isArray(patches))
        for(const {path} of patches){
          check(Array.isArray(path)&&path.length)
          const [root,t,id]=path
          if(root==='tables'||root==='schema')check(text(t))
          if(!watched.has(t))continue
          check(root!=='schema')
          if(root!=='tables'||t===D)continue
          check(text(id))
          // Conversion and visibility changes may affect indirect dependants.
          if(t==='M_UNIT_RATIOS')return retire()
          touch(t,id)
          for(const side of [previous,next]){
            const v=row(side,t,id)
            if(!v)continue
            // Native calendar formulae may use calendar_id instead of row_uuid.
            if(t===C&&v.calendar_id!=null)touch(C,v.calendar_id)
            if(calendarParts.has(t))touch(C,v.calendar_ref)
            if(t==='X_RECORD_META'||t==='M_ACCESS_RULES'){
              const table=v.table_id??v.owner_table??v.owner_form
              check(text(table)&&!watched.has(table))
            }
            if(children.has(t)){
              check(text(v.owner_table))
              if(v.owner_table!==D)continue
              const p=row(side,D,v.owner_row_uuid)
              // A retained, unselected historical child is not active.
              check(p&&text(v.owner_field)&&Object.hasOwn(p,v.owner_field))
              if([p[v.owner_field]].flat().includes(id))dirty.add(v.owner_row_uuid)
            }
          }
        }
      }
      for(const id of dirty)bind(next,id)
      previous=next
      return dirty
    }catch{return retire()}
  }
  function retire(){
    previous=null
    reverse.clear()
    forward.clear()
    return null
  }
}
