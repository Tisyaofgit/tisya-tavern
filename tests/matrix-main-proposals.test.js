import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {Window} from 'happy-dom';
import {createMatrixHost} from '../engine/host.mjs';
import {createTableService} from '../tables/service.js';
import {matrixConfigurationService,mountMatrixConfiguration} from '../engine/ui.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {initializeState,materials} from '../engine/materials.mjs';
import {baseline} from '../engine/config.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {acceptReply} from '../engine/reply.mjs';
import {prepareMatrixSheets,applyMatrixChanges} from '../tables/foundation/engine.js';
import {pendingMainProposalText,MAIN_PROPOSAL_TABLE_IDS,THREE_SYSTEM_MAPPING,mainProposalReviewChanges,prepareMainProposalRedraw,acceptMainProposalRedraw} from '../engine/main-proposals.mjs';
import {preferenceTextRows} from '../engine/preference-editor.mjs';
import {compileTagProjection,preferenceExtensionPacks,createTagRegistry,validateExtensionPack} from '../engine/tag-system.mjs';
import {parseDisplayEnvelope} from '../reader-core.js';
import {defaultWorldlineConfig,worldlineChanges,WORLDLINE_SCHEMA} from '../engine/worldline-config.mjs';
import {inspectMessage} from '../reader.js';
import {richFixture} from './fixtures/journey-r4.cjs';

const clone=structuredClone,catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
function form(state,tableId,values,recordId=null,heading=null){
 const context=prepareMatrixSheets({state},{kind:'rows',task:'main',mode:'revise',operationId:'test-form',tableIds:MAIN_PROPOSAL_TABLE_IDS}),t=context.catalog.templates.find(t=>t.id===tableId),reference=recordId?context.references.find(r=>r.tableId===tableId&&r.recordId===recordId):null;
 if(recordId)assert(reference,'missing proposal reference '+recordId);
 return '【'+(heading??reference?.display??t.label+'／1')+'】\n'+Object.entries(values).map(([key,value])=>{const f=t.fields.find(f=>f.key===key);assert(f,key);const text=Array.isArray(value)?value.join('；'):String(value);return f.row+' '+f.label+'：'+(f.definition.multiline?text.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n'):text);}).join('\n');
}
const preference=(directive='保持克制，先观察再回应',extra={})=>({operation:'新增',name:'克制控场',preference_kind:'文字偏好',directive,owner_type:'user',scope_type:'story',strength:'喜爱',evidence_quote:'不要猴急',...extra});
const reply=(n,proposal='')=>`<reply><task/><title>提案${n}</title><body>1 第${n}轮，他停下来观察对方，用户明确说不要猴急。</body><cells/><archive/>${proposal?`<proposals>${proposal}</proposals>`:'<proposals/>'}<actions/></reply>`;
async function fixture(){
 const macros=new Map(),ctx={chatId:'main-proposals',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro:(k,f)=>macros.set(k,f)};
 const storage=indexedStorage(new IDBFactory()),source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)},expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(s,k)=>macros.get(k)?.()??(k==='user'?'user':k==='char'?'char':s));let auxiliaryCalls=0;
 const options={getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand,request:async()=>{auxiliaryCalls++;throw Error('P0 不应调用辅助 API');}};
 const host=createMatrixHost(options);host.register();await host.import({state:initializeState(catalog,{session_ref:ctx.chatId,branch_ref:'main'})});
 async function prepare(type='normal',appendUser=true){if(type==='normal'&&appendUser)ctx.chat.push({is_user:true,mes:'继续'});await host.before(type);const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier)),payload={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};await host.payloadReady(payload);return payload;}
 async function accept(raw){const payload=await prepare();ctx.chat.push({mes:typeof raw==='function'?raw(payload):raw});await host.event('GENERATION_ENDED');return host.export();}
 async function review(tableId,recordId,action,instruction=''){const db=await host.readDatabase();return host.reviewMainProposal({tableId,recordId,action,instruction,contextKey:db.contextKey,expectedRevision:db.revision});}
 return {ctx,host,options,storage,prepare,accept,review,cold:()=>createMatrixHost(options),auxiliaryCalls:()=>auxiliaryCalls};
}
const only=(state,tableId)=>{const rows=Object.entries(state.tables[tableId]??{});assert.equal(rows.length,1,tableId);return rows[0];};


test('approved text preferences keep their own scope, target and strength in the final request without sending evidence',async()=>{
 const f=await fixture(),db=await f.host.readDatabase();
 const changes=[
  ['character','一号来客','必须','FIRST'],['pair','一号来客－同行者','喜爱','SECOND'],['story','','禁止','THIRD'],['scene','旧街','偏好','FOURTH'],['character','其他角色','必须','SKIPPED'],['pair','其他组合','必须','OFF']
 ].map(([scope_type,subject_ref,strength,name],i)=>({tableId:'T_PREF_SCOPES',recordId:'text-'+i,values:{compiled_directive:'DIRECTION_'+name,contrib_id:'tisya.preference-editor/1',enabled:i!==5,confirmation_state:i===4?'用户确认候选':'用户明确',name,scope_type,subject_ref,owner_type:scope_type==='pair'?'relation':'user',strength,evidence_quote:'PRIVATE_FEEDBACK_CANARY_'+name}}));
 await f.host.commitDatabase({operationId:'check-scoped',contextKey:db.contextKey,expectedRevision:db.revision,changes,source:{kind:'test'}});
 const p=await f.prepare(),wire=p.messages.map(m=>m.content).join('\n');
 assert.doesNotMatch(wire,/PRIVATE_FEEDBACK_CANARY|DIRECTION_SKIPPED|DIRECTION_OFF/);
 for(const fragment of ['作用域=人物；仅限对象=一号来客；强度=必须\nDIRECTION_FIRST','作用域=组合；仅限对象=一号来客－同行者；强度=喜爱\nDIRECTION_SECOND','作用域=本故事；强度=禁止\nDIRECTION_THIRD','作用域=场景；仅限对象=旧街；强度=偏好\nDIRECTION_FOURTH'])assert.equal(wire.split(fragment).length,2,fragment);
 assert.equal((await f.host.readDatabase()).state.tables.T_PREF_SCOPES['text-1'].values.evidence_quote,'PRIVATE_FEEDBACK_CANARY_SECOND');
});

test('three-system mapping and all six main-API forms are scalar and visible in the real request',async()=>{
 assert.deepEqual(Object.keys(THREE_SYSTEM_MAPPING),['event_chain','global_knowledge','object_archive']);assert.equal(MAIN_PROPOSAL_TABLE_IDS.length,6);
 const f=await fixture(),payload=await f.prepare(),text=payload.messages.map(m=>m.content).join('\n'),start=text.indexOf('proposals 可填写的表单：');assert(start>=0);const section=text.slice(start);
 for(const label of ['偏好提案','标签提案','坐标组提案','语料提案','技法提案','执行链提案'])assert(section.includes(label),label);
 assert(!section.includes('此复杂值仍须JSON'));assert(!section.includes('proposal_status'));assert(!section.includes('original_values_json'));assert(text.includes('<proposals>'));
});

test('proposal block survives the public display parser without becoming visible prose',()=>{
 const source=richFixture().replace('<archive/>','<archive/>\n<proposals>【偏好提案／1】\n8 操作：新增</proposals>'),parsed=parseDisplayEnvelope(source),view=inspectMessage(source);
 assert(parsed.blocks.proposals.includes('偏好提案'));assert.deepEqual(parsed.attrs.proposals,{});assert.deepEqual(parsed.wire.order.slice(-4),['archive','proposals','memory','actions']);assert.deepEqual(parsed.wire.attrs.proposals,{});assert(view.body.value);assert.equal(view.details.error,undefined);assert.equal(view.journey.error,undefined);assert(!view.body.value.includes('偏好提案'));
 const empty=parseDisplayEnvelope(richFixture().replace('<archive/>','<archive/><proposals/>'));assert.equal(empty.blocks.proposals,'');
 for(const invalid of [
  richFixture().replace('<archive/>','<archive/><proposals/><proposals/>'),
  richFixture().replace('<actions','<proposals/><actions'),
  richFixture().replace('<archive/>','<archive/><proposals><nested/></proposals>'),
  richFixture().replace('<archive/>','<archive/><proposals><!--填写--></proposals>')
 ])assert.throws(()=>parseDisplayEnvelope(invalid));
});

test('one main reply stages a preference without auxiliary API or projection; explicit adoption persists and reaches payload',async()=>{
 const f=await fixture();let saved=await f.accept(reply(1,form(initializeState(catalog),'T_PROP_PREFERENCES',preference())));assert.equal(f.auxiliaryCalls(),0);
 const [id,row]=only(saved.state,'T_PROP_PREFERENCES');assert.equal(row.values.proposal_status,'pending');assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,0);assert(!materials(new Runtime(saved.state)).tisya_material_cell_prompts.includes('不要猴急'));
 const accepted=await f.review('T_PROP_PREFERENCES',id,'accept');saved=await f.host.export();assert.equal(accepted.receipt.status,'COMMITTED');assert.equal(Object.values(saved.state.tables.T_PREF_SCOPES).length,1);assert.equal(saved.state.tables.T_PROP_PREFERENCES[id].values.proposal_status,'accepted');
 assert(Object.values(preferenceTextRows(saved.state)).some(row=>row.text.includes('先观察再回应')));const payload=await f.prepare();assert(payload.messages.some(m=>m.content.includes('先观察再回应')));
 const cold=f.cold();await cold.sync();assert.deepEqual((await cold.export()).state,saved.state);assert.equal(f.auxiliaryCalls(),0);
});

test('adopting a proposal replaces preassembled context and the next native request consumes only the approved view',async()=>{
 const f=await fixture(),table='T_PROP_PREFERENCES';
 const saved=await f.accept(reply(1,form(initializeState(catalog),table,preference('APPROVED_DIRECTION')))),[id]=only(saved.state,table);
 const history=()=>f.host.historyPerformanceReport();
 const ready=async expected=>{
  for(let i=0;i<240&&history().preassemblyReady<expected;i++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.ok(history().preassemblyReady>=expected);
 };
 await ready(1);
 const {preassemblyReady,preassemblyHits,deskPrepared}=history();
 await f.review(table,id,'accept');
 await ready(preassemblyReady+1);
 const payload=await f.prepare('normal',false);
 assert.equal(history().preassemblyHits,preassemblyHits+1);
 assert.equal(history().deskPrepared,deskPrepared);
 assert.ok(payload.messages.some(m=>m.content.includes('APPROVED_DIRECTION')));
 await f.host.event('GENERATION_STOPPED');
});

test('forged review source cannot write ordinary read-only fields',async()=>{
 const f=await fixture(),db=await f.host.readDatabase();
 await assert.rejects(f.host.commitDatabase({operationId:'forged-main-proposal-review',expectedRevision:db.revision,contextKey:db.contextKey,changes:[{tableId:'T_CHAR_DOSSIER',recordId:'ordinary',values:{likes_with_reasons:'越权派生值'}}],source:{kind:'main-proposal-review',tableId:'T_CHAR_DOSSIER',recordId:'ordinary'}}),{code:'DERIVED_WRITE'});
 assert.equal((await f.host.readDatabase()).revision,db.revision);
});

test('rejection stays out of projection and main reply replay cannot duplicate proposals',()=>{
 const e=new Runtime(initializeState(catalog,{session_ref:'replay',branch_ref:'main'})),raw=reply(1,form(e.data,'T_PROP_PREFERENCES',preference()));acceptReply(e,raw,'m1');const [id]=only(e.data,'T_PROP_PREFERENCES');
 const replay=acceptReply(e,raw,'m1');assert.equal(replay.status,'REPLAY');assert.equal(Object.keys(e.rows('T_PROP_PREFERENCES')).length,1);
 const changes=mainProposalReviewChanges(e.data,{tableId:'T_PROP_PREFERENCES',recordId:id,action:'reject'});for(const change of changes)for(const [key,value]of Object.entries(change.values))e.set([change.tableId,change.recordId,key,[]],value);
 assert.equal(e.rows('T_PROP_PREFERENCES')[id].values.proposal_status,'rejected');assert.equal(Object.keys(e.rows('T_PREF_SCOPES')).length,0);assert.throws(()=>mainProposalReviewChanges(e.data,{tableId:'T_PROP_PREFERENCES',recordId:id,action:'accept'}),/已处理/);
});

test('redraw keeps the same proposal and original snapshot, then adoption creates one formal preference',async()=>{
 const f=await fixture();let saved=await f.accept(reply(1,form(initializeState(catalog),'T_PROP_PREFERENCES',preference())));const [id]=only(saved.state,'T_PROP_PREFERENCES');await f.review('T_PROP_PREFERENCES',id,'redraw','更强调停顿，不要重复');
 saved=await f.host.export();assert.equal(saved.state.tables.T_PROP_PREFERENCES[id].values.proposal_status,'redraw_pending');assert(materials(new Runtime(saved.state)).tisya_material_cell_prompts.includes('更强调停顿'));
 saved=await f.accept(({messages})=>{
  const text=messages.map(m=>m.content).join('\n');
  const line='【Pre01】克制控场｜用户修正指令：更强调停顿，不要重复';
  assert.equal(text.split(line).length,2);assert.equal(text.split('更强调停顿，不要重复').length,2);
  assert(!text.includes(id));assert(!text.includes('original_values_json'));
  const code=text.match(/【([A-Za-z]+\d+)】克制控场｜用户修正指令/)[1];
  return reply(2,form(saved.state,'T_PROP_PREFERENCES',{directive:'先停顿半拍，再克制回应'},id,code));
 });
 assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,0);
 assert(!pendingMainProposalText(saved.state));
 const row=saved.state.tables.T_PROP_PREFERENCES[id];assert.equal(row.values.proposal_status,'pending');assert.equal(row.values.revision_count,1);assert(row.values.original_values_json.includes('先观察再回应'));
 await f.review('T_PROP_PREFERENCES',id,'accept');saved=await f.host.export();assert.equal(Object.keys(saved.state.tables.T_PROP_PREFERENCES).length,1);assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,1);assert(Object.values(saved.state.tables.T_PREF_SCOPES)[0].values.compiled_directive.includes('停顿半拍'));
});

test('redraw uses the stored number even for equal names and never invents an unassigned number',()=>{
 const table='T_PROP_PREFERENCES',e=new Runtime(initializeState(catalog));
 for(const [key,note] of [['one','甲'],['two','乙'],['three','丙']]){
  e.newRecord(table,{...preference(),proposal_status:'redraw_pending',review_instruction:note},key);
 }
 const data=e.data;
 delete data.runtime.form_numbers['$'+table].rows.$two;
 const before=structuredClone(data),lines=pendingMainProposalText(data).split('\n');
 assert.deepEqual(lines.slice(1),['【Pre01】克制控场｜用户修正指令：甲','【Pre03】克制控场｜用户修正指令：丙']);
 assert.deepEqual(data,before);assert.equal(pendingMainProposalText({tables:{}}),'');
});

test('P4 specialist redraw reuses form ownership and the same review transaction without direct adoption',async()=>{
 const f=await fixture();let saved=await f.accept(reply(1,form(initializeState(catalog),'T_PROP_PREFERENCES',preference())));const [id]=only(saved.state,'T_PROP_PREFERENCES');await f.review('T_PROP_PREFERENCES',id,'redraw','增加停顿，保持克制');
 const snapshot=await f.host.readDatabase(),prepared=prepareMainProposalRedraw(snapshot,{tableId:'T_PROP_PREFERENCES',recordId:id});assert.equal(prepared.task,'preferenceAnalysis');assert.equal(prepared.input.source.recordId,id);
 const raw=reply(2).replace('<cells/>','<cells>'+form(snapshot.state,'T_PROP_PREFERENCES',{directive:'先停顿半拍，再克制回应'},id)+'</cells>'),accepted=acceptMainProposalRedraw(snapshot,prepared,raw);assert.equal(accepted.values.directive,'先停顿半拍，再克制回应');
 const result=await f.host.reviewMainProposal({tableId:'T_PROP_PREFERENCES',recordId:id,action:'revise',values:accepted.values,contextKey:snapshot.contextKey,expectedRevision:snapshot.revision});saved=await f.host.export();const row=saved.state.tables.T_PROP_PREFERENCES[id];assert.equal(row.values.proposal_status,'pending');assert.equal(row.values.revision_count,1);assert.equal(row.values.review_instruction,'');assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,0);
 await f.review('T_PROP_PREFERENCES',id,'accept');saved=await f.host.export();assert(Object.values(saved.state.tables.T_PREF_SCOPES)[0].values.compiled_directive.includes('停顿半拍'));
});

test('P4 specialist cannot redraw another row, execute story blocks, or skip the redraw state',async()=>{
 const f=await fixture();const saved=await f.accept(reply(1,form(initializeState(catalog),'T_PROP_PREFERENCES',preference()))),[id]=only(saved.state,'T_PROP_PREFERENCES'),snapshot=await f.host.readDatabase();
 assert.throws(()=>prepareMainProposalRedraw(snapshot,{tableId:'T_PROP_PREFERENCES',recordId:id}),/先.*打回/);await f.review('T_PROP_PREFERENCES',id,'redraw','修正');const current=await f.host.readDatabase(),prepared=prepareMainProposalRedraw(current,{tableId:'T_PROP_PREFERENCES',recordId:id});
 const foreign=reply(2).replace('<cells/>','<cells>'+form(current.state,'T_PROP_CORPORA',{operation:'新增',name:'越权',brief:'a',full:'b'})+'</cells>');assert.throws(()=>acceptMainProposalRedraw(current,prepared,foreign),/只能修改|表单未登记/);
 const executing=reply(2).replace('<cells/>','<cells>'+form(current.state,'T_PROP_PREFERENCES',{directive:'有效修正'},id)+'</cells>').replace('<archive/>','<archive>越权</archive>');assert.throws(()=>acceptMainProposalRedraw(current,prepared,executing),/不能写入/);
});

test('P4 production composition and preference UI redraw through one routed request and one review transaction',async()=>{
 const f=await fixture();let saved=await f.accept(reply(1,form(initializeState(catalog),'T_PROP_PREFERENCES',preference())));const [id]=only(saved.state,'T_PROP_PREFERENCES'),reviews=[],calls=[];
 const matrixHost={...f.host,reviewMainProposal:async input=>{reviews.push(input.action);return f.host.reviewMainProposal(input);}},request=async(task,text,{signal}={})=>{
  assert(signal instanceof AbortSignal);const input=JSON.parse(text),snapshot=await f.host.readDatabase();calls.push({task,input});assert.equal(task,'preferenceAnalysis');assert.equal(input.task,task);assert.equal(input.source.recordId,id);assert.equal(input.source.instruction,'增加停顿，保持克制');assert(input.forms.includes('偏好提案'));
  return reply(2).replace('<cells/>','<cells>'+form(snapshot.state,'T_PROP_PREFERENCES',{directive:'先停顿半拍，再克制回应'},id)+'</cells>');
 };
 const service=createTableService({store:{read:()=>({key:f.ctx.chatId,world:{}})},getContext:()=>f.ctx,request,books:{},conditionService:{},matrixDatabase:{read:()=>f.host.readDatabase(),commit:patch=>f.host.commitDatabase(patch)},matrixHost});
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);const errors=[],ui=mountMatrixConfiguration(w.document,root,{service:matrixConfigurationService(f.host,service),onError:e=>errors.push(e)});
 const click=async label=>{const button=[...root.querySelectorAll('button')].find(n=>n.textContent===label);assert(button,label);button.click();await ui.settled();};
 try{
  await ui.ready;assert.equal(root.querySelector('.tisya-matrix-page-heading h3')?.textContent,'游玩偏好');assert(!root.querySelector('.tisya-preference-hero'));let row=root.querySelector('.tisya-preference-review-host [data-main-proposal="'+id+'"]');assert(row);assert.equal(row.getAttribute('aria-selected'),'true');const detail=root.querySelector('.tisya-preference-proposal-detail');assert(detail.open);assert(![...detail.querySelectorAll('button')].some(n=>n.textContent==='使用专项 API 重绘'));
  const correction=detail.querySelector('[aria-label="提案修正指令"]');correction.value='增加停顿，保持克制';correction.dispatchEvent(new w.Event('input'));await click('打回，等待重绘');await click('送出修正并等待重绘');
  row=root.querySelector('.tisya-preference-proposal-detail');assert([...row.querySelectorAll('button')].some(n=>n.textContent==='使用专项 API 重绘'));assert.equal(Object.keys((await f.host.readDatabase()).state.tables.T_PREF_SCOPES).length,0);
  await click('使用专项 API 重绘');saved=await f.host.readDatabase();assert.equal(saved.state.tables.T_PROP_PREFERENCES[id].values.proposal_status,'pending');assert.equal(saved.state.tables.T_PROP_PREFERENCES[id].values.revision_count,1);assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,0);assert.equal(calls.length,1);assert.deepEqual(reviews,['redraw','revise']);
  row=root.querySelector('.tisya-preference-proposal-detail');assert(![...row.querySelectorAll('button')].some(n=>n.textContent==='使用专项 API 重绘'));await click('采用并生效');saved=await f.host.readDatabase();assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,1);assert.deepEqual(reviews,['redraw','revise','accept']);assert.deepEqual(errors,[]);
 }finally{ui.dispose();await w.happyDOM.abort();w.close();}
});

test('proposal block cannot write formal preference, cells, archive, or program-owned tables',()=>{
 const e=new Runtime(initializeState(catalog,{session_ref:'ownership',branch_ref:'main'}));
 for(const tableId of ['T_PREF_SCOPES','T_CHAR_DOSSIER','T_DYN_EVENTS','T_SYS_ARCHIVE_BATCHES']){
  const raw=reply(1,`【${tableId}／1】\n1 名称：越权`);acceptReply(e,raw,'m'+tableId);assert(Object.values(e.data.runtime.sources).at(-1).settlement.warnings.some(w=>w.code==='PROPOSAL_VALIDATION'),tableId);
 }
 assert.equal(Object.keys(e.rows('T_PREF_SCOPES')).length,0);assert.equal(Object.keys(e.rows('T_CHAR_DOSSIER')).length,0);assert.equal(Object.keys(e.rows('T_DYN_EVENTS')).length,0);assert.equal(Object.keys(e.rows('T_PROP_PREFERENCES')).length,0);
});

test('all knowledge forms adopt into one validated shared pack and drive deterministic projection',async()=>{
 const f=await fixture(),base=initializeState(catalog),forms=[
  ['T_PROP_COORDINATES',{operation:'新增',name:'互动四极',x_negative:'内敛',x_positive:'外放',y_negative:'迂回',y_positive:'直觉',pole_semantics:'内敛=克制；外放=直率；迂回=引导；直觉=坦承',quadrants:'外放×直觉=直率坦白'}],
  ['T_PROP_CORPORA',{operation:'新增',name:'雨夜语料',domain:'scene',brief:'雨声与停顿。',full:'雨点敲窗，目光在指尖停留。'}],
  ['T_PROP_TECHNIQUES',{operation:'新增',name:'停顿技法',purpose:'制造呼吸空间',steps:'观察=读取指尖；停顿=保留半拍',brief:'先停半拍。',full:'先读取指尖，再保留半拍，等待回应。'}],
  ['T_PROP_CHAINS',{operation:'新增',name:'渐进链',stages:'注意｜建立关注｜观察独特细节｜对方察觉｜｜锁定细节\n停顿｜留出选择｜触碰前停顿｜对方回应｜注意｜停半拍'}]
 ];
 let saved;for(let i=0;i<forms.length;i++){const [table,values]=forms[i];saved=await f.accept(reply(i+1,form(saved?.state??base,table,values)));const [id]=Object.entries(saved.state.tables[table]).filter(([,r])=>r.values.proposal_status==='pending').map(([id])=>id);await f.review(table,id,'accept');saved=await f.host.export();}
 assert(Object.values(saved.state.tables.T_PREF_SCOPES).some(row=>row.values.owner_type==='workshop_pack'&&row.values.contrib_id==='tisya.main-proposals/1'),'knowledge adoption must use the unified workshop record');const pack=preferenceExtensionPacks(saved.state)[0],ids=Object.fromEntries(['axes','corpora','techniques','chains'].map(kind=>[kind,pack[kind][0].id]));
 saved=await f.accept(reply(5,form(saved.state,'T_PROP_TAGS',{operation:'新增',name:'雨夜克制',owner_types:['user'],scope_types:['story'],trigger_types:['tag'],axis_ref:ids.axes,axis_centers:'内敛=20',axis_radiuses:'内敛=30',corpora_refs:[ids.corpora],technique_refs:[ids.techniques],chain_refs:[ids.chains],summary:'雨夜中克制推进'})));
 const [tagProposal]=only(saved.state,'T_PROP_TAGS');await f.review('T_PROP_TAGS',tagProposal,'accept');saved=await f.host.export();const tag=preferenceExtensionPacks(saved.state)[0].tags[0];
 saved=await f.accept(reply(6,form(saved.state,'T_PROP_CORPORA',{operation:'修订',target_ref:'雨夜语料',name:'雨夜语料新版',brief:'新雨夜简述。',full:'新雨夜落在指尖。'}).replace('／1】','／2】')));const corpusRevision=Object.entries(saved.state.tables.T_PROP_CORPORA).find(([,r])=>r.values.proposal_status==='pending')[0];await f.review('T_PROP_CORPORA',corpusRevision,'accept');saved=await f.host.export();const corpora=preferenceExtensionPacks(saved.state)[0].corpora;assert.equal(corpora.length,1);assert.equal(corpora[0].id,ids.corpora);assert.equal(corpora[0].full,'新雨夜落在指尖。');
 saved=await f.accept(reply(7,form(saved.state,'T_PROP_PREFERENCES',preference('',{name:'启用雨夜克制',preference_kind:'标签偏好',tag_ref:tag.label,directive:undefined}))));const [pref]=Object.entries(saved.state.tables.T_PROP_PREFERENCES).filter(([,r])=>r.values.name==='启用雨夜克制').map(([id])=>id);await f.review('T_PROP_PREFERENCES',pref,'accept');saved=await f.host.export();assert.equal(Object.values(saved.state.tables.T_PREF_SCOPES).find(r=>r.values.name==='启用雨夜克制').values.tag_id,tag.id);
 const projection=compileTagProjection({state:saved.state,tier:'full'});assert(projection.hits.some(hit=>hit.tag.id===tag.id));assert(projection.text.includes('新雨夜落在指尖'));assert(projection.text.includes('先读取指尖'));assert(projection.text.includes('观察独特细节'));assert.equal(f.auxiliaryCalls(),0);
});

test('invalid knowledge reference and stale CAS fail closed without marking proposal accepted',async()=>{
 const f=await fixture();let saved=await f.accept(reply(1,form(initializeState(catalog),'T_PROP_TAGS',{operation:'新增',name:'坏引用',owner_types:['user'],scope_types:['story'],corpora_refs:['missing.corpus']})));const [id]=only(saved.state,'T_PROP_TAGS');
 await assert.rejects(f.review('T_PROP_TAGS',id,'accept'),/不存在的资源/);saved=await f.host.export();assert.equal(saved.state.tables.T_PROP_TAGS[id].values.proposal_status,'pending');assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,0);
 await assert.rejects(f.host.reviewMainProposal({tableId:'T_PROP_TAGS',recordId:id,action:'reject',contextKey:'wrong',expectedRevision:-1}),/提案已随存档更新|存档已更新/);assert.equal((await f.host.export()).state.tables.T_PROP_TAGS[id].values.proposal_status,'pending');
});

test('disable needs only a target and global adoption is explicitly fail-closed in P0',()=>{
 const e=new Runtime(initializeState(catalog,{session_ref:'guards',branch_ref:'main'}));e.newRecord('T_PREF_SCOPES',{name:'旧偏好',compiled_directive:'旧内容',enabled:true},'old');
 acceptReply(e,reply(1,form(e.data,'T_PROP_PREFERENCES',{operation:'停用',target_ref:'old'})),'m1');const [id]=only(e.data,'T_PROP_PREFERENCES'),changes=mainProposalReviewChanges(e.data,{tableId:'T_PROP_PREFERENCES',recordId:id,action:'accept'});assert.equal(changes[0].values.enabled,false);
 acceptReply(e,reply(2,form(e.data,'T_PROP_PREFERENCES',preference('全局内容',{scope_type:'global'})).replace('／1】','／2】')),'m2');const global=Object.entries(e.rows('T_PROP_PREFERENCES')).find(([,r])=>r.values.scope_type==='global')[0];assert.throws(()=>mainProposalReviewChanges(e.data,{tableId:'T_PROP_PREFERENCES',recordId:global,action:'accept'}),/PROPOSAL_GLOBAL_SCOPE|跨工作区半提交/);assert.equal(e.rows('T_PROP_PREFERENCES')[global].values.proposal_status,'pending');
 acceptReply(e,reply(3,form(e.data,'T_PROP_COORDINATES',{operation:'停用',target_ref:'missing.axis'})),'m3');const [coordinate]=only(e.data,'T_PROP_COORDINATES');assert.throws(()=>mainProposalReviewChanges(e.data,{tableId:'T_PROP_COORDINATES',recordId:coordinate,action:'accept'}),/PROPOSAL_TARGET|唯一已登记目标/);assert.equal(e.rows('T_PROP_COORDINATES')[coordinate].values.proposal_status,'pending');
});

test('saved worldline reaches the actual request with an NPC interaction target and excluded roles',async()=>{
 const f=await fixture(),config={...defaultWorldlineConfig(),worldline_ref:'world.synthetic',user_ref:'user',interaction_target_ref:'npc',role_rules:[{entity_ref:'absent',label:'未登场角色',presence:'absent'}]},db=await f.host.readDatabase();
 await f.host.commitDatabase({operationId:'worldline-wire',expectedRevision:db.revision,contextKey:db.contextKey,schema:[WORLDLINE_SCHEMA],changes:[
  ...['user','npc'].flatMap(id=>[
   {tableId:'T_CHAR_DOSSIER',recordId:'dossier-'+id,values:{name:id==='user'?'合成用户':'合成关注角色'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'origin-'+id,values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier-'+id,reference_kind:'record',resolution_status:'resolved'}},
   {tableId:'T_SYS_ENTITIES',recordId:id,values:{kind:'character',origin_record_ref:'origin-'+id}}
  ]),
  ...worldlineChanges(config)
 ],source:{kind:'worldline-config'}});
 const payload=await f.prepare(),text=payload.messages.map(m=>m.content).join('\n');assert.match(text,/\[WORLDLINE\.CONFIG\]/);assert.match(text,/当前互动对象：合成关注角色/);assert.match(text,/本世界线不引入：未登场角色/);assert.match(text,/身份与互动对象分离/);
});

test('review page writes through the real Matrix host, survives reload and leaves unconfirmed defaults isolated',async()=>{
 const {mountPreferenceAudit}=await import('../engine/preference-audit.mjs');
 const f=await fixture();await f.accept(reply(1,form(initializeState(catalog),'T_PROP_PREFERENCES',preference())));
 const d=new Window().document,root=d.createElement('section'),audit=mountPreferenceAudit(d,root,{service:f.host,lazy:true});
 try{
  const db=await f.host.readDatabase(),global=await f.host.readGlobalPreferences();
  await f.host.commitGlobalPreferences({contextKey:global.contextKey,expectedRevision:global.revision,operationId:'review-global-pending',
   changes:[{tableId:'T_PREF_SCOPES',recordId:'pending-tag',values:{name:'克制',tag_id:'dynamic.cold_control',
    contrib_id:'tisya.preference-editor/1',owner_type:'user',scope_type:'global',confirmation_state:'用户确认候选',enabled:false}}]});
  await audit.refresh(db.contextKey);assert.match(root.textContent,/待确认 · 2/);
  const find=text=>[...root.querySelectorAll('button')].find(x=>x.textContent===text);
  const click=find('采用');await Promise.all([click.onclick(),click.onclick()]);
  assert.match(root.textContent,/待确认 · 1/);
  const saved=await f.cold().readDatabase();
  assert.equal(only(saved.state,'T_PROP_PREFERENCES')[1].values.proposal_status,'accepted');
  assert.equal(only(saved.state,'T_PREF_SCOPES')[1].values.confirmation_state,'用户明确');
  assert.equal((await f.host.readGlobalPreferences()).state.tables.T_PREF_SCOPES['pending-tag'].values.enabled,false);
  await find('确认并启用').onclick();assert.match(root.textContent,/待确认 · 0/);
  const tag=(await f.cold().readGlobalPreferences()).state.tables.T_PREF_SCOPES['pending-tag'].values;
  assert.equal(tag.enabled,true);assert.equal(tag.confirmation_state,'用户明确');
  assert.equal(f.auxiliaryCalls(),0);
 }finally{audit.dispose();await d.defaultView.happyDOM.abort();}
});

test('main enum audit appears once, an exact received synonym stays pending without changing the wire or catalog',async()=>{
 const f=await fixture(),table='T_PROP_PREFERENCES';
 const body=reply(1,form(initializeState(catalog),table,preference('先递杯子',{strength:'喜好'})).replace('17 强度：','17：'));
 const {state}=await f.accept(payload=>{
  const wire=payload.messages.map(m=>m.content).join('\n');
  assert.equal(wire.split('提交前逐项回查 cells、archive、proposals 中的 @ENUM 字段').length,2);
  assert.equal(wire.split('偏好提案的反馈原话只取 [CURRENT_USER_INPUT] 中本轮新说的创作要求。').length,2);
  assert.match(wire,/17：强度（@ENUM\(强度\)）/);
  assert.match(wire,/强度：禁止，偏好，喜爱，必须/);
  assert.doesNotMatch(wire,/强度：禁止，偏好，喜爱，必须，喜好/);
  return body;
 });
 const [id,{values}]=only(state,table);
 assert.equal(values.proposal_status,'pending');assert.equal(values.strength,'偏好');
 assert.ok(Object.values(state.runtime.sources)[0].proposals_raw.includes('17：喜好'));
 assert.equal(state.schema[table].fields.find(f=>f.key==='strength').enum_aliases,undefined);
 assert.equal(Object.keys(state.tables.T_PREF_SCOPES??{}).length,0);
 await f.review(table,id,'accept');assert.equal(only((await f.host.readDatabase()).state,'T_PREF_SCOPES')[1].values.strength,'偏好');
});
test('unknown proposal enums stay rejected and are explained in the current branch only',async()=>{
 const {readPreferenceAudit,mountPreferenceAudit}=await import('../engine/preference-audit.mjs');
 const f=await fixture(),table='T_PROP_PREFERENCES';
 await f.accept(reply(1,form(initializeState(catalog),table,preference('先递杯子',{strength:'十分喜欢',scope_type:'喜好'}))));
 const data=await readPreferenceAudit(f.host);
 assert.equal(data.pending.length,0);assert.equal(data.active.length,0);
 assert.equal(data.rejected.length,1);assert.equal(data.rejected[0].messages.length,2);
 const d=new Window().document,root=d.createElement('section'),audit=mountPreferenceAudit(d,root,{service:f.host,lazy:true});
 const db=await f.host.readDatabase();await audit.refresh(db.contextKey);
 assert.match(root.textContent,/强度「十分喜欢」.*禁止、偏好、喜爱、必须/);
 assert.match(root.textContent,/作用域「喜好」/);
 assert.doesNotMatch(root.textContent,/没有待确认|先递杯子/);
 const other=clone(db);other.state.runtime.scope.branch_ref='different';
 assert.equal((await readPreferenceAudit({readDatabase:()=>other})).rejected.length,0);
});

test('same story evidence gets a warning across quote styles without merging or approving drafts',async()=>{
 const {readPreferenceAudit}=await import('../engine/preference-audit.mjs');
 const state=initializeState(catalog),draft=(quote,strength,subject_ref='')=>({values:{...preference('先递杯子',{strength,subject_ref}),evidence_quote:quote,proposal_status:'pending'}});
 state.tables.T_PROP_PREFERENCES={a:draft('喜欢老朋友间「先递杯子」这种不必开口的默契。写到这里就行。','偏好'),b:draft('喜欢老朋友间“先递杯子”这种不必开口的默契。写到这里就行。现在拍照。','喜爱'),c:draft('喜欢老朋友间「先递杯子」这种不必开口的默契。写到这里就行。','必须','另一角色'),d:draft('','禁止')};
 const service={readDatabase:()=>({state})},before=clone(state.tables.T_PROP_PREFERENCES),read=()=>readPreferenceAudit(service);
 let view=await read();assert.equal(view.pending.length,4);
 assert.equal(view.pending.filter(p=>p.repeated).length,2);assert.match(view.pending[0].repeated,/多条待确认/);
 assert.deepEqual(state.tables.T_PROP_PREFERENCES,before);
 state.tables.T_PREF_SCOPES={first:{values:{...before.a.values,enabled:true,confirmation_state:'用户明确'}}};
 view=await read();assert.match(view.pending[1].repeated,/启用中/);assert.equal(view.pending[2].repeated,'');
 assert.equal(view.pending[3].repeated,'');assert.equal(view.active.length,1);
});

test('reconfirming an older proposal after replacing a later reply is a new review, never a replay of the detached approval',async()=>{
 const f=await fixture(),table='T_PROP_PREFERENCES';
 const first=await f.accept(reply(1,form(initializeState(catalog),table,preference()))),[id]=only(first.state,table);
 await f.accept(reply(2));const db=await f.host.readDatabase();
 const old={tableId:table,recordId:id,action:'accept',contextKey:db.contextKey,expectedRevision:db.revision};
 const [a,b]=await Promise.all([f.host.reviewMainProposal(old),f.host.reviewMainProposal(clone(old))]);
 assert.equal(a.revision,b.revision);assert.equal(a.revision,db.revision+1);
 assert.equal(f.host.dispatchReport().context.reviewJoined,1);
 assert.equal(only((await f.host.export()).state,table)[1].values.proposal_status,'accepted');
 f.ctx.chat.splice(-2);await f.host.sync();const branch=await f.accept(reply(3));
 assert.equal(only(branch.state,table)[1].values.proposal_status,'pending');
 assert.equal(Object.keys(branch.state.tables.T_PREF_SCOPES).length,0);
 await assert.rejects(f.host.reviewMainProposal(old),{code:'SAVE_CONFLICT'});
 await f.review(table,id,'accept');
 const saved=await f.host.export();assert.equal(only(saved.state,table)[1].values.proposal_status,'accepted');
 assert.equal(Object.keys(saved.state.tables.T_PREF_SCOPES).length,1);
});

test('old feedback copied with a longer ending cannot manufacture a new strength or suppress a separate proposal',async()=>{
 const f=await fixture(),t='T_PROP_PREFERENCES',s=initializeState(catalog);
 const quote='我希望青梅竹马「先递东西再说话」，说完就停。',extra='现在先开门。';
 const proposal=(evidence_quote,strength='偏好')=>form(s,t,preference('开门前先递伞',{evidence_quote,strength}));
 const turn=async(text,blocks)=>{
  f.ctx.chat.push({is_user:true,mes:text},{mes:reply(f.ctx.chat.length+1,blocks)});await f.host.sync();return (await f.host.export()).state;
 };
 const first=await turn(quote+extra,proposal(quote));
 const [id]=only(first,t);
 const next=await turn('你先走吧。',proposal(quote.replace('「','“').replace('」','”')+extra,'必须')+'\n'+form(s,'T_PROP_TAGS',{operation:'新增',name:'门边'}));
 assert.equal(only(next,t)[0],id);assert.equal(only(next,t)[1].values.strength,'偏好');
 assert.equal(only(next,'T_PROP_TAGS')[1].values.name,'门边');
 const source=Object.values(next.runtime.sources).at(-1);
 assert.equal(source.settlement.proposals.repeatedEvidence,1);assert.match(source.proposals_raw,/必须/);
 assert.equal(Object.keys(next.tables.T_PREF_SCOPES).length,0);
 const explicit=await turn(quote,proposal(quote,'必须'));
 assert.equal(Object.keys(explicit.tables[t]).length,2);
 const again=await turn(quote,proposal(quote,'喜爱'));
 assert.equal(Object.keys(again.tables[t]).length,3);
 const distinct=await turn('我先走了。',form(s,t,preference('另一个范围',{evidence_quote:quote,scope_type:'global'})));
 assert.equal(Object.keys(distinct.tables[t]).length,4);
});

test('refresh tracks a focused preference by record across equal titles and clears on switching chats',async t=>{
 const {mountPreferenceAudit}=await import('../engine/preference-audit.mjs');
 const w=new Window(),d=w.document,root=d.createElement('section'),panel=d.createElement('div');
 panel.id='tisya-turn-review-panel';d.body.append(panel);panel.append(root);
 const rows=Object.fromEntries(['a','b','c'].map(id=>[id,{values:{...preference(id),proposal_status:'pending'}}]));
 let contextKey='one',reviewed;
 const service={readDatabase:async()=>({contextKey,revision:1,state:{tables:{T_PROP_PREFERENCES:rows}}}),
  reviewMainProposal:async data=>{reviewed=data.recordId;}};
 const ui=mountPreferenceAudit(d,root,{service,lazy:true});
 t.after(async()=>{ui.dispose();await w.happyDOM.abort();});
 await ui.refresh(contextKey);const cards=()=>root.querySelectorAll('article');
 const edit=cards()[1].querySelector('textarea');edit.closest('details').open=true;
 await w.happyDOM.waitUntilComplete();
 panel.scrollTop=300;edit.value='保留第二条';edit.oninput();edit.focus();edit.setSelectionRange(1,3);
 const rect=w.HTMLElement.prototype.getBoundingClientRect;
 w.HTMLElement.prototype.getBoundingClientRect=function(){return this.tagName==='ARTICLE'?{height:90,top:50,bottom:140}:rect.call(this);};
 delete rows.a;await ui.refresh(contextKey);
 const same=cards()[0].querySelector('textarea');
 assert.equal(same.value,'保留第二条');assert.equal(cards()[1].querySelector('textarea').value,'');
 assert.ok(same.closest('details').open);assert.equal(d.activeElement,same);assert.equal(same.selectionStart,1);
 contextKey='two';await ui.refresh(contextKey);
 assert.equal(cards()[0].querySelector('textarea').value,'');assert.equal(cards()[0].querySelector('details').open,false);
 await cards()[0].querySelector('.review-primary').onclick();
 assert.equal(reviewed,'b');
});

test('proposal adoption resolves old names without overlaying an existing tag or axis',()=>{
 const state={runtime:{scope:{}},tables:{}};
 const adopt=(tableId,recordId,values)=>{
  const row={values:{operation:'新增',proposal_status:'pending',...values}};
  (state.tables[tableId]??={})[recordId]=row;
  const changes=mainProposalReviewChanges(state,{tableId,recordId,action:'accept'});
  Object.assign(row.values,changes.at(-1).values);
  return changes;
 };
 for(const [table,id,name,expected] of [
  ['T_PROP_TAGS','a','plot.childhood_sweethearts','tags#relation.childhood'],
  ['T_PROP_TAGS','b','幼驯染','tags#relation.childhood'],
  ['T_PROP_TAGS','c','style.restrained','tags#persona.restrained'],
  ['T_PROP_COORDINATES','d','行动四极','coordinates#axis.action']
 ]){
  const changes=adopt(table,id,{name});
  assert.equal(changes.length,1);
  assert.equal(changes[0].values.adopted_target,expected);
 }
 const pref=adopt('T_PROP_PREFERENCES','p',preference('',{preference_kind:'标签偏好',tag_ref:'style.restrained'}));
 assert.equal(pref[0].values.tag_id,'persona.restrained');
 const axis={name:'渡口走向',x_negative:'内敛',x_positive:'pole.expressive',y_negative:'渡口西岸',y_positive:'渡口东岸',
  quadrants:'pole.expressive×渡口东岸=敞亮'};
 const [change]=adopt('T_PROP_COORDINATES','e',axis);
 const inspect=change=>{
  const pack=preferenceExtensionPacks({tables:{T_PREF_SCOPES:{entry:change}}})[0];
  assert.deepEqual(validateExtensionPack(pack),[]);
  assert.deepEqual(pack.tags,[]);
  assert.deepEqual(pack.poles.map(p=>p.label),['渡口西岸','渡口东岸']);
  assert.deepEqual(pack.axes[0].x,{negative:'pole.restrained',positive:'pole.expressive'});
  const r=createTagRegistry([pack]);
  assert.equal(r.space.position('渡口走向',{内敛:15,外放:70,渡口西岸:10,渡口东岸:20}).quadrant,'敞亮');
 };
 inspect(change);
 state.tables.T_PREF_SCOPES={entry:change};
 const [rebuilt]=adopt('T_PROP_CORPORA','f',{name:'船灯语料',brief:'灯灭。',full:'船灯熄灭了。'});
 inspect(rebuilt);
 assert.throws(()=>adopt('T_PROP_COORDINATES','g',{...axis,name:'渡口旧路',x_positive:'pole.restrained'}),{code:'PROPOSAL_VALUE'});
});
