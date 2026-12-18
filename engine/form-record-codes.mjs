// The index belongs to the Matrix state, so commits, inverse patches and
// workspace backups move it together with the records. Removed numbers stay
// reserved, including across a later import of the same canonical identity.
import {isFieldHistoryRecord} from './field-history.mjs';
import {modelTableAllowed} from './prompt-boundary.mjs';

const prefixes = new Map(Object.entries({
 T_CHAR_DOSSIER:'Ch', T_SYS_ENTITIES:'En', T_STATIC_ITEMS_SKILLS:'It',
 T_STATIC_WORLDS:'Wo', T_STATIC_PLACES:'Pl', T_STATIC_ORGANIZATIONS:'Or',
 T_STATIC_FACTS:'Fa', T_DYN_CLUES:'Cl', T_DYN_COGNITION:'Co',
 T_DYN_SCENE_SPACE:'Sc', T_DYN_SCENE_PARTICIPANTS:'Sp',
 T_DYN_ENTITY_STATE:'St', T_DYN_TASKS:'Ta', T_DYN_RELATIONS_PACTS:'Re',
 T_DYN_HOLDINGS_INVENTORY:'Ho', M_UNITS:'Un', M_QUANTITIES:'Qt'
}));
const reserved = new Set(['e', ...prefixes.values()].map(p=>p.toLowerCase()));
function suffix(n){
 let result='';
 while(n>0){n--;result=String.fromCharCode(97+n%26)+result;n=Math.floor(n/26);}
 return result;
}
function availablePrefix(table,used){
 const words=table.replace(/^(?:T_(?:STATIC|DYN|CHAR|PROP|SYS|PREF)_|[MX]_)/,'').match(/[a-z]+/ig)??[];
 const base=(words.length>1?words.map(word=>word[0]).join('').slice(0,4):words[0]?.slice(0,3))||'Fm';
 const stem=base[0].toUpperCase()+base.slice(1).toLowerCase();
 let i=0,prefix=stem;
 while(reserved.has(prefix.toLowerCase())||used.has(prefix.toLowerCase()))prefix=stem+suffix(++i);
 return prefix;
}
function assign(index,table,id){
 const key='$'+table, row='$'+id;
 let group=index[key];
 if(!group){
  const prefix=prefixes.get(table)??availablePrefix(table,new Set(Object.values(index).map(item=>item.prefix.toLowerCase())));
  group=index[key]={prefix,last:0,rows:{}};
 }
 if(!Object.hasOwn(group.rows,row))group.rows[row]=++group.last;
}
const eligible=(state,table)=>table!=='T_DYN_EVENTS'&&modelTableAllowed(table,state.schema?.[table]);
export function formNumberIndex(state){
 return state.runtime?.form_numbers??{};
}
export function registerFormNumber(state,table,id){
 if(!eligible(state,table))return;
 const index=state.runtime.form_numbers??={};
 assign(index,table,id);
}
export function recordFormCode(index,table,id,eventCode){
 if(table==='T_DYN_EVENTS')return eventCode?'e'+String(eventCode).replace(/^e(?=\d)/i,''):null;
 const group=index['$'+table],number=group?.rows['$'+id];
 return number?group.prefix+String(number).padStart(2,'0'):null;
}

// Counting must not clone large archives, reserve numbers or expose record IDs.
export function missingFormNumbers(state){
 if(!state?.tables||!state.runtime)return null;
 const index=formNumberIndex(state);
 let missing=0;
 for(const [table,records] of Object.entries(state.tables)){
  if(table!=='T_DYN_EVENTS'&&!eligible(state,table))continue;
  const numbers=index['$'+table]?.rows;
  for(const [id,row] of Object.entries(records??{})){
   if(table==='T_DYN_EVENTS'){
    if(!String(row?.values?.short_code??'').trim())missing++;
   }else if(!numbers?.['$'+id]&&!row?.metadata?.phone_projection&&!isFieldHistoryRecord(table,row))missing++;
  }
 }
 return missing;
}

// Derive new-group IDs from the complete schema, independent of the selected
// forms, the order records were created or which records are visible here.
// Never reserve a persisted number while preparing a prompt.
export function formTableIds(state,task='main'){
 const used=new Set(),ids=new Map(),extra=[];
 function register(table){
  const id=table==='T_DYN_EVENTS'?'e':(prefixes.get(table)??availablePrefix(table,used)).toLowerCase();
  ids.set(table,id);used.add(id);
 }
 // Registration-only tables cannot displace a short ID in a story prompt.
 for(const table of Object.keys(state.schema).sort()){
  if(!modelTableAllowed(table,state.schema[table],task))continue;
  if(task==='registration'&&!eligible(state,table))extra.push(table);
  else register(table);
 }
 for(const table of extra)register(table);
 return ids;
}
