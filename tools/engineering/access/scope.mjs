// Product f3469974, synthetic inputs only. No model, network or persistent storage.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
if(!process.argv[2])throw Error('Provide the trusted product checkout path')
const path=part=>resolve(process.argv[2],part)
const load=part=>import(pathToFileURL(path(part+'.mjs')).href)
const {Runtime}=await load('engine/runtime')
const {initializeState}=await load('engine/materials')
const {acceptReply}=await load('engine/reply')
const {recallCharacterFragments}=await load('engine/character-knowledge')
const {historySendFixture}=await load('tests/fixtures/history-send')
const catalog=JSON.parse(readFileSync(path('engine/catalog.json'),'utf8'))
const e=new Runtime(initializeState(catalog,{branch_ref:'main'}))
// Both characters have the same display name and P1 evidence. Only a gets a grant.
for(const id of ['a','b']){
 e.newRecord('T_CHAR_DOSSIER',{name:'小松'},'d-'+id)
 e.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',
  target_table:'T_CHAR_DOSSIER',target_row_uuid:'d-'+id,reference_kind:'record'},'o-'+id)
 e.newRecord('T_SYS_ENTITIES',{kind:'character',name:'小松',origin_record_ref:'o-'+id},id)
 e.newRecord('T_DYN_COGNITION',{name:'认知'+id,subject_ref:id,epistemic_level:'K1',subjective_belief:'看见纸条'},'c-'+id)
}
acceptReply(e,'<reply><title>纸条</title><body>1 两人看见纸条。\n\n2 另一张纸条上有密语。</body><cells/><archive/></reply>','m1')
for(const id of ['a','b'])e.rows('T_DYN_COGNITION')['c-'+id].metadata.archive_source={source_key:'main/m1@1',paragraphs:['P1']}
function grant(p,subject,decision='allow'){
 const [id]=Object.entries(e.rows('T_SYS_SOURCE_FRAGMENTS')).find(([,r])=>r.values.paragraph_id===p)
 e.newRecord('M_ACCESS_RULES',{owner_table:'T_SYS_SOURCE_FRAGMENTS',owner_row_uuid:id,owner_field:'chunk_text',
  audience_kind:'character',audience_entity_ref:subject,permission:'read',decision},[p,subject,decision].join('-'))
}
const read=(subject_ref,branch_ref='main')=>recallCharacterFragments(e,'纸条',{audience:'character',subject_ref,branch_ref})
 .flatMap(h=>h.fragments.map(f=>f.paragraph_id))
const counts={}
function check(label,subject,n,branch){
 const ids=read(subject,branch)
 assert.deepEqual(ids,n?['P1']:[])
 counts[label]=ids.length
}
check('evidenceOnly','a',0)
grant('P2','a')
check('grantOnly','a',0)
grant('P1','a')
check('authorized','a',1)
check('repeat','a',1) // grant survives a read
check('sameNameOther','b',0)
check('otherBranch','a',0,'other')
grant('P1','b')
check('otherAfterOwnGrant','b',1)
grant('P1','a','deny')
check('denied','a',0)
check('unaffectedOther','b',1)
console.log(counts)
// Hold the request between before() and historyInput(), changing only one input.
for(const change of ['none','chat','history']){
 const {host,ctx,send}=await historySendFixture()
 let dispatched=0,prepared=false
 const request=send('normal',{afterPrepare:async()=>{
  prepared=true
  await new Promise(resolve=>setImmediate(resolve))
  if(change==='chat')ctx.chatId='other-chat'
  if(change==='history')ctx.chat[0].mes+='<p>来源已更新。</p>'
 },dispatch:()=>{dispatched++}})
 if(change==='none')assert.equal((await request).accepted,true)
 else{await assert.rejects(request,/变化|切换/);assert.equal(host.accepted(),false)}
 assert.ok(prepared)
 assert.equal(dispatched,change==='none'?1:0)
 console.log({change,prepared,dispatched})
}
