import {deskMediaCSS,displayPhone,mediaFace,phoneGallery,phoneImages,renderSms} from './phone-media-ui.js';
import {allowedStickers,blankMedia} from './engine/phone-multimedia.mjs';
import {companionPages} from './phone-companion.js';
import {phoneTemplate,phoneHeading,previewSheet,auxiliaryFields,PHONE_SHEET_BATCH} from './engine/phone-sheet.mjs';
import {DIRECTORY_LIMITS} from './engine/phone-directory.mjs';
import {parsePhoneApps,PHONE_PAGE_SIZE} from './engine/phone-workspace.mjs';

const styles=`
.tisya-phone-speak{display:block;margin:6px 0;min-height:36px;max-width:100%}
.tisya-phone-speak[data-speaking]{font-size:0;background:#285650;color:white}
.tisya-phone-speak[data-speaking]::after{content:"■ 停止";font-size:14px}
.tisya-phone-speak[data-speaking=ready]::after{content:"▶ 就绪";font-size:14px}
.tisya-phone-speak[data-speaking=waiting]::after{content:"⋯ 正在合成";font-size:14px}
:host{display:block;width:min(100%,510px);margin:0 auto 20px;--ink:#132c31;--paper:#f8f6ed;--muted:#52696a;--jade:#185b57;color:var(--ink);font:15px/1.55 system-ui,sans-serif;text-align:left;color-scheme:light}
*{box-sizing:border-box}
main{overflow:hidden;border-radius:22px;background:var(--paper);box-shadow:0 12px 35px #091c2322;border:1px solid #21474026}
header,.bar,.entry,.check{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
header{padding:11px 14px;background:#143636;color:#fff8df;justify-content:space-between;flex-wrap:nowrap}
h2,h3,p{margin:0}
h2,h3,.hero b{font:600 18px/1.45 'Noto Serif SC',serif;letter-spacing:.06em}
header h2{text-align:center;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
section,article{display:grid;gap:12px;min-width:0}
section{padding:15px}
article{padding:14px;background:white;border:1px solid #1c48441c;border-radius:15px;gap:9px}
small,.hint,label{color:var(--muted);font-size:13px}
button,input,select,textarea{font:inherit;color:inherit;border-radius:11px;min-width:0}
button{cursor:pointer;min-height:41px;padding:7px 13px;border:0;background:#e1ebe4;color:#164841;touch-action:manipulation}
button:hover{filter:brightness(.95)}
button:disabled{opacity:.46;cursor:default}
button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #bb7e2c;outline-offset:2px}
header button{background:#ffffff12;color:inherit;padding:5px 12px;flex-shrink:0}
.primary{background:var(--jade);color:white}
.danger{color:#8d3629;background:#f9e8df}
label{display:grid;gap:4px}
input,select,textarea{padding:10px;background:#fffef9;border:1px solid #bfd0c6;width:100%;color:var(--ink);font-size:16px}
input[type=checkbox]{width:19px;height:19px;accent-color:var(--jade);flex:none}
textarea{resize:vertical;min-height:78px}
.hero{position:relative;isolation:isolate;overflow:hidden;display:grid;align-content:center;min-height:128px;background:linear-gradient(112deg,#163637,#316961);color:#fff7db;border-radius:17px;padding:20px}
.hero b{font-size:23px;letter-spacing:.16em}
.hero small{color:#e3d7b6;letter-spacing:.15em;font-size:11px}
.hero svg{position:absolute;right:0;bottom:0;height:100%;z-index:-1}
.apps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px 6px;padding:7px 0}
.tile{background:none;display:grid;justify-items:center;align-content:start;gap:6px;padding:0;font-size:13px;color:var(--ink)}
.tile span{max-width:100%;overflow-wrap:anywhere}
.tile svg{width:49px;height:49px;box-shadow:0 3px 0 #223e3912;background:var(--jade);padding:11px;color:#fffce9;border-radius:16px}
.tile:nth-child(4n+2) svg{background:#345368}.tile:nth-child(4n+3) svg{background:#94513f}.tile:nth-child(4n+4) svg{background:#e6d5ad;color:#49391e}
.entry{background:#fff;border:1px solid #143b331c;border-radius:13px;padding:8px 10px;flex-wrap:nowrap}
.entry button{flex:1;text-align:left;display:grid;background:none;padding:4px;color:var(--ink)}
.entry small{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.entry strong,.prose,.bubble,output{overflow-wrap:anywhere;white-space:pre-wrap}
.bar{justify-content:space-between}
output{display:block;padding:9px 14px;background:#fcf2d8;color:#6c4412;font-size:14px}
output:empty{display:none}
.thread{display:flex;flex-direction:column;gap:10px;max-height:42dvh;overflow:auto;overscroll-behavior:contain;padding:4px}
.bubble{padding:10px 14px;max-width:88%;align-self:flex-start;border-radius:4px 15px 15px;background:white}
.out{align-self:flex-end;background:#d8ede2;border-radius:15px 4px 15px 15px}
.bubble small{display:block;margin-top:5px;font-size:11px}
.tisya-phone-update-route{display:grid;grid-template-columns:1fr 7em;gap:9px;align-items:center}
.tisya-phone-arc-copy{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8}
@media(max-width:370px){section{padding:11px}.hero{padding:13px}.hero svg{right:-34px}.tile svg{width:43px;height:43px}.tile{font-size:12px}}
`;
const icons={
 gallery:'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M17 8a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 1 1 2.4 0',
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
 calendar:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15h3m3 0h2',
 shop:'M4 7h16l1 14H3zM8 10V6a4 4 0 0 1 8 0v4',
 food:'M2 13h20M3 13a9 9 0 0 0 18 0M8 9q-2-2 0-5m5 5q-2-3 0-7m5 7q-2-2 0-5',
 wallet:'M20 8H4a2 2 0 0 1 0-4h13v4M2 6v13h18V8m0 4h-6v4h6',
 schedule:'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M7 16v4',
 plan:'M3 5l8 1v15l-8-2zM21 5l-8 1v15l8-2zM6 10l2 1m8 0 2-1',
 chat:'M3 5h18v12H9l-6 4z M8 10h8M8 13h4',sms:'M2 5h20v14H2zM2 6l10 8 10-8',
 book:'M6 3h14v18H6zM3 7h4M3 12h4M3 17h4M16 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 17q4-6 8 0',
 notes:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h5',tasks:'M5 3h14v18H5zM8 9l2 2 5-5M9 16h6',
 feed:'M3 4h18v15H3zM7 8h4v4H7zM14 8h4M14 12h4M7 16h11',
 network:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-10 10 0 20 10-10 0-20',
 life:'M3 10l9-7 9 7v11h-7v-8h-4v8H3z',api:'M8 3v5M16 3v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
 apps:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17.5h7M17.5 14v7',
 identity:'M17 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0M3 21c1-9 17-9 18 0'
};
const date=ms=>new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const example='format: tisya.phone/1\napps:\n  - id: pier\n    name: 港口简报\n    type: feed\n    items:\n      - title: 渡船时刻\n        body: 每日九点开船。';
export function mountPhoneDesk(root,{service,mediaReader=null,avatar,getLife,hostContext,unread=false,schedule=false,onFrame=null,openExtensions=null,openChat,openNetwork,openLife,openIdentity}){
 const doc=root.ownerDocument,view=doc.defaultView,shadow=root.attachShadow({mode:'open'});
 const el=(tag,cls='',text='')=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 const main=el('main'),head=el('header'),panel=el('section'),status=el('output');
 status.setAttribute('role','status');main.append(head,status,panel);shadow.append(el('style','',styles+deskMediaCSS+(onFrame?`
:host{margin:0;width:100%;height:100%}
main{height:100%;display:flex;flex-direction:column;box-shadow:none;border:0;border-radius:0}
main>header{flex-shrink:0;padding:24px 24px 10px}
main>output{max-height:25%;overflow:auto}
main>section{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;display:block;padding:14px 20px 36px;scroll-padding:12px}
main>section>*+*{margin-top:10px}
main>section:has(>.tisya-phone-media-phone){padding:0;display:flex;flex-direction:column}
main>section .tisya-phone-media-phone{flex:1;padding:0;margin:0;min-height:0}
main>section .tisya-phone-media-phone:after{display:none}
main>section .tisya-phone-media-screen{height:100%;border-radius:0}
main>section .tisya-phone-media-composer{padding-bottom:20px}
@media(max-width:380px){.apps{grid-template-columns:repeat(3,minmax(0,1fr))}main>header{padding-inline:17px}}
`:'')),main);
 let images;
 let closed=false,dirty=false,running=false,epoch=0;
 const confirmLeave=()=>{
  if(dirty&&!view.confirm('放弃这次还没保存的修改？'))return false;
  dirty=false;return true;
 };
 function notify(message){status.textContent=message}
 function report(e){
  if(!closed)notify(e?.code?.startsWith('PHONE_')?e.message:'操作未完成。请核对当前会话、资料或连接，重新打开后再试。');
 }
 async function run(action){
  if(closed||running)return;
  running=true;main.setAttribute('aria-busy','true');notify('');
  try{service.current();await action()}catch(e){report(e)}
  finally{running=false;main.removeAttribute('aria-busy')}
 }
 function button(text,action,cls=''){
  const n=el('button',cls,text);n.type='button';n.onclick=()=>run(action);return n;
 }
 const hint=text=>el('p','hint',text);
 const bar=(...nodes)=>{const n=el('div','bar');n.append(...nodes);return n};
 function show(title,back=home){
  mediaReader?.stop(panel);
  images?.close();images=phoneImages({view,service,getLife});
  epoch++;dirty=false;panel.replaceChildren();panel.scrollTop=0;
  head.replaceChildren(button(back?'‹ 返回':'会话',()=>confirmLeave()&&(back||openChat)()),el('h2','',title),
   button(back?'桌面':'设置',()=>confirmLeave()&&(back?home():preferences())));
  main.parentNode.host?.closest('.tisya-page')?.scrollTo?.(0,0);
 }
 function field(parent,label,value='',max=100,rows=0){
  const box=el('label','',label),n=el(rows?'textarea':'input');n.value=value||'';n.maxLength=max;
  if(rows)n.rows=rows;n.oninput=()=>{dirty=true};box.append(n);parent.append(box);return n;
 }
 function check(label,checked,fn){
  const box=el('label','check'),n=el('input');n.type='checkbox';n.checked=checked;
  n.setAttribute('aria-label',label);n.onchange=()=>fn(n.checked);box.append(n,el('span','',label));return box;
 }
 function entry(title,detail,fn,prefix){
  const row=el('div','entry'),b=button('',fn);
  b.append(el('strong','',title),el('small','',detail||'查看'));if(prefix)row.append(prefix);
  row.append(b,el('span','hint','›'));return row;
 }
 function pager(parent,{page,last},go){
  if(last<=0)return;
  const prev=button('上一页',()=>go(page-1)),next=button('下一页',()=>go(page+1));
  prev.disabled=!page;next.disabled=page===last;parent.append(bar(prev,hint((page+1)+' / '+(last+1)),next));
 }
 function tile(parent,label,type,action){
  const b=button('',action,'tile');
  b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path d="'+icons[type]+'"/></svg>';
  b.append(el('span','',label));parent.append(b);
 }
 const pages=companionPages({service,el,show,bar,panel,hint,button,check,field,notify,pager,dirty:()=>{dirty=true},leave:confirmLeave});
 const sms={key:'builtin/sms',name:'短信',type:'sms'};
 function app(parent,a){
  tile(parent,a.name,a.type,()=>a.type==='sms'?contacts(a):a.type==='feed'?feed(a):notes(a));
 }
 function home(){
  show('月潮',null);
  const hero=el('div','hero');
  hero.innerHTML='<svg viewBox="0 0 220 130" aria-hidden="true"><circle cx="156" cy="51" r="31" fill="#efdbac"/><g stroke="#ebd9af" stroke-width=".8" fill="none"><path d="M96 43h38m-20-6h24m-8 44h90M180 64h40M65 25h7m-3-4v8m130 4h8m-4-4v8"/>'+Array.from({length:12},(_,i)=>'<path opacity=".55" d="M0 '+(110+i*2)+'Q55 '+(66+i*4)+' 122 '+(102+i*3)+'T238 '+(76+i*5)+'"/>').join('')+'</g></svg>';
  hero.append(el('small','','TISYA  /  通信'),el('b','','潮声常伴'));
  const grid=el('div','apps');panel.append(hero,grid);
  tile(grid,'常规聊天','chat',openChat);app(grid,sms);tile(grid,'通讯录','book',()=>contacts());
  app(grid,{key:'builtin/notes',name:'备忘录',type:'notes'});app(grid,{key:'builtin/tasks',name:'待办',type:'tasks'});
  tile(grid,'社交网络','network',openNetwork);tile(grid,'生活应用','life',openLife);
  for(const [id,name]of [['map','地图'],['calendar','日程'],['shop','商城'],['food','外卖'],['wallet','钱包']])tile(grid,name,id,()=>openLife(id));
  tile(grid,'本地图库','gallery',()=>gallery());tile(grid,'更新方式','schedule',openExtensions||pages.schedule);tile(grid,'场外规划','plan',pages.planning);
  tile(grid,'辅 API','api',preferences);tile(grid,'应用管理','apps',manage);tile(grid,'世界与身份','identity',openIdentity);
  const group=(name,apps)=>{
   if(!apps.length)return;
   const groupGrid=el('div','apps');panel.append(el('h3','',name),groupGrid);
   for(const a of apps)app(groupGrid,a);
  };
  for(const c of service.catalog.contacts)group(c.name+' · 卡片应用',service.catalog.apps.filter(a=>a.contact===c.key));
  if(service.catalog.invalidCards)panel.append(hint('有 '+service.catalog.invalidCards+' 份卡片应用格式不完整，已跳过。'));
  const saved=epoch;
  service.desktop().then(apps=>{if(saved===epoch&&!closed)group('已安装',apps)}).catch(e=>{if(saved===epoch)report(e)});
 }
 async function preferences(){
  const {routes,route}=await service.preferences();
  show('辅 API');
  const box=el('article'),label=el('label','','酒馆连接'),select=el('select');label.append(select);box.append(label);
  for(const r of [{id:'',name:'选择独立连接'},...routes]){
   const option=el('option','',r.name+(r.model?' · '+r.model:''));option.value=r.id;select.append(option);
  }
  select.value=route?.connection||'';
  const model=field(box,'模型覆盖（留空沿用所选连接）',route?.model,160);
  select.onchange=()=>{model.value='';dirty=true};
  if(!routes.length)box.append(hint('请先在酒馆的连接管理器中保存一个聊天补全连接，再回来选择。'));
  if(route&&!routes.some(r=>r.id===route.connection))box.append(hint('已保存的连接不可用，请重新指定。'));
  const actions=bar(button('保存连接',async()=>{
   await service.saveRoute(select.value,model.value,route);home();notify('已保存本机辅 API。');
  },'primary'));
  if(route)actions.append(button('断开连接',async()=>{await service.saveRoute(null,'',route);home();notify('手机连接已断开。')},'danger'));
  box.append(actions);panel.append(box,hint('仅保存连接引用和模型。常规聊天仍由酒馆发送。切换连接不会补发历史消息。'));
 }
 async function manage(){
  const installed=await service.desktop();show('应用管理');
  const box=el('article');panel.append(hint('可粘贴 YAML 或 JSON。支持资讯、备忘录、待办和短信，角色卡自带的应用随卡载入。'),box);
  const input=field(box,'应用包','',160000,7);input.placeholder=example;
  const preview=el('div');
  input.oninput=()=>{dirty=true;preview.replaceChildren()};
  box.append(bar(button('填入示例',()=>{if(!input.value||confirmLeave()){input.value=example;input.oninput()}}),button('预览应用',()=>{
   preview.replaceChildren();const raw=input.value,apps=parsePhoneApps(raw);
   for(const a of apps)preview.append(el('p','',a.name+' · '+({notes:'备忘录',sms:'短信',tasks:'待办',feed:'资讯'})[a.type]));
   preview.append(button('确认安装',async()=>{if(input.value!==raw)return;await service.install(raw);home();notify('应用已安装。')},'primary'));
  })),preview);
  for(const a of installed)panel.append(bar(el('strong','',a.name),button('移除',async()=>{
   if(confirmLeave()&&view.confirm('移除应用并保留原记录？')){await service.removeApp(a.key);await manage()}
  },'danger')));
 }
 async function feed(a,page=0,updatesPage){
  const updates=await service.feedUpdates(a.key,updatesPage);
  if(closed)return;
  show(a.name);const start=page*PHONE_PAGE_SIZE;
  if(!page&&updates.rows.length){
   panel.append(el('h3','','手机回合更新'));
   for(const item of updates.rows.reverse())panel.append(entry(date(item.at),item.text.slice(0,64),()=>{
    show(a.name,()=>feed(a,page,updates.page));const box=el('article');
    box.append(hint(date(item.at)),el('div','prose',item.text));panel.append(box);
   }));
   pager(panel,updates,p=>feed(a,page,p));
   panel.append(el('h3','','应用原有内容'));
  }
  for(const item of a.items.slice(start,start+PHONE_PAGE_SIZE))panel.append(entry(item.title,item.body.slice(0,64),()=>{
   show(a.name,()=>feed(a,page));const box=el('article');box.append(el('h3','',item.title),el('div','prose',item.body));panel.append(box);
  }));
  if(!a.items.length)panel.append(hint('暂无条目。'));
  pager(panel,{page,last:Math.ceil(a.items.length/PHONE_PAGE_SIZE)-1},p=>feed(a,p));
 }
 async function notes(a,page,committed){
  const data=committed??await service.list(a.key,a.type,page),task=a.type==='tasks';
  show(a.name);panel.append(bar(hint('仅保存在当前手机。'),button(task?'新增待办':'新建备忘',()=>editNote(a),'primary')));
  if(!data.rows.length)panel.append(hint('这页还没有记录。'));
  for(const row of data.rows.reverse())panel.append(entry((task?row.done?'已完成 · ':'待办 · ':'')+row.title,date(row.at)+'  '+row.preview,()=>editNote(a,{...row,page:data.page})));
  pager(panel,data,p=>notes(a,p));
 }
 async function editNote(a,summary){
  const item=summary?await service.note(a.key,a.type,summary):{};
  show(a.name,()=>notes(a,summary?.page));
  const box=el('article'),title=field(box,'标题',item.title),body=field(box,'内容',item.body,12000,8);
  let done=item.done;
  if(a.type==='tasks')box.append(check('已完成',done,x=>{done=x;dirty=true}));
  const actions=bar(button('保存',async()=>{
   if(!title.value.trim())return notify('请先填写标题。');
   const saved=await service.saveNote(a.key,a.type,{title:title.value,body:body.value,done},summary);
   if(!closed)await notes(a,undefined,saved);
  },'primary'));
  if(summary)actions.append(button('删除',async()=>{
   if(!view.confirm('确定删除这条记录？'))return;
   const saved=await service.saveNote(a.key,a.type,{},summary,true);
   if(!closed)await notes(a,undefined,saved);
  },'danger'));
  box.append(actions);panel.append(box);
 }
 async function contacts(a,init=false){
  const data=await service.directory(),rows=data.rows.filter(r=>!a||!r.self&&(!a.contact||a.contact===r.key));
  show(init?'初始化填表':a?.name||'通讯录',init?()=>contacts():home);
  const selected=new Set(init?rows.filter(r=>r.changed):[]);
  const list=el('div'),query=el('input'),count=hint('');
  query.placeholder='搜索姓名、账号或联络号';query.setAttribute('aria-label',query.placeholder);
  if(!a)panel.append(hint([data.worldName||'当前会话',data.era,'手机专用 · '+rows.length+' 人'].filter(Boolean).join('  /  ')));
  let updateCount=()=>{};
  if(init){
   panel.append(hint('按档案与世界匹配。勾选本次要入档的人，点姓名核对和修改。已有值及手动留空会保留。'));
   const all=button('全选',()=>{for(const r of rows)selected.add(r);paint()}),none=button('清空选择',()=>{selected.clear();paint()});
   const save=button('确认入档',async()=>{
    if(!selected.size)return notify('请勾选要保存的人物。');
    if(text.value.trim())return notify('请先把粘贴的简表填入预览，或清空简表。');
    const n=await service.saveDirectory([...selected]);await contacts();notify('已更新 '+n+' 份手机档案。');
   },'primary');
   const sheet=el('details'),sheetBody=el('article'),summary=el('summary','','批量粘贴手机简表');
   sheet.append(summary,sheetBody);
   const text=field(sheetBody,'按列表序号填写，限勾选人物的空项。','',64000,5);
   text.placeholder='【手机联络档案／1】\n2 电话：港务局 073 分机\n3 住址：南堤街七号';
   sheetBody.append(hint(phoneTemplate.fields.slice(1).map(f=>f.row+' '+f.label).join(' · ')),button('填入预览',()=>{
    const changes=previewSheet(new Map([...selected].map(r=>[index.get(r),r])),text.value);
    for(const [r,fields] of changes){
     for(const [k,v] of Object.entries(fields)){r.fields[k]=v;r.origins[k]='简表'}
     r.changed=true;
    }
    text.value='';dirty=true;sheet.open=false;paint();notify('已填入 '+changes.size+' 份预览。请核对后确认入档。');
   }));
   const progress=hint(''),explain=hint('');
   const autofill=button('辅助填表',async()=>{
    if(text.value.trim())return notify('请先处理粘贴的简表。');
    const group=new Map([...selected].map(row=>[index.get(row),row]));
    const controls=[...panel.querySelectorAll('input,button,textarea')];
    for(const n of controls)n.disabled=true;
    const stop=button('停止',()=>{});stop.onclick=()=>{service.stop();stop.disabled=true};
    const update=(i,total)=>{progress.textContent='正在填表 '+i+' / '+total+' ';progress.append(stop)};
    update(1,1);
    try{
     const changes=await service.fillDirectory(group,update);
     if(closed)return;
     for(const [row,fields]of changes){
      for(const [k,v]of Object.entries(fields)){row.fields[k]=v;row.origins[k]='辅助拟填'}
      row.changed=true;
     }
     if(changes.size)dirty=true;
     notify(changes.size?'已为 '+changes.size+' 人拟填。请逐项核对，确认入档后才会保存。':'没有新增建议。');
    }finally{
     for(const n of controls)n.disabled=false;
     progress.replaceChildren();paint();
    }
   });
   updateCount=()=>{
    count.textContent='已选 '+selected.size+' 人';
    const n=[...selected].filter(r=>auxiliaryFields(r).length).length;
    autofill.disabled=!n;save.disabled=!selected.size;
    explain.textContent=n?'将用辅 API 请求 '+Math.ceil(n/PHONE_SHEET_BATCH)+' 次，发送 '+n+' 人的姓名、公开身份、简介、空项编号与世界摘要。只拟填电话、住址、账号和简介。':'所选人物没有可辅助填写的空项。';
   };
   panel.append(bar(all,none,count),sheet,explain,bar(autofill,save),progress);
  }else if(a)panel.append(bar(hint('选择短信收件人'),button('设置辅 API',preferences)));
  else panel.append(bar(hint('档案与原始设定分开保存。'),button('初始化填表',()=>contacts(null,true),'primary')));
  panel.append(query,list);list.style.display='grid';list.style.gap='8px';
  const index=new Map(rows.map((r,i)=>[r,i+1]));
  function paint(page=0){
   const q=query.value.trim().toLowerCase(),filtered=q?rows.filter(({fields:f})=>[f.name,f.handle,f.phone_number].some(v=>v?.toLowerCase().includes(q))):rows;
   list.replaceChildren();updateCount();
   if(!filtered.length)list.append(hint(q?'没有匹配的联系人。':'暂无可用人物，请先载入角色卡或人物档案。'));
   for(const r of filtered.slice(page*PHONE_PAGE_SIZE,(page+1)*PHONE_PAGE_SIZE)){
    const f=r.fields,by=[r.self?'本人':null,r.source+' '+index.get(r),f.identity,f.phone_number||f.handle,Object.values(r.origins).includes('简表')&&r.changed?'简表预览':r.version?r.changed?'有新字段':'已入档':'待入档'].filter(Boolean).join(' · ');
    const toggle=init?check('选择 '+index.get(r),selected.has(r),on=>{if(on)selected.add(r);else selected.delete(r);updateCount()}):null;
    if(toggle)toggle.lastChild.hidden=true;
    const proposed=Object.keys(f).filter(k=>r.origins[k]==='辅助拟填'&&r.changed);
    const node=entry(f.name||'未命名',by,()=>{
     if(a&&(r.version||service.catalog.contacts.some(c=>c.key===r.key)))return thread(a,r);
     return contactForm(r,index.get(r),a,init?{selected,paint,page}:null);
    },toggle??(a?mediaFace(el,avatar,r,images):null));
    if(proposed.length)node.querySelector('button').append(el('span','prose','辅助拟填 · '+proposed.map(k=>f[k]).join(' / ')));
    list.append(node);
   }
   if(filtered.length)pager(list,{page,last:Math.ceil(filtered.length/PHONE_PAGE_SIZE)-1},paint);
  }
  query.oninput=()=>paint();paint();
 }
 function contactForm(row,num,a,batch){
  const saved=batch?[...panel.childNodes]:null,priorDirty=dirty;
  const back=()=>{
   if(!batch)return contacts(a);
   show('初始化填表',()=>contacts());panel.append(...saved);batch.paint(batch.page);dirty=priorDirty;
  };
  show('联络档案',back);
  if(batch)dirty=priorDirty;
  const box=el('article'),inputs={};panel.append(hint(phoneHeading(num)+' · '+row.source+(row.self?' · 本人':'')),box);
  for(const {row:i,key,label} of phoneTemplate.fields){
   inputs[key]=field(box,i+'  '+label+'  ·  '+(row.origins[key]||'空白'),row.fields[key],DIRECTORY_LIMITS[key],['note','voice','bio'].includes(key)?3:0);
  }
  box.append(hint('短信可用姓名、公开身份、简介与说话习惯。其余字段只在手机内使用。'));
  const save=async go=>{
   const fields=Object.fromEntries(Object.entries(inputs).map(([k,n])=>[k,n.value.trim()]));
   if(!fields.name)return notify('请先填写姓名。');
   if(batch){
    for(const [k,v]of Object.entries(fields))if(v!==(row.fields[k]||'')){row.fields[k]=v;row.origins[k]='手填';row.changed=true}
    batch.selected.add(row);back();dirty=true;return;
   }
   await service.saveDirectory([{...row,fields}]);if(go)return thread(a||sms,{...row,fields,version:true});
   await contacts();notify('手机档案已保存。');
  };
  const actions=bar(button(batch?'保留到预览':'保存档案',()=>save(false),'primary'));
  if(!row.self&&!batch)actions.append(button('保存并写短信',()=>save(true)));
  box.append(actions);
 }
 async function gallery(app,person,page){
  if(!confirmLeave())return;
  const draft=await service.media(),contacts=(await service.directory()).rows.filter(r=>!r.self);
  if(closed)return;
  const back=person?()=>thread(app,person,page):()=>{readFrame();home()};
  show(person?'会话换装':'本地图库',back);
  phoneGallery({panel,el,button,hint,check,field,bar,run,dirty:()=>{dirty=true},notify,images,back,app,person,draft,contacts});
 }
 async function thread(a,r,page,committed){
  const key=a.key,contact=r.key,data=committed??await service.messages(key,contact,page),last=data.rows.at(-1);
  if(closed)return;
  show(r.fields.name,()=>contacts(a));const log=el('div','thread');
  const composer=el('div','tisya-phone-compose'),tray=el('div','tisya-phone-compose-tray');
  const picker=el('div','tisya-phone-media-pick'),rowBar=el('div','tisya-phone-compose-row'),state=hint('');
  picker.hidden=tray.hidden=true;
  composer.append(state,rowBar,picker,tray);
  tray.append(hint(a.name+' · '+(r.fields.phone_number||r.fields.handle||r.source)));
  pager(tray,data,p=>confirmLeave()&&thread(a,r,p));
  if(!data.rows.length)log.append(hint('还没有短信。'));
  let input=null,minute;
  function insert(text){
   if(!input)return notify('请在最新一页回复，或等上一条消息处理完。');
   const next=(input.value?input.value+'\n':'')+text;
   if(next.length>input.maxLength)return notify('短信已达长度上限。');
   input.value=next;input.oninput();toggle();input.focus();
  }
  const profile=data.media??blankMedia();onFrame?.(profile.frame);
  const pat=()=>insert('〔拍一拍〕');
  const face=displayPhone({el,button,log,composer,wrap:panel,images,avatar,app:a,person:r,profile,change:()=>confirmLeave()&&gallery(a,r,data.page),pat});
  for(const row of data.rows){
   const at=Number.isFinite(row.at)?Math.floor(row.at/60000):null;
   if(at!==null&&minute!==at){minute=at;log.append(el('time','tisya-phone-media-time',date(row.at)))}
   renderSms({row,el,log,avatar,person:r,face,images,profile,hostContext,mediaReader,notify,service});
   if(row.aside)log.append(hint('缇斯亚 · '+row.aside));
   for(const item of row.items??[]){
    const details=el('details','tisya-phone-turn-item');
    details.append(el('summary','',item.label),el('div','prose',item.text));log.append(details);
   }
   if(row.itemsInvalid)log.append(hint(row.missingItems?'有 '+row.missingItems+' 项缺少可用回文，未自动补跑。':'部分附加内容未通过核对，未写入应用。'));
  }
  function icon(label,path,action){
   const b=button(label,action,'icon');
   b.setAttribute('aria-label',label);b.setAttribute('aria-expanded','false');b.title=label;
   b.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="'+path+'"/></svg>');
   return b;
  }
  const more=icon('更多','M7 12h10M12 7v10',()=>toggle(tray));
  const emoji=icon('表情','M8.5 9.5v.8m7-.8v.8M8 14q4 5 8 0',()=>{
   const stickers=allowedStickers(profile,contact);
   if(!stickers.length)return notify('点右上方「换装」上传图片，添加通用或角色表情。');
   if(!picker.childElementCount)for(const s of stickers){
    const b=button('',()=>insert('〔表情〕'+s.name),'tisya-phone-media-tile');
    const img=el('img');img.alt=s.description;img.loading='lazy';images.paint(img,s.id);b.append(img,el('span','',s.name));picker.append(b);
   }
   toggle(picker);
  });
  function toggle(which){
   const stick=log.scrollHeight-log.clientHeight-log.scrollTop<8;
   for(const [box,button]of [[tray,more],[picker,emoji]]){
    box.hidden=which!==box||!box.hidden;
    if(!box.hidden)box.scrollTop=0;
    button.setAttribute('aria-expanded',String(!box.hidden));
   }
   if(stick)log.scrollTop=log.scrollHeight;
  }
  async function ready(){
   log.scrollTop=log.scrollHeight;
   if(log.isConnected&&!doc.hidden)try{await service.markRead?.(data)}catch{if(!closed&&log.isConnected)notify('未读状态暂未保存，下次打开时会再显示。')}
  }
  if(data.page!==data.last){
   rowBar.className='bar';rowBar.append(more,button('回到最新',()=>thread(a,r)));toggle(tray);return ready();
  }
  if(!last?.pending){
   input=el('textarea');input.rows=1;input.maxLength=2000;input.placeholder='写短信';input.setAttribute('aria-label','写短信');
   input.oninput=()=>{dirty=!!input.value;input.style.height='auto';input.style.height=(input.scrollHeight+2)+'px'};
   input.onfocus=()=>toggle();
   rowBar.append(more,input,emoji,button('发送',()=>send(),'primary'));
   tray.append(button('拍一拍',pat));
  }else{
   rowBar.className='bar';rowBar.append(more,button(last.lane?'改为立即发送':'重试',()=>send(last.id),'primary'));
   if(last.lane)state.textContent=last.lane==='main'?'已留给下轮正文。':'已留给下一次合批。';
  }
  const turn=el('details'),selected=new Set(),options=last?.pending?last.options:null;
  const title=el('summary'),caption=()=>{title.textContent='本轮应用与扩展 · '+selected.size+' 项'};
  turn.append(title);
  const targets=data.targets??[];
  for(const t of targets){
   const active=options?options.selected.includes(t.id):t.kind!=='app';
   if(active)selected.add(t.id);
   turn.append(check(t.label,active,on=>{if(on)selected.add(t.id);else selected.delete(t.id);caption()}));
  }
  let aside=!!options?.aside;
  turn.append(check('缇斯亚吐槽',aside,on=>{aside=on}),
   hint('本轮只发送勾选项的公开依据。勾选应用会带上应用名和前两条内容摘要。附加内容留在手机里。'));
  caption();tray.append(turn);
  const actions=bar();
  async function send(retryId){
   const text=input?.value.trim();
   if(!retryId&&!text)return notify('请填写短信内容。');
   const stop=button('停止',()=>{});stop.onclick=()=>{service.stop();stop.disabled=true};
   toggle();
   const controls=[...panel.querySelectorAll('button:enabled,input:enabled,textarea:enabled')];
   for(const n of controls)n.disabled=true;
   state.textContent='正在等待角色回复…';state.append(stop);
   try{
    const saved=await service.reply(key,contact,text,retryId,{selected:[...selected],aside});
    if(!closed)await thread(a,r,undefined,saved);
   }catch(e){
    if(closed)return;
    for(const n of controls)n.disabled=false;
    state.replaceChildren();
    const fresh=await service.messages(key,contact);
    if(!closed&&fresh.rows.at(-1)?.pending)await thread(a,r,undefined,fresh);
    report(e);
   }
  }
  if(input){
   for(const [side,label] of [['out','记录发出'],['in','记录收到']])actions.append(button(label,async()=>{
    if(!input.value.trim())return notify('请填写短信内容。');
    const saved=await service.record(key,contact,input.value,side);
    if(!closed)await thread(a,r,undefined,saved);
   }));
   const later=async lane=>{
    if(!input.value.trim())return notify('请填写短信内容。');
    const saved=await service.defer(key,contact,input.value,lane);
    if(!closed)await thread(a,r,undefined,saved);
   };
   actions.append(button('随下轮正文',()=>later('main')),button('等下次合批',()=>later('aux')));
   tray.append(hint('随下轮正文发送时，私聊会进入正文模型和原始楼层。'));
  }
  if(last&&!last.generated)actions.append(button('撤回末条',async()=>{
   if(confirmLeave()){
    const saved=await service.retract(key,contact,last.id);
    if(!closed)await thread(a,r,undefined,saved);
   }
  }));
  tray.append(actions,hint('每次发送或重试请求一次辅 API。使用本会话最近 12 条消息、最近 3 份已确认纪要、双方称呼、角色公开资料、空项名称、世界摘要和本轮勾选项。'),button('设置辅 API',()=>confirmLeave()&&preferences()));
  return ready();
 }
 function readFrame(){
  const start=epoch;
  if(onFrame&&service.media)Promise.resolve().then(()=>service.media()).then(({profile})=>{
   if(!closed&&epoch===start)onFrame(profile.frame);
  }).catch(()=>{});
 }
 home();readFrame();
 if(schedule)void run(pages.schedule);
 else if(unread)void run(async()=>{
  const recent=await service.inbox();
  if(recent&&!closed)await thread(recent.app,recent.recipient,undefined,recent.data);
 });
 return {kind:'phone-desk',root,dispose(){images?.close();mediaReader?.stop(panel);closed=true;epoch++;service.dispose();shadow.replaceChildren()},
  requestLeave(){return {allowed:!dirty,reason:'有尚未保存的手机内容。'}},confirmLeave};
}

// The desktop and the legacy life iframe use the same device, outside the book page.
export function phoneSurface(document,id,dismiss,{plain=false,motion=true}={}){
 const win=document.defaultView,dialog=document.createElement('dialog'),screen=document.createElement('div');
 const style=document.createElement('style'),handle=document.createElement('button');
 const asset=new URL('./assets/visual/phone/frameExpanded.webp',import.meta.url).href;
 dialog.id='tisya-device';dialog.setAttribute('aria-label','小手机');dialog.setAttribute('data-tt-mobile-surface','none');
 dialog.dataset.frame=plain?'plain':'gem';screen.id=id;screen.className='tisya-device-screen';
 handle.type='button';handle.className='tisya-device-home';handle.setAttribute('aria-label','收起手机');handle.title='收起手机';
 style.textContent=`
 #tisya-device{--dw:min(440px,calc(100vw - 8px),max(320px,54dvh));--dh:min(860px,calc(100dvh - 12px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px)),calc(var(--dw)*1.96));
 position:fixed!important;inset:0!important;margin:auto!important;padding:0!important;border:0!important;outline:0;overflow:visible!important;
 width:var(--dw)!important;max-width:calc(100vw - 8px)!important;height:var(--dh)!important;max-height:100dvh!important;
 background:transparent!important;background-image:none!important;box-shadow:none!important;backdrop-filter:none!important;color-scheme:normal;box-sizing:border-box;isolation:isolate;}
 #tisya-device::backdrop{background:transparent!important;backdrop-filter:none!important}
 #tisya-device:after{content:"";position:absolute;inset:0;box-sizing:border-box;pointer-events:none;z-index:2;
 border:solid transparent;border-width:min(24vw,96px) min(17vw,68px) min(21vw,84px) min(19vw,76px);
 border-image:url("${asset}") 180 134 164 152 stretch}
 #tisya-device>.tisya-device-screen{position:absolute;inset:min(5.8vw,25px) min(4.8vw,19px) min(6.5vw,28px) min(7.7vw,33px);
 display:block;overflow:hidden;margin:0;width:auto;height:auto;max-width:none;min-width:0;background:#163735;border-radius:min(9vw,40px);
 box-shadow:0 14px 42px #0007,0 0 0 4px #152a28}
 #tisya-device[data-frame=plain]:after{display:none}
 #tisya-device[data-frame=plain]>.tisya-device-screen{inset:7px 9px 24px;border-radius:24px;box-shadow:0 0 0 6px #172c2b,0 14px 38px #0007}
 #tisya-device>.tisya-device-home{display:block;position:absolute;z-index:3;bottom:0;left:calc(50% - 58px);width:116px;height:26px;min-height:0;border:0;margin:0;padding:0;box-shadow:none;background:none;cursor:pointer}
 #tisya-device>.tisya-device-home:after{display:block;content:"";width:66px;height:4px;background:#fae6bb;border-radius:3px;margin:auto;box-shadow:0 1px 4px #122b2a}
 #tisya-device>.tisya-device-home:focus-visible{outline:2px solid gold}
 @media(prefers-reduced-motion:no-preference){#tisya-device[data-rise][open]{animation:tisya-pickup .19s ease-out}}
 @keyframes tisya-pickup{from{opacity:.3;transform:translateY(32px)}to{opacity:1;transform:none}}
 `;
 if(motion)dialog.setAttribute('data-rise','');
 let busy=false,alive=true;
 async function leave(){
  if(!alive||busy)return;
  busy=true;try{await dismiss()}finally{busy=false}
 }
 handle.onclick=leave;
 dialog.oncancel=e=>{e.preventDefault();void leave()};
 dialog.onclick=e=>{if(e.target===dialog)void leave()};
 dialog.append(style,screen,handle);document.body.append(dialog);
 const vv=win.visualViewport;
 function resize(){
  if(!vv?.height||!alive)return;
  dialog.style.setProperty('--dh','min(860px,'+Math.max(100,Math.floor(vv.height)-14)+'px,calc(var(--dw)*1.96))');
  dialog.style.setProperty('top',(2*(vv.offsetTop||0)+vv.height-win.innerHeight)+'px','important');
 }
 if(vv){vv.addEventListener?.('resize',resize);vv.addEventListener?.('scroll',resize);resize()}
 dialog.showModal();
 return {screen,frame:value=>{if(alive)dialog.dataset.frame=value==='plain'?'plain':'gem'},dispose(){
  if(!alive)return;alive=false;vv?.removeEventListener?.('resize',resize);vv?.removeEventListener?.('scroll',resize);
  if(dialog.open)dialog.close();dialog.remove();
 }};
}
