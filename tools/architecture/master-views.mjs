// Compare the offline master with static sources. Never use a live save,
// treat a view as a physical table, or print the values of either side.
import {isDeepStrictEqual as equal} from 'node:util';
import {F,kits,extra} from '../../status/catalog.js';
import {localFields,recognition} from '../../status/field-bank.js';
import {decks,volumes} from '../../status/volumes.js';
import {chapterFields,chapterRule,awareness,beats,chances,witness,blankChapter} from '../../status/chapters.js';
import {newPage} from '../../status/folio-state.js';
import {DEFAULT_JOURNEY_PROFILE as journey} from '../../engine/journey-status.mjs';
import {HEART_WORLD,heartSchema} from '../../engine/heart-store.mjs';
import {phoneTemplate,phoneMemoTemplate} from '../../engine/phone-sheet.mjs';
import {PHONE_FORM_TEMPLATES} from '../../engine/form-template-routing.mjs';
import {PRESENTATION_SCHEMAS} from '../../extension-presentation.mjs';
import {EXTENSION_PREFERENCE_SCHEMA as spref} from '../../extension-preferences.mjs';
import {DEFAULT_THEATER} from '../../engine/theater.mjs';
import {createSource,views} from '../../engine/extension-sources.mjs';
import {SOURCE_PACK_YAML} from '../../engine/extension-source-defaults.mjs';
import builtin from '../../data/tag-system/builtin.json' with {type:'json'};

// Arrays of objects contribute child paths. Scalar lists count as one key.
function paths(rows,prefix='',keys=new Set()){
 for(const row of rows)for(const [key,value] of Object.entries(row)){
  const name=prefix+key;
  if(Array.isArray(value)&&value.length&&value.every(x=>x&&typeof x==='object'))paths(value,name+'[].',keys);
  else if(value&&typeof value==='object'&&!Array.isArray(value))paths([value],name+'.',keys);
  else keys.add(name);
 }
 return keys;
}

export function checkViewSources(part,fields,errors,matched=new Set()){
 const stats={sources:0,keys:0,byTag:{}};
 function compare(id,actual,expected){
  if(equal(actual,expected))stats.sources++;
  else errors.push('MASTER_VIEW_SOURCE:'+id);
 }
 function section(name,json=true){
  try{
   const raw=part(name).trim();
   return json?JSON.parse(raw):raw;
  }catch{errors.push('MASTER_VIEW_SECTION:'+name);}
 }
 const original=section('状态与扩展原始定义');
 const chap={chapterFields,chapterRule,awareness,beats,chances,witness};
 const src=Object.fromEntries(views.map(view=>{
  const preset=createSource(view,0),id=original?.src?.[view]?.id;
  // The factory issues a fresh UUID. Compare the entire preset except its identity.
  if(typeof id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id))errors.push('MASTER_VIEW_ID:'+view);
  return [view,{...preset,id}];
 }));
 const definitions={spref,journey,F,kits,extra,localFields,decks,volumes,chap,phoneTemplate,phoneMemoTemplate,
  DEFAULT_THEATER,src,PRESENTATION_SCHEMAS,PHONE_FORM_TEMPLATES,heart:heartSchema(HEART_WORLD),page:newPage(0),recognition};
 if(Object.keys(original??{}).some(k=>!Object.hasOwn(definitions,k)))errors.push('MASTER_VIEW_SECTION:状态与扩展原始定义');
 for(const [id,value] of Object.entries(definitions))compare(id,original?.[id],value);
 compare('四极及内置资料',section('四极及内置资料'),builtin);
 compare('扩展来源包',section('扩展来源包',false),SOURCE_PACK_YAML.trim());

 const index=new Map(),at=(tag,table,key)=>JSON.stringify([tag,table,key]);
 for(const f of fields){
  if(!f)continue;
  const id=at(f.tag,f.table,f.key);
  index.set(id,index.has(id)?null:f);
 }
 // Only count independently recoverable coordinates. Editor-only controls,
 // request slots and template headings are not inferred from their wording.
 function check(tag,table,key,gate,props={}){
  const field=index.get(at(tag,table,key));
  if(!field||field.gate!==gate||Object.entries({label:key,...props}).some(([k,v])=>field[k]!==v)){
   errors.push('MASTER_VIEW_KEY:'+tag+'.'+table+'.'+key);
   return;
  }
  if(matched.has(field.code))errors.push('MASTER_OVERLAP:'+field.code);
  matched.add(field.code);
  stats.keys++;
  stats.byTag[tag]=(stats.byTag[tag]??0)+1;
 }
 for(const section of journey.sections)for(const f of section.fields)
  check('此刻',section.id,f.id,'同源投影',{label:f.label,kind:f.type,source:f.source+'.'+f.field});
 // Mirrors the static exclusions in fateGroups. Selection and locks remain per instance.
 for(const f of [...F,...localFields]){
  const hidden=f.private||f.page==='私密'||['f029','z18wish','z18excuse'].includes(f.id);
  check('心事',f.scope,f.id,hidden?'私页':'逐人启用',{label:f.name,kind:f.kind,source:f.ask});
 }
 for(const [i,d] of decks.entries()){
  const page=newPage(i);
  for(const [key,label] of Object.entries({public:'公开设定',rule:'底稿规则',first:'初写',later:'续写'}))
   check('命途',d.id,key,key==='public'?'本人可用':'私页',{label,source:d[key]});
  for(const key of ['setup','fields'])for(const [j,[label,source]] of d[key].entries()){
   const live=key==='fields'&&d.live.includes(j+1);
   check('命途',d.id,key+(j+1),live?'只开续填行':'私页',{label,source});
  }
  for(const key of Object.keys(page)){
   if(['options','locks','guide'].includes(key)){
    for(const j of page[key].keys())check('卷控',d.id,key+(j+1),'仅程序',{label:d.fields[j][0]+'·'+key});
   }else if(!['setup','values'].includes(key))check('命途',d.id,key,key==='cue'?'本人获批':'仅程序');
  }
 }
 for(const [j,[label,source]] of chapterFields.entries())
  check('命途','chapterFields',String(j+1),j===10?'本章获批':'私页',{label,source});
 for(const [j,[label,source]] of witness.entries())check('命途','witness',String(j+1),'只开续填行',{label,source});
 // Chapter log and page evidence are distinct. Never alias one to the other.
 for(const key of Object.keys(blankChapter()))if(key!=='log')check('命途','章控',key,'仅程序');
 for(const view of views)for(const key of Object.keys(src[view]))check('扩展',view,key,'分来源');
 for(const [id,template] of Object.entries({phoneTemplate,phoneMemoTemplate}))
  for(const f of template.fields)check('手机',id,f.key,'候选待确认',{row:'memo·'+f.row,label:f.label});
 for(const table of ['poles','axes','tags','corpora','techniques','chains'])
  for(const key of paths(builtin[table]))check('四极',table,key,'选中');
 for(const {id,label,semantics} of builtin.poles)check('四极','人物读数',id,'逐人启用',{label,source:semantics});
 return stats;
}
