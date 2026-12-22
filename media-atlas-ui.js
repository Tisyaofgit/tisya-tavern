import {MEDIA_USE_LABELS,MEDIA_SCOPE_LABELS,mediaAspectFrame} from './media-contract.js';

async function imageSize(file,document){
 if(!file||file.size>20*1024*1024)throw Error('图片须为 20 MiB 以内的 PNG、JPEG、WebP 或 GIF');
 if(!/^image\/(png|jpeg|webp|gif)$/i.test(file.type))throw Error('仅支持 PNG、JPEG、WebP 或 GIF 图片');
 let width=0,height=0;
 if(typeof document.defaultView?.createImageBitmap==='function'){
  const bitmap=await document.defaultView.createImageBitmap(file);width=bitmap.width;height=bitmap.height;bitmap.close?.();
 }else{
  const url=URL.createObjectURL(file);
  try{const image=document.createElement('img');image.src=url;await image.decode();width=image.naturalWidth;height=image.naturalHeight;}finally{URL.revokeObjectURL(url);}
 }
 if(!width||!height)throw Error('图片尺寸为空');
 return {width,height};
}

// The page owns a draft batch. Matrix, card/global bindings and Blob bytes are
// still written only by createChatMediaAtlas when the shared footer saves.
export function renderMediaAtlas(document,body,{atlas,audio=null,changed=()=>{},button,field,input,el}){
 let alive=true,readToken=0,file=null,dimensions=null,reading=Promise.resolve(),armed='',conditionData={cells:[],rules:[]};
 const edits=new Map(),pending=[],open=new Set(),viewState={search:'',category:'all',status:'all',limit:40};
 const section=el('section',null,'tisya-media-atlas'),status=el('p'),tools=el('div',null,'tisya-media-atlas-tools'),list=el('div',null,'tisya-media-atlas-list'),upload=el('details',null,'tisya-media-upload');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');upload.open=false;upload.append(el('summary','导入图片与绑定'));
 const select=(label,value,options,onchange)=>{const node=el('select');node.className='text_pole';node.setAttribute('aria-label',label);for(const [id,text]of options){const option=el('option',text);option.value=id;node.append(option);}node.value=value;node.onchange=()=>onchange(node.value);return node;};
 const textControl=(label,value,onchange,type='text')=>{const node=input(value,onchange,{type});node.setAttribute('aria-label',label);return node;};
 const search=textControl('搜索媒体','',value=>{viewState.search=value;drawList();});
 const category=select('媒体分类','all',[['all','全部分类'],['人物','人物'],['物品','物品'],['地点','地点'],['组织','组织'],['设施','设施'],['通用','通用表情']],value=>{viewState.category=value;drawList();});
 const filter=select('媒体状态','all',[['all','全部状态'],['modified','只看待保存'],['matched','条件已通过'],['locked','条件未通过']],value=>{viewState.status=value;drawList();});
 const filters=el('details'),strip=el('div',null,'tisya-media-tabs'),actions=el('div',null,'tisya-media-head'),total=el('span');
 const scopeFilter=select('查看范围','all',[['all','所有范围'],...Object.entries(MEDIA_SCOPE_LABELS)],value=>{viewState.scope=value;drawList()});
 filters.append(el('summary','筛选'),field('分类',category),field('状态',filter),field('范围',scopeFilter));
 search.placeholder='搜名称、对象或标签';tools.append(search,filters);
 const kindOf=r=>r.purpose==='video'||r.kind==='视频'?'视频':['音乐','音效'].includes(r.track_kind??r.kind)?'音乐':'图片';
 viewState.scope='all';viewState.type='全部';
 for(const kind of ['全部','图片','音乐','视频']){
  const tab=el('button',kind);tab.type='button';tab.setAttribute('aria-pressed',String(kind==='全部'));
  tab.onclick=()=>{viewState.type=kind;viewState.limit=40;for(const other of strip.children)other.setAttribute('aria-pressed',String(other===tab));drawList()};
  strip.append(tab);
 }
 list.dataset.view='grid';
 const layout=el('button','列表');layout.type='button';layout.onclick=()=>{list.dataset.view=list.dataset.view==='grid'?'list':'grid';layout.textContent=list.dataset.view==='grid'?'列表':'网格'};
 const addFile=el('button','＋ 导入');addFile.type='button';addFile.onclick=()=>{
  const source=body.querySelector('.tisya-media-source-fold');
  if(viewState.type==='图片'||!source){upload.open=!upload.open;if(upload.open)upload.scrollIntoView?.({block:'nearest'});return}
  if(viewState.type==='全部')upload.open=true;
  source.open=true;source.scrollIntoView?.({block:'start'});
 };
 actions.append(total,addFile,layout);

 const fileControl=el('input');fileControl.type='file';fileControl.accept='image/png,image/jpeg,image/webp,image/gif';fileControl.setAttribute('aria-label','图片文件');
 let targetControl,scopeControl,cardControl,useControl,variantControl,lifeControl,ageMinControl,ageMaxControl,sceneControl,conditionControl,conditionName,conditionRows;
 let targetRow,scopeRow,cardRow,useRow,variantRow,lifeRow,ageRow,sceneRow,conditionRow,conditionEditor;
 const draft=()=>({target:'',scope:'chat',card:'',use:'avatar',variant:'',lifeStage:'',ageMin:'',ageMax:'',sceneDescription:'',triggerCondition:'',condition:null});
 let current=draft();
 function drawCards(){
  const cards=atlas.view().cards??[],selected=cardControl.value,cardOption=[...scopeControl.options].find(option=>option.value==='card');if(cardOption)cardOption.disabled=!cards.length;
  if(current.scope==='card'&&!cards.length){current.scope='chat';scopeControl.value='chat';}
  cardControl.replaceChildren();const empty=el('option','请选择角色卡');empty.value='';cardControl.append(empty);for(const card of cards){const option=el('option',card.name+' · '+card.id);option.value=card.id;cardControl.append(option);}
  cardControl.value=cards.some(card=>card.id===selected)?selected:cards.length===1?cards[0].id:'';current.card=cardControl.value;cardControl.tisyaRefresh?.();cardRow.hidden=current.scope!=='card';
 }
 function drawTargets(){
  const selected=targetControl.value;targetControl.replaceChildren();const empty=el('option','通用表情无需选择对象');empty.value='';targetControl.append(empty);
  for(const group of [...new Set(atlas.view().targets.map(row=>row.group))]){const rows=atlas.view().targets.filter(row=>row.group===group);const optgroup=el('optgroup');optgroup.label=group;for(const row of rows){const option=el('option',row.label+' · '+row.entity);option.value=row.entity;optgroup.append(option);}targetControl.append(optgroup);}
  targetControl.value=atlas.view().targets.some(row=>row.entity===selected)?selected:'';current.target=targetControl.value;targetControl.tisyaRefresh?.();drawCards();
 }
 function drawConditionRows(){
  conditionRows.replaceChildren();const rows=current.condition?.active.rows??[];
  rows.forEach((row,index)=>{
   const line=el('div',null,'tisya-media-condition-row'),cell=conditionData.cells.find(item=>item.key===row.cell);
   const cellControl=select('条件字段 '+(index+1),row.cell,conditionData.cells.map(item=>[item.key,item.name+' · '+item.key]),value=>{const next=conditionData.cells.find(item=>item.key===value);row.cell=value;row.kind=['NUMBER','INTEGER'].includes(next?.type)?'number':next?.type==='BOOLEAN'?'boolean':'text';row.value=row.kind==='number'?0:row.kind==='boolean'?false:'';drawConditionRows();changed();});
   const comparator=select('比较方式 '+(index+1),row.comparator,[['eq','等于'],['ne','不等于'],['ge','至少'],['gt','大于'],['le','至多'],['lt','小于'],['exists','已填写']],value=>{row.comparator=value;drawConditionRows();changed();});
   line.append(field('字段',cellControl),field('比较',comparator));
   if(row.comparator!=='exists'){
    const value=textControl('比较值 '+(index+1),row.value,value=>{row.value=row.kind==='number'?Number(value):row.kind==='boolean'?value==='true':value;changed();},row.kind==='number'?'number':'text');
    if(cell?.valueOptions?.length){const options=[['','选择值'],...cell.valueOptions],choice=select('比较值 '+(index+1),String(row.value??''),options.map(([id,label])=>[String(id),String(label)]),value=>{row.value=value;changed();});line.append(field('比较值',choice));}else line.append(field('比较值',value));
   }
   line.append(button('移除此条件',()=>{rows.splice(index,1);drawConditionRows();changed();}));conditionRows.append(line);
  });
 }
 function drawConditionEditor(){
  const create=current.triggerCondition==='new';conditionEditor.hidden=!create;if(!create)return;
  current.condition??={name:'',active:{combine:'all',rows:[]},expiry:{combine:'all',rows:[]},policy:{chance:100,cooldown:0,limit:null,start:0,end:null}};
  conditionName.value=current.condition.name;conditionName.tisyaRefresh?.();drawConditionRows();
 }
 function drawNewVisibility(){
  const use=current.use;variantRow.hidden=use==='avatar';lifeRow.hidden=!['portrait','expression'].includes(use);ageRow.hidden=lifeRow.hidden;sceneRow.hidden=use!=='cg';targetRow.hidden=use==='sticker';conditionRow.hidden=current.scope!=='chat';
  if(current.scope!=='chat'){current.triggerCondition='';current.condition=null;conditionControl.value='';}
  conditionControl.tisyaRefresh?.();drawConditionEditor();
 }
 targetControl=select('绑定对象','',[['','通用表情无需选择对象']],value=>{current.target=value;changed();});targetRow=field('绑定对象',targetControl);
 scopeControl=select('绑定范围','chat',Object.entries(MEDIA_SCOPE_LABELS),value=>{current.scope=value;drawCards();drawNewVisibility();changed();});scopeRow=field('绑定范围',scopeControl);
 cardControl=select('绑定角色卡','',[['','请选择角色卡']],value=>{current.card=value;changed();});cardRow=field('绑定角色卡',cardControl);
 useControl=select('图片用途','avatar',Object.entries(MEDIA_USE_LABELS),value=>{current.use=value;drawNewVisibility();changed();});useRow=field('图片用途',useControl);
 variantControl=textControl('情绪或媒体名称','',value=>{current.variant=value;changed();});variantRow=field('情绪或媒体名称',variantControl);
 lifeControl=textControl('生命阶段（可选）','',value=>{current.lifeStage=value;changed();});lifeRow=field('生命阶段（可选）',lifeControl);
 ageMinControl=textControl('年龄下限','',value=>{current.ageMin=value;changed();},'number');ageMaxControl=textControl('年龄上限','',value=>{current.ageMax=value;changed();},'number');ageRow=el('div');ageRow.append(field('年龄下限（可选）',ageMinControl),field('年龄上限（可选）',ageMaxControl));
 sceneControl=textControl('CG场景描述','',value=>{current.sceneDescription=value;changed();});sceneRow=field('CG场景描述',sceneControl);
 conditionControl=select('规范条件','',[['','无条件（CG必须选择）'],...conditionData.rules.filter(row=>row.editable!==false).map(row=>[row.id,row.name]),['new','＋新建条件']],value=>{current.triggerCondition=value;if(value!=='new')current.condition=null;drawConditionEditor();changed();});conditionRow=field('时期／状态条件',conditionControl);
 conditionEditor=el('div',null,'tisya-media-condition-editor');conditionName=textControl('自定义条件名称','',value=>{if(current.condition)current.condition.name=value;changed();});conditionRows=el('div');
 conditionEditor.append(field('条件名称（自定义键名）',conditionName),conditionRows,button('添加字段比较',()=>{const cell=conditionData.cells[0];if(!cell)throw Error('请先在表单登记年龄、关系阶段等可读取字段');current.condition??={name:'',active:{combine:'all',rows:[]},expiry:{combine:'all',rows:[]},policy:{chance:100,cooldown:0,limit:null,start:0,end:null}};const kind=['NUMBER','INTEGER'].includes(cell.type)?'number':cell.type==='BOOLEAN'?'boolean':'text';current.condition.active.rows.push({cell:cell.key,comparator:'eq',kind,value:kind==='number'?0:kind==='boolean'?false:'',reference:''});drawConditionRows();changed();}));
 fileControl.onchange=()=>{const token=++readToken;status.textContent='';dimensions=null;file=fileControl.files?.[0]??null;changed();reading=(async()=>{if(!file)return;try{const size=await imageSize(file,document);if(!alive||token!==readToken)return;dimensions=size;status.textContent='已读取图片：'+size.width+' × '+size.height+' · '+mediaAspectFrame(size.width,size.height).ratio+' 框体';}catch(error){if(!alive||token!==readToken)return;file=null;fileControl.value='';status.setAttribute('role','alert');status.textContent='图片无法解码：'+error.message;}})();};
 const add=button('加入待保存',async()=>{
  await reading;if(!file)throw Error('请先选择图片文件');if(!dimensions)throw Error('图片尺寸尚未读取完成');
  const item={...structuredClone(current),file,width:dimensions.width,height:dimensions.height,id:'draft:'+crypto.randomUUID(),fileName:file.name};
  if(item.use==='cg'&&!item.triggerCondition)throw Error('条件CG必须设置规范条件');if(item.triggerCondition==='new'&&!item.condition?.active.rows.length)throw Error('新条件至少包含一行字段比较');
  pending.push(item);current=draft();file=null;dimensions=null;fileControl.value='';variantControl.value='';lifeControl.value='';ageMinControl.value='';ageMaxControl.value='';sceneControl.value='';conditionControl.value='';conditionName.value='';conditionRows.replaceChildren();conditionEditor.hidden=true;drawNewVisibility();drawList();changed();status.setAttribute('role','status');status.textContent='已加入待保存批次；可继续处理下一条，最后点击底部“全部保存”。';
 });
 upload.append(field('图片文件（最大 20 MiB）',fileControl),targetRow,scopeRow,cardRow,useRow,variantRow,lifeRow,ageRow,sceneRow,conditionRow,conditionEditor,add);

 const originalValues=row=>({display_variant:row.display_variant??'',life_stage:row.life_stage??'',age_min:row.age_min??'',age_max:row.age_max??'',scene_description:row.scene_description??'',trigger_condition:row.trigger_condition??''});
 const hasEdit=(row,edit)=>!!edit&&(edit.deleted||Object.keys(originalValues(row)).some(key=>String(edit.values[key]??'')!==String(row[key]??'')));
 function editFor(row){if(!edits.has(row.id))edits.set(row.id,{values:originalValues(row),deleted:false});return edits.get(row.id);}
 function drawList(){
  if(!alive)return;drawTargets();list.replaceChildren();const q=viewState.search.trim().toLocaleLowerCase(),view=atlas.view();
  const existing=view.rows.filter(row=>{
   const edit=edits.get(row.id),text=[row.tags,row.media_group,row.target?.label,row.entity_ref,row.purpose,row.display_variant,row.life_stage,row.scene_description,row.trigger_condition].join(' ').toLocaleLowerCase(),condition=view.conditions?.[row.id]?.state;
   return (viewState.type==='全部'||viewState.type===kindOf(row))&&(viewState.scope==='all'||viewState.scope===row.binding_scope)&&(!q||text.includes(q))&&(viewState.category==='all'||(row.target?.group??'通用')===viewState.category)&&(viewState.status==='all'||viewState.status==='modified'&&hasEdit(row,edit)||viewState.status==='matched'&&condition==='matched'||viewState.status==='locked'&&row.trigger_condition&&condition!=='matched');
  });
  total.textContent=(MEDIA_SCOPE_LABELS[viewState.scope]||'所有范围')+' · '+existing.length+' 项';
  if(!existing.length&&!pending.length){list.append(el('p','没有符合当前筛选的媒体绑定。','tisya-media-atlas-note'));return;}
  const visible=existing.slice(0,viewState.limit);
  for(const row of visible){
   const card=el('details',null,'tisya-media-card'),edit=edits.get(row.id)??{values:originalValues(row),deleted:false},deleted=edit.deleted;card.dataset.mediaId=row.id;if(open.has(row.id)||deleted)card.open=true;
   const type=kindOf(row),summary=el('summary'),copy=el('span'),thumb=el('div',null,'tisya-media-thumb');
   const name=row.display_variant||row.target?.label||row.entity_ref||row.purpose||type;
   copy.append(el('b',(deleted?'［待移除］':'')+name),el('small',[row.purpose||type,MEDIA_SCOPE_LABELS[row.binding_scope]||'未绑定'].join(' · ')));
   if(row.url&&type==='图片'){const img=el('img');img.loading='lazy';img.alt='';img.src=row.url;thumb.append(img)}
   else thumb.textContent=type==='音乐'?'♫':type==='视频'?'▷':'◇';
   summary.append(thumb,copy);card.append(summary);
   const populate=()=>{
    if(card.dataset.populated==='true')return;card.dataset.populated='true';
    if(type==='视频'&&row.url){const video=el('video');video.src=row.url;video.controls=true;video.playsInline=true;video.preload='metadata';card.append(video)}
    if(type==='音乐'&&audio){
     const t=atlas.audioCatalog().find(item=>item.id===row.id);
     if(t){
      const label=()=>audio.playlist().some(item=>item.id===row.id)?'移出歌单':'加入歌单';
      const toggle=el('button',label());toggle.type='button';
      toggle.onclick=()=>{try{if(label()==='移出歌单')audio.removeTrack(row.id);else audio.addTrack(t);toggle.textContent=label()}catch(e){status.textContent=e.message}};
      card.append(button('播放',()=>audio.play(t,{manual:true})),toggle);
     }
    }
    if(row.url&&type==='图片'){const frame=mediaAspectFrame(Number(row.width),Number(row.height)),frameNode=el('div',null,'tisya-media-frame');frameNode.style.setProperty('--tisya-media-ratio',frame.aspectRatio);frameNode.dataset.ratio=frame.ratio;const image=el('img');image.src=row.url;image.alt=(row.target?.label??row.entity_ref??'通用表情')+' · '+(row.purpose??row.kind);image.loading='lazy';frameNode.append(image);card.append(frameNode);}
    const condition=view.conditions?.[row.id],info=[MEDIA_SCOPE_LABELS[row.binding_scope]??row.binding_scope_label,row.card_name,row.life_stage,condition?(condition.state==='matched'?'条件已通过':'条件未通过'):'',row.applicable===false?'当前聊天无对应稳定档案':''].filter(Boolean).join(' · ');card.append(el('p',info));
    if(row.binding_scope==='chat'){
     card.append(field('情绪或媒体名称',textControl('编辑媒体名称 '+row.id,edit.values.display_variant,value=>{editFor(row).values.display_variant=value;changed();})),field('生命阶段',textControl('编辑生命阶段 '+row.id,edit.values.life_stage,value=>{editFor(row).values.life_stage=value;changed();})),field('年龄下限',textControl('编辑年龄下限 '+row.id,edit.values.age_min,value=>{editFor(row).values.age_min=value;changed();},'number')),field('年龄上限',textControl('编辑年龄上限 '+row.id,edit.values.age_max,value=>{editFor(row).values.age_max=value;changed();},'number')),field('场景描述',textControl('编辑场景描述 '+row.id,edit.values.scene_description,value=>{editFor(row).values.scene_description=value;changed();})),field('规范条件',select('编辑规范条件 '+row.id,edit.values.trigger_condition,[['','无条件（CG必须选择）'],...conditionData.rules.filter(item=>item.editable!==false).map(item=>[item.id,item.name])],value=>{editFor(row).values.trigger_condition=value;changed();})));
    }else card.append(field('情绪或媒体名称',textControl('编辑媒体名称 '+row.id,edit.values.display_variant,value=>{editFor(row).values.display_variant=value;changed();})),field('生命阶段',textControl('编辑生命阶段 '+row.id,edit.values.life_stage,value=>{editFor(row).values.life_stage=value;changed();})),field('年龄下限',textControl('编辑年龄下限 '+row.id,edit.values.age_min,value=>{editFor(row).values.age_min=value;changed();},'number')),field('年龄上限',textControl('编辑年龄上限 '+row.id,edit.values.age_max,value=>{editFor(row).values.age_max=value;changed();},'number')));
    card.append(button(deleted?'撤销待移除':armed===row.id?'再次点击确认待移除':'解除绑定',()=>{if(!deleted&&armed!==row.id){armed=row.id;drawList();return;}armed='';editFor(row).deleted=!deleted;drawList();changed();}));
   };
   card.ontoggle=()=>{if(card.open){open.add(row.id);populate();}else{open.delete(row.id);card.querySelector('video')?.pause()}};
   if(card.open)populate();list.append(card);
  }
  if(existing.length>visible.length){const more=button('再显示 '+Math.min(40,existing.length-visible.length)+' 项（剩余 '+(existing.length-visible.length)+'）',()=>{viewState.limit+=40;drawList();});more.setAttribute('aria-label','显示更多媒体');list.append(more);}
  for(const item of pending){const card=el('details',null,'tisya-media-card tisya-media-pending');card.open=true;card.append(el('summary','［待上传］ '+(item.target?atlas.view().targets.find(row=>row.entity===item.target)?.label??item.target:'通用表情')+' · '+MEDIA_USE_LABELS[item.use]),el('p',item.fileName+' · '+MEDIA_SCOPE_LABELS[item.scope]+(item.variant?' · '+item.variant:'')+(item.lifeStage?' · '+item.lifeStage:'')+(item.condition?' · 新条件 '+item.condition.name:'')),button('移出待保存',()=>{pending.splice(pending.indexOf(item),1);drawList();changed();}));list.append(card);}
 }
 const isDirty=()=>pending.length>0||atlas.view().rows.some(row=>hasEdit(row,edits.get(row.id)))||!!file;
 async function prepareSave(){
  let completed=0,total=pending.length+atlas.view().rows.filter(row=>hasEdit(row,edits.get(row.id))).length;
  try{
   for(const [id,edit]of [...edits]){if(edit.deleted){await atlas.remove(id);edits.delete(id);completed++;continue;}const row=atlas.view().rows.find(item=>item.id===id),patch=Object.fromEntries(Object.entries(edit.values).filter(([key,value])=>String(value??'')!==String(row?.[key]??'')));if(Object.keys(patch).length){await atlas.update(id,patch);completed++;}edits.delete(id);}
   for(const item of [...pending]){const target=atlas.view().targets.find(row=>row.entity===item.target),card=(atlas.view().cards??[]).find(row=>row.id===item.card);await atlas.importImage({...item,target,card,triggerCondition:item.triggerCondition==='new'?'':item.triggerCondition,condition:item.triggerCondition==='new'?item.condition:null});pending.splice(pending.indexOf(item),1);completed++;}
   armed='';drawList();status.textContent=total?'本批 '+total+' 项媒体修改已保存。':'';
  }catch(error){drawList();throw Error('媒体批次已保存 '+completed+' / '+total+' 项；其余草稿仍保留。'+error.message,{cause:error});}
 }
 function discard(){edits.clear();pending.splice(0);file=null;dimensions=null;fileControl.value='';current=draft();drawList();changed();}
 section.append(tools,strip,actions,upload,status,list);body.append(section);drawList();
 atlas.request().then(drawList).catch(error=>{if(alive){status.setAttribute('role','alert');status.textContent=error.message;}});
 atlas.listConditions?.().then(data=>{if(!alive)return;conditionData=data??{cells:[],rules:[]};const selected=conditionControl.value;conditionControl.replaceChildren();for(const [value,label]of [['','无条件（CG必须选择）'],...conditionData.rules.filter(row=>row.editable!==false).map(row=>[row.id,row.name]),['new','＋新建条件']]){const option=el('option',label);option.value=value;conditionControl.append(option);}conditionControl.value=selected;drawList();}).catch(error=>{if(alive)status.textContent=error.message;});
 return {isDirty,prepareSave,discard,dispose(){alive=false;readToken++;}};
}
