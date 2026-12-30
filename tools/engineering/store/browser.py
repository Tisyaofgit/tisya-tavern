"""Offline two-page STORE probe. Pass a product checkout and optionally set CHROMIUM."""
import json
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

# The reader uses a real origin-scoped IndexedDB, not a supplied IDB stub.
# The tiny writer, its notification and the resume event are test fixtures.
SETUP = r"""async () => {
  const {openDatabase,transact}=await import('/idb-framework.mjs')
  const {createWorkspace}=await import('/workspace.mjs')
  const db=await openDatabase({indexedDB,name:'store-probe',version:1,
    schema:d=>d.createObjectStore('chats')})
  const ctl=new AbortController()
  const channel=new BroadcastChannel('store-probe')
  const io={transactions:0,heads:0,keys:0,cells:0,bundles:0}
  let messages=0,resumes=0,off=0,hold
  // Count the actual request methods issued by this page's read adapter.
  const count=(s,method,key)=>{
    const r=s[method](key)
    io[method==='getKey'?'keys':key==='head'?'heads':key==='owner'?'bundles':'cells']++
    return r
  }
  async function load(keys){
    const {stamp,owner,rows}=await transact(db,'chats','readonly',(s,set)=>{
      io.transactions++
      set({stamp:count(s,'get','head'),owner:count(s,'getKey','owner'),
        rows:keys.map(k=>count(s,'get','cell:'+k))})
    })
    const head=stamp.result
    if(!head||owner.result!=='owner')throw Error('unavailable')
    const values={}
    for(const [i,key] of keys.entries()){
      const row=rows[i].result
      if(row&&row.token===head.token)values[key]=row.value
    }
    if(hold){hold.started.resolve();await hold.gate.promise}
    return {...head,values}
  }
  const w=createWorkspace({
    signal:ctl.signal,load,allowed:key=>['name','age'].includes(key),
    subscribe(invalidate){
      const changed=()=>{messages++;invalidate()}
      const resume=()=>{resumes++;invalidate()}
      channel.addEventListener('message',changed)
      // Bring-to-front does not reliably trigger pageshow in headless Chromium.
      // Listen only to a persisted pageshow, synthesized explicitly in this test.
      const restored=event=>{if(event.persisted)resume()}
      window.addEventListener('pageshow',restored)
      return ()=>{
        channel.removeEventListener('message',changed)
        window.removeEventListener('pageshow',restored)
        off++
      }
    }
  })
  async function save({revision,notify}){
    const token=crypto.randomUUID()
    await transact(db,'chats','readwrite',s=>{
      s.put({revision,token},'head')
      s.put({revision,onlyInside:'private-marker'},'owner')
      s.put({token,value:'sample-'+revision},'cell:name')
      s.put({token,value:revision-1},'cell:age')
    })
    w.invalidate() // BroadcastChannel does not echo to its sender.
    if(notify)channel.postMessage('changed')
  }
  const read=()=>Promise.all([w.read(['name']),w.read(['age','name']),w.read(['name'])])
  window.probe={
    save,read,
    report:()=>({io,messages,resumes,off}),
    resume:()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})),
    async damaged(key){
      await transact(db,'chats','readwrite',s=>s.delete(key))
      w.invalidate()
      return Promise.all([w.read(['name']),w.read(['age','name'])].map(p=>p.catch(e=>e.code)))
    },
    async late(){
      w.invalidate()
      hold={started:Promise.withResolvers(),gate:Promise.withResolvers()}
      const result=w.read(['name']).then(()=>'unexpected',e=>e.code)
      await hold.started.promise
      ctl.abort()
      hold.gate.resolve()
      return result
    },
    async close(){
      await w.dispose()
      channel.close()
      db.close()
      return off
    }
  }
}"""


def run(browser, root):
    origin = 'https://store.test/'
    files = {
        origin: ('text/html', '<meta charset="utf-8"><link rel="icon" href="data:,">'),
        origin + 'idb-framework.mjs': ('text/javascript', (root / 'engine/idb-framework.mjs').read_text()),
        origin + 'workspace.mjs': ('text/javascript', Path(__file__).with_name('workspace.mjs').read_text())
    }
    errors = []

    def route(request):
        if request.request.url not in files:
            errors.append('unexpected request')
            return request.abort()
        mime, body = files[request.request.url]
        request.fulfill(content_type=mime, body=body)

    def check(page, revision, batches):
        replies = page.evaluate('probe.read()')
        title = {'revision': revision, 'values': {'name': 'sample-' + str(revision)}}
        both = {'revision': revision, 'values': {**title['values'], 'age': revision - 1}}
        assert replies == [title, both, title]
        io = page.evaluate('probe.report().io')
        assert io == dict(transactions=batches, heads=batches, keys=batches,
                          cells=2 * batches, bundles=0), io
        return io

    context = browser.new_context(service_workers='block')
    try:
        context.route('**/*', route)
        a, b = context.new_page(), context.new_page()
        for page in [a, b]:
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(origin)
            page.evaluate(SETUP)
        b.evaluate('probe.save({revision:1,notify:false})')
        first = check(a, 1, 1)
        check(a, 1, 1)
        check(b, 1, 1)
        b.evaluate('probe.save({revision:2,notify:true})')
        a.wait_for_function('probe.report().messages===1', timeout=5000)
        check(a, 2, 2)
        check(b, 2, 2)
        b.evaluate('probe.save({revision:3,notify:false})')
        check(b, 3, 3)
        check(a, 2, 2)  # No notification: the earlier snapshot is still served.
        a.evaluate('probe.resume()')
        check(a, 3, 3)
        late = a.evaluate('probe.late()')
        assert late == 'STORE_STALE', late
        missing = b.evaluate("probe.damaged('cell:age')")
        assert missing == [{'revision': 3, 'values': {'name': 'sample-3'}}, 'STORE_UNAVAILABLE']
        orphan = b.evaluate("probe.damaged('owner')")
        assert orphan == ['STORE_UNAVAILABLE'] * 2
        closed = [p.evaluate('probe.close()') for p in [a, b]]
        assert closed == [1, 1], closed
        ra, rb = [p.evaluate('probe.report()') for p in [a, b]]
        assert ra['messages'] == ra['resumes'] == 1
        assert ra['io'] == dict(transactions=4, heads=4, keys=4, cells=7, bundles=0)
        assert rb['io'] == dict(transactions=5, heads=5, keys=5, cells=10, bundles=0)
        assert not errors, errors
        return dict(chromium=browser.version, first=first, warmRequests=0, pageA=ra,
                    pageB=rb, missedSnapshot=2, afterSyntheticResume=3, lateRejected=True,
                    missingIsolated=True, orphanRejected=True)
    finally:
        context.close()


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run this check with Python assertions enabled')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
        try:
            print(json.dumps(run(browser, Path(sys.argv[1]).resolve())))
        finally:
            browser.close()
