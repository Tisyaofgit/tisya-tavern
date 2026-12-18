import {bindJourneyTooltip} from './journey-tooltip.mjs';
import {projectJourneyCharacters,projectJourneyConditions,projectJourneyInventory,projectJourneyRelations,projectJourneyTimeline,projectJourneyOffstage,displayJourneyReference,journeyFieldVisible,journeyFieldLabel} from './journey-projection.mjs';

const el=(document,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const present=value=>value!==undefined&&value!==null&&value!=='';
const tipLines=rows=>rows.filter(([,value])=>present(value)).map(([label,value])=>label+'：'+value).join('\n');
function details(document,title,body,className=''){const node=el(document,'details',null,'tisya-journey-details'),summary=el(document,'summary',title);node.append(summary);if(body)node.append(body);if(className)node.classList.add(className);return node;}
function openButton(document,label,onOpen){const button=el(document,'button',label,'tisya-journey-open');button.type='button';button.onclick=onOpen;return button;}
export function mountJourneyField(document,{label,value,tip}){
 const button=el(document,'button',null,'tisya-journey-field');button.type='button';button.dataset.tip=String(tip||label);button.setAttribute('aria-label',label+'：'+value+'。'+String(tip||label));button.setAttribute('aria-expanded','false');button.append(el(document,'small',label),el(document,'strong',value));bindJourneyTooltip(document,button,{text:button.dataset.tip});return button;
}
function fieldTip(section,history){
 const previous=(history??[]).filter(row=>[row.field,row.key,row.label,row.name].includes(section.name)).at(-1),revision=previous?.afterRevision??previous?.revision??previous?.after_revision??previous?.record_revision;
 return journeyFieldLabel(section.name)+' · 当前有效值'+(revision===undefined?'':' · 最近修订 '+revision);
}
function sectionValue(references,row){const value=displayJourneyReference(references,row);return value==null?'—':String(value);}
function fieldGrid(document,sections,references,history,visible){const grid=el(document,'div',null,'tisya-journey-field-grid');for(const section of sections){if(!visible(section))continue;grid.append(mountJourneyField(document,{label:journeyFieldLabel(section.name),value:sectionValue(references,section),tip:fieldTip(section,history)}));}return grid;}
function mountCharacterAgenda(document,card,agenda){
 for(const [title,items,empty]of [['待办',agenda.pending,'暂无待办'],['日常',agenda.daily,'暂无日常记录']]){
  const section=details(document,title);
  if(!items.length)section.append(el(document,'p',empty,'tisya-journey-empty'));
  for(const item of items){
   const row=el(document,'div',null,'tisya-journey-row');
   const cancelled=['取消','过期'].includes(item.status),activity=cancelled?null:item.activity,note=[activity?.status??item.status,Number.isFinite(activity?.minutes)?'耗时 '+activity.minutes+' 分钟':'',Number.isFinite(activity?.remaining)?'尚余 '+activity.remaining+' 分钟':'',activity?.time].filter(Boolean).join(' · ');
   row.append(el(document,'span',item.name),el(document,'span',note));
   section.append(row);
  }
  card.append(section);
 }
}
function mountInventory(document,bundle,entity){
 const inventory=projectJourneyInventory(bundle,entity);if(!inventory.items.length&&!inventory.currencies.length)return null;
 const section=el(document,'section',null,'tisya-journey-inventory');section.append(el(document,'h3','背包与持有','tisya-journey-section-title'));const grid=el(document,'div',null,'tisya-journey-field-grid');
 for(const item of inventory.items){const amount=present(item.quantity)?' × '+item.quantity+(item.unit?' '+item.unit:''):'',button=mountJourneyField(document,{label:'持有物品',value:item.name+amount,tip:tipLines(item.details??[])||'当前持有'});button.classList.add('tisya-journey-item');grid.append(button);}
 for(const currency of inventory.currencies){const summary=[['余额',currency.balance],['冻结',currency.frozen_deposit],['应收',currency.receivable],['负债',currency.debt]].filter(([,value])=>Number.isFinite(value)&&value!==0).map(([label,value])=>label+' '+value).join(' · ')||'0',tip=[['余额',currency.balance],['冻结',currency.frozen_deposit],['应收',currency.receivable],['负债',currency.debt]].filter(([,value])=>Number.isFinite(value)).map(([label,value])=>label+'：'+value).join('\n')||'当前余额 0',button=mountJourneyField(document,{label:'资产',value:currency.name,tip:tip+'\n'+summary});button.classList.add('tisya-journey-currency');grid.append(button);}
 section.append(grid);return section;
}
export function mountUserJourneyPanel(document,root,{bundle,protagonist=null,mediaAtlas,onOpen=()=>{}}={}){
 const characters=projectJourneyCharacters(bundle,{protagonist}),main=characters.find(row=>row.protagonist)??characters[0];
 if(!main){root.append(el(document,'p','尚未绑定可读取的主控人物。','tisya-journey-empty'));return;}
 const card=details(document,main.name+' · 主控与随身资产');card.open=true;card.append(el(document,'p',main.summary||'当前人物档案'));
 card.append(fieldGrid(document,main.sections,main.references,main.history,section=>journeyFieldVisible(bundle,section.name,main.dossierId)));
 const inventorySection=mountInventory(document,bundle,main.entity);if(inventorySection)card.append(inventorySection);
 mountCharacterAgenda(document,card,main.agenda);
 const conditions=projectJourneyConditions(bundle,main.entity);
 if(conditions.length){
  card.append(el(document,'h3','持续状态','tisya-journey-section-title'));const grid=el(document,'div',null,'tisya-journey-field-grid');
  for(const condition of conditions){const tip=tipLines([['持续时间',condition.remaining],['时间基准',condition.timeBasis],['生效点',condition.start],['预计截止',condition.due],['有效性',condition.validity],['状态详情',condition.detail],['行动影响',condition.actionPenalty],['消退条件',condition.relief],['恶化条件',condition.worsening]])||'当前持续状态';const conditionButton=mountJourneyField(document,{label:'状态',value:condition.displayName,tip});conditionButton.classList.add('tisya-journey-condition');grid.append(conditionButton);}
  card.append(grid);
 }
 root.append(card);
}
export function mountCharactersJourneyPanel(document,root,{bundle,mediaAtlas,onOpen=()=>{}}={}){
 const characters=projectJourneyCharacters(bundle);if(!characters.length){root.append(el(document,'p','当前还没有已相遇且可读的角色档案。','tisya-journey-empty'));return;}
 for(const character of characters){const card=details(document,character.name),heading=el(document,'div',null,'tisya-journey-person'),avatar=mediaAtlas.avatar(character.name);if(avatar.url){const image=el(document,'img',null,'tisya-journey-avatar');image.src=avatar.url;image.alt=character.name;heading.append(image);}heading.append(el(document,'small',character.protagonist?'主控':'已相遇'));card.prepend(heading);card.append(fieldGrid(document,character.sections,character.references,character.history,section=>journeyFieldVisible(bundle,section.name,character.dossierId)));const inventorySection=mountInventory(document,bundle,character.entity);if(inventorySection)card.append(inventorySection);mountCharacterAgenda(document,card,character.agenda);card.append(openButton(document,'查看完整人设',()=>onOpen('T_CHAR_DOSSIER#'+character.dossierId)));root.append(card);}
}
export function mountRelationsJourneyPanel(document,root,{bundle,mediaAtlas,onOpen=()=>{}}={}){
 const relations=projectJourneyRelations(bundle);if(!relations.length){root.append(el(document,'p','尚未形成可读的双向关系记录。','tisya-journey-empty'));return;}
 for(const relation of relations){const card=details(document,relation.name),top=el(document,'div',null,'tisya-journey-person'),avatar=mediaAtlas.avatar(relation.avatarName??relation.name);if(avatar.url){const image=el(document,'img',null,'tisya-journey-avatar');image.src=avatar.url;image.alt=relation.name;top.append(image);}top.append(el(document,'small',relation.stage));card.prepend(top);for(const axis of relation.axes){const row=el(document,'div',null,'tisya-journey-row'),label=el(document,'span',axis.family);row.append(label);const meter=el(document,'span',null,'tisya-journey-meter'),positive=axis.family.includes('正面')||axis.family.includes('正向'),tone=positive?'tisya-journey-positive':'tisya-journey-negative',sign=positive?'+':'−';meter.append(el(document,'span',sign+String(axis.value),tone));row.append(meter);card.append(row);}if(relation.explanation)card.append(el(document,'p',relation.explanation));root.append(card);}
}
export function mountTimelineJourneyPanel(document,root,{bundle,onOpen=()=>{}}={}){
 const timeline=projectJourneyTimeline(bundle);if(!timeline.items.length){root.append(el(document,'p','当前没有已归档且可见的历史事件。','tisya-journey-empty'));return;}for(const group of timeline.groups){const title=el(document,'h3',group.label);root.append(title);for(const event of group.items){const item=el(document,'article',null,'tisya-journey-timeline-item'),time=el(document,'time',event.time?.label??'时间未明');item.append(time);const body=el(document,'div');body.append(el(document,'strong',event.name),el(document,'p',event.summary));if(event.participants?.length)body.append(el(document,'small','相关：'+event.participants.map(row=>row.name).join('、')));if(event.relations?.length)body.append(openButton(document,'查看关联与证据',()=>onOpen(event.id)));item.append(body);root.append(item);}}
}
export function mountOffstageJourneyPanel(document,root,{bundle}={}){
 const view=projectJourneyOffstage(bundle);for(const gauge of view.gauges){const card=details(document,gauge.name+' · '+gauge.entity),row=el(document,'div',null,'tisya-journey-row');row.append(el(document,'span','当前数值'),el(document,'strong',String(gauge.value)+' / '+String(gauge.maximum)));card.append(row);if(gauge.reason)card.append(el(document,'p',gauge.reason));root.append(card);}if(!view.gauges.length)root.append(el(document,'p','当前还没有已登记的对象槽位；规则仍由原有场外服务结算。','tisya-journey-empty'));
}
