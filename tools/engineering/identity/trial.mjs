// Pinned product, synthetic data, in-memory IndexedDB only.
import assert from 'node:assert/strict'
import {isDeepStrictEqual as equal} from 'node:util'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {api as base,NS,old,overlay,admin,adapter,launchFor,request,characterOriginChanges,D,E,R} from '../atlas/fixture.mjs'
import {bindAuthor} from '../atlas/author.mjs'
import {worldNames} from '../atlas/world-names.mjs'
import {personNames} from '../atlas/names.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {revisionForms} from './forms.mjs'
import {loadStable} from './overlay.mjs'
const root=resolve(process.argv[2])
const load=p=>import(pathToFileURL(resolve(root,p)))
const {objectArchiveIdentity}=await load('engine/object-archive.mjs')
const {programOwnedTable}=await load('engine/prompt-boundary.mjs')
const {prepareMatrixSheets,acceptMatrixSheets}=await load('tables/foundation/engine.js')
const {createBookGateway}=await load('tables/books.js')
const api={...base,objectArchiveIdentity,programOwnedTable,characterOriginChanges,prepareMatrixSheets,acceptMatrixSheets}
const version=await loadStable(root,overlay)
const context=chatId=>({chatId,characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true})
const O='T_STATIC_ORGANIZATIONS',A='T_STATIC_ITEMS_SKILLS',S='T_DYN_ENTITY_STATE',B='T_DYN_RELATIONS_PACTS'
const kinds={person:'阿宁',place:'渡口',organization:'灯会',asset:'钥匙',facility:'钟楼'}
const rows=Object.entries(kinds).flatMap(([kind,name])=>[1,2].map(n=>({action:'create',kind,name,slot:kind+n})))
const initial={intentRef:'batch',steps:rows}
const ctx=context('stable')
const baseline=launchFor(ctx,old)
const seed=await baseline.ensureDatabase()
const scope=seed.state.runtime.scope,owner=ctx.chatMetadata[NS].chat_uid
const disk=()=>admin.get(owner)
const read=()=>launchFor(ctx,version).readDatabase()
const log={}
let allowed=true,refuse=false,canGrant=true,withdraw=false
const ctl=new AbortController(),notifications=[]
const current=()=>allowed&&!ctl.signal.aborted&&ctx.chatMetadata[NS].chat_uid===owner
const docs=new Map()
function bind(){
 const evidence=()=>api.captureMessages(ctx).map(m=>[m.uid,m.role,api.messageSignature(m)])
 const proof=evidence()
 return bindAuthor({api,owner,scope,contextKey:seed.contextKey,principal:api.digest(['editor',proof,scope]),signal:ctl.signal,
  guard:permission=>permission==='identity'&&current()&&api.chatKey(ctx)===seed.contextKey&&equal(proof,evidence()),
  aligned:before=>equal(before.journal.scope,scope)&&proof.every(([,role])=>role==='user'||role==='system')&&
   equal(proof,before.journal.entries.filter(e=>e.role!=='manual').map(e=>[e.uid,e.role,e.signature])),
  launch:store=>launchFor(ctx,version,store),notify:event=>notifications.push(event),
  storage:{get:(...args)=>adapter.get(...args),commit:(...args)=>{
   if(withdraw)canGrant=false
   return refuse?false:adapter.commit(...args)
  }},
  identityAccess:()=>({grant:()=>canGrant&&current(),source:key=>docs.get(key)})})
}
const dispatch=createDispatcher({workspace:createWorkspace({signal:ctl.signal,allowed:()=>false,load:()=>assert.fail()}),
 owners:['WORLD'],allow:current})
async function attach(plan){
 assert.equal(plan.status,'ready')
 await dispatch.preview([plan.unit]).apply()
 return async(intentRef=plan.intentRef)=>(await dispatch.call('world.identity.apply',{intentRef})).receipt
}
async function run(intentRef,steps){return (await attach(await author.objects({intentRef,steps})))()}
const empty=bind()
const createFirst=await attach(await empty.objects({intentRef:'bootstrap',steps:[
 {action:'create',kind:'organization',name:'旧社',slot:'prior'}]}))
const boot=await createFirst()
assert.equal(boot.revision,seed.revision+1)
assert.equal(boot.changed,1)
const prior=await read()
const priorId=Object.keys(prior.state.tables[O])[0]
assert.equal(prior.state.tables[O][priorId].values.name,'旧社')
assert.equal(empty.report().saved,1)
assert.equal(notifications.length,1)
notifications.length=0
log.firstSave={writes:1,atlasVerified:true}
await assert.rejects(baseline.commitDatabase(request(prior,'old-name',[
 {tableId:O,recordId:'another',values:{name:'旧社'}}
])),{code:'OBJECT_IDENTITY_EXISTS'})
ctx.chat.push({is_user:true,mes:'在渡口等。'})
await launchFor(ctx,version).sync()
const author=bind()
const head=await disk()
const stale=await attach(await author.objects(initial))
await admin.set(owner,head)
await assert.rejects(stale(),{code:'ATLAS_PREVIEW_STALE'})
const plan=await author.objects(initial),apply=await attach(plan)
plan.review.items[0].name='替换'
await assert.rejects(apply('wrong'),{code:'IDENTITY_DENIED'})
canGrant=false
await assert.rejects(apply(),{code:'IDENTITY_DENIED'})
canGrant=true
refuse=true
await assert.rejects(apply(),{code:'SAVE_CONFLICT'})
refuse=false
withdraw=true
await assert.rejects(apply(),{code:'SAVE_CONFLICT'})
withdraw=false
canGrant=true
assert.deepEqual(await disk(),head)
assert.equal(notifications.length,0)
const made=await apply()
assert.equal(made.replayed,false)
assert.equal((await apply()).replayed,true)
assert.equal((await bind().objects(initial)).status,'replayed')
await assert.rejects(author.objects({...initial,steps:rows.slice(1)}),{code:'OPERATION_CONFLICT'})
assert.equal(notifications.length,1)
log.batch={rows:made.changed,stale:true,refusal:true,revocation:true,revokedAtWrite:true,replay:true}
const first=await read()
assert.equal(author.identities.report().errors,1)
assert.ok(author.identities.report().checks>1)
const select=(snap,t,name)=>Object.keys(snap.state.tables[t]).filter(id=>snap.state.tables[t][id].values.name===name)
const people=select(first,E,'阿宁'),assets=select(first,A,'钥匙')
assert.equal(people.length,2)
assert.equal(assets.length,2)
const [a,b]=people
const persons=snapshot=>personNames({state:snapshot.state,api,audience:'reader',entities:people,current})
const lookup=persons(first)
assert.equal(lookup.terms.resolve('阿宁').status,'ambiguous')
const left=lookup.person(a),right=lookup.person(b)
assert.notEqual(left.destination,right.destination)
const write=(snap,id,changes)=>launchFor(ctx,version).commitDatabase(request(snap,id,changes))
const tamper=[{tableId:R,recordId:right.link,values:{target_row_uuid:left.destination}}]
await assert.rejects(write(first,'tamper',tamper),{code:'IDENTITY_ORIGIN_CHANGED'})
await assert.rejects(write(first,'fake',[{tableId:O,recordId:'rogue',values:{name:'灯会'}}]),{code:'IDENTITY_DENIED'})
assert.equal((await disk()).local_revision,first.revision)
const copies=[1,2].map(n=>({action:'create',kind:'instance',name:'钥匙',template:{kind:'asset',id:assets[0]},slot:'copy'+n}))
await run('copies',copies)
const second=await read()
const instances=Object.keys(second.state.tables[E]).filter(id=>second.state.tables[E][id].values.instance_name==='钥匙')
assert.equal(instances.length,2)
const requests=[...instances.map(id=>({kind:'instance',id})),...assets.map(id=>({kind:'asset',id})),
 ...select(second,O,'灯会').map(id=>({kind:'organization',id}))]
const words=worldNames({state:second.state,scope:{...scope,audience:'reader'},api,requests,current})
for(const [kind,name] of [['instance','钥匙'],['asset','钥匙'],['organization','灯会']])
 assert.equal(words.resolve({kind,name}).status,'ambiguous')
log.distinct={people:people.length,templates:assets.length,copies:instances.length,protectedOrigins:true}
assert.equal(select(second,'T_STATIC_PLACES','渡口').length,2)
assert.equal(select(second,'T_STATIC_FACILITIES','钟楼').length,2)
assert.equal(select(second,O,'灯会').length,2)
const snapshot=second.state
assert.ok(!scope.audience||scope.audience==='author')
const authorized={...snapshot,runtime:{...snapshot.runtime,scope:{...scope,audience:'author'}}}
const form=revisionForms({state:authorized,api,operationId:'speak',current,grant:id=>people.includes(id)})
const x=form.person(a),y=form.person(b)
const changes=form.propose([
 {person:x,profile:{voice:'低声'},state:{posture:'上山'},relations:[{to:y,values:{attitude_tag:'喜欢'}}]},
 {person:y,profile:{voice:'高声'},state:{posture:'下山'},relations:[{to:x,values:{attitude_tag:'讨厌'}}]}
])
const next=await write(second,'speak',changes)
const tables=next.state.tables
assert.equal(tables[D][left.destination].values.voice,'低声')
assert.equal(tables[D][right.destination].values.voice,'高声')
const pairs=Object.values(tables[B]).map(r=>r.values)
assert.equal(pairs.length,2)
assert.equal(pairs.find(v=>v.subject_ref===a&&v.target_ref===b).attitude_tag,'喜欢')
assert.equal(pairs.find(v=>v.subject_ref===b&&v.target_ref===a).attitude_tag,'讨厌')
await assert.rejects(write(next,'dup',[{tableId:S,recordId:'more',values:{entity_id:a,posture:'坐下'}}]),
 {code:'OBJECT_IDENTITY_EXISTS'})
const rename=(id,name)=>({action:'rename',kind:'person',id,name})
await run('rename',[rename(b,'阿平')])
const own=await read()
assert.equal(persons(own).terms.resolve('阿平').id,b)
assert.equal(persons(own).terms.resolve('阿宁').id,a)
await run('again',[rename(b,'阿宁')])
assert.equal(persons(await read()).terms.resolve('阿宁').status,'ambiguous')
log.forms={changes:changes.length,oppositeDirections:true,uniqueState:true,rename:true}

async function book(uid,recordId,revision=1){
 const d={format:'tisya.matrix-definition/1',kind:'world',id:'moon',revision,name:'月港',
  matrix:{changes:[{tableId:O,recordId,values:{name:'灯会'}}]}}
 const entry={uid,name:d.name,content:JSON.stringify(d)}
 return createBookGateway(()=>({getWorldbook:async()=>[entry]})).readSource({book:'月湾',uid})
}
const adopt=sourceKey=>({action:'adopt',kind:'organization',sourceKey})
docs.set('east',await book(4,'east'))
docs.set('west',await book(5,'west'))
await run('import',[adopt('east'),adopt('west')])
assert.equal(select(await read(),O,'灯会').length,4)
await run('local-name',[{action:'rename',kind:'organization',id:'east',name:'东岸'}])
const unchanged=await disk()
const revokedImport=await author.objects({intentRef:'fresh',steps:[adopt('east'),rows[0]]})
const freshApply=await attach(revokedImport)
docs.set('east',await book(4,'new-coordinate',2))
await assert.rejects(freshApply(),{code:'IDENTITY_REVIEW'})
docs.set('east',await book(4,'east'))
const reuse=await author.objects({intentRef:'reuse',steps:[adopt('east')]})
assert.equal(reuse.status,'reuse')
assert.equal(reuse.review.items[0].name,'东岸')
docs.set('east',await book(4,'east',2))
await assert.rejects(author.objects({intentRef:'amend',steps:[rows[0],adopt('east')]}),{code:'IDENTITY_REVIEW'})
docs.set('other',await book(6,'west'))
await assert.rejects(author.objects({intentRef:'collision',steps:[adopt('other')]}),{code:'IDENTITY_REVIEW'})
assert.deepEqual(await disk(),unchanged)
log.adoption={new:2,keptLocal:true,editionReviewed:true,collisionReviewed:true}

const expected=author.report()
assert.equal(expected.saved,6)
assert.equal(expected.notifications,expected.saved)
assert.equal(expected.replays,1)
allowed=false
assert.equal(author.identities.report(),null)
await assert.rejects(author.objects(initial),{code:'ATLAS_DENIED'})
allowed=true
ctx.chat.pop()
await assert.rejects(author.objects(initial),{code:'ATLAS_DENIED'})
await launchFor(ctx,version).sync()
const rewound=await disk()
assert.equal(rewound.state.tables[O][priorId].values.name,'旧社')
assert.equal(select(rewound,E,'阿宁').length,0)
assert.equal(select(rewound,O,'灯会').length,0)
await assert.rejects(bind().objects(initial),{code:'OPERATION_DETACHED'})
assert.deepEqual(await disk(),rewound)
log.rollback={detached:true,priorIntact:true}
ctl.abort()
await dispatch.dispose()
console.log(JSON.stringify({...log,author:author.report()}))
