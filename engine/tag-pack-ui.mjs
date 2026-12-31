import {buildWorldTagPack,compileTagProjection,createTagRegistry,validateExtensionPack} from './tag-system.mjs';
function validatePack(pack){
 const errors=validateExtensionPack(pack,{allowDisabled:true});
 if(!errors.length)try{createTagRegistry([{...pack,enabled:true}]);}
 catch{errors.push('标签术语或成长方向有冲突，请核对现有词条及引用。');}
 return errors;
}

const CSS=`
.tisya-tag-pack-editor{display:grid;gap:14px;min-width:0;color:var(--tisya-text,#e7e4d5)}
.tisya-tag-pack-summary{display:grid;gap:8px;padding:16px;border:1px solid #c8b78555;border-radius:12px;background:var(--tisya-surface,#153c2e)}
.tisya-tag-pack-summary>strong{font-size:18px;font-weight:500}.tisya-tag-pack-summary>small{opacity:.75;overflow-wrap:anywhere}
.tisya-tag-pack-tools{display:grid;grid-template-columns:minmax(0,1fr) minmax(130px,auto);gap:8px;min-width:0}.tisya-tag-pack-tools input,.tisya-tag-pack-tools select{min-width:0;width:100%;box-sizing:border-box}
.tisya-tag-pack-filters{display:flex;flex-wrap:wrap;gap:7px}.tisya-tag-pack-filters button{min-height:34px;padding:6px 10px}
.tisya-tag-pack-list{display:grid;gap:10px;min-width:0}.tisya-tag-card{min-width:0;border:1px solid #c8b78544;border-radius:12px;overflow:hidden;background:var(--tisya-surface,#102d23)}
.tisya-tag-card>summary{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:14px;cursor:pointer}.tisya-tag-card-title{display:grid;gap:3px;min-width:0}.tisya-tag-card-title>strong{font-weight:500;overflow-wrap:anywhere}.tisya-tag-card-title>small{opacity:.65;overflow-wrap:anywhere}
.tisya-tag-card-status{display:inline-flex;align-items:center;justify-content:center;min-width:52px;padding:3px 9px;border:1px solid #c8b78555;border-radius:999px;font-size:12px;white-space:nowrap}.tisya-tag-card[data-status=candidate] .tisya-tag-card-status{color:#e6c58a}.tisya-tag-card[data-status=disabled] .tisya-tag-card-status{opacity:.6}
.tisya-tag-card-body{display:grid;gap:12px;padding:0 14px 14px}.tisya-tag-card-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.tisya-tag-card-fields label{display:grid;gap:5px;font-size:12px;opacity:.85}.tisya-tag-card-fields input,.tisya-tag-card-fields select{min-width:0;width:100%;box-sizing:border-box}
.tisya-tag-card-meta{display:flex;flex-wrap:wrap;gap:6px;min-width:0}.tisya-tag-card-meta>span{padding:3px 8px;border:1px solid #ffffff22;border-radius:6px;font-size:11px;overflow-wrap:anywhere}.tisya-tag-card-meta>span[data-meta=condition]{border-color:#c8b78577;color:#e2c98a}
.tisya-tag-card pre{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;min-width:0}.tisya-tag-card-actions{display:flex;flex-wrap:wrap;gap:8px}.tisya-tag-card-actions>*{max-width:100%;min-width:0}
@media(max-width:560px){.tisya-tag-pack-tools{grid-template-columns:1fr}.tisya-tag-card>summary{grid-template-columns:minmax(0,1fr)}.tisya-tag-card-status{justify-self:start}}
`;
const statusLabel={enabled:'启用',candidate:'候选',disabled:'停用'};

export function mountTagPackEditor(document,root,{value,onChange,world={}}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn)=>{const b=el('button',text);b.type='button';b.className='menu_button';b.onclick=fn;return b;};
 let pack=typeof value==='string'?JSON.parse(value||'{}'):structuredClone(value),query='',filter='all';
 function draw(){
  root.replaceChildren();if(!pack)return;
  const box=el('div',null,'tisya-tag-pack-editor'),style=el('style');style.textContent=CSS;box.append(style);
  const errors=validatePack(pack),summary=el('section',null,'tisya-tag-pack-summary');
  const title=el('strong',pack.manifest?.name??'配套 Tags'),meta=el('small',(pack.tags?.length??0)+' 个标签 · '+(errors.length?'校验失败':'结构有效')+' · '+(pack.manifest?.namespace??''));summary.append(title,meta);if(errors.length)summary.setAttribute('role','alert');box.append(summary);
  const tools=el('section',null,'tisya-tag-pack-tools'),search=el('input');search.placeholder='搜索名称、ID、归属、语义槽或条件';search.value=query;search.setAttribute('aria-label','标签包搜索');search.oninput=()=>{query=search.value;drawList();};tools.append(search);
  const select=el('select');select.setAttribute('aria-label','标签状态筛选');for(const [key,label]of [['all','全部状态'],['enabled','启用'],['candidate','候选'],['disabled','停用']]){const option=el('option',label);option.value=key;select.append(option);}select.value=filter;select.onchange=()=>{filter=select.value;drawList();};tools.append(select);box.append(tools);
  const filters=el('div',null,'tisya-tag-pack-filters');for(const [key,label]of [['all','全部'],['enabled','启用'],['candidate','候选'],['disabled','停用']]){const b=button(label,()=>{filter=key;drawList();});b.setAttribute('aria-pressed',String(filter===key));filters.append(b);}box.append(filters);
  const list=el('section',null,'tisya-tag-pack-list');list.setAttribute('role','list');box.append(list);root.append(box);
  function drawList(){
   const q=query.trim().toLocaleLowerCase(),tags=(pack.tags??[]).filter(tag=>(filter==='all'||tag.status===filter)&&(!q||[tag.id,tag.label,tag.slot,tag.trigger?.condition_ref,...(tag.owners??[]),...(tag.scopes??[])].join(' ').toLocaleLowerCase().includes(q)));
   list.replaceChildren();
   for(const tag of tags){
    const card=el('details',null,'tisya-tag-card');card.dataset.status=tag.status;card.dataset.tagId=tag.id;card.setAttribute('role','listitem');card.open=tag.status==='enabled';
    const summary=el('summary'),title=el('span',null,'tisya-tag-card-title');title.append(el('strong',tag.label),el('small',tag.id+' · '+(tag.slot??'未分类')));summary.append(title,el('span',statusLabel[tag.status]??tag.status,'tisya-tag-card-status'));card.append(summary);
    const body=el('div',null,'tisya-tag-card-body'),fields=el('div',null,'tisya-tag-card-fields');
    const nameLabel=el('label','标签名称'),name=el('input');name.value=tag.label;name.setAttribute('aria-label','标签名称');name.oninput=()=>{tag.label=name.value;onChange(JSON.stringify(pack));};nameLabel.append(name);fields.append(nameLabel);
    const statusField=el('label','状态'),status=el('select');for(const x of ['enabled','candidate','disabled']){const option=el('option',{enabled:'启用',candidate:'候选',disabled:'停用'}[x]);option.value=x;status.append(option);}status.value=tag.status;status.onchange=()=>{tag.status=status.value;onChange(JSON.stringify(pack));draw();};statusField.append(status);fields.append(statusField);body.append(fields);
    const metadata=el('div',null,'tisya-tag-card-meta');for(const [key,text]of [['owner','归属：'+(tag.owners??[]).join('、')||'未指定'],['scope','范围：'+(tag.scopes??[]).join('、')||'未指定'],['trigger','触发：'+(tag.trigger?.types??[]).join('＋')+'／'+(tag.trigger?.mode??'all')],['condition',tag.trigger?.condition_ref?'条件：'+tag.trigger.condition_ref:''],['source','来源：'+(pack.manifest.namespace??'')]])if(text){const span=el('span',text);span.dataset.meta=key;metadata.append(span);}body.append(metadata);
    if(tag.trigger?.center){const graph=el('div');graph.style.cssText='display:grid;gap:5px';for(const [axis,center]of Object.entries(tag.trigger.center)){const radius=tag.trigger.radius?.[axis]??25,line=el('label',axis+' · 中心 '+center+' · 范围圈 ±'+radius),meter=el('progress');meter.max=100;meter.value=center;meter.style.width='100%';line.append(meter);graph.append(line);}body.append(graph);}
    body.append(el('p','引用资源：'+(['corpora','techniques','chains'].flatMap(k=>tag.resources?.[k]??[]).join('、')||'无')));
    for(const tier of ['full','brief','coordinate_only']){const view=el('details'),state={tables:{T_STATIC_WORLDS:{preview:{values:{name:pack.manifest.name}}},T_CHAR_DOSSIER:{},T_DYN_RELATION_AXES:{},T_PREF_SCOPES:{}}};view.append(el('summary',({full:'完整投影',brief:'简略投影',coordinate_only:'标签坐标化投影'})[tier]));const pre=el('pre');try{pre.textContent=compileTagProjection({state,packs:[{...pack,enabled:true}],tier,worldId:'preview'}).text;}catch(error){pre.textContent=error.message;}view.append(pre);body.append(view);}
    card.append(body);list.append(card);
   }
   if(!tags.length)list.append(el('p','没有匹配的标签。'));
   const count=el('small','匹配 '+tags.length+' / '+(pack.tags?.length??0)+' 个标签');list.append(count);
  }
  drawList();
  const actions=el('div',null,'tisya-tag-card-actions');actions.append(button('重新生成配套 Tags',()=>{pack=buildWorldTagPack(world);onChange(JSON.stringify(pack));draw();}),button('导出 Tags',()=>{const blob=new Blob([JSON.stringify(pack,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(pack.manifest.name??'Tags')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);}),button('移除配套 Tags',()=>{pack=null;onChange('');root.replaceChildren(el('p','已移除；保存时不会重新生成，除非再次点击补填。'));}));
  const file=el('input');file.type='file';file.accept='.json,application/json';file.setAttribute('aria-label','导入 Tags 包');file.onchange=async()=>{try{const next=JSON.parse(await file.files[0].text()),errors=validatePack(next);if(errors.length)throw Error(errors.join('\n'));pack=next;onChange(JSON.stringify(pack));draw();}catch(error){alert(error.message);}};actions.append(file);box.append(actions);
  const raw=el('details');raw.append(el('summary','高级：编辑包 JSON'));const textarea=el('textarea');textarea.rows=8;textarea.style.width='100%';textarea.value=JSON.stringify(pack,null,2);textarea.onchange=()=>{try{const next=JSON.parse(textarea.value),errors=validatePack(next);if(errors.length)throw Error(errors.join('\n'));pack=next;onChange(JSON.stringify(pack));draw();}catch(error){textarea.setCustomValidity(error.message);textarea.reportValidity();}};raw.append(textarea);box.append(raw);
 }
 if(pack)draw();return {redraw:draw};
}
