import {sha256,stableId} from './common.mjs';
import {readWorldExtra} from '../world-extra.js';

const table='X_JOURNEY_MAIL_DELIVERIES';
const schema={id:table,label:'旅途投递回执',program_owned:true,fields:[
 {key:'row_uuid',label:'记录标识',type:'ID'},{key:'envelope',label:'投递路由',type:'JSON'}]};
const recordId=({contextKey,worldId,uid,hash})=>stableId([table,contextKey,worldId,uid,hash]);
export function readJourneyEnvelope(state,coordinates){
 return state.tables?.[table]?.[recordId(coordinates)]?.values?.envelope??null;
}
export function journeyEnvelopeReceipt(bundle,contextKey,message,envelope){
 const uid=message.extra?.tisya_engine?.uid,raw=message.mes;
 if(!uid||typeof raw!=='string'||!raw.includes('【信件'))return null;
 const publicLetter=readWorldExtra(raw).some(row=>row.mail?.from===envelope.senderLabel&&row.mail.to===envelope.recipientLabel);
 if(!publicLetter)return null;
 const hash=sha256(raw),worldId=envelope.worldId,branch=bundle.state.runtime?.scope?.branch_ref||'main';
 const accepted=Object.values(bundle.state.runtime?.sources??{}).some(s=>s.entry_id===uid&&s.branch===branch&&(s.host_message_sha256===hash||s.reply_sha256===hash));
 if(!accepted)return null;
 const id=recordId({contextKey,worldId,uid,hash});
 if(bundle.state.tables?.[table]?.[id])return null;
 return {operationId:'journey-mail:delivery:'+id,contextKey,expectedRevision:bundle.local_revision??0,source:{kind:'journey-mail-delivery'},schema:[schema],
  changes:[{tableId:table,recordId:id,values:{envelope:JSON.stringify(envelope)}}]};
}
