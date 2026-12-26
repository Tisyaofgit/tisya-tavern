import test from 'node:test'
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
  async commit(p,{assertCurrent}){
   options.before?.();assertCurrent();options.writes++
   const receipt=e.transaction(p.operationId,p,()=>{
    assert.equal(p.expectedRevision,e.data.runtime.revision)
    for(const c of p.changes)for(const [k,v]of Object.entries(c.values)){
     e.set([c.tableId,c.recordId,k,[]],v)
     if(options.fail&&c.recordId==='second')throw Error('PRIVATE_WRITE')
    }
    return {source:p.source}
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
test('Matrix host serializes two confirmations, reopens with the same receipt, and rejects a competing revision',async()=>{
 const disk=new Map(),ctx={chatId:'trip',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}}
 const storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v)),
  commit:async(k,r,v)=>{if((disk.get(k)?.local_revision??0)!==r)return false;disk.set(k,structuredClone(v));return true}}
 const launch=()=>createMatrixHost({manualReview:true,getContext:()=>ctx,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true})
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
