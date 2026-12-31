import {cosine} from './condition-engine.mjs';
import {characterCoordinates,createTagRegistry} from './tag-system.mjs';
import {narrativeRoster,materialKnown} from './narrative-material.mjs';
import {matrixFieldVisible,matrixRecordVisible} from './prompt-boundary.mjs';
import {readablePreferences} from './archive-reader.mjs';

// Local, sparse text vectors. One concept + another independent term can
// bridge wording changes. Names, preference tags and coordinates alone can't.
const words=text=>(text.normalize('NFKC').toLowerCase().match(/[a-z0-9][a-z0-9_-]{3,}|[\p{Script=Han}]{4,}/gu)??[]);
const han=/^[\p{Script=Han}]+$/u;
function queryTerms(query){
 const found=new Set();
 for(const word of words(query)){
  if(!han.test(word)){found.add(word);continue;}
  for(let i=0;i<=word.length-4;i++)found.add(word.slice(i,i+4));
 }
 return [...found];
}
const concepts=[
 ['敲','叩','轻扣','轻击'],['杯沿','杯口','杯缘'],['门口','门前','门边'],['码头','港口','船埠'],
 ['离别','分别','告别','道别'],['重逢','再会','重聚'],['约定','承诺','诺言'],['失约','爽约','食言'],
 ['信件','书信','来信'],['雨伞','纸伞','撑伞'],['送行','送别'],['返航','归航'],['归来','回来','回去'],
 ['早饭','早餐','早点摊'],['小时候','儿时','童年','年幼'],['嫌弃','挑食','挑剔'],['打趣','玩笑','戏谑','调侃','揶揄'],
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
const builtins=createTagRegistry();
// Bookkeeping IDs resolve in input rows. They are not narrative cues.
const tagTerms=new Map();
const signals=[...builtins.tags.values()].filter(t=>t.trigger?.center&&['dynamic','persona'].includes(t.category)
 &&builtins.space.profile(t.id)?.ids.length>=2);
function mentions(text,tag){
 if(!tagTerms.has(tag.id))tagTerms.set(tag.id,[tag.label,...(tag.aliases??[])]
  .filter(term=>term?.length>=2&&!/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+$/.test(term)).map(normalize));
 return tagTerms.get(tag.id).some(term=>{
  const index=text.indexOf(term);
  return index>=0&&!/(?:不|别|没有|并非|不是|拒绝|禁止|避免|不想|不要)$/u.test(text.slice(Math.max(index-3,0),index));
 });
}
function approved(state,globalState,scope){
 const users=new Map();
 for(const [layer,source]of [['global',globalState],['story',state]]){
  const rows=readablePreferences(source,{scope:layer==='story'?scope:undefined});
  const targets=new Set(Object.values(source?.tables?.T_PREF_SCOPE_TARGETS??{}).map(r=>r.values?.pref_ref).filter(Boolean));
  for(const [id,row]of Object.entries(rows)){
   // Even a hidden local override must mask the editor's global copy.
   users.delete(id);
   const v=row.values;
   if(v.enabled!==true||!['confirmed','用户明确'].includes(v.confirmation_state)
    ||v.contrib_id!=='tisya.preference-editor/1'||(v.owner_type??'user')!=='user'||(v.scope_type??layer)!==layer||v.subject_ref
    ||targets.has(id)||targets.has(v.pref_id)
    ||v.applicable_context||v.exceptions||v.expiry_handling||v.activation_mode||v.must_ban_boundary)continue;
   const tag=builtins.tags.get(builtins.space.resolveTag(v.tag_id));
   if(!tag||tag.trigger?.condition_ref)continue;
   const strength=({禁止:0,偏好:1,喜爱:2,必须:3})[v.strength]??Number(v.strength??2);
   if([0,1,2,3].includes(strength))users.set(id,{tag,strength,layer});
  }
 }
 const canonical=new Map();
 for(const row of users.values()){
  const old=canonical.get(row.tag.id);
  // Story rows follow global rows. Within a scope an explicit zero wins,
  // otherwise only the strongest confirmed preference can affect the score.
  if(!old||row.layer!==old.layer||old.strength>0&&(row.strength===0||row.strength>old.strength))canonical.set(row.tag.id,row);
 }
 return [...canonical.values()].filter(row=>row.strength>0);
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
  if(name.length<2)continue;
  counts.set(name,(counts.get(name)??0)+1);
  if(person.dossier&&!permitted('T_CHAR_DOSSIER',person.dossier,'name'))continue;
  if(!person.dossier&&!permitted('T_SYS_ENTITIES',id,'name')&&!permitted('T_SYS_ENTITIES',id,'instance_name'))continue;
  names.set(id,name);
 }
 const unique=id=>counts.get(names.get(id))===1&&query.includes(names.get(id))?names.get(id):null;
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
 return {profiles,names:[...new Set(names.values())].sort((a,b)=>b.length-a.length)};
}

// Require two independent, local cues from the named character. This only
// reranks eligible passages. It never creates a tag, a fact or a preference.
const behaviorCues=new Map([
 ['persona.playful',[/玩味|促狭|狡黠|忍笑|憋笑|坏笑/u,/打趣|戏谑|揶揄|调侃|逗弄/u]],
 ['dynamic.cold_control',[/不动声色|面无表情|冷淡|平静地/u,/打断|截住话头|下令|接管/u]],
 ['dynamic.direct',[/直视|迎上|径直走向/u,/直言|表白|坦白|直截了当/u]]
]);
function acted(profile,text,tag,names){
 const cues=behaviorCues.get(tag.id);
 if(!cues||profile.owner!=='character')return false;
 const [name]=profile.names;
 for(const part of text.split(name).slice(1)){
  let clause=part.slice(0,44).split(/[。！？；：“”\n]/u,1)[0];
  for(const other of names){
   const index=clause.indexOf(other);
   if(index>=0)clause=clause.slice(0,index);
  }
  if(/(?:没|并非|不再|不是|从未|毫无|别|未曾|不要|拒绝|避免)/u.test(clause))continue;
  if(cues.every(cue=>cue.test(clause)))return true;
 }
 return false;
}
function shape(profiles,text,names){
 let fit=0,axes=[],style='';
 for(const profile of profiles){
  if(!profile.names.every(name=>text.includes(name)))continue;
  for(const tag of signals){
   if(!tag.owners.includes(profile.owner)||!mentions(text,tag)&&!acted(profile,text,tag,names))continue;
   const rule=builtins.space.profile(tag.id);
   const score=rule.score(profile.values);
   if(score==null||score<50||score/100<=fit)continue;
   fit=score/100;style=tag.label;
   axes=Object.entries(tag.trigger.center).map(([key,center])=>({label:builtins.space.poleLabel(key),center,
    value:profile.values[builtins.space.resolvePole(key)]}));
  }
 }
 return {shape:Math.round(20*fit),axes,style};
}
export function createRecallRanker(state,scope,meta,query,globalState){
 const {profiles,names}=participants(state,scope,meta,query),prefs=approved(state,globalState,scope);
 // Convert only the authorized, already filtered coordinates once per
 // participant. No tag can supply the evidence needed to enter the ranking.
 for(const p of profiles)p.values=Object.fromEntries(Object.entries(p.coords)
  .flatMap(([label,n])=>{const id=builtins.space.resolvePole(label);return id?[[id,n]]:[];}));
 // Keep names for attribution but remove them before building either query.
 // A four-character name otherwise always satisfies the exact phrase gate.
 let content=query;
 for(const name of names)if(content.includes(name))content=content.replaceAll(name,' ');
 const terms=queryTerms(content),queries=[vector(content)];
 // A short spoken question can be surrounded by unrelated stage directions.
 // Never relax the evidence threshold; also check bounded sentence vectors.
 const parts=content.split(/[。！？!?「」“”\n]/u).map(x=>x.trim()).filter(Boolean);
 if(parts.length>1)for(const part of parts.slice(-6))if(part.length>=4)queries.push(vector(part));
 return (text,trigger)=>{
  const exact=terms.some(term=>text.includes(term));
  const passage=vector(text);
  let best=0;
  for(const q of queries){
   const {similarity,shared,anchors}=cosine(q,passage);
   if(similarity>=.18&&(anchors>=2||anchors===1&&shared>=3||shared>=4))best=Math.max(best,similarity);
  }
  if(!trigger&&!exact&&!best)return null;
  const similarity=best;
  const semantic=Math.round(70*(trigger?1:exact?Math.max(.55,similarity):similarity));
  const axes=shape(profiles,text,names);
  let preference=0,tagLabel='';
  for(const {tag,strength}of prefs){
   const weight=Math.round(10*strength/3);
   if(weight>preference&&mentions(text,tag)){preference=weight;tagLabel=tag.label;}
  }
  return {score:semantic+axes.shape+preference,semantic,...axes,preference,tagLabel,kind:trigger?'触发词或时地':exact?'原文重合':'词组相似'};
 };
}
