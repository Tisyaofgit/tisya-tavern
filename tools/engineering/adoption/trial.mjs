// Two independent synthetic storage owners, one fork, real Matrix transactions.
import assert from 'node:assert/strict'
import {isDeepStrictEqual as equal} from 'node:util'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {api as base,NS,admin,adapter,launchFor,request,overlay,characterOriginChanges,D,E} from '../atlas/fixture.mjs'
import {bindAuthor} from '../atlas/author.mjs'
import {auditAtlas} from '../atlas/audit.mjs'
import {loadStable} from '../identity/overlay.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {sharedProfile} from './shared.mjs'
import {rehearseEditions} from './edition-trial.mjs'
import {bindingRoster} from './bindings.mjs'

const root=resolve(process.argv[2]),version=await loadStable(root,overlay)
const load=file=>import(pathToFileURL(resolve(root,'engine',file+'.mjs')))
const {decode}=await load('common')
const {createConfiguration,identitySlots}=await load('config')
const {createStoryIdentity}=await load('identity')
const {portableCharacterField,projectSharedCharacters,SHARED_CHARACTER_PREFIX}=await load('shared-character-directory')
const api={...base,characterOriginChanges,decode,portableCharacterField,projectSharedCharacters,SHARED_CHARACTER_PREFIX}
const context=chatId=>({chatId,characterId:0,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true})
const home=context('north'),away=context('south'),owner=ctx=>ctx.chatMetadata[NS].chat_uid
const disk=ctx=>admin.get(owner(ctx))
const original=launchFor(home)
let north=await original.commitDatabase(request(await original.ensureDatabase(),'source',[
 {tableId:D,recordId:'card',values:{name:'青洲',voice:'低声',true_name:'CANARY',true_name_lock:'L3',public_identity:'CANARY-STATUS'}},
 ...characterOriginChanges({dossierId:'card',entityId:'actor',originId:'edge'}),
 {tableId:'T_DYN_ENTITY_STATE',recordId:'place',values:{entity_id:'actor',posture:'CANARY-STANCE'}}
]))
await launchFor(away,version).ensureDatabase()
assert.notEqual(owner(home),owner(away))
const profiles=new Map()
let open=true,withdraw=false,refuse=false
const remember=p=>{
 profiles.set(p.sourceId,p)
 return {action:'adopt',kind:'person',namespace:p.namespace,sourceKey:p.sourceId}
}
async function fromHome(){
 let head
 const bundle=await adapter.get(owner(home),{onProjectionHead:h=>{head=h}})
 assert.equal(head.owner,owner(home))
 assert.equal(head.revision,north.revision)
 return remember(sharedProfile({owner:head.owner,bundle,entityId:'actor',api,current:()=>open,grant:()=>true}))
}
const local=await fromHome()
const workshop=await rehearseEditions()
const lead=remember(workshop.read('V1',1))
const guest=remember(workshop.read('V1',2))
const steps=[local,lead,guest]
const ctl=new AbortController(),signals=[]
const dispatch=createDispatcher({workspace:createWorkspace({signal:ctl.signal,allowed:()=>false,load:()=>assert.fail()}),
 owners:['WORLD','CREATE'],allow:()=>open})
const notifications=[]
async function author(ctx){
 const key=owner(ctx),scope=(await disk(ctx)).state.runtime.scope,contextKey=api.chatKey(ctx)
 const evidence=()=>api.captureMessages(ctx).map(m=>[m.uid,m.role,api.messageSignature(m)])
 const proof=evidence()
 return bindAuthor({api,owner:key,scope,contextKey,principal:api.digest(['editor',key,proof]),signal:ctl.signal,
  guard(permission){
   try{return permission==='identity'&&open&&api.chatKey(ctx)===contextKey&&owner(ctx)===key&&equal(proof,evidence())}
   catch{return false}
  },
  aligned:b=>equal(scope,b.journal.scope)&&proof.every(([,r])=>r==='user'||r==='system')&&
   equal(proof,b.journal.entries.filter(e=>e.role!=='manual').map(e=>[e.uid,e.role,e.signature])),
  launch:store=>launchFor(ctx,version,store),notify:event=>notifications.push(event),
  storage:{get:(...args)=>adapter.get(...args),commit:(...args)=>{
   if(withdraw)signals.push('revoked')
   return refuse?false:adapter.commit(...args)
  }},
  identityAccess:()=>{
   const pinned=new Map(profiles)
   return {grant:()=>open,coverage:()=>true,target:()=>open,
    profile:(ns,id)=>pinned.get(id),
    live:(ns,id,v,stamp)=>!signals.length&&profiles.get(id)===pinned.get(id)&&pinned.get(id)?.version===v&&
     pinned.get(id).namespace===ns&&api.digest(pinned.get(id))===stamp}
  }})
}
async function attach(plan){
 assert.equal(plan.status,'ready')
 await dispatch.preview([plan.unit]).apply()
 const id=plan.unit.spec.id
 return async()=> (await dispatch.call(id,{intentRef:plan.intentRef})).receipt
}
const run=async(w,intentRef,steps)=>(await attach(await w.objects({intentRef,steps})))()
const cold=async ctx=>{
 const s=await launchFor(ctx,version).readDatabase()
 assert.equal(auditAtlas(s,{audience:'author',projectMatrixAtlasRecord:api.projectMatrixAtlasRecord}).code,'OK')
 return s
}
const first=await author(away),initial={intentRef:'arrival',steps}
const start=await first.objects(initial)
assert.equal(start.unit.spec.id,'cast.person.adopt')
assert.equal(start.review.rows,9)
assert.doesNotMatch(JSON.stringify(start.review),/CANARY|青洲|轻声/)
const apply=await attach(start),empty=await disk(away)
refuse=true
await assert.rejects(apply(),{code:'SAVE_CONFLICT'})
refuse=false
withdraw=true
await assert.rejects(apply(),{code:'SAVE_CONFLICT'})
withdraw=false
signals.length=0
assert.deepEqual(await disk(away),empty)
assert.equal(notifications.length,0)
assert.equal((await apply()).changed,9)
assert.equal((await apply()).replayed,true)
assert.equal(notifications.length,1)
const arrived=await cold(away)
const destination=(snap,step)=>{
 const match=api.digest([step.namespace,step.sourceKey,step.copy??null])
 const results=Object.entries(snap.state.tables[D]).filter(([,r])=>r.metadata.personAdoption?.association===match)
 assert.equal(results.length,1)
 const [[dossierId,row]]=results
 const entityId=row.metadata.personAdoption.entityId
 assert.equal(api.characterOrigin(snap.state,entityId).dossierId,dossierId)
 return {database:true,entityId,dossierId}
}
const bound=destination(arrived,local),other=destination(arrived,lead)
assert.notEqual(bound.dossierId,other.dossierId)
assert.doesNotMatch(JSON.stringify(arrived.state.tables[D]),/CANARY/)
assert.equal(Object.keys(arrived.state.tables.T_DYN_ENTITY_STATE).length,0)
let settings=0
const config=createConfiguration({getContext:()=>away,persist:async()=>{settings++;return true}})
const roles=createStoryIdentity({config,getContext:()=>away,getHelper:()=>null,
 database:{read:async()=>arrived,commit:async()=>assert.fail(),listSharedCharacters:async()=>assert.fail()}})
await roles.bind(bound)
assert.equal(settings,1)
const list=snapshot=>bindingRoster({snapshot,binding:config.read().story.userBinding,focus:[other,bound,other],api,
 scope:{...snapshot.state.runtime.scope,audience:'reader'},purpose:'cast',current:()=>open,grant:()=>true,fields:['name','voice']})
const roster=await list(arrived)
assert.deepEqual(roster.positions,[0,1,0,1])
assert.deepEqual(roster.items,[{name:'青洲',voice:'低声'},{name:'青洲',voice:'轻声'}])
assert.equal((await (await author(away)).objects(initial)).status,'replayed')
console.log('adoption, refusal, replay and roster verified')
const afterBinding=await disk(away)
assert.equal((await first.objects({intentRef:'reopen',steps})).status,'reuse')
assert.deepEqual(await disk(away),afterBinding)
const rename={action:'rename',kind:'person',id:bound.entityId,name:'渡鸦'}
await run(first,'new-local-name',[rename])
const named=await cold(away)
assert.equal((await identitySlots(away,config.read(),'',named)).tisya_user_name,'渡鸦')
assert.equal((await first.objects({intentRef:'still-local',steps})).status,'reuse')
assert.equal((await cold(home)).state.tables[D].card.values.name,'青洲')
const advance=async(id,values)=>{
 north=await original.commitDatabase(request(north,id,[{tableId:D,recordId:'card',values}]))
 assert.deepEqual(await fromHome(),local)
}
await advance('learn',{voice:'慢慢说'})
const changed=await first.objects({intentRef:'refresh',steps})
assert.equal(changed.review.items[0].outcomes.name,'local')
assert.equal(changed.review.items[0].outcomes.voice,'source')
assert.equal(changed.review.rows,1)
await (await attach(changed))()
const updated=await cold(away)
assert.deepEqual((await list(updated)).items,[{name:'渡鸦',voice:'慢慢说'},{name:'青洲',voice:'轻声'}])
assert.deepEqual(destination(updated,local),bound)

// Fork before the next paragraph. The child inherits the adoption and
// continues to resolve it even though its local storage owner is new.
const child={...away,chatId:'island',chat:[],chatMetadata:{...structuredClone(away.chatMetadata),main_chat:away.chatId}}
assert.equal((await launchFor(child,version).ensureBound()).status,'forked')
assert.notEqual(owner(child),owner(away))
const line=await author(child)
assert.equal((await line.objects({intentRef:'inherited',steps})).status,'reuse')
assert.deepEqual(destination(await cold(child),local),bound)
const frozen=await disk(child)
away.chat.push({is_user:true,mes:'船来得很晚。'})
await assert.rejects(first.objects(initial),{code:'ATLAS_DENIED'})
await launchFor(away,version).sync()
const active=await author(away)
await advance('another-name',{name:'江潮'})
const edition=workshop.read('V2',1)
assert.deepEqual(remember(edition),lead)
const pending=await active.objects({intentRef:'review',steps})
assert.equal(pending.status,'review')
assert.equal(pending.unit,undefined)
assert.equal(pending.review.rows,0)
const conflict=pending.review.items[0]
assert.equal(conflict.outcomes.name,'conflict')
assert.deepEqual(await pending.compare(0),[{key:'name',local:'渡鸦',source:'江潮',result:'conflict'}])
assert.doesNotMatch(JSON.stringify(pending),/江潮|渡鸦/)
assert.equal(pending.review.items[1].action,'update')
const beforeChoice=await disk(away)
const choice={...local,decision:{proof:conflict.proof,fields:{name:'local'}}}
await assert.rejects(active.objects({intentRef:'tampered',steps:[{...choice,decision:{...choice.decision,proof:'x'}}]}),
 {code:'ADOPTION_STALE'})
assert.deepEqual(await disk(away),beforeChoice)
const resolved=await run(active,'accept',[choice,lead,guest])
assert.equal(resolved.changed,2)
const accepted=await cold(away)
assert.deepEqual((await list(accepted)).items,[{name:'渡鸦',voice:'慢慢说'},{name:'白洲',voice:'轻声'}])
assert.equal((await active.objects({intentRef:'again',steps})).status,'reuse')
assert.equal(Object.keys(accepted.state.tables[D]).length,3)
assert.deepEqual(await disk(child),frozen)
const sourceAfter=await disk(home)
assert.equal(sourceAfter.state.tables[D].card.values.name,'江潮')
assert.equal(sourceAfter.state.tables.T_DYN_ENTITY_STATE.place.values.posture,'CANARY-STANCE')
console.log('local lifetime, source update and branch verified')

const copy={...local,copy:'twin'}
await run(active,'explicit-second',[copy])
const double=await cold(away)
assert.notEqual(destination(double,copy).entityId,bound.entityId)
assert.equal((await active.objects({intentRef:'copy-again',steps:[copy]})).status,'reuse')
assert.equal(Object.keys(double.state.tables[D]).length,4)
away.chat.pop()
await assert.rejects(active.objects(initial),{code:'ATLAS_DENIED'})
await launchFor(away,version).sync()
const restored=await cold(away),resume=await author(away)
assert.deepEqual((await list(restored)).items,(await list(updated)).items)
assert.equal(Object.keys(restored.state.tables[D]).length,3)
assert.equal((await resume.objects({intentRef:'after-rewind',steps})).status,'review')
await assert.rejects(resume.objects({intentRef:'explicit-second',steps:[copy]}),{code:'OPERATION_DETACHED'})
assert.deepEqual(await disk(child),frozen)
assert.deepEqual(await disk(home),sourceAfter)
assert.equal(settings,1)
assert.equal(notifications.length,5)
assert.equal(first.report().saved,3)
assert.equal(active.report().saved,2)
assert.equal(first.report().replays,1)
ctl.abort()
await dispatch.dispose()
console.log(JSON.stringify({workshop:workshop.report,initialRows:start.review.rows,positions:roster.positions.length,people:roster.items.length,
 saved:notifications.length,bound:settings,refusal:true,revokedAtWrite:true,replayed:true,localKept:true,
 changedSource:true,conflictReviewed:true,explicitCopy:true,rollback:true,otherOwnersIntact:true}))
