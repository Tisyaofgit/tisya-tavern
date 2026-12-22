import {memoryMarkers,quotedHistory} from './history-layers.mjs';
import {sha256,fail} from './common.mjs';
import {createRecallRanker} from './recall-ranking.mjs';
import {matrixRecordIndex,matrixRecordVisible} from './prompt-boundary.mjs';
import {characterSubject} from './character-knowledge.mjs';
import {materialKnown as known} from './narrative-material.mjs';
import {eventCodes} from './record-identity.mjs';

const recallGuide='若本轮问起旧事，先在下文找到那个人当时的原话。正文第一次回答这个问题时，让知情人用自己的口气说清谁当时怎么说，原话中指向答案的物件和缘由一起保留。等这句话落地，再让旁人反驳、改口或开玩笑。原文没给的答案就留疑，别拿新细节补成旧证词。遵守各自的知情范围。';
const eventTable='T_DYN_EVENTS';
const value=(row,key)=>known(row,key)?row.values[key]:undefined;
function triggerText(state,eventId,row){
 const stored=value(row,'trigger_cues'),ids=Array.isArray(stored)?stored:[stored];
 return ids.flatMap(id=>{
  const detail=state.tables.M_LIST_VALUES?.[id];
  if(!detail)return [];
  if(value(detail,'owner_table')!==eventTable||value(detail,'owner_row_uuid')!==eventId||value(detail,'owner_field')!=='trigger_cues')return [];
  const text=value(detail,'text_value');return typeof text==='string'&&text.trim()?[text]:[];
 });
}

export function recallNarrativePassages(state,scope,history,messages,decisions=[],{globalState,trace}={}){
 const command=history.recentSituation.currentUser?.text;
 if(!command||characterSubject(scope))return '';
 const excluded=new Set([...history.window.sourceIds,history.recentSituation.assistant?.id]);
 const selected=new Map(messages.filter(m=>m.role==='assistant'&&!m.hidden&&!excluded.has(m.id)).map(m=>[m.id,m]));
 const normalized=command.normalize('NFKC').toLowerCase(),codes=eventCodes(state);
 const formal=new Set((state.runtime.archive_queue??[]).filter(batch=>batch.status==='formal').map(batch=>batch.source_key));
 const candidates=new Map(),hashes=new Map(),meta=matrixRecordIndex(state);
 let rank;
 function hash(text){
  if(!hashes.has(text))hashes.set(text,sha256(text));
  return hashes.get(text);
 }
 for(const [id,row]of Object.entries(state.tables[eventTable]??{})){
  if(!matrixRecordVisible(state,eventTable,id,scope,meta)||['L2','L3'].includes(value(row,'lock_level')))continue;
  const evidence=row.metadata?.archive_source,source=state.runtime.sources?.[evidence?.source_key],message=selected.get(evidence?.entry_id);
  if(!source||!message||!formal.has(evidence.source_key)||source.branch!==(scope.branch_ref??'main')||
     source.entry_id!==message.id||source.revision!==evidence.revision||source.body_sha256!==evidence.body_sha256)continue;
  // Exact stored bytes already establish the match. Only a divergent
  // candidate needs the decision proof or the host-message digest.
  if(source.reply_raw!==message.text){
   const messageHash=hash(message.text);
   const reviewed=Object.values(decisions??{}).some(decision=>decision.active!==false&&decision.uid===message.id&&decision.sourceHash===messageHash&&
   typeof decision.reply==='string'&&(decision.reply===source.reply_raw||hash(decision.reply)===source.host_message_sha256));
   if(source.host_message_sha256!==messageHash&&!reviewed)continue;
  }
  const storyTime=state.tables.M_WORLD_TIME?.[value(row,'story_time')]?.values??{},range=state.tables.M_TIME_RANGES?.[value(row,'time_span')]?.values??{};
  const timeText=value(row,'time_original_text')??storyTime.original_text??'',domain=value(row,'timeline_domain')??'',code=codes.get(id)??'';
  const triggers=triggerText(state,id,row);
  const timelineText=[domain,timeText,value(row,'spine_digest'),...triggers].filter(Boolean).join('\n').normalize('NFKC').toLowerCase();
  const triggered=triggers.some(text=>normalized.includes(text.trim().normalize('NFKC').toLowerCase()))||[domain,timeText].some(text=>text&&normalized.includes(String(text).normalize('NFKC').toLowerCase()));
  const fragments=(source.fragments??[]).filter(f=>evidence.paragraphs?.includes(f.paragraph_id));
  for(const fragment of fragments){
   const raw=fragment.raw_block,searchable=raw.normalize('NFKC').toLowerCase();
   rank??=createRecallRanker(state,scope,meta,normalized,globalState);
   const score=rank(searchable+'\n'+timelineText,triggered);
   if(!score)continue;
   if(hash(source.body_raw)!==source.body_sha256||hash(raw)!==fragment.sha256||
      source.body_raw.slice(fragment.source_start,fragment.source_end)!==raw)
    fail('SOURCE_INTEGRITY','已归档召回段落与原文校验不一致',{source_key:evidence.source_key,paragraph:fragment.paragraph_id});
   const key=message.id+'#'+fragment.paragraph_id;
   if((candidates.get(key)?.rank.score??-1)>=score.score)continue;
   candidates.set(key,{rank:score,floor:message.floor,number:fragment.chunk_index,raw,code,timeText,domain,turn:range.start_turn??null});
  }
 }
 const picked=[...candidates.values()].sort((a,b)=>b.rank.score-a.rank.score||(b.turn??-1)-(a.turn??-1)||b.floor-a.floor||a.number-b.number).slice(0,3);
 if(trace){
  trace.candidates=candidates.size;
  trace.picked=picked.map(({floor,number,rank})=>({floor,number,...rank}));
 }
 if(!picked.length)return '';
 return memoryMarkers.passages+'\n'+recallGuide+'\n'+picked.map(f=>'e'+f.code+(f.domain?'〈'+f.domain+'〉':'')+(f.timeText?'['+f.timeText+']':'')+' 第 '+f.floor+' 层 P'+f.number+'\n'+quotedHistory(f.raw.replace(/^\s*\d+[ \t]+/u,'').trim())).join('\n\n');
}
