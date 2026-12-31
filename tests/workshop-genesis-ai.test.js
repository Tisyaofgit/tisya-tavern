import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {KEY,emptyConfig,defaultWorld,worldKey,createStore} from '../config/core.js'
import {createHost} from '../config/host.js'
import {pairedPreset} from '../tables/paired-preset.js'
import {genesisForms} from '../engine/genesis-forms.mjs'
import {project,genesisMessages,genesisReply,createGenesisAI} from '../engine/genesis-ai.mjs'
import {recordOpinion,citeOpinions,registerSheet,newDraft,selectForm,setPartEnabled,review,confirmCore,revise,cell} from '../engine/atelier/genesis.mjs'
const registry=genesisForms({schema:Object.fromEntries(catalog.tables.map(t=>[t.id,t]))})
const preset=pairedPreset({task:'tableGenesis',configuration:{world:defaultWorld()}})
function draft(approved=false){
 const d=registerSheet(newDraft(),registry.forms)
 d.source='PRIVATE_DRAFT'
 d.notes=['第一次修改','第二次修改']
 d.refs=['V3']
 d.references=[{uid:'V3',title:'被勾选的',values:{plan:'可用方案',secret:'PRIVATE_HIDDEN'}},{uid:'V9',title:'PRIVATE_HIDDEN'}]
 if(approved){
  for(const k of ['tags','plan','unique','anchor'])revise(d,k,'已核定'+k)
  confirmCore(d)
 }
 return d
}
const send=(d,stage,keys=[],batch='')=>genesisMessages({d,stage,registry,preset,keys,batch}).map(m=>m.content).join('\n')
const answer=(cells='',archive='',actions='')=>'<reply><body>1. 正文。</body><extra><cells>'+cells+'</cells><vars/></extra><archive>'+archive+'</archive><proposals/><actions>'+actions+'</actions></reply>'
const choices='记下|写上名字|保留痕迹\n擦去|不留名字|失去证明'
test('former IDs select one character or relationship meaning and never inject the lookup aliases',()=>{
 const d=draft(true)
 d.mind={use:true,base:[{},{},{自持:24},{克制:72}],owner:['character','relation','character','character'],
  pins:[['character','style.restrained'],['character','persona.restrained'],
   ['relation','plot.childhood_sweethearts'],['relation','幼驯染']],counterpart:'旧识'}
 cell(d,'diction').tags=[{id:'style.restrained',label:'PRIVATE_OLD_LABEL'},{id:'persona.restrained',label:'极致克制'}]
 revise(d,'character_tag_ids','["style.restrained","persona.restrained","world.soul_swap"]')
 review(d,'character_tag_ids','pass')
 const before=structuredClone(d),{trace,pins,coords}=project(d.mind,registry)
 assert.deepEqual(pins,{character:['persona.restrained'],relation:['relation.childhood']})
 assert.deepEqual(coords.character,{自持:24,冲突自制:72})
 assert.deepEqual(trace.filter(t=>t.来源==='手选').map(t=>t.槽).sort(),['persona.core','relation.core'])
 const text=send(d,'profile')
 assert.match(text,/relation\.childhood/)
 assert.match(text,/persona\.restrained/)
 assert.match(text,/world\.body_swap/)
 assert.doesNotMatch(text,/style\.restrained|plot\.childhood_sweethearts|world\.soul_swap|幼驯染|PRIVATE_OLD_LABEL|style\.prose/)
 assert.deepEqual(d,before)
})
test('four poles use actual dispatch. Draft input never reads other subjects, unselected references or book entries',()=>{
 const d=draft()
 d.mind={use:true,owner:['character','relation','relation','character'],base:[{内敛:75,迂回:70},{},{},{}],pins:[['character','voice.terse']],counterpart:'乙'}
 const trace=project(d.mind,registry).trace
 assert.ok(trace.some(t=>t.来源==='坐标候选'&&t.键==='dynamic.cold_control'))
 assert.ok(trace.some(t=>t.来源==='手选'&&t.键==='voice.terse'))
 const t=send(d,'discuss')
 for(const s of ['[GENESIS.DESIGN]','PRIVATE_DRAFT','可用方案','第一次修改','第二次修改','本轮没有可填栏','冷淡控场','寡言惜字'])assert.ok(t.includes(s),s)
 assert.doesNotMatch(t,/PRIVATE_HIDDEN|手机 · 人物联络档案/)
 d.mind.use=false
 assert.doesNotMatch(send(d,'discuss'),/dynamic\.cold_control|voice\.terse/)
 const {choices:out}=genesisReply({d,stage:'discuss',registry,raw:answer('','',choices)})
 assert.equal(out[1].text,'不留名字')
 assert.throws(()=>genesisReply({d,stage:'discuss',registry,raw:answer('【网络账号】\n11：甲','',choices)}))
})
test('core has mapped rows independent of profile switches. Selection, locks and grouped repair are enforced on both sides',()=>{
 const d=draft()
 setPartEnabled(d,'P04',false)
 const core=send(d,'core')
 assert.match(core,/45：性格核心标签/)
 assert.match(core,/93：不可替代选择/)
 const title=registry.forms.find(f=>f.id==='T_CHAR_DOSSIER').title
 const r=genesisReply({d,stage:'core',registry,raw:answer('【'+title+'】\n45：随和\n93：避席','',choices)})
 assert.equal(r.values.tags,'随和')
 assert.equal(r.values.unique,'避席')
 const p=draft(true)
 selectForm(p,'X_SOCIAL_ACCOUNTS',2)
 selectForm(p,'X_PHONE_DIRECTORY',1)
 revise(p,'X_PHONE_DIRECTORY.address','PRIVATE_ADDRESS')
 review(p,'X_PHONE_DIRECTORY.address','pass')
 selectForm(p,'X_PHONE_DIRECTORY',0)
 const profile=send(p,'profile')
 assert.match(profile,/【网络账号／2】/)
 assert.doesNotMatch(profile,/PRIVATE_ADDRESS/)
 const key='X_SOCIAL_ACCOUNTS.2.name'
 const parse=(raw,stage='profile',keys=[])=>genesisReply({d:p,stage,keys,registry,raw})
 const form='【网络账号／2】\n11：更名'
 assert.equal(parse(answer(form)).values[key],'更名')
 assert.throws(()=>parse(answer('',form)))
 assert.throws(()=>parse(answer(form+'\n20：-5')))
 assert.throws(()=>parse(answer(form+'\n19：大家可见')))
 revise(p,key,'旧名');p.cells[key].note='再改一次';review(p,key,'return')
 const batch=send(p,'repair',[key],'一同修改')
 assert.match(batch,/再改一次/)
 assert.match(batch,/一同修改/)
 assert.doesNotMatch(batch,/【网络账号／1】|20：粉丝数量/)
 assert.equal(parse(answer(form),'repair',[key]).values[key],'更名')
 assert.throws(()=>parse(answer(form+'\n14：夹带'),'repair',[key]))
 assert.throws(()=>parse(answer(form.replace('／2','／1')),'repair',[key]))
 assert.throws(()=>send(p,'repair',[key,'name']))
})

function hostFixture(modify=()=>{},limit=0){
 const data=emptyConfig(),c={
  chatId:'synthetic',characterId:0,characters:[{name:'PRIVATE_NAME',avatar:'PRIVATE_AVATAR'}],chatMetadata:{},
  chat:[{mes:'PRIVATE_HISTORY'}],powerUserSettings:{persona_description:'PRIVATE_PROFILE'},extensionSettings:{[KEY]:data},
  chatCompletionSettings:{model:'fixture-model',chat_completion_source:'openai'},getChatCompletionModel:s=>s.model,
  getRequestHeaders:()=>({}),substituteParams:()=>{throw Error('No host macro expansion')}
 }
 data.worlds[worldKey(c)]=defaultWorld()
 data.worlds[worldKey(c)].context.maxInputTokens=limit
 const store=createStore({getContext:()=>c,persist:async()=>true})
 const host=createHost({getContext:()=>c,getSource:()=>null,store,createParameters:async(s,model,type,messages)=>{
  const generate_data={messages,model,tools:[{}],stream:true}
  modify(generate_data)
  return {generate_data}
 }})
 let live=true
 const api=createGenesisAI({read:async()=>registry,host,current:()=>live})
 return {c,api,stop:()=>{live=false}}
}
test('real task preset → one consented host request with exact text, no chat, no automatic dispatch, no replay',async t=>{
 const {api}=hostFixture()
 const d=draft()
 let payload
 t.mock.method(globalThis,'fetch',async (_,o)=>{
  payload=JSON.parse(o.body)
  return Response.json({choices:[{message:{content:answer('','',choices)}}]})
 })
 const packet=await api.prepare(d,'discuss')
 assert.equal(payload,undefined)
 assert.equal(packet.ready,true,packet.target)
 assert.doesNotMatch(JSON.stringify(packet),/PRIVATE_(NAME|AVATAR|HISTORY|PROFILE|HIDDEN)/)
 const raw=await api.send(packet)
 assert.deepEqual(payload.messages,packet.messages)
 assert.equal(payload.tools,undefined)
 assert.equal(payload.stream,false)
 assert.equal((await api.reply(d,'discuss',[],raw)).choices.length,2)
 await assert.rejects(api.send(packet))
 assert.equal(globalThis.fetch.mock.callCount(),1)
})
test('changed draft packet, model, scope or external override cannot send, late replies cannot be adopted',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('do not send')})
 const d=draft()
 for(const change of ['model','chat','preview','settings','close','rewrite']){
  const {api,c,stop}=hostFixture(p=>{if(change==='rewrite')p.messages[0].content='other'})
  const p=await api.prepare(d,'discuss')
  if(change==='chat')c.chatId='different'
  if(change==='model')c.chatCompletionSettings.model='changed'
  if(change==='preview')p.messages.pop()
  if(change==='settings')c.chatCompletionSettings.temperature=1
  if(change==='close')stop()
  await assert.rejects(api.send(p))
 }
 assert.equal(globalThis.fetch.mock.callCount(),0)
})

test('optional native portrait and voice prompts are registered independently and check language',()=>{
 const p=draft(true)
 const input=()=>send(p,'profile')
 assert.doesNotMatch(input(),/【创世声画文字】/)
 selectForm(p,'portrait',1)
 assert.match(input(),/【创世声画文字】\\n1：立绘/)
 const parse=cells=>genesisReply({d:p,stage:'profile',registry,raw:answer('【创世声画文字】\n'+cells)})
 assert.throws(()=>parse('1：正面站立'))
 assert.throws(()=>parse('2：Quiet voice.'))
 selectForm(p,'voicePrompt',1)
 const v=parse('1：Front view.\n2：Quiet voice.').values
 assert.equal(v.portrait,'Front view.')
 assert.equal(v.voicePrompt,'Quiet voice.')
})

import {historyId,relationId,assignPerson,verifyStory} from '../engine/atelier/genesis-cast.mjs'
import {archive,selectedRows,editionPerson,toPerson} from '../engine/atelier/genesis.mjs'
import {exportPersonEdition,previewPersonEdition} from '../engine/atelier/genesis-transfer.mjs'

test('registered prehistory and cast keep identity, timeline, explicit consent and per-person isolation through an edition',()=>{
 const d=draft(true)
 const pass=(k,v)=>{revise(d,k,v);review(d,k,'pass')}
 pass('name','丁月')
 d.refDate='2026-04-01'
 selectForm(d,historyId,1)
 selectForm(d,relationId,1)
 assignPerson(d,0,'张屿')
 assert.throws(()=>assignPerson(d,0,'丁月'),/同名/)
 const prompt=send(d,'profile')
 assert.match(prompt,/前史分配/);assert.match(prompt,/张屿/)
 const rows=selectedRows(d)
 const f=(table,row)=>rows.find(r=>r.table===table&&r.row===row).key
 assert.throws(()=>verifyStory(d,rows,{[f(historyId,7)]:'另一人'}),/未登记/)
 assert.throws(()=>verifyStory(d,rows,{[f(historyId,5)]:'2027-04-01'}),/开局/)
 assert.throws(()=>verifyStory(d,rows,{birth_time:'2001-02-29'}),/出生日期/)
 assert.throws(()=>verifyStory(d,rows,{[f(relationId,4)]:'丁月'}),/关系双方/)
 assert.throws(()=>pass('cast.2.true_name','N/A'),/补写/)
 pass('cast.2.true_name','张屿')
 for(const [i,v] of [[3,'丁月'],[4,'张屿'],[5,'同学']])pass(f(relationId,i),v)
 for(const [i,v] of [[1,'第一班船'],[4,'丁月'],[5,'2010-03-01'],[7,'张屿'],[8,'逃课去渡口'],[9,'扣了操行分'],[10,'到现在还会背潮汐表']])pass(f(historyId,i),v)
 assert.throws(()=>assignPerson(d,0,'何苗'),/已有稿件/)
 selectForm(d,relationId,0)
 assert.doesNotMatch(send(d,'profile'),/cast\.2\.true_name|同学/)
 selectForm(d,relationId,1)
 const saved=archive(d,[],true)
 assert.equal(saved.records.filter(x=>x.tableId===historyId).length,1)
 const friend=editionPerson(saved,2)
 assert.equal(friend.values.name,'张屿')
 assert.equal(toPerson(friend,1).values.name,'张屿')
 assert.deepEqual(toPerson(friend,1).linked,[[],[],[]])
 assert.ok(!Object.hasOwn(friend.values,'plan'))
 assert.throws(()=>editionPerson(saved,3),/重新选择/)
 const imported=previewPersonEdition(exportPersonEdition(saved),registry)
 assert.equal(imported.skipped,0)
 assert.equal(imported.draft.cells['cast.2.true_name'].status,'review')
 assert.equal(imported.draft.cast[0],'张屿')
 assert.equal(imported.draft.refDate,d.refDate)
})

test('atlas names authorize references in a companion draft only while selected, including history validation',()=>{
 const d=draft(true)
 d.refs=[];d.companion=true;d.atlasPeople=['林予']
 revise(d,'name','丁月')
 selectForm(d,historyId,1)
 const msg=send(d,'profile')
 assert.ok(msg.includes('"references":"丁月、林予"'))
 assert.ok(msg.includes('"对象":"同行角色"'))
 const key=selectedRows(d).find(r=>r.table===historyId&&r.row===7).key
 verifyStory(d,selectedRows(d),{[key]:'丁月；林予'})
 d.atlasPeople=[]
 assert.throws(()=>verifyStory(d,selectedRows(d),{[key]:'丁月；林予'}),/未登记/)
 d.companion=false
 assert.ok(send(d,'profile').includes('"对象":"主控"'))
})

test('G01 author references never duplicate the live source or alter the compiled prompt, later opinions reopen approval',()=>{
 const d=draft()
 recordOpinion(d,'这次只改上场次序','core')
 for(const k of ['plan','anchor','unique','tags'])revise(d,k,'手填'+k)
 const before=send(d,'discuss')
 citeOpinions(d,'plan',[1,3])
 assert.equal(send(d,'discuss'),before)
 confirmCore(d)
 assert.match(send(d,'profile'),/本页已确认/)
 recordOpinion(d,'次序再商量','core')
 assert.throws(()=>send(d,'profile'),/核心状态/)
 assert.match(send(d,'discuss'),/待裁定/)
 assert.doesNotMatch(send(d,'discuss'),/noteOrigins|basis|stamp/)
})

test('G04 exact manual estimate is non-consuming, send repeats budget guard before generation',async t=>{
 const {c,api}=hostFixture(undefined,1200)
 const calls=[]
 const http=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:'ok'}}]}))
 c.getTokenCountAsync=async text=>{calls.push(text);return calls.length===2?1201:1200}
 const p=await api.prepare(draft(),'discuss')
 assert.equal(calls.length,0)
 const exact=p.messages.map(x=>x.content).join('\n')
 assert.deepEqual(await api.measure(p),{count:1200,limit:1200})
 assert.deepEqual(calls,[exact])
 await assert.rejects(api.send(p),/超出输入预算/)
 await assert.rejects(api.measure(p))
 assert.deepEqual(calls,[exact,exact])
 assert.equal(http.mock.callCount(),0)
 const good=await api.prepare(draft(),'discuss')
 await api.measure(good)
 assert.equal(await api.send(good),'ok')
 assert.equal(http.mock.callCount(),1)
 assert.equal(calls.length,4)
})
test('G04 no configured limit keeps dispatch independent, manual count rejects bad values and stale previews',async()=>{
 const {api,c}=hostFixture()
 const packet=await api.prepare(draft(),'discuss')
 await assert.rejects(api.measure(packet),/分词接口/)
 for(const value of [-1,NaN,null,1.5,'17']){
  c.getTokenCountAsync=async()=>value
  await assert.rejects(api.measure(packet),/返回值无效/)
 }
 c.getTokenCountAsync=async()=>{c.chatId='other';return 10}
 await assert.rejects(api.measure(packet))
 c.chatId='synthetic';packet.messages[0].content+=' NEW'
 await assert.rejects(api.measure(packet))
})

test('G08 final outbound gate catches payload model substitution, overrides and obsolete approval during async work',async t=>{
 const request=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:'unexpected'}}]}))
 for(const reason of ['model','override','timer','header','cancel','label','limit','draft']){
  let permitted=true,issued=0
  const {api,c}=hostFixture(payload=>{
   if(reason==='model')payload.model='other'
   if(reason==='override')payload.custom_include_body='{"model":"other"}'
   if(reason==='cancel')permitted=false
  },100)
  c.getTokenCountAsync=async()=>{if(reason==='timer')permitted=false;return 20}
  c.getRequestHeaders=()=>{if(reason==='header')permitted=false;return {}}
  const d=draft(),p=await api.prepare(d,'discuss')
  if(reason==='label')p.target='different'
  if(reason==='limit')p.limit=200
  if(reason==='draft')d.source='updated'
  await assert.rejects(api.send(p,undefined,{check(){assert.ok(permitted)},issued(){issued++}}),undefined,reason)
  assert.equal(issued,0,reason);assert.equal(request.mock.callCount(),0,reason)
  await assert.rejects(api.send(p))
 }
})
test('G08 budget refusal consumes only the confirmation, not an outbound generation',async t=>{
 const {api,c}=hostFixture(undefined,30),events=[]
 const packet=await api.prepare(draft(),'discuss')
 c.getTokenCountAsync=async()=>31
 const response=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected')})
 await assert.rejects(api.send(packet,undefined,{issued(){events.push('issued')}}),/预算/)
 await assert.rejects(api.send(packet))
 assert.equal(response.mock.callCount(),0)
 assert.deepEqual(events,[])
})
test('G08 dispatch callback precedes one transport only, late failures and response loss cannot be retried',async t=>{
 const {api}=hostFixture(),events=[]
 const response=t.mock.method(globalThis,'fetch',async()=>{events.push('http');throw Error('unconfirmed')})
 const packet=await api.prepare(draft(),'discuss')
 const observer={issued(){events.push('issued')}}
 const promises=[api.send(packet,undefined,observer),api.send(packet,undefined,observer)]
 const done=await Promise.allSettled(promises)
 assert(done.every(x=>x.status==='rejected'))
 assert.deepEqual(events,['issued','http'])
 assert.equal(response.mock.callCount(),1)
})
test('G08 shows actual write targets separately from read-only references and never adds a second copy to the payload',async t=>{
 const {api}=hostFixture(),d=draft(true)
 for(const [k,v]of [['name','VISIBLE_LOCK'],['diction','ONLY_TARGET'],['emotion_pattern','UNSELECTED_DRAFT']]){
  revise(d,k,v);d.cells[k].note='改这一栏'
  review(d,k,k==='name'?'pass':'return')
 }
 const packet=await api.prepare(d,'repair',['diction'])
 const text=JSON.stringify(packet.messages)
 assert.equal(packet.exposure.writable,1)
 assert.equal(packet.exposure.frozen,1)
 assert.equal(packet.exposure.references,1)
 assert.equal(packet.exposure.groups.length,1)
 assert.deepEqual(packet.exposure.groups[0].fields,[{row:73,label:'措辞'}])
 assert.match(text,/VISIBLE_LOCK/)
 assert.match(text,/ONLY_TARGET/)
 assert.doesNotMatch(text,/UNSELECTED_DRAFT|PRIVATE_HIDDEN/)
 assert.doesNotMatch(JSON.stringify(packet.exposure),/VISIBLE_LOCK|ONLY_TARGET|PRIVATE/)
 assert.deepEqual(packet.messages,genesisMessages({d,stage:'repair',keys:['diction'],registry,preset}))
 let submitted=0
 const http=t.mock.method(globalThis,'fetch',async (_,opts)=>{
  assert.deepEqual(JSON.parse(opts.body).messages,packet.messages)
  return Response.json({choices:[{message:{content:'ok'}}]})
 })
 assert.equal(await api.send(packet,undefined,{issued(){submitted++}}),'ok')
 assert.equal(http.mock.callCount(),1);assert.equal(submitted,1)
})
test('G08 local-only revokes a real prepared packet for both count and send, not its local parser',async t=>{
 const {api,c}=hostFixture(undefined,100)
 const d=draft()
 revise(d,'trial','PRIVATE_TRIAL')
 for(const k of ['plan','anchor','tags','unique'])revise(d,k,'已确认')
 confirmCore(d)
 revise(d,'diction','拟改的说法');d.cells.diction.note='本地复核';review(d,'diction','return')
 const p=await api.prepare(d,'repair',['diction'])
 assert(p.exposure.coreFields.some(x=>x.row===30&&x.label==='试写一幕'))
 assert.equal(p.exposure.coreFields.length,p.exposure.core)
 assert.match(JSON.stringify(p.messages),/PRIVATE_TRIAL/)
 assert.doesNotMatch(JSON.stringify(p.exposure),/PRIVATE_TRIAL/)
 const http=t.mock.method(globalThis,'fetch',async()=>{throw Error('no send')})
 let counts=0
 c.getTokenCountAsync=async()=>{counts++;return 4}
 api.localOnly(p)
 await assert.rejects(api.measure(p))
 await assert.rejects(api.send(p))
 assert.equal(counts,0);assert.equal(http.mock.callCount(),0)
 const parsed=await api.reply(d,'repair',['diction'],answer('【人物原点档案】\n73：只给一条'))
 assert.equal(parsed.values.diction,'只给一条')
})
