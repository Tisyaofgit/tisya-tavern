import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {IDBFactory} from 'fake-indexeddb';
import catalog from '../engine/catalog.json' with {type:'json'};
import {baseline,compilePrompts} from '../engine/config.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {PREFERENCE_GROUPS,preferenceTextKey,groupOriginalText} from '../engine/preferences.mjs';
import {preferenceTextRows,previewPreferenceText,preferenceTextChanges} from '../engine/preference-editor.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {mountMatrixConfiguration} from '../engine/ui.mjs';
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs';
import {createWorkshopPackageService} from '../engine/workshop-service.mjs';
const clone=structuredClone;
test('edited multi-selection replaces its custom prose once while preserving another group in the same prompt slot',async()=>{
 const selections={TECH:['TECH-01','custom:tech'],CORP:['custom:corp']};
 const rows={
  [preferenceTextKey('TECH',['custom:tech'])]:{id:'tech',group:'TECH',selection:'["custom:tech"]',kind:'custom',name:'技法',text:'应退出的旧技法专用标记',enabled:true},
  [preferenceTextKey('CORP',['custom:corp'])]:{id:'corp',group:'CORP',selection:'["custom:corp"]',kind:'custom',name:'场合',text:'保留的场合专用标记',enabled:true},
  [preferenceTextKey('TECH',selections.TECH)]:{id:'edited-tech',group:'TECH',selection:JSON.stringify(selections.TECH),kind:'override',text:'整组新技法专用标记',enabled:true},
 };
 const {host,source}=await fixture(),config=host.config.read();config.story.play={choices:selections};
 const compiled=compilePrompts(source,config,{tisya_preference_texts:JSON.stringify(rows)});
 const text=compiled.prompts.map(p=>p.content).join('\n');
 assert(!text.includes('应退出的旧技法专用标记'));
 assert.equal(text.split('整组新技法专用标记').length-1,1);
 assert.equal(text.split('保留的场合专用标记').length-1,1);
});
const click=(root,text)=>[...root.querySelectorAll('button')].find(n=>n.textContent===text).click();
async function fixture(overrides={}){
 const macros=new Map(),disk=new Map(),ctx={extensionSettings:{},chatMetadata:{},chatId:'editor',characterId:0,characters:[{name:'世界'}],chat:[{is_user:true,mes:'开场'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>true};
 const source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)};
 const storage={get:async k=>clone(disk.get(k)),set:async(k,v)=>disk.set(k,clone(v)),commit:async(k,n,v)=>{if((disk.get(k)?.local_revision??0)!==n)return false;disk.set(k,clone(v));return true;}};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'屏幕用户':k==='char'?'世界':raw);
 const options={getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand,...overrides};
 const host=createMatrixHost(options);host.register();await host.initialize();return {host,ctx,source,options,expand,disk};
}
async function uiFor(host){const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);const errors=[],workshop=createWorkshopPackageService({assembler:createWorkshopAssembler({hostVersion:'0.2.0'}),hostVersion:'0.2.0',store:{read:()=>host.readGlobalPreferences(),commit:input=>host.commitGlobalPreferences(input)},storyStore:{read:()=>host.readDatabase(),commit:input=>host.commitDatabase({...input,source:{kind:'workshop'}})}});const ui=mountMatrixConfiguration(w.document,root,{service:{...host,workshopDraft:workshop},onError:e=>errors.push(e)});await ui.ready;return {w,root,ui,errors,workshop};}
async function settle(ui){await new Promise(r=>setTimeout(r,0));await ui.pending?.();await new Promise(r=>setTimeout(r,30));}
test('full text editor persists through formal database and cold host into the real final payload, without inactive text or evidence',async()=>{
 const f=await fixture(),{host,source,expand,options}=f;const conf=host.config.read();conf.story.play={choices:{N02:'N02-B'},parameters:{min_length:730,max_length:940}};await host.config.save(conf);
 const u=await uiFor(host);assert.equal(u.root.querySelectorAll('[data-preference-text]').length,47);
 const box=u.root.querySelector('[data-preference-group="N02"]'),control=box.querySelector('textarea');assert.match(control.value,/PERSON:=/);
 control.value='写作测试专用原文：以{{main_language}}记叙石阶上的雨。';control.dispatchEvent(new u.w.Event('input'));click(u.root,'保存更改');await settle(u.ui);assert.deepEqual(u.errors,[]);
 const rows=preferenceTextRows((await host.readDatabase()).state);assert.equal(Object.values(rows).length,1);assert.equal(Object.values(rows)[0].text,control.value);
 u.ui.dispose();await u.w.happyDOM.abort();const reopened=createMatrixHost(options);reopened.register();await reopened.before('normal');
 const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier)),messages=source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}));
 const payload={messages};await reopened.payloadReady(payload);const text=payload.messages.map(m=>m.content).join('\n');assert.equal(text.split('写作测试专用原文').length-1,1);assert.match(text,/以中文记叙石阶上的雨/);assert.match(text,/730/);assert.match(text,/940/);assert.doesNotMatch(text,/selection_key|editor_enabled|tisya.preference-text/);
 reopened.clear();const next=reopened.config.read();next.story.play.choices.N02='N02-C';await reopened.config.save(next);const data=await reopened.preferenceEditorSource();const compiled=compilePrompts(data.source,next,{...data.slots,tisya_preference_texts:JSON.stringify(rows)});assert(!JSON.stringify(compiled).includes('写作测试专用原文'));
});
test('inherited source is taken from the actual active preset and global originals survive another story',async()=>{
 const {host,source,ctx}=await fixture();const group=PREFERENCE_GROUPS.find(g=>g.id==='N02');const current=source.prompts.find(p=>p.identifier===group.slot);current.content=current.content.replace('{{'+group.slot+'}}','{{'+group.slot+'}}\n本宿主改过的原文。');
 assert.match(groupOriginalText(source,host.config.read(),group),/本宿主改过/);
 const conf=host.config.read(),key=preferenceTextKey('N02',null);conf.playDefaults={textOverrides:{[key]:{id:'global-text',group:'N02',selection:'null',text:'跨故事默认原文',enabled:true}}};await host.config.save(conf);
 ctx.chatId='other';const other=host.config.read();const result=previewPreferenceText(source,other,{}, {},group);assert.match(result.text,/跨故事默认原文/);
});
test('invalid or stale edits retain drafts and do not mutate the formal record',async()=>{
 const {host}=await fixture(),u=await uiFor(host),box=u.root.querySelector('[data-preference-group="N02"]'),control=box.querySelector('textarea');
 control.value='';control.dispatchEvent(new u.w.Event('input'));click(u.root,'保存更改');await settle(u.ui);assert(u.errors.some(e=>/不能为空/.test(e.message)));assert.equal(Object.keys(preferenceTextRows((await host.readDatabase()).state)).length,0);
 control.value='保留这份草稿';control.dispatchEvent(new u.w.Event('input'));const db=await host.readDatabase();await host.commitDatabase({operationId:'other-page',expectedRevision:db.revision,contextKey:db.contextKey,changes:[],source:{kind:'test'}});click(u.root,'保存更改');await settle(u.ui);assert(u.errors.some(e=>/另一页面/.test(e.message)));assert.equal(control.value,'保留这份草稿');assert.equal(Object.keys(preferenceTextRows((await host.readDatabase()).state)).length,0);
 u.ui.dispose();await u.w.happyDOM.abort();
});

test('custom item is created from the actual UI, saved and compiled; switching choices does not inject it',async()=>{
 const {host}=await fixture(),u=await uiFor(host);let box=u.root.querySelector('[data-preference-group="S05"]');click(box,'新建自定义项');await u.ui.settled();
 box=u.root.querySelector('[data-preference-group="S05"]');const name=box.querySelector('[aria-label="主文风底座卡 · 自定义名称"]'),text=box.querySelector('textarea');assert(name);
 name.value='灯下叙事';name.dispatchEvent(new u.w.Event('input'));text.value='自定义文风仅写被灯照亮的细节。';text.dispatchEvent(new u.w.Event('input'));click(u.root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);
 const data=await host.preferenceEditorSource(),rows=preferenceTextRows(data.database.state),record=Object.values(rows)[0];assert.equal(record.kind,'custom');assert.equal(record.name,'灯下叙事');
 const actual=compilePrompts(data.source,host.config.read(),{...data.slots,tisya_preference_texts:JSON.stringify(rows)});assert.equal(actual.prompts.map(p=>p.content).join('\n').split('自定义文风仅写').length-1,1);
 const next=host.config.read();next.story.play.choices.S05='S05-A';const other=compilePrompts(data.source,next,{...data.slots,tisya_preference_texts:JSON.stringify(rows)});assert(!JSON.stringify(other).includes('自定义文风仅写'));
 u.ui.dispose();await u.w.happyDOM.abort();
});

test('reader search resolves former spellings to a single choice with its writing slot',async t=>{
 const {host}=await fixture(),u=await uiFor(host);
 t.after(async()=>{u.ui.dispose();await u.w.happyDOM.abort();});
 function search(q){
  const library=u.root.querySelector('[data-preference-section="tisya-tag-library"]');
  const field=library.querySelector('[aria-label="搜索标签"]');
  field.value=q;field.dispatchEvent(new u.w.Event('input'));
  const items=library.querySelectorAll('[data-tag-option]');
  assert.equal(items.length,1,q);
  return items[0];
 }
 const a=search('plot.childhood_sweethearts');
 assert.equal(a.dataset.tagOption,'relation.childhood');
 assert.equal(a.dataset.slot,'plot.active_arc');
 assert.equal(search('幼驯染').dataset.tagOption,a.dataset.tagOption);
 const b=search('ＳＴＹＬＥ.restrained');
 assert.equal(b.dataset.tagOption,'persona.restrained');
 assert.equal(b.dataset.slot,'style.prose');
 assert.doesNotMatch(b.textContent,/style\.restrained|极致克制/);
 b.querySelector('input').click();
 assert.equal(search('persona.restrained').querySelector('input').checked,true);
 click(u.root,'将已选 1 个标签加入待确认');await u.ui.settled();
 assert.equal(search('style.restrained').querySelector('input').disabled,true);
 assert.equal(u.root.querySelectorAll('[data-user-preference]').length,1);
});
test('tag library uses accessible multi-select cards, batches only selected tags into pending drafts and keeps footer actions horizontal',async()=>{
 const {host}=await fixture(),u=await uiFor(host),library=u.root.querySelector('[data-preference-section="tisya-tag-library"]');assert(library);assert.equal(library.querySelector('select'),null);
 const options=[...library.querySelectorAll('[data-tag-option]')];assert(options.length>1&&options.length<=60);assert(library.querySelector('[aria-label="标签搜索结果"]'));
 for(const option of options.slice(0,2)){const check=option.querySelector('input[type="checkbox"]');check.checked=true;check.dispatchEvent(new u.w.Event('change'));}
 assert.match(library.querySelector('.tisya-preference-tag-selection').textContent,/已选：/);const add=[...library.querySelectorAll('button')].find(b=>b.textContent==='将已选 2 个标签加入待确认');assert(add);assert.equal(add.disabled,false);add.click();await u.ui.settled();
 const pending=[...u.root.querySelectorAll('[data-user-preference]')];assert.equal(pending.length,2);assert.equal(Object.keys((await host.readDatabase()).state.tables.T_PREF_SCOPES??{}).length,0,'adding cards must not write formal preferences before save');
 const expected=options.slice(0,2).map(option=>option.dataset.tagOption).sort();assert.deepEqual(pending.map(row=>row.querySelector('summary').textContent.split(' · ')[1]).sort(),expected);
 assert.equal(u.w.getComputedStyle(u.root.querySelector('.tisya-settings-actions')).display,'flex');
 for(const label of ['回退','保存更改']){const control=[...u.root.querySelectorAll('.tisya-settings-actions button')].find(b=>b.textContent===label),style=u.w.getComputedStyle(control);assert.equal(style.whiteSpace,'nowrap');assert.equal(style.writingMode,'horizontal-tb');}
 click(u.root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);const saved=Object.values((await host.readDatabase()).state.tables.T_PREF_SCOPES??{});assert.equal(saved.length,2);assert(saved.every(row=>row.values.confirmation_state==='用户确认候选'));assert.equal(u.root.querySelectorAll('[data-user-preference]').length,2);
 u.ui.dispose();await u.w.happyDOM.abort();
});
test('user feedback and directive keep separate formal fields, survive reopen and reach payload only while enabled',async()=>{
 const {host,source,expand}=await fixture();const db0=await host.readDatabase(),old={id:'existing-user',group:'USER',selection:'\"existing-user\"',kind:'user',name:'已有偏好',text:'原有指令',evidence_quote:'我不想每次都被问选A还是B',enabled:true};await host.commitDatabase({operationId:'seed-user',expectedRevision:db0.revision,contextKey:db0.contextKey,changes:preferenceTextChanges({}, {[preferenceTextKey('USER',old.id)]:old}),source:{kind:'test'}});const u=await uiFor(host);assert(![...u.root.querySelectorAll('button')].some(n=>/新建用户偏好|复制用户偏好/.test(n.textContent)));
 let row=u.root.querySelector('[data-user-preference]');const name=row.querySelector('[aria-label="用户偏好名称"]'),quote=row.querySelector('[aria-label="用户反馈原话"]'),directive=row.querySelector('[aria-label="用户偏好完整创作指令"]');
 name.value='自然停笔';name.dispatchEvent(new u.w.Event('input'));assert.equal(quote.value,'我不想每次都被问选A还是B');assert.equal(quote.disabled,true);directive.value='用户指令专用标记：在自然的情绪落点停笔。';directive.dispatchEvent(new u.w.Event('input'));click(u.root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);
 const db=await host.readDatabase(),saved=Object.values(db.state.tables.T_PREF_SCOPES)[0];assert.equal(saved.values.evidence_quote,quote.value);assert.equal(saved.values.compiled_directive,directive.value);
 row=u.root.querySelector('[data-user-preference]');assert.equal(row.querySelector('[aria-label="用户反馈原话"]').disabled,true);
 await host.before('normal');const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier)),payload={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};await host.payloadReady(payload);const final=payload.messages.map(m=>m.content).join('\n');assert.equal(final.split('用户指令专用标记').length-1,1);assert(!final.includes('我不想每次都被问选A还是B'));host.clear();
 const toggle=row.querySelector('[aria-label="启用用户偏好"]');toggle.checked=false;toggle.dispatchEvent(new u.w.Event('change'));click(u.root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);const data=await host.preferenceEditorSource(),rows=preferenceTextRows(data.database.state),compiled=compilePrompts(data.source,host.config.read(),{...data.slots,tisya_preference_texts:JSON.stringify(rows)});assert(!JSON.stringify(compiled).includes('用户指令专用标记'));assert.equal(Object.values(data.database.state.tables.T_PREF_SCOPES)[0].values.evidence_quote,quote.value);
 u.ui.dispose();await u.w.happyDOM.abort();
});
test('global user preferences use Matrix storage, survive cold reopen and reach another story without a settings sidecar',async()=>{
 const {host,ctx,source,expand,options}=await fixture(),u=await uiFor(host),scope=u.root.querySelector('[aria-label="偏好范围"]');scope.value='global';scope.dispatchEvent(new u.w.Event('change'));await u.ui.settled();
 click(u.root,'新建自定义偏好');await u.ui.settled();const row=u.root.querySelector('[data-user-preference]');row.querySelector('[aria-label="用户偏好名称"]').value='跨故事节奏';row.querySelector('[aria-label="用户偏好名称"]').dispatchEvent(new u.w.Event('input'));const text=row.querySelector('[aria-label="用户偏好完整创作指令"]');text.value='跨故事 Matrix 偏好专用标记。';text.dispatchEvent(new u.w.Event('input'));const enabled=row.querySelector('[aria-label="启用用户偏好"]');enabled.checked=true;enabled.dispatchEvent(new u.w.Event('change'));click(u.root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);
 assert.equal(Object.keys((await host.readDatabase()).state.tables.T_PREF_SCOPES).length,0,'global row must not be duplicated into the current story');const sourceData=await host.preferenceEditorSource(),saved=preferenceTextRows(sourceData.globalDatabase.state);assert.equal(Object.values(saved)[0].text,text.value);assert.equal(host.config.read().playDefaults?.textOverrides,undefined);
 u.ui.dispose();await u.w.happyDOM.abort();ctx.chatId='another-story';ctx.chatMetadata={};const other=createMatrixHost(options);other.register();await other.initialize();await other.before('normal');const active=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier)),payload={messages:source.prompts.filter(p=>!p.marker&&active.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};await other.payloadReady(payload);assert.equal(payload.messages.map(m=>m.content).join('\n').split('跨故事 Matrix 偏好专用标记').length-1,1);
});
test('preference preview waits for the global commit and immediate send waits for configuration persistence',async()=>{
 const storage=indexedStorage(new IDBFactory()),persisted=Promise.withResolvers();
 // Initial contractor registration is a separate save. Delay only the preference under test.
 let holdPreference=false;
 const {host,source,expand}=await fixture({
  lowMemory:true,storage,persistSettings:async()=>holdPreference?persisted.promise:true,
  loadCatalog:async()=>({tables:catalog.tables.filter(t=>t.id.startsWith('T_PREF_'))})
 });
 const db=await host.readGlobalPreferences(),id='delayed',key=preferenceTextKey('USER',id);
 const row={id,group:'USER',selection:JSON.stringify(id),kind:'user',name:'节奏',text:'延迟落库的全局偏好',enabled:true,evidence_quote:'',scope_type:'global'};
 const committing=Promise.withResolvers(),release=Promise.withResolvers(),commit=storage.commit;
 storage.commit=async(...args)=>{
  if(args[0]===db.contextKey){committing.resolve();await release.promise;}
  return commit(...args);
 };
 const write=host.commitGlobalPreferences({operationId:'delayed-write',contextKey:db.contextKey,expectedRevision:db.revision,changes:preferenceTextChanges({},{[key]:row})});
 await committing.promise;
 const get=storage.get;
 let reads=0;
 storage.get=(...args)=>{reads++;return get(...args);};
 const preview=host.preferenceEditorSource();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reads,0,'preview must not load the previous global rows');
 release.resolve();
 await write;
 assert.equal(preferenceTextRows((await preview).globalDatabase.state)[key].text,row.text);

 const next=host.config.read();
 next.story.play={parameters:{min_length:731,max_length:949}};
 reads=0;
 holdPreference=true;
 const saving=host.config.save(next),preparing=host.before('normal');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reads,0,'send must wait for the host to confirm settings');
 persisted.resolve(true);
 await Promise.all([saving,preparing]);
 const active=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
 const payload={messages:source.prompts.filter(p=>!p.marker&&active.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
 await host.payloadReady(payload);
 const text=payload.messages.map(m=>m.content).join('\n');
 assert(text.includes(row.text)&&text.includes('731')&&text.includes('949'));
 await host.event('GENERATION_STOPPED');
});
for(const scope of ['global','story'])test(`cold preparation refuses a concurrent ${scope} edit and the first new request matches its preview`,async()=>{
 // Keep the real workspace heads, but suppress speculative assembly so this also
 // exercises the path taken on a low-memory device.
 const {host,options,source,expand,ctx}=await fixture({
  lowMemory:true,storage:indexedStorage(new IDBFactory()),
  loadCatalog:async()=>({tables:catalog.tables.filter(t=>t.id.startsWith('T_PREF_'))})
 });
 const global=scope==='global',writer=global?host:createMatrixHost(options);
 const read=()=>global?writer.readGlobalPreferences():writer.readDatabase();
 const save=request=>global?writer.commitGlobalPreferences(request):writer.commitDatabase(request);
 const id='live-'+scope,key=preferenceTextKey('USER',id),previous='旧指令-'+scope,updated='新指令-'+scope;
 async function edit(text){
  const db=await read(),before=preferenceTextRows(db.state);
  const row={id,group:'USER',selection:JSON.stringify(id),kind:'user',name:'节奏',text,evidence_quote:'',enabled:true,scope_type:scope};
  return {operationId:'edit-'+text,expectedRevision:db.revision,contextKey:db.contextKey,changes:preferenceTextChanges(before,{...before,[key]:row}),source:{kind:'test'}};
 }
 const payload=()=>{
  const active=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
  return {messages:source.prompts.filter(p=>!p.marker&&active.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
 };
 await save(await edit(previous));
 await host.before('normal');
 assert.equal(host.historyPerformanceReport().preassemblyHits,0);
 const stale=payload(),request=await edit(updated);
 await save(request);
 await assert.rejects(host.payloadReady(stale),error=>['PREPARATION_STALE','PREASSEMBLY_STALE'].includes(error.code));
 assert.equal(host.accepted(),false);
 assert.equal(host.contextPreview(),null);
 await host.event('GENERATION_STOPPED');

 const check=messages=>{
  const text=messages.map(m=>m.content).join('\n');
  assert.equal(text.split(updated).length-1,1);
  assert(!text.includes(previous));
 };
 await host.before('normal');
 // A rejected edit cannot invalidate the preparation for the committed text.
 await assert.rejects(save({...request,operationId:'conflict-'+scope}),{code:'SAVE_CONFLICT'});
 const fresh=payload();
 await host.payloadReady(fresh);
 check(fresh.messages);
 assert.deepEqual(host.contextPreview().messages,fresh.messages);
 await host.event('GENERATION_STOPPED');
 const data=await host.preferenceEditorSource();
 const rows={...preferenceTextRows(data.globalDatabase.state),...preferenceTextRows(data.database.state)};
 const preview=compilePrompts(data.source,host.config.read(),{...data.slots,tisya_preference_texts:JSON.stringify(rows)});
 check(preview.prompts);

 // Restoring a backup can replace the source without advancing its revision.
 await host.before('normal');
 const pending=payload(),owner=global?data.globalDatabase.contextKey:ctx.chatMetadata.tisya_engine.chat_uid;
 const replacement=await options.storage.get(owner);
 replacement.state.tables.T_PREF_SCOPES[id].values.compiled_directive='同版替换-'+scope;
 await options.storage.set(owner,replacement);
 await assert.rejects(host.payloadReady(pending),error=>['PREPARATION_STALE','PREASSEMBLY_STALE'].includes(error.code));
 assert.equal(host.accepted(),false);
 await host.event('GENERATION_STOPPED');
});
test('global Matrix preference commits replay by operation ID without advancing revision',async()=>{
 const {host}=await fixture(),db=await host.preferenceEditorSource(),row={id:'global-replay',group:'USER',selection:'"global-replay"',kind:'user',name:'重放偏好',text:'重放不重复写入。',evidence_quote:'',enabled:true,scope_type:'global'},changes=preferenceTextChanges({}, {[preferenceTextKey('USER',row.id)]:row}),request={operationId:'global-replay-operation',expectedRevision:db.globalDatabase.revision,contextKey:db.globalDatabase.contextKey,changes};
 const first=await host.commitGlobalPreferences(request),replayed=await host.commitGlobalPreferences(request);assert.equal(first.revision,db.globalDatabase.revision+1);assert.equal(replayed.revision,first.revision);await assert.rejects(host.commitGlobalPreferences({...request,changes:[{...changes[0],values:{...changes[0].values,name:'另一内容'}}]}),/同一操作ID/);
});
test('legacy import routes through the unified package draft and one shared save; invalid files leave data untouched',async()=>{
 const {host}=await fixture(),u=await uiFor(host),pack={format:'tisya.preferences/1',entries:[{record:{id:'downloaded',group:'S05',selection:'"S05-A"',text:'下载包独有原文',enabled:true,kind:'override'},scope:'global',parameters:{min_length:800,max_length:1200},source:'本地导入'}]};
 click(u.root,'导入／迁移偏好与标签扩展包');await u.ui.settled();const file=u.root.querySelector('[aria-label="导入扩展包文件"]');Object.defineProperty(file,'files',{value:[{size:500,text:async()=>JSON.stringify(pack)}]});file.dispatchEvent(new u.w.Event('change'));await u.ui.settled();assert.equal(Object.values(preferenceTextRows((await host.readGlobalPreferences()).state)).length,0);assert.match(u.root.textContent,/迁移原文/);click(u.root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);
 const data=await host.preferenceEditorSource(),rows=preferenceTextRows(data.globalDatabase.state);assert.equal(Object.values(rows)[0].enabled,true);const compiled=compilePrompts(data.source,host.config.read(),{...data.slots,tisya_preference_texts:JSON.stringify(rows)});assert.equal(compiled.prompts.map(p=>p.content).join('\n').split('下载包独有原文').length-1,1);assert.equal(host.config.read().playDefaults?.textOverrides,undefined);assert.deepEqual(host.config.read().playDefaults?.parameters,{min_length:800,max_length:1200});
 const before=JSON.stringify(rows),bad=u.root.querySelector('[aria-label="导入扩展包文件"]');Object.defineProperty(bad,'files',{value:[{size:5,text:async()=>'{broken'}]});bad.dispatchEvent(new u.w.Event('change'));await u.ui.settled();assert(u.errors.length);assert.equal(JSON.stringify(preferenceTextRows((await host.readGlobalPreferences()).state)),before);
 u.ui.dispose();await u.w.happyDOM.abort();
});


test('changing choices keeps unrelated nodes, expanded editors and unsaved text; save preserves the current view',async()=>{
 const {host}=await fixture(),u=await uiFor(host),root=u.root;
 const search=root.querySelector('[aria-label="搜索偏好"]');search.value='描写占比';search.dispatchEvent(new u.w.Event('input'));
 const other=root.querySelector('[data-preference-group="S08-Mind"]'),text=other.querySelector('textarea');other.open=true;other.querySelector('[data-preference-text]').open=true;text.value='保留未保存心理原文';text.dispatchEvent(new u.w.Event('input'));
 const group=root.querySelector('[data-preference-group="S08-Look"]'),select=group.querySelector('input[type="radio"][value="S08-Look-D"]');group.open=true;select.focus();select.checked=true;select.dispatchEvent(new u.w.Event('change'));
 assert.equal(root.querySelector('[data-preference-group="S08-Mind"]'),other);assert.equal(other.querySelector('textarea'),text);assert.equal(text.value,'保留未保存心理原文');assert.equal(root.ownerDocument.activeElement,select);assert(group.open);assert(other.open);
 const multiple=root.querySelector('[data-preference-group="TECH"]'),check=multiple.querySelector('input[type="checkbox"]');check.checked=true;check.dispatchEvent(new u.w.Event('change'));assert.equal(multiple.querySelector('input[type="checkbox"]'),check);assert.equal(other.querySelector('textarea'),text);
 root.querySelector('.tisya-matrix-content').scrollTop=470;click(root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);assert.equal(root.querySelector('[aria-label="搜索偏好"]').value,'描写占比');assert(root.querySelector('[data-preference-text="S08-Mind"]').open);assert.equal(root.querySelector('.tisya-matrix-content').scrollTop,470);
 assert.equal(root.querySelector('[data-preference-group="S08-Mind"] textarea').value,'保留未保存心理原文');
 u.ui.dispose();await u.w.happyDOM.abort();
});

test('inline accordion keeps several groups open and drafts through category/status filters, then saves all once',async()=>{
 const {host}=await fixture(),u=await uiFor(host),root=u.root,before=structuredClone(host.config.read().story.play?.choices??{});
 const pov=root.querySelector('[data-preference-group="N02"]'),style=root.querySelector('[data-preference-group="S05"]');pov.open=true;style.open=true;
 const povSelect=pov.querySelector('input[type="radio"][value="N02-C"]'),styleSelect=style.querySelector('input[type="radio"][value="S05-A"]');povSelect.checked=true;povSelect.dispatchEvent(new u.w.Event('change'));styleSelect.checked=true;styleSelect.dispatchEvent(new u.w.Event('change'));
 assert(pov.open&&style.open);assert(!pov.querySelector('.tisya-preference-modified').hidden);assert(!style.querySelector('.tisya-preference-modified').hidden);assert.deepEqual(host.config.read().story.play?.choices??{},before,'no per-item save');assert.equal(u.ui.state().dirty,true);
 root.querySelector('[data-preference-category-button="文风与凝视"]').click();assert(pov.hidden);assert(!style.hidden);assert.equal(povSelect.checked,true);assert.equal(styleSelect.checked,true);
 root.querySelector('[data-preference-status="modified"]').click();assert(!style.hidden);const search=root.querySelector('[aria-label="搜索偏好"]');search.value='不存在的条目';search.dispatchEvent(new u.w.Event('input'));assert(style.hidden);search.value='主文风';search.dispatchEvent(new u.w.Event('input'));assert(!style.hidden);
 root.querySelector('[data-preference-category-button="all"]').click();root.querySelector('[data-preference-status="all"]').click();assert(pov.open&&style.open);assert.equal(povSelect.checked,true);assert.equal(styleSelect.checked,true);
 assert([...root.querySelectorAll('.tisya-settings-actions button')].some(b=>b.textContent==='保存更改'));click(root,'保存更改');await u.ui.settled();assert.deepEqual(u.errors,[]);assert.equal(host.config.read().story.play.choices.N02,'N02-C');assert.equal(host.config.read().story.play.choices.S05,'S05-A');assert.equal(u.ui.state().dirty,false);
 u.ui.dispose();await u.w.happyDOM.abort();
});

import {createTagRegistry} from '../engine/tag-system.mjs';
import {copyStyleItems,styleProfileList,collectStyleProfile,styleProfileChange} from '../engine/preference-editor.mjs';

test('old style profiles and local choices share one canonical user facet without borrowing actor preferences',()=>{
 const registry=createTagRegistry();
 const legacy={tag_id:'style.restrained',name:'克制',strength:'喜爱',desired_frequency_weight:1};
 const current={...legacy,tag_id:'persona.restrained',strength:'偏好'};
 const entries=[legacy,current];
 const saved=items=>styleProfileChange('旧稿',{choices:{},items}).values;
 const row=items=>({values:saved(items)});
 const state={tables:{T_PREF_SELECTION_OPTIONS:{old:row(entries),bad:row([legacy,{...current,evidence_quote:'PRIVATE'}])}}};
 const before=structuredClone(state),[ok,invalid]=styleProfileList(state,registry);
 assert.deepEqual(ok.items,[{...legacy,tag_id:'persona.restrained'}]);
 assert.equal(invalid.invalid,true);
 assert.deepEqual(state,before);
 const local={a:{...legacy,kind:'user',enabled:true,confirmation_state:'confirmed',owner_type:'character'}};
 assert.deepEqual(collectStyleProfile({},local,registry).items,[]);
 assert.equal(copyStyleItems(local,entries,registry).length,1);
 assert.equal(copyStyleItems(local,entries,registry).length,0);
 assert.deepEqual(collectStyleProfile({},local,registry).items,ok.items);
 local.b={...local.a,owner_type:'user',strength:'必须'};
 assert.equal(collectStyleProfile({},local,registry).items[0].strength,'必须');
 assert.equal(copyStyleItems({b:local.b},[current],registry).length,0);
});

test('named style copies selected prose and confirmed style tags only, never evidence, identities, pending items or an implicit global preference',async()=>{
 const {host,ctx}=await fixture(),registry=createTagRegistry(),tag=[...registry.tags.values()].find(t=>t.label==='克制');
 const rows={};copyStyleItems(rows,[{name:'克制',tag_id:tag.id},{name:'本篇禁用词句',text:'留白'},{name:'人名',text:'CANARY_PENDING'},{name:'人物',text:'CANARY_PRIVATE'}]);
 const values=Object.values(rows);values[0].evidence_quote='CANARY_EVIDENCE';values[2].confirmation_state='pending';values[3].subject_ref='CANARY_TARGET';
 const profile=collectStyleProfile({choices:{S05:'S05-B',N01:'CANARY',N02:'N02-B'}},rows,registry,{custom:true});
 assert.equal(profile.items.length,2);assert.deepEqual(profile.choices,{S05:'S05-B'});assert.doesNotMatch(JSON.stringify(profile),/CANARY/);
 const database=await host.readGlobalPreferences();await host.commitGlobalPreferences({...database,expectedRevision:database.revision,operationId:'style-1',changes:[styleProfileChange('西幻',profile)]});
 ctx.chatId='other';const stored=(await host.readGlobalPreferences()).state;
 assert.deepEqual(preferenceTextRows(stored),{});const [p]=styleProfileList(stored,registry);assert.equal(p.name,'西幻');assert.deepEqual(p.items,profile.items);
 const local={};assert.equal(copyStyleItems(local,p.items).length,2);assert.equal(copyStyleItems(local,p.items).length,0);Object.values(local)[1].text='新卡';assert.equal(p.items[1].text,'留白');
});
test('preference page saves a reusable style, previews a copy and applies to current story only',async()=>{
 const {host,ctx}=await fixture(),conf=host.config.read();conf.story.play={choices:{S05:'S05-B',N02:'N02-B'}};await host.config.save(conf);
 let u=await uiFor(host);const press=async t=>{click(u.root,t);await settle(u.ui);assert.deepEqual(u.errors,[]);};
 await press('将当前文风另存为方案');u.root.querySelector('[aria-label="文风方案名称"]').value='古风';await press('加入方案列表');await press('保存更改');
 u.ui.dispose();await u.w.happyDOM.abort();
 ctx.chatId='新故事';ctx.chatMetadata={};await host.initialize();u=await uiFor(host);
 await press('古风');assert.equal(host.config.read().story.play,undefined);await press('应用到本篇草稿');await press('保存更改');
 assert.deepEqual(host.config.read().story.play.choices,{S05:'S05-B'});u.ui.dispose();await u.w.happyDOM.abort();
});
test('cross-story lookup excludes current owner and invalidates old source after a new commit',async()=>{
 const {options,ctx}=await fixture(),storage=indexedStorage(new IDBFactory());ctx.chatMetadata={};
 const h=createMatrixHost({...options,storage});await h.initialize();const original=ctx.chatMetadata.tisya_engine.chat_uid;
 const conf=h.config.read();conf.story.play={choices:{S05:'S05-B'}};await h.config.save(conf);
 ctx.chatId='新故事';ctx.chatMetadata={};await h.initialize();const list=await h.storyStyles();
 assert.equal(list.length,1);assert.equal(list[0].name,'editor');assert.deepEqual((await list[0].read()).choices,{S05:'S05-B'});
 const previous=await storage.get(original);await storage.commit(original,previous.local_revision,{...previous,local_revision:previous.local_revision+1});
 await assert.rejects(list[0].read(),{code:'STYLE_SOURCE_CHANGED'});
 ctx.chatId='第三个故事';await assert.rejects(list[0].read(),{code:'CHAT_CHANGED'});
});

test('text-only scoped edits keep the evidence separate, and a missing strength stays empty',()=>{
 const id='row',key=preferenceTextKey('USER',id),r={id,group:'USER',kind:'user',selection:JSON.stringify(id),name:'见面',text:'先打招呼',evidence_quote:'原句不发',enabled:true,scope_type:'pair',subject_ref:'阿甲－阿乙',strength:'必须'};
 const [change]=preferenceTextChanges({},{[key]:r});assert.equal(change.values.subject_ref,r.subject_ref);assert.equal(change.values.strength,'必须');assert.equal(change.values.scope_type,'pair');
 const [edit]=preferenceTextChanges({[key]:r},{[key]:{...r,strength:'偏好'}});assert.equal(edit.values.strength,'偏好');assert.equal(edit.values.evidence_quote,undefined);
 const values={...change.values};delete values.strength;
 const state={tables:{T_PREF_SCOPES:{[id]:{values}}}};assert.equal(preferenceTextRows(state)[key].strength,undefined);
});
