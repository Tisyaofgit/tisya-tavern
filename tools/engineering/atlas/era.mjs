// Trusted archive projection only. This selects a version of the parent,
// not its children, permission, or the accepted message. Never forward a
// dossier, title or snapshot to a module. Revision means bundle.local_revision,
// not journal.revision_by_uid. The caller verifies provenance and ownership.
const text=v=>typeof v==='string'&&!!v.trim()
const ordinal=v=>Number.isSafeInteger(v)&&v>=0
const known=t=>t?.status==='known'&&ordinal(t.ordinal)&&text(t.branch)&&text(t.calendar_ref)

export function selectEra({entry,time,revision,projectArchiveVersion}){
 if(!known(time)||!ordinal(revision)||entry?.kind!=='dossier'||!Array.isArray(entry.versions)||
    !ordinal(entry.observed_revision)||entry.observed_revision<revision||
    !text(entry.archive_id)||entry.identity?.archive_id!==entry.archive_id||
    !text(entry.table_id)||!text(entry.record_id)||entry.identity.identity?.table!==entry.table_id||
    entry.identity.identity.record_id!==entry.record_id||typeof projectArchiveVersion!=='function')return null
 const versions=[],seen=new Set()
 for(const v of entry.versions){
  if(!ordinal(v?.revision))return null
  if(v.revision>revision)continue
  if(!text(v.time?.branch))return null
  if(v.time.branch!==time.branch)continue
  // Dropping an undated change, foreign calendar or duplicate revision
  // could revive a superseded name, including one removed by a tombstone.
  if(!known(v.time)||v.time.calendar_ref!==time.calendar_ref||seen.has(v.revision))return null
  seen.add(v.revision)
  versions.push(v)
 }
 const selected=projectArchiveVersion({...entry,versions},time)
 const row=selected?.snapshot
 if(!row||row.table_id!==entry.table_id||row.record_id!==entry.record_id||
    row.values?.row_uuid!==entry.record_id||row.values.deleted===true)return null
 return selected
}
