import {EXTRA_PANELS} from './worldline-config.mjs';
const primary={overview:'总览',atlas:'图鉴',chapters:'章节',extras:'扩展',status:'状态栏',workshop:'工坊',manage:'管理'};
const tools={
 context:['上下文注入','资料与原文'],identity:['身份','主控与世界'],resources:['资源库','图片、音频与视频'],bindings:['字段绑定','角色与资源'],
 audio:['音乐','播放与音量'],effects:['演出','动效与振动'],packages:['世界包','导入与管理']
};
const extras={
 templates:['扩展模板','选择模板、启用和显示位置'],presentation:['其他区块'],
 ...Object.fromEntries(Object.values(EXTRA_PANELS).filter(row=>row.entry).map(row=>[row.entry,[row.name,row.hint]])),
 handset:['手机消息'],position:['面板位置'],history:['合批记录']
};

export function worldNavigation({el,assetBase,panel,header,title,nav,close,go,exit}){
 const art=name=>{
  const img=el('img',null,'tw-art tw-'+name);
  img.src=assetBase+name+(name==='sea'?'.webp':name==='tisya'||name==='lotus'||name==='chapters'||name==='workshop'?'.svg':'.png');
  img.alt='';img.draggable=false;
  return img;
 };
 const button=(cls,click)=>{
  const b=el('button',null,'tw-'+cls);b.type='button';b.onclick=click;
  return b;
 };
 const back=button('back-btn',null);
 header.className='tw-bar';close.className='tw-fold-btn';close.append(art('down'));
 header.replaceChildren(back,title,close,art('title-rule'));
 nav.className='tw-dock';nav.setAttribute('aria-label','世界主导航');
 const tabs=new Map();
 for(const [id,label] of Object.entries(primary)){
  const b=button('dock-action',()=>go(id));
  b.dataset.worldTab=id;b.append(art('tab-marker'),art(id==='status'?'lotus':id),label);
  nav.append(b);tabs.set(id,b);
 }
 function route(page,detail){
  const child=Object.hasOwn(tools,page),parent=child?'manage':page;
  const narrowTitle=detail?extras[detail][0]:child?tools[page][0]:primary[page];
  title.textContent=narrowTitle;
  const parentName=detail?'扩展':child?'管理':page==='overview'?'返回':'世界';
  back.replaceChildren(art('back'),parentName);
  back.onclick=detail||child?()=>go(parent):page==='overview'?exit:()=>go('overview');
  panel.dataset.tool=child?page:"";panel.dataset.tab=parent;panel.dataset.detail=detail??'';
  for(const [id,b] of tabs){
   if(id===parent)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
   b.firstChild.hidden=id!==parent;
  }
 }
 function list(manage=false,detail=null){
  if(manage)return management();
  const root=el('div',null,'tw-ext-index'),group=el('div',null,'tw-destinations'),more=el('div',null,'tw-utility');
  const heading=el('h3','扩展设置','tw-section-title');heading.append(art('section-rule'));

  for(const [id,[name,hint]] of Object.entries(extras)){
   const b=button('tap',()=>go('extras',id));
   b.dataset.entry=id;b.setAttribute('aria-label',name);
   if(detail===id)b.setAttribute('aria-current','true');
   const text=el('span',null,'tw-tap-copy');text.append(el('b',name));
   if(hint)text.append(el('small',hint));
   b.append(art(id==='handset'?'mail':id==='templates'?'forum':id==='presentation'?'position':id));
   b.append(text);
   if(id==='forum'||id==='danmaku')b.append(el('span','配置','tw-tap-value'));
   b.append(art('next'));
   (hint?group:more).append(b);
  }
  const ocean=el('div',null,'tw-ocean');ocean.append(art('waves'));
  root.append(heading,group);root.append(more);
  root.append(ocean);return root;
 }
 function management(){
  const root=el('div',null,'tisya-management-index'),hero=el('div',null,'tm-hero'),groups=el('div',null,'tm-groups');
  const image=el('img');image.alt='';image.src=assetBase+'manage/study.webp';
  hero.append(image,el('small','当前世界'),el('strong','本档世界'),el('span','正在读取存档…'));root.append(hero,groups);
  const hints={context:'资料层、完整消息与对象试排',identity:'主控与当前世界',packages:'导入与管理整合包',resources:'图片、音乐与视频',bindings:'角色、场景与声音',audio:'世界歌单与自动切歌',effects:'画面动效与振动'};
  for(const [title,...ids] of [['故事与身份','identity','packages','context'],['素材与绑定','resources','bindings'],['声音与演出','audio','effects']]){
   const section=el('section'),rows=el('div',null,'tm-rows');
   section.append(el('h3',title),rows);groups.append(section);
   for(const id of ids){
    const b=button('manage-link',()=>go(id)),icon=el('img'),copy=el('span');
    b.dataset.entry=id;b.setAttribute('aria-label',tools[id][0]);icon.alt='';icon.src=assetBase+'manage/'+(id==='context'?'identity':id)+'.svg';
    copy.append(el('b',tools[id][0]),el('small',hints[id]));
    b.append(icon,copy,el('em'),art('next'));rows.append(b);
   }
  }
  return root;
 }
 function cover(root){
  const hero=el('div',null,'tw-cover'),copy=el('div',null,'tw-world-caption');
  const name=el('strong','本档世界'),state=el('div',null,'tw-book-state'),hint=el('small','正在读取当前存档…');
  copy.append(name,state,hint);hero.append(art('sea'),art('tisya'),copy);root.prepend(hero);
  return world=>{
   name.textContent=world?.name||'本档世界';name.title=name.textContent;
   state.replaceChildren(art('archive'),world?.kind==='character'?'已识别角色书':world?.kind==='choice'?'待确认所属世界':world?.linked?'已关联存档书':world?'当前会话':'尚未进入存档');
   hint.textContent=world?.kind==='character'?'保存时沿用角色书世界':world?.kind==='choice'?'请在管理的身份页确认':world?'世界设定随归档逐步补全':'请先进入一条聊天';
  };
 }
 return {route,list,cover,valid:id=>Object.hasOwn(primary,id)||Object.hasOwn(tools,id),hasExtra:id=>Object.hasOwn(extras,id)};
}
