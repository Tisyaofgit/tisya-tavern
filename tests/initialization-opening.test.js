import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatrixHost} from '../engine/host.mjs';
import {baseline} from '../engine/config.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {createInitializationService} from '../engine/initialization-service.mjs';
import {characterOriginChanges} from '../engine/character-identity.mjs';
import {worldlineChanges,WORLDLINE_SCHEMA} from '../engine/worldline-config.mjs';
import {projectJourneyInventory} from '../engine/journey-projection.mjs';

const item='T_STATIC_ITEMS_SKILLS',hold='T_DYN_HOLDINGS_INVENTORY';
const goods=[{itemRef:'paper',quantity:3},{itemRef:'pen',quantity:1}];
async function fixture(name='one'){
 const disk=new Map(),storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v)),
  commit:async(k,r,v)=>{if((disk.get(k)?.local_revision??0)!==r)return false;disk.set(k,structuredClone(v));return true;}};
 const ctx={chatId:name,chatMetadata:{integrity:'load-'+name},chat:[],characterId:0,extensionSettings:{},saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}};
 const f={visit:0,binding:null,packs:[],disk};
 const database={read:()=>f.host.readDatabase(),commit:(...args)=>f.host.commitDatabase(...args)};
 f.service=()=>createInitializationService({identity:{read:()=>({})},database,getBinding:()=>f.binding,
  workspace:{packDefinitions:()=>f.packs},capture:()=>{const n=f.visit;return ()=>n===f.visit;}});
 f.reload=async()=>{
  f.visit++;f.host?.leaveChat();
  f.host=createMatrixHost({manualReview:true,getContext:()=>ctx,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
   loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true});
  await f.host.ensureBound({syncArchive:false});await f.host.event('CHAT_CHANGED');
  f.s=f.service();
 };
 f.write=async(operationId,changes,schema=[])=>{
  const db=await database.read();return database.commit({operationId,contextKey:db.contextKey,expectedRevision:db.revision,changes,schema});
 };
 await f.reload();
 f.config={worldline_ref:'scene:room',opening_ref:'T_DYN_SCENE_SPACE#room',user_ref:'actor',interaction_target_ref:'other'};
 await f.write('seed',[
  ...['actor','other'].flatMap(id=>[{tableId:'T_CHAR_DOSSIER',recordId:'d-'+id,values:{name:id}},
   ...characterOriginChanges({entityId:id,dossierId:'d-'+id,originId:'o-'+id})]),
  {tableId:'T_DYN_SCENE_SPACE',recordId:'room',values:{name:'room',era:'spring'}},
  ...['paper','pen','skill'].map(id=>({tableId:item,recordId:id,values:{name:id,category:id==='skill'?'技能':'物品'}})),
  ...worldlineChanges(f.config)
 ],[WORLDLINE_SCHEMA]);
 f.read=database.read;f.db=database;
 return f;
}
const inventory=(db,owner='actor')=>projectJourneyInventory(db,owner).items;
const receipts=db=>Object.values(db.state.runtime.receipts).filter(r=>r.result?.source?.kind==='initial-opening');

test('L05 two simultaneous confirmations, use, cold reload, exhausted stock and a different line cannot grant twice',async()=>{
 const f=await fixture(),other=f.service(),before=await f.read();
 const a=await f.s.previewOpening({items:goods}),b=await other.previewOpening({items:goods});
 assert.deepEqual(a.choices.map(r=>r.itemRef).sort(),['paper','pen']);assert.equal(a.actor,'actor');assert.deepEqual(a.others,['other']);
 assert.equal((await f.read()).revision,before.revision);
 const results=await Promise.all([f.s.startOpening(a),other.startOpening(b)]);
 assert.deepEqual(results.map(r=>r.status).sort(),['already-started','started']);
 const db=await f.read();
 assert.equal(db.revision,before.revision+1);assert.equal(receipts(db).length,1);
 assert.equal(inventory(db).length,2);assert.equal(inventory(db,'other').length,0);
 const ticket=inventory(db).find(r=>r.name==='paper');
 assert.equal(ticket.quantity,3);
 await f.write('use',[{tableId:hold,recordId:ticket.id,values:{quantity:2}}]);
 await f.reload();const revision=(await f.read()).revision;
 assert.equal((await f.s.previewOpening({items:goods})).status,'already-started');
 assert.equal((await f.read()).revision,revision);
 assert.equal(inventory(await f.read()).find(r=>r.id===ticket.id).quantity,2);
 await f.write('spent',[{tableId:hold,recordId:ticket.id,values:{quantity:0}},...worldlineChanges({...f.config,user_ref:'other',worldline_ref:'another'})]);
 await f.reload();assert.equal((await f.s.previewOpening()).status,'already-started');
 const after=await f.read();assert.equal(receipts(after).length,1);
 assert.equal(after.state.tables[hold][ticket.id].values.quantity,0);assert.equal(inventory(after,'other').length,0);
});

test('L05 stale previews, invalid items and identity conflicts leave the entire opening uncommitted',async()=>{
 const f=await fixture();
 for(const items of [[...goods,goods[0]],[{itemRef:'unknown',quantity:1}],[{itemRef:'skill',quantity:1}],...[0,-1,0.5,NaN].map(quantity=>[{itemRef:'pen',quantity}])])
  await assert.rejects(f.s.previewOpening({items}),{code:'INITIALIZATION_ITEMS'});
 const a=await f.s.previewOpening({items:goods});a.items[0].quantity++;
 await assert.rejects(f.s.startOpening(a),{code:'INITIALIZATION_STALE'});
 await assert.rejects(f.s.startOpening(structuredClone(a)),{code:'INITIALIZATION_STALE'});
 const b=await f.s.previewOpening({items:goods});f.visit+=2;
 await assert.rejects(f.s.startOpening(b),{code:'INITIALIZATION_STALE'});
 f.binding={database:true,entityId:'actor',dossierId:'d-other'};
 await assert.rejects(f.s.previewOpening(),{code:'INITIALIZATION_ACTOR'});
 f.binding={database:true,entityId:'actor',dossierId:'d-actor'};
 const c=await f.s.previewOpening();
 await f.write('revised',[{tableId:item,recordId:'pen',values:{name:'another'}}]);
 await assert.rejects(f.s.previewOpening({from:c,items:goods}),{code:'INITIALIZATION_STALE'});
 await assert.rejects(f.s.startOpening(c),{code:'INITIALIZATION_STALE'});
 assert.equal(receipts(await f.read()).length,0);assert.equal(inventory(await f.read()).length,0);
});

test('L05 selected package version is checked at dispatch and an empty start is still final',async()=>{
 const f=await fixture();
 f.packs=[{id:'book',version:'1',name:'book',openings:[{id:'intro',label:'start'}]}];
 await f.write('pack',worldlineChanges({...f.config,worldline_ref:'book:intro',opening_ref:'book:intro'}));
 const a=await f.s.previewOpening();assert.equal(a.version,'1');
 const commit=f.db.commit;f.db.commit=(...args)=>{f.packs[0].version='2';return commit(...args);};
 await assert.rejects(f.s.startOpening(a),{code:'INITIALIZATION_STALE'});
 f.db.commit=commit;
 assert.equal((await f.s.startOpening(await f.s.previewOpening())).status,'started');
 await f.reload();assert.equal((await f.s.previewOpening({items:goods})).status,'already-started');
 assert.equal(inventory(await f.read()).length,0);
 assert.equal(receipts(await f.read())[0].result.source.selection.version,'2');
});

test('L05 failed write can be confirmed later, lost acknowledgement only reads back, new save is independent',async()=>{
 const f=await fixture(),commit=f.db.commit;
 const a=await f.s.previewOpening({items:goods});
 f.db.commit=async()=>{throw Error('failed');};
 await assert.rejects(f.s.startOpening(a),/failed/);assert.equal(receipts(await f.read()).length,0);
 let attempts=0;f.db.commit=async(...args)=>{attempts++;await commit(...args);throw Error('no acknowledgement');};
 assert.equal((await f.s.startOpening(a)).status,'already-started');assert.equal(attempts,1);
 assert.equal(inventory(await f.read()).length,2);
 const fresh=await fixture('two');
 assert.equal((await fresh.s.startOpening(await fresh.s.previewOpening({items:goods}))).status,'started');
 assert.equal(receipts(await fresh.read()).length,1);
});

test('L05 changed cast and damaged receipts fail closed without a second inventory write',async()=>{
 const f=await fixture();
 await f.write('swap',worldlineChanges({...f.config,worldline_ref:'scene:another'}));
 await assert.rejects(f.s.previewOpening(),{code:'INITIALIZATION_SCENE'});
 await f.write('exclude',worldlineChanges({...f.config,role_rules:[{entity_ref:'other',presence:'absent'}]}));
 await assert.rejects(f.s.previewOpening(),{code:'INITIALIZATION_CAST'});
 await f.write('present',worldlineChanges(f.config));
 const view=await f.s.previewOpening({items:goods});await f.s.startOpening(view);
 const db=await f.read(),receipt=receipts(db)[0];
 f.db.read=async()=>db;
 receipt.result.source.selection.items[0].quantity++;
 await assert.rejects(f.s.previewOpening(),{code:'INITIALIZATION_RECEIPT'});
 delete db.state.runtime.receipts[receipt.operation_id];
 const retry=await f.s.previewOpening({items:goods});
 await assert.rejects(f.s.startOpening(retry),{code:'INITIALIZATION_RECEIPT'});
 assert.equal(receipts(await f.read()).length,1);
});
