import test from 'node:test';
import assert from 'node:assert/strict';
import {planChatArchiveCleanup,deleteChatArchiveBooks} from '../engine/archive-lifecycle.mjs';

const manifest=owner=>({uid:0,content:JSON.stringify({format:'tisya.chat-archive/2',owner_chat_key:owner,chat_uid:'id',blocks:{}}),disable:true,extensions:{tisyaChatArchive:'tisya.chat-archive/2'}});
test('chat archive cleanup selects only exactly owned managed books and preserves ordinary/global books',async()=>{
 const owner='["character",0,"聊天A"]',files=new Map([['聊天A',{entries:{0:manifest(owner)}}],['聊天A副本',{entries:{0:manifest('["character",0,"其他"]')}}],['普通世界书',{entries:{0:{content:'用户设定',disable:false}}}],['全局设定',{entries:{0:{content:'复制条目',extensions:{tisyaGlobalArchiveRecord:'tisya.archive-record/1'}}}}]]),books={listBooks:async()=>[...files.keys()],readBook:async name=>structuredClone(files.get(name)),deleteBook:async name=>files.delete(name)},plan=await planChatArchiveCleanup({books,ownerKey:owner});assert.deepEqual(plan.names,['聊天A']);assert.deepEqual(await deleteChatArchiveBooks(books,plan),{removed:1});assert(!files.has('聊天A'));assert(files.has('聊天A副本'));assert(files.has('普通世界书'));assert(files.has('全局设定'));
});

test('mixed or corrupt managed owners fail closed before deletion',async()=>{
 const owner='["character",0,"聊天A"]',files=new Map([['混合书',{entries:{0:manifest(owner),1:manifest('["character",0,"其他"]')}}]]),books={listBooks:async()=>[...files.keys()],readBook:async name=>structuredClone(files.get(name)),deleteBook:async()=>{throw Error('must not delete');}};await assert.rejects(()=>planChatArchiveCleanup({books,ownerKey:owner}),{code:'ARCHIVE_CLEANUP_OWNER'});
});
