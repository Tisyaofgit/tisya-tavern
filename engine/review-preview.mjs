import {databaseSnapshotBeforeMessage} from './database-snapshot.mjs';
import {projectReviewSchema} from './review-workflow.mjs';
import {describeReviewForms} from './review-form-document.mjs';

// Send only the rewind chain needed by the editor. Keep every entry identity
// so duplicate, missing and baseline targets still fail the snapshot checks.
export function reviewPreviewInput(bundle,{uid,cells,archive},contextKey){
 const entries=bundle.journal?.entries,start=entries?.findIndex(e=>e.uid===uid);
 return {uid,contextKey,cells,archive,settings:bundle.turn_review?.settings??{},
  bundle:{state:bundle.state,journal:{entries:entries?.map(({uid,baseline,pre_turn_snapshot},i)=>({
   uid,baseline,...(start>=0&&i>=start?{pre_turn_snapshot:{inverse_patch:pre_turn_snapshot?.inverse_patch}}:{})
  }))}}};
}
export function reviewPreview(input){
 const {bundle,uid,contextKey,settings}=input;
 const before=databaseSnapshotBeforeMessage(bundle,{uid},contextKey);
 return describeReviewForms(projectReviewSchema(before.state,settings),input);
}
