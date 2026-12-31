import {builtinSpace,createTagSpace,publicTagDefinition} from './tag-space.mjs';
import {fail} from './common.mjs';
import BUILTIN from '../data/tag-system/builtin.json' with {type:'json'};
const builtinIds=new Set(BUILTIN.tags.map(t=>t.id));
const RESOURCE_TYPES=['corpora','techniques','chains'];
const OWNER_TYPES=new Set(['world','character','relation','user']);
const SCOPE_TYPES=new Set(['global','story','character','pair','scene']);
const TIERS=new Set(['full','brief','coordinate_only']);
const number=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,v)):null;
const parse=(v,fallback={})=>{if(v&&typeof v==='object')return v;try{return JSON.parse(v||'')??fallback;}catch{return fallback;}};
const text=v=>typeof v==='string'?v.trim():'';
const renderText=v=>typeof v==='string'?v:Array.isArray(v)?v.map(renderText).join('\n'):v&&typeof v==='object'?Object.entries(v).map(([k,x])=>k+'：'+renderText(x)).join('\n'):String(v??'');
const preferenceStrength=v=>typeof v==='string'?({禁止:0,偏好:1,喜爱:2,必须:3}[v]??(/^[0-3]$/.test(v)?Number(v):2)):Math.min(3,Math.max(0,Number(v??2)||0));
export function validateExtensionPack(pack,{allowDisabled=false,registry=null}={}){
 const errors=[];if(!pack||typeof pack!=='object')return ['扩展包必须是对象'];
 const m=pack.manifest??{};for(const k of ['package','name','version','schema_version','namespace'])if(m[k]==null||m[k]==='')errors.push('manifest.'+k+' 缺失');
 for(const type of ['poles','axes',...RESOURCE_TYPES,'tags'])if(!Array.isArray(pack[type]))errors.push(type+' 必须是数组');
 if(errors.length)return errors;
 if(pack.dimensions!==undefined&&!Array.isArray(pack.dimensions))return ['维度声明需要列表'];
 const all=['poles','axes',...RESOURCE_TYPES,'tags'].flatMap(t=>pack[t]),ids=new Set();
 for(const x of all){if(!x?.id)errors.push('资源缺少 id');else if(ids.has(x.id))errors.push('重复 ID：'+x.id);else ids.add(x.id);}
 const resources=new Set([...RESOURCE_TYPES.flatMap(t=>pack[t].map(x=>x.id)),...RESOURCE_TYPES.flatMap(t=>[...(registry?.[t]?.keys()??[])])]);
 const poles=new Set([...pack.poles.map(x=>x.id),...(registry?.poles?.keys()??[])]);
 for(const a of pack.axes)for(const id of [...(a.poles??[]),a.x?.negative,a.x?.positive,a.y?.negative,a.y?.positive].filter(Boolean))if(!poles.has(id))errors.push(a.id+' 引用不存在的极点 '+id);
 for(const t of pack.tags){if(!t.label)errors.push(t.id+' 缺少名称');if(t.trigger?.condition_ref!=null&&(typeof t.trigger.condition_ref!=='string'||!t.trigger.condition_ref.trim()))errors.push(t.id+' 条件引用无效');for(const o of t.owners??[])if(!OWNER_TYPES.has(o))errors.push(t.id+' 归属无效');for(const s of t.scopes??[])if(!SCOPE_TYPES.has(s))errors.push(t.id+' 作用域无效');for(const type of RESOURCE_TYPES)for(const id of t.resources?.[type]??[])if(!resources.has(id))errors.push(t.id+' 引用不存在的资源 '+id);}
 return errors;
}
export function createTagRegistry(packs=[]){
 const dimensions=[];
 const registry={poles:new Map(),axes:new Map(),corpora:new Map(),techniques:new Map(),chains:new Map(),tags:new Map(),packs:[]};
 const add=pack=>{if(pack.dimensions)dimensions.push(...pack.dimensions);const overlay=pack.manifest?.merge_mode==='overlay';for(const type of ['poles','axes',...RESOURCE_TYPES,'tags'])for(const x of pack[type]??[]){if(!overlay&&registry[type].has(x.id))throw Error('重复标签资源 ID：'+x.id);registry[type].set(x.id,x);}registry.packs.push(pack.manifest);};
 add(BUILTIN);for(const pack of packs){if(pack?.enabled!==true)continue;const errors=validateExtensionPack(pack,{registry:pack.manifest?.merge_mode==='overlay'?registry:null});if(errors.length)throw Error(errors.join('\n'));add(pack);}
 const space=registry.packs.length===1?builtinSpace:createTagSpace({...registry,dimensions});
 Object.defineProperties(registry,{
  space:{value:space},dimensions:{value:space.dimensions},profiles:{get:()=>space.profiles}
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
function tagPreferenceRows(state,globalRows={}){
 const local=state?.tables?.T_PREF_SCOPES??{};
 // Input can include the editor's copy of the story. Apply each offset once.
 return [...Object.values(globalRows??{}).filter(v=>!v.id||!Object.hasOwn(local,v.id)),...Object.values(local).map(r=>r.values)].filter(v=>(v.group??'USER')==='USER'&&v.enabled!==false&&!['pending','用户确认候选'].includes(v.confirmation_state)&&text(v.tag_id));
}
export function preferenceExtensionPacks(state,globalRows={}){
 const rows=[...Object.values(globalRows??{}),...Object.values(state?.tables?.T_PREF_SCOPES??{}).map(r=>r.values)].filter(v=>v.enabled!==false&&v.confirmation_state!=='pending'&&v.confirmation_state!=='用户确认候选'),packs=[];
 for(const value of rows){
  if(value.owner_type==='extension_pack'){const pack=parse(value.tag_config_json);if(pack.manifest)packs.push({...pack,enabled:true});continue;}
  if(value.owner_type!=='workshop_pack')continue;const stored=parse(value.tag_config_json),pack=stored.pack;if(pack?.format!=='tisya.workshop-pack/1')continue;
  for(const contribution of pack.contributions??[])if(contribution.point==='tag.pack'&&contribution.data?.pack_ref?.startsWith('entry:')){const complete=pack.entries?.[contribution.data.pack_ref.slice(6)];if(complete)packs.push({...complete,enabled:true});}
 }
 return packs;
}
export function preferenceProjectionTier(state,globalRows={},fallback='full'){const rows=[...Object.values(globalRows??{}),...Object.values(state?.tables?.T_PREF_SCOPES??{}).map(r=>r.values)].filter(v=>v.owner_type==='projection_setting'&&v.enabled!==false&&!['pending','用户确认候选'].includes(v.confirmation_state));return rows.at(-1)?.projection_tier||parse(rows.at(-1)?.tag_config_json).tier||fallback;}
export function tagRegistryFor(state,globalRows,packs){
 const worldPacks=Object.values(state?.tables?.T_STATIC_WORLDS??{}).filter(r=>r.values?.tag_pack_status==='enabled'&&r.values?.tag_pack_json).map(r=>({...parse(r.values.tag_pack_json),enabled:true})),sourcePacks=[...worldPacks,...preferenceExtensionPacks(state,globalRows),...packs],seen=new Set();
 return createTagRegistry(sourcePacks.filter(pack=>{const key=JSON.stringify(pack);if(seen.has(key))return false;seen.add(key);return true;}));
}
function tagConditionPlan(state,globalRows,packs){
 if(!state)return {refs:[],skipped:0};
 const registry=tagRegistryFor(state,globalRows,packs),refs=[];
 for(const tag of registry.tags.values())if(publicTagDefinition(tag)&&tag.trigger?.condition_ref)refs.push({bookRef:'tisya.tag',uid:tag.id,ruleRef:tag.trigger.condition_ref});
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
export function readingOffsets(state,globalRows={}){const out={};for(const r of tagPreferenceRows(state,globalRows)){if(r.owner_type!=='user'||!preferenceStrength(r.strength??r.preference))continue;const c=parse(r.tag_config_json);if(c.reading_offset)for(const [k,v]of Object.entries(c.reading_offset))out[k]=(out[k]||0)+(Number(v)||0);}return out;}
function scopeMatches(row,worldId){const scope=row.scope_type||'global';if(scope==='global'||scope==='story')return true;if(scope==='scene')return !worldId||!row.subject_ref||row.subject_ref===worldId;return true;}
// Internal input to preferenceWishSlot. The real Matrix state stays with
// the form engine. Never serialize schema, journal or reply bodies here.
export function tagProjectionInput(state){
 if(!state)return null;
 const tables={};
 for(const name of ['T_PREF_SCOPES','T_STATIC_WORLDS','T_CHAR_DOSSIER','T_DYN_RELATION_AXES']){
  const rows=state.tables?.[name];
  if(rows)tables[name]=Object.fromEntries(Object.entries(rows).map(([id,row])=>[id,{values:row.values}]));
 }
 return {tables,runtime:{scope:{world_ref:state.runtime?.scope?.world_ref}}};
}
function selectTagSources({state,globalRows,registry,activeCharacterIds,worldId,conditionResults},candidates=null){
 const offsets=readingOffsets(state,globalRows),characters=Object.entries(state?.tables?.T_CHAR_DOSSIER??{}).filter(([id])=>!activeCharacterIds||activeCharacterIds.includes(id)),preferences=tagPreferenceRows(state,globalRows),selected=new Map();
 const add=(tag,source,strength=2,scope='story')=>{
  if(!publicTagDefinition(tag)||strength<=0)return;
  if(candidates){if(tag.trigger?.condition_ref)candidates.add(tag.id);return;}
  if(tag.trigger?.condition_ref&&conditionResults[tag.id]!=='matched')return;
  const key=tag.id+'|'+source.owner+'|'+source.subject+'|'+scope,old=selected.get(key);
  selected.set(key,{tag,source,strength:Math.min(3,Math.max(strength,old?.strength??0)),scope});
 };
 // Coordinates and tag membership are independent of the matching tag.
 const actors=characters.map(([id,row])=>({id,own:parse(row.values?.character_tag_ids,[]),coords:characterCoordinates(row,{readingOffset:offsets,space:registry.space})}));
 const pairs=Object.entries(state?.tables?.T_DYN_RELATION_AXES??{}).map(([id,row])=>({
  id,own:parse(row.values?.relation_tag_ids,[]),
  coords:characterCoordinates({values:{persona_coordinates_json:row.values?.relation_coordinates_json,coordinate_growth_json:row.values?.relation_growth_json}},{readingOffset:offsets,space:registry.space})
 }));
 const worlds=Object.entries(state?.tables?.T_STATIC_WORLDS??{}).filter(([id])=>!worldId||id===worldId).map(([id,row])=>({id,own:parse(row.values?.world_tag_ids,[]),pack:parse(row.values?.tag_pack_json)}));
 // Coordinates can support a style. They cannot establish past events,
 // kinship or dark content. Explicit membership takes priority within a slot.
 const best=new Map(),explicit=new Set(),pending=[];
 function matchSubject(tag,owner,scope,{id,own,coords}){
  const source={owner,subject:id},key=JSON.stringify([owner,id,tag.slot||tag.id]);
  if(Array.isArray(own)&&own.includes(tag.id)){if(!candidates||!tag.trigger?.condition_ref)explicit.add(key);add(tag,source,3,scope);return;}
  if(!tag.trigger?.types?.includes('coordinate')||tag.status==='disabled')return;
  const builtIn=builtinIds.has(tag.id);
  if(builtIn&&!['persona','dynamic'].includes(tag.category))return;
  const match=coordinateMatch(tag.trigger,coords,registry.space);
  if(!match.matched||builtIn&&(match.known<2||match.known!==match.total||match.score<.5))return;
  const score=match.score*match.confidence,old=best.get(key);
  if(candidates&&tag.trigger?.condition_ref){
   // A previous definite winner can exclude a weaker match. A later winner
   // cannot: the first match also fixes this slot's position in the Map.
   if(!old||score>=old.score)pending.push({tag,key});
   return;
  }
  if(!old||score>old.score)best.set(key,{score,tag,source,scope});
  else if(score===old.score)old.tied=true;
 }
 for(const tag of registry.tags.values()){
  if(!publicTagDefinition(tag))continue;
  if(tag.trigger?.condition_ref&&!candidates&&conditionResults[tag.id]!=='matched')continue;
  if(tag.owners?.includes('world'))for(const {id,own,pack}of worlds){if(tag.trigger?.types?.includes('world')&&(Array.isArray(own)&&own.includes(tag.id)||pack.tags?.some(t=>t.id===tag.id)))add(tag,{owner:'world',subject:id},3,'story');}
  if(tag.owners?.includes('character'))for(const actor of actors)matchSubject(tag,'character','character',actor);
  if(tag.owners?.includes('relation'))for(const pair of pairs)matchSubject(tag,'relation','pair',pair);
 }
 // A conditional winner can fail. Keep its alternatives unless an explicit
 // unconditional choice already owns the slot.
 if(candidates){
  for(const {tag,key}of pending)if(!explicit.has(key))candidates.add(tag.id);
 }else for(const [key,item]of best)if(!item.tied&&!explicit.has(key))add(item.tag,item.source,2,item.scope);
 for(const row of preferences){const tag=registry.tags.get(row.tag_id);if(!tag||!scopeMatches(row,worldId))continue;add(tag,{owner:row.owner_type||'user',subject:row.subject_ref||'user'},preferenceStrength(row.strength??row.preference),row.scope_type||'story');}
 return {selected,actors,relations:pairs};
}
export function compileTagProjection({state,globalRows={},packs=[],tier=null,activeCharacterIds=null,worldId=null,conditionResults={},registry=tagRegistryFor(state,globalRows,packs)}={}){
 tier??=preferenceProjectionTier(state,globalRows);if(!TIERS.has(tier))throw Error('未知标签投影档位：'+tier);
 const {selected,actors,relations}=selectTagSources({state,globalRows,registry,activeCharacterIds,worldId,conditionResults});
 const resources=new Map(),slots=new Map(),chains=new Map();
 const visible=(type,r)=>publicTagDefinition(r)&&(type!=='chains'||publicTagDefinition(r.stages?.[0]));
 for(const item of selected.values()){for(const type of RESOURCE_TYPES)for(const id of item.tag.resources?.[type]??[]){const resource=registry[type].get(id);if(!visible(type,resource))continue;const stage=type==='chains'?(resource.stages?.[0]?.id??'start'):'—',key=id+'|'+item.scope+'|'+stage,slot=resource.slot||item.tag.slot||type,old=resources.get(key);if(old){old.sources.push(item.source);old.strength=Math.max(old.strength,item.strength);continue;}const entry={type,id,slot,resource,scope:item.scope,stage,strength:item.strength,sources:[item.source]};resources.set(key,entry);if(!slots.has(slot))slots.set(slot,entry);if(type==='chains'&&!chains.has(id))chains.set(id,entry);}}
 const lines=['[TAG.SYSTEM]','投影档位：'+tier+'；坐标由基础值、事件成长与阅读偏移合成。'];
 if(tier==='coordinate_only'){
  for(const a of registry.axes.values())if(publicTagDefinition(a))lines.push('坐标组 '+a.id+'：'+(a.poles?.length?a.poles:[a.x?.negative,a.x?.positive,a.y?.negative,a.y?.positive].filter(Boolean)).filter(id=>publicTagDefinition(registry.poles.get(id))).map(id=>registry.poles.get(id).label??id).join(' × '));
  for(const {tag,source,strength}of selected.values())lines.push(`${tag.id}｜${tag.label}｜${source.owner}:${source.subject}｜强度${strength}｜资源 ${RESOURCE_TYPES.flatMap(t=>(tag.resources?.[t]??[]).filter(id=>visible(t,registry[t].get(id)))).join('、')||'无'}`);
 }else{
  for(const [slot,entry]of slots){const r=entry.resource,brief=tier==='brief';let body='';if(entry.type==='corpora')body=brief?r.brief:r.full;else if(entry.type==='techniques')body=brief?r.variants?.brief??r.brief:r.variants?.full??r.full??Object.entries(r.steps??{}).map(([k,v])=>`${k}：${v}`).join('；');else body=(r.stages??[]).map(s=>brief?s.brief:`${s.name}：目标 ${s.goal}；行动 ${s.action}；完成 ${s.complete}；回退 ${s.rollback_to}`).join('\n');lines.push(`[${slot}｜${entry.id}｜强度${entry.strength}]\n${renderText(body)}`);}
 }
 lines.push('[/TAG.SYSTEM]');return {text:lines.join('\n'),hits:[...selected.values()],resources:[...resources.values()],characters:actors.map(({id,coords})=>({id,coordinates:coords})),relations:relations.length};
}
export function buildWorldTagPack(world,{namespace='custom.world',author='缇斯亚创世'}={}){
 const id=world.id||world.recordId||'world',prefix=namespace+'.'+id,name=world.name||world.values?.name||id,genre=world.genre||world.values?.genre||'综合';
 const corpus={id:prefix+'.rules',label:name+'世界规则',slot:'world.rules',brief:text(world.description)||name,full:[world.description,world.rules,world.world_rules].filter(x=>text(x)).join('\n')||name};
 const technique={id:prefix+'.style',label:name+'叙事组织',slot:'world.style',purpose:'保持世界类型、语气和场景材料一致',steps:{observe:'观察当前场景目标、在场人物和已发生事实',select:'从世界规则与类型材料中选择本轮直接相关内容',express:'使用世界自身语汇组织动作、对话与环境反馈',follow:'把可验证变化交给事件归档，把未决行动留在场景中'},variants:{brief:'依据世界规则选材，延续类型语气并衔接事件归档。',full:'先确认当前场景目标与已发生事实，再从世界规则中选择本轮材料；以世界自身语汇组织动作、对话和环境反馈，结尾保留可继续行动的空间。'}};
 const tag={id:prefix+'.resident',label:name+'常驻世界',owners:['world'],scopes:['story'],slot:'world.rules',trigger:{mode:'all',types:['world']},resources:{corpora:[corpus.id],techniques:[technique.id],chains:[]},preference:3,status:'enabled',version:1};
 const candidate={id:prefix+'.candidates',label:genre+'类型候选',owners:['world','user'],scopes:['story','scene'],slot:'world.genre',trigger:{mode:'any',types:['tag'],scenes:['类型强化']},resources:{corpora:[],techniques:[technique.id],chains:[]},preference:1,status:'candidate',version:1};
 return {manifest:{package:prefix,name:name+'配套 Tags',version:'1.0.0',schema_version:1,author,description:'由创世字段确定性组装的配套标签；世界规则常驻，类型技法按场景候选。',depends:[],namespace:prefix},poles:[],axes:[],corpora:[corpus],techniques:[technique],chains:[],tags:[tag,candidate]};
}
export function worldTagChanges(changes,state){return changes.map(c=>{if(c.tableId!=='T_STATIC_WORLDS'||!c.values)return c;const old=state?.tables?.T_STATIC_WORLDS?.[c.recordId]?.values??{};if(old.tag_pack_user_edits||c.values.tag_pack_user_edits||c.values.tag_pack_json)return c;const pack=buildWorldTagPack({...old,...c.values,id:c.recordId});return {...c,values:{...c.values,tag_pack_json:JSON.stringify(pack),tag_pack_status:'enabled',tag_pack_user_edits:old.tag_pack_user_edits??''}};});}

export function legacyTagPack(value,{id,name}={}){
 const errors=value?.format==='tisya.workshop-pack/1'?[]:(awaitlessValidate(value));if(errors.length)fail('WORKSHOP_LEGACY','旧标签包格式无效：'+errors.join('；'));
 const manifest=value.manifest,packageId=id??String(manifest.package??'legacy.tags').replace(/[^a-zA-Z0-9_.-]/g,'-');
 return {format:'tisya.workshop-pack/1',manifest:{id:packageId,version:String(manifest.version??'1.0.0'),name:name??manifest.name??'迁移的标签包',host_range:'*',capabilities:['tag.pack'],dependencies:[],publisher:'legacy-migration'},contributions:[{id:'complete-pack',point:'tag.pack',target:'tags',data:{pack_ref:'entry:complete'}}],entries:{complete:value}};
}
function awaitlessValidate(value){return value&&typeof value==='object'&&value.manifest&&['poles','axes','corpora','techniques','chains','tags'].every(key=>Array.isArray(value[key]))?[]:['缺少完整标签包结构'];}
