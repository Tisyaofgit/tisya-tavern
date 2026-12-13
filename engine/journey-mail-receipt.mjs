import {sha256} from './common.mjs';
import {journeyClaimSchema as schema,journeyClaimId as recordId,journeyHistoryHash} from './journey-mail-reviewed.mjs';
import {captureMessages} from './controller.mjs';
import {readWorldExtra} from '../world-extra.js';

const table=schema.id;
export function readJourneyEnvelope(state,coordinates){
 return state.tables?.[table]?.[recordId(coordinates)]?.values?.envelope??null;
}
export function journeyEnvelopeReceipt(bundle,contextKey,message,envelope,reviewChat){
 const uid=message.extra?.tisya_engine?.uid,raw=message.mes;
 if(!uid||typeof raw!=='string'||!raw.includes('【信件'))return null;
 let rows;
 try{rows=readWorldExtra(raw);}catch{return null;}
 const delivery=rows.find(row=>row.mail?.from===envelope.senderLabel&&row.mail.to===envelope.recipientLabel);
 if(!delivery)return null;
 const hash=sha256(raw),worldId=envelope.worldId,branch=bundle.state.runtime?.scope?.branch_ref||'main';
 if(reviewChat){
  const index=reviewChat.indexOf(message);
  if(index<0)return null;
  const history=captureMessages({chat:reviewChat.slice(0,index)});
  const historyHash=journeyHistoryHash(history);
  if(history.findLast(m=>m.role==='user')?.uid!==envelope.turnUid||historyHash!==envelope.historyHash)return null;
  return {uid,hash,swipeId:message.swipe_id??null,contextKey,branch,envelope,historyHash,...(envelope.gift&&delivery.mail.parcel?{parcelName:delivery.mail.parcel.name}:{})};
 }
 const accepted=Object.values(bundle.state.runtime?.sources??{}).some(s=>s.entry_id===uid&&s.branch===branch&&(s.host_message_sha256===hash||s.reply_sha256===hash));
 if(!accepted)return null;
 const id=recordId({contextKey,worldId,uid,hash});
 if(bundle.state.tables?.[table]?.[id])return null;
 return {operationId:'journey-mail:delivery:'+id,contextKey,expectedRevision:bundle.local_revision??0,source:{kind:'journey-mail-delivery'},schema:[schema],
  changes:[{tableId:table,recordId:id,values:{envelope:JSON.stringify(envelope)}}]};
}
