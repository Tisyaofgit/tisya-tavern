// f3469974 read/write probe. Real Matrix and desk modules, synthetic storage,
// user and chat. Captures a local request object without sending any network traffic.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
if (!process.argv[2]) throw Error('Pass the local product checkout as argv[2]')
const file=name=>resolve(process.argv[2],'engine',name)
const code=name=>import(pathToFileURL(file(name+'.mjs')).href)
const {createMatrixHost}=await code('host')
const {chatKey}=await code('controller')
const {characterOriginChanges}=await code('character-identity')
const {createPhoneWorkspace}=await code('phone-workspace')
const {phonePersona}=await code('phone-prompt')
const {DIRECTORY_TABLE}=await code('phone-directory')
const {stableId}=await code('common')
const catalog=JSON.parse(readFileSync(file('catalog.json'),'utf8'))
const ctx={chatId:'test',characterId:0,chat:[{is_user:true,mes:'Fixture'}],chatMetadata:{},extensionSettings:{},saveChat:async()=>true}
const disk=new Map(),patches=[],requests=[]
const count={readDatabase:0,commitDatabase:0,get:0,set:0,cas:0}
const storage={
 get:async id=>{count.get++;return structuredClone(disk.get(id))},
 set:async(id,v)=>{count.set++;disk.set(id,structuredClone(v))},
 commit:async(id,n,v)=>{
  if((disk.get(id)?.local_revision??0)!==n)return false
  count.cas++;disk.set(id,structuredClone(v));return true
 }
}
const records=[]
async function measure(step,run) {
 const before={...count},result=await run()
 records.push({step,...Object.fromEntries(Object.keys(count).map(k=>[k,count[k]-before[k]]))})
 return result
}
const name='PROBE_ORIGINAL', updated='PROBE_ALTERED', local='PROBE_PHONE_NAME', secret='PROBE_NOTES'
const cards=[{name,avatar:'twin.png'}]
function open(selection='bound') {
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>catalog,storage,
  persistSettings:async()=>true,persistMetadata:async()=>true})
 const database={
  read:()=>{count.readDatabase++;return host.readDatabase()},
  commit:(p,guard)=>{
   count.commitDatabase++;patches.push(p)
   return host.commitDatabase(p,{assertCurrent:guard})
  }
 }
 const service=createPhoneWorkspace({
  database,getScope:()=>({selection,key:chatKey(ctx),chat:ctx.chat,metadata:ctx.chatMetadata,user:'owner'}),
  getCards:()=>cards,connections:()=>[{id:'profile:local',name:'Local',model:'none'}],
  getPersona:()=>phonePersona({prompts:{},story:{}},{},{}),
  request:async p=>{requests.push(JSON.stringify(p.messages));return '<reply><extra><sms>ok</sms></extra><archive/></reply>'}
 })
 return {host,service}
}
const {host}=open()
await host.ensureBound()
const write=async(operationId,changes)=>{
 const {contextKey,revision}=await host.readDatabase()
 return host.commitDatabase({operationId,contextKey,expectedRevision:revision,changes})
}
const dossier=(id,value)=>({tableId:'T_CHAR_DOSSIER',recordId:id,values:{name:value}})
const people=['saved']
await write('seed',people.flatMap(id=>[dossier(id,name),
 ...characterOriginChanges({entityId:'entity-'+id,dossierId:id,originId:'source-'+id})]))
await assert.rejects(write('duplicate',[dossier('other',name)]),{code:'OBJECT_IDENTITY_EXISTS'})
const row=(rows,id)=>rows.find(r=>r.key===stableId(['person',id]))
const {service}=open()
const original=await measure('firstRead',()=>service.directory())
assert.equal(new Set(original.rows.filter(r=>r.fields.name===name).map(r=>r.key)).size,2)
const saved=row(original.rows,'saved')
const alternate=open('alternate').service
const live=row((await alternate.directory()).rows,'saved')
assert.equal(await measure('adoptOne',()=>service.saveDirectory([saved])),1)
assert.deepEqual(patches[0].changes.map(c=>c.tableId),[DIRECTORY_TABLE])
await assert.rejects(write('bad',[{tableId:'T_SYS_ENTITIES',recordId:'entity-saved',values:{name:updated}}]),{code:'DERIVED_WRITE'})
await write('rename',people.map(id=>dossier(id,updated)))
const now=await host.readDatabase()
for(const id of people){
 assert.equal(now.state.tables.T_CHAR_DOSSIER[id].values.name,updated)
 assert.equal(now.state.tables.T_SYS_ENTITIES['entity-'+id].values.name,updated)
}
const cold=open().service
const latest=await measure('coldRead',()=>cold.directory())
const frozen=row(latest.rows,'saved')
assert.equal(frozen.fields.name,name)
assert.equal(frozen.origins.name,'人物档案')
assert.equal(frozen.key,saved.key)
assert.equal(row((await alternate.directory()).rows,'saved').key,live.key)
assert.equal(await measure('saveAgain',()=>cold.saveDirectory([frozen])),0)
await measure('rejectStaleDraft',()=>assert.rejects(alternate.saveDirectory([live]),{code:'PHONE_DESK_CONFLICT'}))
assert.equal(row((await open('alternate').service.directory()).rows,'saved').fields.name,updated)
const edited=structuredClone(frozen)
Object.assign(edited.fields,{name:local,note:secret})
assert.equal(await measure('manualEdit',()=>cold.saveDirectory([edited])),1)
assert.equal(patches.length,2)
assert.deepEqual(patches[1].changes.map(c=>c.tableId),[DIRECTORY_TABLE])
const manual=row((await open().service.directory()).rows,'saved')
assert.equal(manual.fields.name,local)
assert.equal(manual.origins.name,'手填')
assert.equal(manual.fields.note,secret)
assert.equal((await host.readDatabase()).state.tables.T_CHAR_DOSSIER.saved.values.name,updated)
await cold.saveRoute('profile:local','none',null)
await measure('localSms',()=>cold.reply('builtin/sms',manual.key,'hello'))
assert.equal(requests.length,1)
assert.ok(requests[0].includes(local)&&!requests[0].includes(secret)&&!requests[0].includes(updated))
assert.equal(ctx.chat.length,1)
console.log(JSON.stringify({distinctCardAndDossier:2,adoptedKeepsOldName:true,unadoptedReadsNewName:true,privateNoteOmitted:true,records}))
