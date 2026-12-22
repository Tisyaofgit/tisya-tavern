import {isSoundSlot,soundUses,soundLabel,worldSoundBank} from './world-sound.mjs';
import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export function mountWorldlineBindingEditor(document,{workspace,worldline,reader,audio,mediaAtlas,listTargets=()=>[],onChange=()=>{},onError=()=>{}}={}){
 check(document&&workspace&&worldline&&reader,'WORLDLINE_BINDING_EDITOR','绑定编辑器缺少规范服务');let root=null,alive=true,generation=0,busy=false,selected={role:'',use:'portrait',field:'',operator:'equals',value:'',resource:''};
 const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(className)node.className=className;return node;};
 const select=(label,values,current,oninput)=>{const wrapper=el('label',null,'tisya-world-binding-field'),caption=el('span',label),input=el('select');input.setAttribute('aria-label',label);for(const item of values){const option=el('option',item.label, null);option.value=item.value;input.append(option);}input.value=current;input.onchange=()=>oninput(input.value);wrapper.append(caption,input);return wrapper;};
 const button=(label,fn)=>{const node=el('button',label);node.type='button';node.onclick=async()=>{if(busy)return;busy=true;try{await fn();onChange();await draw();}catch(error){onError(error);const message=root?.querySelector('.tisya-world-binding-error');if(message)message.textContent=error.message;}finally{busy=false;}};return node;};
 async function saveRole(entity){const config=await worldline.read(),role_bindings={...(config.role_bindings??{})};if(entity)role_bindings[selected.role]=entity;else delete role_bindings[selected.role];await worldline.save({...config,role_bindings});}
 async function saveRule(){check(selected.role&&selected.use&&selected.field&&selected.resource,'WORLDLINE_BINDING_EDITOR','请完整选择角色、用途、字段和资源');const config=await worldline.read(),raw=selected.value,current=(await reader.describeRole(selected.role)).find(row=>row.key===selected.field)?.value,value=typeof current==='number'?Number(raw):typeof current==='boolean'?raw==='true':raw;check(selected.operator==='equals'||Number.isFinite(value),'WORLDLINE_BINDING_EDITOR','数值比较需要数字');const rule={id:'manual-'+crypto.randomUUID(),role:selected.role,use:selected.use,field:selected.field,operator:selected.operator,value,resource:selected.resource,priority:1000,enabled:true};await worldline.save({...config,binding_rules:[...(config.binding_rules??[]),rule]});}
 async function removeRule(id){const config=await worldline.read();await worldline.save({...config,binding_rules:(config.binding_rules??[]).filter(row=>row.id!==id)});}
 async function draw(){if(!root||!alive)return;const my=++generation;root.replaceChildren(el('p','正在读取角色已有字段…'));const characters=workspace.registries.characters.list(),resources=workspace.registries.resources.list();if(!characters.length){root.replaceChildren(el('p','世界包声明角色后，可在这里选择已有字段并绑定资源。'));return;}if(!selected.role||!characters.some(row=>'character.'+row.local_id===selected.role||row.id===selected.role))selected.role='character.'+characters[0].local_id;
  let fields;try{fields=await reader.describeRole(selected.role);}catch(error){if(my===generation)root.replaceChildren(el('p',error.message));return;}if(!alive||my!==generation)return;if(!selected.field||!fields.some(row=>row.key===selected.field))selected.field=fields[0]?.key??'';
  const config=await worldline.read();if(!alive||my!==generation)return;const container=el('div',null,'tisya-world-binding-editor'),title=el('h3','字段与资源绑定'),description=el('p','只选择当前角色已经存在且允许读取的字段；实时值决定命中资源。'),error=el('p',null,'tisya-world-binding-error');container.append(title,description,error);
  const roleValues=characters.map(row=>({value:'character.'+row.local_id,label:row.label+' · '+row.package_id}));container.append(select('世界包角色',roleValues,selected.role,value=>{selected.role=value;selected.field='';void draw();}));
  const targets=listTargets()??[],bound=config.role_bindings?.[selected.role]??'';container.append(select('已有档案实体',[{value:'',label:'跟随包声明／主控／互动对象'},...targets.filter(row=>row.table==='T_CHAR_DOSSIER').map(row=>({value:row.entity,label:row.label}))],bound,value=>{void saveRole(value).then(onChange).catch(onError);}));
  const bank=audio&&mediaAtlas?worldSoundBank({workspace,config,mediaAtlas,audio}):null;
  const local=[...bank?.options.values()??[]].filter(t=>!t.key.startsWith('sound:pack:'));
  const kinds=[...new Set([...resources.map(row=>row.kind),...local.flatMap(t=>t.uses)])].map(value=>({value,label:soundUses[value]??value}));
  if(!kinds.some(t=>t.value===selected.use))selected.use=kinds[0]?.value??'';
  container.append(select('资源用途',kinds,selected.use,value=>{selected.use=value;selected.resource='';void draw();}),select('已有字段',fields.map(row=>({value:row.key,label:row.label})),selected.field,value=>{selected.field=value;void draw();}),select('比较方式',[{value:'equals',label:'等于'},{value:'min',label:'大于或等于'},{value:'max',label:'小于或等于'}],selected.operator,value=>{selected.operator=value;}));
  const current=fields.find(row=>row.key===selected.field),preview=el('p','当前值：'+(current?typeof current.value==='object'?JSON.stringify(current.value):String(current.value):'字段暂不可用'));container.append(preview);const value=el('input');value.value=selected.value;value.placeholder='比较值';value.setAttribute('aria-label','比较值');value.oninput=()=>{selected.value=value.value;};container.append(value);
  const usable=resources.filter(row=>row.kind===selected.use).concat(local.filter(t=>t.uses.includes(selected.use)).map(t=>({id:t.key,source_id:t.label})));
  if(!usable.some(t=>t.id===selected.resource))selected.resource=usable[0]?.id??'';
  container.append(select('资源',usable.map(row=>({value:row.id,label:row.source_id??row.id})),selected.resource,next=>{selected.resource=next;}));
  if(current&&selected.resource&&!selected.resource.startsWith('sound:')){const fieldsObject=Object.fromEntries(fields.map(row=>[row.key,row.value]));try{const matched=workspace.selectResource({role:selected.role,use:selected.use,context:{fields:fieldsObject}});container.append(el('p','实时匹配：'+(matched.resource?.source_id??matched.resource?.id??'空占位')+' · '+matched.rule));}catch(error){container.append(el('p',error.message));}}
  container.append(button('保存字段绑定',saveRule));const existing=el('div',null,'tisya-world-binding-rules');for(const rule of config.binding_rules??[]){if(isSoundSlot(rule))continue;const row=el('div',null,'tisya-world-binding-rule');row.append(el('span',rule.role+' · '+rule.field+' '+rule.operator+' '+String(rule.value)+' → '+(bank?.options.get(rule.resource)?.track.name??rule.resource)),button('删除',()=>removeRule(rule.id)));existing.append(row);}container.append(existing);root.replaceChildren(container);
 }
 return {mount(node){root=node;return draw();},refresh:draw,dispose(){alive=false;generation++;root=null;}};
}

export function renderSoundBindings(document,{bank,config,save,openMusic,openResources}){
 const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;};
 const root=node('section',null,'tw-sound'),form=node('div',null,'tw-sound-form'),list=node('div'),notice=node('p');
 notice.setAttribute('role','status');
 const button=(text,fn)=>{
  const b=node('button',text);b.type='button';
  b.onclick=async()=>{if(root.inert)return;root.inert=true;try{await fn()}catch(e){notice.textContent=e.message}finally{root.inert=false}};
  return b;
 };
 function field(label,items){
  const l=node('label',label),input=node(items?'select':'input');input.setAttribute('aria-label',label);
  if(items)fill(input,items);l.append(input);form.append(l);return input;
 }
 function fill(input,items){
  const old=input.value;
  input.replaceChildren(...items.map(([id,name])=>{const o=node('option',name);o.value=id;return o;}));
  if(items.some(([id])=>id===old))input.value=old;
 }
 const rules=config.binding_rules??[],targets=bank.targets;
 const header=node('div',null,'tw-sound-line');
 header.append(node('h3','声音绑定'),button('世界歌单',openMusic));
 root.append(header,node('p','人物出场时优先播放人物曲，其次是地点和世界默认曲。语音只在人物对白时播放。'),form,notice,list);
 const mode=field('触发方式',[['object','档案对象'],['scene','场景名称'],['world','世界默认'],['list','仅加入世界歌单']]);
 const object=field('绑定对象',targets.map(t=>[t.entity,t.label+' · '+t.group]));
 const place=field('场景名称');place.placeholder='与标题地点或区块标题一致';place.maxLength=120;
 const use=field('声音用途',[]),asset=field('选择音轨',[]);
 const commit=button('保存声音绑定',async()=>{
  const role='sound.'+mode.value,resource=asset.value;
  const value=mode.value==='object'?object.value:mode.value==='scene'?place.value.trim():'*';
  check(resource&&value,'WORLDLINE_BINDING_EDITOR','请选择音轨并填好触发对象。');
  const field=({object:'entity_ref',scene:'place',world:'worldline_ref',list:'playlist'})[mode.value];
  const old=r=>isSoundSlot(r)&&r.role===role&&r.value===value&&r.use===use.value&&(mode.value!=='list'||r.resource===resource);
  const rule={id:'sound-'+crypto.randomUUID(),role,use:use.value,resource,value,field,operator:'equals',enabled:true,priority:1000};
  await save([...rules.filter(r=>!old(r)),rule]);
 });
 form.append(commit,button('管理资源库',openResources));
 if(!targets.length)mode.value='world';
 function refresh(){
  const person=targets.find(t=>t.entity===object.value);
  const canSpeak=mode.value==='object'&&(person?.group==='人物'||person?.table==='T_CHAR_DOSSIER');
  object.parentNode.hidden=mode.value!=='object';place.parentNode.hidden=mode.value!=='scene';
  fill(use,Object.entries(soundUses).filter(([k])=>mode.value==='list'?k==='music':k!=='voice'||canSpeak));
  fill(asset,[...bank.options.values()].filter(t=>t.uses.includes(use.value)).map(t=>[t.key,t.label]));
  commit.disabled=!asset.value||mode.value==='object'&&!object.value;
  notice.textContent=commit.disabled?'请先在资源库添加音频，或切换触发方式。':
   mode.value==='list'?'仅收录，点歌时播放。':'同一对象的同一用途再次保存会替换原绑定。';
 }
 mode.onchange=object.onchange=use.onchange=refresh;refresh();
 const rows=[...bank.implicit,...rules.filter(isSoundSlot)];
 list.append(node('h4','当前存档 · '+rows.length+' 项'));
 for(const rule of rows){
  const row=node('div',null,'tw-sound-line'),text=node('div');
  text.append(node('strong',bank.options.get(rule.resource)?.track.name??'音轨不可用'),
   node('small',soundLabel(rule,targets)+' · '+soundUses[rule.use]+(rule.implicit?' · 资源库':'')));
  const action=rule.implicit?button('停用',()=>save([...rules,{id:'sound-'+crypto.randomUUID(),role:'sound.mute',resource:rule.resource,use:rule.use,value:rule.value,field:'entity_ref',operator:'equals',enabled:true}])):
   button(rule.role==='sound.mute'?'恢复':'解除',()=>save(rules.filter(r=>r.id!==rule.id)));
  row.append(text,action);list.append(row);
 }
 return root;
}
