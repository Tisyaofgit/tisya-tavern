import {projectJourneyCharacters,projectJourneyInventory,projectJourneyRelations,projectJourneyTimeline,projectJourneyOffstage,displayJourneyReference,journeyFieldVisible,journeyFieldLabel} from './journey-projection.mjs';

const el=(document,tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
function details(document,title,body,className=''){const node=el(document,'details',null,'jo-details'),summary=el(document,'summary',title);node.append(summary);if(body)node.append(body);if(className)node.classList.add(className);return node;}
function openButton(document,label,onOpen){const button=el(document,'button',label,'jo-open');button.type='button';button.onclick=onOpen;return button;}
export function mountJourneyField(document,{label,value,tip}){
 const button=el(document,'button',null,'jo-field');button.type='button';button.dataset.tip=String(tip||label);button.setAttribute('aria-label',label+'：'+value+'。'+String(tip||label));button.setAttribute('aria-expanded','false');button.append(el(document,'small',label),el(document,'strong',value));button.onclick=()=>{const open=button.classList.toggle('is-tip-open');button.setAttribute('aria-expanded',String(open));};return button;
}
function fieldTip(section,history){
 const previous=(history??[]).filter(row=>[row.field,row.key,row.label,row.name].includes(section.name)).at(-1),revision=previous?.afterRevision??previous?.revision??previous?.after_revision??previous?.record_revision;
 return journeyFieldLabel(section.name)+' · 当前有效值'+(revision===undefined?'':' · 最近修订 '+revision);
}
function sectionValue(references,row){const value=displayJourneyReference(references,row);return value==null?'—':String(value);}
function fieldGrid(document,sections,references,history,visible){const grid=el(document,'div',null,'jo-field-grid');for(const section of sections){if(!visible(section))continue;grid.append(mountJourneyField(document,{label:journeyFieldLabel(section.name),value:sectionValue(references,section),tip:fieldTip(section,history)}));}return grid;}
export function mountUserJourneyPanel(document,root,{bundle,protagonist=null,mediaAtlas,onOpen=()=>{}}={}){
 const characters=projectJourneyCharacters(bundle,{protagonist}),main=characters.find(row=>row.protagonist)??characters[0];
 if(!main){root.append(el(document,'p','尚未绑定可读取的主控人物。','jo-empty'));return;}
 const card=details(document,main.name+' · 主控与随身资产');card.open=true;card.append(el(document,'p',main.summary||'当前人物档案'));
 card.append(fieldGrid(document,main.sections,main.references,main.history,section=>journeyFieldVisible(bundle,section.name,main.dossierId)));
 const inventory=projectJourneyInventory(bundle,main.entity),items=el(document,'div',null,'jo-field-grid');
 for(const item of inventory.items){const value=String(item.quantity??'')+(item.unit?' '+item.unit:'');items.append(mountJourneyField(document,{label:item.name,value,tip:[item.storage,item.location,item.container].filter(Boolean).join(' · ')||'当前持有'}));}
 for(const currency of inventory.currencies){const summary=[['余额',currency.balance],['冻结',currency.frozen_deposit],['应收',currency.receivable],['负债',currency.debt]].filter(([,value])=>Number.isFinite(value)&&value!==0).map(([label,value])=>label+' '+value).join(' · ')||'0';items.append(mountJourneyField(document,{label:currency.name,value:summary,tip:'当前货币余额与冻结项目'}));}
 card.append(items);root.append(card);
}
export function mountCharactersJourneyPanel(document,root,{bundle,mediaAtlas,onOpen=()=>{}}={}){
 const characters=projectJourneyCharacters(bundle);if(!characters.length){root.append(el(document,'p','当前还没有已相遇且可读的角色档案。','jo-empty'));return;}
 for(const character of characters){const card=details(document,character.name),heading=el(document,'div','jo-person'),avatar=mediaAtlas.avatar(character.name);if(avatar.url){const image=el(document,'img','jo-avatar');image.src=avatar.url;image.alt=character.name;heading.append(image);}heading.append(el(document,'small',character.protagonist?'主控':'已相遇'));card.prepend(heading);card.append(fieldGrid(document,character.sections,character.references,character.history,section=>journeyFieldVisible(bundle,section.name,character.dossierId)));card.append(openButton(document,'查看完整人设',()=>onOpen('T_CHAR_DOSSIER#'+character.dossierId)));root.append(card);}
}
export function mountRelationsJourneyPanel(document,root,{bundle,mediaAtlas,onOpen=()=>{}}={}){
 const relations=projectJourneyRelations(bundle);if(!relations.length){root.append(el(document,'p','尚未形成可读的双向关系记录。','jo-empty'));return;}
 for(const relation of relations){const card=details(document,relation.name),top=el(document,'div','jo-person'),avatar=mediaAtlas.avatar(relation.avatarName??relation.name);if(avatar.url){const image=el(document,'img','jo-avatar');image.src=avatar.url;image.alt=relation.name;top.append(image);}top.append(el(document,'small',relation.stage));card.prepend(top);for(const axis of relation.axes){const row=el(document,'div','jo-row'),label=el(document,'span',axis.family);row.append(label);const meter=el(document,'span','jo-meter'),positive=axis.family.includes('正面')||axis.family.includes('正向'),tone=positive?'jo-positive':'jo-negative',sign=positive?'+':'−';meter.append(el(document,'span',sign+String(axis.value),tone));row.append(meter);card.append(row);}if(relation.explanation)card.append(el(document,'p',relation.explanation));root.append(card);}
}
export function mountTimelineJourneyPanel(document,root,{bundle,onOpen=()=>{}}={}){
 const timeline=projectJourneyTimeline(bundle);if(!timeline.items.length){root.append(el(document,'p','当前没有已归档且可见的历史事件。','jo-empty'));return;}for(const group of timeline.groups){const title=el(document,'h3',group.label);root.append(title);for(const event of group.items){const item=el(document,'article','jo-timeline-item'),time=el(document,'time',event.time?.label??'时间未明');item.append(time);const body=el(document,'div');body.append(el(document,'strong',event.name),el(document,'p',event.summary));if(event.participants?.length)body.append(el(document,'small','相关：'+event.participants.map(row=>row.name).join('、')));if(event.relations?.length)body.append(openButton(document,'查看关联与证据',()=>onOpen(event.id)));item.append(body);root.append(item);}}
}
export function mountOffstageJourneyPanel(document,root,{bundle}={}){
 const view=projectJourneyOffstage(bundle),summary=el(document,'p',`规则 ${view.diagnostics.rules} · 候选 ${view.diagnostics.pending_tasks} · 时窗 ${view.diagnostics.windows}`);root.append(summary);for(const gauge of view.gauges){const card=details(document,gauge.name+' · '+gauge.entity),row=el(document,'div','jo-row');row.append(el(document,'span',gauge.slot),el(document,'strong',String(gauge.value)+' / '+String(gauge.maximum)));card.append(row);if(gauge.reason)card.append(el(document,'p',gauge.reason));root.append(card);}if(!view.gauges.length)root.append(el(document,'p','当前还没有已登记的对象槽位；规则仍由原有场外服务结算。','jo-empty'));
}
