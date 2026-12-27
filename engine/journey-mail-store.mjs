import {fail,stableId} from './common.mjs';
import {readWorldlineConfig} from './worldline-config.mjs';
import {matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs';
import {journeyHoldingOwnedBy} from './journey-projection.mjs';

// Address, dispatch and acceptance must agree even when an extension
// established the story world before an explicit worldline was authored.
export function journeyWorldId(bundle,selected,config=readWorldlineConfig(bundle)){
 const state=bundle.state,scope=state.runtime?.scope;
 const bound=config.worldline_ref||scope?.world_ref;
 if(bound)return bound;
 const worlds=state.tables.T_STATIC_WORLDS??{},ids=Object.keys(worlds);
 const id=selected||(ids.length===1?ids[0]:'');
 return id&&Object.hasOwn(worlds,id)&&matrixRecordVisible(state,'T_STATIC_WORLDS',id,{...scope,audience:'reader'})?id:'';
}
const PREF='X_JOURNEY_MAIL_PREFERENCES',STATE='X_JOURNEY_MAIL_RECEIPTS',SENT='X_JOURNEY_MAIL_SENT';
const ITEM='T_STATIC_ITEMS_SKILLS',HOLD='T_DYN_HOLDINGS_INVENTORY',LIST='M_LIST_VALUES',EFFECT='M_EFFECTS';
const field=(key,label,type='TEXT')=>({key,label,type});
const scopedKey=(contextKey,world,owner)=>stableId([contextKey,world,owner]);
const schema=(id,label,fields)=>({id,label,program_owned:true,fields:[field('row_uuid','稳定记录ID','ID'),field('scope_key','所属信箱'),...fields]});
const schemas=[
 schema(PREF,'旅途信箱设置',[field('paper','信纸'),field('prefs','收信设置','JSON'),field('fonts','字迹绑定','JSON')]),
 schema(STATE,'旅途信件回执',[field('letter_id','源信引用'),field('is_read','已读','BOOLEAN'),field('holding_id','领取时的背包条目'),field('icon','图标'),{...field('event_ref','已记录的剧情事件','REF'),ref:'T_DYN_EVENTS'}]),
 schema(SENT,'旅途已寄书信',[field('recipient','收件人实体'),field('recipient_name','寄出时的称呼'),field('title','篇名'),field('body','书信正文','LONG_TEXT'),field('anonymous','匿名','BOOLEAN'),field('reply_ref','回复原件'),field('stamp','寄出时点'),field('sent_floor','寄出楼层','INTEGER'),field('sequence','寄出次序','INTEGER')])
];
export const DEFAULT_JOURNEY_MAIL_PREFS=Object.freeze({enabled:true,range:'all',speed:'normal',mode:'journey',personal:true,notice:false,work:false,letterChance:25,giftChance:5,senderId:'',recipientId:'',anonymousSender:false,anonymousRecipient:false});
const defaults=DEFAULT_JOURNEY_MAIL_PREFS;
const enumPrefs={range:['all','followed','met'],speed:['normal','fast','slow'],mode:['journey','pen']};
const papers=['vellum','letter','signal'];
const invalid=()=>fail('MAIL_INPUT','信箱设置或书信内容无效。');
const absent=()=>fail('MAIL_NOT_AVAILABLE','当前信件或物品不可用。');
const makeId=(scope,kind,key='')=>stableId(['journey-mail',scope,kind,key]);
const row=(tableId,recordId,values)=>({tableId,recordId,values});
const values=(state,table,id)=>state.tables?.[table]?.[id]?.values;
function checkedText(value,max,{optional=false}={}){
 if(optional&&value==null)return '';
 if(typeof value!=='string'||value.length>max||(!optional&&!value.trim()))invalid();
 return value.trim();
}
function proposedSettings(current,patch,contacts,owner){
 const paper=patch.paper??current.paper,prefs={...current.prefs,...patch.prefs},fonts={...current.fonts,...patch.fonts};
 if(!papers.includes(paper))invalid();
 for(const [key,value] of Object.entries(prefs)){
  if(!Object.hasOwn(defaults,key))invalid();
  if(key==='senderId'||key==='recipientId'){
   if(typeof value!=='string'||value&&!contacts.some(c=>c.id===value)&&value!==owner)invalid();
  }else if(key==='letterChance'||key==='giftChance'){
   if(!Number.isInteger(value)||value<0||value>100)invalid();
  }else if(enumPrefs[key]?!enumPrefs[key].includes(value):typeof value!=='boolean')invalid();
 }
 if(patch.fonts){
  const byRole=fonts.byRole;
  if(!byRole||typeof byRole!=='object'||Array.isArray(byRole)||Object.keys(byRole).length>512)invalid();
  const validIds=new Set([owner,...contacts.map(c=>c.id),...Object.keys(current.fonts.byRole)]);
  for(const [id,font] of Object.entries(byRole)){if(!validIds.has(id))invalid();checkedText(font,256,{optional:true});}
  checkedText(fonts.defaultId,256,{optional:true});
 }
 return {paper,prefs,fonts:{defaultId:fonts.defaultId??'',byRole:fonts.byRole??{}}};
}
// A chat can set defaults before its world or traveler has been bound.
// Only preferences inherit. Letters, receipts and inventory always use the exact scope.
function settingsFor({state,contextKey},world,owner){
 const saved=(w,id)=>values(state,PREF,makeId(scopedKey(contextKey,w,id),'prefs'));
 const v=saved(world,owner)??saved(world,'')??saved('',owner)??saved('','');
 return {paper:v?.paper??'vellum',prefs:{...defaults,...v?.prefs},fonts:{defaultId:'',byRole:{},...v?.fonts}};
}
// Generation reads only settings from the current Matrix snapshot. It never reads an outbox or UI data.
export function readJourneyMailPrefs(bundle,{worldId,ownerId}={}){
 if(!bundle?.state||!bundle.contextKey||!worldId||!ownerId)return {...defaults};
 return settingsFor(bundle,worldId,ownerId).prefs;
}
function accepts(mail,prefs,contacts){
 const kind=mail.eventType||mail.type||mail.kind;
 if(['work','notice'].includes(kind))return prefs.mode!=='pen'&&prefs[kind];
 if(!prefs.personal&&prefs.mode!=='pen')return false;
 const sender=contacts.get(mail.senderId||mail.who);
 return prefs.range==='all'||Boolean(prefs.range==='met'?sender?.met:sender?.followed);
}
function receiptFor(state,scope,mailId){return values(state,STATE,makeId(scope,'receipt',mailId));}
function claimedItem(state,receipt,scope,owner,sourceGift){
 const holding=values(state,HOLD,receipt.holding_id),item=values(state,ITEM,holding?.item_ref);
 if(!holding||!item||!journeyHoldingOwnedBy(state,receipt.holding_id,owner,scope)||!matrixRecordVisible(state,ITEM,holding.item_ref,scope))return null;
 const effectIds=[item.rule_effect].flat().filter(Boolean);
 function readable(table,id,key){
  const spec=state.schema?.[table]?.fields.find(f=>f.key===key),r=state.tables?.[table]?.[id];
  return spec&&r&&matrixFieldVisible(spec,r,scope,table,state,id)?r.values[key]:undefined;
 }
 const effect=effectIds.filter(id=>values(state,EFFECT,id)?.owner_row_uuid===holding.item_ref&&matrixRecordVisible(state,EFFECT,id,scope))
  .map(id=>readable(EFFECT,id,'narrative')).filter(Boolean).join('\n');
 const original=sourceGift?.itemRef===holding.item_ref?sourceGift:null;
 return {itemRef:holding.item_ref,letterId:receipt.letter_id,ownerId:owner,name:readable(HOLD,receipt.holding_id,'instance_name')??readable(ITEM,holding.item_ref,'name')??'随信物',
  description:original?.description??readable(ITEM,holding.item_ref,'identified_full_desc')??readable(ITEM,holding.item_ref,'unidentified_sensory_desc')??'',effect:original?.effect??effect,
  quantity:readable(HOLD,receipt.holding_id,'quantity'),icon:receipt.icon??''};
}
function maps(db,source,scope,owner,world){
 const state=db.state,settings=settingsFor(db,world,owner),contacts=new Map(source.contacts.map(c=>[c.id,c])),items=new Map();
 for(const key of ['senderId','recipientId']){
  const id=settings.prefs[key];
  if(id&&id!==owner&&!contacts.has(id))settings.prefs[key]='';
 }
 const visibleSource=source.inbox.filter(m=>accepts(m,settings.prefs,contacts)||receiptFor(state,scope,m.id));
 const inbox=visibleSource.map(m=>{
  const receipt=receiptFor(state,scope,m.id),recipient=m.recipientId??owner;
  const observer=m.observer===true||!!recipient&&recipient!==owner;
  const giftReceipt=observer?receiptFor(state,scopedKey(db.contextKey,world,recipient),m.id):receipt;
  const claimed=Boolean(giftReceipt?.holding_id);
  const anonymousSender=m.anonymousSender===true||m.anonymous===true,anonymousRecipient=m.anonymousRecipient===true;
  const senderName=anonymousSender?'匿名':m.senderName||m.whoName;
  const recipientName=anonymousRecipient?'匿名':m.recipientName||source.traveler?.name;
  if(claimed){
   const item=claimedItem(state,giftReceipt,{...state.runtime?.scope,audience:'player',subject_ref:owner},recipient,m.gift);
   if(item)items.set(m.id,item);
  }
  return {id:m.id,who:m.who,whoName:senderName,senderId:m.senderId??m.who,senderName,recipientId:recipient,recipientName,
   anonymousSender,anonymousRecipient,observer,giftPending:!claimed&&Boolean(m.giftPending),title:m.title,text:m.text,stamp:m.stamp??'',day:m.day,
   kind:m.kind,eventType:m.eventType,eventRecorded:Boolean(receipt?.event_ref),anonymous:!!m.anonymous,reply:m.reply??null,read:!!receipt?.is_read,
   gift:claimed||Boolean((m.gift?.itemRef||m.giftPending)&&settings.prefs.mode!=='pen'),
   ...(claimed?{openingText:m.openingText??m.gift?.openingText??''}:{})};
 });
 const outbox=Object.entries(state.tables[SENT]??{}).map(([id,r])=>({id,...r.values})).filter(v=>v.scope_key===scope)
  .sort((a,b)=>b.sequence-a.sequence).map(v=>({id:v.id,who:v.recipient,whoName:v.recipient_name,title:v.title,text:v.body,
   stamp:v.stamp,atFloor:v.sent_floor??0,anonymous:v.anonymous,reply:v.reply_ref,read:true,gift:false,sequence:v.sequence}));
 return {...settings,traveler:source.traveler,contacts:[...contacts.values()],inbox,outbox,
  inventory:Object.fromEntries(items),plays:source.plays??[]};
}
// Both a letter and an opening transfer a carried item. The caller owns
// the stable row identifiers and commits its own receipt in the same batch.
export function carriedItemChanges(db,owner,gift,identify){
 if(!gift?.itemRef||typeof gift.name!=='string'||!gift.name.trim())absent();
 const holding=identify('holding'),item=gift.itemRef;
 const name=checkedText(gift.name,300);
 const quantity=gift.quantity??1;
 if(!Number.isSafeInteger(quantity)||quantity<1)invalid();
 const ownerFields={},owners=['owner_ref','holder_ref'].map(key=>{
  const ref=identify(key);ownerFields[key]=ref;
  return row(LIST,ref,{owner_table:HOLD,owner_row_uuid:holding,owner_field:key,sequence:0,item_type:'reference',
   value_state:'known',target_table:'T_SYS_ENTITIES',target_row_uuid:owner});
 });
 if(!matrixRecordVisible(db.state,ITEM,item,{...db.state.runtime?.scope,audience:'player',subject_ref:owner}))absent();
 return [row(HOLD,holding,{...ownerFields,item_ref:item,instance_name:name,quantity,storage_tier:'TIER_2_CARRIED',identified_status:'identified'}),...owners];
}
function claimChanges(scope,owner,m,receiptId,db){
 const gift=m.gift,rows=carriedItemChanges(db,owner,gift,key=>makeId(scope,key,m.id));
 return [...rows,row(STATE,receiptId,{scope_key:scope,letter_id:m.id,holding_id:rows[0].recordId,icon:typeof gift.icon==='string'?gift.icon:''})];
}
function settingsRow(scope,next){
 return row(PREF,makeId(scope,'prefs'),{scope_key:scope,paper:next.paper,prefs:JSON.stringify(next.prefs),fonts:JSON.stringify(next.fonts)});
}
// Use the same visibility-filtered contacts and inheritance as the mailbox, without reading letters.
export async function mailExtensionSettings(db,readSource){
 const source=await readSource(db,{contactsOnly:true});
 const world=source.worldId||readWorldlineConfig(db).worldline_ref||db.state.runtime?.scope?.world_ref||'';
 const candidate=source.traveler?.id;
 const owner=candidate&&values(db.state,'T_SYS_ENTITIES',candidate)?candidate:'';
 const scope=scopedKey(db.contextKey,world,owner);
 const current=structuredClone(settingsFor(db,world,owner));
 for(const k of ['senderId','recipientId']){
  const id=current.prefs[k];if(id&&id!==owner&&!source.contacts.some(c=>c.id===id))current.prefs[k]='';
 }
 return {scope,current,contacts:source.contacts.map(({id,name})=>({id,name})),bound:!!owner&&!!world,
  patch:draft=>({schema:schemas[0],change:settingsRow(scope,proposedSettings(current,draft,source.contacts,owner))})};
}
export function createJourneyMailService({database,readSource,assertCurrent}){
 let session=null;
 async function snapshot(){
  assertCurrent?.();
  const db=await database.read();
  if(!db?.state||!db.contextKey)fail('MAIL_UNBOUND','请先接入当前聊天。');
  const source=await readSource(db);assertCurrent?.();
  const world=source.worldId||readWorldlineConfig(db).worldline_ref||db.state.runtime?.scope?.world_ref||'';
  const candidate=source.traveler?.id;
  const owner=candidate&&values(db.state,'T_SYS_ENTITIES',candidate)?candidate:'';
  const scope=scopedKey(db.contextKey,world,owner);
  if(session!==null&&session!==scope)fail('MAIL_CONTEXT_CHANGED','信箱所属世界或角色已变化，请重新打开。');
  session=scope;
  return {db,source,owner,world,scope,view:{contextKey:db.contextKey,...maps(db,source,scope,owner,world),canWrite:Boolean(owner&&world)}};
 }
 async function command(action,payload={}){
  const {db,source,owner,world,scope,view}=await snapshot();
  if((!owner||!world)&&action==='markRead')return view;
  if(action!=='settings'&&(!owner||!world))fail('MAIL_IDENTITY_UNBOUND','当前信箱可阅读，写入前请先绑定世界与主控角色。');
  let changes=[],operation='journey-mail:'+crypto.randomUUID();
  if(action==='settings'){
   const next=proposedSettings(view,payload,source.contacts,owner);
   changes=[settingsRow(scope,next)];
  }else if(action==='send'){
   if(view.prefs.enabled!==true)fail('MAIL_DISABLED','旅途信箱已关闭。可在世界的扩展页重新开启。');
   const contact=source.contacts.find(c=>c.id===payload.who);
   if(!contact||!values(db.state,'T_SYS_ENTITIES',contact.id)||payload.senderId&&payload.senderId!==owner)absent();
   if(payload.reply&&!view.inbox.some(m=>m.id===payload.reply&&!m.observer&&(m.senderId||m.who)===contact.id))absent();
   const clientId=checkedText(payload.clientId??crypto.randomUUID(),256),id=makeId(scope,'sent',clientId);
   const title=checkedText(payload.title,300,{optional:true})||'一封无题信',body=checkedText(payload.body,32000);
   const anonymous=payload.anonymous??false;if(typeof anonymous!=='boolean')invalid();
   const previous=values(db.state,SENT,id);
   if(previous){
    if(previous.recipient!==contact.id||previous.title!==title||previous.body!==body||previous.anonymous!==anonymous||previous.reply_ref!==(payload.reply||''))invalid();
    return view;
   }
   operation='journey-mail:send:'+id;
   changes=[row(SENT,id,{scope_key:scope,recipient:contact.id,recipient_name:contact.name,title,body,anonymous,
    reply_ref:payload.reply||'',stamp:source.stamp??'',sent_floor:source.currentFloor??0,sequence:(view.outbox[0]?.sequence??0)+1})];
  }else if(action==='markRead'||action==='claim'||action==='event'){
   const mail=view.inbox.find(m=>m.id===payload.id);
   if(!mail)absent();
   if(mail.observer){if(action==='markRead')return view;absent();}
   const receiptId=makeId(scope,'receipt',mail.id),receipt=receiptFor(db.state,scope,mail.id);
   if(action==='event'){
    if(!['work','notice'].includes(mail.eventType))absent();
    if(receipt?.event_ref)return view;
    const eventId=makeId(scope,'event',mail.id);
    const title=checkedText(mail.title,1000);
    const fact=mail.eventType==='work'?'应下委托《'+title+'》':'记下通知《'+title+'》';
    changes=[
     row('T_DYN_EVENTS',eventId,{title:fact}),
     row('T_DYN_EVENT_PARTICIPANTS',makeId(scope,'event-owner',mail.id),{event_ref:eventId,entity_ref:owner,role:'participant'}),
     row(STATE,receiptId,{scope_key:scope,letter_id:mail.id,is_read:true,event_ref:eventId})
    ];
   }else if(action==='claim'){
    if(!mail.gift||mail.giftPending)absent();
    if(receipt?.holding_id)return view;
    changes=claimChanges(scope,owner,source.inbox.find(m=>m.id===mail.id),receiptId,db);
    changes.at(-1).values.is_read=true;
   }else{
    if(receipt?.is_read)return view;
    changes=[row(STATE,receiptId,{scope_key:scope,letter_id:mail.id,is_read:true})];
   }
   operation='journey-mail:'+action+':'+receiptId;
  }else invalid();
  assertCurrent?.();
  await database.commit({operationId:operation,expectedRevision:db.revision,contextKey:db.contextKey,schema:schemas,changes,source:{kind:'journey-mail'}},{assertCurrent});
  return (await snapshot()).view;
 }
 async function reconcileNpcGifts(){
  const {db,source,world,view}=await snapshot();
  if(!view.canWrite||view.prefs.enabled!==true||view.prefs.mode==='pen')return {received:0,pending:0};
  const mails=new Map(source.inbox.map(m=>[m.id,m])),changes=[],delivered=[];
  let pending=0;
  for(const m of view.inbox){
   if(!m.observer||!m.gift)continue;
   const mail=mails.get(m.id),recipient=mail?.recipientId;
   if(!recipient||!source.contacts.some(c=>c.id===recipient)||!matrixRecordVisible(db.state,'T_SYS_ENTITIES',recipient,{...db.state.runtime?.scope,audience:'reader'})){
    pending++;continue;
   }
   const recipientScope=scopedKey(db.contextKey,world,recipient);
   if(receiptFor(db.state,recipientScope,m.id)?.holding_id)continue;
   if(mail.giftPending||!mail.gift?.itemRef){pending++;continue;}
   const receiptId=makeId(recipientScope,'receipt',m.id);
   changes.push(...claimChanges(recipientScope,recipient,mail,receiptId,db));delivered.push(receiptId);
  }
  if(changes.length){
   assertCurrent?.();
   await database.commit({operationId:'journey-mail:npc:'+stableId(delivered),contextKey:db.contextKey,expectedRevision:db.revision,
    schema:schemas,changes,source:{kind:'journey-mail'}},{assertCurrent});
  }
  return {received:delivered.length,pending};
 }
 return {read:async()=>(await snapshot()).view,command,reconcileNpcGifts};
}
