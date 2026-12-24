import {EXTRA_PANELS,isExtraKey} from './engine/worldline-config.mjs';
import {readPublicReplyEnvelope,readReplyBlock} from './reply-formats.js';
import {compilePresentation,presentationName} from './extension-presentation.mjs';
import {sha256} from './engine/common.mjs';
import {chapterForum,publicLines,publicExtensionFields,publicReportNames} from './world-extra.js';

// A shelf belongs to one open reader, not to the persistence layer. It stores
// navigation metadata only. Reopen a chapter against the original message.
export const chapterReadable=m=>!!(m&&!m.is_system&&!m.is_user&&!['system','user','tool'].includes(m.role)&&typeof m.mes==='string'&&m.mes.trim());
const titleOf=(data,ordinal,title)=>{
 if(typeof title==='string'&&title.trim())return title.trim().slice(0,96);
 const sample=data?.body?.paragraphs?.value?.[0]?.raw??data?.body?.value;
 if(typeof sample!=='string'||data?.body?.error)return '未题名';
 const line=sample.slice(0,250).split('\n')[0].replace(/^【[^】]*】/u,'').trim();
 return !line||/[<>]|@record/u.test(line)?'第 '+ordinal+' 章':line.slice(0,34);
};
export function chapterHeading(data,source,ordinal){
 let title=data.title?.value;
 if(!title&&data.structured)try{title=readReplyBlock(readPublicReplyEnvelope(source),'title')}catch{/* public paragraph fallback */}
 const value=v=>typeof v==='string'&&v!=='~'?v.trim():'';
 const time=value(title?.time),clock=time.match(/\d{1,2}[:：]\d{2}/u)?.[0]??'';
 return {title:titleOf(data,ordinal,title?.text),time,clock,date:time.replace(clock,'').trim(),place:value(title?.place)};
}
// Inline records reuse the same ACL, display settings and renderer as the
// original body. Interactive entries own their whole thread separately.
export function chapterRecords(packet){
 const rows=[];
 for(const p of packet?.projections??[]){
  if(['forum','danmaku'].includes(p.kind)||!p.allowed||p.contextKey!==packet.contextKey||!p.reference?.snapshotId)continue;
  const request={kind:p.kind,reference:p.reference};
  if(!compilePresentation(request,packet).hidden)rows.push(request);
 }
 return rows;
}
export function chapterNames(panels=[]){
 const names=new Map(Object.entries(EXTRA_PANELS).map(([tag,p])=>[tag,p.name]));
 names.set('forum','帖子');
 for(const {id,name} of panels)if(isExtraKey(id)&&!names.has(id))names.set(id,name||id);
 names.set('其他扩展','其他扩展');
 return names;
}

// Only a verified source/turn relation can suggest a grouped card. The actual
// visibility decision is always delegated to the presentation service.
export function historyHints(db,bulletins=[]){
 const hints=new Map(),runtime=db?.state?.runtime;
 if(!runtime)return hints;
 const get=key=>{
  const src=runtime.sources?.[key],hash=src?.host_message_sha256||src?.reply_sha256;
  if(!src?.entry_id||!hash||src.branch!==(runtime.scope?.branch_ref??'main'))return;
  const id=src.entry_id+':'+hash;
  if(!hints.has(id))hints.set(id,{items:[],grouped:false});
  return hints.get(id);
 };
 for(const row of Object.values(db.state.tables?.T_DYN_EXTENSION_BLOCKS??{})){
  const stamp=row.metadata?.extension_group,ptr=row.metadata?.source_key?.source_pointer;
  if(!stamp||stamp.rejected||!ptr)continue;
  const slot=get(ptr.source_key);if(slot)slot.grouped=true;
 }
 for(const {origin,items} of bulletins){
  const slot=get(origin.source);if(slot)slot.items.push(...items);
 }
 return hints;
}

const matches=(filter,row)=>filter==='all'||filter==='body'&&row.body||
 filter==='extras'&&row.types.length>0||filter.startsWith('type:')&&row.types.includes(filter.slice(5));
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));

export function createChapterShelf({document,context,validate,capture,openReader,project,inspect,display,readHistory,
 getTopics,getPresentation,getPanels,getVersion=()=>0,onReport=()=>{}}){
 const origin=context(),owner=origin.chatMetadata,chat=origin.chat,version=getVersion();
 const length=chat.length,rows=[],names=chapterNames(getPanels?.()),entries=new Set(),identities=new Map();
 let job,failed=0;
 for(let i=0;i<chat.length;i++)if(chapterReadable(chat[i])){
  const token=capture(i),uid=token.message.extra?.tisya_engine?.uid;
  if(uid)identities.set(uid,(identities.get(uid)??0)+1);
  rows.push({token,ordinal:rows.length+1,floor:i+1,types:[],items:[],body:false,title:'未题名'});
 }
 function guard(token){
  const ctx=context();
  if(chat.length!==length||owner!==ctx.chatMetadata||chat!==ctx.chat||version!==getVersion())throw Object.assign(Error('聊天或存档已变化，请重新打开章节。'),{code:'CHAPTER_CHANGED'});
  if(token)validate(ctx,token);
  return ctx;
 }
 const history=()=>{
  job??=Promise.resolve().then(()=>readHistory?.()).catch(()=>{failed++;return new Map()});
  return job;
 };
 async function extras(token){
  guard(token);
  const uid=token.message.extra?.tisya_engine?.uid;
  if(!uid||identities.get(uid)!==1)return null;
  const map=await history();
  guard(token);
  return map?.size?map.get(uid+':'+sha256(token.text)):null;
 }
 async function describe(row,signal){
  const {token}=row;guard(token);
  const source=project(token.message).mes,data=inspect(source);
  Object.assign(row,chapterHeading(data,source,row.ordinal));
  row.body=!data.body?.error&&!!data.body?.value?.trim();
  row.items=[];
  const add=(type,via,id,label,meta={})=>{
   if(['danmaku','phone'].includes(type)&&row.items.some(i=>i.type===type))return;
   row.items.push({type,via,id,label:String(label||row.title).slice(0,100),...meta});
  };
  const types=new Set();
  if(data.structured&&!data.body?.error){
   try{
    const rendered=display?.(source,token);
    for(const [id,{type,row:field}] of publicExtensionFields(source,rendered,document).entries()){
     const label=field.mail?.from?'来自 '+field.mail.from:field.label;
     const board=type==='forum'?chapterForum(document,field):null;
     if(board){
      if(!board.threads.length)continue;
      for(const t of board.threads)add(type,'field',id,t.headline,{forumTopic:t.key,source:t.source,replies:t.lines.size-1});
     }else add(type,'field',id,['来信','小剧场','手机','旅途信箱'].includes(label)?null:label);
     types.add(type);
     if(!names.has(type))names.set(type,field.label||field.ruleName||(Object.hasOwn(publicReportNames,type)?publicReportNames[type]:type));
    }
   }catch{failed++}
  }
  const hint=await extras(token);
  if(signal?.aborted)return;
  if(hint?.items)for(const [id,item] of hint.items.entries()){
   add(item.kind,'bulletin',id,item.text?.split('\n')[0]||item.label,{source:item.label});
   types.add(item.kind);if(!names.has(item.kind))names.set(item.kind,item.label||item.kind);
  }
  if(hint?.grouped||token.text.includes('@record')){
   let packet;
   try{
    packet=await getPresentation?.(token.message);
    guard(token);
    for(const type of packet?.audienceEntries??[]){
     types.add(type);
     if(type==='danmaku'){
      row.items=row.items.filter(i=>i.type!==type);
      add(type,'audience',0);
     }
     if(type==='forum')for(const t of await getTopics?.(packet)??[]){
      if(t.row.deleted)continue;
      add(type,'topic',0,t.title,{topic:[t.thread.key,t.row.key],source:t.source,
       following:t.following,replies:t.lines.slice(1).filter(r=>!r.deleted).length});
     }
    }
    for(const [id,{kind}] of chapterRecords(packet).entries()){
     add(kind,'record',id);
     types.add(kind);if(!names.has(kind))names.set(kind,presentationName(kind)||kind);
    }
   }catch{guard(token);failed++}
   finally{await packet?.dispose?.()}
  }
  row.types=[...types];
 }
 async function load(signal){
  const ctx=guard();
  if(entries.size===rows.length&&rows.length){for(const row of rows)validate(ctx,row.token);return rows}
  for(let i=0;i<rows.length;i++){
   if(signal?.aborted)return [];
   const row=rows[i];
   if(!entries.has(row.floor)){
    try{await describe(row,signal)}catch{guard(row.token);failed++}
    if(signal?.aborted)return [];
    guard(row.token);entries.add(row.floor);
   }
   if(i%12===11)await pause();
  }
  guard();
  onReport({chapters:rows.length,extensions:rows.reduce((n,r)=>n+r.types.length,0),failed});
  return rows;
 }
 async function roomNotes(token){
  const {items=[]}=await extras(token)??{};
  guard(token);
  const notes=items.filter(i=>i.kind==='danmaku').map(i=>i.text);
  const source=project(token.message).mes,data=inspect(source);
  if(data.structured&&!data.body?.error){
   for(const {type,row} of publicExtensionFields(source,display?.(source,token),document)){
    if(type!=='danmaku'||typeof row.html!=='string')continue;
    const template=document.createElement('template');
    template.innerHTML=row.html;
    template.content.querySelectorAll('script,style,iframe,template').forEach(n=>n.remove());
    const lines=publicLines(template);
    if(lines.length){notes.push(...lines.map(l=>[l.at,l.name,l.text].filter(Boolean).join('  ')));continue;}
    const text=template.content.textContent.trim();
    if(text)notes.push(text);
   }
  }
  return notes;
 }
 function open(row,filter='all',tab='body'){
  guard(row.token);
  return openReader(row.token,tab,[],{shelf,filter,novel:filter==='body'});
 }
 const shelf={preferences:{size:19,paper:false},load,open,guard,extras,roomNotes,names,at:token=>rows.find(row=>row.floor===token.id+1),
  select:filter=>rows.filter(row=>matches(filter,row)),get failed(){return failed}};
 return shelf;
}

export const chapterStyle=`
.tisya-chapter-index,.tisya-chapter-nav,.tisya-chapter-heading,.tisya-chapter-extension{
 --tc-gold:var(--tisya-gold,var(--jo-gold,#e6c684));--tc-edge:var(--jo-line,#bda36966);--tc-ink:var(--tisya-ink,var(--jo-ink,#f6ecd4));color:var(--tc-ink);min-width:0;overflow-wrap:anywhere
}
.tisya-chapter-index *{box-sizing:border-box;min-width:0}
.tisya-chapter-index :is(button,select),.tisya-chapter-nav button{
 min-height:42px;background:transparent;border:1px solid var(--tc-edge);border-radius:7px;color:inherit;padding:6px 10px;cursor:pointer;font:inherit
}
.tisya-chapter-index .tisya-chapter-bar,.tisya-chapter-nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0}
.tisya-chapter-index .tisya-chapter-bar strong,.tisya-chapter-heading strong{color:var(--tc-gold);font:20px/1.55 var(--tisya-title-font,serif);letter-spacing:.08em;flex:1}
.tisya-chapter-index .tisya-chapter-bar select{max-width:50%;background:#0b3028;color:#fff5db;font-size:15px}
.tisya-chapter-index .tisya-chapter-entry,#tisya-overlay .tisya-chapter-index button.tisya-chapter-entry{box-shadow:none;color:var(--tc-ink);position:relative;display:grid;grid-template-columns:2.3em 1fr;align-items:center;gap:2px 9px;text-align:left;width:100%;background:none;border:0;border-bottom:1px solid var(--tc-edge);border-radius:0;padding:13px 4px;line-height:1.55}
.tisya-chapter-index .tisya-chapter-entry>span{grid-row:span 2;text-align:center;color:var(--tc-gold);font:18px/1.2 Georgia,serif;font-variant-numeric:tabular-nums}
.tisya-chapter-index .tisya-chapter-entry strong{font-size:16px;font-weight:500;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.tisya-chapter-index small,.tisya-chapter-heading small,.tisya-chapter-nav span{display:block;font-size:13px;opacity:.82;line-height:1.6}
.tisya-chapter-index .tisya-chapter-entry:is([aria-current],:hover),#tisya-overlay .tisya-chapter-index button.tisya-chapter-entry:is([aria-current],:hover){background:#cba05916;color:var(--tc-gold)}
.tisya-chapter-nav{justify-content:space-between;font-size:14px;margin-block:16px}
.tisya-chapter-nav button:disabled{opacity:.4;cursor:default}
.tisya-chapter-heading{display:grid;gap:5px;text-align:center;padding:8px 0 14px;border-bottom:1px solid var(--tc-edge);margin-bottom:12px}
.tisya-chapter-extension{margin-block:18px;padding-top:12px;border-top:1px solid var(--tc-edge)}
.tisya-chapter-extension>h3,#tisya-overlay .tisya-chapter-extension>h3{color:var(--tc-gold);border:0;background:none;padding:0;font:18px/1.6 var(--tisya-title-font,serif);letter-spacing:.08em;margin:0 0 10px}
.tisya-chapter-extension p{white-space:pre-wrap}
#tisya-overlay .tisya-reader .tisya-chapter-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0;border-bottom:1px solid var(--tisya-line)}
#tisya-overlay .tisya-chapter-tabs button{font-size:15px;min-width:0;box-shadow:none;padding:6px 0;background:none;border:0;border-radius:0;color:var(--tisya-muted)}
#tisya-overlay .tisya-chapter-tabs button[aria-pressed=true]{color:var(--tisya-gold);box-shadow:inset 0 -2px currentColor;background:linear-gradient(0deg,#cba05916,transparent)}
#tisya-overlay .tisya-reader:has(.tisya-chapter-tabs) .tisya-reader-scene{inset:0}
#tisya-overlay .tisya-chapter-nav button{min-width:0;box-shadow:none;min-height:44px;padding:6px 12px;background:none}
#tisya-overlay .tisya-chapter-heading strong{font-size:21px;line-height:1.55}
.tisya-chapter-index .tisya-chapter-bar select{min-height:44px}
.tisya-chapter-index :is(button,select):focus-visible,.tisya-chapter-nav button:focus-visible{outline:2px solid var(--tc-gold)}
`;

const element=(root,tag,text,cls)=>{
 const node=root.ownerDocument.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;
};
function command(root,text,run,onError){
 const b=element(root,'button',text);b.type='button';
 b.onclick=async()=>{if(!b.isConnected||b.disabled)return;try{await run()}catch(error){onError(error)}};
 return b;
}
export function chapterNav(root,rows,current,open,onError,paged=false){
 const bar=element(root,'nav',null,'tisya-chapter-nav');
 bar.setAttribute('aria-label',paged?'目录翻页':'章节切换');
 const prev=command(root,paged?'上一页':'上一章',()=>open(rows[current-1]),onError);
 const next=command(root,paged?'下一页':'下一章',()=>open(rows[current+1]),onError);
 prev.disabled=current<=0;next.disabled=current<0||current>=rows.length-1;
 bar.append(prev,element(root,'span',(current+1)+' / '+rows.length),next);
 return bar;
}
export function mountChapterDirectory(root,{shelf,token,filter='all',signal,onError=()=>{},bookmarks,onFilter=()=>{}}){
 const box=element(root,'section',null,'tisya-chapter-index'),style=element(root,'style',chapterStyle);
 const header=element(root,'div',null,'tisya-chapter-bar'),picker=element(root,'select'),list=element(root,'div'),status=element(root,'small','正在整理章节…');
 picker.setAttribute('aria-label','筛选章节内容');status.setAttribute('role','status');
 let closed=false,page=0,selected=filter;
 const active=()=>!closed&&!signal?.aborted;
 const error=e=>{if(active()){list.replaceChildren();status.textContent=e.message;onError(e)}};
 header.append(element(root,'strong','章节'),picker);
 if(bookmarks)header.append(command(root,'书签',bookmarks,error));
 picker.disabled=true;box.append(style,header,status,list);root.replaceChildren(box);
 const size=10;
 function draw(at){
  if(!active())return;
  shelf.guard(token);
  const rows=shelf.select(selected),count=Math.ceil(rows.length/size);
  page=Math.max(0,Math.min(count-1,at??Math.floor(rows.findIndex(r=>r.floor===token.id+1)/size)));
  status.textContent=(rows.length?'共 '+rows.length+' 章':'暂无对应章节')+(shelf.failed?' · 部分扩展未能读取':'');
  list.replaceChildren();
  for(const row of rows.slice(page*size,(page+1)*size)){
   shelf.guard(row.token);
   const b=command(root,'',()=>{shelf.guard(token);return shelf.open(row,selected)},error);
   b.className='tisya-chapter-entry';b.dataset.chapterFloor=String(row.floor);
   if(row.floor===token.id+1)b.setAttribute('aria-current','page');
   b.append(element(root,'span',String(row.ordinal).padStart(2,'0')),element(root,'strong',row.title),
    element(root,'small',[row.time,'第 '+row.floor+' 层',...row.types.map(t=>shelf.names.get(t)??t)].filter(Boolean).join(' · ')));
   list.append(b);
  }
  if(count>1)list.append(chapterNav(root,Array.from({length:count},(_,i)=>i),page,draw,error,true));
 }
 const ready=shelf.load(signal).then(rows=>{
  if(!active())return;
  const types=new Set(rows.flatMap(row=>row.types));
  const choices=[['all','全部内容'],['body','只看正文'],['extras','只看扩展']];
  for(const [key,name] of shelf.names)if(types.has(key))choices.push(['type:'+key,name]);
  if(!choices.some(([key])=>key===selected))choices.push([selected,'原筛选已无内容']);
  for(const [value,label] of choices){
   const o=element(root,'option',label);o.value=value;picker.append(o);
  }
  picker.value=selected;picker.disabled=false;
  picker.onchange=()=>{try{selected=picker.value;onFilter(selected);draw(0)}catch(e){error(e)}};
  draw();
 }).catch(error);
 return {ready,dispose(){closed=true;picker.onchange=null;box.remove()}};
}
