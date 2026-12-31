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
import {safeRuntimeInspection} from '../inspection-report.js';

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

test('a draft stays in its story while the active visuals, tags, worlds and rules follow a switch',async()=>{
 const global=memoryStore(),first=memoryStore('first'),second=memoryStore('second');
 let active=first;
 const seen=[],rules=[];
 const service=createWorkshopPackageService({assembler:createWorkshopAssembler({hostVersion:'0.2.0'}),store:global,
  storyStore:{read:()=>active.read()},onRules:(_,meta)=>rules.push(meta.storyContextKey),
  onProjection:(p,meta)=>seen.push([p.draft.worldlinePacks.length,meta.worldlineChanged])});
 await service.refresh();
 await service.stage(content(),'story');
 await service.stage(world(),'story');
 await service.committed(null,await first.commit((await service.prepareSave({})).story));
 assert.equal(service.appearance().body.装饰程度,'丰富');
 assert.equal(service.tagPacks()[0].corpora.length,1);
 service.setEnabled('workshop:studio.rain',false);
 const plan=await service.prepareSave({});
 active=second;
 const untouched=second.dump();
 await service.refresh({summary:false});
 assert.deepEqual(service.appearance(),{});
 assert.equal(service.tagPacks()[0].corpora.length,0);
 assert.deepEqual(seen,[[1,true],[0,true]]);
 assert.equal(rules.at(-1),'second');
 assert(service.hasChanges());
 await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
 await assert.rejects(service.committed(null,await first.commit(plan.story)),{code:'SAVE_CONFLICT'});
 assert.equal(rules.at(-1),'second');
 assert.deepEqual(second.dump(),untouched);
 service.discard();
 assert.deepEqual(service.list(),[]);
 await service.stage(content('second.only'),'story');
 const fresh=await service.prepareSave({});
 assert.equal(fresh.story.contextKey,'second');
 assert(!fresh.story.changes.some(item=>item.remove));
 await service.committed(null,await second.commit(fresh.story));
 assert.deepEqual(service.list().map(row=>row.pack.manifest.id),['second.only']);
});

test('without a rule consumer the draft survives a round trip and can only save to the original story',async()=>{
 const first=memoryStore('first'),second=memoryStore('second');
 let active=first;
 const service=createWorkshopPackageService({assembler:createWorkshopAssembler({hostVersion:'0.2.0'}),store:memoryStore(),
  storyStore:{read:()=>active.read()}});
 await service.refresh();
 await service.stage(content(),'story');
 const prior=service.list();
 active=second;
 await service.refresh();
 assert.deepEqual(service.list(),prior);
 await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
 active=first;
 await service.refresh();
 assert.deepEqual(service.list(),prior);
 assert.deepEqual(service.appearance(),{});
 const plan=await service.prepareSave({});
 assert.equal(plan.story.contextKey,'first');
 await service.committed(null,await first.commit(plan.story));
 assert.equal(service.appearance().body.装饰程度,'丰富');
});
test('a restored package at the same story key and revision is protected before and after a rescan',async()=>{
 const {service,current}=setup();
 await service.refresh();
 const {recordId}=await service.stage(world(),'story');
 await service.committed(null,await current.commit((await service.prepareSave({})).story));
 await service.stage(content(),'story');
 const restored=await current.read();
 restored.state.tables.T_PREF_SCOPES[recordId].values.enabled=false;
 current.read=async()=>clone(restored);
 await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
 await service.refresh();
 await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
 assert.equal(service.list().find(item=>item.recordId===recordId).enabled,true);
 service.discard();
 assert.equal(service.list().length,1);
 assert.equal(service.list()[0].enabled,false);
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

const world=(version='1.2.0',name='场地')=>worldlinePackAsWorkshop({id:'test.place',version,name});
test('a story import cannot move an existing global package or replace a staged world with different contents under one version',async()=>{
 const {global,service}=setup();await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const committed=global.dump();
 await assert.rejects(service.stage(world(),'story'),{code:'WORKSHOP_PACKAGE_SCOPE'});
 await assert.rejects(service.stage(world('1.2.0','另一份')), {code:'WORKSHOP_VERSION_CONTENT'});
 assert.equal(service.hasChanges(),false);
 await service.stage(world('1.3.0'));const prior=service.list();
 await assert.rejects(service.stage(world('1.3.0','改写')),{code:'WORKSHOP_VERSION_CONTENT'});
 assert.deepEqual(service.list(),prior);assert.deepEqual(global.dump(),committed);
 const next=await service.prepareSave({});assert.equal(next.projection.receipts[0].version,'1.3.0');
});
test('declared dependency update is checked against the existing pin before it can displace a ready draft',async()=>{
 const {global,service}=setup();await service.refresh();
 const dep=content();dep.manifest.dependencies=[{id:'test.place',range:'1.2.0'}];
 await service.stage(world());await service.stage(dep);await saveGlobal(service,global);
 const extra=worldlinePackAsWorkshop({id:'other.place',version:'1.0.0'});
 await service.stage(extra,'story');const before=service.list(),stored=global.dump();
 await assert.rejects(service.stage(world('1.2.1')),{code:'WORKSHOP_DEPENDENCY_VERSION'});
 await assert.rejects(service.stage(world('1.2.0-rc.1')),{code:'WORKSHOP_DEPENDENCY_VERSION'});
 assert.deepEqual(service.list(),before);assert.deepEqual(global.dump(),stored);
 assert.equal((await service.prepareSave({})).story.changes.length,1);
});
test('a replaced story at the same revision cannot receive the old save plan',async()=>{
 const {current,service}=setup();await service.refresh();await service.stage(world(),'story');
 const read=current.read;current.read=async()=>({...await read(),contextKey:'next'});
 await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
 assert.equal(service.hasChanges(),true);assert.equal(current.dump().local_revision,0);
});
test('a rejected content receipt cannot replace the last valid list or projection on refresh',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const original=service.list(),prior=global.read;
 global.read=async()=>{const db=await prior(),row=db.state.tables.T_PREF_SCOPES['workshop:test.place'].values,stored=JSON.parse(row.tag_config_json);stored.pack.entries.world.name='PRIVATE_REPLACEMENT';row.tag_config_json=JSON.stringify(stored);return db;};
 await assert.rejects(service.refresh(),{code:'WORKSHOP_SOURCE_CHANGED'});
 assert.deepEqual(service.list(),original);assert.equal(service.hasChanges(),false);
 global.read=prior;await service.refresh();assert.deepEqual(service.list(),original);
});

test('the existing import notice separates the requested range from the resolved provider and preserves declared scope',async()=>{
 const {service}=setup();await service.refresh();
 const base=await service.stage(world());assert.match(base.differences.join(' '),/全局.*test.place.*1.2.0.*worldline\.pack/);
 const add=content();add.manifest.dependencies=[{id:'test.place',range:'>=1.2.0 <2.0.0'}];
 const note=await service.stage(add,'story');
 assert.match(note.differences.join(' '),/本故事.*corpus.item.*test.place.*>=1.2.0 <2.0.0.*本次核对 1.2.0/);
});
test('bumping an outer carrier cannot hide a same-version change to a mounted inner world',async()=>{
 const {service,global}=setup();await service.refresh();
 const carrier=world();carrier.manifest.id='test.carrier';await service.stage(carrier);await saveGlobal(service,global);
 carrier.manifest.version='1.3.0';carrier.entries.world.name='changed';
 await assert.rejects(service.stage(carrier),{code:'WORKSHOP_VERSION_CONTENT'});
 assert.equal(service.hasChanges(),false);
 carrier.entries.world.version='1.3.0';await service.stage(carrier);await saveGlobal(service,global);
 assert.equal(service.list()[0].pack.entries.world.name,'changed');
});
test('a late refresh and an in-flight save check cannot displace the latest draft',async()=>{
 const {service,global}=setup();await service.refresh();
 const read=global.read;let gate=Promise.withResolvers();let pause=true;
 global.read=async()=>{const wait=pause,db=await read();if(wait)await gate.promise;return db;};
 const old=service.refresh();pause=false;await service.stage(world());await saveGlobal(service,global);
 await service.refresh();gate.resolve();await old;assert.equal(service.list().length,1);
 await service.stage(world('1.3.0'));gate=Promise.withResolvers();pause=true;
 const plan=service.prepareSave({});service.setEnabled('workshop:test.place',false);
 gate.resolve();await assert.rejects(plan,{code:'SAVE_CONFLICT'});
 assert.equal(service.list()[0].enabled,false);assert.equal(service.hasChanges(),true);
});

test('a dependent edition stays pinned even when nothing else depends on that edition',async()=>{
 const {service}=setup();await service.refresh();await service.stage(world(),'story');
 const add=content();add.manifest.dependencies=[{id:'test.place',range:'1.2.0'}];
 await service.stage(add,'story');const before=service.list();
 add.entries.corpus='changed';await assert.rejects(service.stage(add,'story'),{code:'WORKSHOP_VERSION_CONTENT'});
 assert.deepEqual(service.list(),before);
 add.manifest.version='1.0.1';await service.stage(add,'story');
 assert.equal((await service.prepareSave({})).projection.receipts.at(-1).version,'1.0.1');
});

function program(permissions=['host.ui']){
 return {format:'tisya.native-plugin/1',manifest:{id:'test.line',name:'票背',publisher:'test',version:'1.0.0',host_range:'*',dependencies:[]},permissions,source:'return {}'};
}
async function installedProgram(permissions){
 const {global,service}=setup(),pack=program(permissions);
 await service.refresh();const {recordId}=await service.stage(pack);
 service.authorize(recordId,true);service.setEnabled(recordId,true);await saveGlobal(service,global);
 return {global,service,recordId,pack};
}
test('a native write updates just the unchanged plugin in an unrelated package draft',async()=>{
 const {global,service,recordId,pack}=await installedProgram(['storage']);
 const id=pack.manifest.id;
 await service.nativeStorage(id,'write',{line:1});
 await service.stage(content());
 await service.nativeStorage(id,'write',{line:2});
 assert.deepEqual(service.list().find(item=>item.recordId===recordId).data,{line:2});
 const plan=await saveGlobal(service,global);
 assert(!plan.changes.some(item=>item.recordId===recordId));
 assert.deepEqual(await service.nativeStorage(id,'read'),{line:2});
 await service.refresh();
 assert.deepEqual(service.list().find(item=>item.recordId===recordId).data,{line:2});
});
test('native writes cannot rebase a revoked, removed or replaced plugin or expose private storage in diagnostics',async()=>{
 const {global,service,recordId,pack}=await installedProgram(['storage']);
 for(const change of [
  ()=>service.authorize(recordId,false),
  ()=>service.remove(recordId),
  ()=>service.stage({...pack,manifest:{...pack.manifest,version:'1.1.0'}})
 ]){
  await change();
  const before=service.list(),blocked=service.releaseReport().blocked;
  const data={PRIVATE_VALUE:blocked};
  await service.nativeStorage(pack.manifest.id,'write',data);
  await service.refresh();
  const saved=global.dump();
  await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
  assert.deepEqual(service.list(),before);
  const release=safeRuntimeInspection({worldline:{release:service.releaseReport()}}).worldline.release;
  assert.equal(release.code,'SAVE_CONFLICT');
  assert.equal(release.blocked,blocked+1);
  assert.doesNotMatch(JSON.stringify(release),/PRIVATE_VALUE|test\.line|票背/);
  assert.deepEqual(global.dump(),saved);
  service.discard();
  assert.deepEqual(service.list()[0].data,data);
  assert.equal(service.list()[0].enabled,true);
 }
});
test('a concurrent external edit and a later native write cannot advance an old draft baseline',async()=>{
 const {global,service,pack}=await installedProgram(['storage']);
 await service.stage(content());
 const before=await global.read();
 await global.commit({operationId:'another-editor',expectedRevision:before.revision,contextKey:before.contextKey,
  changes:[{tableId:'T_PREF_SCOPES',recordId:'other-user',values:{name:'其他写入',compiled_directive:'保留',enabled:true}}]});
 await service.refresh();
 await service.nativeStorage(pack.manifest.id,'write',{line:3});
 await assert.rejects(service.prepareSave({}),{code:'SAVE_CONFLICT'});
 assert(service.hasChanges());
 assert.deepEqual(await service.nativeStorage(pack.manifest.id,'read'),{line:3});
});
test('a delayed package refresh cannot rewind a native write or invalidate a clean draft rebase',async()=>{
 const {global,service,pack,recordId}=await installedProgram(['storage']);
 await service.stage(content());
 const read=global.read,started=Promise.withResolvers(),gate=Promise.withResolvers();
 global.read=async()=>{
  global.read=read;
  const older=await read();
  started.resolve();
  await gate.promise;
  return older;
 };
 const refreshing=service.refresh();
 await started.promise;
 await service.nativeStorage(pack.manifest.id,'write',{line:4});
 gate.resolve();
 await refreshing;
 const plan=await saveGlobal(service,global);
 assert(!plan.changes.some(item=>item.recordId===recordId));
 assert.deepEqual(await service.nativeStorage(pack.manifest.id,'read'),{line:4});
});
test('native activation can initialize storage without suppressing the committed rule publication',async()=>{
 const global=memoryStore(),pack=program(['storage']),published=[];
 const service=createWorkshopPackageService({assembler:createWorkshopAssembler({hostVersion:'0.2.0'}),store:global,
  onRules:(_,meta)=>published.push(meta.globalRevision),
  nativeHost:{reconcile:async rows=>{
   if(rows.length)await service.nativeStorage(pack.manifest.id,'write',{line:5});
  }}});
 await service.refresh();
 const {recordId}=await service.stage(pack);
 service.authorize(recordId,true);
 service.setEnabled(recordId,true);
 await saveGlobal(service,global);
 assert.deepEqual(published,[0,(await global.read()).revision]);
 assert.deepEqual(service.list()[0].data,{line:5});
});
test('an exact reimport retains local data and never overrides a staged revocation or removal',async()=>{
 const {global,service,recordId,pack}=await installedProgram(['storage']);
 await service.nativeStorage(pack.manifest.id,'write',{line:2});
 const same=await service.stage(pack);
 assert.deepEqual(same.data,{line:2});assert.equal(same.enabled,true);
 service.authorize(recordId,false);
 const revoked=await service.stage(pack);
 assert.equal(revoked.enabled,false);assert.equal(revoked.authorization,null);assert.deepEqual(revoked.data,{line:2});
 await saveGlobal(service,global);
 await assert.rejects(service.nativeStorage(pack.manifest.id,'read'),{code:'NATIVE_PLUGIN_AUTHORIZATION'});
 service.authorize(recordId,true);service.setEnabled(recordId,true);await saveGlobal(service,global);
 service.remove(recordId);assert.equal((await service.stage(pack)).authorization,null);
});
test('version, publisher, dependencies or host changes require fresh review even without code changes',async()=>{
 const {service,recordId,pack}=await installedProgram();
 for(const change of [{version:'1.0.1'},{publisher:'another'},{dependencies:['test.core']},{host_range:'0.2.0'}]){
  const staged=await service.stage({...pack,manifest:{...pack.manifest,...change}});
  assert.equal(staged.authorization,null);assert.equal(staged.enabled,false);
  service.authorize(recordId,'yes');
  assert.throws(()=>service.setEnabled(recordId,true),{code:'NATIVE_PLUGIN_AUTHORIZATION'});
  service.discard();
 }
});
test('storage requires a live grant for the exact service and cannot commit after retirement',async()=>{
 const ui=await installedProgram();
 await assert.rejects(ui.service.nativeStorage(ui.pack.manifest.id,'read'),{code:'NATIVE_PLUGIN_AUTHORIZATION'});
 const {global,service,pack}=await installedProgram(['storage']),revision=(await global.read()).revision;
 await assert.rejects(service.nativeStorage(pack.manifest.id,'write',{line:3},()=>fail('RETIRED','retired')),{code:'RETIRED'});
 await assert.rejects(service.nativeStorage(pack.manifest.id,'other'),{code:'NATIVE_PLUGIN_STORAGE'});
 assert.equal((await global.read()).revision,revision);
});
test('reading a story can project its content but never supplies a global program grant',async()=>{
 const {global}=await installedProgram(),story=await global.read();
 const local=setup(),seen=[];
 const service=createWorkshopPackageService({assembler:local.assembler,store:local.global,
  storyStore:{read:async()=>story},nativeHost:{reconcile:async rows=>seen.push(rows.length)}});
 await service.refresh();
 assert.deepEqual(seen,[0]);assert.deepEqual(service.list(),[]);
 await assert.rejects(service.stage(program(),'story'),{code:'NATIVE_PLUGIN_SCOPE'});
 assert.deepEqual((await global.read()).revision,story.revision);
});

test('L07 reordered worldbook joins the story schema plan, duplicates preserve the draft and global scope',async()=>{
 const {worldlineAsBook,stageWorldlineWorldbooks}=await import('../engine/worldline-worldbook.mjs');
 const {service,global,current}=setup();await service.refresh();
 const source={id:'world.venue',version:'1.0.0',forms:[
  {id:'roster',label:'名单',fields:[{id:'gate',type:'ref',ref:'site',label:'入口'}]},
  {id:'site',label:'入口',fields:[{id:'name',type:'text',label:'名称'}]}]};
 const opts={names:['copy'],getContext:()=>({loadWorldInfo:async()=>({entries:Object.values(worldlineAsBook(source).entries).reverse()})})};
 const start=[global.dump().local_revision,current.dump().local_revision];
 await stageWorldlineWorldbooks(service,opts);
 const before=await service.prepareSave({});
 const replay=await stageWorldlineWorldbooks(service,opts);
 assert(replay.staged[0].reused);assert.equal(service.list().length,1);
 const plan=await service.prepareSave({});
 assert.deepEqual(plan,before);assert.equal(plan.story.schema.length,2);
 assert.equal(plan.story.schema[0].fields.at(-1).ref,plan.story.schema[1].id);
 assert(!plan.changes.some(x=>x.recordId==='workshop:world.venue'));
 assert.deepEqual(start,[global.dump().local_revision,current.dump().local_revision]);
 source.name='异文';
 await assert.rejects(stageWorldlineWorldbooks(service,opts),{code:'WORKSHOP_VERSION_CONTENT'});
 assert.deepEqual(await service.prepareSave({}),before);
});

test('L08 preflight exercises the actual world registries before displacing a usable package',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const before=global.dump(),rows=service.list();
 const bad=world('1.3.0');bad.entries.world.blocks=[{id:'first',extends:'heart'},{id:'bad',extends:'absent'}];
 await assert.rejects(service.stage(bad),{code:'WORLDLINE_BLOCK_PARENT'});
 assert.deepEqual(service.list(),rows);assert.deepEqual(global.dump(),before);assert.equal(service.hasChanges(),false);
});

test('L08 a global world definition must pass the live story schema check before its global write',async()=>{
 const {service,global,current}=setup();await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const before=global.dump(),next=world('1.3.0');
 next.entries.world.forms=[{id:'roster',label:'人数',fields:[{id:'n',type:'integer',label:'人数'}]}];
 const {worldlineFormTableId}=await import('../engine/worldline-schema.mjs');
 const read=current.read;
 current.read=async()=>{const v=await read();v.state.schema[worldlineFormTableId('test.place','roster')]={fields:[{key:'n',type:'TEXT'}]};return v};
 await service.stage(next);
 await assert.rejects(service.prepareSave({}),{code:'WORLDLINE_SCHEMA_CONFLICT'});
 assert.deepEqual(global.dump(),before);assert(service.hasChanges());
});

test('L08 one retained edition survives a cold read and reimport never turns a disabled world on',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const id='workshop:test.place';service.setEnabled(id,false);await saveGlobal(service,global);
 await service.stage(world('1.3.0'));assert.equal(service.list()[0].enabled,false);
 await saveGlobal(service,global);
 const reload=createWorkshopPackageService({store:global,assembler:createWorkshopAssembler({hostVersion:'0.2.0'})});
 await reload.refresh();const [active]=reload.list();
 assert.equal(active.previous.pack.manifest.version,'1.2.0');
 await reload.stage(world('1.3.0'));assert.equal(await reload.prepareSave({}),null);
 assert.equal(reload.list()[0].enabled,false);
});

test('L08 restore is an explicit draft of the last committed edition, without a history chain',async()=>{
 const {service,global}=setup();await service.refresh();
 await service.stage(world());await saveGlobal(service,global);
 await service.stage(world('1.2.1'));await service.stage(world('1.3.0'));await saveGlobal(service,global);
 const [now]=service.list(),id=now.recordId,before=global.dump();
 assert.equal(now.previous.pack.manifest.version,'1.2.0');
 await assert.rejects(service.restorePrevious(id,'outdated'),{code:'WORKSHOP_RESTORE_STALE'});
 await service.restorePrevious(id,now.sourceDigest);
 assert.deepEqual(global.dump(),before);assert.equal(service.list()[0].pack.manifest.version,'1.2.0');
 await assert.rejects(service.restorePrevious(id,now.sourceDigest),{code:'WORKSHOP_RESTORE_STALE'});
 service.discard();assert.deepEqual(service.list()[0],now);
 await service.restorePrevious(id,now.sourceDigest);await saveGlobal(service,global);await service.refresh();
 const [after]=service.list();
 assert.equal(after.pack.manifest.version,'1.2.0');
 assert.deepEqual(after.previous,{pack:now.pack,sourceDigest:now.sourceDigest});
 assert.equal(service.releaseReport().restores,2);
});
test('L08 a dependent pin or altered retained source prevents restore without touching the live world',async()=>{
 const {service,global}=setup();await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const dep=content();dep.manifest.dependencies=[{id:'test.place',range:'1.3.0'}];
 await service.stage(world('1.3.0'));await service.stage(dep);await saveGlobal(service,global);
 const [now]=service.list(),id=now.recordId,before=global.dump();
 await assert.rejects(service.restorePrevious(id,now.sourceDigest),{code:'WORKSHOP_DEPENDENCY_VERSION'});
 const read=global.read;
 global.read=async()=>{const v=await read(),row=v.state.tables.T_PREF_SCOPES[id].values;
  const data=JSON.parse(row.tag_config_json);data.previous.pack.entries.world.name='异文';row.tag_config_json=JSON.stringify(data);return v;};
 await service.refresh();
 await assert.rejects(service.restorePrevious(id,now.sourceDigest),{code:'WORKSHOP_RESTORE_SOURCE'});
 assert.equal(service.hasChanges(),false);assert.deepEqual(global.dump(),before);
});

test('L08 a foreign receipt or a replay for another edition cannot publish the pending projection',async()=>{
 const versions=[],{service,global}=setup({onProjection:p=>versions.push(p.draft.worldlinePacks[0]?.pack.version)});
 await service.refresh();await service.stage(world());await saveGlobal(service,global);
 const prior=await global.read();await service.stage(world('1.3.0'));
 const plan=await service.prepareSave({}),receipt=await global.commit(plan);
 await assert.rejects(service.committed({...receipt,contextKey:'different'}),{code:'SAVE_CONFLICT'});
 await assert.rejects(service.committed(prior),{code:'SAVE_CONFLICT'});
 assert.deepEqual(versions,['1.2.0']);assert(service.hasChanges());
 await service.committed(receipt);assert.deepEqual(versions,['1.2.0','1.3.0']);
});
test('L08 reject an unavailable renderer before creating a draft',async()=>{
 const {service}=setup();await service.refresh();
 const next=world();next.entries.world.characters=[{id:'hero',binding:'user'}];next.entries.world.panels=[{id:'board',name:'test',renderer:'missing',slot:'inline',target:{role:'character.hero',fields:['name']}}];
 await assert.rejects(service.stage(next),{code:'WORLDLINE_PANEL_RENDERER'});
 assert(!service.hasChanges());assert.equal(service.releaseReport().blocked,1);
});

test('influence declarations survive Matrix receipts, reopen, disable, update and removal without a second table',async()=>{
 const global=memoryStore(),story=memoryStore('story'),seen=[];
 const open=()=>createWorkshopPackageService({assembler:createWorkshopAssembler({hostVersion:'0.2.0'}),store:global,storyStore:story,
  onRules:(rules,{current,program})=>{
   assert(current());assert.equal(program.size,rules.length);
   seen.push(rules.map(rule=>rule.key+':'+rule.steps[0].op));
  }});
 const pack=(key,version='1.0.0',op='add')=>({format:'tisya.workshop-pack/1',
  manifest:{id:'test.'+key,version,name:'合成定义',host_range:'*',capabilities:['rule.influence']},
  contributions:[{id:'rule',point:'rule.influence',target:'influences',data:{rules_ref:'entry:rules'}}],
  entries:{rules:[{key,steps:[{key:'first',op,version:1}]}]}});
 const first=open();await first.refresh();
 await first.stage(pack('capacity'));await first.stage(pack('strength'),'story');
 const plan=await first.prepareSave({});
 for(const patch of [plan,plan.story]){
  assert.deepEqual(patch.changes.map(c=>c.tableId),['T_PREF_SCOPES']);
  assert(!patch.schema?.length);
 }
 const receipt=await global.commit(plan);
 await first.committed(receipt,null,{finalize:false});
 assert.deepEqual(seen,[[]]);
 const saved=await story.commit(plan.story);
 await assert.rejects(first.committed(null,{...saved,contextKey:'other'}),{code:'SAVE_CONFLICT'});
 assert.deepEqual(seen,[[]]);
 await first.committed(null,saved);
 assert.deepEqual(seen.at(-1),['capacity:add','strength:add']);
 const next=open();await next.refresh();
 assert.deepEqual(seen.at(-1),['capacity:add','strength:add']);
 const id='workshop:test.capacity';
 next.setEnabled(id,false);
 await saveGlobal(next,global);
 assert.deepEqual(seen.at(-1),['strength:add']);
 await next.stage(pack('capacity','1.1.0','min'));
 assert.equal(next.list().find(row=>row.recordId===id).enabled,false);
 await saveGlobal(next,global);
 next.setEnabled(id,true);await saveGlobal(next,global);
 assert.deepEqual(seen.at(-1),['capacity:min','strength:add']);
 next.remove(id);await saveGlobal(next,global);
 assert.deepEqual(seen.at(-1),['strength:add']);
 assert.equal((await story.read()).revision,saved.revision);
});

test('story packages carrying influence rules keep raw entries out of both material paths and preserve earlier rows',async()=>{
 const {materials,storyPacket}=await import('../engine/materials.mjs');
 const {service,current}=setup();
 await service.refresh();
 const commit=async()=>{
  const pending=await service.prepareSave({});
  const saved=await current.commit(pending.story);
  await service.committed(null,saved);
  return saved.state;
 };
 const outputs=state=>{
  const runtime=new Runtime(state);
  return [materials(runtime),storyPacket(runtime,state.runtime.scope).materials];
 };
 const original=content('legacy.studio');
 original.contributions=original.contributions.filter(row=>row.point==='corpus.item');
 await service.stage(original,'story');
 const old=await commit(),prior=outputs(old);
 assert.equal(old.tables.T_PREF_SCOPES['workshop:legacy.studio'].values.contrib_id,'tisya.workshop/1');
 for(const key of ['solo','mixed']){
  const rule={id:'influence',point:'rule.influence',target:'influences',data:{rules_ref:'entry:rules'}};
  const p=content('test.'+key);
  p.contributions=[rule,...(key==='mixed'?p.contributions.filter(row=>row.point==='theme.tokens'):[])];
  p.manifest.capabilities=p.contributions.map(c=>c.point);
  p.entries={theme:p.entries.theme,rules:[{key,steps:[{key:'private_step',op:'min',version:1}]}],extra:'PRIVATE_RAW_ENTRY'};
  await service.stage(p,'story');
 }
 const state=await commit();
 for(const id of ['test.solo','test.mixed']){
  const row=state.tables.T_PREF_SCOPES['workshop:'+id].values;
  assert.equal(row.contrib_id,'tisya.workshop-influences/1');
  assert.match(row.tag_config_json,/PRIVATE_RAW_ENTRY/);
 }
 assert.equal(service.appearance().body.装饰程度,'丰富');
 for(const [index,output] of outputs(state).entries()){
  assert.doesNotMatch(JSON.stringify(output),/PRIVATE_RAW_ENTRY|private_step/);
  assert.equal(output.tisya_material_task_material,prior[index].tisya_material_task_material);
 }
});
