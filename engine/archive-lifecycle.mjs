import YAML from 'yaml';
import {fail} from './common.mjs';
import {ARCHIVE_RECORD_MARKER} from './archive-record-projector.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
function ownerOf(row){
 try{
  const marker=row.extensions?.tisyaChatArchive;if((marker==='tisya.chat-archive/1'||marker==='tisya.chat-archive/2')&&row.extensions?.block_slot===undefined){const value=JSON.parse(row.content);return {managed:true,owner:value.owner_chat_key,uid:value.chat_uid};}
  if(row.extensions?.tisyaObjectArchive){const value=JSON.parse(row.content);return {managed:true,owner:value.owner?.owner_chat_key,uid:value.owner?.chat_uid};}
  if(row.extensions?.[ARCHIVE_RECORD_MARKER]){const value=YAML.parse(row.content,{maxAliasCount:100});return {managed:true,owner:value.owner?.owner_chat_key,uid:value.owner?.chat_uid};}
 }catch{return {managed:true,invalid:true};}return {managed:false};
}
export async function planChatArchiveCleanup({books,ownerKey}){
 check(books&&typeof ownerKey==='string'&&ownerKey,'ARCHIVE_CLEANUP_OWNER','存档清理缺少聊天所有者');const names=await books.listBooks(),selected=[];
 for(const name of names){const data=await books.readBook(name);let matched=false,invalid=false,foreign=false;for(const row of Object.values(data?.entries??{})){const info=ownerOf(row);if(!info.managed)continue;if(info.invalid){invalid=true;continue;}if(info.owner===ownerKey)matched=true;else if(info.owner)foreign=true;}
  if(matched){check(!invalid&&!foreign,'ARCHIVE_CLEANUP_OWNER','候选存档书所有者损坏或混用，未自动删除');selected.push(name);}
 }
 return {format:'tisya.chat-archive-cleanup/1',ownerKey,names:selected};
}
export async function deleteChatArchiveBooks(books,plan){
 const fresh=await planChatArchiveCleanup({books,ownerKey:plan?.ownerKey});check(JSON.stringify(fresh.names.sort())===JSON.stringify([...(plan?.names??[])].sort()),'ARCHIVE_CLEANUP_CONFLICT','存档清理候选已变化，请重新核对');for(const name of fresh.names)await books.deleteBook(name);return {removed:fresh.names.length};
}
