// Local speech only. Literal pronunciations never change the transcript or a model payload.
import {problem} from './synthesis-net.mjs';

export function readings(raw){
 if(!raw)return [];
 const rows=raw.split(/\r?\n/).filter(line=>line.trim());
 if(rows.length>48)throw problem('MEDIA_DICTIONARY');
 const seen=new Set();
 return rows.map(line=>{
  const pair=line.split(/[=＝]/u).map(s=>s.trim());
  if(pair.length!==2||seen.has(pair[0])||pair.some(s=>!s||s.length>48||/[[\]<>]/u.test(s)))throw problem('MEDIA_DICTIONARY');
  seen.add(pair[0]);return pair;
 }).sort(([a],[b])=>b.length-a.length);
}

export function readAs(text,dictionary){
 const pairs=readings(dictionary);
 if(!pairs.length)return text;
 let out='';
 for(let i=0;i<text.length;){
  const rule=pairs.find(([word])=>text.startsWith(word,i));
  if(!rule){out+=text[i++];continue;}
  out+=rule[1];i+=rule[0].length;
  if(out.length>1800)throw problem('MEDIA_INPUT');
 }
 if(out.length>1800)throw problem('MEDIA_INPUT');
 return out;
}

// No extra row for casting. A pool consists of voices selected by the current
// filter. Confirmed assignments become ordinary fixed character bindings.
export function voiceAssignments(actors,voices,random=Math.random){
 const unique=[...new Map(voices.map(v=>[v.id,v])).values()];
 if(!unique.length)return [];
 let bag=[];
 return actors.map(target=>{
  if(!bag.length)bag=[...unique];
  const [voice]=bag.splice(Math.floor(random()*bag.length),1);
  return {target,voice};
 });
}
