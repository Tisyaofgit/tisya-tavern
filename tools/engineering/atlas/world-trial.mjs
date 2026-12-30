// Pinned, isolated fake-indexeddb with the previous atlas trial. The caller
// can confirm a prepared operation but cannot inject a different patch.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {api as base,NS,trial,admin,adapter,launchFor,request,projectMatrixAtlasRecord} from './fixture.mjs'
import {bindAuthor} from './author.mjs'
import {auditAtlas} from './audit.mjs'
import {worldNames} from './world-names.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'
import {createWorkspace} from '../store/workspace.mjs'
const load=p=>import(pathToFileURL(resolve(process.argv[2],p)))
const {Runtime}=await load('engine/runtime.mjs')
const {applyMatrixChanges}=await load('tables/foundation/engine.js')
const {assertObjectUniqueness}=await load('engine/object-identity.mjs')
const api={...base,Runtime,applyMatrixChanges,assertObjectUniqueness}
const ctx={chatId:'names',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
const P='T_STATIC_PLACES',O='T_STATIC_ORGANIZATIONS',L='M_LIST_VALUES'
const host=launchFor(ctx)
const seed=await host.commitDatabase(request(await host.ensureDatabase(),'seed',[
 {tableId:P,recordId:'east',values:{name:'东岸'}},
 {tableId:P,recordId:'west',values:{name:'西岸'}},
 {tableId:P,recordId:'old',values:{name:'王宫',parent_place_ref:'east',aliases:['english']}},
 {tableId:P,recordId:'new',values:{name:'王宫',parent_place_ref:'west'}},
 {tableId:O,recordId:'guild',values:{name:'灯会',full_name:'渡口灯会'}},
 {tableId:L,recordId:'english',values:{owner_table:P,owner_row_uuid:'old',owner_field:'aliases',
  item_type:'text',value_state:'known',sequence:1,text_value:'Palace'}}
]))
const scope=seed.state.runtime.scope,owner=ctx.chatMetadata[NS].chat_uid
const disk=()=>admin.get(owner)
const requests=['old','new','east','west'].map(id=>({kind:'place',id})).concat({kind:'organization',id:'guild'})
const place=(name,bank)=>({kind:'place',name,...(bank?{within:[bank]}:{})})
let allowed=true,refuse=false
const ctl=new AbortController(),notifications=[]
const current=()=>allowed&&!ctl.signal.aborted&&!ctx.chat.length&&ctx.chatMetadata[NS].chat_uid===owner
const author=bindAuthor({owner,scope,api,principal:'editor',contextKey:seed.contextKey,
 signal:ctl.signal,guard:permission=>permission==='names'&&current(),
 launch:store=>launchFor(ctx,trial,store),notify:event=>notifications.push(event),
 storage:{get:(...args)=>adapter.get(...args),commit:(...args)=>refuse?false:adapter.commit(...args)},
 nameAccess:()=>({requests,coverage:current,grant:({recordId})=>current()&&['old','guild'].includes(recordId)})})
const target=place('王宫','东岸')
const edits=[{target,rename:'旧王宫',replace:[{from:'Palace',to:'Old Palace'}],add:['王宫','故宫','故宫']},
 {target:{kind:'organization',name:'渡口灯会'},add:['灯社']}]
const dispatch=createDispatcher({workspace:createWorkspace({signal:ctl.signal,allowed:()=>false,load:()=>assert.fail()}),
 owners:['WORLD'],allow:current})
const attach=async plan=>{
 await dispatch.preview([plan.unit]).apply()
 return async (intentRef=plan.intentRef)=>(await dispatch.call('world.names.apply',{intentRef})).receipt
}
async function cold(){
 const snap=await launchFor(ctx).readDatabase()
 assert.equal(auditAtlas(snap,{audience:'author',projectMatrixAtlasRecord}).code,'OK')
 return worldNames({state:snap.state,scope:{...scope,audience:'reader'},requests,api,current})
}
const first=await disk()
const blocked=await author.names(edits)
assert.equal(blocked.review.rows,6)
assert.deepEqual(await disk(),first)
const attempt=await attach(blocked)
await assert.rejects(attempt('wrong'),{code:'WORLD_NAME_DENIED'})
await admin.set(owner,first)
await assert.rejects(attempt(),{code:'ATLAS_PREVIEW_STALE'})
const plan=await author.names(edits),apply=await attach(plan)
const ready=await disk()
refuse=true
await assert.rejects(apply(),{code:'SAVE_CONFLICT'})
refuse=false
assert.deepEqual(await disk(),ready)
assert.equal(notifications.length,0)
plan.review.items[0].to='tampered'
const saved=await apply()
assert.equal(saved.replayed,false)
assert.equal((await apply()).replayed,true)
assert.equal(author.report().saved,1)
assert.equal(notifications.length,1)
const now=await cold()
assert.deepEqual(now.resolve(place('王宫')),{status:'ambiguous'})
assert.deepEqual(now.read([target,place('故宫'),place('Old Palace')]),{
 status:'matched',items:[{kind:'place',label:'旧王宫'}],positions:[0,0,0]})
assert.deepEqual(now.resolve(place('Palace')),{status:'unavailable'})
assert.deepEqual(now.resolve({kind:'organization',name:'灯社'}),{status:'matched',id:'guild'})
const noChange=await author.names([{target,add:['Ｏｌｄ　Ｐａｌａｃｅ']}])
assert.equal(noChange.review.rows,0)
assert.equal(noChange.unit,undefined)
const extra=await author.names([{target,replace:[{from:'Old Palace',to:'Hall'}]}])
const replace=await attach(extra)
assert.equal(extra.review.rows,1)
assert.equal((await replace()).replayed,false)
const renamed=await cold()
assert.deepEqual(renamed.resolve(place('Old Palace')),{status:'unavailable'})
assert.deepEqual(renamed.resolve(place('Hall')),{status:'matched',id:'old'})
const revoked=await attach(await author.names([{target,add:['未批准']}]))
allowed=false
await assert.rejects(revoked(),{code:'BASE_DENIED'})
assert.equal(notifications.length,2)
assert.equal(author.report().saved,2)
ctl.abort()
await dispatch.dispose()
console.log(JSON.stringify({batchRows:plan.review.rows,replay:true,staleRejected:true,refusalAtomic:true,
 coldRead:true,childOnly:true,noOp:true,revoked:true,...author.report()}))
