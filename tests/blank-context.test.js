import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory} from 'fake-indexeddb'
import {createDefaultActivation} from '../default-activation.js'
import {createMatrixHost} from '../engine/host.mjs'
import {NS,indexedStorage} from '../engine/controller.mjs'
import {baseline} from '../engine/config.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}
import {createNativeSourceLayers} from '../engine/native-source-layers.mjs'
import {loadNativeHost} from './fixtures/native-layers/load-host-fragments.mjs'

// Fixed host excerpts exercise the native completion pipeline without a model.
// The first user message really arrives after the empty pre-turn snapshot.
test('loaded blank chat reaches its first native payload with defaults, no invented history and no empty save',async t=>{
 const macros=new Map(),saves=[],storage=indexedStorage(new IDBFactory())
 const events=['GENERATION_AFTER_COMMANDS','WORLDINFO_ENTRIES_LOADED','WORLD_INFO_ACTIVATED',
  'GENERATE_AFTER_COMBINE_PROMPTS','CHAT_COMPLETION_SETTINGS_READY','GENERATION_ENDED','GENERATION_STOPPED']
 const ctx={chatId:'blank',characterId:0,characters:[{avatar:'blank.png',name:'空白',data:{}}],
  eventTypes:Object.fromEntries(events.map(name=>[name,name])),
  extensionSettings:{},extensionPrompts:{},chatMetadata:{integrity:'loaded'},chat:[],
  registerMacro:(name,fn)=>macros.set(name,fn),saveSettingsDebounced(){},setExtensionPrompt(){},
  saveChat:async()=>{assert.ok(ctx.chat.length,'blank transcripts cannot be saved');saves.push(ctx.chat.length);return true}}
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}
 const expand=text=>text.replace(/\{\{([^{}]+)\}\}/g,(raw,key)=>macros.get(key)?.()??(key==='char'?'空白':key==='user'?'测试员':raw))
 const native=loadNativeHost({substitute:v=>expand(String(v??''))})
 let host
 const nativeSources=createNativeSourceLayers({relocateSources:true,PromptManager:native.PromptManager,
  Message:native.Message,ChatCompletion:native.ChatCompletion,getContext:()=>ctx,getScope:()=>'blank:1',
  getAuthorsNotePolicy:()=>({enabled:true}),preparePreset:(...args)=>host.prepareNativePreset(...args),
  finalizeMessages:(...args)=>host.finalizeNativeMessages(...args)})
 t.after(()=>{nativeSources.dispose();host.leaveChat()})
 host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,
  persistSettings:async()=>true,persistMetadata:async()=>true,nativeSources,expand,manualReview:true,
  replyInProgress:()=>true,canOpenBlank:()=>true,
  assertIdle:()=>{throw Object.assign(Error('native send owns lock'),{code:'GENERATION_FINALIZING'})}})
 host.register()
 const activation=createDefaultActivation({getContext:()=>ctx,activatePreset:async()=>({active:true}),
  isChatReady:c=>!!c.chatMetadata.integrity,ensureBound:options=>host.ensureBound(options)})
 const [opened,first]=await Promise.all([activation.start(),activation.ready()])
 assert.equal(opened.id,first.id)
 assert.equal(opened.status,'created')
 assert.equal(ctx.chatMetadata[NS].enabled,true)
 await host.event('CHAT_CHANGED')
 assert.equal((await host.export()).journal.entries.length,0)
 await host.before('normal')
 assert.deepEqual(ctx.chat,[])
 assert.deepEqual(saves,[])
 const input='空白世界里的第一行。'
 ctx.chat.push({is_user:true,mes:input})
 const history=ctx.chat.map((row,index)=>({...structuredClone(row),index}))
 await host.historyInput(history,'normal')
 await host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]})
 host.activated([])
 await host.afterCombine({dryRun:false})

 const owner=new native.PromptManager()
 owner.serviceSettings={prompts:structuredClone(source.prompts),prompt_order:structuredClone(source.order)}
 const prompts=owner.getPromptCollection('normal'),messages=new native.MessageCollection('all')
 for(const item of owner.serviceSettings.prompt_order){
  if(!item.enabled)continue
  const prompt=prompts.get(item.identifier)
  if(!prompt)continue
  if(item.identifier==='chatHistory'){
   for(const [i,row]of history.entries())messages.add(await native.Message.createAsync('user',row.mes,'chatHistory-'+i,owner.tokenHandler))
  }else if(prompt.content)messages.add(await native.Message.fromPromptAsync(prompt,owner.tokenHandler))
 }
 const completion=new native.ChatCompletion()
 completion.setTokenBudget(1000000,0)
 completion.add(messages,0)
 const payload={messages:completion.getChat()}
 host.captureTemplatePayload(payload)
 await host.payloadReady(payload)
 assert.equal(host.accepted(),true)
 assert.equal(host.dispatchReport().initialized,1)
 assert.equal(host.dispatchReport().checked,1)
 assert.equal(host.latest().promptAudit.status,'validated')
 assert.deepEqual(saves,[1])
 const text=payload.messages.map(m=>m.content).join('\n')
 assert.equal(text.split(input).length,2)
 for(const block of ['[RULE.STARTS]','[FORM.ALL_TABLES]','[CELL_PROMPTS]','[COMMIT.READY]','[PREPARE_STEP]']){
  assert.ok(text.includes(block),block)
 }
 assert.equal(payload.messages.at(-1).role,'user')
 assert.doesNotMatch(text,/⟦TISYA_(?:TEMPLATE|SOURCE)_(?:START|END)_|\{\{tisya_|\[PREVIOUS_REPLY_BODY\]/)
})
