import assert from 'node:assert/strict'
import {isDeepStrictEqual as equal} from 'node:util'
import {api,NS,trial,admin,adapter,launchFor,request,characterOriginChanges,indexedAtlas,
 createMatrixAtlas,projectMatrixAtlasRecord,D,E} from './fixture.mjs'
import {createWindows} from './windows.mjs'
import {bindHistory} from './history.mjs'
import {auditAtlas} from './audit.mjs'
import {verifyOrigins} from './origins.mjs'

const log={}
const root={chatId:'parent',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
const owner=ctx=>ctx.chatMetadata[NS].chat_uid
const disk=ctx=>admin.get(owner(ctx))
const host=launchFor(root)
const alias=(recordId,sequence,text_value)=>({tableId:'M_LIST_VALUES',recordId,
 values:{owner_table:D,owner_row_uuid:'a',owner_field:'aliases',item_type:'text',value_state:'known',sequence,text_value}})
const seed=await host.commitDatabase(request(await host.ensureDatabase(),'seed',[
 {tableId:D,recordId:'a',values:{name:'Common',true_name:'PRIVATE_TRUE_NAME',true_name_lock:'L3',aliases:['alias','private']}},
 alias('alias',1,'鸢尾 Iris'),alias('private',2,'PRIVATE_TRUE_NAME'),
 ...characterOriginChanges({entityId:'e',originId:'r',dossierId:'a'})]))
const scope=seed.state.runtime.scope
const windows=createWindows()
let reads=0,writes=0
const storage={
 get(...args){reads++;return adapter.get(...args)},
 async commit(...args){const ok=await adapter.commit(...args);if(ok)writes++;return ok}
}
const bind=(ctx,audience='author',options={})=>bindHistory({api,scope,context:()=>ctx,storage,
 actor:'observer',audience,entity:'e',granted:()=>true,launch:store=>launchFor(ctx,trial,store),...options})
function surface(){
 let card=null
 const view=windows.window(next=>{card=next})
 return {view,card:()=>card,show:(...args)=>view.show(bind(...args))}
}
const a=surface(),b=surface(),reader=surface()
const sorted=rows=>rows.sort((a,b)=>a.id.localeCompare(b.id))
async function cold(ctx,name){
 const snap=await launchFor(ctx).readDatabase()
 assert.equal(snap.state.tables[D].a.values.name,name)
 assert.equal(snap.state.tables[E].e.values.name,name)
 assert.equal(auditAtlas(snap,{audience:'author',projectMatrixAtlasRecord}).code,'OK')
 assert.equal(verifyOrigins(snap.state,api).checked,1)
 assert.ok(equal(sorted(indexedAtlas(snap).catalog()),sorted(createMatrixAtlas(snap).catalog())))
 return snap
}
async function anchor(ctx,text){
 ctx.chat.push({is_user:true,mes:text})
 await launchFor(ctx).sync()
}
await anchor(root,'parent only')
const authorCard=name=>({name,trueName:'PRIVATE_TRUE_NAME'})
const start=await disk(root)
assert.ok(await a.show(root))
assert.deepEqual(a.card(),authorCard('Common'))
assert.ok(await reader.show(root,'reader'))
assert.deepEqual(reader.card(),{name:'Common'})
assert.equal(reader.view.matches('PRIVATE'),false)
assert.equal(reader.view.matches('PRIVATE_TRUE_NAME'),false)
assert.equal(reader.view.matches(' 鸢尾   ＩＲＩＳ '),true)
assert.throws(()=>reader.view.form(),{code:'ATLAS_DENIED'})
assert.ok(equal(await disk(root),start))
assert.equal(writes,0)
assert.equal(reads,2)
const original=a.view.form()
const [written,duplicate]=await Promise.all([
 original.save('name-change','Parent'),original.save('name-change','Parent')])
assert.deepEqual(written,duplicate)
assert.equal(written.changed,1)
assert.equal(reader.card(),null)
assert.equal(reader.view.matches('鸢尾 Iris'),false)
assert.equal(writes,1)
const parent=await cold(root,'Parent')
const fixed=await disk(root)
const child={...root,chatId:'child',chat:[],chatMetadata:{...structuredClone(root.chatMetadata),main_chat:root.chatId}}
assert.equal((await launchFor(child).ensureBound()).status,'forked')
assert.notEqual(owner(child),owner(root))
const fork=await cold(child,'Common')
assert.equal(parent.revision,fork.revision)
assert.deepEqual(parent.state.runtime.scope,fork.state.runtime.scope)
assert.notEqual(parent.contextKey,fork.contextKey)
assert.equal(fork.state.runtime.receipts['name-change'],undefined)
assert.ok(fork.state.runtime.receipts.seed)
assert.ok(equal(await disk(root),fixed))
log.fork={sameScope:true,sameRevision:true,differentOwners:true,onlySharedPrefix:true}
console.log('fork ok')

assert.ok(await a.show(root))
assert.ok(await b.show(child))
assert.equal(a.card().name,'Parent')
assert.equal(b.card().name,'Common')
const old=a.view.form()
const switchToChild=a.show(child,'reader')
assert.equal(a.card(),null)
assert.equal(a.view.matches('Parent'),false)
assert.ok(await switchToChild)
assert.deepEqual(a.card(),{name:'Common'})
await assert.rejects(old.save('old','wrong'),{code:'ATLAS_HISTORY_STALE'})
assert.equal(writes,1)
assert.ok(await a.show(root))
await anchor(child,'child only')
windows.changed(owner(child))
assert.equal(b.card(),null)
assert.equal(a.card().name,'Parent')
assert.ok(await b.show(child))
const sameNumber=b.view.form()
// Replacement of the very same bytes still produces a different durable head.
const oldPackage=await disk(child),oldHead=await admin.stat(owner(child))
await admin.set(owner(child),oldPackage)
const newHead=await admin.stat(owner(child))
assert.equal(newHead.revision,oldHead.revision)
assert.notEqual(newHead.token,oldHead.token)
await assert.rejects(sameNumber.save('stale','wrong'),{code:'SAVE_CONFLICT'})
assert.ok(equal(await disk(child),oldPackage))
assert.equal(b.card(),null)
assert.equal(writes,1)
assert.ok(await b.show(child))
assert.ok(await reader.show(child,'reader'))
const edit=b.view.form()
await edit.save('name-change','Child')
assert.equal(writes,2)
assert.equal(reader.card(),null)
assert.equal(a.card().name,'Parent')
const beforeAlias=await cold(child,'Child')
const aliasChange=request(beforeAlias,'child-alias',[alias('alias',1,'白鸢尾')])
const revised=await launchFor(child).commitDatabase(aliasChange)
windows.changed(owner(child))
const repeated=await launchFor(child).commitDatabase(aliasChange)
assert.equal(repeated.receipt.replayed,true)
assert.equal(repeated.revision,revised.revision)
assert.ok(await reader.show(child,'reader'))
assert.equal(reader.view.matches('白鸢尾'),true)
assert.equal(reader.view.matches('鸢尾 Iris'),false)
assert.equal(a.view.matches('白鸢尾'),false)
assert.equal(a.view.matches('鸢尾 Iris'),true)
const edited=await cold(child,'Child')
assert.ok(equal(await disk(root),fixed))
log.edits={writes,sameNumberRejected:true,otherHistoryUnchanged:true}
console.log('edits ok')
// Withdrawal is an observed change before the journal is synchronized.
assert.ok(await b.show(child))
const pending=b.view.form(),preRollback=await disk(child)
child.chat.pop()
reader.view.clear()
await assert.rejects(pending.save('bad-anchor','wrong'),{code:'ATLAS_HISTORY_STALE'})
assert.equal(b.card(),null)
const projected=await cold(child,'Common')
assert.equal(projected.revision,edited.revision)
assert.ok(await b.show(child))
assert.equal(b.card().name,'Common')
assert.equal(b.view.matches('白鸢尾'),false)
assert.equal(b.view.matches('鸢尾 Iris'),true)
assert.throws(()=>b.view.form(),{code:'ATLAS_DENIED'})
assert.ok(equal(await disk(child),preRollback))
assert.equal(preRollback.state.tables[D].a.values.name,'Child')
windows.changed(owner(child))
await launchFor(child).sync()
const rewound=await cold(child,'Common')
assert.equal(rewound.revision,edited.revision+1)
assert.equal(rewound.state.runtime.receipts['name-change'],undefined)
assert.equal(rewound.state.tables.M_LIST_VALUES.alias.values.text_value,'鸢尾 Iris')
assert.equal(rewound.state.runtime.receipts['child-alias'],undefined)
log.aliases={normalizedMatch:true,restrictedNameHidden:true,childOnly:true,aliasWrites:1,replayed:true,rolledBack:true}
const after=await disk(child)
assert.ok(after.database_operations['name-change'])
assert.ok(await b.show(child))
await assert.rejects(b.view.form().save('name-change','Child'),{code:'OPERATION_DETACHED'})
assert.ok(equal(await disk(child),after))
assert.equal(writes,2)
assert.equal(a.card().name,'Parent')
assert.ok(equal(await disk(root),fixed))
log.rollback={sameRevisionBeforeSync:true,viewAheadOfDisk:true,detachedRejected:true,parentIntact:true}

// Lose access at the last compare-and-write, then switch history after
// another transaction has been accepted but before the host hears back.
function pause(){
 const reached=Promise.withResolvers(),resume=Promise.withResolvers()
 return {at:reached.promise,go:resume.resolve,async wait(){reached.resolve();await resume.promise}}
}
const stop=pause(),delayed={...storage,async commit(...args){await stop.wait();return storage.commit(...args)}}
assert.ok(await b.show(child,'author',{storage:delayed}))
const denied=b.view.form().save('revoked','no')
await stop.at
b.view.clear()
assert.equal(b.card(),null)
stop.go()
await assert.rejects(denied,{code:'ATLAS_HISTORY_STALE'})
assert.equal(writes,2)
assert.ok(equal(await disk(child),after))
const late=pause()
const slow={...storage,async commit(...args){const ok=await storage.commit(...args);assert.ok(ok);await late.wait();return ok}}
assert.ok(await b.show(child,'author',{storage:slow}))
const acknowledged=b.view.form().save('after-rollback','After')
await late.at
assert.ok(await b.show(root,'reader'))
late.go()
await assert.rejects(acknowledged,{code:'ATLAS_HISTORY_STALE'})
assert.equal(writes,3)
assert.equal(b.view.report().late,1)
assert.deepEqual(b.card(),{name:'Parent'})
assert.ok(equal(await disk(root),fixed))
const final=await cold(child,'After')
assert.ok(final.state.runtime.receipts['after-rollback'])
assert.equal(final.revision,rewound.revision+1)
log.delivery={preCommitRevocationRejected:true,lateSavedOnlyInOriginal:true,otherHistoryUnchanged:true}
for(const {view,card} of [a,b,reader]){
 view.close()
 assert.equal(card(),null)
 assert.doesNotMatch(JSON.stringify(view.report()),/PRIVATE|Parent|Child|After|observer|main/)
}
assert.equal(windows.report().windows,0)
console.log(JSON.stringify({...log,reads,writes,live:0},null,2))
