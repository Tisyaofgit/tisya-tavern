import {mountChapterGallery} from './chapter-gallery.js';
import {createForumProjector,forumTopics} from './engine/forum-interactions.mjs';
import {chapterHeading,chapterReadable as readable,createChapterShelf,mountChapterDirectory,historyHints} from './chapter-library.js';
import {NS} from './engine/controller.mjs';
import {sha256} from './engine/common.mjs';
import {revisionParagraphs} from './revision.js';

function bookmarkLocator(chat){
 const positions=new Map(),hashes=new Map();
 chat.forEach((m,index)=>{
  const uid=m?.extra?.[NS]?.uid;
  if(uid&&readable(m))positions.set(uid,positions.has(uid)?-1:index);
 });
 return entry=>{
  const index=positions.get(entry.uid);
  if(index===undefined||index<0)return -1;
  if(!hashes.has(index))hashes.set(index,sha256(chat[index].mes));
  return hashes.get(index)===entry.hash?index:-1;
 };
}
export function readingLibrary({context,host,validate,capture,openReader,chapters}){
 const empty={status:'empty',chapters:0,extensions:0,failed:0};
 let report=empty,reportedOwner,reportedVersion;
 function createShelf(){
  let job,projector;
  const database=()=>job??=chapters.peek();
  return createChapterShelf({context,validate,capture,openReader,...chapters,
  getTopics:async packet=>{
   const db=await database();
   return db?forumTopics((projector??=createForumProjector(db))(packet)):[];
  },
  readHistory:async()=>{
   const db=await database();
   return historyHints(db,db?chapters.bulletins(db):[]);
  },
  onReport:({chapters:count,extensions,failed})=>{
   reportedOwner=context().chatMetadata;reportedVersion=chapters.getVersion?.();
   report={chapters:count,extensions,failed,status:failed?'error':count?'available':'empty'};
  }
  });
 }
 function mountWorld(root,assetBase){
  return mountChapterGallery(root,{...chapters,createShelf,openReader,assetBase});
 }
 function latest(){
  const {chat,chatMetadata}=context();
  let ordinal=0,id=-1;
  chat.forEach((message,i)=>{if(readable(message)){id=i;ordinal++}});
  if(id<0)return null;
  const token=capture(id),source=chapters.project(token.message).mes;
  return {...chapterHeading(chapters.inspect(source),source,ordinal),ordinal,floor:id+1,
   open(){if(context().chat!==chat||context().chatMetadata!==chatMetadata)throw Error('聊天已变化，请重新打开总览。');check(token);return openReader(token,'body',[],{filter:'body',novel:true})}};
 }
 function mount(root,signal,index){
  const token=capture(index);
  let ui,filter='all',controller,closed=false;
  function refresh(){
   if(closed||signal.aborted)return;
   controller?.abort();ui?.dispose();
   try{check(token)}catch{root.textContent='聊天已变化，请重新打开章节。';return}
   const shelf=createShelf();
   controller=new AbortController();
   ui=mountChapterDirectory(root,{shelf,token,signal:controller.signal,filter,onFilter:value=>{filter=value},
    bookmarks:()=>{shelf.guard(token);return openReader(token,'bookmarks',[],{shelf,filter:'all'})}});
  }
  function dispose(){
   if(closed)return;
   closed=true;stop?.();controller?.abort();ui?.dispose();signal.removeEventListener('abort',dispose);
  }
  const stop=chapters.subscribe?.(refresh);
  signal.addEventListener('abort',dispose,{once:true});
  refresh();
  return dispose;
 }

 const check=token=>validate(context(),token);
 async function snapshot(token){
  check(token);
  const data=await host.readBookmarks();
  check(token);
  if(!data)throw Error('当前聊天尚未接入存档');
  return data;
 }
 async function save(token,ids,rows){
  const data=await snapshot(token);
  const paragraphs=ids.map(id=>{
   const row=rows.find(p=>p.id===id);
   if(!row?.node.isConnected)throw Error('正文已更新，请重新选段');
   const content=row.node.querySelector('.tisya-sb-content')??row.node;
   return {id,text:(content.innerText??content.textContent).trim()};
  });
  const uid=token.message.extra?.[NS]?.uid;
  await host.reviewAction({action:'bookmark',contextKey:data.contextKey,expectedRevision:data.revision,
   uid,hash:sha256(token.text),paragraphs});
  check(token);
  await openReader(token,'bookmarks');
 }
 function forMessage(token,page){
  const shelf=chapters?(page?.shelf??createShelf()):null;
  return {
   ...(shelf?{chapter:{token,shelf,novel:page?.novel,item:page?.item,filter:page?.filter??'all',mountAudience:chapters.mountAudience,
     readPhone:chapters.readPhone,subscribe:chapters.subscribe,
     reopen(tab,filter,highlight){check(token);return openReader(token,tab,highlight,{filter,novel:page?.novel})}}}:{}),
   chapters(){
    check(token);
    return context().chat.flatMap((m,index)=>{
     if(!readable(m))return [];
     const source=capture(index);
     let title='';
     try{title=revisionParagraphs(m.mes)[0]?.raw.replace(/^【[^】]*】/u,'').replace(/<[^>]*>/gu,'').trim().slice(0,35);}catch{ /* A malformed reply still has a floor. */ }
     return [{floor:index+1,title:title||m.name||'未题名',active:index===token.id,
      open(){check(token);check(source);return openReader(source);}}];
    });
   },
   async bookmarks(){
    const data=await snapshot(token);
    const locate=bookmarkLocator(context().chat);
    return data.entries.map(entry=>{
     const index=locate(entry);
     return {floor:index<0?entry.floor:index+1,paragraphs:entry.paragraphs,
      open:index<0?null:()=>{
       check(token);
       const at=bookmarkLocator(context().chat)(entry);
       if(at<0)throw Error('原文已变化，已保留收藏时的摘录');
       return openReader(capture(at),'body',entry.paragraphs.map(p=>p.id));
      },
      remove(){check(token);return host.reviewAction({action:'removeBookmark',id:entry.id,contextKey:data.contextKey,expectedRevision:data.revision});}};
    });
   }
  };
 }
 return {save,forMessage,mount,mountWorld,latest,report:()=>({...((reportedOwner===context().chatMetadata&&reportedVersion===chapters?.getVersion?.())?report:empty)})};
}
