import {preferenceExtensionPacks} from './tag-system.mjs';
import {MAIN_PROPOSAL_TABLE_IDS} from './main-proposals.mjs';

export async function readPreferenceAudit(service){
 const [story,global]=await Promise.all([service.readDatabase(),service.readGlobalPreferences?.()??Promise.resolve(null)]),active=[];
 for(const [scope,bundle]of[['story',story],['global',global]]){
  if(!bundle?.state)continue;
  for(const [id,row]of Object.entries(bundle.state.tables.T_PREF_SCOPES??{})){
   if(row.values?.enabled===false||['extension_pack','projection_setting','workshop_pack','native_plugin'].includes(row.values.owner_type))continue;
   active.push({id,scope,name:String(row.values?.name??id),state:String(row.values?.confirmation_state??'用户明确')});
  }
 }
 const pending=[];
 for(const table of MAIN_PROPOSAL_TABLE_IDS)for(const [id,row]of Object.entries(story?.state?.tables?.[table]??{}))if(['pending','redraw_pending'].includes(row.values?.proposal_status))pending.push({table:table.replace('T_PROP_','').toLowerCase(),id,status:String(row.values?.proposal_status),name:String(row.values?.name??row.values?.target_ref??id)});
 const packs=[...preferenceExtensionPacks(global?.state??{}),...preferenceExtensionPacks(story?.state??{})],uniquePacks=[...new Map(packs.map(pack=>[pack.manifest?.package??pack.manifest?.name??pack.manifest?.id??pack,pack])).values()],count=key=>uniquePacks.reduce((sum,pack)=>sum+(Array.isArray(pack[key])?pack[key].length:0),0);
 const tags={packs:uniquePacks.length,poles:count('poles'),axes:count('axes'),corpora:count('corpora'),techniques:count('techniques'),chains:count('chains'),tags:count('tags')};
 return {active,pending,tags};
}
export function mountPreferenceAudit(document,root,{service,onOpenPreferences=()=>{}}={}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;},summary=el('section');summary.className='tisya-preference-audit';root.append(summary);let alive=true;
 async function draw(){
  const audit=await readPreferenceAudit(service);if(!alive)return;
  summary.replaceChildren();
  summary.append(el('h3','偏好与四极标签审计'));
  summary.append(el('p',audit.active.length+' 条生效偏好 · '+audit.pending.length+' 条待审提案'));
  summary.append(el('p','标签包 '+audit.tags.packs+' · 四极 '+audit.tags.poles+' · 四极轴 '+audit.tags.axes+' · 语料 '+audit.tags.corpora+' · 技法 '+audit.tags.techniques+' · 执行链 '+audit.tags.chains+' · 标签 '+audit.tags.tags));
  const list=el('div');for(const row of audit.pending){const item=el('article');item.append(el('strong',row.name),el('small',row.table+' · '+row.status));list.append(item);}summary.append(list);
  const open=el('button','打开世界偏好与四极标签');open.type='button';open.onclick=onOpenPreferences;summary.append(open);
  if(!audit.pending.length)summary.append(el('p','当前没有待审偏好提案；新提案会先进入这里，不会直接生效。'));
 }
 void draw().catch(error=>{summary.textContent=error.message;});return {refresh:draw,dispose(){alive=false;summary.remove();}};
}
