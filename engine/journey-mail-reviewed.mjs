import {clone,digest,stableId} from './common.mjs';

const table='X_JOURNEY_MAIL_DELIVERIES';
export const journeyClaimSchema={id:table,label:'旅途投递回执',program_owned:true,fields:[
 {key:'row_uuid',label:'记录标识',type:'ID'},{key:'envelope',label:'投递路由',type:'JSON'}]};
export const journeyClaimId=({contextKey,worldId,uid,hash})=>stableId([table,contextKey,worldId,uid,hash]);
// Review may change earlier roles from pending to accepted. Compare the actual
// native authors, histories and stable IDs, without depending on review order.
export const journeyHistoryHash=messages=>digest(messages.map(({uid,role,text})=>[uid,role==='assistant_pending'?'assistant':role,text]));

export const journeyCandidateKey=(hash,swipeId)=>hash+':'+(Number.isSafeInteger(swipeId)?swipeId:'');
export function reviewedMailCandidate(bundle,messages,review,contextKey,worldId,ownerId,swipeId){
 const candidates=bundle.journey_mail_candidates?.[review.uid];
 const candidate=candidates?.[journeyCandidateKey(review.sourceHash,swipeId)];
 if(!candidate||candidate.contextKey!==contextKey||candidate.branch!==(bundle.state.runtime.scope?.branch_ref||'main')||
    candidate.envelope.worldId!==worldId||candidate.envelope.ownerId!==ownerId)return null;
 const at=messages.findIndex(m=>m.uid===review.uid),history=messages.slice(0,at);
 if(at<0||history.findLast(m=>m.role==='user')?.uid!==candidate.envelope.turnUid||journeyHistoryHash(history)!==candidate.historyHash)return null;
 return clone(candidate);
}

// This mutation is part of the accepted assistant's journal entry. Its normal
// inverse patch also removes the receipt when acceptance is undone or replaced.
export function settleReviewedMail(engine,source,candidate){
 if(!candidate||candidate.uid!==source.entry_id||candidate.branch!==source.branch)return;
 const {contextKey,uid,hash,envelope}=candidate;
 const id=journeyClaimId({contextKey,worldId:envelope.worldId,uid,hash});
 if(!engine.data.schema[table]){engine.data.schema[table]=clone(journeyClaimSchema);engine.data.tables[table]={};}
 if(!engine.rows(table)[id])engine.newRecord(table,{envelope:JSON.stringify(envelope)},id);
 source.journey_mail_original_sha256=hash;
}
