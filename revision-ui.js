import {revisionParagraphs,candidatePosition,revisionTargets,revisionBans,selectedTargets,styleOptions} from './revision.js';
export function mountRevisionEditor(document,parent,{token,enabled=true,saved=[],draft={},onDraft=()=>{},onSubmit,onError=()=>{}}){
 const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;},parts=revisionParagraphs(token.text),selected=new Set(draft.selected??[]),form=make('div');form.className='tisya-revision-editor';
 const targets=enabled?revisionTargets(token.text):[],focus=targets.length>0;
 const modes=[['whole','重写全文'],['partial','选段修改与全篇润色']];
 if(focus)modes.splice(1,0,['segments','只重写选中段落'],...(targets.some(t=>t.kind!=='body')?[['extension','只重写一项扩展']]:[]),['banned','禁用词重写']);
 const note=make('p','当前版本 '+candidatePosition(token.message).label+' · 保留旧版'),modeLabel=make('label','修改范围'),mode=make('select');mode.setAttribute('aria-label','修改范围');for(const [value,text]of modes){const o=make('option',text);o.value=value;mode.append(o);}mode.value=modes.some(([id])=>draft.mode===id)?draft.mode:draft.mode==='segments'?'partial':'whole';modeLabel.append(mode);
 const selection=make('details'),selectionTitle=make('summary'),list=make('fieldset'),legend=make('legend','标红段落 · 可多选');list.append(legend);selection.className='tisya-revision-selection';selection.append(selectionTitle,list);const rows=[];
 for(const p of parts){const row=make('label'),checkbox=make('input'),caption=make('span','第 '+p.id+' 段'),text=make('pre',p.raw);row.className='tisya-revision-paragraph';checkbox.type='checkbox';checkbox.checked=selected.has(p.id);checkbox.dataset.paragraph=String(p.id);checkbox.setAttribute('aria-label','标记第 '+p.id+' 段');row.append(checkbox,caption,text);list.append(row);rows.push([row,checkbox]);}
 const directionLabel=make('label','修改指令'),direction=make('textarea');direction.setAttribute('aria-label','修改指令');direction.value=draft.direction??'';direction.rows=3;direction.placeholder='希望怎么改？';directionLabel.append(direction);
 const detailsLabel=make('label','新增细节／发展方向'),details=make('textarea');details.setAttribute('aria-label','新增细节／发展方向');details.value=draft.details??'';details.rows=3;details.placeholder='想补充什么细节？';detailsLabel.append(details);
 const polishLabel=make('label'),polish=make('input'),polishMark=make('span','✓');polishLabel.className='tisya-polish-toggle';polishMark.className='tisya-check-mark';polishMark.setAttribute('aria-hidden','true');polish.type='checkbox';polish.checked=draft.polish===true;polish.setAttribute('aria-label','全篇用词优化润色');polishLabel.append(polish,polishMark,make('span','全篇用词优化润色'));
 const extras=targets.filter(t=>t.kind!=='body'),extraLabel=make('label','选一项扩展正文'),extra=make('select');
 extra.setAttribute('aria-label','选一项扩展正文');
 for(const t of extras){const option=make('option',t.name+' · '+t.text.slice(0,42));option.value=t.id;extra.append(option);}
 if(draft.extension&&extras.some(t=>t.id===draft.extension))extra.value=draft.extension;
 extraLabel.append(extra);
 const tools=make('div'),banLabel=make('label','本篇禁用词句 · 每行一条'),ban=make('textarea'),remember=make('input'),rememberLabel=make('label'),add=make('button','加入选中文字'),style=make('details'),choices=[];
 ban.rows=3;ban.setAttribute('aria-label','本篇禁用词句');ban.value=draft.ban??'';ban.placeholder='粘贴词句，或从标红段落里划选';banLabel.append(ban);
 add.type='button';add.onpointerdown=e=>e.preventDefault();
 add.onclick=()=>{
  const s=document.defaultView.getSelection(),text=s?.toString().trim();
  if(!text||!selection.contains(s.anchorNode)||!selection.contains(s.focusNode)){status.textContent='请先展开标红段落，划选原文中的词句。';return;}
  ban.value=revisionBans(ban.value+'\n'+text).join('\n');mode.value='banned';status.textContent='';update();
 };
 remember.type='checkbox';remember.checked=draft.remember!==false;rememberLabel.append(remember,make('span','成功后记入本篇偏好和标签'));
 style.append(make('summary','文风标签 · 可多选'));
 const tags=make('div');tags.style.cssText='display:flex;flex-wrap:wrap;gap:8px;padding:8px 0';
 if(focus)for(const t of styleOptions()){
  const label=make('label'),c=make('input');c.type='checkbox';c.checked=draft.style?.includes(t.label)??false;c.onchange=()=>update();choices.push([t.label,c]);label.append(c,make('span',t.label));tags.append(label);
 }
 style.append(tags);tools.append(banLabel,add);
 if(saved.length)tools.append(make('p','本篇已禁用 '+saved.length+' 条，在用户偏好中管理。'),make('small',saved.join('、')));
 tools.append(style,rememberLabel);
 const hint=make('p'),status=make('p'),submit=make('button','开始重骰');status.setAttribute('role','status');submit.type='button';
 const read=()=>{const m=mode.value,isFocus=['extension','banned','segments'].includes(m);return {mode:m,selected:rows.filter(([,c])=>c.checked).map(([,c])=>Number(c.dataset.paragraph)),direction:direction.value,details:details.value,polish:m==='partial'&&polish.checked,remember:isFocus&&remember.checked,...(focus?{extension:extra.value,ban:ban.value,style:choices.filter(([,c])=>c.checked).map(([name])=>name)}:{})};};
 const send=()=>{const data=read();if(['extension','banned','segments'].includes(data.mode))data.ban=revisionBans([...saved,data.ban]);return data;};
 function update(){
  const data=send(),m=data.mode,isFocus=['extension','banned','segments'].includes(m);
  selectionTitle.textContent='已标红 '+data.selected.length+' 段';
  for(const [row,c]of rows)row.classList.toggle('tisya-state-selected',c.checked);
  extraLabel.hidden=m!=='extension';tools.hidden=!isFocus;polishLabel.hidden=m!=='partial';selection.hidden=m==='extension';
  const matched=isFocus?selectedTargets(targets,data):[];
  hint.textContent=isFocus?(m==='banned'?'命中 '+matched.length+' 处'+(matched.length?' · '+matched.map(t=>t.name).join('、'):'')+'。':'')+'只重写指定文字。保留其他内容，归档请核对。':m==='partial'?(polish.checked?'选段改内容，其余只润色。':'未选段落保持原文。'):'重写全文，优先修改标红处。';
  submit.disabled=isFocus&&(!matched.length||m==='segments'&&matched.length!==data.selected.length);
  submit.textContent=m==='banned'?'重写命中内容':m==='extension'?'只重写这一项':m==='segments'?'只重写所选段落':'开始重骰';
  onDraft(read());
 }
 mode.onchange=()=>{if(['segments','banned'].includes(mode.value))selection.open=true;update();};
 extra.onchange=remember.onchange=ban.oninput=()=>update();selection.open=mode.value==='segments';
 polish.addEventListener('change',update);for(const [,c]of rows)c.addEventListener('change',update);for(const n of [mode,direction,details])n.addEventListener('input',update);
 let held=null,suppressClick=false;const stopHold=()=>{clearTimeout(held);held=null;};
 for(const [row,c]of rows){let start;row.addEventListener('pointerdown',e=>{if(e.target===c||e.button!==0||mode.value==='banned')return;start=[e.clientX,e.clientY];stopHold();held=setTimeout(()=>{held=null;c.checked=!c.checked;suppressClick=true;update();},600);});row.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>10)stopHold();});row.addEventListener('pointerup',stopHold);row.addEventListener('pointercancel',stopHold);row.addEventListener('click',e=>{if(suppressClick){e.preventDefault();suppressClick=false;}});}
 submit.onclick=async()=>{submit.disabled=true;try{await onSubmit(send());}catch(e){status.textContent=e.message;onError(e);}finally{submit.disabled=false;}};
 form.append(note,modeLabel,selection,...(focus?[extraLabel]:[]),directionLabel,detailsLabel,polishLabel,...(focus?[tools]:[]),hint,status,submit);parent.append(form);update();return {read,dispose(){stopHold();form.remove();}};
}
