// The active route stays in X_RECORD_ROUTES. The journal lives in the same
// CAS envelope. Only superseded definitions need an archived copy. Message
// text and live cell values must never be appended to this journal.
import {createSha256,digest,fail,stable} from './common.mjs';

const requireVersion=ok=>{if(!ok)fail('MACRO_HISTORY','无法核实所选的配置版本。');};
const empty=()=>({entries:[],programs:{}});
export function addEdition(prior,current,program,revision,messages){
 const {entries,programs}=prior??empty();
 const key=digest(program),count=messages.length,signature=digest(messages);
 const last=entries.at(-1);
 if(last){
  requireVersion(current&&digest(current)===last.key&&last.revision<revision);
  if(last.key===key&&last.count===count&&last.signature===signature)return prior;
 }
 const stored={...programs};
 if(last&&last.key!==key)stored[last.key]=current;
 delete stored[key];
 return {entries:[...entries,{revision,key,count,signature}],programs:stored};
}

export function editionProgram(history,current,revision){
 const entry=history?.entries.find(e=>e.revision===revision);
 requireVersion(entry&&Number.isSafeInteger(revision)&&revision>0);
 const program=entry.key===history.entries.at(-1).key?current:history.programs[entry.key];
 requireVersion(program&&digest(program)===entry.key);
 return program;
}

// Fork only definitions whose entire message prefix still matches. Hash
// each source message once, including when many edits share one anchor.
export function prefixEditions(history,current,messages,{viewOnly=false}={}){
 if(!history?.entries.length)return null;
 const latest=history.entries.at(-1);
 requireVersion(current&&digest(current)===latest.key);
 if(viewOnly&&latest.count<=messages.length&&digest(messages.slice(0,latest.count))===latest.signature)
  return {program:current,revision:latest.revision};
 const counts=new Set(history.entries.map(e=>e.count).filter(n=>n<=messages.length));
 const stamps=new Map(),hash=createSha256().update('[');
 for(let i=0;i<=messages.length&&counts.size;i++){
  if(counts.delete(i))stamps.set(i,hash.digest(']'));
  if(i<messages.length&&counts.size)hash.update((i?',':'')+stable(messages[i]));
 }
 const entries=history.entries.filter(e=>stamps.has(e.count)&&stamps.get(e.count)===e.signature);
 const last=entries.at(-1);
 if(!last)return null;
 const program=editionProgram(history,current,last.revision),programs={};
 if(viewOnly)return {program,revision:last.revision};
 const active=latest.key;
 for(const {key} of entries){
  if(key===last.key||Object.hasOwn(programs,key))continue;
  const value=key===active?current:history.programs[key];
  requireVersion(value&&digest(value)===key);
  programs[key]=value;
 }
 return {program,history:{entries,programs}};
}
