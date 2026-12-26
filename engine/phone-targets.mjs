// Full body context is separate from public extras and scoped to selected
// audience targets. Neither private records nor phone messages are added.
import {nightScope,columnCounts,columnSeed,projectSource,storyMacros} from './extension-topics.mjs';
import {stableId} from './common.mjs';
import {audienceScope,normalizePlan,sourcePlanOf} from './extension-sources.mjs';
import {compileSourceGroups,sourceEvidence} from './extension-generation.mjs';
import {EXTENSION_PREFERENCE_TABLE,normalizeExtensionPreferences} from '../extension-preferences.mjs';

const labels={forum:'论坛',danmaku:'弹幕',theater:'小剧场',news:'新闻',rumor:'传闻',notice:'公告',messages:'消息',settlement:'结算'};
const excerpt=v=>String(v??'').trim().slice(0,480);
export function phoneTargets(db,requested,apps,contact,world){
 const output=[];
 const add=(kind,label,materials,ref,appKey,style='')=>{
  const evidence=materials.slice(0,3).map(excerpt).filter(Boolean);
  if(!evidence.length)return;
  output.push({id:stableId([kind,label,ref,evidence,style]),kind,label,evidence,style,...(appKey?{appKey}:{})});
 };
 for(const a of apps){
  if(a.type!=='feed'||a.contact&&contact!==null&&a.contact!==contact)continue;
  add('app',a.name,a.items.slice(0,2).map(v=>v.title+' · '+v.body),a.key,a.key);
 }
 const state=db?.state,rows=state?.tables?.[EXTENSION_PREFERENCE_TABLE];
 if(!rows||!Object.keys(rows).length)return output;
 const scope=audienceScope(state,requested);
 if(!scope.worldId||!state.tables.T_STATIC_WORLDS?.[scope.worldId])return output;
 const selected=new Map();
 for(const row of Object.values(rows)){
  let p;
  try{p=normalizeExtensionPreferences(row)}catch{continue}
  if(!p.view_id||p.owner_ref!==scope.ownerId||p.world_ref!==scope.worldId||p.output_config_ref!==scope.outputConfigId)continue;
  selected.set(p.view_id,selected.has(p.view_id)?null:{row,p});
 }
 const names=storyMacros(state,scope,requested.storyBinding);
 const schedule=source=>source.columns||source.flavors||source.view==='theater'&&source.count!=null
  ?{schedule:{source,names,...(source.flavors?.night?{nightKey:nightScope(state,scope,requested.storyBinding)}:{}),seed:columnSeed(state,scope),total:columnCounts(source).total}}:{};
 const grouped=compileSourceGroups(state,requested,{contextKey:db.contextKey,publicOnly:true});
 for(const {source,template,view,publicTexts,access,body,stamp}of grouped.groups.values()){
  if(!selected.get(view)||!source.show)continue;
  const label=labels[view]+' · '+source.name;
  const style=[source.identity,source.style,source.voice,source.focus].filter(Boolean).join(' · ').slice(0,400);
  // Origin checks bind each saved bulletin to its own turn. Changing
  // today's body must not invalidate every earlier item in a chapter.
  const evidence=publicTexts.map(excerpt).filter(Boolean);
  const ref=[source.id,source.version];
  const originalStyle=[template.identity,template.style,template.voice,template.focus].filter(Boolean).join(' · ').slice(0,400);
  const id=stableId([view,labels[view]+' · '+template.name,evidence.length?ref:[...ref,stamp,access],evidence,originalStyle]);
  output.push({id,kind:view,label,style,evidence,body,access,...schedule(source)});
 }
 let evidence;
 for(const [view,entry]of selected){
  if(!entry||grouped.claimed.has(view))continue;
  const {p,row}=entry;
  if(view==='theater'&&sourcePlanOf(row)){
   try{
    const plan=normalizePlan(view,sourcePlanOf(row)),active=plan.sources.find(s=>s.enabled);
    if(plan.enabled&&active&&columnCounts(active).total){
     const allowed={...names,actor:active.cast.startsWith('player_')&&active.timeline!=='offstage'?names.actor:''};
     const source=projectSource(active,allowed);
     add(view,labels[view]+' · '+active.name,[world,active.direction,active.timeline],[source.id,source.version]);
     output.at(-1).label=labels[view]+' · '+source.name;
     output.at(-1).evidence=[world,source.direction,source.timeline].map(excerpt).filter(Boolean);
     const opts=schedule(source);
     if(opts.schedule)output.at(-1).schedule={...opts.schedule,names:allowed};
    }
   }catch{ /* An ambiguous or invalid selection grants no item. */ }
   continue;
  }
  if(!p.enabled||!p.generate_count||!p.display_limit||!p.enabled_kinds.length)continue;
  // Only references to explicitly published material may cross into a phone
  // turn. Do not expand book entries, private records or arbitrary table fields.
  if(!p.world_sources.length)continue;
  evidence??=sourceEvidence(state,scope,db.contextKey).filter(r=>r.kind==='public');
  const allowed=evidence.filter(v=>p.world_sources.some(s=>s.kind==='record'&&s.snapshotId===undefined&&s.revision===undefined&&
   s.tableId===v.tableId&&s.recordId===v.recordId));
  add(view,labels[view],allowed.map(v=>v.text),[p.row_uuid,allowed.map(v=>v.ref)]);
 }
 return output;
}
