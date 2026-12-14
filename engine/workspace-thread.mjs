import {digestAsync,asError} from './common.mjs';
import {configureTags} from './tags.mjs';
import {Runtime} from './runtime.mjs';
import {materials,historyArchives} from './materials.mjs';
import {reconcilePhoneBundle} from './phone-bootstrap.mjs';
import {enableTurnReview} from './turn-review.mjs';

import {reviewPreview} from './review-preview.mjs';
import {projectArchiveRecordBook} from './archive-record-projector.mjs';

const version=globalThis.__TISYA_WORKSPACE_BUILD__;
function compute(kind,input){
 if(kind==='digest')return digestAsync(JSON.parse(input));
 const {bundle,messages,scope,proof,playerBinding,history,manualReview,tags,aliases}=input;
 if(kind==='archive-records')return projectArchiveRecordBook(bundle,input.owner);
 configureTags(tags,aliases);
 if(kind==='review-fields')return reviewPreview(input);
 if(kind==='review-settle')return reconcilePhoneBundle(bundle,messages,scope,proof);
 const result=kind==='warm'?{bundle}:reconcilePhoneBundle(manualReview?enableTurnReview(bundle):bundle,messages,scope,{...proof,playerBinding});
 const state=result.bundle.state;
 // Warm inputs already belong to this worker. A single private runtime
 // serves both read-only projections. Reconcile results remain isolated.
 let projected={},materials_error,reader;
 try{
  reader=new Runtime(state);
  projected=materials(reader,{...scope,playerBinding,narrativeReading:true,visible_history:history,...(manualReview?{reviewHistory:true}:{})});
 }catch(error){materials_error=asError(error);}
 if(kind==='warm')return {materials:projected,materials_error,archives:manualReview?historyArchives(materials_error?new Runtime(state):reader):null};
 return {...result,materials:projected,materials_error};
}
self.onmessage=async({data:{id,kind,input,version:expected}})=>{
 if(expected!==version){self.postMessage({id,version});return;}
 try{self.postMessage({id,version,value:await compute(kind,input)});}
 catch(error){self.postMessage({id,version,error:asError(error)});}
};
