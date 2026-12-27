import {createActionEntries} from '../engine/action-entries.mjs'
import test from 'node:test'
import {IDBFactory} from 'fake-indexeddb'
import {indexedStorage} from '../engine/controller.mjs'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {objectArchiveIdentity} from '../engine/object-archive.mjs'
import {bindStateLinkage,stateLinkageDataReader} from '../engine/state-linkage.mjs'
import {safeDataInspection} from '../inspection-report.js'
import {createMatrixHost} from '../engine/host.mjs'
import {baseline} from '../engine/config.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}

const I='T_STATIC_ITEMS_SKILLS',H='T_DYN_HOLDINGS_INVENTORY',D='T_CHAR_DOSSIER',S='T_CHAR_SKILLS'
const world={world_ref:'room',session_ref:'trip',branch_ref:'main'}
const ids=['gate','first','second']
const seed=[[I,'pass',{name:'Pass'}],[I,'tool',{name:'Practice',category:'技艺'}],
 [H,'h',{item_ref:'pass',instance_name:'Pass copy',charges:2}],...ids.slice(1).flatMap((id,i)=>[
 [D,id,{name:'Member '+i}],[S,id,{char_ref:id,asset_ref:'tool',proficiency:9}]])]
function initial(){
 const e=new Runtime()
 e.data.runtime.scope={...world}
 const t=(key,type='TEXT',ref)=>({key,label:key,type,ref})
 e.registerTable(I,[t('name'),t('category')]);e.registerTable(D,[t('name')])
 e.registerTable(H,[t('item_ref','REF',I),t('instance_name'),t('charges','INTEGER')])
 e.registerTable(S,[t('char_ref','REF',D),t('asset_ref','REF',I),t('proficiency','NUMBER')])
 for(const [table,id,v] of seed)e.newRecord(table,v,id)
 return e
}
const values=state=>[state.tables[H].h.values.charges,...ids.slice(1).map(id=>state.tables[S][id].values.proficiency)]
function fixture(e=initial()){
 const options={fail:false,lost:false,reads:0,writes:0}
 const database={read:async()=>({state:structuredClone(e.data),revision:e.data.runtime.revision,contextKey:'trip'}),
  async commit(p,{assertCurrent,settle}){
   options.before?.();assertCurrent();options.writes++
   const receipt=e.transaction(p.operationId,p,()=>{
    const ruling=settle?.(e)
    assert.equal(p.expectedRevision,e.data.runtime.revision)
    for(const c of p.changes)for(const [k,v]of Object.entries(c.values)){
     e.set([c.tableId,c.recordId,k,[]],v)
     if(options.fail&&c.recordId==='second')throw Error('PRIVATE_WRITE')
    }
    return {source:p.source,...(ruling?{ruling}:{})}
   })
   if(receipt.status==='FAILED'||options.lost)throw Error('PRIVATE_ACK')
   return {receipt}
  }}
 const facts={flags:{read:true,signed:true},stat:{count:2},tag:{'place.valid':3},pole:{通透:60}}
 const grant={allowed:true,adopt:true,clearance:1,revoked:false,facts}
 const members=ids.map((key,i)=>{
  const object=i?{table:D,record:key}:{table:I,record:'pass'}
  const scope={...world,scenario:'practice',instance:key,archive:objectArchiveIdentity(e.data,object.table,object.record).archive_id}
  const cases=[{value:'low',min:0,below:i?10:2},{value:'high',min:i?10:2}]
  const domain={key:'level',owner:'archive',values:['low','high'],level:1,visible:{flag:'read'},adopt:{flag:'signed'},
   binding:{table:i?S:H,record:i?key:'h',field:i?'proficiency':'charges',cases}}
  const graph={domain:'level',start:'high',nodes:[{id:'high',value:'high',next:['low','high'],ongoing:true},
   {id:'low',value:'low',next:['high','low'],ongoing:true}]}
  const effects=[{key:'use_'+key,line:'fee',target:'gate',kind:'cost',value:1}]
  if(i)effects.push({key:'earn',line:'earn_'+key,target:key,kind:'gain',value:1})
  const when={all:[{flag:'signed'},{stat:'count',min:2},{tag:'place.valid',min:3},{pole:'通透',min:60}]}
  const rules=domain.values.map(from=>({key:from,from,to:i?'high':'low',on:'done',when,priority:1,level:1,effects:effects.map(x=>x.key)}))
  return {object,scope,key,domain,graph,events:['done'],registry:{stats:['count']},rules,effects,limit:100}
 })
 const frame=(key,db)=>({node:values(db.state)[ids.indexOf(key)]>=(key==='gate'?2:10)?'high':'low',
  actor:key,epoch:'v1',purpose:'test',now:2})
 const cfg={database,members,frame,access:(_,q)=>({...q,...grant})}
 const event={...world,source:'PRIVATE_SOURCE',version:'one',from:1,until:3,witnesses:ids.map(key=>({key,kind:'done',sender:key}))}
 const start=()=>bindStateLinkage(cfg)
 const commit=async(ev=event)=>{const x=start();return x.commit(ev,(await x.preview(ev)).token)}
 return {e,cfg,options,facts,grant,event,start,commit,now:()=>values(e.data)}
}
test('five claims on three original records settle once irrespective of arrival order',async()=>{
 const a=fixture(),link=a.start(),ev=a.event,p=await link.preview(ev)
 assert.equal(p.status,'ready')
 assert.deepEqual([p.members,p.claims,p.lines],[3,5,3])
 ev.witnesses.reverse();ev.witnesses.push(ev.witnesses[0])
 assert.deepEqual(await link.preview(ev),p)
 assert.deepEqual(a.now(),[2,9,9])
 assert.equal((await link.commit(ev,p.token)).status,'committed')
 assert.deepEqual(a.now(),[1,10,10])
 assert.equal(Object.keys(a.e.data.runtime.receipts).length,1)
 assert.equal((await link.commit(ev,p.token)).status,'replay')
 assert.equal((await fixture(new Runtime(a.e.data)).commit()).status,'replay')
 assert.equal(a.options.writes,1)
})
test('lost response, changed terms and a genuinely separate occurrence',async()=>{
 const a=fixture();a.options.lost=true
 assert.equal((await a.commit()).status,'replay')
 assert.equal((await a.commit({...a.event,version:'CANARY'})).status,'conflict')
 a.cfg.members[1].effects[0].value=2
 assert.equal((await a.commit()).status,'conflict')
 a.cfg.members[1].effects[0].value=1;a.options.lost=false
 assert.equal((await a.commit({...a.event,source:'new'})).status,'committed')
 assert.deepEqual(a.now(),[0,11,11])
 assert.equal((await a.commit({...a.event,source:'none'})).status,'blocked')
 assert.equal(a.options.writes,2)
})
test('failure on the last write undoes the entire group and allows a fresh retry of the same source',async()=>{
 const a=fixture();a.options.fail=true
 assert.equal((await a.commit()).status,'failed')
 assert.deepEqual(a.now(),[2,9,9]);assert.deepEqual(a.e.data.runtime.receipts,{})
 assert.equal(a.e.data.runtime.revision,0);a.options.fail=false
 assert.equal((await a.commit()).status,'committed')
 assert.deepEqual(a.now(),[1,10,10])
})
test('permissions and all condition-engine operands remain mandatory, including at final save',async()=>{
 for(const apply of [a=>delete a.facts.flags.signed,a=>a.facts.stat.count=1,a=>a.facts.tag['place.valid']=2,
  a=>a.facts.pole.通透=59,a=>a.grant.adopt=false,a=>a.grant.revoked=true,a=>a.grant.clearance=0,
  a=>a.event.until=2,a=>a.e.record(S,'first').states.proficiency='unknown',a=>a.e.record(H,'h').values.holding_end='past']){
  const a=fixture();apply(a)
  assert.equal((await a.commit()).status,'blocked')
  assert.equal(a.options.writes,0)
 }
 const a=fixture();a.options.before=()=>a.grant.revoked=true
 assert.equal((await a.commit()).status,'stale')
 assert.deepEqual(a.now(),[2,9,9])
})
test('same line with another amount, direction or destination never settles by majority',async()=>{
 for(const change of [{value:2},{target:'first'},{kind:'gain'}]){
  const a=fixture();Object.assign(a.cfg.members[1].effects[0],change)
  assert.equal((await a.commit()).status,'conflict')
  assert.equal(a.options.writes,0)
 }
})
test('equal but separately authorized entitlements both count, unapproved extras cannot piggyback',async()=>{
 const a=fixture(),m=a.cfg.members[1],extra={...m.effects[1],line:'separate',key:'separate'}
 m.effects.push(extra);m.rules.forEach(r=>r.effects.push(extra.key))
 assert.equal((await a.commit()).status,'committed')
 assert.deepEqual(a.now(),[1,11,10])
 const b=fixture();b.cfg.members[2].effects[0].line='another'
 assert.equal((await b.commit()).status,'blocked')
})
test('invalid witnesses, wrong scope, missing signatures, ties and after-state mismatches are inert',async()=>{
 const a=fixture(),event=a.event,link=a.start()
 for(const [patch,status] of [[{world_ref:'other'},'invalid'],[{amount:99},'invalid'],[{witnesses:event.witnesses.slice(1)},'blocked'],
  [{witnesses:[...event.witnesses,{...event.witnesses[0],sender:'other'}]},'conflict']])
  assert.equal((await link.preview({...event,...patch})).status,status)
 const r=a.cfg.members[1].rules[0]
 r.to='low';assert.equal((await a.commit()).status,'conflict')
 a.cfg.members[1].rules.push({...r,key:'tie'})
 assert.equal((await a.commit()).status,'ambiguous')
 assert.equal(a.options.writes,0)
})
test('no over-credit, unverified ledger, derived write or stale quote is accepted',async()=>{
 const a=fixture();a.cfg.members[2].limit=9;assert.equal((await a.commit()).status,'blocked')
 a.cfg.members[2].limit=11
 const link=a.start(),p=await link.preview(a.event)
 a.e.data.runtime.revision++;assert.equal((await link.commit(a.event,p.token)).status,'stale')
 a.e.record(S,'second').states.proficiency='derived';assert.equal((await a.commit()).status,'blocked')
 delete a.e.data.runtime.receipts;assert.equal((await a.commit()).status,'unavailable')
 assert.equal(a.options.writes,0)
})
test('linkage diagnostics export only counts and fixed codes',async()=>{
 const a=fixture(),p=await a.start().preview(a.event)
 for(const [x,stage]of [[p,'available'],[null,'empty'],[{status:'timeout'},'timeout'],[{status:'unavailable'},'unavailable'],[{status:'PRIVATE_SOURCE'},'error']]){
  const d=await stateLinkageDataReader(()=>x)(),out=safeDataInspection(d).stateLinkage
  assert.equal(out.stage,stage);assert(!JSON.stringify(out).includes('PRIVATE_SOURCE'))
  if(x===p){assert.equal(out.merged,2);assert(!('token'in out))}
 }
})
async function seededHost(){
 const disk=new Map(),ctx={chatId:'trip',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}}
 const storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v)),
  commit:async(k,r,v)=>{if((disk.get(k)?.local_revision??0)!==r)return false;disk.set(k,structuredClone(v));return true}}
 const launch=(store=storage)=>createMatrixHost({manualReview:true,getContext:()=>ctx,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>catalog,storage:store,persistSettings:async()=>true,persistMetadata:async()=>true})
 const h=launch()
 await h.ensureBound({syncArchive:false})
 // This synthetic save has an explicitly selected world.
 for(const bundle of disk.values()){
  Object.assign(bundle.state.runtime.scope,world)
  Object.assign(bundle.journal.scope,world)
 }
 const host=launch()
 await host.ensureBound({syncArchive:false})
 const base=await host.readDatabase()
 const initial=await host.commitDatabase({operationId:'seed',expectedRevision:base.revision,contextKey:base.contextKey,
  changes:seed.map(([tableId,recordId,values])=>({tableId,recordId,values}))})
 return {host,initial,launch,ctx,disk,storage}
}
test('Matrix host serializes two confirmations, reopens with the same receipt, and rejects a competing revision',async()=>{
 const {host,initial,launch}=await seededHost()
 // The R01 host adapter projects only this actor's named variable.
 const area={...world,archive:objectArchiveIdentity(initial.state,I,'pass').archive_id,scenario:'practice',instance:'gate'}
 const vars=h=>h.openArchiveVariables({scope:area,object:{table:I,record:'pass'},
  variables:[{key:'remaining',record:'h',parameter:'param.t_dyn_holdings_inventory.charges',read:{flag:'read'}}],
  frame:()=>({...area,actor:'gate',purpose:'practice',epoch:'a',now:1}),
  access:(key,f)=>({...f,key,allowed:true,revoked:false,flags:{read:true}})})
 const page=vars(host)
 assert.equal((await page.read('remaining'))[0]?.value,2)
 assert.equal(host.archiveVariableReport().visible,1)
 const a=fixture(new Runtime(initial.state))
 const connect=h=>bindStateLinkage({...a.cfg,database:{read:h.readDatabase,commit:h.commitDatabase}})
 const x=connect(host),y=connect(host)
 const p=await x.preview(a.event)
 assert.equal(p.status,'ready')
 const results=await Promise.all([x.commit(a.event,p.token),y.commit(a.event,p.token)])
 assert.deepEqual(results.map(r=>r.status).sort(),['committed','replay'])
 const h2=launch();await h2.ensureBound({syncArchive:false})
 const db=await h2.readDatabase()
 assert.deepEqual(values(db.state),[1,10,10])
 assert.equal((await page.read())[0].value,1)
 assert.equal((await vars(h2).read())[0].value,1)
 page.close();assert.deepEqual(await page.read(),[])
 assert.equal(host.archiveVariableReport().stage,'empty')
 assert.equal(db.revision,initial.revision+1)
 assert.equal((await connect(h2).commit(a.event,p.token)).status,'replay')
 const e1={...a.event,source:'next-a'},e2={...a.event,source:'next-b'}
 const p1=await x.preview(e1),p2=await y.preview(e2)
 const next=await Promise.all([x.commit(e1,p1.token),y.commit(e2,p2.token)])
 assert.deepEqual(next.map(r=>r.status).sort(),['committed','stale'])
 assert.deepEqual(values((await host.readDatabase()).state),[0,11,11])
})
test('a changed common ceiling must also admit the final aggregate; no partial use of old bounds',async()=>{
 const a=fixture()
 a.e.declareField(I,{key:'max_durability',type:'NUMBER'})
 a.e.declareField(H,{key:'durability',type:'NUMBER'})
 a.e.set([I,'pass','max_durability',[]],11);a.e.set([H,'h','durability',[]],10)
 const [gate,wear]=a.cfg.members
 gate.domain.binding={field:'max_durability',cases:[{value:'low',below:11},{value:'high',min:11}]}
 wear.object=gate.object;wear.scope.archive=gate.scope.archive
 wear.domain.binding={table:H,record:'h',field:'durability',cases:[{value:'low',below:11},{value:'high',min:11}]}
 assert.equal((await a.commit()).status,'conflict')
 assert.equal(a.options.writes,0)
})
test('shared debits must fit before rewards, including when they would cancel out',async()=>{
 const a=fixture(),gate=a.cfg.members[0]
 gate.effects.push({key:'credit',target:'gate',line:'refund',kind:'gain',value:1})
 gate.rules.forEach(r=>r.effects.unshift('credit'))
 a.e.set([H,'h','charges',[]],0)
 assert.equal((await a.commit()).status,'blocked')
 assert.equal(a.options.writes,0)
})

function contentFixture(){
 const a=fixture(),m=a.cfg.members[0],base=a.cfg.frame
 const editor={actor:'gate',purpose:'test',now:2,epoch:'current',stamp:'one',clearance:2,adopt:true}
 const flags={read:true,signed:true,desk:true,near:true,confirm:true,history:true}
 const clauses=[{flag:'desk'},{tag:'place.valid',min:3},{pole:'通透',min:60}]
 const part=(key,kind,flag)=>({key,kind,level:2,from:2,until:5,when:{all:[...clauses,{flag}]},text:'CANARY_'+key})
 m.domain.contents=[
  {key:'notice',kind:'text',from:1,until:7,level:0,when:{flag:'read'},text:'Welcome'},
  part('detail','text','near'),{...part('redeem','action','confirm'),values:['high','low']},part('paid','receipt','history')]
 a.cfg.frame=(key,db)=>({...base(key,db),now:editor.now,actor:key==='gate'?editor.actor:key,purpose:editor.purpose,epoch:editor.epoch})
 a.cfg.content={member:'gate',stamp:()=>editor.stamp,access:(key,value,version,f)=>({...f,key,value,version,
  allowed:f.purpose==='test',revoked:false,clearance:editor.clearance,adopt:editor.adopt,
  flags:{...flags,desk:flags.desk&&f.actor==='gate'},tag:a.facts.tag,pole:a.facts.pole})}
 a.event.until=8
 const link=a.start(),show=()=>link.readContent(a.event),keys=async()=> (await show()).items.map(x=>x.key)
 return {...a,editor,flags,m,link,show,keys}
}
test('S06 exact windows, authority, tags and unknown poles retract only dependent fragments',async()=>{
 const {editor,keys,flags,facts,show,options}=contentFixture()
 const all=['notice','detail','redeem'],one=['notice']
 for(const [time,want]of [[0,[]],[1,one],[2,all],[4,all],[5,one],[7,[]],[2,all]]){
  editor.now=time;assert.deepEqual(await keys(),want)
 }
 flags.near=false;assert.deepEqual(await keys(),['notice','redeem']);flags.near=true
 flags.confirm=false;assert.deepEqual(await keys(),['notice','detail']);flags.confirm=true
 editor.adopt=false;assert.deepEqual(await keys(),['notice','detail']);editor.adopt=true
 editor.clearance=1;assert.deepEqual(await keys(),one);editor.clearance=2
 editor.actor='visitor';assert.deepEqual(await show(),{items:[{key:'notice',kind:'text',text:'Welcome'}]})
 editor.actor='gate';facts.tag['place.valid']=2;assert.deepEqual(await keys(),one)
 facts.tag['place.valid']=3;delete facts.pole.通透;assert.deepEqual(await keys(),one)
 facts.pole.通透=60;assert.deepEqual(await keys(),all)
 editor.purpose='relay';assert.deepEqual(await keys(),[])
 assert.equal(options.writes,0)
})
test('S06 revocation before click or just before save invalidates the offer without changing the original records',async()=>{
 const {link,show,event,flags,options,now,editor}=contentFixture()
 const original=await show();assert(original.token)
 flags.confirm=false
 assert.equal((await link.commit(event,original.token)).status,'blocked')
 flags.confirm=true;editor.stamp='after-regrant'
 assert.equal((await link.commit(event,original.token)).status,'stale')
 const fresh=await show()
 options.before=()=>flags.near=flags.confirm=false
 assert.equal((await link.commit(event,fresh.token)).status,'stale')
 assert.deepEqual(now(),[2,9,9]);assert.equal(options.writes,0)
})
test('S06 content reopens with current wording and its original receipt, never another credit',async()=>{
 const {m,link,event,flags,editor,show,start,now,options}=contentFixture()
 const p=await show();assert.equal((await link.commit(event,p.token)).status,'committed')
 assert.deepEqual((await show()).items.map(x=>x.key),['notice','detail','paid'])
 flags.desk=false
 assert.deepEqual((await show()).items.map(x=>x.key),['notice'])
 assert.equal((await link.commit(event,p.token)).status,'blocked')
 flags.desk=true;editor.stamp='updated';m.domain.contents[1].text='Current edition'
 const fresh=start(),display=await fresh.readContent(event)
 assert(!display.token);assert(!JSON.stringify(display).includes('CANARY_detail'))
 assert.equal(display.items[1].text,'Current edition');assert.equal(display.items[2].key,'paid')
 assert.equal((await fresh.commit(event,p.token)).status,'replay')
 flags.history=false;assert.deepEqual((await fresh.readContent(event)).items.map(x=>x.key),['notice','detail'])
 assert.equal(options.writes,1);assert.deepEqual(now(),[1,10,10])
 const next={...event,source:'separate'}
 const offer=await fresh.readContent(next)
 assert.equal((await fresh.commit(next,offer.token)).status,'committed')
 assert.deepEqual(now(),[0,11,11])
 assert(!(await fresh.readContent({...event,source:'empty'})).token)
})
test('S06 out-of-order delivery, invalidation, and time changes while reading leave no stale text or token',async()=>{
 const {cfg,event,link,editor,show}=contentFixture()
 const {read}=cfg.database,late=()=>{let release;cfg.database.read=()=>new Promise(r=>release=()=>r(read()));return ()=>release()}
 const screen=[],paint=x=>screen.push(x)
 const old=await show()
 let release=late(),pending=link.readContent(event,paint)
 assert.deepEqual(screen.at(-1),{items:[]})
 editor.actor='guest';editor.stamp='changed';cfg.database.read=read
 await link.readContent(event,paint)
 const count=screen.length;release()
 assert.deepEqual(await pending,{items:[]});assert.equal(screen.length,count);assert(!JSON.stringify(screen).includes('CANARY'))
 editor.actor='gate';release=late();pending=link.readContent(event,paint);editor.stamp='later';release()
 assert.deepEqual(await pending,{items:[]})
 release=late();pending=link.readContent(event,paint);link.invalidate(paint);release()
 assert.deepEqual(await pending,{items:[]});assert.deepEqual(screen.at(-1),{items:[]})
 cfg.database.read=read;editor.stamp='one'
 assert.equal((await link.commit(event,old.token)).status,'stale')
})
test('S06 no ledger, no witnesses, conflicting evidence and failed writes do not masquerade as collection',async()=>{
 const {link,event,show,keys,options,e}=contentFixture()
 const p=await show()
 options.fail=true;assert.equal((await link.commit(event,p.token)).status,'failed')
 assert.deepEqual(await keys(),['notice','detail','redeem'])
 options.fail=false
 const reduced=await link.readContent({...event,witnesses:event.witnesses.slice(1)})
 assert.deepEqual(reduced.items.map(x=>x.key),['notice','detail']);assert(!reduced.token)
 options.lost=true;assert.equal((await link.commit(event,(await show()).token)).status,'replay')
 assert.deepEqual(await keys(),['notice','detail','paid'])
 const conflict=await link.readContent({...event,version:'altered'})
 assert.deepEqual(conflict.items.map(x=>x.key),['notice','detail'])
 delete e.data.runtime.receipts;assert.deepEqual(await keys(),['notice','detail'])
 e.data.runtime.scope.branch_ref='elsewhere';assert.deepEqual(await keys(),[])
})
test('S06 invalid definitions and simultaneous candidate labels cannot silently select an action',async()=>{
 const {start,m,event}=contentFixture(),old=m.domain.contents
 for(const patch of [{key:'notice'},{level:-1},{from:5},{values:['absent']},{kind:'code'},{text:' '},{write:true}]){
  m.domain.contents=[old[0],{...old[2],...patch}]
  assert.throws(start,{code:'STATE_DOMAIN_RULE'})
 }
 m.domain.contents=[...old,{...old[2],key:'other'}]
 const x=start()
 assert.equal((await x.preview(event)).status,'ambiguous')
 assert.deepEqual((await x.readContent(event)).items.map(x=>x.key),['notice','detail'])
})
test('S06 a read started during a save cannot restore the spent offer after the owner committed',async()=>{
 const {show,cfg,link,event,keys}=contentFixture()
 const p=await show(),{read,commit}=cfg.database
 let pending,release
 const updates=[]
 cfg.database.commit=async(...args)=>{
  const snapshot=await read()
  cfg.database.read=()=>new Promise(r=>release=()=>r(snapshot))
  pending=link.readContent(event,x=>updates.push(x))
  cfg.database.read=read
  return commit(...args)
 }
 assert.equal((await link.commit(event,p.token)).status,'committed')
 release();assert.deepEqual(await pending,{items:[]})
 assert.deepEqual(updates,[{items:[]}]);assert.deepEqual(await keys(),['notice','detail','paid'])
})
test('S06 lost acknowledgments cannot disclose old receipts after permission to read them is withdrawn',async()=>{
 const {show,flags,options,link,event,now,keys}=contentFixture()
 const p=await show()
 options.lost=true;options.before=()=>flags.history=false
 assert.equal((await link.commit(event,p.token)).status,'blocked')
 assert.deepEqual(now(),[1,10,10])
 assert.deepEqual(await keys(),['notice','detail'])
 flags.history=true;assert.deepEqual(await keys(),['notice','detail','paid'])
 assert.equal(options.writes,1)
})
test('S06 simultaneous submits cannot bypass receipt visibility on a database replay',async()=>{
 const {cfg,show,flags,link,event,now,keys}=contentFixture()
 const p=await show()
 const commit=cfg.database.commit
 cfg.database.commit=async(...args)=>{
  const saved=await commit(...args)
  // The host exposes a replay as a flattened committed receipt.
  if(saved.receipt.status==='REPLAY'){
   flags.history=false
   return {receipt:{...saved.receipt.receipt,replayed:true}}
  }
  return saved
 }
 const pair=await Promise.all([link.commit(event,p.token),link.commit(event,p.token)])
 assert.deepEqual(pair.map(x=>x.status).sort(),['blocked','committed'])
 assert.deepEqual(now(),[1,10,10]);assert.deepEqual(await keys(),['notice','detail'])
 flags.history=true;assert.deepEqual(await keys(),['notice','detail','paid'])
})
test('R01 even a compatible numeric definition cannot pay an instance cost',async()=>{
 const a=fixture(),gate=a.cfg.members[0]
 a.e.declareField(I,{key:'base_value',type:'NUMBER'})
 a.e.set([I,'pass','base_value',[]],2)
 gate.domain.binding={field:'base_value',cases:gate.domain.binding.cases}
 assert.equal((await a.commit()).status,'blocked')
 assert.equal(a.e.data.tables[I].pass.values.base_value,2)
 assert.equal(a.options.writes,0)
})
test('R01 settlement respects read-only catalog policy and a changed definition before save',async()=>{
 const a=fixture()
 const params=catalog.parameter_definitions.filter(x=>['charges','proficiency'].includes(x.current_field_ref?.field_key)&&
  [H,S].includes(x.current_field_ref.table_id))
 const bindings=catalog.parameter_bindings.filter(b=>params.some(p=>p.parameter_key===b.parameter_key))
 assert.equal(params.length,2)
 const meta=a.e.data.definition_meta=structuredClone({parameter_definitions:params,parameter_bindings:bindings})
 const link=a.start(),p=await link.preview(a.event)
 assert.equal(p.status,'ready')
 meta.parameter_definitions[0].effective_read_only=true
 assert.equal((await link.commit(a.event,p.token)).status,'blocked')
 assert.equal((await a.commit()).status,'blocked')
 assert.deepEqual(a.now(),[2,9,9]);assert.equal(a.options.writes,0)
})

const channels=['story','map','inventory','quest']
const args={target:'h',times:1}
function entryFixture(a=fixture()){
 const f={...world,actor:'PRIVATE_ACTOR',epoch:'v1',now:2,purpose:'training'}
 const flags={request:true,approve:true,history:true}
 const entries=channels.map(key=>({key,propose:{flag:'request'},
  confirm:{all:[{flag:'approve'},{pole:'通透',min:60}]},inspect:{flag:'history'}}))
 const opts={context:'PRIVATE_CONTEXT',denied:null}
 const cfg={linkage:a.cfg,action:'done',subject:'gate',entries,frame:()=>f,event:()=>a.event,
  access:q=>({...q,allowed:q.key!==opts.denied,revoked:false,flags,pole:a.facts.pole})}
 const api=createActionEntries(a.cfg.database,()=>opts.context)
 const open=()=>api.open(cfg)
 const all=open(),views=channels.map(all.at)
 const pay=async(view=views[0])=>view.confirm(await view.preview(args))
 return {...a,f,flags,opts,cfg,api,open,all,views,pay}
}
test('R02 four distinct entry points route one source without creating an entry-specific receipt',async()=>{
 const a=entryFixture(),[story,map,bag,quest]=a.views
 assert.equal((await quest.receipt()).status,'empty')
 const p=await story.preview(args)
 assert.deepEqual(p,{status:'ready'})
 assert.equal((await map.confirm(p)).status,'stale')
 assert.equal((await story.confirm(structuredClone(p))).status,'stale')
 assert.equal((await story.confirm({...p,token:'forged'})).status,'stale')
 assert.deepEqual(a.now(),[2,9,9]);assert.equal(a.options.writes,0)
 assert.equal((await story.confirm(p)).status,'committed')
 assert.equal((await map.preview(args)).status,'replay')
 assert.equal((await bag.receipt()).status,'replay')
 assert.equal((await quest.receipt()).status,'replay')
 assert.equal((await a.start().preview(a.event)).status,'replay')
 assert.deepEqual(a.now(),[1,10,10]);assert.equal(a.options.writes,1)
})
test('R02 exact instance and one occurrence cannot smuggle server values or impersonate the issuer',async()=>{
 const a=entryFixture(),view=a.views[0]
 for(const bad of [{},null,{times:1,target:'Pass copy'},{times:'1'},{times:0},{times:1.2},{times:2},
  {source:'new'},{actor:'gate'},{entry:'map'},{effects:[]},{fields:{}},{target:'other'},{changes:[]},{approve:true}]){
  if(bad&&Object.keys(bad).length)assert.equal((await view.preview({...args,...bad})).status,'invalid')
  else assert.equal((await view.preview(bad)).status,'invalid')
 }
 assert.equal(a.options.writes,0)
 assert.throws(()=>a.all.at('private'),{code:'ACTION_ENTRY_RULE'})
 assert.throws(()=>a.api.open({...a.cfg,action:'other'}),{code:'ACTION_ENTRY_RULE'})
 assert.throws(()=>a.api.open({...a.cfg,entries:[...a.cfg.entries,a.cfg.entries[0]]}),{code:'ACTION_ENTRY_RULE'})
 assert.throws(()=>a.api.open({...a.cfg,event:()=>({...a.event,branch_ref:'other'})}),{code:'ACTION_ENTRY_RULE'})
})
test('R02 proposed, permitted to confirm, and entitled to see a receipt are independent',async()=>{
 const a=entryFixture(),[story,map,bag]=a.views
 a.flags.approve=false
 const p=await story.preview(args)
 assert.equal(p.status,'proposed');a.flags.approve=true
 assert.equal((await story.confirm(p)).status,'stale')
 a.opts.denied='map'
 assert.equal((await map.preview(args)).status,'blocked')
 assert.equal((await a.pay()).status,'committed')
 a.flags.history=false
 assert.equal((await bag.receipt()).status,'blocked')
 assert.equal((await story.preview(args)).status,'blocked')
 a.flags.history=true;a.flags.request=false;a.flags.approve=false
 assert.equal((await bag.receipt()).status,'replay')
 assert.equal((await map.receipt()).status,'blocked')
 assert.equal(a.options.writes,1)
})
test('R02 invalidate an offer on actor, time, source, epoch, purpose, revision or view changes',async()=>{
 for(const mutate of [a=>a.f.actor='another',a=>a.f.epoch='v2',a=>a.f.purpose='read',a=>a.f.now=3,
  a=>a.f.branch_ref='other',a=>a.opts.context='other',a=>a.event.source='another',
  a=>a.event.witnesses.pop(),a=>a.event.version='v2',a=>a.views[0].close(),a=>a.all.close(),
  a=>a.e.data.runtime.revision++,a=>a.views[0].preview(args)]){
  const a=entryFixture(),view=a.views[0],p=await view.preview(args)
  await mutate(a);assert.equal((await view.confirm(p)).status,'stale');assert.equal(a.options.writes,0)
 }
})
test('R02 final write gate rechecks original grant, entry authority, missing facts and active session',async()=>{
 for(const drop of [a=>a.flags.approve=false,a=>a.opts.denied='story',a=>a.opts.context='other',
  a=>a.grant.revoked=true,a=>delete a.facts.pole.通透,a=>a.all.close(),a=>a.event.source='moved']){
  const a=entryFixture()
  a.options.before=()=>drop(a)
  assert(['stale','blocked'].includes((await a.pay()).status))
  assert.equal(a.options.writes,0);assert.deepEqual(a.now(),[2,9,9])
 }
})
test('R02 reversal of witness order, failed last line, lost ack, same-event conflict and new occurrence',async()=>{
 const a=entryFixture(),[one,two]=a.views
 a.event.witnesses.reverse()
 a.options.fail=true;assert.equal((await a.pay(one)).status,'failed')
 assert.equal((await two.receipt()).status,'empty');assert.deepEqual(a.now(),[2,9,9])
 a.options.fail=false;a.options.lost=true
 assert.equal((await a.pay(two)).status,'replay')
 assert.equal((await one.receipt()).status,'replay')
 a.event.version='changed';assert.equal((await a.open().at('map').preview(args)).status,'conflict')
 a.event.source='new';a.options.lost=false
 assert.equal((await a.pay(a.open().at('quest'))).status,'committed');assert.deepEqual(a.now(),[0,11,11])
})
test('R02 explicit scalar parameters affect terms but cannot split one receipt',async()=>{
 const a=entryFixture()
 const fields={style:'quiet',duration:0,solo:false}
 const view=a.api.open({...a.cfg,fields}).at('story')
 for(const wrong of [{...fields,extra:1},{...fields,solo:0},{style:'quiet'},null]){
  assert.equal((await view.preview({...args,fields:wrong})).status,'invalid')
 }
 assert.equal((await view.confirm(await view.preview({...args,fields}))).status,'committed')
 const other=a.api.open({...a.cfg,fields:{...fields,solo:true}}).at('map')
 assert.equal((await other.receipt()).status,'conflict')
 assert.equal(a.options.writes,1)
})
test('R02 single-member actions keep the original conditions and archive owner',async()=>{
 const a=fixture()
 a.cfg.members.splice(1);a.event.witnesses.splice(1)
 const b=entryFixture(a)
 assert.equal((await b.pay()).status,'committed');assert.deepEqual(a.now(),[1,9,9])
 assert.equal((await b.views[3].receipt()).status,'replay')
})
test('R02 late delivery and closed sessions export only safe counts and stages',async()=>{
 const a=entryFixture(),[one,two]=a.views
 const db=a.cfg.linkage.database,read=db.read
 let release
 db.read=()=>new Promise(ok=>release=async()=>ok(await read()))
 const pending=one.preview(args)
 assert.equal(a.api.report().status,'collecting')
 db.read=read
 const p=await two.preview(args);one.close();await release()
 assert.equal((await pending).status,'stale')
 assert.equal(a.api.report().status,'ready')
 assert.equal((await two.confirm(p)).status,'committed')
 for(const name of ['timeout','unavailable','collecting','empty','error','PRIVATE_SOURCE','replay']){
  const report=safeDataInspection({actionEntries:{...a.api.report(),status:name,source:'PRIVATE_SOURCE',token:'PRIVATE_ACTOR'}}).actionEntries
  assert.equal(report.entries,4);assert(!JSON.stringify(report).includes('PRIVATE'))
 }
 a.opts.context='moved';assert.equal(a.api.report().status,'empty')
})
test('R02 Matrix host coalesces concurrent story, map, inventory and quest confirmations and reopens the single receipt',async()=>{
 const {host,initial,launch,ctx}=await seededHost()
 const a=entryFixture(fixture(new Runtime(initial.state)))
 const group=host.openActionEntries(a.cfg)
 const views=channels.map(group.at)
 const pages=await Promise.all(views.map(x=>x.preview(args)))
 assert(pages.every(p=>p.status==='ready'))
 assert.deepEqual(values((await host.readDatabase()).state),[2,9,9])
 const results=await Promise.all(views.map((x,i)=>x.confirm(pages[i])))
 assert.deepEqual(results.map(x=>x.status).sort(),['committed','replay','replay','replay'])
 const h2=launch()
 await h2.ensureBound({syncArchive:false})
 const db=await h2.readDatabase()
 assert.deepEqual(values(db.state),[1,10,10]);assert.equal(db.revision,initial.revision+1)
 const q=h2.openActionEntries(a.cfg).at('quest')
 assert.equal((await q.receipt()).status,'replay')
 assert.deepEqual(h2.actionEntryReport(),{status:'replay',entries:4})
 ctx.chatId='other'
 assert.equal((await q.receipt()).status,'stale')
 assert.equal(h2.actionEntryReport().status,'empty')
})
test('R02 authorization at save, receipt lookup after the window, lost and duplicate confirmations',async()=>{
 const a=entryFixture(),view=a.views[0]
 a.f.now=a.event.until;assert.equal((await view.preview(args)).status,'blocked')
 a.f.now=2
 const p=await view.preview(args)
 a.options.before=()=>a.flags.approve=false
 assert.equal((await view.confirm(p)).status,'blocked');a.flags.approve=true
 assert.equal((await view.confirm(p)).status,'stale')
 a.options.before=undefined
 const fresh=await view.preview(args)
 const result=await Promise.all([view.confirm(fresh),view.confirm(fresh)])
 assert.deepEqual(result.map(r=>r.status).sort(),['committed','stale'])
 a.f.now=100;assert.equal((await view.receipt()).status,'replay')
 assert.equal(a.options.writes,1)
 const b=entryFixture()
 b.options.lost=true;b.options.before=()=>b.flags.history=false
 assert.equal((await b.pay()).status,'blocked');assert.deepEqual(b.now(),[1,10,10])
 b.flags.history=true;assert.equal((await b.views[1].receipt()).status,'replay')
 assert.equal(b.options.writes,1)
})

function adjudication(e=initial()){
 const a=entryFixture(fixture(e))
 const {cfg,options,flags}=a
 const registry={tags:new Map([['place.valid',{}]])}
 const attr=label=>({label,min:0,max:100,unit:'point'})
 const formula=(label,expr,min=0,max=100)=>({...attr(label),expr,min,max,round:'down'})
 const calculations={attributes:{a:attr('A'),b:attr('B')},factors:{floor_bonus:{value:1,label:'room',when:{tag:'place.valid',min:3}}},
  formulas:{mark:formula('mark',['ADD',['MIN','a','b'],'floor_bonus']),
   second_weight:formula('weight',['SUBTRACT','mark',9],0,3),price:formula('price',['DIVIDE','mark',10])}}
 const pool={owner:'room',only:'close',definition:{id:'encore',pools:[
  {id:'close',title:'PRIVATE_EVENT',mode:'weighted',tags:['place.valid'],items:[
   {id:'pause',title:'PRIVATE_A',weight:2,when:{flag:'pause'}},
   {id:'swap',title:'PRIVATE_B',weightFormula:'second_weight',when:{flag:'swap'}}]}]}}
 const profile={inputs:{a:'first',b:'second'},calculations,score:'mark',when:{stat:'mark',min:10},pool}
 const db=cfg.linkage.database
 const facts={tag:a.facts.tag,flags:{pause:true,swap:true},minute:2}
 cfg.linkage.rule={profile,registry,observe:()=>facts}
 for(const member of cfg.linkage.members){
  const line=member.effects[0]
  delete line.value;line.formula='price'
 }
 for(const entry of cfg.entries)entry.review={flag:'audit'}
 flags.audit=true
 db.commitRule=(patch,guard)=>db.commit(patch,guard)
 const start=()=>a.open().at('story')
 const count=()=>Object.values(e.data.tables.X_EVENT_POOL_USAGE??{}).reduce((n,r)=>n+r.values.state.count,0)
 return {...a,profile,pool,calculations,start,count,observe:facts,db,options}
}
test('R03 shared formulas, integer weights, booked amounts, and a non-consuming preview',async()=>{
 const a=adjudication(),v=a.start(),before=structuredClone(a.e.data)
 assert.equal((await v.review()).status,'empty')
 const first=await v.preview(args)
 assert.deepEqual(first,{status:'ready'})
 assert.deepEqual(a.e.data,before)
 assert.equal((await v.confirm(first)).status,'committed')
 assert.deepEqual(a.now(),[1,10,10]);assert.equal(a.count(),1)
 const ticket=await v.review()
 assert.equal(ticket.status,'replay')
 assert.deepEqual(ticket.ruling.terms,{a:9,b:9,floor_bonus:1,mark:10,price:1,second_weight:1})
 assert.equal(ticket.ruling.amounts.length,3)
 assert.deepEqual(ticket.ruling.bands,[{key:'pause',from:1,to:2},{key:'swap',from:3,to:3}])
 assert.equal(ticket.ruling.die,2);assert.equal(ticket.ruling.pick,'pause')
 const saved=structuredClone(a.e.data)
 ticket.ruling.terms.a=400
 a.observe.flags.swap=false;a.f.now=20
 assert.equal((await v.review()).ruling.terms.a,9)
 assert.deepEqual(a.e.data,saved)
 assert.deepEqual(await v.receipt(),{status:'replay'})
})
test('R03 insufficient score, absent input, empty pool, zero weight and cap all fail closed',async()=>{
 for(const drop of [a=>a.profile.when.stat='a',a=>a.observe.tag={},a=>a.observe.flags={},
  a=>a.observe.flags={pause:false,swap:false},a=>{a.observe.flags.pause=false;a.calculations.formulas.second_weight.expr=0},
  a=>a.cfg.linkage.members[2].limit=9,a=>a.calculations.formulas.price.expr=3,
  a=>a.e.data.tables[S].first.states.proficiency='unknown']){
  const a=adjudication();drop(a)
  const before=structuredClone(a.e.data)
  assert.equal((await a.start().preview(args)).status,'blocked')
  assert.deepEqual(a.e.data,before)
 }
})
test('R03 computed price, formula rounding and limits use the pre-action records once',async()=>{
 const a=adjudication()
 a.calculations.formulas.price.expr=['DIVIDE','mark',4]
 const v=a.start()
 assert.equal((await a.pay(v)).status,'committed')
 assert.deepEqual(a.now(),[0,10,10])
 assert.equal((await v.review()).ruling.terms.price,2)
})
test('R03 single choice needs no die, subsequent source honors the registered usage cap',async()=>{
 const a=adjudication()
 a.pool.definition.pools[0].items[0].dailyCap=1
 a.observe.flags.swap=false
 const rng=structuredClone(a.e.data.runtime.rng_state)
 assert.equal((await a.pay(a.start())).status,'committed')
 assert.deepEqual(a.e.data.runtime.rng_state,rng)
 const receipt=await a.start().review()
 assert.equal(receipt.ruling.die,null)
 a.event.source='next'
 assert.equal((await a.start().preview(args)).status,'blocked')
 a.observe.flags.swap=true
 const v=a.start()
 assert.equal((await a.pay(v)).status,'committed')
 const r=await v.review()
 assert.equal(r.ruling.pick,'swap')
 assert.deepEqual(r.ruling.bands,[{key:'swap',from:1,to:2}])
 assert.equal(a.count(),2);assert.deepEqual(a.e.data.runtime.rng_state,rng)
})
test('R03 score-only actions do not install pools or advance the generator',async()=>{
 const a=adjudication();delete a.profile.pool
 const v=a.start()
 assert.equal((await a.pay(v)).status,'committed')
 const r=await v.review()
 assert.deepEqual(r.ruling.bands,[]);assert.equal(r.ruling.pick,null)
 assert.equal(a.e.data.runtime.rng_state,undefined)
 assert.equal(a.e.data.tables.X_EVENT_POOL_LIBRARIES,undefined)
})
test('R03 changed eligible set invalidates the quote during review and at save',async()=>{
 for(const delay of [true,false]){
  const a=adjudication(),view=a.start(),p=await view.preview(args)
  if(delay)a.options.before=()=>a.observe.flags.swap=false
  else a.observe.flags.swap=false
  assert.equal((await view.confirm(p)).status,'stale')
  assert.equal(a.count(),0);assert.deepEqual(a.now(),[2,9,9])
  assert.equal(a.e.data.runtime.rng_state,undefined)
 }
})
test('R03 failed last write restores draw sequence, usage and receipt, lost acknowledgement reuses one pick',async()=>{
 const a=adjudication(),b=adjudication();a.options.fail=true
 assert.equal((await a.pay(a.start())).status,'failed')
 assert.deepEqual(a.now(),[2,9,9]);assert.equal(a.count(),0)
 assert.deepEqual(a.e.data.runtime.rng_state,b.e.data.runtime.rng_state)
 assert.equal((await a.start().review()).status,'empty')
 a.options.fail=false;a.options.lost=true
 assert.equal((await a.pay(a.start())).status,'replay')
 assert.equal((await b.pay(b.start())).status,'committed')
 assert.deepEqual(await a.start().review(),await b.start().review())
 assert.equal(a.count(),1);assert.deepEqual(a.e.data.runtime.rng_state,b.e.data.runtime.rng_state)
})
test('R03 rule edits cannot mint a second payment and damaged evidence cannot be used for review',async()=>{
 const a=adjudication(),v=a.start()
 await a.pay(v)
 a.profile.when.min=9
 assert.equal((await a.start().preview(args)).status,'conflict')
 assert.equal((await a.start().review()).status,'conflict')
 const receipt=Object.values(a.e.data.runtime.receipts).find(r=>r.result?.ruling)
 receipt.result.ruling.answer.die=400
 assert.deepEqual(await v.review(),{status:'unavailable'})
 assert.equal(a.count(),1)
})
test('R03 invalid owner, missing formula, unregistered inputs, mixed prices and unsafe adapter fail at registration',()=>{
 for(const change of [a=>a.profile.inputs.a='foreign',a=>a.profile.score='no',
  a=>a.cfg.linkage.members[1].effects[0].value=1,a=>delete a.db.commitRule,
  a=>a.pool.definition.pools[0].mode='list',a=>a.profile.inputs.c='first']){
  const a=adjudication();change(a);assert.throws(a.start)
 }
})
test('R03 review needs both permissions, including after await, and the unified report has no draw data',async()=>{
 const a=adjudication(),v=a.start()
 await a.pay(v)
 a.flags.audit=false;assert.deepEqual(await v.review(),{status:'blocked'})
 assert.deepEqual(await v.receipt(),{status:'replay'})
 a.flags.audit=true;a.flags.history=false
 assert.deepEqual(await v.review(),{status:'blocked'})
 a.flags.history=true
 const old=a.db.read
 let resume
 a.db.read=()=>new Promise(resolve=>{resume=()=>resolve(old())})
 const pending=v.review()
 const read=()=>safeDataInspection({actionEntries:{...a.api.report(),key:'PRIVATE_A',score:10}}).actionRule
 assert.deepEqual(read(),{stage:'collecting',code:'ACTION_RULE_COLLECTING',entries:4})
 a.flags.audit=false;resume()
 assert.deepEqual(await pending,{status:'blocked'})
 assert.deepEqual(read(),{stage:'empty',code:'ACTION_RULE_BLOCKED',entries:4})
 a.flags.audit=true;const late=v.review();v.close();resume()
 assert.deepEqual(await late,{status:'stale'});assert.equal(read(),undefined)
 for(const status of ['error','unavailable','timeout','empty','replay','PRIVATE_A']){
  const item=safeDataInspection({actionEntries:{ruling:true,entries:4,status,die:3,pick:'PRIVATE_A'}}).actionRule
  assert.deepEqual(Object.keys(item),['stage','code','entries'])
  assert(!JSON.stringify(item).includes('PRIVATE'))
 }
})
test('R03 four simultaneous Matrix submissions advance the shared RNG once and survive host reopen',async()=>{
 const {host,initial,launch}=await seededHost()
 const a=adjudication(new Runtime(initial.state)),group=host.openActionEntries(a.cfg),pages=channels.map(group.at)
 const baseline=new Runtime(initial.state),die=baseline.roll(3)
 const offers=await Promise.all(pages.map(p=>p.preview(args)))
 const result=await Promise.all(pages.map((p,i)=>p.confirm(offers[i])))
 assert.deepEqual(result.map(x=>x.status).sort(),['committed','replay','replay','replay'])
 const fresh=launch();await fresh.ensureBound({syncArchive:false})
 const q=fresh.openActionEntries(a.cfg).at('quest'),record=await q.review()
 assert.equal(record.status,'replay');assert.equal(record.ruling.die,die)
 assert.deepEqual(record,await pages[0].review())
 const db=await fresh.readDatabase()
 assert.deepEqual(db.state.runtime.rng_state,baseline.data.runtime.rng_state)
 assert.equal(db.revision,initial.revision+1);assert.deepEqual(values(db.state),[1,10,10])
 assert.equal(Object.keys(db.state.tables.X_EVENT_POOL_USAGE).length,1)
})

function staged(a=entryFixture()){
 const cfg=a.cfg.linkage,db=cfg.database
 cfg.execution={steps:[{member:'gate',after:['first','second'].map(member=>({member,from:'low',to:'high'}))},
  {member:'second',after:[]},{member:'first',after:[]}]}
 db.commitExecution=async(p,guard)=>{
  const current=await db.read()
  a.options.reconcile?.(current)
  guard.verify(current)
  a.options.patch=p
  return db.commit(p,guard)
 }
 const group=a.open()
 return {...a,group,flow:cfg.execution,db,view:group.at('story')}
}
test('R05 fan-in sees the two planned moves before the gate, reads only opening balances and writes one row per field',async()=>{
 const a=staged(),order=[]
 const c=a.cfg.linkage,original=c.access
 c.access=(key,q,db)=>{
  order.push(key);assert.deepEqual(values(db.state),[2,9,9])
  return original(key,q,db)
 }
 const v=a.open().at('story')
 const p=await v.preview(args)
 assert.deepEqual(p,{status:'ready'})
 assert.deepEqual(order,['first','second','gate'])
 const d=safeDataInspection({actionEntries:a.api.report()}).stateExecution
 assert.deepEqual(d,{stage:'available',code:'STATE_EXECUTION_READY',steps:3,layers:2,edges:2,claims:5,lines:3,merged:2,writes:3})
 assert.deepEqual(a.now(),[2,9,9]);assert.equal(a.options.writes,0)
 assert.equal((await v.confirm(p)).status,'committed')
 assert.deepEqual(a.now(),[1,10,10])
 assert.deepEqual(a.options.patch.changes.map(x=>x.recordId),['first','second','h'])
 assert.equal(a.options.writes,1)
})
test('R05 unmet start or end node stops the join, even if both individual claims are valid',async()=>{
 for(const node of ['from','to']){
  const a=staged(),c=a.cfg.linkage,orig=c.access,called=[]
  c.access=(k,...args)=>{called.push(k);return orig(k,...args)}
  if(node==='from')a.e.set([S,'second','proficiency',[]],10)
  else{
   c.members[2].rules[0].to='low'
   c.members[2].rules.push({...c.members[2].rules[0],key:'other',to:'high',priority:0})
   a.e.set([S,'second','proficiency',[]],8)
  }
  assert.equal((await a.open().at('story').preview(args)).status,'blocked')
  assert(!called.includes('gate'));assert.equal(a.options.writes,0)
 }
})
test('R05 no dangling, cyclic, duplicate, partial or multi-owner registrations',()=>{
 for(const alter of [
  s=>s.pop(),s=>s[1].member='first',s=>s[1].after.push({member:'absent',from:'low',to:'high'}),
  s=>s[1].after.push({member:'gate',from:'high',to:'low'}),
  s=>s[1].after.push({member:'second',from:'low',to:'high'}),
  s=>s[0].after[0].to='unknown',s=>s[0].after[1].member='first',
  s=>s[1].value=200,(s,c)=>c.members[2].domain.binding.record='first',(s,c)=>delete c.database.commitExecution]){
  const a=staged();alter(a.flow.steps,a.cfg.linkage);assert.throws(a.open)
  assert.equal(a.options.writes,0)
 }
})
test('R05 a dependent can itself be a prerequisite. A member never consumes the proposed gain',async()=>{
 const a=staged(),c=a.cfg.linkage
 a.flow.steps[1].after.push({member:'first',from:'low',to:'high'})
 const page=a.open().at('inventory')
 assert.equal((await page.preview(args)).status,'ready')
 assert.equal(a.api.report().execution.layers,3)
 const m=c.members[1]
 m.effects.push({key:'fee2',line:'fee2',target:'first',kind:'cost',value:10})
 m.rules[0].effects.push('fee2');m.effects[1].value=11
 assert.equal((await a.open().at('inventory').preview(args)).status,'blocked')
 assert.deepEqual(a.now(),[2,9,9])
})
test('R05 dependency permutations preserve the receipt, changed dependencies or an ordinary offer cannot mint a second one',async()=>{
 const a=staged()
 assert.equal((await a.pay(a.view)).status,'committed')
 a.flow.steps[0].after.reverse();a.flow.steps.reverse()
 a.cfg.linkage.members.reverse()
 a.event.witnesses.reverse();a.event.witnesses.push(a.event.witnesses[0])
 assert.equal((await a.open().at('map').receipt()).status,'replay')
 a.flow.steps[2].after.pop()
 assert.equal((await a.open().at('quest').receipt()).status,'conflict')
 delete a.cfg.linkage.execution
 assert.equal((await a.open().at('quest').preview(args)).status,'conflict')
 assert.equal(a.options.writes,1)
})
test('R05 revision drift, a reconciled field change at equal revision and late revocation cannot spend or draw',async()=>{
 for(const alter of [a=>a.options.reconcile=db=>db.revision++,
  a=>a.options.reconcile=db=>db.state.tables[S].first.values.proficiency=10,
  a=>a.options.before=()=>a.flags.approve=false]){
  const a=staged(adjudication());alter(a)
  const seed=JSON.stringify(a.e.data.runtime.rng_state)
  assert(['blocked','stale'].includes((await a.pay(a.view)).status))
  assert.deepEqual(a.now(),[2,9,9]);assert.equal(a.count(),0)
  assert.equal(JSON.stringify(a.e.data.runtime.rng_state),seed)
 }
})
test('R05 failed last field rolls back the R03 draw, lost reply recovers via the same receipt',async()=>{
 const a=staged(adjudication())
 a.options.fail=true
 const seed=JSON.stringify(a.e.data.runtime.rng_state)
 assert.equal((await a.pay(a.view)).status,'failed')
 assert.deepEqual(a.now(),[2,9,9]);assert.equal(a.count(),0)
 assert.equal(JSON.stringify(a.e.data.runtime.rng_state),seed)
 a.options.fail=false;a.options.lost=true
 assert.equal((await a.pay(a.view)).status,'replay')
 assert.equal(a.count(),1);assert.deepEqual(a.now(),[1,10,10])
 assert.equal((await a.group.at('quest').receipt()).status,'replay')
 assert.equal(a.options.writes,2)
})
test('R05 diagnostic counts discard private text and expire with their async owner',async()=>{
 const a=staged(),read=a.db.read
 let release
 a.db.read=()=>new Promise(resolve=>{release=()=>resolve(read())})
 const pending=a.view.preview(args)
 const inspect=()=>safeDataInspection({actionEntries:a.api.report()}).stateExecution
 assert.equal(inspect().stage,'collecting')
 a.view.close();release()
 assert.equal((await pending).status,'stale')
 assert.equal(inspect(),undefined)
 for(const status of ['timeout','error','empty','unavailable','PRIVATE']){
  const d=safeDataInspection({actionEntries:{status,execution:{steps:3,layers:2,edges:2,key:'PRIVATE_SECRET',claims:5,lines:3,writes:3}}}).stateExecution
  assert(!JSON.stringify(d).includes('PRIVATE'));assert.equal(d.writes,undefined)
 }
 assert.equal(safeDataInspection({actionEntries:{status:'ready',execution:{steps:-1}}}).stateExecution.code,'STATE_EXECUTION_DIAGNOSTIC')
 assert.deepEqual(a.now(),[2,9,9])
})
test('R05 Matrix executes one original across four surfaces, persists the rule draw, and refuses ordinary raw execution patches',async()=>{
 const {host,initial,launch}=await seededHost()
 const a=staged(adjudication(new Runtime(initial.state)))
 const group=host.openActionEntries(a.cfg),views=channels.map(group.at)
 const pages=await Promise.all(views.map(x=>x.preview(args)))
 assert(pages.every(p=>p.status==='ready'))
 const result=await Promise.all(views.map((v,i)=>v.confirm(pages[i])))
 assert.deepEqual(result.map(x=>x.status).sort(),['committed','replay','replay','replay'])
 const fresh=launch();await fresh.ensureBound({syncArchive:false})
 const db=await fresh.readDatabase()
 assert.equal(db.revision,initial.revision+1)
 const baseline=new Runtime(initial.state),die=baseline.roll(3)
 assert.deepEqual(db.state.runtime.rng_state,baseline.data.runtime.rng_state)
 assert.deepEqual(values(db.state),[1,10,10])
 assert.equal((await fresh.openActionEntries(a.cfg).at('quest').review()).ruling.die,die)
 await assert.rejects(fresh.commitDatabase({operationId:'test',expectedRevision:db.revision,contextKey:db.contextKey,
  source:{kind:'state-link',execution:'forged'},changes:[]}),{code:'STATE_EXECUTION_REQUIRED'})
})
test('R05 changed transition terms conflict even if the incoming receipt number stayed the same',async()=>{
 const a=staged()
 assert.equal((await a.pay(a.view)).status,'committed')
 const rules=a.cfg.linkage.members[1].rules
 rules.reverse()
 assert.equal((await a.open().at('map').receipt()).status,'replay')
 rules[0].priority++
 assert.equal((await a.open().at('map').receipt()).status,'conflict')
 assert.deepEqual(a.now(),[1,10,10])
})
test('R05 the owner rejects a mutated pending patch, conflicting claims and an exhausted shared balance',async()=>{
 for(const alter of [a=>{
  const send=a.db.commitExecution
  a.db.commitExecution=(patch,g)=>{patch.changes[0].values.proficiency=90;return send(patch,g)}
 },a=>a.cfg.linkage.members[2].effects[0].value=2,a=>a.e.set([H,'h','charges',[]],0)]){
  const a=staged();alter(a)
  const before=JSON.stringify(a.e.data)
  const v=a.open().at('inventory')
  let p=await v.preview(args)
  if(p.status==='ready')p=await v.confirm(p)
  assert(['blocked','stale','conflict'].includes(p.status))
  assert.equal(JSON.stringify(a.e.data),before)
 }
})
test('R05 two distinct originals competing for one Matrix revision require a fresh plan on the losing side',async()=>{
 const {host,initial}=await seededHost()
 const views=['a','b'].map(source=>{
  const a=staged(entryFixture(fixture(new Runtime(initial.state))))
  a.event.source=source
  return host.openActionEntries(a.cfg).at('story')
 })
 const pages=await Promise.all(views.map(v=>v.preview(args)))
 const replies=await Promise.all(views.map((v,i)=>v.confirm(pages[i])))
 assert.deepEqual(replies.map(x=>x.status).sort(),['committed','stale'])
 const saved=await host.readDatabase()
 assert.equal(saved.revision,initial.revision+1)
 assert.deepEqual(values(saved.state),[1,10,10])
 const other=views[replies.findIndex(x=>x.status==='stale')]
 assert.equal((await other.preview(args)).status,'blocked')
 assert.equal((await other.receipt()).status,'empty')
})
test('R05 selected pending rows require a live grant and exact open handle, and reveal no coordinates',async()=>{
 const a=staged()
 a.cfg.entries[0].pending={members:['first'],when:{flag:'half'}}
 const group=a.open(),page=group.at('story')
 const handle=await page.preview(args)
 assert.equal(group.at('quest').pending,undefined)
 assert.deepEqual(await page.pending(handle),{status:'blocked'})
 a.flags.half=true
 assert.equal((await page.pending({...handle})).status,'stale')
 const view=await page.pending(handle)
 assert.deepEqual(view,{status:'ready',items:[{member:'first',from:'low',to:'high',before:9,after:10}]})
 view.items[0].after=99
 assert.equal((await page.pending(handle)).items[0].after,10)
 assert.deepEqual(a.now(),[2,9,9])
 assert.equal((await page.confirm(handle)).status,'committed')
 assert.deepEqual(a.now(),[1,10,10]);assert.equal((await page.pending(handle)).status,'stale')
 for(const members of [['PRIVATE'],[],['first','first']]){
  a.cfg.entries[0].pending.members=members
  assert.throws(a.open)
 }
})
test('R05 revoked or closed pending reads cannot return another participant’s values',async()=>{
 for(const action of ['close','revoked','epoch','revision','moved']){
  const a=staged()
  a.cfg.entries[0].pending={members:['second'],when:{flag:'half'}}
  a.flags.half=true
  const page=a.open().at('story')
  const handle=await page.preview(args)
  let release
  const read=a.db.read
  a.db.read=()=>new Promise(resolve=>{release=()=>resolve(read())})
  const pending=page.pending(handle)
  if(action==='close')page.close()
  if(action==='revoked')a.flags.half=false
  if(action==='epoch')a.f.epoch='v2'
  if(action==='revision')a.e.data.runtime.revision++
  if(action==='moved')a.opts.context='other'
  release()
  const result=await pending
  assert(['blocked','stale'].includes(result.status));assert.equal(result.items,undefined)
  assert.equal(a.options.writes,0)
 }
})

async function recoveryFixture(){
 const env=await seededHost(),a=staged(adjudication(new Runtime(env.initial.state)))
 a.flags.withdraw=true
 a.cfg.entries.filter(r=>r.key!=='story').forEach(r=>r.undo={flag:'withdraw'})
 const open=(host=env.host)=>host.openActionEntries(a.cfg)
 const group=open()
 const pay=async(view=group.at('story'))=>view.confirm(await view.preview(args))
 const stored=()=>[...env.disk.values()][0]
 return {...env,a,group,open,pay,stored}
}
test('R07 Matrix undo takes the whole execution back through the journal; cold re-approval reuses the draw and charges once',async()=>{
 const {initial,group,pay,host,open,launch,stored}=await recoveryFixture()
 const order=group.at('map'),other=group.at('quest'),stale=await other.preview(args)
 assert.equal((await pay()).status,'committed')
 const die=(await other.review()).ruling.die,first=await host.readDatabase()
 assert.deepEqual(values(first.state),[1,10,10])
 const permit=await order.previewUndo()
 assert.deepEqual(permit,{status:'ready'})
 assert.equal((await order.confirmUndo(permit)).status,'undone')
 const summary=safeDataInspection({actionEntries:host.actionEntryReport()}).stateRecovery
 assert.deepEqual(summary,{stage:'available',code:'STATE_RECOVERY_UNDONE',entries:4})
 const reset=await host.readDatabase()
 assert.equal(reset.revision,initial.revision+2)
 assert.deepEqual(values(reset.state),[2,9,9])
 assert.deepEqual(reset.state.runtime.rng_state,initial.state.runtime.rng_state)
 assert.deepEqual(reset.state.tables.X_EVENT_POOL_USAGE,initial.state.tables.X_EVENT_POOL_USAGE)
 assert.deepEqual(reset.state.runtime.receipts,initial.state.runtime.receipts)
 assert.equal((await other.confirm(stale)).status,'stale')
 assert.equal((await order.receipt()).status,'empty')
 const fresh=launch();await fresh.ensureBound({syncArchive:false})
 const after=open(fresh).at('quest')
 assert.equal((await after.previewUndo()).status,'empty')
 assert.equal((await pay(after)).status,'committed')
 assert.equal((await after.review()).ruling.die,die)
 const final=await fresh.readDatabase()
 assert.deepEqual(values(final.state),[1,10,10])
 assert.deepEqual(final.state.runtime.rng_state,first.state.runtime.rng_state)
 assert.equal(Object.keys(final.state.tables.X_EVENT_POOL_USAGE).length,1)
 assert.equal(stored().manual_edits.filter(x=>x.uid.startsWith('database:state-link:')).length,1)
 assert.equal(final.revision,initial.revision+3)
})
test('R07 permission is distinct from spending and reading; handles cannot cross roles, directions or pages',async()=>{
 const {a,group,pay,host,stored}=await recoveryFixture()
 const order=group.at('map'),other=group.at('quest')
 assert.equal(group.at('story').previewUndo,undefined)
 const forward=await order.preview(args)
 assert.equal((await order.confirmUndo(forward)).status,'stale')
 assert.equal((await pay()).status,'committed')
 const revision=stored().local_revision
 a.flags.withdraw=false;assert.equal((await order.previewUndo()).status,'blocked')
 a.flags.withdraw=true;a.flags.history=false;assert.equal((await order.previewUndo()).status,'blocked')
 a.flags.history=true
 const handle=await order.previewUndo()
 assert.equal((await order.confirm(handle)).status,'stale')
 assert.equal((await other.confirmUndo(handle)).status,'stale')
 assert.equal((await order.confirmUndo({...handle})).status,'stale')
 a.flags.withdraw=false;assert.equal((await order.confirmUndo(handle)).status,'blocked')
 a.flags.withdraw=true
 const changed=await order.previewUndo()
 a.f.actor='OTHER_ACTOR';assert.equal((await order.confirmUndo(changed)).status,'stale')
 const gone=await order.previewUndo()
 order.close();assert.equal((await order.confirmUndo(gone)).status,'stale')
 assert.equal(stored().local_revision,revision)
 assert.deepEqual(values((await host.readDatabase()).state),[1,10,10])
})
test('R07 pending history and later edits are never cut across, including identical revisions with a new native message',async()=>{
 const {group,pay,host,ctx,stored}=await recoveryFixture()
 const v=group.at('inventory')
 await pay()
 const handle=await v.previewUndo(),rev=stored().local_revision
 ctx.chat.push({mes:'PRIVATE_FUTURE',is_user:true,extra:{tisya_engine:{uid:'next'}}})
 assert.equal((await v.confirmUndo(handle)).status,'blocked')
 assert.equal(stored().local_revision,rev)
 ctx.chat.pop()
 const p=await v.previewUndo()
 const db=await host.readDatabase()
 await host.commitDatabase({operationId:'another',expectedRevision:db.revision,contextKey:db.contextKey,changes:[{tableId:H,recordId:'h',values:{instance_name:'another'}}]})
 assert.equal((await v.confirmUndo(p)).status,'stale')
 assert.equal((await v.previewUndo()).status,'blocked')
 assert.equal(stored().state.tables[H].h.values.instance_name,'another')
 assert.deepEqual(values(stored().state),[1,10,10])
})
test('R07 same receipt from two undo surfaces has only one durable rollback; duplicate confirmation is inert',async()=>{
 const {group,pay,stored}=await recoveryFixture()
 const pages=['map','quest'].map(group.at)
 await pay()
 const revision=stored().local_revision
 const handles=await Promise.all(pages.map(v=>v.previewUndo()))
 const results=await Promise.all(pages.map((v,i)=>v.confirmUndo(handles[i])))
 assert.deepEqual(results.map(x=>x.status).sort(),['stale','undone'])
 assert.equal((await pages[0].confirmUndo(handles[0])).status,'stale')
 assert.deepEqual(values(stored().state),[2,9,9])
 assert.equal(stored().local_revision,revision+1)
})
test('R07 failure before save, CAS refusal and lost acknowledgement use the existing receipt and never compensate twice',async()=>{
 const {group,pay,stored,storage}=await recoveryFixture(),v=group.at('inventory')
 await pay()
 const original=storage.commit,revision=stored().local_revision
 for(const failure of [async()=>{throw Error('PRIVATE_FAILURE')},async()=>false]){
  storage.commit=failure
  const outcome=await v.confirmUndo(await v.previewUndo())
  assert(['failed','stale'].includes(outcome.status))
  assert.equal(stored().local_revision,revision)
  assert.deepEqual(values(stored().state),[1,10,10])
 }
 let count=0
 storage.commit=async(...args)=>{count++;await original(...args);throw Error('PRIVATE_LOST')}
 assert.equal((await v.confirmUndo(await v.previewUndo())).status,'undone')
 assert.equal(count,1)
 assert.equal(stored().local_revision,revision+1)
 assert.deepEqual(values(stored().state),[2,9,9])
})
test('R07 corrupted reverse proof and legacy operations cannot be guessed from current values',async()=>{
 const {group,pay,stored}=await recoveryFixture(),v=group.at('quest')
 await pay()
 const db=stored(),entry=db.journal.entries.at(-1),op=db.database_operations[entry.uid.slice(9)]
 const quota=entry.pre_turn_snapshot.inverse_patch.find(x=>x.path.at(-1)==='charges'&&x.op==='set')
 assert(quota);quota.value=500
 assert.equal((await v.previewUndo()).status,'unavailable')
 delete op.undoProof
 assert.equal((await v.previewUndo()).status,'blocked')
 assert.deepEqual(values(stored().state),[1,10,10])
 assert.equal((await v.receipt()).status,'replay')
})
test('R07 withdrawal yields no reusable write capability, second plans must match the original terms',async()=>{
 const {group,pay,host,open,a,stored}=await recoveryFixture(),v=group.at('quest')
 await pay()
 const operationId=stored().journal.entries.at(-1).uid.slice(9)
 assert.equal((await v.confirmUndo(await v.previewUndo())).status,'undone')
 const db=await host.readDatabase()
 await assert.rejects(host.commitDatabase({operationId,expectedRevision:db.revision,contextKey:db.contextKey,changes:[]}),{code:'OPERATION_CONFLICT'})
 a.event.version='two'
 const changed=open().at('map')
 assert.equal((await pay(changed)).status,'conflict')
 assert.deepEqual(values(stored().state),[2,9,9])
})
test('R07 diagnostics expose only a bounded count and fixed stage and status codes',()=>{
 for(const status of ['collecting','undone','empty','error','stale','unavailable','timeout','PRIVATE_ERROR']){
  const report=safeDataInspection({actionEntries:{recovery:true,entries:4,status,owner:'PRIVATE_OWNER',undoProof:'PRIVATE_PATCH'}})
  assert(!JSON.stringify(report).includes('PRIVATE'))
  assert.deepEqual(Object.keys(report.stateRecovery).sort(),['code','entries','stage'])
  assert.equal(report.stateRecovery.entries,4)
 }
})
test('R07 IndexedDB cold withdrawal and reopening leave one replayable operation after explicit re-approval',async()=>{
 const {disk,launch,open,pay}=await recoveryFixture(),storage=indexedStorage(new IDBFactory())
 const [id,bundle]=[...disk][0]
 await storage.set(id,bundle)
 const cold=async()=>{
  const h=launch(storage)
  await h.ensureBound({syncArchive:false})
  return open(h).at('quest')
 }
 assert.equal((await pay(await cold())).status,'committed')
 const v=await cold()
 assert.equal((await v.confirmUndo(await v.previewUndo())).status,'undone')
 const page=await cold()
 assert.equal((await page.receipt()).status,'empty')
 assert.deepEqual(values((await storage.get(id)).state),[2,9,9])
 assert.equal((await pay(page)).status,'committed')
 assert.equal((await (await cold()).receipt()).status,'replay')
 assert.deepEqual(values((await storage.get(id)).state),[1,10,10])
})
test('R07 late withdrawal permission changes and disposed pending views cannot cause a write or a diagnostic leak',async()=>{
 const {host,group,pay,a,stored,storage}=await recoveryFixture(),v=group.at('map')
 await pay()
 const rev=stored().local_revision,read=storage.get
 for(const close of [false,true]){
  a.flags.withdraw=true
  const permit=await v.previewUndo()
  let release,enter
  const waiting=new Promise(ok=>enter=ok)
  storage.get=k=>new Promise(ok=>{release=()=>ok(read(k));enter()})
  const pending=v.confirmUndo(permit)
  await waiting
  if(close)v.close()
  else a.flags.withdraw=false
  release()
  assert.equal((await pending).status,close?'stale':'blocked')
  storage.get=read
  assert.equal(stored().local_revision,rev)
 }
 assert.deepEqual(host.actionEntryReport(),{status:'empty',entries:0})
})

test('R08 live host and bookmark query the accepted pre-action floor, never spend, reroll or resurrect an old receipt',async()=>{
 const {host,initial,launch,ctx,storage,disk}=await seededHost()
 const raw='<reply><body>1 看过余次。</body><cells/><archive/></reply>'
 ctx.chat.push({mes:raw})
 await host.sync()
 const review=await host.listTurnReviews(),pending=review.reviews.at(-1)
 const source={uid:pending.uid,hash:pending.sourceHash}
 const area={...world,archive:objectArchiveIdentity(initial.state,I,'pass').archive_id,scenario:'practice',instance:'gate'}
 let allow=true,past=true
 const cfg={scope:area,object:{table:I,record:'pass'},
  variables:[{key:'quota',record:'h',parameter:'param.t_dyn_holdings_inventory.charges',read:{flag:'read'},write:{flag:'edit'}}],
  frame:()=>({...area,actor:'gate',purpose:'practice',epoch:'a',now:1}),
  access:(key,v)=>({...v,key,allowed:allow,revoked:false,adopt:true,flags:{read:true,edit:true}}),
  history:{when:{flag:'past'},access:(key,v,point)=>({...v,key,allowed:true,revoked:false,adopt:true,
   snapshotId:point.snapshotId,flags:{read:true,edit:true,past}})}}
 const live=host.openArchiveVariables(cfg)
 assert.deepEqual(await live.readAt(source),[])
 await host.confirmTurn({...pending,cells:'',archive:'',contextKey:review.contextKey,expectedRevision:review.revision})
 const first=await host.readBookmarks()
 await host.reviewAction({action:'bookmark',...source,paragraphs:[{id:1,text:'看过余次。'}],contextKey:first.contextKey,expectedRevision:first.revision})
 const mark={bookmarkId:(await host.readBookmarks()).entries[0].id}
 const action=staged(adjudication(new Runtime(initial.state)))
 const ticket=host.openActionEntries(action.cfg).at('quest')
 assert.equal((await ticket.confirm(await ticket.preview(args))).status,'committed')
 const reopened=launch()
 await reopened.ensureBound({syncArchive:false})
 const r=reopened.openArchiveVariables(cfg),before=JSON.stringify([...disk])
 let writes=0
 const commit=storage.commit
 storage.commit=async(...args)=>{writes++;return commit(...args)}
 assert.equal((await r.read('quota'))[0].value,1)
 const rows=await r.readAt(mark)
 assert.deepEqual(rows,[{key:'quota',layer:'instance',status:'known',value:2,writable:false}])
 rows[0].value=999
 assert.equal((await r.readAt(source,'quota'))[0].value,2)
 assert.equal((await r.read('quota'))[0].value,1)
 past=false;assert.deepEqual(await r.readAt(mark),[]);past=true
 allow=false;assert.deepEqual(await r.readAt(source),[]);allow=true
 assert.deepEqual(await r.readAt({...source,snapshotId:'other'}),[])
 ctx.chat[0].mes='changed'
 assert.deepEqual(await r.readAt(mark),[])
 ctx.chat[0].mes=raw
 assert.equal(writes,0)
 assert.equal(JSON.stringify([...disk]),before)
 assert.equal((await ticket.receipt()).status,'replay')
 const book=await reopened.readBookmarks()
 await reopened.reviewAction({action:'removeBookmark',id:mark.bookmarkId,contextKey:book.contextKey,expectedRevision:book.revision})
 assert.deepEqual(await r.readAt(mark),[])
 assert.equal((await r.readAt(source))[0].value,2)
})

test('L03 warm receipt after a linked debit never republishes turns or advances the saved version',async()=>{
 const {host,initial,launch}=await seededHost()
 const a=fixture(new Runtime(initial.state))
 const connect=h=>bindStateLinkage({...a.cfg,database:{read:h.readDatabase,commit:h.commitDatabase}})
 const x=connect(host),p=await x.preview(a.event)
 assert.equal((await x.commit(a.event,p.token)).status,'committed')
 const seen=[],off=host.subscribe(r=>{if(r?.result)seen.push(r.result.processed)})
 const before=await host.readDatabase()
 await Promise.all(Array.from({length:8},()=>host.event('CHAT_CHANGED')))
 const after=await host.readDatabase()
 assert.equal(after.revision,before.revision);assert.deepEqual(values(after.state),[1,10,10])
 assert.deepEqual(seen,[0]);off()
 const cold=launch();await cold.ensureBound({syncArchive:false});await cold.event('CHAT_CHANGED')
 const reopened=await cold.readDatabase()
 assert.equal(reopened.revision,before.revision)
 assert.equal((await connect(cold).commit(a.event,p.token)).status,'replay')
 assert.equal((await cold.readDatabase()).revision,before.revision)
})
test('L03 IndexedDB cold and cached reads preserve the original workspace head and receipt',async()=>{
 const {disk,launch,initial}=await seededHost(),store=indexedStorage(new IDBFactory())
 const [id,bundle]=[...disk][0]
 await store.set(id,bundle)
 const a=fixture(new Runtime(initial.state))
 const connect=h=>bindStateLinkage({...a.cfg,database:{read:h.readDatabase,commit:h.commitDatabase}})
 const h=launch(store);await h.ensureBound({syncArchive:false})
 const x=connect(h),p=await x.preview(a.event)
 assert.equal((await x.commit(a.event,p.token)).status,'committed')
 const head=await store.stat(id)
 for(let pass=0;pass<2;pass++){
  const cold=launch(store);await cold.ensureBound({syncArchive:false})
  const seen=[],off=cold.subscribe(r=>{if(r?.result)seen.push(r.result.turns.length)})
  await cold.event('CHAT_CHANGED')
  assert.deepEqual(seen,[0]);off()
  assert.equal((await connect(cold).commit(a.event,p.token)).status,'replay')
  assert.deepEqual(values((await cold.readDatabase()).state),[1,10,10])
  assert.deepEqual(await store.stat(id),head)
  await cold.flushProjectionCache()
 }
})
