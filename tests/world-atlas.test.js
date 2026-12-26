import {Window} from 'happy-dom';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {initializeState} from '../engine/materials.mjs';
import {worldAtlasData} from '../engine/world-atlas-data.mjs';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {safeDataInspection} from '../inspection-report.js';

function story(){
 const e=new Runtime(initializeState(catalog,{session_ref:'atlas-story',branch_ref:'main'}));
 const put=(table,id,values)=>e.newRecord(table,values,id);
 put('T_CHAR_DOSSIER','p',{name:'旅人',summary:'甲'});
 put('T_SYS_ENTITIES','ent',{kind:'character',origin_record_ref:'p-ref'});
 put('M_FIELD_REFERENCES','p-ref',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'ent',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'p',reference_kind:'record',resolution_status:'resolved'});
 put('T_STATIC_PLACES','street',{name:'街道'});
 put('T_STATIC_PLACES','north',{name:'北门'});
 put('T_STATIC_PLACE_LINKS','walk',{from_place_ref:'street',to_place_ref:'north',duration:6,pass_condition:'<img src=x onerror=bad()>'});
 put('T_STATIC_ORGANIZATIONS','guild',{name:'公会'});
 put('T_STATIC_FACILITIES','tower',{name:'灯塔'});
 put('T_STATIC_ITEMS_SKILLS','box',{name:'铜盒'});
 put('T_STATIC_WORLD_RULES','rule',{name:'潮水',condition:'退潮时',exception:'枯水期',proposition:'映出昨日的月亮。'});
 put('T_DYN_EVENTS','land',{title:'靠岸',location_ref:'street',full_process:'晚潮'});
 put('T_DYN_EVENT_PARTICIPANTS','w',{event_ref:'land',entity_ref:'ent',role:'witness',then_understanding:'灯灭',later_reinterpretation:'封航'});
 put('T_DYN_CLUES','sign',{name:'湿脚印',shown_content:'一行脚印',visibility:'全体公开',event_ref:'land',stage:'已埋下',advance_cond:'future',hidden_remainder:'CANARY_FUTURE',revealed_content:'CANARY_EARLY',next_clue_ref:'next'});
 put('M_CONDITIONS','future',{owner_table:'T_DYN_CLUES',owner_row_uuid:'sign',owner_field:'advance_cond',narrative:'CANARY_TRIGGER'});
 put('T_DYN_CLUES','next',{name:'CANARY_NEXT',event_ref:'land',visibility:'全体公开',hidden_remainder:'CANARY_HIDDEN'});
 put('T_DYN_CLUES','private',{name:'CANARY_NAME',shown_content:'CANARY_CHARACTER',visibility:'特定角色已知',event_ref:'land'});
 put('T_DYN_CLUES','past',{name:'旧事',visibility:'仅读者可见',stage:'部分揭示',revealed_content:'昨日已见',hidden_remainder:'CANARY_REST'});
 e.transaction('revision',{},()=>{e.set(['T_DYN_CLUES','sign','hidden_remainder',[]],'CANARY_EDIT');e.set(['T_CHAR_DOSSIER','p','summary',[]],'乙')});
 return {state:e.data,revision:3};
}
test('reader atlas suppresses pending clues across author payloads, child paths, history, search and reverse links',()=>{
 const data=story(),state=JSON.stringify(data),scope={...data.state.runtime.scope,audience:'reader'};
 const author=createMatrixAtlas(data);
 assert(author.list({query:'CANARY'}).total>0);
 assert.match(JSON.stringify(author.detail('T_DYN_CLUES#sign')),/CANARY_EDIT/);
 const atlas=createMatrixAtlas(data,{scope,indexedRecords:[['bad',{id:'bad',values:{名称:'CANARY_INDEX'}}]]});
 assert.equal(atlas.list({query:'CANARY'}).total,0);
 for(const id of ['T_DYN_CLUES#private','T_DYN_CLUES#next','M_CONDITIONS#future'])assert.throws(()=>atlas.detail(id),{code:'ATLAS_RECORD'});
 assert.equal(atlas.detail('T_DYN_CLUES#past').record.keys.revealed_content,'昨日已见');
 const visible=[atlas.catalog(),atlas.list(),atlas.detail('T_DYN_CLUES#sign'),atlas.detail('T_DYN_EVENTS#land'),atlas.timeline(),worldAtlasData(data).rows];
 assert.doesNotMatch(JSON.stringify(visible),/CANARY|hidden_remainder|advance_cond/);
 assert.equal(JSON.stringify(data),state);
});
function setup(readAtlasSnapshot){
 const w=new Window(),document=w.document,owner={};
 const drawer=mountWorldDrawer(document,{readAtlasSnapshot,chatOwner:()=>owner,workspace:{report:()=>({})},mediaAtlas:{view:()=>({targets:[]})}});
 const root=()=>document.querySelector('.tw-atlas')?.shadowRoot;
 return {document,drawer,root,w};
}
test('the eight shelves work without media, resolve explicit identities, follow links, preserve tabs and history',async()=>{
 const data=story(),f=setup(async()=>data);
 await f.drawer.open('atlas');
 const root=f.root(),click=s=>root.querySelector(s).click(),text=()=>root.querySelector('main').textContent;
 assert.equal(root.querySelectorAll('.volume').length,8);
 click('[data-g="0"].volume');assert.equal(root.querySelectorAll('.entry').length,1);
 click('.entry');assert.match(text(),/乙/);click('[data-part="足迹"]');click('.timeline button');
 assert.match(text(),/封航/);assert.doesNotMatch(text(),/CANARY/);
 f.document.querySelector('.tw-back-btn').click();assert.match(text(),/靠岸/);
 f.document.querySelector('.tw-atlas-action').click();click('[data-part="修订记录"]');assert.match(text(),/甲/);
 assert.equal(await f.drawer.openRecord('T_STATIC_PLACES#street'),true);
 assert(!f.root().querySelector('[onerror]'));f.root().querySelector('.route').click();assert.match(f.root().querySelector('main').textContent,/北门/);
 assert.equal(await f.drawer.openRecord('T_DYN_CLUES#private'),false);
 assert.equal(await f.drawer.openRecord('T_SYS_ENTITIES#ent'),true);
 assert.match(f.root().querySelector('main').textContent,/旅人/);
 const diag=safeDataInspection({worldAtlas:{...f.drawer.report().atlas,reason:'CANARY',id:'CANARY'}});
 assert.equal(diag.worldAtlas.status,'available');assert.doesNotMatch(JSON.stringify(diag),/CANARY|旅人/);
 f.drawer.dispose();await f.w.happyDOM.abort();
});
test('unbound, stale and failed reads are isolated and surfaced without the original error',async()=>{
 let read=async()=>null;
 const f=setup(()=>read());
 await f.drawer.open('atlas');assert.equal(f.drawer.report().atlas.status,'empty');
 read=async()=>{throw new Error('CANARY')};await f.drawer.open('atlas');
 assert.equal(f.drawer.report().atlas.error,'ATLAS_READ');assert(!f.document.body.textContent.includes('CANARY'));
 read=async()=>{throw Object.assign(new Error(),{code:'ATLAS_TIMEOUT'})};await f.drawer.open('atlas');
 assert.equal(f.drawer.report().atlas.status,'timeout');
 let finish;read=()=>new Promise(resolve=>{finish=resolve});
 const opened=f.drawer.open('atlas');await new Promise(r=>setImmediate(r));f.drawer.invalidate();finish(null);await opened;
 assert.equal(f.root(),null);assert.equal(f.drawer.report().atlas.status,'unavailable');
 f.drawer.dispose();await f.w.happyDOM.abort();
});

test('copy exports only reader-visible keys and aborts after a change of visibility',async()=>{
 const data=story(),writes=[],w=new Window(),document=w.document;
 const drawer=mountWorldDrawer(document,{readAtlasSnapshot:async()=>data,workspace:{report:()=>({})},listGlobalBooks:async()=>['测试书'],onCopyToGlobal:async row=>writes.push(row)});
 const tick=()=>new Promise(r=>setImmediate(r));
 for(const revoke of [false,true]){
  assert(await drawer.openRecord('T_DYN_CLUES#sign'));
  document.querySelector('.tw-atlas-action').click();
  const root=document.querySelector('.tw-atlas').shadowRoot;
  root.querySelector('[data-copy=pick]').click();await tick();
  if(revoke)data.state.tables.T_DYN_CLUES.sign.values.visibility='特定角色已知';
  root.querySelector('[data-copy=commit]').click();await tick();
 }
 assert.equal(writes.length,1);
 assert.deepEqual(Object.keys(writes[0].visibleValues).sort(),['event_ref','name','shown_content']);
 assert.doesNotMatch(JSON.stringify(writes),/CANARY/);
 drawer.dispose();await w.happyDOM.abort();
});

test('atlas, resources and workshop leave synthesis unmounted; detached editor still distinguishes namesakes',async()=>{
 const data=story(),w=new Window(),document=w.document,owner={};
 const targets=['other','p'].map(id=>({label:'旅人',origin_record_id:id,group:'人物',entity:id==='p'?'ent':'other',table:'T_CHAR_DOSSIER'}));
 const view={contextKey:'s',targets,rows:[]},atlas={view:()=>view,request:async()=>view,profile:t=>({version:null,
  profile:{mode:'multi',port:8774,speed:50,pitch:50,volume:100,voice:t.entity,seed:'',dictionary:'',dna:'',pause:0}})};
 const drawer=mountWorldDrawer(document,{readAtlasSnapshot:async()=>data,chatOwner:()=>owner,workspace:{report:()=>({})},
  mediaAtlas:atlas,mediaReader:{scope:()=>'s',token:()=>'',stop(){}}});
 try{
  assert.equal(await drawer.openRecord('T_CHAR_DOSSIER#p'),true);
  assert.equal(document.querySelector('.tw-atlas').shadowRoot.querySelector('.tisya-atlas-voice'),null);
  await drawer.open('resources');assert.equal(document.querySelector('.tisya-synthesis-panel'),null);
  await drawer.open('workshop');assert.equal(document.querySelector('.tisya-synthesis-panel'),null);
  assert.ok(document.querySelector('[data-workshop=map]'));
  assert.match(document.querySelector('.tisya-workshop-soon').textContent,/暂未开放/);
  await drawer.close();
  const {mountSynthesis}=await import('../engine/synthesis-ui.mjs');
  const off=mountSynthesis(document.body,{scope:()=>'s',token:()=>'',stop(){}},atlas,'T_CHAR_DOSSIER#p');
  await new Promise(resolve=>setTimeout(resolve,15));
  const panel=document.querySelector('.tisya-synthesis-panel');assert.ok(panel?.open);
  panel.ontoggle();await new Promise(resolve=>setTimeout(resolve,15));
  assert.equal(panel.querySelector('[aria-label="音色代号"]').value,'ent');off.dispose();
 }finally{drawer.dispose();await w.happyDOM.abort();}
});
test('dossier, skill and physical copies project their own measurements, including zero',async()=>{
 const data=story(),e=new Runtime(data.state)
 e.set(['T_CHAR_DOSSIER','p','life_stage',[]],'初期')
 e.set(['T_STATIC_ITEMS_SKILLS','box','max_durability',[]],100)
 e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'吹奏',category:'技艺'},'wind')
 e.newRecord('T_CHAR_SKILLS',{char_ref:'p',asset_ref:'wind',proficiency:0,manifest:'气息短'},'s')
 for(const [id,n]of [['a',0],['b',80],['c',null]])e.newRecord('T_DYN_HOLDINGS_INVENTORY',{item_ref:'box',instance_name:id,...(n==null?{}:{durability:n})},id)
 e.newRecord('T_DYN_HOLDINGS_INVENTORY',{item_ref:'box',instance_name:'former',durability:56,holding_end:'end'},'old')
 const f=setup(async()=>({state:e.data,revision:4}))
 try{
  await f.drawer.open('atlas')
  await f.drawer.openRecord('T_STATIC_ITEMS_SKILLS#box')
  const rows=[...f.root().querySelectorAll('main .holding')]
  assert.deepEqual(rows.map(r=>[r.textContent[0],r.querySelector('progress')?.value]),[['a',0],['b',80],['c',undefined]])
  await f.drawer.openRecord('T_CHAR_DOSSIER#p')
  assert.match(f.root().querySelector('main').textContent,/初期/)
  f.root().querySelector('[data-part="本领"]').click()
  assert.match(f.root().querySelector('main').textContent,/熟练度0气息短/)
  await f.drawer.openRecord('T_STATIC_ITEMS_SKILLS#wind')
  assert.match(f.root().querySelector('main').textContent,/熟练度0气息短/)
  assert.equal(safeDataInspection({worldAtlas:f.drawer.report().atlas}).worldAtlas.stageFields,4)
 }finally{f.drawer.dispose();await f.w.happyDOM.abort()}
})
