import {readingProjection} from './reply-recovery.mjs';
import {anchorDisplaySource} from './anchor-display.mjs';
import {appendXmlSection} from './prompt-sections.mjs';
import {clone,digest,sha256,sha256Async,stable,fail} from './common.mjs';
import {historyArchives} from './materials.mjs';
import {Runtime} from './runtime.mjs';
import {historyMessages} from './review-workflow.mjs';
import {projectHistoryLayers,versionEvidence,selectedMessages} from './history-layers.mjs';
import {recallNarrativePassages} from './narrative-recall.mjs';
import {hasToolMetadata} from '../config/tool-history.js';
import {appendDeliveryMaterial} from '../communication.js';

export function collectReviewHistoryArchives(bundle){
 return historyArchives(new Runtime(bundle.state));
}
// Bind a derived reading to the last selected floor only. Keep the raw
// messages and their versions intact for review, receipts and archive links.
function historyHead(messages,chat){
 const index=messages.findLastIndex(m=>!m.hidden&&['assistant','assistant_pending'].includes(m.role));
 if(index<0)return null;
 const row=messages[index],host=chat?.[index],info=host?.extra?.tisya_engine;
 const selected=host&&host.mes===row.text&&row.role==='assistant'&&!info?.pending_sha256&&
  info?.uid===row.uid&&!host.is_user&&!host.is_system;
 const {source,code}=readingProjection(selected?host:{mes:row.text});
 let projection=source;
 try{projection=anchorDisplaySource(source);}catch{/* The history reader reports malformed boundaries. */}
 const signature=digest([index,row.uid,selected?host.swipe_id??0:null,code,projection===row.text?null:projection]);
 return {id:row.uid,floor:index+1,source:projection,code,signature};
}
export function historyHeadCurrent(prepared,chat){
 return prepared.headSignature===historyHead(prepared.messages,chat)?.signature;
}
export function prepareReviewHistory(bundle,messages,scope,count,{globalState,recall=true,archives=collectReviewHistoryArchives(bundle),chat=null}={}){
 return assembleHistory(bundle,clone(messages),scope,count,recall,archives,historyHead(messages,chat),digest,undefined,globalState);
}

// The host captures one immutable message snapshot before yielding. Hash only
// the rows referenced by the archive, in bounded waves. Keys are the exact
// canonical bytes, never a message ID, revision number or a prefix of text.
export async function prepareReviewHistoryAsync(bundle,input,scope,count,{globalState,recall=true,archives=collectReviewHistoryArchives(bundle),chat=null,assertCurrent=()=>{}}={}){
 const messages=clone(input),head=historyHead(messages,chat),rows=historyMessages(messages,scope);
 const referenced=new Set(archives.map(({metadata:m})=>m.history_field?.source.messageId??m.archive_source?.entry_id));
 const hashes=new Map();
 const hash=value=>{
  const key=stable(value);
  return hashes.get(key)??sha256(key);
 };
 async function sign(value){
  const key=stable(value);
  hashes.set(key,await sha256Async(key));
 }
 await Promise.all([sign(messages),sign(selectedMessages(rows,scope))]);
 assertCurrent();
 const sources=rows.filter(row=>referenced.has(row.id));
 for(let start=0;start<sources.length;start+=4){
  await Promise.all(sources.slice(start,start+4).map(row=>sign(versionEvidence(row))));
  assertCurrent();
 }
 return assembleHistory(bundle,messages,scope,count,recall,archives,head,hash,rows,globalState);
}
function assembleHistory(bundle,messages,scope,count,recall,archives,headView,hashValue,rows=historyMessages(messages,scope),globalState){
 const map=new Map(rows.map(m=>[m.id,m])),proofs=new Map();
 const decisions=Object.values(bundle.turn_review?.decisions??{});
 function proofFor(m){
  let proof=proofs.get(m);
  if(!proof){
   let hash;
   const matchesHash=expected=>expected===(hash??=sha256(m.text));
   proof={version:hashValue(versionEvidence(m)),matchesHash,exact:decisions.some(d=>d.uid===m.id&&d.active!==false&&(d.reply===m.text||matchesHash(d.sourceHash)))};
   proofs.set(m,proof);
  }
  return proof;
 }
 const units=archives.map(({id,text,metadata})=>{
  const h=metadata.history_field,a=metadata.archive_source,m=map.get(h?.source.messageId??a?.entry_id);
  const unit={id,factId:id,text,scope,status:'confirmed'};
  if(h){unit.source=h.source;if(h.coverageReviewed&&typeof h.evidence==='string')unit.coverage=[{messageId:h.source.messageId,version:h.source.version,quote:h.evidence,block:'body',reviewed:true}];}
  else if(a){const saved=bundle.state.runtime.sources?.[a.source_key];if(m&&saved?.host_message_sha256){
   // Compare the actual selected reply with the accepted source before claiming coverage.
   const {version,exact,matchesHash}=proofFor(m);
   unit.source={messageId:m.id,version};
   const same=saved.reply_raw===m.text||matchesHash(saved.host_message_sha256);
   if(same||exact){const quotes=(saved.fragments??[]).filter(f=>(a.paragraphs??[]).includes(f.paragraph_id)).map(f=>f.chunk_text??f.text??f.content??f.raw_block);unit.coverage=quotes.map(quote=>({messageId:m.id,version,quote,block:'body',reviewed:true}));}
  }}
  return unit;
 });
 const result=projectHistoryLayers({messages:rows,archives:units,scope,historyCount:count,headView},hashValue);
 const headAudit=result.audit.find(x=>x.id===headView?.id&&x.code);
 const recallTrace={enabled:recall,candidates:0,picked:[]};
 const memoryExcerpt=recall?recallNarrativePassages(bundle.state,bundle.state.runtime.scope??{},result,rows,bundle.turn_review?.decisions,{globalState,trace:recallTrace}):'';
 if(memoryExcerpt)result.layers.historyRecord=appendXmlSection(result.layers.historyRecord,'history_record',memoryExcerpt,{escaped:true});
 return {...result,headSignature:headView?.signature,headCode:headAudit?.code??null,headIssue:headAudit?.issue??null,memoryExcerpt,recallTrace,text:Object.values(result.layers).filter(Boolean).join('\n\n'),messages,signature:hashValue(messages)};
}
export function applyReviewHistory(chat,prepared){
 if(!Array.isArray(chat))fail('HISTORY_COPY','历史发送副本无效');
 const native=chat.filter(m=>Number.isSafeInteger(m.index)&&m.index>=0);
 if(native.some(hasToolMetadata))fail('HISTORY_TOOLS','三层历史尚不能承载工具调用，请保留原始工具会话。');
 if(chat.length&&!native.length)fail('HISTORY_COPY','历史副本缺少楼层来源，未替换消息');
 const carrier=native.findLast(m=>m.is_user||m.role==='user')??native.at(-1)??{index:0};
 const before=chat.length,kept=chat.filter(m=>!native.includes(m));
 if(prepared.text)kept.push({...carrier,is_user:true,is_system:false,role:'user',mes:prepared.text,...(Object.hasOwn(carrier,'content')?{content:prepared.text}:{})});
 chat.splice(0,chat.length,...kept);return {route:'three-layer',removed:before-native.length,sourceMessages:prepared.messages.length,window:prepared.window};
}
export function ensureReviewHistoryPayload(payload,prepared,previousText=null){
 if(previousText&&previousText!==prepared.text)for(const m of payload.messages)if(typeof m.content==='string'&&m.content.includes(previousText))m.content=m.content.replace(previousText,prepared.text);
 if(!prepared.text)return;
 const texts=payload.messages.map(m=>typeof m.content==='string'?m.content:'');
 const found=texts.filter(t=>t.includes(prepared.text));
 if(found.length===1)return;
 if(found.length>1)fail('HISTORY_DUPLICATE','三层历史在最终请求中重复');
 const originals=new Set(prepared.messages.map(m=>m.text));
 // Fallback is used by supported hosts without a coreChat interceptor. Only
 // exact owned text messages may be replaced; media and tools need their host boundary.
 for(const m of payload.messages)if(['user','assistant'].includes(m.role)&&typeof m.content!=='string')fail('HISTORY_MEDIA','宿主未提供历史边界，无法安全替换多媒体历史');
 payload.messages=payload.messages.filter(m=>!['user','assistant'].includes(m.role)||!originals.has(m.content));
 appendDeliveryMaterial(payload.messages,[{role:'user',content:prepared.text}]);
}
