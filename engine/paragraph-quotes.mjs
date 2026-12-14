import {fail,sha256} from './common.mjs';

// These are field values, never the general "| Pn" evidence attached to a row.
export function quoteField(table){
 return table==='T_DYN_EVENTS'?'exact_dialogues':table==='T_CHAR_DOSSIER'?'current_thought':null;
}
const counts={opened:0,unavailable:0,lastError:null};
export const paragraphQuoteReport=()=>({...counts});
const missing=()=>fail('QUOTE_SOURCE','引用原文不可用，请核对来源回复与版本');

function sourceLine(source,id){
 const n=Number(id.slice(1)),part=source.fragments?.[n-1];
 if(!part||part.paragraph_id!==id||part.chunk_index!==n||Number(part.original_label)!==n)missing();
 const raw=source.body_raw.slice(part.source_start,part.source_end);
 if(raw!==part.raw_block||part.sha256!==sha256(raw))missing();
 return '〔'+id+'〕 '+raw.trim().replace(/^\d+[ \t\u3000]*(?:\r?\n)?/u,'');
}

// Only a displayed, author-visible detail can dereference the field. Do not
// put these strings on a database record, atlas index, export or prompt.
export function displayParagraphQuote(state,scope,table,row,key,value){
 if(scope?.audience!=='author'||!key||quoteField(table)!==key||typeof value!=='string')return value;
 const pointer=row?.metadata?.[key]?.source_pointer;
 if(!pointer?.quote_paragraphs||pointer.quote_paragraphs!==value)return value;
 counts.opened++;
 try{
  if(row.values[key]!==value||!/^P[1-9]\d*(?:、P[1-9]\d*)*$/.test(value))missing();
  const source=state.runtime.sources?.[pointer.source_key],branch=scope.branch_ref??'main';
  if(!source||source.branch!==branch||source.entry_id!==pointer.entry_id||source.revision!==pointer.revision||
     pointer.source_key!==branch+'/'+source.entry_id+'@'+source.revision||
     typeof source.body_raw!=='string'||source.body_sha256!==pointer.body_sha256||sha256(source.body_raw)!==pointer.body_sha256)missing();
  const text=value.split('、').map(id=>sourceLine(source,id)).join('\n\n');
  counts.lastError=null;
  return text;
 }catch{
  counts.unavailable++;counts.lastError='QUOTE_SOURCE';
  return value+'（来源已变化或不可用）';
 }
}

export function quotePointer(table,key,value){
 return quoteField(table)===key&&typeof value==='string'&&/^P[1-9]\d*(?:、P[1-9]\d*)*$/.test(value)
  ?{quote_paragraphs:value,paragraph_reference:value}:{};
}
function blockOf(part){
 const m=/^【([^】\r\n]+)】([\s\S]*)$/u.exec(part.chunk_text);
 if(!m)return {kind:'body',role:'',text:part.chunk_text};
 const [kind,who='']=m[1].split('@')[0].split('/');
 return {kind:kind.trim(),role:who.split('#')[0].trim(),text:m[2].trim()};
}
const namedHeart=b=>['心声','heart'].includes(b.kind);
const person=name=>String(name??'').trim().normalize('NFKC');
function lastThought(fragments,name){
 for(let i=fragments.length-1;i>=0;i--){
  const part=fragments[i];if(!part.chunk_text.startsWith('【'))continue;
  const b=blockOf(part);
  if(namedHeart(b)&&b.role&&person(b.role)===person(name))return {part,b};
 }
}
const bad=()=>fail('QUOTE_PARAGRAPH','段号须指向本轮正文中可辨认的原段');
export function quoteValue(table,key,raw,parsed,name){
 if(quoteField(table)!==key||typeof raw!=='string'||!Array.isArray(parsed?.fragments))return raw;
 const fragments=parsed.fragments,thought=key==='current_thought';
 const text=raw.trim().normalize('NFKC');
 let ids;
 const parts=text.split(/[、,;]/).map(part=>part.trim());
 const refs=parts.map(part=>/^(?:P(\d+)|〔P(\d+)〕|【P(\d+)】|\[P(\d+)\]|\(P(\d+)\))$/i.exec(part));
 if(refs.some(Boolean)){
  if(!refs.every(Boolean))bad();
  ids=refs.map(ref=>Number(ref.slice(1).find(Boolean)));
 }else if(parts.some(part=>/^[〔【\[(]?P\s*\d/i.test(part)))bad();
 else if(thought){
  // A verbatim copy of this person's last thought is unambiguous.
  const last=lastThought(fragments,name);if(!last||!last.b.text||last.b.text!==raw.trim())return raw;
  ids=[last.part.chunk_index];
 }else{
  // A repeated literal is safe to collapse only if every quote matches its
  // own numbered source. Do not recast existing free-text records on read.
  const matches=[...raw.matchAll(/(?:^|[；;])\s*([^：:「」；;]+)[：:]\s*(?:「([^」]+)」\s*)?〔[Pp](\d+)〕\s*(?=[；;]|$)/g)];
  if(!matches.length||matches.map(m=>m[0]).join('')!==raw)return raw;
  ids=matches.map(m=>Number(m[3]));
  for(const [i,id]of ids.entries()){
   const part=fragments[id-1];if(!part)bad();
   const b=blockOf(part);
   if(matches[i][2]&&!b.text.includes(matches[i][2]))return raw;
   if(b.role&&person(b.role)!==person(matches[i][1].split('→')[0]))fail('QUOTE_SPEAKER','对白署名和来源段不一致');
  }
 }
 if(!ids.length||thought&&ids.length!==1)bad();
 for(const n of ids){
  const part=fragments[n-1];
  if(!part||part.paragraph_id!=='P'+n||Number(part.original_label)!==n||part.chunk_index!==n)bad();
  const b=blockOf(part);if(!b.text)bad();
  if(thought){
   if(!namedHeart(b)||!b.role||person(b.role)!==person(name)||lastThought(fragments,name)?.part!==part)
    fail('QUOTE_THOUGHT','当前心声须引用本人本轮最后一个署名心声段');
  }else if(!['对白','dialogue','正文','body'].includes(b.kind))
   fail('QUOTE_DIALOGUE','关键原话只能引用对白或含有台词的正文段');
 }
 return [...new Set(ids)].map(n=>'P'+n).join('、');
}
