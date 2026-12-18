import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {webcrypto} from 'node:crypto';
import {createBlockRegistry} from '../engine/worldline-registries.mjs';
import {parseStoryBlocks,storyBlockLayout} from '../engine/story-blocks.mjs';
import {messageCacheOwner} from '../message-cache.js';

test('saved layout indexes paragraphs without saving their prose; mounting rechecks effects and handles CRLF',()=>{
 const input='1 【对白/阿青#疑惑/桥边@淡入】\r\n为什么？\r\n下一行。\r\n\r\n2 正文在这里。\n\n3【心声/阿白】\n心声。';
 const layout=structuredClone(storyBlockLayout(input)),registry=createBlockRegistry(),effectIds=new Set(['淡入']);
 assert.doesNotMatch(JSON.stringify(layout),/为什么|下一行|正文在这里/);
 const parsed=parseStoryBlocks(input,{layout,registry,effectIds,tolerant:true});
 assert.deepEqual(parsed,parseStoryBlocks(input,{registry,effectIds,tolerant:true}));
 assert.equal(parsed.blocks[0].text,'为什么？\n下一行。');assert.equal(parsed.blocks[2].text,'心声。');
 assert.throws(()=>parseStoryBlocks(input,{layout,registry,tolerant:true}),{code:'STORY_BLOCK_EFFECT'});
});
test('reopened reader restores title, offsets, independent folds and exact candidate from IndexedDB',async()=>{
 const source='<reply><task/><anchor phase="before"/><title>廊下|晨|门口|水边</title><body>1 雨停了。\n2【对白/阿青】明早见。</body><anchor phase="after"/><extra><cells/><vars/></extra><archive/><proposals/><actions/></reply>';
 const win={indexedDB:new IDBFactory(),crypto:webcrypto},message={mes:source,name:'甲',send_date:55};
 const id={scope:'test',owner:messageCacheOwner(message),source};
 for(const n of [1,2]){
  const reader=await import('../reader.js?test-layout='+n),cache=reader.startReaderCache(win);
  await cache.ready;await reader.reconcileReaderCache(id.scope,[message]);
  const prepared=await reader.prepareReaderMessage(id,{showPsychology:true,playerName:'甲'}),data=prepared.inspection;
  assert.equal(data.title.value.text,'廊下');assert.equal(data.body.layout.blocks.length,2);
  assert.equal(cache.report().hits,n-1);assert.equal(cache.report().misses,2-n);
  const next=await reader.prepareReaderMessage(id,{playerName:'乙'});
  assert.equal(next.inspection,data);assert.equal(cache.report().hot,1);
  assert.equal(reader.inspectMessage(source,{playerName:'乙'}),data);
  if(n===1)await prepared.save({folds:{task:true}});
  else {
   assert.equal(prepared.viewState.folds.task,true);
   const changed=await reader.prepareReaderMessage({...id,source:source.replace('廊下','改稿')});
   assert.equal(changed.inspection.title.value.text,'改稿');
   assert.equal(cache.report().hits,1);
  }
  await cache.flush();await cache.dispose();
 }
});
