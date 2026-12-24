import {journeyWorldId} from './engine/journey-mail-store.mjs';
import {readWorldExtra} from './world-extra.js';
import {theaterText} from './theater-view.js';
import {readWorldlineConfig,projectWorldlineConfig} from './engine/worldline-config.mjs';
import {matrixRecordVisible,matrixFieldVisible} from './engine/prompt-boundary.mjs';
import {captureMessages,chatKey} from './engine/controller.mjs';
import {sha256,stableId} from './engine/common.mjs';

function readPublicLetter(document,row) {
 const template=document.createElement('template');
 template.innerHTML=row.html;
 const letter=template.content.firstElementChild;
 if(letter?.localName!=='letter')return null;
 // Only read the plain letter vocabulary. Authored interactive markup keeps
 // its original, isolated viewer and is never reinterpreted as a parcel.
 if(letter.querySelector('script,style,iframe,form,object,embed,[hidden],[aria-hidden=true]'))return null;
 const text=Array.from(letter.childNodes).flatMap(node=>{
  if(node.nodeType===3)return [node.textContent];
  if(['p','br','line','body','prose'].includes(node.localName)&&!node.querySelector('*'))return [node.textContent+'\n\n'];
  return [];
 }).join('').trim();
 if(!text)return null;
 const parcel=Array.from(letter.children).find(n=>n.localName==='gift');
 return {title:row.label||'来信',text,from:letter.getAttribute('from')||letter.getAttribute('sender-ref')||'',
  to:letter.getAttribute('to')||letter.getAttribute('recipient-ref')||'',kind:letter.getAttribute('kind')||'personal',
  anonymous:['true','1'].includes(letter.getAttribute('anonymous')),reply:letter.getAttribute('reply-to')||'',itemRef:parcel?.getAttribute('item-ref')||'',openingText:parcel?.getAttribute('opening')||''};
}

export function createJourneyMailSource({document,getContext,getBinding=()=>null,getWorld=()=>null,getConditions=async()=>({}),readEnvelope=()=>null}){
 const projections=new WeakMap();
 let last={status:'unavailable',letters:0,plays:0,rejected:0,error:null},lastChat;
 async function read(bundle,{contactsOnly=false}={}){
  const ctx=getContext(),state=bundle?.state;
  if(!state||chatKey(ctx)!==bundle.contextKey)throw Object.assign(Error('信箱所属聊天已切换。'),{code:'MAIL_CONTEXT_CHANGED'});
  const world=readWorldlineConfig(bundle),scope={...state.runtime?.scope,audience:'reader'};
  const meta=new Map(Object.values(state.tables?.X_RECORD_META??{}).map(({values:v})=>[v.table_id+'#'+v.record_id,v]));
  const visible=(table,id)=>Boolean(id&&matrixRecordVisible(state,table,id,scope,meta));
  const value=(table,id,key)=>{
   const row=state.tables?.[table]?.[id],f=state.schema?.[table]?.fields?.find(f=>f.key===key);
   return f&&row&&['known','derived'].includes(row.states?.[key])&&matrixFieldVisible(f,row,scope,table,state,id)?row.values[key]:undefined;
  };
  const protagonist=world.user_ref||getBinding()?.entityId||'';
  const traveler={id:visible('T_SYS_ENTITIES',protagonist)?protagonist:'',name:ctx.name1||'旅人'};
  const worldId=journeyWorldId(bundle,getWorld(),world);
  const address=traveler.id&&worldId?'box:'+stableId([bundle.contextKey,worldId,traveler.id]):'';
  const conditions=[...new Set(world.role_rules.filter(rule=>rule.presence==='conditional'&&rule.condition_ref).map(rule=>rule.condition_ref))];
  const conditionStates=conditions.length?await getConditions(conditions):{};
  if(getContext().chatMetadata!==ctx.chatMetadata||chatKey(getContext())!==bundle.contextKey)throw Object.assign(Error('信箱所属聊天已切换。'),{code:'MAIL_CONTEXT_CHANGED'});
  const excluded=new Set(projectWorldlineConfig(bundle,{conditionStates}).excludedRoles.map(r=>r.entity_ref)),events=new Map(),contacts=[];
  for(const [id,row] of Object.entries(state.tables?.T_DYN_EVENT_PARTICIPANTS??{})){
   if(!visible('T_DYN_EVENT_PARTICIPANTS',id)||!visible('T_DYN_EVENTS',row.values.event_ref))continue;
   const actors=events.get(row.values.event_ref)??new Set();actors.add(row.values.entity_ref);events.set(row.values.event_ref,actors);
  }
  const seen=new Set([...events.values()].filter(actors=>actors.has(traveler.id)).flatMap(actors=>[...actors]));
  for(const [id,row] of Object.entries(state.tables?.T_SYS_ENTITIES??{})){
   if(excluded.has(id)||!visible('T_SYS_ENTITIES',id))continue;
   const origin=state.tables?.M_FIELD_REFERENCES?.[row.values.origin_record_ref]?.values;
   const dossier=origin?.owner_table==='T_SYS_ENTITIES'&&origin.owner_row_uuid===id&&origin.target_table==='T_CHAR_DOSSIER'?origin.target_row_uuid:null;
   if(dossier&&!visible('T_CHAR_DOSSIER',dossier))continue;
   if(!dossier&&row.values.kind!=='character')continue;
   const name=value('T_SYS_ENTITIES',id,'instance_name')||value('T_SYS_ENTITIES',id,'name')||value('T_CHAR_DOSSIER',dossier,'name');
   if(!name)continue;
   if(id===traveler.id)traveler.name=name;
   else contacts.push({id,name,met:seen.has(id),followed:world.focus_character_refs.includes(id),line:''});
  }
  if(contactsOnly)return {worldId,traveler,contacts};
  const contact=ref=>contacts.find(c=>c.id===ref)??(contacts.filter(c=>c.name===ref).length===1?contacts.find(c=>c.name===ref):null);
  const inbox=[],plays=[],sources=new Map(Object.values(state.runtime?.sources??{}).filter(s=>!scope.branch_ref||s.branch===scope.branch_ref).map(s=>[s.entry_id,s]));
  let rejected=0;
  const host=ctx.chat??[];
  for(const [index,m] of host.entries()){
   if(!m||m.is_user||m.is_system||!m.extra?.tisya_engine?.uid)continue;
   const [entry]=captureMessages({chat:[m]});
   if(entry.role!=='assistant'||!/\b(?:letter|theater)\b|【信件[：:]/i.test(entry.text))continue;
   let parsed=projections.get(m);
   if(!parsed||parsed.text!==entry.text){
    const hash=sha256(entry.text);
    try{
     const rows=[];
     for(const r of readWorldExtra(entry.text)){
      if(r.nativeHosted||r.ruleName)continue;
      if(r.tag==='letter'){
       const data=r.mail||readPublicLetter(document,r);if(data)rows.push({...data,tag:'letter',key:r.id});
      }else if(r.tag==='theater'){
       const text=theaterText(document,r);if(text)rows.push({tag:'theater',key:r.id,text,title:r.label||'小剧场'});
      }
     }
     parsed={text:entry.text,hash,rows};
    }catch{parsed={text:entry.text,hash,rows:[],error:true};}
    projections.set(m,parsed);
   }
   if(parsed.error){rejected++;continue;}
   const settled=sources.get(entry.uid),bound=settled?.host_message_sha256===parsed.hash||settled?.reply_sha256===parsed.hash||settled?.journey_mail_original_sha256===parsed.hash;
   const envelope=readEnvelope(state,{contextKey:bundle.contextKey,worldId,uid:entry.uid,hash:parsed.hash});
   let envelopeUsed=false;
   for(const row of parsed.rows){
    const id=entry.uid+':'+parsed.hash+':'+row.key,stamp='第 '+(index+1)+' 层';
    if(row.tag==='theater'){plays.push({id,floor:index+1,title:row.title,text:row.text});continue;}
    if(row.format==='fields'){
     if(envelopeUsed||!bound||!envelope||(envelope.ownerId&&envelope.ownerId!==traveler.id)||row.from!==envelope.senderLabel||row.to!==envelope.recipientLabel)continue;
     const {senderId,recipientId,kind}=envelope;
     if(!visible('T_SYS_ENTITIES',senderId)||!visible('T_SYS_ENTITIES',recipientId)||excluded.has(senderId)||excluded.has(recipientId))continue;
     envelopeUsed=true;
     const anonymous=row.from==='匿名',anonymousRecipient=row.to==='匿名',observer=traveler.id!==recipientId;
     const mail={id,who:senderId,whoName:row.from,senderId,senderName:row.from,recipientId,recipientName:row.to,stamp,
      anonymous,anonymousRecipient,observer,title:'来信',text:row.text,day:index+1,kind,eventType:['work','notice'].includes(kind)?kind:undefined,reply:envelope.replyId||null};
     const parcel=row.parcel;
     if(envelope.gift&&parcel){
      const table='T_STATIC_ITEMS_SKILLS',ref=parcel.itemRef.replace(/^T_STATIC_ITEMS_SKILLS#/u,'');
      let itemId='';
      if(envelope.itemRef){if(envelope.itemRef===ref)itemId=ref;}
      else {
       const sourceKey=settled.branch+'/'+entry.uid+'@'+settled.revision;
       const batch=(state.runtime?.archive_queue??[]).find(b=>b.source_key===sourceKey);
       const own=(candidate,id)=>{
        const pointer=candidate.metadata?.name?.source_pointer,archive=candidate.metadata?.archive_source;
        return (archive?.source_key===sourceKey&&archive.entry_id===entry.uid)||
         (pointer?.entry_id===entry.uid&&pointer?.source_key===sourceKey)||
         (batch?.status==='formal'&&batch.plan?.changes?.some(c=>c.tableId===table&&c.recordId===id&&c.values?.name===parcel.name));
       };
       const candidates=Object.entries(state.tables?.[table]??{}).filter(([id,item])=>
        visible(table,id)&&value(table,id,'name')===parcel.name&&(ref===id||ref===parcel.name)&&own(item,id));
       if(candidates.length===1)itemId=candidates[0][0];
       else if(!candidates.length&&(ref===parcel.name||parcel.itemRef.startsWith(table+'#')))mail.giftPending=true;
      }
      if(itemId&&visible(table,itemId)&&value(table,itemId,'name')===parcel.name){
       const effects=[value(table,itemId,'rule_effect')].flat().filter(id=>visible('M_EFFECTS',id)&&state.tables.M_EFFECTS[id].values.owner_row_uuid===itemId)
        .map(id=>value('M_EFFECTS',id,'narrative')).filter(Boolean);
       mail.openingText=parcel.openingText;
       mail.gift={itemRef:itemId,name:parcel.name,description:parcel.description,effect:effects.join('\n')||value(table,itemId,'usage')||'',icon:'parcel',trigger:parcel.trigger,presentation:parcel.effect};
      }
     }
     inbox.push(mail);continue;
    }
    const addressed=row.to&&(row.to===traveler.id||row.to===traveler.name||row.to===address);
    const eventType=['notice','work'].includes(row.kind)?row.kind:undefined;
    let sender=contact(row.from);
    if(!sender&&eventType&&visible('T_SYS_ENTITIES',row.from)&&['organization','institution'].includes(value('T_SYS_ENTITIES',row.from,'kind'))){
     const label=value('T_SYS_ENTITIES',row.from,'name')||value('T_SYS_ENTITIES',row.from,'instance_name');
     if(label)sender={id:row.from,name:label};
    }
    if(row.to&&!addressed||excluded.has(row.from)||row.from&&state.tables?.T_SYS_ENTITIES?.[row.from]&&!sender)continue;
    const mail={id,who:row.anonymous?'':sender?.id||'',whoName:row.anonymous?'佚名':sender?.name||row.from||'未署名',stamp,title:row.title,text:row.text,day:index+1,kind:row.kind,eventType,anonymous:row.anonymous,reply:row.reply};
    if(row.itemRef&&bound&&addressed&&traveler.id&&sender&&visible('T_STATIC_ITEMS_SKILLS',row.itemRef)){
     const get=k=>value('T_STATIC_ITEMS_SKILLS',row.itemRef,k),name=get('name');
     if(name){
      const effects=[get('rule_effect')].flat().filter(id=>visible('M_EFFECTS',id)&&state.tables.M_EFFECTS[id].values.owner_row_uuid===row.itemRef).map(id=>value('M_EFFECTS',id,'narrative')).filter(Boolean);
      mail.gift={itemRef:row.itemRef,name,description:get('unidentified_sensory_desc')||get('identified_full_desc')||'',effect:effects.join('\n')||get('usage')||'',icon:'parcel'};
      mail.openingText=row.openingText;
     }
    }
    inbox.push(mail);
   }
  }
  lastChat=ctx.chatMetadata;
  last={status:rejected?'error':inbox.length||plays.length?'available':'empty',letters:inbox.length,plays:plays.length,rejected,error:rejected?'MAIL_PUBLIC_SOURCE_INVALID':null};
  return {worldId,currentFloor:host.length,stamp:host.length?'第 '+host.length+' 层':'',traveler,contacts,inbox:inbox.reverse(),plays:plays.reverse()};
 }
 return {read,diagnostic:()=>getContext().chatMetadata===lastChat?{...last}:{status:'unavailable',letters:0,plays:0,rejected:0,error:null}};
}
