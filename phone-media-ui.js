import {MEDIA_STORES,openMediaDatabase,openExistingMediaDatabase} from './engine/media-database.mjs';
import {transact} from './engine/idb-framework.mjs';
import {phoneThemeTokens,PHONE_THEMES} from './phone-life/theme-ui.mjs';
import {photoAvailable} from './phone-life/media-ui.mjs';
import {stableId,fail} from './engine/common.mjs';
import {allowedStickers,checkMedia,devices,mediaThread,smsParts} from './engine/phone-multimedia.mjs';

const scenery=[
 ['port','月下渡口','world-panel/harbor'],['city','白城初晴','world-panel/atlas/places'],['book','灯下手记','world-panel/manage/study'],
 ['stars','星海','reading/stars'],['dawn','朝霞','reading/dawn'],['tower','海上灯塔','world-panel/atlas/buildings']
].map(([id,name,path])=>({id,name,url:new URL('./assets/'+path+'.webp',import.meta.url).href}));
const frame=new URL('./assets/visual/phone/frameExpanded.webp',import.meta.url).href;
const accepted=/^image\/(?:png|jpeg|webp|gif)$/;
function localError(){fail('PHONE_IMAGE_UNAVAILABLE','图片未保存。请检查本机存储和图片格式。')}

// Asset keys never come from a model response. Album grants are resolved
// against the current phone identity, independently on every page visit.
export function phoneImages({view,service,getLife}){
 let disposed=false,opening,lifeTask;
 const pending=new Map(),urls=new Map(),album=new Map(),lazy=new WeakMap();
 const observer=view.IntersectionObserver?new view.IntersectionObserver(entries=>{
  for(const item of entries)if(item.isIntersecting){
   const img=item.target;observer.unobserve(img);load(img,lazy.get(img));
  }
 },{rootMargin:'120px'}):null;
 function assertLive(){if(disposed)fail('PHONE_PAGE_CLOSED','页面已关闭。');service.current()}
 const key=id=>JSON.stringify([...service.mediaKeys,id]);
 async function life(){
  if(!lifeTask)lifeTask=(async()=>{
   let data;
   try{data=await getLife?.()}catch{return null}
   assertLive();
   if(!data?.state?.media)return null;
   for(const p of data.state.media.photos??[]){
    if(!photoAvailable(data.state,p)||p.source!=='file'||!p.assetId||p.mime?.startsWith('video/'))continue;
    const id='album:'+stableId([data.bindingKey,p.id]);
    album.set(id,{id,name:p.title||'相册图片',photo:p.id,key:JSON.stringify([data.mediaOriginContextKey??service.mediaKeys[0],data.bindingKey,p.assetId])});
   }
   return data;
  })();
  return lifeTask;
 }
 async function database(write=false){
  assertLive();
  if(!opening)opening=openExistingMediaDatabase({indexedDB:view.indexedDB,requireStores:[MEDIA_STORES.phoneAssets]});
  let db=await opening;
  if(!db&&write){assertLive();db=await (opening=openMediaDatabase({indexedDB:view.indexedDB}))}
  if(disposed)db?.close();
  assertLive();return db;
 }
 async function url(id){
  if(!id)return '';
  const preset=scenery.find(p=>p.id===id);
  if(preset)return preset.url;
  if(!urls.has(id))urls.set(id,(async()=>{
   let blob=pending.get(id);
   if(!blob){
    if(id.startsWith('album:'))await life();
    const source=id.startsWith('album:')?album.get(id)?.key:key(id);
    if(!source)return '';
    const db=await database();
    if(!db)return '';
    blob=await transact(db,MEDIA_STORES.phoneAssets,'readonly',(s,set)=>{const q=s.get(source);q.onsuccess=()=>set(q.result?.blob)});
   }
   assertLive();return blob&&accepted.test(blob.type)?view.URL.createObjectURL(blob):'';
  })().catch(()=>''));
  const result=await urls.get(id);assertLive();return result;
 }
 function load(img,id){
  url(id).then(src=>{if(!disposed&&src)img.src=src}).catch(()=>{});
 }
 function paint(img,id){
  if(observer&&img.loading==='lazy'){lazy.set(img,id);observer.observe(img)}
  else load(img,id);
 }
 async function add(file){
  if(!accepted.test(file?.type)||!file.size||file.size>20*1024*1024)fail('PHONE_IMAGE_INVALID','请选择 20 MB 以内的 PNG、JPEG、WebP 或 GIF。');
  const test=new view.Image(),src=view.URL.createObjectURL(file);
  try{test.src=src;await test.decode();if(!test.naturalWidth)localError()}catch{localError()}finally{view.URL.revokeObjectURL(src)}
  assertLive();const id=crypto.randomUUID();pending.set(id,file);
  return {id,name:file.name.slice(0,90)};
 }
 async function save(draft){
  checkMedia(draft.profile);
  const uploads=draft.profile.images.filter(p=>pending.has(p.id));
  if(!uploads.length)return service.saveMedia(draft);
  const db=await database(true);
  try{
   await transact(db,MEDIA_STORES.phoneAssets,'readwrite',s=>{
    for(const p of uploads)s.add({id:key(p.id),blob:pending.get(p.id)});
   });
  }catch{localError()}
  try{assertLive();return await service.saveMedia(draft)}
  catch(error){
   // Roll back only new IDs, never remove a previously saved original.
   if(!disposed&&error?.code!=='PHONE_DESK_CHANGED')await transact(db,MEDIA_STORES.phoneAssets,'readwrite',s=>{for(const p of uploads)s.delete(key(p.id))}).catch(()=>{});
   throw error;
  }
 }
 function close(){
  disposed=true;observer?.disconnect();pending.clear();
  for(const task of urls.values())task.then(src=>{if(src)view.URL.revokeObjectURL(src)});
  opening?.then(db=>db?.close(),()=>{});
 }
 return {add,save,life,paint,album,url,close,assertLive};
}

export function phoneGallery({panel,el,button,hint,check,field,bar,run,dirty,notify,images,back,app,person,draft,contacts}){
 const p=draft.profile,thread=person?mediaThread(app.key,person.key):null;
 const target=thread?(p.threads[thread]??={avatar:null,background:null}):null;
 const prefs=el('article'),library=el('article'),pack=el('article'),footer=el('div','tisya-phone-media-save');
 panel.append(prefs,library,pack,footer);
 const captions=()=>[...p.images,...images.album.values(),...scenery];
 const title=id=>captions().find(x=>x.id===id)?.name??'原图不可用';
 function choice(parent,label,items,selected,change){
  const box=el('label','',label),n=el('select');n.setAttribute('aria-label',label);
  for(const [id,name]of items){const opt=el('option','',name);opt.value=id;n.append(opt)}
  n.value=selected;n.onchange=()=>{dirty();change(n.value)};box.append(n);parent.append(box);return n;
 }
 function settings(){
  prefs.replaceChildren(el('h3','','外壳与画风'));
  choice(prefs,'通讯设备',Object.entries(devices),p.device,id=>p.device=id);
  choice(prefs,'手机外壳',[['gem','月潮 · 宝石'],['plain','简洁']],p.frame,id=>p.frame=id);
  choice(prefs,'画风',[['auto','沿用生活手机'],...Object.entries(PHONE_THEMES).map(([id,v])=>[id,v.name])],p.preset,id=>p.preset=id);
  function wallpaper(obj,name,reset){
   const bg=obj.background;
   prefs.append(bar(hint(name+' · '+(bg?title(bg.id):reset)),button(reset,()=>{obj.background=null;dirty();settings()})));
   if(!bg)return;
   choice(prefs,'适配 · '+name,[['cover','铺满裁切'],['contain','保留全图']],bg.fit,id=>bg.fit=id);
   const range=el('input'),label=el('label'),out=hint('');
   range.type='range';range.min=0;range.max=80;range.value=bg.overlay;
   const refresh=()=>{out.textContent='遮罩 · '+bg.overlay+'%'};
   range.oninput=()=>{bg.overlay=Number(range.value);dirty();refresh()};refresh();label.append(out,range);prefs.append(label);
  }
  wallpaper(p,'默认背景','沿用生活手机');
  if(target){
   wallpaper(target,person.fields.name,'跟随默认');
   prefs.append(bar(hint('会话头像 · '+(target.avatar?title(target.avatar):'跟随角色')),button('跟随角色',()=>{target.avatar=null;dirty();settings()})));
  }else prefs.append(hint('在会话里点「换装」，可以单独换那个人的头像和背景。'));
 }
 const file=el('input'),upload=el('label','','上传图片'),grid=el('div','tisya-phone-media-grid'),actions=el('div','tisya-phone-media-actions'),nav=bar();
 file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif';upload.append(file);
 library.append(el('h3','','本地图库'),hint('原图留在本机。点缩略图可设背景、头像，或把上传的图片做成表情。'),upload,grid,nav,actions);
 let selected,offset=0,editing;
 file.onchange=()=>run(async()=>{
  const source=file.files?.[0];file.value='';if(!source)return;
  const img=await images.add(source);p.images.unshift(img);dirty();offset=0;choose(img);
 });
 function thumb(img,action){
  const b=button('',action,'tisya-phone-media-tile'),pic=el('img');pic.alt=img.name;pic.loading='lazy';images.paint(pic,img.id);
  b.title=img.name;b.append(pic,el('span','',img.name));return b;
 }
 function draw(){
  grid.replaceChildren();nav.replaceChildren();const all=captions();
  for(const img of all.slice(offset,offset+12)){
   const b=thumb(img,()=>choose(img));b.setAttribute('aria-pressed',String(selected===img.id));grid.append(b);
  }
  if(offset)nav.append(button('上一组',()=>{offset-=12;draw()}));
  if(offset+12<all.length)nav.append(button('下一组',()=>{offset+=12;draw()}));
 }
 function choose(img){
  selected=img.id;draw();actions.replaceChildren();
  const assign=obj=>{obj.background={id:img.id,fit:'cover',overlay:25};dirty();settings();notify('背景已选，保存后生效。')};
  actions.append(button('设为默认背景',()=>assign(p)));
  if(target)actions.append(button('仅此会话',()=>assign(target)),button('设为角色头像',()=>{target.avatar=img.id;dirty();settings()}));
  if(p.images.includes(img)){
   actions.append(button('添加为表情',()=>edit(img)),button('移出图库',()=>{
    if(p.background?.id===img.id||Object.values(p.threads).some(t=>t.avatar===img.id||t.background?.id===img.id)||p.stickers.some(s=>s.id===img.id))
     return notify('这张图还在使用，请先取消相应背景、头像或表情。');
    p.images.splice(p.images.indexOf(img),1);dirty();actions.replaceChildren();draw();
   }));
  }
 }
 function edit(img,sticker){
  if(editing)return notify('请先完成正在编辑的表情。');
  editing=el('article');pack.prepend(editing);editing.append(el('h3','',sticker?'编辑表情':'添加表情'));
  const preview=el('img','tisya-phone-media-preview');preview.alt='表情预览';images.paint(preview,img.id);editing.append(preview);
  const name=field(editing,'名称',sticker?.name??'',24),desc=field(editing,'描述',sticker?.description??'',80);
  name.placeholder='探头';desc.placeholder='猫咪';
  const share=check('开放给其他角色',!!sticker?.shared,dirty);
  const owner=choice(editing,'归属',[['','通用 · 所有角色'],...contacts.map(r=>[r.key,r.fields.name])],
   (sticker?sticker.owner:person?.key)||'',value=>share.hidden=!value);
  if(sticker?.owner&&!contacts.some(c=>c.key===sticker.owner)){
   const old=el('option','','原角色 · 当前不可用');old.value=sticker.owner;owner.append(old);owner.value=sticker.owner;
  }
  share.hidden=!owner.value;editing.append(share);
  editing.append(bar(button('取消',()=>{editing.remove();editing=null}),button('确认表情',()=>{
   const s={id:img.id,name:name.value.trim(),description:desc.value.trim(),owner:owner.value||null,shared:!!owner.value&&share.querySelector('input').checked};
   const stickers=sticker?p.stickers.map(x=>x===sticker?s:x):[...p.stickers,s];
   checkMedia({...p,stickers});p.stickers=stickers;editing=null;dirty();listStickers();
  },'primary')));
  editing.scrollIntoView?.({block:'center'});name.focus();
 }
 function listStickers(){
  pack.replaceChildren(el('h3','','表情包'),hint('只有可用表情的名称和描述会随短信提供给缇斯亚。'));
  for(const [title,group]of [['通用表情',p.stickers.filter(s=>!s.owner)],['角色表情',p.stickers.filter(s=>s.owner)]]){
   pack.append(el('strong','',title+' · '+group.length));
   for(const s of group){
    const row=el('div','tisya-phone-media-item'),owner=contacts.find(r=>r.key===s.owner);
    const desc=el('div');desc.append(el('b','',s.name),hint(s.description),hint(!s.owner?'所有角色':(owner?.fields.name??'原角色')+(s.shared?' · 已共享':' · 专用')));
    const img=el('img');img.alt=s.name;img.loading='lazy';images.paint(img,s.id);
    row.append(img,desc,button('编辑',()=>edit(s,s)),button('移除',()=>{if(editing)return;p.stickers.splice(p.stickers.indexOf(s),1);dirty();listStickers()}));pack.append(row);
   }
  }
 }
 footer.append(button('保存图库与外观',async()=>{
  if(editing)return notify('请先确认或取消编辑中的表情。');
  await images.save(draft);images.assertLive();await back();notify('图库与外观已保存。');
 },'primary'));
 settings();draw();listStickers();
 images.life().then(()=>{images.assertLive();settings();draw()}).catch(()=>{});
}

export const deskMediaCSS=`
.tisya-phone-media-pick[hidden],.check[hidden]{display:none}
.tisya-phone-media-grid,.tisya-phone-media-pick{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.tisya-phone-media-actions{display:flex;flex-wrap:wrap;gap:6px}
.tisya-phone-media-item{display:grid;align-items:center;grid-template-columns:44px minmax(0,1fr) auto auto;gap:7px;overflow-wrap:anywhere}
.tisya-phone-media-item button,.tisya-phone-media-actions button{padding:6px 9px;font-size:13px}
.tisya-phone-media-item img,.tisya-phone-media-preview{width:44px;height:44px;object-fit:contain}
.tisya-phone-media-preview{width:96px;height:96px}
.tisya-phone-media-tile{padding:4px;font-size:12px;overflow:hidden}
.tisya-phone-media-tile img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:9px}
.tisya-phone-media-pick img{object-fit:contain}
.tisya-phone-media-tile[aria-pressed=true]{outline:2px solid var(--jade)}
.tisya-phone-media-tile span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tisya-phone-media-save{position:sticky;bottom:0;padding:9px;background:var(--paper);display:grid;z-index:3}
.tisya-phone-media-phone{position:relative;padding:30px 24px 34px 36px;min-width:0;margin:-9px -11px}
.tisya-phone-media-phone--gem:after{content:"";position:absolute;inset:0;pointer-events:none;z-index:5;border-style:solid;border-color:transparent;border-width:90px 67px 82px 76px;border-image:var(--shell) 180 134 164 152 stretch}
.tisya-phone-media-phone--plain{padding:4px;margin:0}
.tisya-phone-media-screen{display:flex;flex-direction:column;height:clamp(340px,66dvh,574px);position:relative;overflow:hidden;isolation:isolate;background:var(--tone);border-radius:43px 42px 39px 42px;color:var(--fg)}
.tisya-phone-media-phone--plain .tisya-phone-media-screen{border-radius:18px}
.tisya-phone-media-screen:before{content:"";position:absolute;inset:0;z-index:-1;background-image:linear-gradient(rgb(0 0 0 / var(--shade,0)),rgb(0 0 0 / var(--shade,0))),var(--wall,none);background-size:100% 100%,var(--fit,cover);background-repeat:no-repeat;background-position:center}
.tisya-phone-media-screen .thread{flex:1;min-height:0;max-height:none;gap:13px;padding:14px;overflow-x:hidden}
.tisya-phone-media-screen .thread>*{flex:none;min-width:0}
.tisya-phone-compose{flex:none;display:grid;min-width:0;gap:7px;padding:10px 23px 24px 16px;background:color-mix(in srgb,var(--panel) 96%,transparent);border-top:1px solid #738f9033}
.tisya-phone-compose .hint:empty,.tisya-phone-compose [hidden]{display:none}
.tisya-phone-compose .hint,.tisya-phone-compose label,.tisya-phone-compose summary{color:var(--fg)}
.tisya-phone-compose summary{cursor:pointer}
.tisya-phone-compose button{padding:5px 9px;min-height:38px;font-size:14px}
.tisya-phone-compose textarea{resize:none;min-height:38px;height:38px;max-height: min(104px,15dvh);line-height:22px;padding:7px 9px;border-radius:14px}
.tisya-phone-compose-row{display:grid;grid-template-columns:32px minmax(0,1fr) 32px auto;gap:4px;align-items:end}
.tisya-phone-compose-row .icon{padding:0;background:none;color:var(--fg);display:grid;place-items:center;font-size:0}
.tisya-phone-compose-row .icon[aria-expanded=true]{color:#ad813c}
.tisya-phone-compose-row svg{height:25px;width:25px;display:block;grid-area:1/1}
.tisya-phone-compose-row .primary{border-radius:15px;padding:5px 12px}
.tisya-phone-compose-tray,.tisya-phone-compose .tisya-phone-media-pick{overflow:auto;overscroll-behavior:contain;max-height:min(24dvh,202px);gap:8px;padding:3px}
.tisya-phone-compose-tray{display:grid}
.tisya-phone-compose-tray .bar{justify-content:flex-start;gap:5px}
.tisya-phone-compose .hint:not(:empty){max-height:7em;overflow:auto}
.tisya-phone-compose .hint button{margin-left:8px}
@media(max-width:365px){.tisya-phone-compose{padding-inline:12px 21px}.tisya-phone-compose-row{gap:2px}.tisya-phone-compose-row .primary{padding:5px 9px}}
.tisya-phone-media-head{display:flex;align-items:center;gap:9px;padding:20px 21px 11px;background:color-mix(in srgb,var(--panel) 94%,transparent);border-bottom:1px solid #738f9033}
.tisya-phone-media-head strong{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:600 17px serif;flex:1}
.tisya-phone-media-head button:not(.tisya-phone-media-face){flex:none;padding:3px 8px;min-height:34px;font-size:13px}
.tisya-phone-media-row{display:flex;align-items:flex-start;gap:7px}
.tisya-phone-media-row--mine{flex-direction:row-reverse}
.tisya-phone-media-face{display:grid;overflow:hidden;flex:0 0 34px;width:34px;height:34px;min-height:34px;place-items:center;background:#275855;color:#fff2cb;border-radius:50%;font:16px serif;padding:0;box-shadow:0 0 0 1px #e4d9b6}
.tisya-phone-media-face img{width:100%;height:100%;min-height:0;object-fit:cover}
.tisya-phone-media-row .bubble{font-size:14px;line-height:1.55;max-width:calc(100% - 43px);min-width:0;align-self:flex-start;padding:10px 12px;box-shadow:0 3px 15px #0001;border-radius:4px var(--curve) var(--curve)}
.tisya-phone-media-row .bubble.in{background:color-mix(in srgb,var(--panel) 97%,transparent);color:var(--fg)}
.tisya-phone-media-row .bubble.out{background:#d3ecdf;color:#14342f;border-radius:var(--curve) 4px var(--curve) var(--curve)}
.tisya-phone-media-screen .thread>.hint,.tisya-phone-media-screen .thread>.tisya-phone-turn-item,.tisya-phone-media-time,.tisya-phone-media-pat{align-self:center;color:#fcf7e6;font-size:12px;border-radius:12px;line-height:1.5;background:#0c2529ad;padding:3px 10px;overflow-wrap:anywhere}
.tisya-phone-media-screen .thread>.tisya-phone-turn-item{align-self:stretch;padding:9px;font-size:14px}
.tisya-phone-media-pat{text-align:center}.tisya-phone-media-pat button{margin:4px auto 0;font-size:12px}
.tisya-phone-media-row .bubble small{color:inherit;opacity:.8}
.tisya-phone-media-row .bubble button{font-size:12px;background:#84a69425;color:inherit;padding:4px 8px;min-height:30px}
.tisya-phone-media-row .bubble .tisya-phone-voice-play{display:flex;align-items:center;gap:7px;font-size:14px;min-height:40px;background:none;padding:0 4px}
.tisya-phone-media-row details{font-size:13px;cursor:pointer;margin-top:4px}
.tisya-phone-voice-wave{display:inline-flex;gap:2px;align-items:center}
.tisya-phone-voice-wave i{width:2px;background:currentColor;border-radius:2px}
.tisya-phone-media-transfer{padding:10px;border-radius:11px;background:#ffe3ad;color:#6b351d}
.tisya-phone-media-transfer strong{display:block;font-size:18px}
.tisya-phone-media-sticker{display:block;width:112px;max-width:100%;height:105px;object-fit:contain;white-space:normal}
@media(max-width:400px){.tisya-phone-media-phone--gem{padding:25px 19px 28px 30px}.tisya-phone-media-phone--gem:after{border-width:75px 55px 68px 63px}.tisya-phone-media-row .bubble{font-size:13px;padding:8px 10px}}
`;
export function mediaFace(el,avatar,row,images,override,pat){
 const name=row.fields.name||'我',face=el(pat?'button':'div','tisya-phone-media-face'),img=el('img');
 const fallback=()=>{face.textContent=Array.from(name)[0]};
 if(pat){
  face.title='双击头像拍一拍';face.type='button';face.setAttribute('aria-label','拍一拍 '+name);
  let last=0;
  face.onclick=e=>{const now=Date.now();if(e.detail===0||now-last<425){last=0;pat()}else last=now};
 }
 img.alt=name;img.onerror=fallback;
 const src=avatar?.(row);
 if(override)images.url(override).then(url=>{if(url||src)img.src=url||src;else fallback()}).catch(()=>{});
 else if(src)img.src=src;
 else{fallback();return face}
 face.append(img);return face;
}
export function displayPhone({el,button,log,composer,wrap,images,avatar,app,person,profile,change,pat}){
 const thread=profile.threads[mediaThread(app.key,person.key)]??{};
 const phone=el('div','tisya-phone-media-phone tisya-phone-media-phone--'+profile.frame),screen=el('div','tisya-phone-media-screen'),head=el('div','tisya-phone-media-head');
 phone.style.setProperty('--shell','url("'+frame+'")');
 const face=()=>mediaFace(el,avatar,person,images,thread.avatar,pat);
 head.append(face(),el('strong','',person.fields.name),button('换装',change));
 screen.append(head,log,composer);phone.append(screen);wrap.append(phone);
 function palette(t){
  for(const [k,v]of Object.entries({tone:t.background,panel:t.panel,fg:t.text,curve:t.radius+'px'}))screen.style.setProperty('--'+k,v);
 }
 palette(phoneThemeTokens({},{preset:profile.preset}));
 async function design(){
  const life=await images.life(),pref=life?.state.media.theme??{};
  images.assertLive();
  palette(phoneThemeTokens(life?.world.theme,{preset:profile.preset==='auto'?pref.preset:profile.preset}));
  const img=[...images.album.values()].find(p=>p.photo===pref.backgroundId);
  for(const bg of [thread.background,profile.background,img&&{...pref,id:img.id}]){
   if(!bg)continue;
   const url=await images.url(bg.id);
   if(!url)continue;
   screen.style.setProperty('--wall','url("'+url+'")');screen.style.setProperty('--fit',bg.fit==='contain'?'contain':'cover');
   screen.style.setProperty('--shade',String((bg.overlay??25)/100));break;
  }
 }
 design().catch(()=>{});
 return face;
}

// Invoke the installed command callback with literal arguments. The text is
// never concatenated into a command line or a macro.
export async function playTavernVoice(context,name,text){
 const command=context?.()?.SlashCommandParser?.commands?.speak;
 if(typeof command?.callback!=='function')fail('PHONE_TTS_UNAVAILABLE','酒馆 TTS 不可用，请检查扩展设置或展开文字。');
 await command.callback({voice:name},text);
}
export function renderSms({row,el,log,avatar,person,face,images,profile,hostContext,mediaReader,notify,service}){
 const mine=row.side==='out';
 const list=allowedStickers(profile,person.key);
 let b;
 for(const part of smsParts(row.text)){
  if(part.type==='pat'){
   b=el('div','tisya-phone-media-pat',mine?'你拍了拍 '+person.fields.name:person.fields.name+' 拍了拍你');log.append(b);continue;
  }
  const line=el('div','tisya-phone-media-row'+(mine?' tisya-phone-media-row--mine':''));b=el('div','bubble '+row.side);
  line.append(mine?mediaFace(el,avatar,{self:true,fields:{name:'我'}},images):face(),b);log.append(line);
  if(part.type==='transfer'){
   const card=el('div','tisya-phone-media-transfer');card.append(el('small','','转账记录'),el('strong','',part.amount),el('div','',part.text),el('small','','仅展示'));b.append(card);
  }else if(part.type==='sticker'){
   const matches=list.filter(s=>part.text===s.name||part.text===s.name+'（'+s.description+'）'||part.text===s.description);
   const sticker=matches.find(s=>s.name===part.text)??(matches.length===1?matches[0]:null);
   const fallback='[表情] '+part.text;
   if(sticker){const img=el('img','tisya-phone-media-sticker');img.alt=fallback;img.title=sticker.description;images.paint(img,sticker.id);b.append(img)}
   else b.textContent=fallback;
  }else{
   const marked=!mine&&part.type==='text'&&part.text.match(/^(?:【语音】|\[语音\]|语音[：:])\s*(.+)$/su);
   const voice=part.type==='voice'||!!(marked&&hostContext),text=marked?marked[1]:part.text;
   if(!voice&&(!marked||!mediaReader))b.textContent=part.text;
   if(voice||mediaReader&&!mine){
    const speak=el('button','tisya-phone-speak'+(voice?' tisya-phone-voice-play':''),voice||marked?'▶ 语音':'▶ 朗读');
    speak.type='button';speak.title=voice?'使用酒馆 TTS 播放':'点击播放，再点停止';
    if(voice){
     const wave=el('span','tisya-phone-voice-wave');wave.setAttribute('aria-hidden','true');
     for(const h of [5,11,16,9,14,21,8,6,12,15,5]){const i=el('i');i.style.height=h+'px';wave.append(i)}
     speak.append(wave);if(part.seconds)speak.append(el('span','',part.seconds+'″'));
    }
    speak.onclick=async e=>{
     if(!e.isTrusted||speak.disabled)return;
     try{images.assertLive()}catch{return}
     if(!voice)return mediaReader.play({button:speak,contact:person.key,text,notify});
     speak.disabled=true;
     try{await playTavernVoice(hostContext,mine?hostContext?.()?.name1:person.fields.name,text)}
     catch{if(speak.isConnected){speak.nextElementSibling.open=true;notify('酒馆 TTS 暂不可用，已展开文字。')}}
     finally{speak.disabled=false}
    };
    b.append(speak);
    if(voice||marked){const detail=el('details');detail.append(el('summary','','转文字'),el('div','prose',text));b.append(detail)}
   }
  }
 }
 if(row.pending)b.append(el('small','','等待回复'));
}
