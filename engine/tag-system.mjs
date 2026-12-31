import {builtinCatalog as BUILTIN,builtinSpace,createTagSpace,publicTagDefinition,resolveReadings,tagForOwner} from './tag-space.mjs';
import {fail} from './common.mjs';
import {readerAccess} from './archive-reader.mjs';
import {matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs';
const builtinIds=new Set(BUILTIN.tags.map(t=>t.id));
const groupKey=(tag,owner)=>JSON.stringify([owner,tag.slot||tag.id,tag.trajectory.group]);
const RESOURCE_TYPES=['corpora','techniques','chains'];
const OWNER_TYPES=new Set(['world','character','relation','user','story']);
const SCOPE_TYPES=new Set(['global','story','character','pair','scene']);
const TIERS=new Set(['full','brief','coordinate_only']);
const number=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,v)):null;
const parse=(v,fallback={})=>{if(v&&typeof v==='object')return v;try{return JSON.parse(v||'')??fallback;}catch{return fallback;}};
const text=v=>typeof v==='string'?v.trim():'';
const renderText=v=>typeof v==='string'?v:Array.isArray(v)?v.map(renderText).join('\n'):v&&typeof v==='object'?Object.entries(v).map(([k,x])=>k+'：'+renderText(x)).join('\n'):String(v??'');
export const preferenceStrength=v=>typeof v==='string'?({禁止:0,偏好:1,喜爱:2,必须:3}[v]??(/^[0-3]$/.test(v)?Number(v):2)):Math.min(3,Math.max(0,Number(v??2)||0));
export function validateExtensionPack(pack,{allowDisabled=false,registry=null}={}){
 const errors=[];if(!pack||typeof pack!=='object')return ['扩展包必须是对象'];
 const m=pack.manifest??{};for(const k of ['package','name','version','schema_version','namespace'])if(m[k]==null||m[k]==='')errors.push('manifest.'+k+' 缺失');
 for(const type of ['poles','axes',...RESOURCE_TYPES,'tags'])if(!Array.isArray(pack[type]))errors.push(type+' 必须是数组');
 if(errors.length)return errors;
 if(pack.dimensions!==undefined&&!Array.isArray(pack.dimensions))return ['维度声明需要列表'];
 if(pack.graphs!==undefined&&!Array.isArray(pack.graphs))return ['标签图声明需要列表'];
 const all=['poles','axes',...RESOURCE_TYPES,'tags'].flatMap(t=>pack[t]),ids=new Set();
 for(const x of all){if(!x?.id)errors.push('资源缺少 id');else if(ids.has(x.id))errors.push('重复 ID：'+x.id);else ids.add(x.id);}
 const resources=new Set([...RESOURCE_TYPES.flatMap(t=>pack[t].map(x=>x.id)),...RESOURCE_TYPES.flatMap(t=>[...(registry?.[t]?.keys()??[])])]);
 const poles=new Set([...pack.poles.map(x=>x.id),...(registry?.poles?.keys()??BUILTIN.poles.map(p=>p.id))]);
 for(const a of pack.axes)for(const id of [...(a.poles??[]),a.x?.negative,a.x?.positive,a.y?.negative,a.y?.positive].filter(Boolean))if(!poles.has(id))errors.push(a.id+' 引用不存在的极点 '+id);
 for(const t of pack.tags){if(!t.label)errors.push(t.id+' 缺少名称');if(t.trigger?.condition_ref!=null&&(typeof t.trigger.condition_ref!=='string'||!t.trigger.condition_ref.trim()))errors.push(t.id+' 条件引用无效');for(const o of t.owners??[])if(!OWNER_TYPES.has(o))errors.push(t.id+' 归属无效');for(const s of t.scopes??[])if(!SCOPE_TYPES.has(s))errors.push(t.id+' 作用域无效');for(const type of RESOURCE_TYPES)for(const id of t.resources?.[type]??[])if(!resources.has(id))errors.push(t.id+' 引用不存在的资源 '+id);}
 return errors;
}
export function createTagRegistry(packs=[]){
 const dimensions=[],graphs=new Map();
 const registry={poles:new Map(),axes:new Map(),corpora:new Map(),techniques:new Map(),chains:new Map(),tags:new Map(),packs:[]};
 function add(pack){
  if(pack.dimensions)dimensions.push(...pack.dimensions);
  for(const graph of pack.graphs??[]){
   if(!text(graph?.id)||graphs.has(graph.id))fail('TAG_GRAPH','标签图 ID 缺失或重复');
   graphs.set(graph.id,graph);
  }
  const overlay=pack.manifest?.merge_mode==='overlay';
  for(const type of ['poles','axes',...RESOURCE_TYPES,'tags'])for(const row of pack[type]??[]){
   const prev=registry[type].get(row.id);
   if(!overlay&&prev)throw Error('重复标签资源 ID：'+row.id);
   let next=row;
   if(prev&&type==='tags'){
    // Renaming a concept must never free its old names for another owner.
    const aliases=[...new Set([prev.label,...(prev.aliases??[]),...(row.aliases??[])])].filter(k=>k!==row.label);
    next={...row,aliases};
   }
   if(type==='tags'&&(next.facets||prev?.facets)&&pack!==BUILTIN){
    // Preserve only registered views on overlay. A view cannot redirect
    // membership, revive a hidden root or supply its own condition result.
    const {facets,...base}=next;
    next=prev?.facets?{...base,facets:prev.facets}:base;
   }
   registry[type].set(row.id,next);
  }
  registry.packs.push(pack.manifest);
 }
 add(BUILTIN);for(const pack of packs){if(pack?.enabled!==true)continue;const errors=validateExtensionPack(pack,{registry:pack.manifest?.merge_mode==='overlay'?registry:null});if(errors.length)throw Error(errors.join('\n'));add(pack);}
 const space=registry.packs.length===1?builtinSpace:createTagSpace({...registry,dimensions,graphs:[...graphs.values()]});
 const groups=new Map();
 for(const root of registry.tags.values())if(root.trajectory?.group&&publicTagDefinition(root)&&!space.isDerived(root.id)){
  for(const owner of ['character','relation']){
   if(!root.owners?.includes(owner))continue;
   const tag=tagForOwner(root,owner);
   if(!tag.trajectory?.group||tag.trajectory.auto!==true||!publicTagDefinition(tag))continue;
   const key=groupKey(tag,owner);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(tag);
  }
 }
 Object.defineProperties(registry,{
  space:{value:space},dimensions:{value:space.dimensions},profiles:{get:()=>space.profiles},
  trajectoryPeers:{value:(tag,owner)=>groups.get(groupKey(tag,owner))??[]}
 });
 return registry;
}
export function characterCoordinates(row,{readingOffset={},space=builtinSpace}={}){
 return space.coordinates(parse(row?.values?.persona_coordinates_json),parse(row?.values?.coordinate_growth_json),readingOffset);
}
export function coordinateMatch(trigger,coordinates,space=builtinSpace){
 if(!trigger?.center)return {matched:false,score:0,known:0,total:0};
 const center=trigger.center,radius=trigger.radius??{},weights=trigger.weights??{},keys=Object.keys(center);let sum=0,weight=0,known=0;
 for(const k of keys){const value=number(coordinates[space.poleLabel(k)??k]??coordinates[k]);if(value==null)continue;known++;const r=Math.max(1,Number(radius[k])||25),w=Number(weights[k])||1,d=Math.abs(value-(Number(center[k])||0));if(d>r)return {matched:false,score:0,known,total:keys.length};sum+=(1-d/r)*w;weight+=w;}
 const min=Math.max(1,Number(trigger.min_known_axes)||keys.length),score=weight?sum/weight:0;
 return {matched:known>=min&&score>=.25,score,known,total:keys.length,confidence:keys.length?known/keys.length:0};
}
function preferenceRows(state,globalRows={}){
 const local=state?.tables?.T_PREF_SCOPES??{};
 // The editor's copy of a story row cannot re-enable hidden local data.
 return [...Object.values(globalRows??{}).filter(v=>!v.id||!Object.hasOwn(local,v.id)),...Object.values(local).map(r=>r.values)]
  .filter(v=>v.enabled!==false&&!['pending','用户确认候选'].includes(v.confirmation_state));
}
function tagPreferenceRows(state,globalRows={}){
 return preferenceRows(state,globalRows).filter(v=>(v.group??'USER')==='USER'&&text(v.tag_id));
}
export function preferenceExtensionPacks(state,globalRows={}){
 const rows=preferenceRows(state,globalRows),packs=[];
 for(const value of rows){
  if(value.owner_type==='extension_pack'){const pack=parse(value.tag_config_json);if(pack.manifest)packs.push({...pack,enabled:true});continue;}
  if(value.owner_type!=='workshop_pack')continue;const stored=parse(value.tag_config_json),pack=stored.pack;if(pack?.format!=='tisya.workshop-pack/1')continue;
  for(const contribution of pack.contributions??[])if(contribution.point==='tag.pack'&&contribution.data?.pack_ref?.startsWith('entry:')){const complete=pack.entries?.[contribution.data.pack_ref.slice(6)];if(complete)packs.push({...complete,enabled:true});}
 }
 return packs;
}
export function preferenceProjectionTier(state,globalRows={},fallback='full'){const rows=preferenceRows(state,globalRows).filter(v=>v.owner_type==='projection_setting');return rows.at(-1)?.projection_tier||parse(rows.at(-1)?.tag_config_json).tier||fallback;}
export function tagRegistryFor(state,globalRows,packs){
 const worldPacks=Object.values(state?.tables?.T_STATIC_WORLDS??{}).filter(r=>r.values?.tag_pack_status==='enabled'&&r.values?.tag_pack_json).map(r=>({...parse(r.values.tag_pack_json),enabled:true})),sourcePacks=[...worldPacks,...preferenceExtensionPacks(state,globalRows),...packs],seen=new Set();
 return createTagRegistry(sourcePacks.filter(pack=>{const key=JSON.stringify(pack);if(seen.has(key))return false;seen.add(key);return true;}));
}
function tagConditionPlan(state,globalRows,packs){
 if(!state)return {refs:[],skipped:0};
 state=tagProjectionInput(state);
 const registry=tagRegistryFor(state,globalRows,packs),refs=[];
 for(const tag of registry.tags.values())if(publicTagDefinition(tag)&&tag.trigger?.condition_ref&&!registry.space.isDerived(tag.id))refs.push({bookRef:'tisya.tag',uid:tag.id,ruleRef:tag.trigger.condition_ref});
 if(!refs.length)return {refs,skipped:0};
 // Ask only for candidates in the current projection. Filter in registration
 // order so shared tags keep one lane and their existing draw order.
 const candidates=new Set();
 selectTagSources({state,globalRows,registry,worldId:state.runtime?.scope?.world_ref},candidates);
 const selected=refs.filter(ref=>candidates.has(ref.uid));
 return {refs:selected,skipped:refs.length-selected.length};
}
export function tagConditionReferences(state,globalRows={},packs=[]){
 return tagConditionPlan(state,globalRows,packs).refs;
}
export async function evaluateTagConditions({state,globalRows={},packs=[],service,onError=()=>{},dryRun=false}={}){
 const {refs,skipped}=tagConditionPlan(state,globalRows,packs);
 if(refs.length||skipped)service?.reportTagCandidates?.(refs.length,skipped);
 if(!refs.length)return {};
 try{
  const definitions=await service.describeConditionRules(),versions=new Map(definitions.filter(row=>row.valid).map(row=>[row.id,row.revision]));
  const requests=refs.map(ref=>({...ref,provider:'tisya.conditions/1',ruleVersion:versions.get(ref.ruleRef)}));if(requests.some(ref=>!Number.isSafeInteger(ref.ruleVersion)))throw Error('标签引用的条件规则不存在或不可用');
  const response=await service.evaluateConditionEntries({requestId:'tisya-tag-condition:'+crypto.randomUUID(),entryRefs:requests,trigger:'tisya-tag-projection',dryRun});
  const results=new Map(response.results.map(row=>[String(row.uid),row.state]));return Object.fromEntries(refs.map(ref=>[ref.uid,results.get(ref.uid)??'unknown']));
 }catch(error){onError(error);return Object.fromEntries(refs.map(ref=>[ref.uid,'unknown']));}
}
function canonicalPreferences(state,globalRows,space,worldId){
 const rows=new Map();
 for(const row of tagPreferenceRows(state,globalRows)){
  if(!scopeMatches(row,worldId))continue;
  const id=space.resolveTag(row.tag_id),strength=preferenceStrength(row.strength??row.preference);
  if(!id||space.isDerived(id))continue;
  const owner=row.owner_type||'user',subject=row.subject_ref||'user',scope=row.scope_type||'story';
  const key=JSON.stringify([id,owner,subject,scope]),old=rows.get(key);
  if(!old||old.strength!==0&&(strength===0||strength>old.strength||strength===old.strength&&row.tag_id===id))
   rows.set(key,{id,source:{owner,subject},scope,strength,row});
 }
 return [...rows.values()].filter(v=>v.strength>0);
}
function offsetsFor(preferences){
 const out=new Map();
 for(const {source,row} of preferences){
  if(source.owner!=='user')continue;
  const offsets=parse(row.tag_config_json).reading_offset;
  for(const [k,v] of Object.entries(offsets??{}))out.set(k,(out.get(k)??0)+(Number(v)||0));
 }
 return Object.fromEntries(out);
}
export function readingOffsets(state,globalRows={},space=builtinSpace){
 return offsetsFor(canonicalPreferences(tagProjectionInput(state),globalRows,space,state?.runtime?.scope?.world_ref));
}
function scopeMatches(row,worldId){const scope=row.scope_type||'global';if(scope==='global'||scope==='story')return true;if(scope==='scene')return !worldId||!row.subject_ref||row.subject_ref===worldId;return true;}
const projectionFields={
 T_PREF_SCOPES:['id','group','enabled','confirmation_state','tag_id','owner_type','scope_type','subject_ref','strength','preference','tag_config_json','projection_tier'],
 T_STATIC_WORLDS:['world_tag_ids','tag_pack_json','tag_pack_status'],
 T_CHAR_DOSSIER:['character_tag_ids','persona_coordinates_json','coordinate_growth_json'],
 T_DYN_RELATION_AXES:['relation_tag_ids','relation_coordinates_json','relation_growth_json']
};
// Internal input to preferenceWishSlot. The real Matrix state stays with
// the form engine. Never serialize schema, journal or reply bodies here.
export function tagProjectionInput(state){
 if(!state)return null;
 const tables={},access=readerAccess({state});
 for(const [name,keys] of Object.entries(projectionFields)){
  const rows=state.tables?.[name];
  if(!rows)continue;
  const specs=state.schema?.[name]?.fields;
  const fields=specs&&new Map(specs.map(f=>[f.key,f]));
  const projected=[];
  for(const [id,raw] of Object.entries(rows)){
   const row=access.filter(name,id,raw),preference=name==='T_PREF_SCOPES';
   const allowed=row&&(!fields||matrixRecordVisible(state,name,id,access.scope,access.meta));
   if(!allowed&&!preference)continue;
   const values=allowed?{}:{enabled:false};
   if(allowed)for(const key of keys){
    if(!Object.hasOwn(raw.values,key))continue;
    if(row.states?.[key]==='unset')continue;
    const field=fields?.get(key);
    if(!Object.hasOwn(row.values,key)||row.states&&!['known','derived'].includes(row.states[key])||
       field&&!matrixFieldVisible(field,row,access.scope,name,state,id)){
     // A missing authorisation, subject or strength must not become a
     // permissive preference default. Keep its key to mask editor copies.
     if(preference){values.enabled=false;break;}
     continue;
    }
    values[key]=row.values[key];
   }
   projected.push([id,{values}]);
  }
  tables[name]=Object.fromEntries(projected);
 }
 return {tables,runtime:{scope:{world_ref:state.runtime?.scope?.world_ref}}};
}
function membership(space,raw){
 const entries=new Map();
 if(Array.isArray(raw)){
  for(const key of raw){
   const id=space.resolveTag(key);
   if(id)entries.set(id,3);
  }
 }else if(raw&&typeof raw==='object'){
  for(const [id,n] of resolveReadings(raw,space.resolveTag))if(Number.isInteger(n)&&n>0&&n<=4)entries.set(id,n);
 }
 return entries;
}
const hitKey=(id,source,scope)=>JSON.stringify([id,source.owner,source.subject,scope]);
function selectTagSources({state,globalRows,registry,activeCharacterIds,worldId,conditionResults,guidance=false},candidates=null){
 const {space}=registry,preferences=canonicalPreferences(state,globalRows,space,worldId);
 const offset=offsetsFor(preferences),selected=new Map();
 const add=(tag,source,strength=2,scope='story',subject)=>{
  if(!publicTagDefinition(tag)||strength<=0)return;
  if(candidates){if(tag.trigger?.condition_ref)candidates.add(tag.id);return;}
  if(tag.trigger?.condition_ref&&conditionResults[tag.id]!=='matched')return;
  const key=hitKey(tag.id,source,scope),old=selected.get(key);
  const journey=old?.journey??subject?.read(tag);
  selected.set(key,{tag,source,strength:Math.min(3,Math.max(strength,old?.strength??0)),scope,...(journey?{journey}:{})});
 };
 // Keep the raw baseline, observed growth and reader offset separate.
 // Coordinate display can fall back to an unchanged value. A journey cannot.
 function subject(id,baseData,growthData,tagData){
  const base=parse(baseData,null),growth=parse(growthData,null),tags=parse(tagData,null);
  const inputs={base,growth,offset:guidance?offset:{},tags};
  let measured;
  function read(tag){
   if(!tag.trajectory||!base||!growth)return null;
   measured??=new Map();
   if(!measured.has(tag.id))measured.set(tag.id,space.journey(tag.id,inputs));
   return measured.get(tag.id);
  }
  return {id,inputs,own:membership(space,tags),coords:space.coordinates(base,growth,offset),read};
 }
 const actors=Object.entries(state?.tables?.T_CHAR_DOSSIER??{}).filter(([id])=>!activeCharacterIds||activeCharacterIds.includes(id))
  .map(([id,{values:v}])=>subject(id,v.persona_coordinates_json,v.coordinate_growth_json,v.character_tag_ids));
 const pairs=Object.entries(state?.tables?.T_DYN_RELATION_AXES??{})
  .map(([id,{values:v}])=>subject(id,v.relation_coordinates_json,v.relation_growth_json,v.relation_tag_ids));
 const worlds=Object.entries(state?.tables?.T_STATIC_WORLDS??{}).filter(([id])=>!worldId||id===worldId).map(([id,{values:v}])=>{
  const own=membership(space,parse(v.world_tag_ids,null)),tags=parse(v.tag_pack_json).tags;
  if(Array.isArray(tags))for(const t of tags){
   const key=space.resolveTag(t?.id);
   if(key&&publicTagDefinition(t))own.set(key,3);
  }
  return {id,own};
 });
 // Coordinates can support a style. They cannot establish past events,
 // kinship or dark content. Explicit membership takes priority within a slot.
 const best=new Map(),explicit=new Set(),pending=[];
 function matchSubject(tag,owner,scope,subject){
  const {id,own,coords,read}=subject;
  const source={owner,subject:id},key=JSON.stringify([owner,id,tag.slot||tag.id]);
  if(own.has(tag.id)){
   // A pin can yield only to a single eligible member of its own group
   // and slot. Never borrow another subject's growth or a reader shift.
   if(tag.trajectory?.group&&read(tag)?.active===false){
    const peers=registry.trajectoryPeers(tag,owner).filter(peer=>peer.id!==tag.id&&
     (candidates||!peer.trigger?.condition_ref||conditionResults[peer.id]==='matched')&&read(peer)?.active);
    if(candidates){
     // A conditional peer may fail. A definitive conflict cannot be
     // resolved by querying more peers.
     if(peers.filter(peer=>!peer.trigger?.condition_ref).length<2)
      for(const peer of peers)if(peer.trigger?.condition_ref)candidates.add(peer.id);
    }else if(peers.length===1){
     explicit.add(key);
     add(peers[0],source,2,scope,subject);
     return;
    }
   }
   if(!candidates||!tag.trigger?.condition_ref)explicit.add(key);
   add(tag,source,own.get(tag.id),scope,subject);
   return;
  }
  let score;
  if(tag.trajectory?.auto===true){
   const journey=read(tag);
   if(!journey?.active||!(journey.current>0))return;
   score=journey.current/100;
  }else{
   if(!tag.trigger?.types?.includes('coordinate'))return;
   const builtIn=builtinIds.has(tag.id);
   if(builtIn&&!['persona','dynamic'].includes(tag.category))return;
   const match=coordinateMatch(tag.trigger,coords,space);
   if(!match.matched||builtIn&&(match.known<2||match.known!==match.total||match.score<.5))return;
   score=match.score*match.confidence;
  }
  const old=best.get(key);
  if(candidates&&tag.trigger?.condition_ref){
   // A previous definite winner can exclude a weaker match. A later winner
   // cannot: the first match also fixes this slot's position in the Map.
   if(!old||score>=old.score)pending.push({tag,key});
   return;
  }
  if(!old||score>old.score)best.set(key,{score,tag,source,scope,subject});
  else if(score===old.score)old.tied=true;
 }
 for(const tag of registry.tags.values()){
  if(!publicTagDefinition(tag)||space.isDerived(tag.id))continue;
  if(tag.trigger?.condition_ref&&!candidates&&conditionResults[tag.id]!=='matched')continue;
  if(worlds.length&&tag.owners?.includes('world')){
   const direction=tagForOwner(tag,'world');
   if(direction?.trigger?.types?.includes('world'))for(const {id,own} of worlds){
    if(own.has(tag.id))add(direction,{owner:'world',subject:id},own.get(tag.id),'story');
   }
  }
  if(actors.length&&tag.owners?.includes('character')){
   const direction=tagForOwner(tag,'character');
   if(publicTagDefinition(direction))for(const actor of actors)matchSubject(direction,'character','character',actor);
  }
  if(pairs.length&&tag.owners?.includes('relation')){
   const direction=tagForOwner(tag,'relation');
   if(publicTagDefinition(direction))for(const pair of pairs)matchSubject(direction,'relation','pair',pair);
  }
 }
 // A conditional winner can fail. Keep its alternatives unless an explicit
 // unconditional choice already owns the slot.
 if(candidates){
  for(const {tag,key}of pending)if(!explicit.has(key))candidates.add(tag.id);
 }else for(const [key,item]of best)if(!item.tied&&!explicit.has(key))add(item.tag,item.source,2,item.scope,item.subject);
 for(const {id,source,strength,scope} of preferences){
  const tag=registry.tags.get(id);
  if(tag)add(tagForOwner(tag,source.owner),source,strength,scope);
 }
 return {selected,actors,relations:pairs};
}
const directionKey=(source,line)=>JSON.stringify([source.owner,source.subject,line]);
const subjectName=({owner,subject})=>owner+':'+subject.replace(/[%\u0000-\u001f\u2028\u2029｜、|]/gu,encodeURIComponent);
// Evaluate the very same authorised snapshot as the ordinary tag projection.
// A face is an observation for this turn, never an extra hit or a new pin.
function projectGeometry(graphs,actors,relations,prose){
 const geometry=[],rows=[],emitted=new Set(),frames=new Map(),covered=new Set();
 if(graphs.size)for(const [owner,subjects] of [['character',actors],['relation',relations]]){
  const plans=[...graphs].filter(([,plan])=>plan.owners.includes(owner));
  if(!plans.length)continue;
  for(const {id:subject,inputs} of subjects){
   const source={owner,subject},parts=new Set();
   for(const [id,plan] of plans){
    const result=plan.score(inputs);
    if(!result)continue;
    geometry.push({id,source,result});
    if(!prose){
     if(!frames.has(plan))frames.set(plan,[]);
     frames.get(plan).push({subject:subjectName(source),result});
     for(const [key,point] of Object.entries(result.vertices))if(!point.derived)
      covered.add(hitKey(key,source,owner==='relation'?'pair':'character'));
     continue;
    }
    const view=parts.size?{...result,directions:Object.fromEntries(Object.entries(result.directions)
     .map(([channel,lines])=>[channel,lines.filter(line=>!emitted.has(directionKey(source,line)))]))}:result;
    const rendered=plan.render(view,{layer:'view',prose:true});
    if(!rendered)continue;
    parts.add(plan.label+' '+rendered);
    // A truncated rendering must not silence an unprinted direction.
    for(const lines of Object.values(view.directions))for(const line of lines)
     if(rendered.includes(line))emitted.add(directionKey(source,line));
   }
   if(parts.size)rows.push('[标签图｜'+subjectName(source)+'] '+[...parts].join('；'));
  }
 }
 for(const [plan,records] of frames){
  if(records.length===1){
   const [{subject,result}]=records;
   const line=plan.render(result,{layer:'facts',limit:128,prose:false});
   if(line)rows.push(subject+'｜'+line);
  }else for(let i=0;i<records.length;i+=4096)rows.push(plan.renderFrame(records.slice(i,i+4096)));
 }
 return {geometry,rows,emitted,covered};
}
// Explicit pins can share an exclusive slot. Preserve their readings and
// resources; for competing directions use the same tie rule as automatic hits.
function competingJourneys(geometry,selected){
 const muted=new Set();
 for(const {source,result} of geometry){
  const scope=source.owner==='relation'?'pair':'character';
  for(const {a,b} of result.opposites){
   const left=selected.get(hitKey(a,source,scope)),right=selected.get(hitKey(b,source,scope));
   if(!left?.journey?.active||!right?.journey?.active||!left.tag.trajectory.group||
      groupKey(left.tag,source.owner)!==groupKey(right.tag,source.owner))continue;
   if(left.journey.current<=right.journey.current)muted.add(left.journey);
   if(right.journey.current<=left.journey.current)muted.add(right.journey);
  }
 }
 return muted;
}
export function compileTagProjection({state,globalRows={},packs=[],tier=null,activeCharacterIds=null,worldId=null,conditionResults={},registry,guidance=false}={}){
 state=tagProjectionInput(state);
 registry??=tagRegistryFor(state,globalRows,packs);
 tier??=preferenceProjectionTier(state,globalRows);if(!TIERS.has(tier))throw Error('未知标签投影档位：'+tier);
 const prose=guidance===true&&tier!=='coordinate_only';
 const {selected,actors,relations}=selectTagSources({state,globalRows,registry,activeCharacterIds,worldId,conditionResults,guidance:prose});
 const {geometry,rows,emitted,covered}=projectGeometry(registry.space.graphs,actors,relations,prose);
 const material=[];
 for(const [key,item] of selected){
  if(!prose&&covered.has(key))continue;
  if(!prose&&item.journey){
   const {base,current,delta}=item.journey;
   rows.push(subjectName(item.source)+'｜'+item.tag.label+(delta?base+'→':'')+current);
  }else material.push(item);
 }
 const resources=new Map(),slots=new Map(),chains=new Map();
 const visible=(type,r)=>publicTagDefinition(r)&&(type!=='chains'||publicTagDefinition(r.stages?.[0]));
 for(const item of material){for(const type of RESOURCE_TYPES)for(const id of item.tag.resources?.[type]??[]){const resource=registry[type].get(id);if(!visible(type,resource))continue;const stage=type==='chains'?(resource.stages?.[0]?.id??'start'):'—',key=id+'|'+item.scope+'|'+stage,slot=resource.slot||item.tag.slot||type,old=resources.get(key);if(old){old.sources.push(item.source);old.strength=Math.max(old.strength,item.strength);continue;}const entry={type,id,slot,resource,scope:item.scope,stage,strength:item.strength,sources:[item.source]};resources.set(key,entry);if(!slots.has(slot))slots.set(slot,entry);if(type==='chains'&&!chains.has(id))chains.set(id,entry);}}
 const lines=['[TAG.SYSTEM]','投影档位：'+tier+(prose?'；坐标由基础值、事件成长与阅读偏移合成。':''),...rows];
 if(tier==='coordinate_only'){
  for(const a of registry.axes.values())if(publicTagDefinition(a))lines.push('坐标组 '+a.id+'：'+(a.poles?.length?a.poles:[a.x?.negative,a.x?.positive,a.y?.negative,a.y?.positive].filter(Boolean)).filter(id=>publicTagDefinition(registry.poles.get(id))).map(id=>registry.poles.get(id).label??id).join(' × '));
  for(const {tag,source,strength}of material)lines.push(`${tag.id}｜${tag.label}｜${source.owner}:${source.subject}｜强度${strength}｜资源 ${RESOURCE_TYPES.flatMap(t=>(tag.resources?.[t]??[]).filter(id=>visible(t,registry[t].get(id)))).join('、')||'无'}`);
 }else{
  for(const [slot,entry]of slots){const r=entry.resource,brief=tier==='brief';let body='';if(entry.type==='corpora')body=brief?r.brief:r.full;else if(entry.type==='techniques')body=brief?r.variants?.brief??r.brief:r.variants?.full??r.full??Object.entries(r.steps??{}).map(([k,v])=>`${k}：${v}`).join('；');else body=(r.stages??[]).map(s=>brief?s.brief:`${s.name}：目标 ${s.goal}；行动 ${s.action}；完成 ${s.complete}；回退 ${s.rollback_to}`).join('\n');lines.push(`[${slot}｜${entry.id}｜强度${entry.strength}]\n${renderText(body)}`);}
  const muted=prose?competingJourneys(geometry,selected):null;
  for(const {tag,source,journey} of material)if(prose&&journey?.directions&&!muted.has(journey)){
   for(const [key,label] of [['setting','设定'],['narrative','叙事'],['aesthetic','审美']]){
    const fresh=[];
    for(const line of journey.directions[key]??[]){
     const key=directionKey(source,line);
     if(!text(line)||emitted.has(key))continue;
     emitted.add(key);
     fresh.push(line);
    }
    if(fresh.length)lines.push('['+tag.label+'｜'+source.owner+':'+source.subject+'｜'+label+']\n'+fresh.join('\n'));
   }
  }
 }
 lines.push('[/TAG.SYSTEM]');return {text:lines.join('\n'),hits:[...selected.values()],geometry,resources:[...resources.values()],characters:actors.map(({id,coords})=>({id,coordinates:coords})),relations:relations.length};
}
export function buildWorldTagPack(world,{namespace='custom.world',author='缇斯亚创世'}={}){
 const id=world.id||world.recordId||'world',prefix=namespace+'.'+id,name=world.name||world.values?.name||id,genre=world.genre||world.values?.genre||'综合';
 const corpus={id:prefix+'.rules',label:name+'世界规则',slot:'world.rules',brief:text(world.description)||name,full:[world.description,world.rules,world.world_rules].filter(x=>text(x)).join('\n')||name};
 const technique={id:prefix+'.style',label:name+'叙事组织',slot:'world.style',purpose:'保持世界类型、语气和场景材料一致',steps:{observe:'观察当前场景目标、在场人物和已发生事实',select:'从世界规则与类型材料中选择本轮直接相关内容',express:'使用世界自身语汇组织动作、对话与环境反馈',follow:'把可验证变化交给事件归档，把未决行动留在场景中'},variants:{brief:'依据世界规则选材，延续类型语气并衔接事件归档。',full:'先确认当前场景目标与已发生事实，再从世界规则中选择本轮材料；以世界自身语汇组织动作、对话和环境反馈，结尾保留可继续行动的空间。'}};
 const tag={id:prefix+'.resident',label:name+'常驻世界',owners:['world'],scopes:['story'],slot:'world.rules',trigger:{mode:'all',types:['world']},resources:{corpora:[corpus.id],techniques:[technique.id],chains:[]},preference:3,status:'enabled',version:1};
 const candidate={id:prefix+'.candidates',label:name+' · '+genre+'类型候选',owners:['world','user'],scopes:['story','scene'],slot:'world.genre',trigger:{mode:'any',types:['tag'],scenes:['类型强化']},resources:{corpora:[],techniques:[technique.id],chains:[]},preference:1,status:'candidate',version:1};
 return {manifest:{package:prefix,name:name+'配套 Tags',version:'1.0.0',schema_version:1,author,description:'由创世字段确定性组装的配套标签；世界规则常驻，类型技法按场景候选。',depends:[],namespace:prefix},poles:[],axes:[],corpora:[corpus],techniques:[technique],chains:[],tags:[tag,candidate]};
}
export function worldTagChanges(changes,state){return changes.map(c=>{if(c.tableId!=='T_STATIC_WORLDS'||!c.values)return c;const old=state?.tables?.T_STATIC_WORLDS?.[c.recordId]?.values??{};if(old.tag_pack_user_edits||c.values.tag_pack_user_edits||c.values.tag_pack_json)return c;const pack=buildWorldTagPack({...old,...c.values,id:c.recordId});return {...c,values:{...c.values,tag_pack_json:JSON.stringify(pack),tag_pack_status:'enabled',tag_pack_user_edits:old.tag_pack_user_edits??''}};});}

export function legacyTagPack(value,{id,name}={}){
 const errors=value?.format==='tisya.workshop-pack/1'?[]:(awaitlessValidate(value));if(errors.length)fail('WORKSHOP_LEGACY','旧标签包格式无效：'+errors.join('；'));
 const manifest=value.manifest,packageId=id??String(manifest.package??'legacy.tags').replace(/[^a-zA-Z0-9_.-]/g,'-');
 return {format:'tisya.workshop-pack/1',manifest:{id:packageId,version:String(manifest.version??'1.0.0'),name:name??manifest.name??'迁移的标签包',host_range:'*',capabilities:['tag.pack'],dependencies:[],publisher:'legacy-migration'},contributions:[{id:'complete-pack',point:'tag.pack',target:'tags',data:{pack_ref:'entry:complete'}}],entries:{complete:value}};
}
function awaitlessValidate(value){return value&&typeof value==='object'&&value.manifest&&['poles','axes','corpora','techniques','chains','tags'].every(key=>Array.isArray(value[key]))?[]:['缺少完整标签包结构'];}
