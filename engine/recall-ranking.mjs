import {characterCoordinates,coordinateMatch,createTagRegistry} from './tag-system.mjs';
import {narrativeRoster,materialKnown} from './narrative-material.mjs';
import {matrixFieldVisible,matrixRecordVisible} from './prompt-boundary.mjs';

// Local, sparse text vectors. One concept + another independent term can
// bridge wording changes. Names, preference tags and coordinates alone can't.
const concepts=[
 ['敲','叩','轻扣','轻击'],['杯沿','杯口','杯缘'],['门口','门前','门边'],['码头','港口','船埠'],
 ['离别','分别','告别','道别'],['重逢','再会','重聚'],['约定','承诺','诺言'],['失约','爽约','食言'],
 ['信件','书信','来信'],['雨伞','纸伞','撑伞'],['送行','送别'],['返航','归航'],['归来','回来','回去'],
 ['争吵','争执','吵架'],['和好','和解','冰释前嫌'],['道歉','赔罪','认错'],['默契','心照不宣','不约而同']
];
const normalize=text=>String(text??'').normalize('NFKC').toLowerCase();
const common=new Set('一个 这个 那个 什么 怎么 他们 我们 你们 自己 还是 没有 然后 时候 只是 已经 那些 这样 一下 起来 下去 不是 这里 那里 她的 他的 你的 我的'.split(' '));
function vector(text){
 const terms=new Map();
 for(const word of text.match(/\p{Script=Han}{2,}|[a-z0-9_-]{3,}/gu)??[]){
  if(/^[a-z0-9_-]/.test(word)){terms.set(word,1.5);continue;}
  for(let i=1;i<word.length;i++){
   const term=word.slice(i-1,i+1);if(!common.has(term))terms.set(term,1);
  }
 }
 for(const group of concepts)if(group.some(word=>text.includes(word)))terms.set(':'+group[0],2);
 return terms;
}
function cosine(a,b){
 let x=0,y=0,dot=0,shared=0,anchor=false;
 for(const [k,v]of a){
  x+=v*v;
  if(!b.has(k))continue;
  dot+=v*b.get(k);shared++;if(k.startsWith(':'))anchor=true;
 }
 for(const v of b.values())y+=v*v;
 return {similarity:dot?dot/Math.sqrt(x*y):0,shared,anchor};
}
const builtins=createTagRegistry();
const signals=[...builtins.tags.values()].filter(t=>t.trigger?.center&&['dynamic','persona'].includes(t.category));
function mentions(text,tag){
 return [tag.label,...(tag.aliases??[])].some(term=>{
  if(term?.length<2)return false;
  const index=text.indexOf(normalize(term));
  return index>=0&&!/(?:不|别|没有|并非|不是|拒绝|禁止|避免|不想|不要)$/u.test(text.slice(Math.max(index-3,0),index));
 });
}
function approved(state,globalState){
 const users=new Map();
 for(const [layer,source]of [['global',globalState],['story',state]]){
  const targets=new Set(Object.values(source?.tables?.T_PREF_SCOPE_TARGETS??{}).map(r=>r.values?.pref_ref).filter(Boolean));
  for(const [id,row]of Object.entries(source?.tables?.T_PREF_SCOPES??{})){
   users.delete(id);
   const v=row.values,tag=builtins.tags.get(v.tag_id);
   if(!tag||tag.status==='disabled'||tag.trigger?.condition_ref||v.enabled!==true||!['confirmed','用户明确'].includes(v.confirmation_state)
    ||v.contrib_id!=='tisya.preference-editor/1'||(v.owner_type??'user')!=='user'||(v.scope_type??layer)!==layer||v.subject_ref
    ||targets.has(id)||targets.has(v.pref_id)||v.applicable_context||v.exceptions||v.expiry_handling||v.activation_mode||v.must_ban_boundary)continue;
   const strength=({偏好:1,喜爱:2,必须:3})[v.strength]??Number(v.strength??2);
   if([1,2,3].includes(strength))users.set(id,{tag,strength});
  }
 }
 return [...users.values()];
}
function participants(state,scope,meta,query){
 const visible=(table,id)=>matrixRecordVisible(state,table,id,scope,meta)&&!['L2','L3'].includes(state.tables[table][id].values.lock_level);
 const names=new Map(),counts=new Map(),profiles=[];
 const {people}=narrativeRoster(state,scope,meta);
 const rules=Object.values(state.tables.M_ACCESS_RULES??{}).map(row=>row.values);
 const permitted=(table,id,key)=>{
  const spec=state.schema[table]?.fields?.find(f=>f.key===key),row=state.tables[table]?.[id];
  if(!spec||spec.lock_level||!materialKnown(row,key)||!matrixFieldVisible(spec,row,scope,table,state,id))return false;
  const limits=rules.filter(r=>r.owner_table===table&&r.owner_row_uuid===id&&(!r.owner_field||r.owner_field===key));
  return !limits.length||limits.some(r=>r.audience_kind==='public'&&r.decision==='allow'&&r.value_state==='known')&&
   !limits.some(r=>r.audience_kind==='public'&&(r.decision==='deny'||r.value_state!=='known'));
 };
 for(const [id,person]of people){
  const name=normalize(person.name).trim();
  if(name.length<2||!query.includes(name))continue;
  counts.set(name,(counts.get(name)??0)+1);
  if(person.dossier&&!permitted('T_CHAR_DOSSIER',person.dossier,'name'))continue;
  if(!person.dossier&&!permitted('T_SYS_ENTITIES',id,'name')&&!permitted('T_SYS_ENTITIES',id,'instance_name'))continue;
  names.set(id,name);
 }
 const unique=id=>counts.get(names.get(id))===1?names.get(id):null;
 function coordinates(table,id,base,growth){
  const values=state.tables[table][id].values;
  if(!permitted(table,id,base))return {};
  return characterCoordinates({values:{persona_coordinates_json:values[base],coordinate_growth_json:permitted(table,id,growth)?values[growth]:null}});
 }
 for(const [id,{dossier}]of people){
  const name=unique(id);
  if(name&&dossier&&visible('T_CHAR_DOSSIER',dossier))profiles.push({names:[name],owner:'character',
   coords:coordinates('T_CHAR_DOSSIER',dossier,'persona_coordinates_json','coordinate_growth_json')});
 }
 for(const [id,row]of Object.entries(state.tables.T_DYN_RELATION_AXES??{})){
  const v=row.values;
  if(!visible('T_DYN_RELATION_AXES',id)||!visible('T_DYN_RELATIONS_PACTS',v.relation_ref))continue;
  if(!permitted('T_DYN_RELATION_AXES',id,'relation_ref')||
     !['subject_ref','target_ref'].every(key=>permitted('T_DYN_RELATIONS_PACTS',v.relation_ref,key)))continue;
  const pair=state.tables.T_DYN_RELATIONS_PACTS[v.relation_ref].values;
  const a=unique(pair.subject_ref),b=unique(pair.target_ref);
  if(a&&b&&a!==b)profiles.push({names:[a,b],owner:'relation',
   coords:coordinates('T_DYN_RELATION_AXES',id,'relation_coordinates_json','relation_growth_json')});
 }
 return profiles;
}
function shape(profiles,text){
 let fit=0,axes=[],style='';
 for(const profile of profiles){
  if(!profile.names.every(name=>text.includes(name)))continue;
  for(const tag of signals){
   if(!tag.owners.includes(profile.owner)||!mentions(text,tag))continue;
   const match=coordinateMatch(tag.trigger,profile.coords);
   if(!match.matched||match.score<.5||match.known<2||match.known!==match.total||match.score<=fit)continue;
   fit=match.score;style=tag.label;
   axes=Object.entries(tag.trigger.center).map(([label,center])=>({label,center,value:profile.coords[label]}));
  }
 }
 return {shape:Math.round(20*fit),axes,style};
}
export function createRecallRanker(state,scope,meta,query,globalState){
 const q=vector(query),profiles=participants(state,scope,meta,query),prefs=approved(state,globalState);
 return (text,trigger,exact)=>{
  const {similarity,shared,anchor}=cosine(q,vector(text));
  if(!trigger&&!exact&&(shared<3||similarity<.18||!anchor&&shared<4))return null;
  const semantic=Math.round(70*(trigger?1:exact?Math.max(.55,similarity):similarity));
  const axes=shape(profiles,text);
  let preference=0,tagLabel='';
  for(const {tag,strength}of prefs){
   const weight=Math.round(10*strength/3);
   if(weight>preference&&mentions(text,tag)){preference=weight;tagLabel=tag.label;}
  }
  return {score:semantic+axes.shape+preference,semantic,...axes,preference,tagLabel,kind:trigger?'触发词或时地':exact?'原文重合':'词组相似'};
 };
}
