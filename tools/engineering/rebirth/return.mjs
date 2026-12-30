// Handbook only. A trusted dispatcher supplies a pinned, reviewed ending,
// a just-forked child and a per-person selection. No model-visible API.
const id = s => typeof s === 'string' && s.trim().length > 0
const requireValid = ok => { if (!ok) throw Error('RETURN_UNVERIFIED') }
const same = (a, b) => ['uid','role','revision','signature','settlement_status']
  .every(k => a[k] === b[k])
const accepted = e => e.role === 'assistant' && e.settlement_status === 'COMMITTED'

// Deliberately narrow. No imported baselines or unsigned history in this trial.
export function verifyFork(source, child, selectedLength) {
  const journal = source.entries
  requireValid(id(source.owner) && id(child.owner) && child.owner !== source.owner &&
    Number.isSafeInteger(source.revision) && source.revision > 0 && source.sealed === true)
  requireValid(Number.isSafeInteger(selectedLength) && selectedLength > 0 &&
    child.entries.length === selectedLength && selectedLength < journal.length &&
    child.entries.every((e,i) => same(e, journal[i])))
  requireValid(accepted(journal.at(-1)) && new Set(journal.map(e => e.uid)).size === journal.length)
  for (const e of journal) {
    requireValid(id(e.uid) && id(e.signature) && Number.isSafeInteger(e.revision) && !e.baseline)
    requireValid((accepted(e) && source.confirmed.has(e.uid)) ||
      (e.role === 'user' && e.settlement_status === 'CONTEXT_ONLY') ||
      (e.role === 'manual' && e.settlement_status === 'COMMITTED'))
  }
  // Ordering uses the journal, including manual entries, never a calendar sort.
  return new Map(journal.map((e,i) => [e.uid, {i, signature:e.signature, accepted:accepted(e)}]))
}

// One private window per explicitly mapped subject. The host, not the
// character or prompt, supplies the evidence index and evaluates permissions.
// current() must check the owner, active prefix, snapshot lease, access,
// person mapping, audience and effective return in the selected history.
export function privatePast({source, child, cut, selection, current, awake, recall}) {
  const index = verifyFork(source, child, cut)
  const {from, to, until, keys, occurrence} = selection
  const limit = index.get(until)
  requireValid(id(occurrence) && id(from) && id(to) && limit?.accepted && limit.i >= cut &&
    Array.isArray(keys) && keys.every(id))
  const scope = Object.freeze({origin:source.owner, revision:source.revision,
    destination:child.owner, from, to, occurrence, until, cut})
  const selected = []
  for (const key of new Set(keys)) {
    const proof = source.evidence.get(key)
    const turn = index.get(proof?.uid)
    requireValid(turn?.accepted && proof.signature === turn.signature &&
      turn.i >= cut && turn.i <= limit.i && proof.owner === scope.origin &&
      proof.revision === scope.revision)
    selected.push({key, order:turn.i})
  }
  selected.sort((a,b) => a.order - b.order)
  let checks = 0, errors = 0
  function read() {
    checks++
    try {
      requireValid(current(scope) === true)
      const memories = []
      for (const {key} of selected) {
        const ready = awake(scope,key)
        requireValid(current(scope) === true)
        if (ready !== true) continue
        // The original book rechecks the subject and each event grant.
        const rows = recall(scope, [key])
        requireValid(current(scope) === true)
        requireValid(Array.isArray(rows) && rows.length <= 1)
        const row = rows[0]
        if (!row || !['participant','witness'].includes(row.kind)) continue
        requireValid(id(row.memory))
        memories.push({kind:row.kind, memory:row.memory})
      }
      requireValid(current(scope) === true)
      return memories
    } catch {
      errors++
      throw Error('RETURN_UNAVAILABLE')
    }
  }
  return Object.freeze({read, report:() => ({checks,errors})})
}

// Input comes from the effective history of this recipient. Undo simply
// changes that history. Reading a memory never appends a recognition.
export function recognitionCount(owner, actor, acknowledgements) {
  requireValid(id(owner) && id(actor))
  return new Set(acknowledgements.filter(x => x.owner === owner && x.actor === actor &&
    x.kind === 'recognized' && x.confirmed === true && id(x.occurrence)).map(x => x.occurrence)).size
}
