import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost} from '../engine/host.mjs';
import {initializeState} from '../engine/materials.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {baseline} from '../engine/config.mjs';
import {createJourneyMailService,readJourneyMailPrefs} from '../engine/journey-mail-store.mjs';
import {projectJourneyInventory} from '../engine/journey-projection.mjs';
import {programOwnedTable} from '../engine/prompt-boundary.mjs';

const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
async function fixture(){
 const context={chatId:'mail-tests',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,
  saveSettingsDebounced(){},registerMacro(){}};
 const host=createMatrixHost({getContext:()=>context,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>catalog,storage:indexedStorage(new IDBFactory()),persistSettings:async()=>true,persistMetadata:async()=>true,expand:s=>s});
 host.register();await host.import({state:initializeState(catalog,{world_ref:'west',session_ref:context.chatId,branch_ref:'main'})});
 const db=await host.readDatabase();
 await host.commitDatabase({expectedRevision:db.revision,contextKey:db.contextKey,operationId:'seed-roles',changes:['u','sender','other'].map(id=>({tableId:'T_SYS_ENTITIES',recordId:id,values:{kind:'character'}}))});
 const seeded=await host.readDatabase();
 await host.commitDatabase({contextKey:seeded.contextKey,expectedRevision:seeded.revision,operationId:'example-item',changes:[
  {tableId:'T_STATIC_ITEMS_SKILLS',recordId:'gift-one',values:{name:'礼物',unidentified_sensory_desc:'纸上有浅色的凹痕',usage:'纪念。'}}
 ]});
 const gift={itemRef:'gift-one',name:'礼物',description:'纸上有浅色的凹痕',effect:'纪念。'},mail={id:'letter:3',who:'sender',title:'寄你',text:'致旅人',stamp:'秋日',gift,openingText:'绳结忽然松开'};
 const source={worldId:'west',traveler:{id:'u',name:'旅人'},contacts:[{id:'sender',name:'来信人',met:true,followed:false}],inbox:[mail],plays:[]};
 const database={read:()=>host.readDatabase(),commit:(...args)=>host.commitDatabase(...args)};
 const open=()=>createJourneyMailService({database,readSource:()=>source});
 return {host,source,open,service:open(),gift,mail};
}

test('claim writes native holdings, owner links, distinct effect, item origin and receipt atomically; old letters stay sealed',async()=>{
 const {host,service,source,open}=await fixture(),initial=await service.read();
 assert.equal(initial.inbox[0].gift,true);
 assert(!JSON.stringify(initial).includes('凹痕'));assert(!JSON.stringify(initial).includes('绳结'));
 const attempts=await Promise.allSettled([service.command('claim',{id:'letter:3',gift:{name:'伪造'}}),open().command('claim',{id:'letter:3'})]);
 assert(attempts.some(x=>x.status==='fulfilled'),attempts.map(x=>x.reason?.stack).join('\n'));
 const claimed=await service.command('claim',{id:'letter:3'});
 assert.equal(claimed.inventory['letter:3'].description,'纸上有浅色的凹痕');assert.equal(claimed.inventory['letter:3'].effect,'纪念。');
 assert.equal(claimed.inbox[0].openingText,'绳结忽然松开');
 const db=await host.readDatabase();assert.equal(Object.keys(db.state.tables.T_DYN_HOLDINGS_INVENTORY).length,1);
 assert.deepEqual(projectJourneyInventory(db,'u').items.map(i=>[i.name,i.quantity]),[['礼物',1]]);
 assert.equal(projectJourneyInventory(db,'sender').items.length,0);
 for(const id of ['X_JOURNEY_MAIL_PREFERENCES','X_JOURNEY_MAIL_SENT','X_JOURNEY_MAIL_RECEIPTS'])assert(programOwnedTable(id,db.state.schema[id]));
 source.traveler={id:'other',name:'另一人'};await assert.rejects(service.read(),{code:'MAIL_CONTEXT_CHANGED'});
 assert.equal(Object.keys((await open().read()).inventory).length,0);
});
test('settings, filtered scopes, private anonymous outbox, reply target validation and request id retries',async()=>{
 const {service,open,source,host}=await fixture();
 const filter=await service.command('settings',{paper:'letter',prefs:{range:'followed',letterChance:0,giftChance:100},fonts:{defaultId:'f',byRole:{sender:'s'}}});
 const beforeSend=await host.readDatabase();
 assert.equal(readJourneyMailPrefs(beforeSend,{worldId:'west',ownerId:'u'}).letterChance,0);
 assert.equal(readJourneyMailPrefs(beforeSend,{worldId:'east',ownerId:'u'}).letterChance,25);
 assert.equal(filter.prefs.letterChance,0);assert.equal(filter.prefs.giftChance,100);
 await assert.rejects(service.command('settings',{prefs:{letterChance:100.1}}),{code:'MAIL_INPUT'});
 assert.equal(filter.inbox.length,0);assert.equal(filter.paper,'letter');assert.equal(filter.fonts.byRole.sender,'s');
 await assert.rejects(service.command('claim',{id:'letter:3'}),{code:'MAIL_NOT_AVAILABLE'});
 source.contacts[0].followed=true;
 const draft={who:'sender',title:'迟复',body:'书信',anonymous:true,reply:'letter:3',clientId:'draft'};
 const sent=await service.command('send',draft);assert.equal(sent.outbox[0].anonymous,true);
 assert.equal(sent.outbox[0].reply,'letter:3');
 assert.equal((await service.command('send',draft)).outbox.length,1);
 assert.equal((await open().read()).outbox.length,1);
 await assert.rejects(service.command('send',{...draft,who:'other'}),{code:'MAIL_NOT_AVAILABLE'});
 source.traveler={id:null,name:'旅人'};const readOnly=open();assert.equal((await readOnly.read()).outbox.length,0);
 await readOnly.command('markRead',{id:'letter:3'});
 await assert.rejects(readOnly.command('claim',{id:'letter:3'}),{code:'MAIL_IDENTITY_UNBOUND'});
});

test('registered item retains original mechanics and receives only a new holding, and failed attempts grant nothing',async()=>{
 const {service,host,mail}=await fixture(),first=await host.readDatabase();
 const item='old-talisman',effect='old-rule';
 await host.commitDatabase({contextKey:first.contextKey,expectedRevision:first.revision,operationId:'existing-gift',changes:[
  {tableId:'T_STATIC_ITEMS_SKILLS',recordId:item,values:{name:'玉符',unidentified_sensory_desc:'青玉',rule_effect:effect}},
  {tableId:'M_EFFECTS',recordId:effect,values:{owner_table:'T_STATIC_ITEMS_SKILLS',owner_row_uuid:item,owner_field:'rule_effect',sequence:0,operation:'add',value_state:'known',value:5,narrative:'使用后恢复五点。'}}
 ]});
 mail.gift={itemRef:'missing',name:'玉符'};
 await assert.rejects(service.command('claim',{id:mail.id}),{code:'MAIL_NOT_AVAILABLE'});
 const before=await host.readDatabase();assert.equal(Object.keys(before.state.tables.T_DYN_HOLDINGS_INVENTORY).length,0);
 mail.gift={itemRef:item,name:'玉符',description:'青玉',effect:'使用后恢复五点。'};
 const afterClaim=await service.command('claim',{id:mail.id});
 assert.equal(afterClaim.inventory[mail.id].description,'青玉');assert.equal(afterClaim.inventory[mail.id].effect,'使用后恢复五点。');
 const after=await host.readDatabase();assert.deepEqual(after.state.tables.T_STATIC_ITEMS_SKILLS,before.state.tables.T_STATIC_ITEMS_SKILLS);
 assert.deepEqual(after.state.tables.M_EFFECTS,before.state.tables.M_EFFECTS);
 const holding=Object.values(after.state.tables.T_DYN_HOLDINGS_INVENTORY)[0].values;
 assert.equal(holding.item_ref,item);assert.equal(after.state.tables.M_EFFECTS[effect].values.value,5);
});

test('opening a bulletin is read-only for events; explicit acknowledgement creates one anchored event and preserves gift receipts',async()=>{
 const {service,host,source,mail}=await fixture();
 await assert.rejects(service.command('event',{id:mail.id}),{code:'MAIL_NOT_AVAILABLE'});
 mail.eventType='work';source.inbox.push({...mail,id:'notice',eventType:'notice',title:'停运公告'});
 const view=await service.command('settings',{prefs:{work:true,notice:true}});
 assert(view.inbox.every(m=>m.eventRecorded===false));
 await service.command('markRead',{id:mail.id});
 const read=await host.readDatabase();assert.equal(Object.keys(read.state.tables.T_DYN_EVENTS).length,0);
 await service.command('claim',{id:mail.id});
 const ack=await service.command('event',{id:mail.id,eventType:'notice',title:'伪造事件'});
 assert.equal(ack.inbox[0].eventRecorded,true);assert.equal(ack.inventory[mail.id].name,mail.gift.name);
 await service.command('event',{id:mail.id});await service.command('event',{id:'notice'});await service.command('claim',{id:'notice'});
 const final=await service.read();assert(final.inbox.every(m=>m.eventRecorded===true));
 const db=await host.readDatabase(),events=Object.values(db.state.tables.T_DYN_EVENTS);
 assert.deepEqual(events.map(r=>r.values.title).sort(),['应下委托《寄你》','记下通知《停运公告》'].sort());
 assert(events.every(r=>r.values.result==null&&r.values.full_process==null));
 const actors=Object.values(db.state.tables.T_DYN_EVENT_PARTICIPANTS);
 assert.equal(actors.length,2);assert(actors.every(r=>r.values.entity_ref==='u'&&r.values.role==='participant'));
});

test('NPC enclosures await a resolved source and deliver once to the addressee after settlement; observer reads are passive',async()=>{
 const {service,host,source,mail,gift}=await fixture();
 source.contacts.push({id:'other',name:'收件人'});
 Object.assign(mail,{recipientId:'other',recipientName:'隐去',senderId:'sender',senderName:'隐去',anonymousSender:true,anonymousRecipient:true,observer:true,gift:null,giftPending:true});
 const first=await service.read();
 assert(first.inbox[0].observer&&first.inbox[0].giftPending);
 assert.equal(first.inbox[0].recipientName,'匿名');assert.equal(first.inbox[0].senderName,'匿名');
 assert.deepEqual(await service.reconcileNpcGifts(),{received:0,pending:1});
 await assert.rejects(service.command('claim',{id:mail.id}),{code:'MAIL_NOT_AVAILABLE'});
 await assert.rejects(service.command('send',{who:'sender',body:'冒用收件人',reply:mail.id}),{code:'MAIL_NOT_AVAILABLE'});
 await assert.rejects(service.command('send',{who:'sender',senderId:'other',body:'冒用寄件人'}),{code:'MAIL_NOT_AVAILABLE'});
 assert.equal((await service.command('markRead',{id:mail.id})).inbox[0].read,false);
 Object.assign(mail,{gift,giftPending:false});
 const before=await host.readDatabase();assert.equal(Object.keys(before.state.tables.T_DYN_HOLDINGS_INVENTORY).length,0);
 await service.read();assert.equal((await host.readDatabase()).revision,before.revision);
 assert.deepEqual(await service.reconcileNpcGifts(),{received:1,pending:0});
 assert.deepEqual(await service.reconcileNpcGifts(),{received:0,pending:0});
 const view=await service.read(),db=await host.readDatabase();assert.equal(view.inventory[mail.id].ownerId,'other');
 assert.equal(projectJourneyInventory(db,'other').items[0].name,gift.name);assert.equal(projectJourneyInventory(db,'u').items.length,0);
 await assert.rejects(service.command('settings',{prefs:{senderId:'不在世界',recipientId:'other'}}),{code:'MAIL_INPUT'});
 const settings=await service.command('settings',{prefs:{senderId:'u',recipientId:'other',anonymousSender:true,anonymousRecipient:true}});
 assert.equal(settings.prefs.recipientId,'other');assert.equal(settings.prefs.letterChance,25);assert.equal(settings.prefs.giftChance,5);
});

test('unbound mail preferences persist as chat defaults without granting delivery rights or replacing a bound preference',async()=>{
 const {host,open,source}=await fixture();
 await open().command('settings',{prefs:{letterChance:80}});
 source.traveler.id='';
 const pending=open();assert.equal((await pending.read()).canWrite,false);
 await pending.command('settings',{paper:'letter',prefs:{letterChance:12,speed:'slow',anonymousSender:true}});
 assert.equal((await open().read()).paper,'letter');
 await assert.rejects(pending.command('send',{who:'sender',body:'信'}),{code:'MAIL_IDENTITY_UNBOUND'});
 await assert.rejects(pending.command('claim',{id:'letter:3'}),{code:'MAIL_IDENTITY_UNBOUND'});
 source.traveler.id='other';
 const inherited=await open().read();
 assert.equal(inherited.prefs.letterChance,12);assert.equal(inherited.prefs.speed,'slow');
 const db=await host.readDatabase();
 assert.equal(readJourneyMailPrefs(db,{worldId:'west',ownerId:'other'}).letterChance,12);
 assert.equal(readJourneyMailPrefs(db,{worldId:'east',ownerId:'other'}).letterChance,25);
 assert.equal(readJourneyMailPrefs({...db,contextKey:'another'},{worldId:'west',ownerId:'other'}).letterChance,25);
 source.traveler.id='u';assert.equal((await open().read()).prefs.letterChance,80);
});

test('mail switch persists by owner and blocks sends without losing previous mail or settings',async()=>{
 const {host,service,open}=await fixture();
 assert.equal((await service.read()).prefs.enabled,true);
 await service.command('settings',{prefs:{enabled:false,letterChance:93}});
 const view=await open().read();
 assert.equal(view.prefs.enabled,false);
 assert.equal(view.inbox.length,1);
 const snapshot=await host.readDatabase();
 assert.equal(readJourneyMailPrefs(snapshot,{worldId:'west',ownerId:'u'}).enabled,false);
 assert.equal(readJourneyMailPrefs(snapshot,{worldId:'west',ownerId:'other'}).enabled,true);
 await assert.rejects(open().command('send',{who:'sender',body:'邮路'}),{code:'MAIL_DISABLED'});
 await assert.rejects(open().command('settings',{prefs:{enabled:'false'}}),{code:'MAIL_INPUT'});
 assert.equal((await open().command('settings',{prefs:{enabled:true}})).prefs.letterChance,93);
 assert.equal((await open().command('send',{who:'sender',body:'邮路'})).outbox.length,1);
});

test('mail uses the selected visible world without requiring a second binding and never guesses between two',async()=>{
 const {journeyWorldId}=await import('../engine/journey-mail-store.mjs')
 const state=initializeState(catalog,{session_ref:'letters',branch_ref:'main'})
 const bundle={state}
 const worlds=state.tables.T_STATIC_WORLDS??={}
 assert.equal(journeyWorldId(bundle),'')
 worlds.a={values:{name:'新岛'},states:{name:'known'}}
 assert.equal(journeyWorldId(bundle),'a')
 assert.equal(journeyWorldId(bundle,'gone'),'')
 worlds.b={values:{name:'山城'},states:{name:'known'}}
 assert.equal(journeyWorldId(bundle),'')
 assert.equal(journeyWorldId(bundle,'b'),'b')
 assert.equal(journeyWorldId(bundle,'b',{worldline_ref:'a'}),'a')
})
