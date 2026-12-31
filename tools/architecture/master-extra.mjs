// Exercise the public contracts with synthetic input only. No host, storage,
// generation, or imports from the uncompiled edition. Return coordinates only.
import {createSource,normalizePlan,theaterConfig} from '../../engine/extension-sources.mjs';
import {compileSourceGroups} from '../../engine/extension-generation.mjs';
import {theaterPrompt} from '../../engine/theater.mjs';
import {phoneTargets} from '../../engine/phone-targets.mjs';
import {createCompanion} from '../../engine/companion-service.mjs';
import {defaults,readHandset} from '../../engine/companion-policy.mjs';
import {builtinExtensionDefinitions,compileExtensionPreferences,EXTENSION_PREFERENCE_TABLE as prefs}
 from '../../extension-preferences.mjs';
import {EXTENSION_BLOCK_SCHEMA as block,EXTENSION_ITEM_SCHEMA as item} from '../../extension-presentation.mjs';
import {matrixPresentationProjections,publicExtraInstructions} from '../../extension-host.mjs';

const requireValue=ok=>{if(!ok)throw Error('MASTER_EXTRA_EVIDENCE')};
const scope={worldId:'w',ownerId:'p'};
const topics=[{topic:'probe'}];
const media={enabled:true,kinds:['portrait']};

function groupEvidence(add){
 const state={runtime:{scope:{world_ref:'w',branch_ref:'b',session_ref:'s'},turn_order:[]},
  schema:{[block.id]:block,[item.id]:item},tables:{[prefs]:{},T_STATIC_WORLDS:{w:{values:{name:'w'}}},
   T_SYS_ENTITIES:{p:{values:{name:'p'}}}}};
 const plan=(view,options)=>{
  const row={name:'test',text:'probe',mode:'pin',n:1};
  const source={...createSource(view,0),id:view,columns:{mode:'fixed',extra:0,free:false,rows:[row]},
   flavors:{extra:0,rows:[row]},...options};
  const source_plan=normalizePlan(view,{enabled:true,sources:[source]});
  state.tables[prefs][view]={values:{view_id:view,world_ref:'w',owner_ref:'p',source_plan,topic_preferences:topics}};
  return source_plan;
 };
 const definition='engine/extension-sources.mjs';
 const request='engine/extension-generation.mjs';
 const forum=plan('forum',{receipt:'旁听',postMin:13,postMax:42,replyMin:4,replyMax:28}).sources[0];
 const chat=plan('danmaku',{mode:'levels',levels:['L1'],min:3,max:11}).sources[0];
 const theater=plan('theater',{count:2});
 const compile=()=>compileSourceGroups(state,scope,{media:{forum:media,danmaku:media}});
 const grouped=compile();
 const config=JSON.parse(grouped.prompt.split('\n')[1]);
 const select=(data,view)=>data.views.find(x=>x.view===view);
 for(const s of [forum,chat]){
  const view=select(config,s.view),r=view.sources[0];
  requireValue(r.栏目.length&&r.口味.length&&r.source&&r.access.mode===s.mode&&Array.isArray(r.evidence));
  requireValue(view.media.enabled&&view.topics[0].topic==='probe');
  add(s.view,'columns flavors',definition,'editor','normalizePlan');
  add(s.view,'source access evidence topics media',request,'request','compileSourceGroups');
 }
 const f=select(config,'forum').sources[0],d=select(config,'danmaku').sources[0];
 requireValue(f.access.主控===forum.receipt&&d.access.levels[0]==='L1'&&d.access.channels);
 requireValue(f.posts===forum.posts&&f.replies.count===forum.replies&&f.replies.mode===forum.distribution&&d.count===chat.count);
 add('来源','mode levels channels 主控 posts replies.count replies.mode count',request,'request','compileSourceGroups');
 // These six labels describe ordered bounds in the request, not object members.
 for(const [id,v,lo,hi] of [['postChars',f,forum.postMin,forum.postMax],
    ['replyChars',f,forum.replyMin,forum.replyMax],['chars',d,chat.min,chat.max]]){
  requireValue(Array.isArray(v[id])&&v[id].length===2&&v[id][0]===lo&&v[id][1]===hi);
  add('来源',id+'.min '+id+'.max',request,'request','compileSourceGroups');
 }
 // Public and tier-restricted settings are mutually exclusive.
 const visible=plan('danmaku',{receipt:'喊话'}).sources[0];
 const publicGroups=compile();
 requireValue(select(JSON.parse(publicGroups.prompt.split('\n')[1]),'danmaku').sources[0].access.主控===visible.receipt);
 for(const view of ['forum','danmaku'])add(view,'receipt',definition,'editor','normalizePlan');
 const xml=publicExtraInstructions(publicGroups,[]);
 requireValue(xml.includes('<line at="P1" author="昵称">'));
 add('danmaku','at','extension-host.mjs','template','publicExtraInstructions');

 const settings=theaterConfig(theater);
 requireValue(settings.sourceName===theater.sources[0].name&&settings.count===2&&settings.columns&&settings.flavors);
 add('theater','columns flavors count sourceName',definition,'editor','theaterConfig');
 const people=new Map([['c',{id:'c',dossier:'d',name:'probe',level:'在场焦点'}]]);
 requireValue(theaterPrompt(settings,{people},{}).split('\n').some(x=>x.startsWith('候选角色 ["probe"]')));
 add('theater','候选角色','engine/theater.mjs','request','theaterPrompt');
 const target=phoneTargets({state},scope,[],null,'w').find(t=>t.kind==='theater');
 requireValue(target.evidence.includes(settings.direction));
 add('theater','evidence','engine/phone-targets.mjs','request','phoneTargets');
 // Generic extension settings have a separate path from grouped audience access.
 const definitionRow=builtinExtensionDefinitions().find(d=>d.view==='theater');
 const compiled=compileExtensionPreferences({enabled:true,view_id:'theater',enabled_kinds:['theater'],
  extension_book:'b',extension_uid:'t',extension_digest:'test',generate_count:1,
  media_enabled:true,media_kinds:media.kinds,topic_preferences:topics},
  {definitions:[{book:'b',uid:'t',digest:'test',definition:definitionRow}]});
 const out=JSON.parse(compiled.prompt.split('\n')[1]);
 requireValue(out.view==='theater'&&out.media.enabled&&out.topics[0].topic==='probe');
 add('theater','topics media','extension-preferences.mjs','request','compileExtensionPreferences');
}

function projections(add){
 for(const kind of ['forum','theater','danmaku']){
  const tables={[block.id]:{b:{values:{kind,title:'t',text:'b',visibility:'public'}}},
   [item.id]:{i:{values:{block_ref:'b',text:'message',author_ref:'a',floor:2,quote_floor:1,visibility:'public'}}},
   T_SYS_ENTITIES:{a:{values:{name:'actor'}}}};
  const snap={state:{tables},contextKey:'c',snapshotId:'s'};
  const read=()=>matrixPresentationProjections(snap,{contextKey:'c',sourceId:'s',
   requests:[{kind,reference:{tableId:block.id,recordId:'b'}}]}).projections;
  const p=read()[0].value,i=p.items[0];
  requireValue(p.title==='t'&&p.text==='b'&&i.author==='actor'&&i.text==='message'&&i.floor===2&&i.quote.floor===1);
  tables[item.id].i.values.visibility='private';
  requireValue(!read()[0].value.items.length);
  add(kind,{forum:'author text title floor quote_floor',danmaku:'author text',theater:'title text'}[kind],
   'extension-host.mjs','projection','matrixPresentationProjections');
 }
}

function handset(add){
 const recipient={key:'p',fields:{name:'probe'},origins:{}};
 const targets=[{kind:'app',label:'feed',id:'a',evidence:[]}];
 const options=defaults();options.views.phone='main';
 const queue=[{id:'q',lane:'main',thread:['app','p']}];
 const agent=createCompanion({locked:f=>f,value:(_,name)=>name==='companion'?{options,queue}:undefined,
  directory:()=>({rows:[recipient,{self:true,fields:{name:'local'}}]}),turnTargets:()=>targets,
  index:()=>({rows:[{id:'q',pending:true,lane:'main',side:'out',text:'probe'}]}),
  conversation:()=>[],confirmedMemos:()=>[],assertApp:()=>({name:'app'})});
 const packet=agent.before({state:{tables:{}}});
 const line=packet.directions[0].content.split('\n').find(x=>x.startsWith('[本轮资料] '));
 const input=JSON.parse(line.slice('[本轮资料] '.length));
 requireValue(input.待回.应用==='app'&&input.清单[0].编号===1);
 add('handset','待回 应用 清单','engine/companion-service.mjs','request','createCompanion.before');
 const reply='<handset><sms>test</sms><memo>【手机纪要／1】\n1 交流：memo</memo><item n="1">feed</item></handset>';
 const parse=text=>readHandset(text,{recipient,targets,privateTexts:[]},true);
 const result=parse(reply);
 requireValue(result.text==='test'&&result.archive.status==='pending'&&result.archive.memo.exchange==='memo'&&
  result.items[0].target==='a'&&parse(reply.replace('n="1"','n="2"')).itemsInvalid);
 add('handset','sms memo item n','engine/companion-policy.mjs','receipt','readHandset');
}

export function extraEvidence(){
 const rows=[];
 function add(table,keys,source,kind,via){
  const tag=table==='handset'?'手机':'扩展';
  for(const key of keys.split(' '))rows.push({tag,table,key,source,kind,via});
 }
 try{
  groupEvidence(add);
  projections(add);
  handset(add);
 }catch{throw Error('MASTER_EXTRA_EVIDENCE')}
 return rows;
}
