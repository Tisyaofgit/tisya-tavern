import {NS} from './engine/controller.mjs';
import {sha256} from './engine/common.mjs';
import {revisionParagraphs} from './revision.js';

function readable(m){
 return m&&!m.is_system&&!m.is_user&&m.role!=='tool'&&typeof m.mes==='string'&&m.mes.trim();
}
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
export function readingLibrary({context,host,validate,capture,openReader}){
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
 function forMessage(token){
  return {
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
 return {save,forMessage};
}
