import {transferStyle,exportPanel,importPanel} from './atlas-transfer-ui.mjs';
import {atlasStyle} from './world-atlas-style.mjs';
import {worldAtlasData} from './world-atlas-data.mjs';

// Keep host controls and the dock in the world drawer. Only the book's
// typography and its local navigation belong to the shadow tree.
export function mountWorldAtlas({body,assetBase,book,frame,leave,current,listGlobalBooks,onCopyToGlobal,readSnapshot,report,onVoice,transfer=null,stats=()=>{},refresh,resume=null,onReturn=()=>{}}){
 const host=body.ownerDocument.createElement('div');
 host.className='tw-atlas';
 body.append(host);
 const root=host.attachShadow({mode:'open'});
 const $=selector=>root.querySelector(selector);
 root.innerHTML='<style></style><div class="app"><aside></aside><main tabindex="-1"></main></div>';
 $('style').textContent=atlasStyle+transferStyle+'.tisya-atlas-voice{display:block;min-height:42px;padding:8px 14px;border:1px solid currentColor;border-radius:9px;margin:10px auto;font:inherit;color:inherit}';
 host.style.setProperty('--sea','url("'+assetBase+'sea.webp")');
 const main=$('main');
 const measure=(n,unit)=>n==null?'':[n,unit].filter(v=>v!=null).join(' ');
 const shortPage=()=>'<article class="quiet">目前只记下了这些。后续资料会随旅程补入。</article>';
 const more=rows=>rows.length>(active.limit||32)?'<button class="action nextPage" data-more="true">继续翻阅</button>':'';
const signs={
 back:'M15 4 7 12l8 8',angle:'m9 5 7 7-7 7',down:'m5 9 7 7 7-7',find:'M16 16 22 22 M18 10A8 8 0 1 0 2 10a8 8 0 1 0 16 0',close:'M5 5 19 19M19 5 5 19',
 book:'M4 19a2 2 0 0 1 2-2h14V3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14M18 17v4M9 3v14M13 7h3M13 10h3',
 pin:'M12 22C9 18 4.5 14 4.5 9a7.5 7.5 0 1 1 15 0c0 5-4.5 9-7.5 13ZM15 9a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 water:'M2 8q2-3 5 0t5 0 5 0 5 0M2 13q2-3 5 0t5 0 5 0 5 0M2 18q2-3 5 0t5 0 5 0 5 0',
 wind:'M2 8h12a3 3 0 1 0-3-3M2 12h17a2 2 0 1 1-2 2M3 16h7a3 3 0 1 1-3 3',
 star:'M12 1C13 9 14 11 22 12 14 13 13 15 12 23 11 15 10 13 2 12 10 11 11 9 12 1Z',
 moon:'M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12ZM17 2q0 5-4 5 4 0 4 5 0-5 4-5-4 0-4-5',
 arrow:'M3 12h18m-6-6 6 6-6 6',step:'M4 8h15l-4-4M20 16H5l4 4',
 badge:'M6 3h12l2 5-8 13-8-13 2-5ZM4 8h16M9 8l3 13 3-13M9 8l3-5 3 5',
 path:'M7 17C-3 6 21 16 17 6M9 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M20 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
 eye:'M2 12Q12-2 22 12 12 26 2 12M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 gate:'M2 9h20M4 6h16L12 2 4 6M6 9v11m12-11v11M3 21h18m-11 0v-8h4v8',
 pages:'M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15',
 check:'m4 12 5 5L20 6',
};
const icon=(s,cls='')=>'<svg aria-hidden="true" class="ico '+cls+'" viewBox="0 0 24 24"><path d="'+signs[s]+'"/></svg>';
const cols=[
 ['人物','person','p0','身世、关系与足迹'],['地点','place','a1','风物与通行路线'],['物品与技艺','asset','a2','器物、技艺与配方'],['世界规则','rule world cycle constant','a0','法则、历法与度量'],['组织与势力','org','a3','成员、职能与往来'],['设施与建筑','site','a4','运转与建造条件'],['事件与记忆','event summary','a5','往事与阶段回顾'],['线索与传闻','clue rumor fact','f5','所见、听闻与查证']
];
const names={person:'人物',place:'地点',asset:'器物',site:'设施',org:'组织',event:'事件',summary:'回顾',rule:'世界法则',world:'世界',cycle:'历法',constant:'度量',clue:'线索',rumor:'传闻',fact:'事实'};
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const no=v=>v===null||v===undefined||v==='';
const para=(v,cls='')=>no(v)?'':String(v).split('\n').map(t=>'<p class="'+cls+'">'+esc(t)+'</p>').join('');
const pic=k=>'<span aria-hidden="true" class="pic '+(k||'none')+'">'+(k?'<img data-image="'+k+'" alt="">':icon('pages'))+'</span>';
const title=t=>'<h3>'+icon('star')+esc(t)+'</h3>';
const attr=(k,v,i='')=>no(v)?'':'<div class="attr"><dt>'+(i?icon(i):'')+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>';
const block=(s,body,cls='')=>!body?'':'<section class="part '+cls+'">'+(s?title(s):'')+body+'</section>';
const citation=s=>s?'<blockquote>'+esc(s)+'</blockquote>':'';
const combo=(...xs)=>xs.filter(x=>!no(x)).join(' · ');
const {rows:records,labels,tags,assets}=book,all=records.filter(r=>r.root),heads=Object.fromEntries(records.map(r=>[r.id,r]));
let historyStack=[],active;
const group=r=>cols.findIndex(c=>c[1].split(' ').includes(r.type));
const collections=cols.map((_,n)=>all.filter(r=>group(r)===n));
const rowsFor=n=>collections[n],by=(t,k,x)=>records.filter(r=>r.type===t&&r.v[k]===x);
const row=id=>heads[id],nm=id=>row(id)?.title||row(id)?.v?.name||row(id)?.v?.title||row(id)?.v?.matrix_name||row(id)?.v?.branch_name||row(id)?.v?.instance_name||'';
function at(r,k){const val=r.v[k];if(no(val))return '';if(tags[r.type]?.[k])return nm(val);if(k==='identified_status'&&val==='identified')return '已鉴定';if(k==='storage_tier'&&val==='TIER_1_EQUIPPED')return '随身装备';if(k==='role'&&val==='participant')return '参与者';return typeof val==='boolean'?(val?'是':'否'):val}
function facts(r,map){return map.map(([label,key,i])=>attr(label,at(r,key),i)).join('')}
function topics(r){
 const v=r.v;
 return {person:combo(at(r,'organization_ref'),v.public_identity),place:combo(at(r,'parent_place_ref')||v.macro_region,v.openness),asset:v.category,org:v.org_type,site:'设施建筑',event:v.time_original_text,summary:'阶段回顾',rule:v.domain,world:v.era_name,cycle:v.kind,constant:'常量',clue:'已见线索',rumor:combo('传闻',v.confirmation_status),fact:combo('事实',v.validation_status)}[r.type]||names[r.type]
}
function rowLink(id,desc,kind=''){
 const r=row(id);return !r?.root?'':'<button class="rowlink '+kind+'" data-id="'+id+'">'+pic(r.art)+'<span class="label"><b>'+esc(nm(id))+'</b><small>'+esc(desc||topics(r))+'</small></span>'+icon('angle')+'</button>';
}
function links(ids,heading='关联档案'){
 return block(heading,[...new Set(ids.filter(id=>id&&id!==active.id))].map(id=>rowLink(id)).join(''),'links')
}
const pairs=(t,k,id,other)=>by(t,k,id).map(r=>r.v[other]);
function hero(r,sub='',style='',above=''){
 const k=r.art;
 return '<div class="hero '+style+(k?'':' noart')+'">'+pic(k)+'<div class="herotext">'+(above?'<small>'+esc(above)+'</small>':'')+'<h2>'+esc(nm(r.id))+'</h2>'+(sub?'<div>'+esc(sub)+'</div>':'')+'</div></div>'
}
function show(body){return '<article>'+body+'</article>'}
function tabs(sections){
 const valid=sections.filter(x=>x[1]);if(!valid.length)return shortPage();
 if(!valid.some(x=>x[0]===active.tab))active.tab=valid[0][0];
 return (valid.length>1?'<div class="tabs">'+valid.map(([n])=>'<button data-part="'+n+'" aria-pressed="'+(n===active.tab)+'">'+n+'</button>').join('')+'</div>':'')+show(valid.find(x=>x[0]===active.tab)[1])
}
function timeline(ids){
 ids=ids.filter(id=>row(id)?.root);return !ids.length?'':'<div class="timeline">'+ids.map(id=>{
  const r=row(id);return '<button data-id="'+id+'"><small>'+esc(r.v.time_original_text||'往事')+'</small><b>'+esc(nm(id))+icon('angle')+'</b>'+para(r.v.spine_digest||r.v.full_process)+'</button>'
 }).join('')+'</div>';
}
// A skill belongs to this learner. Never borrow a different learner's score.
function training(x,target){
 const v=x.v
 return rowLink(target,v.stage)+attr('熟练度',Number.isFinite(v.proficiency)?v.proficiency:null)+para(v.manifest)
}
function person(r){
 const {v,id}=r;
 const ties=records.filter(x=>x.type==='tie'&&[x.v.subject_ref,x.v.target_ref].includes(id)).map(x=>{
  const a=x.v;return '<section class="tie">'+rowLink(a.subject_ref===id?a.target_ref:a.subject_ref,a.nature)+para(a.formation_process)+attr('相处',a.interaction_pattern)+attr('默契',a.tacit_understandings)+'</section>'}).join('');
 const chars=by('talent','char_ref',id).map(x=>training(x,x.v.asset_ref)+para(x.v.workflow)).join('');
 const habits=by('custom','char_ref',id).map(x=>block(x.v.name,para(x.v.actions))).join('');
 const past=timeline(pairs('member','entity_ref',id,'event_ref'));
 const intro=block('小传',para(v.summary))+block('身份与来处',facts(r,[['出生地','birth_place_ref'],['人生阶段','life_stage'],['职责','social_identity_duty'],['所在','current_sub_location']]))+
 block('性情',para(v.core_personality_tags)+para(v.core_contradiction||v.scene_personality_desc)+para(v.value_priorities))+block('心愿',para(v.long_term_goals)+para(v.short_term_plans))+links([v.birth_place_ref,v.organization_ref,...r.links]);
 const behavior=citation(v.signature_quote)+block('仪容',facts(r,[['衣着','habitual_attire'],['姿态','habitual_bearing'],['发色','hair_color'],['目光','gaze_features']]))+block('言谈',para(v.voice)+para(v.diction))+block('日常',para(v.routine)+para(v.likes_with_reasons)+para(v.livelihood))+habits;
 return hero(r,topics(r),'portrait',v.life_stage)+tabs([['生平',intro],['相识',ties],['言行',behavior],['本领',block('本领',para(v.skilled_abilities)+para(v.manifest)+para(v.workflow))+chars],['足迹',past]]);
}
function place(r){
 const {v,id}=r;
 const paths=records.filter(x=>x.type==='path'&&(x.v.from_place_ref===id||(x.v.directionality==='双向'&&x.v.to_place_ref===id)));
 const roads=paths.map(x=>{
 const a=x.v,dest=a.from_place_ref===id?a.to_place_ref:a.from_place_ref;if(!row(dest)?.root)return "";
 return '<button class="route" data-id="'+dest+'"><span class="routeLine">'+icon('pin')+'<b>'+esc(nm(dest))+'</b><em>'+esc(combo(a.travel_mode,measure(a.duration,a.duration_unit)))+'</em>'+icon('angle')+'</span><small>'+esc(combo(measure(a.distance,a.distance_unit),a.pass_condition))+'</small></button>'}).join('');
 return hero(r,v.macro_region||at(r,'parent_place_ref'),'panorama',v.openness)+show(para(v.visual_atmosphere,'lead')+block('从这里出发',roads,'roads')+
 block('当地风物',facts(r,[['光线','light','sun'],['声响','background_sound','water'],['气味','smell','wind'],['常客','common_crowds']]))+
 block('格局与出入',para(v.fixed_layout)+facts(r,[['设施','facilities'],['通行','access_conditions'],['宵禁','curfew_rules']]))+
 links([...r.links,v.parent_place_ref,...by('event','location_ref',id).map(x=>x.id)]));
}
function asset(r){
 const {v,id}=r;
 if(v.category==='技艺'){
  const learn=by('talent','asset_ref',id).map(x=>training(x,x.v.char_ref)+(x.v.confirmed_event_ref?rowLink(x.v.confirmed_event_ref,'施展记录'):'')).join('');
  return hero(r,'技艺','panorama')+show(para(v.identified_full_desc,'lead')+block('施展方法',para(v.usage))+block('时机与代价',attr('前提',v.usage_conditions)+attr('代价',v.usage_cost))+citation(v.narrative_manifest)+block('掌握者',learn)+links(r.links))
 }
 if(v.category==='配方'){
  return hero(r,'手作配方','panorama')+show(para(v.identified_full_desc,'lead')+block('所需材料',by('ingredient','recipe_ref',id).map(x=>rowLink(x.v.asset_ref,combo(x.v.component_role,measure(x.v.quantity,x.v.unit)))).join(''))+block('制法',para(v.usage))+links(r.links))
 }
 const holdings=by('hold','item_ref',id);
 const usedBy=[...pairs('ingredient','asset_ref',id,'recipe_ref'),...by('need','asset_ref',id).map(q=>row(q.v.upgrade_ref)?.v.fac_type_ref)];
 const currentHoldings=holdings.filter(x=>!x.ended);
 const held=currentHoldings.map(({v:h},i)=>{
  const n=h.durability,max=v.max_durability
  const meter=!Number.isFinite(n)||n<0?'':Number.isFinite(max)&&max>0&&n<=max?
   '<div class="meter"><span>耐久</span><progress max="'+max+'" value="'+n+'"></progress><b>'+n+' / '+max+'</b></div>':attr('耐久',n)
  const content=attr('所有人',h.owner_ref)+attr('保管人',h.holder_ref)+attr('现状',h.physical_condition)+meter+
   attr('数量',measure(h.quantity,h.unit))+attr('剩余次数',h.charges)+attr('剩余期限',measure(h.expiry_remaining,h.expiry_unit))
  if(!content&&!h.instance_name)return ''
  return '<section class="holding">'+para(h.instance_name||(currentHoldings.length>1?'第 '+(i+1)+' 件':''))+content+'</section>'
 }).join('')
 const personName=id=>row(id)?.root?'<button class="to" data-id="'+id+'">'+esc(nm(id))+'</button>':esc(nm(id));
 const log=holdings.flatMap(h=>by('move','holding_ref',h.id)).map(x=>{
 const a=x.v;return '<div class="transfer"><small>'+esc(a.direction)+'</small><b>'+personName(a.from_holder_ref||a.from_owner_ref)+icon('arrow')+personName(a.to_holder_ref||a.to_owner_ref)+'</b>'+para(a.reason)+(a.event_ref?rowLink(a.event_ref,'关联事件'):'')+'</div>'}).join('');
 const intro=para(v.identified_full_desc,'lead')+block('持有情况',held)+block('形制',para(v.shape)+attr('材质',v.material))+block('用法',para(v.usage)+attr('条件',v.usage_conditions))+block('来历',para(v.origin)+para(v.narrative_meaning))+block('流通',attr('可交易',at(r,'tradeable')))+links(usedBy,'用在何处')+links(r.links);
 return hero(r,combo(v.category,v.quality_rank),'relic')+tabs([['器物',intro],['流转记录',log]])
}
function rule(r){
 const {v}=r;
 const intro='<div class="edict"><small>'+icon('moon')+esc(v.truth_status)+'</small>'+para(v.proposition)+'</div>';
 const range=facts(r,[['适用范围','applicable_scope'],['成立条件','condition'],['实际效果','effect'],['代价','cost'],['限制','limit'],['例外','exception']]);
 return hero(r,v.domain,'law')+show(intro+block('法则如何生效',range,'clauses')+block('可见现象',para(v.observable_phenomena))+links([...r.links,...by('fact','world_rule_ref',r.id).map(x=>x.id)]))
}
function lore(r){
 const v=r.v;
 if(r.type==='world')return hero(r,v.era_name,'panorama')+show(para(v.core_proposition,'lead')+block('纪年',attr('基准年',v.base_year)+para(v.time_order_rule)+para(v.day_time_units))+links(r.links));
 if(r.type==='cycle')return hero(r,v.kind,'panorama')+show(block('节期',para(v.start_rule)+attr('持续',measure(v.duration_value,v.duration_unit)))+block('仪程',para(v.phase_rules))+block('节日里的变化',para(v.global_effect))+links(r.links));
 return hero(r,'度量','law')+show(block('基准',para(v.text_value,'lead')+para(v.condition))+links([v.rule_ref,...r.links]))
}
function org(r){
 const {v,id}=r;
 const staff=by('person','organization_ref',id).map(x=>rowLink(x.id,x.v.public_identity)).join('');
 const pact=records.filter(x=>x.type==='pact'&&[x.v.subject_org_ref,x.v.target_org_ref].includes(id)).map(x=>rowLink(x.v.subject_org_ref===id?x.v.target_org_ref:x.v.subject_org_ref,x.v.relation_kind)+para(x.v.condition)).join('');
 return hero(r,v.full_name||v.org_type,'standard')+show(citation(v.doctrine)+block('组织概况',facts(r,[['性质','org_type'],['总部','headquarters_ref'],['领袖','leader_ref'],['活动范围','activity_scope']]))+block('职掌',para(v.duty)+para(v.structure)+para(v.controlled_resources))+block('在册成员',staff)+block('往来势力',pact)+block('沿革',para(v.history))+links([v.leader_ref,v.headquarters_ref,...r.links]))
}
function site(r){
 const {v,id}=r;
 const grades=by('grade','fac_type_ref',id).map(x=>{
 const a=x.v;return '<details class="tier" '+(a.level===2?'open':'')+'><summary><i>'+esc(a.level)+'</i>'+esc(a.branch_name)+icon('down')+'</summary>'+para(a.unlocked_function)+(a.capacity?attr('容量',measure(a.capacity,a.capacity_unit)):'')+by('need','upgrade_ref',x.id).map(z=>rowLink(z.v.asset_ref,combo(z.v.purpose,measure(z.v.quantity,z.v.unit)))).join('')+'</details>'}).join('');
 return hero(r,'设施建筑','station')+show(para(v.base_function,'lead')+'<div class="measure">'+[['值守人力',measure(v.maintenance_staff,'人')],['人员席位',measure(v.staff_slots,'席')],['升级层级',by('grade','fac_type_ref',id).length+' 级']].filter(([,b])=>b).map(([a,b])=>'<span>'+esc(a)+'<b>'+esc(b)+'</b></span>').join('')+'</div>'+block('建造与升级',grades)+block('选址与维护',para(v.space_requirement)+para(v.maintenance_period)+para(v.repair_duration))+links(r.links))
}
function eventPage(r){
 const {id,v}=r;
 const people=by('member','event_ref',id).map(x=>'<section class="witness">'+rowLink(x.v.entity_ref,x.v.role==='witness'?'见证者':'参与者')+attr('当时',x.v.then_understanding)+attr('后来',x.v.later_reinterpretation)+'</section>').join('');
 const body=block('缘起',para(v.cause))+block('经过',para(v.full_process))+citation(v.exact_dialogues)+block('结果',para(v.result))+block('余波',para(v.impact));
 return hero(r,at(r,'location_ref'),'memory',v.time_original_text)+show(para(v.spine_digest,'lead')+'<div class="thread">'+body+'</div>'+block('在场的人',people)+links([...r.links,v.location_ref,...['clue','rumor'].flatMap(t=>by(t,'event_ref',id).map(x=>x.id))]))
}
function evidence(r){
 const {v}=r;
 if(r.type==='summary')return hero(r,'阶段回顾','memory')+show(para(v.summary_text,'lead')+block('至今的影响',para(v.ongoing_impact))+timeline(r.links));
 const flag=r.type==='rumor'?v.confirmation_status:r.type==='fact'?v.validation_status:'已发现';
 return hero(r,names[r.type],'evidence')+show('<div class="slip"><div><span>'+icon('eye')+(r.type==='rumor'?'传闻原话':r.type==='fact'?'已知事实':'所见')+'</span><b>'+esc(flag)+'</b></div>'+para(v.shown_content||v.content||v.proposition)+'</div>'+block('传播范围',para(v.spread_scope))+block('查证依据',para(v.evidence))+block('已揭示',para(v.revealed_content))+links([v.event_ref,v.world_rule_ref,...r.links],'追溯关联'))
}
const renderer={person,asset,place,org,site,rule,cycle:lore,constant:lore,world:lore,event:eventPage,summary:evidence,clue:evidence,rumor:evidence,fact:evidence};
const children=new Map();
for(const r of records){
 if(r.root)continue;
 for(const id of new Set(Object.keys(tags[r.type]||{}).map(k=>r.v[k]).filter(Boolean))){
  if(!children.has(id))children.set(id,[]);
  children.get(id).push(r);
 }
}
function family(r){
 const direct=children.get(r.id)??[];
 const nested=direct.flatMap(y=>y.type==='hold'||y.type==='grade'?children.get(y.id)??[]:[]);
 return [...new Set([r,...direct,...nested])];
}
function paper(r){
 const parts=family(r);
 const raw=parts.map((x,i)=>{
 const fields=Object.entries(x.v).filter(([k,v])=>!no(v)&&(!tags[x.type]?.[k]||v!==r.id)).map(([k])=>{
  const other=row(x.v[k]);
  return tags[x.type]?.[k]&&other?.root?rowLink(other.id,labels[x.type][k]):attr(labels[x.type][k],at(x,k))
 }).join('');
 return fields?'<details class="register" '+(!i?'open':'')+'><summary>'+esc(x.label)+(x.v.direction?' · '+esc(x.v.direction):x.v.branch_name?' · '+esc(x.v.branch_name):'')+icon('down')+'</summary>'+fields+'</details>':''}).join('');
 const history=active.tab==='修订记录'?parts.flatMap(x=>book.detail(x.key).history):[];
 const changes=history.length?'<p class="note">'+history.length+' 条可见字段历史</p>'+history.map(h=>block(h.label,attr('时间',h.storyTimeLabel)+attr('原记',h.before)+attr('现记',h.after)+(h.event?rowLink(book.ids.get(h.event.id),'相关事件'):''),'revision')).join(''):'';
 return show('<div class="registerhead"><small>'+esc(book.name)+'　/　'+names[r.type]+'</small><h2>'+esc(nm(r.id))+'</h2></div>')+tabs([['档案字段',(raw||'<p class="note">尚无更多公开字段。</p>')+'<section class="part copy"><button class="action" data-copy="pick">复制可见资料到全局书</button></section>'],['修订记录',changes||'<p class="note">这份档案尚无可见的字段修订。</p>']])
}
const meta=n=>cols[n][0],coverArt=n=>cols[n][2];
function archives(){
 const total=all.length;
 return '<div class="shelf"><div class="topline"><span class="switch">'+icon('pages')+esc(book.name)+'</span><button class="lookup" data-search="1">'+icon('find')+'搜索 '+total+' 条档案</button></div>'+
 '<div class="books">'+cols.map(([label,_,art,sub],i)=>{
 const n=rowsFor(i).length;if(!n)return '';
 return '<button data-g="'+i+'" class="volume">'+pic(coverArt(i))+'<span class="vol"><b>'+label+'</b><small>'+n+' 条</small></span></button>'
 }).join('')+(!total?'<p class="quiet">这段旅程还没有公开档案。人物、地点和物品归档后，会在这里分卷收录。</p>':'')+'</div></div>'
}
function returnBatch(rows){
 const id=active.returnId;
 if(!id)return;
 delete active.returnId;
 const index=rows.findIndex(x=>x.id===id);
 if(index>=(active.limit||32))active.limit=(1+Math.floor(index/32))*32;
}
function category(n){
 const rows=rowsFor(n);const kinds=[...new Set(rows.map(x=>x.type==='asset'?(x.v.category==='配方'||x.v.category==='技艺'?x.v.category:'物品'):names[x.type]))];
 const select=active.select;
 const part=select?rows.filter(x=>names[x.type]===select||x.type==='asset'&&((select==='物品'&&!['技艺','配方'].includes(x.v.category))||x.v.category===select)):rows;
 const filters=kinds.length>1?'<div class="filters">'+['全部',...kinds].map(k=>'<button aria-pressed="'+(k===(select||'全部'))+'" data-pick="'+k+'">'+k+'</button>').join('')+'</div>':'';
 returnBatch(part);
 const lane='type'+n;
 return '<article class="list '+lane+'">'+filters+part.slice(0,active.limit||32).map(x=>{
 const v=x.v;
 const lead=v.public_identity||v.spine_digest||v.proposition||v.content||v.shown_content||v.visual_atmosphere||v.identified_full_desc||v.base_function||v.summary_text||v.duty||v.core_proposition||v.start_rule||v.text_value;
 return '<button class="entry" data-id="'+x.id+'">'+pic(x.art)+'<span class="label"><small>'+esc(topics(x))+'</small><b>'+esc(nm(x.id))+'</b>'+(lead&&!v.public_identity?'<span class="sample">'+esc(lead)+'</span>':'')+'</span>'+icon('angle')+'</button>'}).join('')+more(part)+'</article>'
}
function lookup(){
 return '<article class="lookupPage"><div class="field">'+icon('find')+'<input id="find" type="search" placeholder="搜名称、地点或记得的一句话" aria-label="搜索本档图鉴"></div><div id="matches"></div></article>'
}
function searchNow(){
 active.q=$('#find').value;
 const q=active.q.trim().toLowerCase();
 const relevant=all.filter(x=>!q||[nm(x.id),topics(x),meta(group(x)),...family(x).flatMap(z=>Object.keys(z.v).map(k=>at(z,k)))].join(' ').toLowerCase().includes(q));
 returnBatch(relevant);
 $('#matches').innerHTML='<div class="strip">'+esc(book.name)+' · '+(q?'找到 ':'全部 ')+relevant.length+' 条</div>'+relevant.slice(0,active.limit||32).map(x=>rowLink(x.id,combo(names[x.type],topics(x)!==names[x.type]?topics(x):''))).join('')+more(relevant)+(relevant.length?'':'<p class="note">没有找到匹配的公开记录。</p>');
}
function side(){
 $('aside').innerHTML='<div class="sideHead">图鉴</div><span class="switch">'+icon('pages')+esc(book.name)+'</span><button class="lookup" data-search="1">'+icon('find')+'搜索档案</button><button data-index="1" aria-pressed="'+(active.mode==='landing')+'">全部分类</button>'+
 cols.map(([name],i)=>rowsFor(i).length?'<button data-g="'+i+'" aria-pressed="'+(active.g===i)+'">'+name+'<small>'+rowsFor(i).length+'</small></button>':'').join('')
}
const covers={p0:'people',a1:'places',a2:'items',a0:'rules',a3:'groups',a4:'buildings',a5:'events',f5:'clues'};
let disposed=false,revision=0,cancel,pending=false;
function track(status,...counts){
 pending=status==='collecting';stats(status,...counts);
}
function hydrate(){
 for(const image of main.querySelectorAll('[data-image]')){
  const code=image.dataset.image;
  image.onerror=()=>{const p=image.parentNode;if(!p)return;p.classList.add('none');p.innerHTML=icon('pages')};
  image.src=assets.get(code)||assetBase+'atlas/'+covers[code]+'.webp';
 }
}
function valid(){return !disposed&&current()}
function draw(){
 if(!valid())return;
 cancel?.();cancel=null;if(pending)track('unavailable');
 const version=++revision,live=()=>valid()&&version===revision;
 const {mode,g,id}=active,r=row(id);
 const head={transfer:active.editId?'编辑人物档案':'载入角色',landing:'图鉴',search:'查找档案',category:cols[g]?.[0],detail:cols[g]?.[0],record:'查档'};
 const prev=historyStack.at(-2)?.mode;
 frame({title:head[mode],prev:({transfer:'图鉴',landing:'世界',record:'返回',category:'图鉴',search:'图鉴',detail:prev==='category'?'列表':prev==='search'?'搜索':'返回'})[mode],mode,back,action:mode==='detail'?()=>openView({mode:'record',id,g}):mode==='category'?()=>openView({mode:'search'}):mode==='landing'||mode==='transfer'?null:start});
 main.className=mode;side();
 if(mode==='transfer'){
  const {edition,editId}=active;
  cancel=importPanel({main,book,service:transfer,live,stats:track,edition,editId,shelfPerson:active.shelfPerson,
   refresh:key=>live()&&refresh(key,editId?editTrail():null)});
  return;
 }
 main.innerHTML=mode==='landing'?archives():mode==='category'?category(g):mode==='search'?lookup():mode==='record'?paper(r):renderer[r.type](r);
 if(transfer&&(mode==='landing'||mode==='category'&&cols[g][1]==='person')){
  const launch=elTransfer();
  const list=main.querySelector('.books');
  if(list)list.before(launch);else main.prepend(launch);
 }
 function elTransfer(){
  const launch=body.ownerDocument.createElement('div');launch.className='tisya-atlas-transfer';
  launch.innerHTML='<button type="button" style="width:100%" data-import-person>＋ 载入角色　·　写卡台 / 存档书 / YAML</button>';
  if(mode==='landing'&&transfer.openBookTables){
   const b=body.ownerDocument.createElement('button');
   b.type='button';b.style.width='100%';b.dataset.bookTables='';b.textContent='玩法表单　·　查看与填写世界书数据';
   b.onclick=()=>{if(live())void transfer.openBookTables();};
   launch.append(b);
  }
  return launch;
 }
 if(mode==='detail'){
  const content=main.querySelector('article');
  if(!content?.textContent.trim()){
   content?.remove();
   main.insertAdjacentHTML('beforeend',shortPage());
  }
  if(r.type==='person'&&onVoice){
   const voice=body.ownerDocument.createElement('button');
   voice.type='button';voice.className='tisya-atlas-voice';voice.textContent='角色配音与立绘';
   voice.onclick=()=>{if(valid())onVoice(r.key);};
   main.querySelector('.hero')?.after(voice);
  }
  if(r.images.length>1){
   const gallery=body.ownerDocument.createElement('div');gallery.className='extra';
   for(const url of r.images.slice(1)){
    const img=body.ownerDocument.createElement('img');img.alt='关联插画';img.loading='lazy';img.src=url;gallery.append(img);
   }
   main.querySelector('article').append(gallery);
  }
 }
 if(mode==='detail'||mode==='record'){
  if(transfer&&r.type==='person'&&r.key.startsWith('T_CHAR_DOSSIER#')){
   const editor=body.ownerDocument.createElement('div');editor.className='tisya-atlas-transfer';
   const edit=body.ownerDocument.createElement('button');edit.type='button';edit.style.width='100%';
   edit.dataset.editPerson='';edit.textContent='编辑人物档案';
   edit.onclick=()=>{if(live())openView({mode:'transfer',editId:r.key.slice(r.key.indexOf('#')+1)})};
   editor.append(edit);
   const top=main.querySelector('.hero,.registerhead');if(top)top.after(editor);else main.prepend(editor);
  }
  const box=exportPanel({main,book,r,readSnapshot,live,stats:track,service:transfer});
  const target=main.querySelector('.hero,.registerhead');if(target)target.after(box);else main.prepend(box);
 }
 if(mode==='search'){
  const input=$('#find');input.value=active.q||'';searchNow();
  input.oninput=()=>{active.limit=32;searchNow();hydrate();main.scrollTop=0};
  if(!active.q)input.focus({preventScroll:true});
 }
 hydrate();main.scrollTop=active.pos||0;
}
function openView(v){
 if(historyStack.length)active.pos=main.scrollTop;
 historyStack.push(v);active=v;draw();
}
function focusEntry(id){
 if(!id||!['category','search'].includes(active.mode))return;
 const button=main.querySelector('button[data-id="'+id+'"]');
 const target=button||$('#find')||main;
 target.focus({preventScroll:true});
 const bounds=main.getBoundingClientRect(),rect=target.getBoundingClientRect();
 if(rect.top<bounds.top||rect.bottom>bounds.bottom)target.scrollIntoView?.({block:'nearest'});
}
function back(){
 if(historyStack.length<=1){leave();return}
 const previous=historyStack.pop();active=historyStack.at(-1);
 if(previous.id&&['category','search'].includes(active.mode))active.returnId=previous.id;
 draw();
 focusEntry(previous.id);
}
function start(){historyStack=[];openView({mode:'landing'})}
// Only the current edit may carry its route through a fresh reader projection.
// r0, r1, ... belong to one projection and can change when a row moves.
function editTrail(){
 return historyStack.slice(0,-1).map(({mode,g,q,select,limit,pos,tab,id})=>({
  mode,g,q,select,limit,pos,tab,key:row(id)?.key
 }));
}
function restoreEdit({key,trail}){
 if(!trail?.length)return openRecord(key);
 const next=[];
 for(const {key:source,...entry} of trail){
  if(source){
   const fresh=row(book.ids.get(source));
   if(!fresh?.root||fresh.key!==source)break;
   entry.id=fresh.id;entry.g=group(fresh);
  }
  next.push(entry);
 }
 const complete=next.length===trail.length&&trail.at(-1).key===key;
 if(!complete)while(next.length>1&&next.at(-1).id)next.pop();
 historyStack=next;active=next.at(-1);draw();
 if(!complete)($('#find')||main).focus({preventScroll:true});
 onReturn(complete?'available':'empty',next.length);
}
function openRecord(key){
 const item=row(book.ids.get(key));
 if(!item)return false;
 if(!item.root){
  const parent=Object.keys(tags[item.type]||{}).map(key=>row(item.v[key])).find(x=>x?.root);
  if(!parent)return false;
  openView({mode:'record',id:parent.id,g:group(parent)});return true;
 }
 openView({mode:'detail',id:item.id,g:group(item)});return true;
}
async function copy(button){
 const seq=revision,area=$('.copy'),r=row(active.id);
 if(button.disabled||!area)return;
 button.disabled=true;
 const live=()=>valid()&&seq===revision;
 const message=text=>{if(live())area.textContent=text};
 try{
  if(button.dataset.copy==='pick'){
   const names=await listGlobalBooks();
   if(!live())return;
   if(!names.length)return message('当前没有可复制到的全局书。');
   const select=body.ownerDocument.createElement('select');select.setAttribute('aria-label','全局目标书');
   for(const name of names){const option=body.ownerDocument.createElement('option');option.value=name;option.textContent=name;select.append(option)}
   area.prepend(select);button.textContent='确认复制到全局书';button.dataset.copy='commit';button.disabled=false;return;
  }
  const targetBook=area.querySelector('select').value;
  const fresh=worldAtlasData(await readSnapshot());
  if(!live())return;
  const visible=fresh.rows.find(x=>x.key===r.key&&x.root);
  if(!visible||JSON.stringify(fresh.detail(r.key).record)!==JSON.stringify(book.detail(r.key).record))return message('档案已变化，请重新打开后再复制。');
  const result=await onCopyToGlobal({archiveId:r.key,targetBook,visibleValues:fresh.detail(r.key).record.keys});
  message(result?.status==='reused'?'已存在同源条目，未重复复制。':'已复制到全局书，原档保留。');
 }catch{if(live()){report('copy');message('复制失败，请检查存档和目标书后重试。')}}
}
root.addEventListener('click',ev=>{
 const b=ev.target.closest('button');if(!b||!valid())return;
 const {id,g,search,index,part,pick,more}=b.dataset;
 if(b.hasAttribute('data-import-person'))return openView({mode:'transfer'});
 if(b.dataset.copy)return void copy(b);
 if(search)return openView({mode:'search'});
 if(index)return start();
 if(g!==undefined)return openView({mode:'category',g:Number(g)});
 if(id&&row(id)?.root)return openView({mode:'detail',id,g:group(row(id))});
 if(part){
  active.pos=Math.min(main.scrollTop,$('.tabs').previousElementSibling.offsetHeight);
  active.tab=part;draw();return;
 }
 if(more){active.pos=main.scrollTop;active.limit=(active.limit||32)+32;draw();return}
 if(pick){active.select=pick==='全部'?null:pick;active.limit=32;active.pos=0;draw()}
});
start();
if(resume){restoreEdit(resume);resume=null;}
return {openRecord,openShelfPerson:shelfPerson=>{
 if(!valid()||!transfer)return false;
 openView({mode:'transfer',shelfPerson});return true;
},openEdition:edition=>{if(valid()&&transfer)openView({mode:'transfer',edition})},back(){if(historyStack.length<=1)return false;back();return true},dispose(){disposed=true;cancel?.();host.remove()}};
}
