import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {initializeState} from '../engine/materials.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {clone,fail,digest} from '../engine/common.mjs';
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs';
import {createWorkshopPackageService,workshopPackageRows,legacyPreferencePack,migrateLegacyPreferenceConfiguration} from '../engine/workshop-service.mjs';
import {preferenceTextRows} from '../engine/preference-editor.mjs';
import {validateExtensionPack} from '../engine/tag-system.mjs';
import {worldlinePackAsWorkshop} from '../engine/worldline-package.mjs';

function memoryStore(scope='global'){
 let bundle={state:initializeState(catalog,{session_ref:scope,branch_ref:'main'}),local_revision:0,database_operations:{}};
 return {async read(){return {state:clone(bundle.state),revision:bundle.local_revision,contextKey:scope};},async commit({operationId,expectedRevision,contextKey,changes}){
  assert.equal(contextKey,scope);const prior=bundle.database_operations[operationId],hash=digest({operationId,contextKey,changes});if(prior){assert.equal(prior.hash,hash);return this.read();}assert.equal(expectedRevision,bundle.local_revision);
  const engine=new Runtime(bundle.state),result=engine.transaction(operationId,{source:{kind:'test-workshop'}},()=>{for(const change of changes){if(change.remove){engine.removeRecord(change.tableId,change.recordId);continue;}if(!engine.rows(change.tableId)[change.recordId])engine.newRecord(change.tableId,{},change.recordId);for(const [key,value]of Object.entries(change.values))engine.set([change.tableId,change.recordId,key,[]],value);}});assert.equal(result.status,'COMMITTED',JSON.stringify(result));
  bundle={state:clone(engine.data),local_revision:bundle.local_revision+1,database_operations:{...bundle.database_operations,[operationId]:{hash}}};return this.read();
 },dump:()=>clone(bundle)};
}
function content(id='studio.rain'){return {format:'tisya.workshop-pack/1',manifest:{id,version:'1.0.0',name:'雨夜合成包',host_range:'*',capabilities:['preference.option','corpus.item','theme.tokens'],dependencies:[],publisher:'test'},entries:{text:'放慢雨夜中的停顿。',corpus:'雨声只作节奏参考。',theme:{装饰程度:'丰富'}},contributions:[{id:'slow',point:'preference.option',target:'N02',data:{name:'雨夜慢板',text_ref:'entry:text'}},{id:'rain',point:'corpus.item',target:'style',data:{label:'雨声',full_ref:'entry:corpus'}},{id:'leading',point:'theme.tokens',target:'body',data:{values_ref:'entry:theme'}}]};}
function setup({story=true,onProjection}={}){const global=memoryStore('global'),current=story?memoryStore('story'):null,assembler=createWorkshopAssembler({hostVersion:'0.2.0'}),service=createWorkshopPackageService({assembler,store:global,storyStore:current,hostVersion:'0.2.0',onProjection});return {global,current,assembler,service};}
async function saveGlobal(service,store){const plan=await service.prepareSave({});assert(plan);const result=await store.commit(plan),replay=await store.commit(plan);assert.equal(replay.revision,result.revision);await service.committed(result,null,{finalize:!plan.story});return plan;}

test('content drafts commit once, reassemble idempotently and revoke only derived records',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(content());assert(service.hasChanges());const plan=await saveGlobal(service,global);assert(plan.changes.some(row=>row.tableId==='T_PREF_SELECTION_OPTIONS'));assert.equal(preferenceTextRows((await global.read()).state)['N02:"custom:studio.rain:slow"'].text,'放慢雨夜中的停顿。');assert.equal(service.tagPacks()[0].corpora[0].full,'雨声只作节奏参考。');assert.equal(service.appearance().body.装饰程度,'丰富');
 const before=(await global.read()).revision;await service.refresh();await service.refresh();assert.equal((await global.read()).revision,before);assert.equal(await service.prepareSave({}),null);
 service.setEnabled('workshop:studio.rain',false);await saveGlobal(service,global);assert.equal(Object.keys(preferenceTextRows((await global.read()).state)).length,0);assert.equal(workshopPackageRows((await global.read()).state)[0].enabled,false);assert.deepEqual(service.tagPacks()[0].corpora,[]);assert.deepEqual(service.appearance(),{});
 service.remove('workshop:studio.rain');await saveGlobal(service,global);assert.deepEqual(workshopPackageRows((await global.read()).state),[]);
});

test('updates detect source changes and stale Matrix revisions without losing the draft',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(content());await saveGlobal(service,global);const changed=content();changed.manifest.version='1.1.0';changed.entries.text='更新后的合成正文。';await service.stage(changed);const before=await global.read();
 await global.commit({operationId:'other-writer',expectedRevision:before.revision,contextKey:before.contextKey,changes:[{tableId:'T_PREF_SCOPES',recordId:'other-user',values:{name:'其他写入',compiled_directive:'保留草稿',enabled:true}}]});
 await assert.rejects(service.prepareSave({}),/另一页面更新/);assert(service.hasChanges());assert.equal(service.list()[0].pack.entries.text,'更新后的合成正文。');
});

test('legacy preference packages preserve global/story scope, overrides, disabled custom rows and choice mappings',async()=>{
 const legacy={format:'tisya.preferences/1',entries:[
  {record:{id:'old-custom',group:'N02',selection:'"custom:old-custom"',text:'旧自定义正文',enabled:false,kind:'custom',name:'旧自定义'},scope:'global',parameters:{},source:'test'},
  {record:{id:'old-override',group:'S05',selection:'"S05-A"',text:'旧覆盖正文',enabled:true,kind:'override'},scope:'story',parameters:{},source:'test'},
  {record:{id:'old-user',group:'USER',selection:'"old-user"',text:'旧用户指令',enabled:true,kind:'user',name:'旧用户',evidence_quote:'原始反馈'},scope:'story',parameters:{},source:'test'}
 ]};
 const {service,global,current}=setup();await service.refresh();const staged=await service.stage(legacy);assert.equal(staged.mapping['custom:old-custom'],'custom:legacy.preferences.global:tisya-entry-1');const migratedConfig=migrateLegacyPreferenceConfiguration({story:{}},legacy);assert.equal(migratedConfig.playDefaults.choices?.N02,undefined,'disabled custom rows must not become selected');assert.equal(migratedConfig.story.play.choices.S05,'S05-A');assert.equal(migratedConfig.story.play.choices.USER,undefined);
 const plan=await service.prepareSave({});assert(plan.changes.length);assert(plan.story.changes.length);const globalResult=await global.commit(plan);await service.committed(globalResult,null,{finalize:false});const storyResult=await current.commit(plan.story);await service.committed(null,storyResult);
 const globalRows=preferenceTextRows((await global.read()).state),storyRows=preferenceTextRows((await current.read()).state);assert.equal(Object.values(globalRows)[0].enabled,false);assert(Object.values(storyRows).some(row=>row.text==='旧覆盖正文'));const user=Object.values(storyRows).find(row=>row.evidence_quote==='原始反馈');assert(user);assert.equal(user.selection,JSON.stringify(user.id));assert(user.id.startsWith('legacy.preferences.story:'));assert.equal(Object.values(globalRows).filter(row=>row.group==='USER').length,0);
 await service.refresh();assert.equal(service.legacyList().length,0);await service.stage(legacy);assert.equal(await service.prepareSave({}),null,'canonical stored defaults must not become a false local conflict');
});

test('legacy complete tag packs retain every collection and migrate stored records explicitly',async()=>{
 const pack={manifest:{package:'legacy.complete',name:'完整旧标签包',version:'1.0.0',schema_version:1,namespace:'legacy'},poles:[],axes:[],corpora:[{id:'rain',label:'雨',slot:'style',full:'旧语料'}],techniques:[],chains:[],tags:[]};assert.deepEqual(validateExtensionPack(pack),[]);
 const {service,global}=setup();await service.refresh();await service.stage(pack);await saveGlobal(service,global);assert.equal(service.tagPacks()[0].corpora[0].id,'rain');
 const before=await global.read(),recordId='old-record';await global.commit({operationId:'seed-legacy',expectedRevision:before.revision,contextKey:before.contextKey,changes:[{tableId:'T_PREF_SCOPES',recordId,values:{name:'旧记录',compiled_directive:'',enabled:true,owner_type:'extension_pack',scope_type:'global',confirmation_state:'用户明确',tag_config_json:JSON.stringify(pack)}}]});await service.refresh();assert.equal(service.legacyList().length,1);await service.migrateLegacy(recordId);const plan=await service.prepareSave({});assert(plan.changes.some(row=>row.recordId===recordId&&row.remove));const result=await global.commit(plan);await service.committed(result);
});

test('package identity and malformed stored JSON fail closed',async()=>{
 const {service,global}=setup();await service.refresh();const before=await global.read();await global.commit({operationId:'broken-package',expectedRevision:before.revision,contextKey:before.contextKey,changes:[{tableId:'T_PREF_SCOPES',recordId:'workshop:bad',values:{name:'坏包',compiled_directive:'',enabled:true,owner_type:'workshop_pack',tag_config_json:'{}'}}]});await assert.rejects(service.refresh(),/身份与清单不一致/);assert.throws(()=>legacyPreferencePack({format:'tisya.preferences/1',entries:[]}),/偏好包/);
});

test('local edits to contributed preference text produce an explicit update conflict',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(content());await saveGlobal(service,global);const before=await global.read(),key=Object.keys(before.state.tables.T_PREF_SELECTION_OPTIONS)[0],row=before.state.tables.T_PREF_SELECTION_OPTIONS[key];
 await global.commit({operationId:'local-edit',expectedRevision:before.revision,contextKey:before.contextKey,changes:[{tableId:'T_PREF_SELECTION_OPTIONS',recordId:key,values:{...row.values,effect_directive:'用户另改的本地正文'}}]});await service.refresh();const changed=content();changed.manifest.version='1.1.0';await service.stage(changed);await assert.rejects(service.prepareSave({}),error=>error.code==='WORKSHOP_LOCAL_CONFLICT');assert(service.hasChanges());
});

test('local deletion of a contributed preference is an explicit update conflict',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(content());await saveGlobal(service,global);const before=await global.read(),key=Object.keys(before.state.tables.T_PREF_SELECTION_OPTIONS)[0];
 await global.commit({operationId:'local-delete',expectedRevision:before.revision,contextKey:before.contextKey,changes:[{tableId:'T_PREF_SELECTION_OPTIONS',recordId:key,remove:true}]});await service.refresh();const changed=content();changed.manifest.version='1.1.0';await service.stage(changed);await assert.rejects(service.prepareSave({}),error=>error.code==='WORKSHOP_LOCAL_CONFLICT');assert(service.hasChanges());
});

test('story content requires an attached story workspace',async()=>{
 const {service}=setup({story:false});await service.refresh();await assert.rejects(service.stage(content(),'story'),error=>error.code==='WORKSHOP_STORY_SCOPE');assert.equal(service.hasChanges(),false);
});

test('visual refresh follows only actual appearance projection changes',async()=>{
 let draws=0;const {service,global}=setup({onProjection:()=>{draws++;}});await service.refresh();await service.refresh();assert.equal(draws,0,'empty package scans must not reformat history');await service.stage(content());await saveGlobal(service,global);assert.equal(draws,1);await service.refresh();assert.equal(draws,1,'identical appearance must remain quiet');service.setEnabled('workshop:studio.rain',false);await saveGlobal(service,global);assert.equal(draws,2);
});

test('a completed global commit is not repeated when the story half needs retry',async()=>{
 const legacy={format:'tisya.preferences/1',entries:[{record:{id:'g',group:'S05',selection:'"S05-A"',text:'全局覆盖',enabled:true,kind:'override'},scope:'global',parameters:{},source:'test'},{record:{id:'s',group:'S05',selection:'"S05-B"',text:'故事覆盖',enabled:true,kind:'override'},scope:'story',parameters:{},source:'test'}]};
 const {service,global,current}=setup();await service.refresh();await service.stage(legacy);const plan=await service.prepareSave({}),globalResult=await global.commit(plan);await service.committed(globalResult,null,{finalize:false});const commit=current.commit;current.commit=async()=>{throw Error('合成故事存储中断');};await assert.rejects(current.commit(plan.story),/合成故事存储中断/);current.commit=commit;
 const retry=await service.prepareSave({});assert.equal(retry.changes.length,0,'global package and options must not be written twice');assert(retry.story.changes.length>0);const storyResult=await current.commit(retry.story);await service.committed(null,storyResult);assert.equal(service.hasChanges(),false);
});

test('a real story CAS conflict preserves drafts and fails closed instead of retrying blindly',async()=>{
 const {service,global,current}=setup();await service.refresh();await service.stage(content(),'story');const plan=await service.prepareSave({}),globalResult=await global.commit(plan);await service.committed(globalResult,null,{finalize:false});const before=await current.read();await current.commit({operationId:'story-other',expectedRevision:before.revision,contextKey:'story',changes:[{tableId:'T_PREF_SCOPES',recordId:'story-other',values:{name:'其他故事写入',compiled_directive:'',enabled:true}}]});
 await assert.rejects(service.prepareSave({}),/另一页面更新/);assert(service.hasChanges());await assert.rejects(current.commit(plan.story));
});

test('story world packages carry their additive form schemas in the same Matrix save plan',async()=>{
 const {service}=setup();await service.refresh();await service.stage(worldlinePackAsWorkshop({id:'world.atomic',version:'1.0.0',forms:[{id:'status',label:'状态',fields:[{id:'favor',label:'信任',type:'integer'}]}]}),'story');const plan=await service.prepareSave({});assert(plan.story.changes.some(row=>row.recordId==='workshop:world.atomic'));assert.equal(plan.story.schema.length,1);assert.equal(plan.story.schema[0].worldline_pack,'world.atomic');assert.equal(plan.story.schema[0].fields.find(row=>row.key==='favor').type,'INTEGER');
});


test('theme, font and effect projections are exposed and revoked through the same package service',async()=>{
 const {service,global}=setup(),pack={format:'tisya.workshop-pack/1',manifest:{id:'studio.visual',version:'1.0.0',name:'视觉合成包',host_range:'*',capabilities:['theme.pack','font.asset','effect.preset'],dependencies:[],publisher:'test'},entries:{theme:{family:'rain',label:'雨夜',night:{palette:{surface:'#10231d',ink:'#eef0df'}}},font:{name:'合成阅读体',url:'https://assets.example.test/reading.woff2',format:'woff2'},license:'OFL-1.1 合成许可',effect:{label:'雨夜组合',background:{mode:'自选组合',values:{水纹:true}}}},contributions:[{id:'rain',point:'theme.pack',target:'family',data:{pack_ref:'entry:theme'}},{id:'reading',point:'font.asset',target:'font',data:{font_ref:'entry:font',license_ref:'entry:license'}},{id:'effect',point:'effect.preset',target:'effect',data:{preset_ref:'entry:effect'}}]};
 await service.refresh();await service.stage(pack);await saveGlobal(service,global);assert.equal(service.themes()[0].family,'rain');assert.equal(service.fonts()[0].name,'合成阅读体');assert.equal(service.effects()[0].label,'雨夜组合');
 service.setEnabled('workshop:studio.visual',false);await saveGlobal(service,global);assert.deepEqual(service.themes(),[]);assert.deepEqual(service.fonts(),[]);assert.deepEqual(service.effects(),[]);
});
