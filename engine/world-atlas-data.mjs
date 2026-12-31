import {foundationRoots} from './worldbook-foundation.mjs';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';

// The media library decorates a dossier. The archive determines membership.
// Restrict this read to world records and their typed children. An imported
// workspace can legitimately have an incomplete author index.
const types={person:'T_CHAR_DOSSIER',place:foundationRoots.place,path:'T_STATIC_PLACE_LINKS',asset:'T_STATIC_ITEMS_SKILLS',org:'T_STATIC_ORGANIZATIONS',site:'T_STATIC_FACILITIES',rule:'T_STATIC_WORLD_RULES',world:'T_STATIC_WORLDS',cycle:'T_STATIC_CALENDAR_CYCLES',constant:'T_STATIC_CONSTANTS',event:'T_DYN_EVENTS',summary:'T_DYN_STAGE_SUMMARIES',clue:'T_DYN_CLUES',rumor:foundationRoots.rumor,fact:'T_STATIC_FACTS',member:'T_DYN_EVENT_PARTICIPANTS',tie:'T_CHAR_RELATION_ORIGINS',talent:'T_CHAR_SKILLS',hold:'T_DYN_HOLDINGS_INVENTORY',move:'T_DYN_TRANSFERS',grade:'T_STATIC_FACILITY_LEVELS',need:'T_STATIC_FACILITY_MATERIALS',ingredient:'T_STATIC_RECIPE_COMPONENTS',pact:'T_STATIC_ORG_RELATIONS',custom:'T_CHAR_ANCHORS',marks:'T_CHAR_MARKS_FORMS',growth:'T_CHAR_GROWTH',unit:'M_UNITS',entity:'T_SYS_ENTITIES'};
const roots='person place asset org site rule world cycle constant event summary clue rumor fact'.split(' ');
const kinds=new Map(Object.entries(types).map(([k,t])=>[t,k]));
const entityKinds={character:'person',item:'asset',skill:'asset',organization:'org',place:'place'};
const content=x=>x!==null&&x!==undefined&&!['','?','!','—','∅'].includes(x);
function format(x){
 if(x==null)return '';
 if(Array.isArray(x))return x.map(format).filter(content).join('、');
 if(typeof x==='object')return Object.values(x).map(format).filter(content).join(' · ');
 return x;
}
export function worldAtlasData(snapshot,media){
 const mediaView=media?.view?.(),targets=mediaView?.targets??[],labels={},tags={},rows=[],ids=new Map(),assets=new Map();
 const empty={name:'当前存档',rows,labels,tags,ids,assets,detail:()=>null};
 if(!snapshot?.state)return empty;
 const state=snapshot.state;
 const tables=new Set([...kinds.keys(),...Object.keys(state.schema).filter(t=>t.startsWith('M_')&&!['M_TYPED_VALUES','M_FIELD_HISTORY'].includes(t))]);
 const atlas=createMatrixAtlas(snapshot,{scope:{...state.runtime?.scope,audience:'reader'},tables});
 const projection=atlas.catalog(),source=new Map(projection.map(x=>[x.id,x]));
 const origin=new Map(),mediaIds=new Map(),entities=new Map(),map=new Map();
 for(const x of targets){
  const key=x.table+'#'+x.origin_record_id;
  if(x.table&&source.has(key))mediaIds.set(key,x.entity);
 }
 for(const x of projection){
  if(x.sourceTable!=='T_SYS_ENTITIES')continue;
  const entity=x.id.slice(x.sourceTable.length+1);
  entities.set(x.id,entity);
  const link=state.tables.M_FIELD_REFERENCES?.[x.keys.origin_record_ref]?.values;
  if(!link)continue;
  const key=link.target_table+'#'+link.target_row_uuid;
  if(link.owner_table==='T_SYS_ENTITIES'&&link.owner_row_uuid===entity&&link.owner_field==='origin_record_ref'&&source.has(key)){
   origin.set(x.id,key);mediaIds.set(key,entity);
  }
 }
 for(const x of projection){
  let type=kinds.get(x.sourceTable);
  if(!type||type==='unit'||origin.has(x.id))continue;
  if(type==='entity'){
   if(x.keys.origin_record_ref||state.tables.T_SYS_ENTITIES?.[entities.get(x.id)]?.values.origin_record_ref)continue;
   type=entityKinds[x.keys.kind];if(!type)continue;
   mediaIds.set(x.id,entities.get(x.id));
  }
  const id='r'+rows.length;
  const r={id,type,key:x.id,atoms:{},label:x.kind,root:roots.includes(type),v:{},links:[],images:[],fields:x.labels};
  rows.push(r);map.set(id,r);ids.set(x.id,id);
 }
 for(const [x,key]of origin)if(ids.has(key))ids.set(x,ids.get(key));
 for(const [x,entity]of entities)if(ids.has(x))ids.set(entity,ids.get(x));
 const index=new Map();
 for(const target of targets)index.set(target.entity,target);
 function addImage(r,url){
  if(!url||typeof url!=='string'||!/^((https?|blob):|data:image\/|\.?\.?\/)/iu.test(url)||r.images.includes(url))return;
  if(!r.art){r.art='i'+assets.size;assets.set(r.art,url)}
  r.images.push(url);
 }
 for(const r of rows){
  const entity=mediaIds.get(r.key),target=index.get(entity);
  if(target){
   const avatar=media.avatar?.(target.label);
   if(avatar?.entity===entity)addImage(r,avatar.url);
  }
 }
 const byEntity=new Map(rows.filter(r=>mediaIds.has(r.key)).map(r=>[mediaIds.get(r.key),r]));
 for(const img of mediaView?.rows??[]){
  const r=byEntity.get(img.entity_ref);
  if(r&&(!img.mime||img.mime.startsWith('image/'))&&/avatar|portrait|illustration|scene|cover|image|picture|background/i.test(img.media_use??img.purpose??''))addImage(r,img.url);
 }
 // REF is an edge, CHILD_REF is normally readable prose. Follow only
 // projected paths. Do not guess an identity from identical names.
 for(const r of rows){
  const x=source.get(r.key),v=r.v;
  (labels[r.type]??={});Object.assign(labels[r.type],x.labels);
  for(const [key,value] of Object.entries(x.keys)){
   if(!content(value))continue;
   if(!x.refs[key]){v[key]=format(value);continue}
   const selected=x.paths.filter(p=>p.path[0]===x.labels[key]);
   const values=[];
   for(const path of selected){
    const other=source.get(path.id),id=ids.get(path.id);
    if(id){
     if(map.get(id).root&&id!==r.id)r.links.push(id);
     if(selected.length===1&&!x.refs[key].startsWith('M_')){
      (tags[r.type]??={})[key]=true;v[key]=id;
     }else values.push(other.keys.name??other.keys.title??other.keys.instance_name);
    }else if(other){
     const k=other.keys;
     const unit=other.sourceTable==='M_QUANTITIES'?source.get(other.paths.find(p=>p.id.startsWith('M_UNITS#'))?.id)?.keys.label:null;
     const value=k.narrative??k.text_value??k.label??k.original_text??k.number_value??k.boolean_value??(unit&&k.value!=null?k.value+' '+unit:k.value);
     if(other.sourceTable==='M_LIST_VALUES'&&content(value))(r.atoms[key]??=[]).push(String(value));
     values.push(value);
    }
   }
   if(values.some(content))v[key]=values.filter(content).map(format).join('、');
  }
  // Ended holdings remain reachable by the transfer history, never as a current copy.
  if(r.type==='hold'&&state.tables[x.sourceTable]?.[x.id.slice(x.sourceTable.length+1)]?.values?.holding_end)r.ended=true;
  if(r.root){
   const title=[v.name,v.title,v.matrix_name,v.instance_name,v.label,v.proposition,v.summary_text,v.shown_content,v.content].find(content);
   r.title=title?String(title).slice(0,v.name||v.title?200:45):r.label;
  }
 }
 // Resolve backlinks through declared references only. Borrowing an item
 // never turns into ownership or an inferred relationship between people.
 for(const r of rows){
  if(!r.root)continue;
  for(const id of r.links){const other=map.get(id);if(other?.root&&!other.links.includes(r.id))other.links.push(r.id)}
 }
 const world=rows.find(r=>r.type==='world');
 return {...empty,name:world?.title||'当前存档',detail:key=>atlas.detail(key)};
}
