// One disposable view over a complete, authorized snapshot of active goods.
// A new snapshot gets a new view. No business row is changed by these reads.
const idOK = x => typeof x === 'string' && x.trim().length > 0
function check(ok, code = 'CONTAINMENT_INVALID') {
  if (!ok) throw Object.assign(Error(code), {code})
}

export function containment(rows) {
  check(Array.isArray(rows))
  const nodes = new Map(), roots = [], order = []
  for (const row of rows) {
    check(row && typeof row === 'object')
    const {id, container, location, holder, owner, box} = row
    check(idOK(id) && !nodes.has(id) && idOK(owner) && typeof box === 'boolean')
    if (container === null) check(idOK(location) && idOK(holder))
    else check(idOK(container) && location === null && holder === null)
    nodes.set(id, {id, container, location, holder, owner, box, children:[]})
  }
  function get(id) {
    const node = nodes.get(id)
    check(node)
    return node
  }
  // Stable traversal regardless of database row order or input selection.
  for (const id of [...nodes.keys()].sort()) {
    const {container} = get(id)
    if (container === null) roots.push(id)
    else {
      const parent = get(container)
      check(parent.box)
      parent.children.push(id)
    }
  }
  // A subtree is a half-open interval in preorder. Exactly one parent per
  // child means any component unreachable from all roots contains a cycle.
  for (const root of roots) {
    const stack = [get(root)]
    while (stack.length) {
      const n = stack.pop()
      if (n.start !== undefined) {
        n.end = order.length
        continue
      }
      n.root = root
      n.start = order.length
      order.push(n.id)
      stack.push(n)
      for (let i = n.children.length-1; i >= 0; --i) stack.push(get(n.children[i]))
    }
  }
  check(order.length === nodes.size, 'CONTAINMENT_CYCLE')

  function locate(id) {
    const {root, owner} = get(id), {location, holder} = get(root)
    return {id, root, location, holder, owner}
  }
  function expand(ids) {
    check(Array.isArray(ids))
    const selected = Array.from(new Set(ids), get).sort((a,b) => a.start-b.start)
    const result = []
    let end = 0
    for (const n of selected) {
      if (n.start < end) continue
      for (let i = n.start; i < n.end; ++i) result.push(order[i])
      end = n.end
    }
    return result
  }
  function checkMove(id, destination) {
    const n = get(id)
    if (destination !== null) {
      const parent = get(destination)
      check(parent.start < n.start || parent.start >= n.end, 'CONTAINMENT_CYCLE')
      check(parent.box)
    }
    return true
  }
  return {locate, expand, checkMove}
}
