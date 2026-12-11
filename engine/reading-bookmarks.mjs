import {fail,sha256} from './common.mjs';

// Account for revising or replacing the text at an existing floor.
// A bookmark is private to the saved chat and never becomes a prompt field.
export function editBookmarks(bundle,messages,input){
 const current=bundle.readingBookmarks??[];
 if(input.action==='removeBookmark'){
  if(!current.some(m=>m.id===input.id))fail('REVIEW_STALE','书签已移除，请刷新');
  bundle.readingBookmarks=current.filter(m=>m.id!==input.id);
  return;
 }
 const {uid,hash,paragraphs}=input;
 const matches=messages.filter(m=>m.uid===uid);
 if(!uid||matches.length!==1||matches[0].role!=='assistant'||sha256(matches[0].text)!==hash)
  fail('REVIEW_STALE','楼层已经变动，请在当前正文重新选段');
 if(!Array.isArray(paragraphs)||!paragraphs.length||paragraphs.some((p,i)=>!Number.isSafeInteger(p.id)||p.id<1||
  (i&&paragraphs[i-1].id>=p.id)||typeof p.text!=='string'||!p.text.trim()))fail('REVIEW_STALE','请选择有效的正文段落');
 const id=sha256(JSON.stringify([uid,hash,paragraphs.map(p=>p.id)]));
 const entry={id,uid,hash,floor:messages.indexOf(matches[0])+1,paragraphs:paragraphs.map(({id,text})=>({id,text}))};
 bundle.readingBookmarks=[entry,...current.filter(m=>m.id!==id)];
}
