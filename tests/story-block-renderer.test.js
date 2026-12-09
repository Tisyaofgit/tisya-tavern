import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountStoryBlockDocument} from '../engine/story-block-renderer.mjs';
import {createBlockRegistry} from '../engine/worldline-registries.mjs';

test('story block renderer mounts safe paragraphs and deduplicates effects across streaming repaints',()=>{
 const document=new Window().document,root=document.createElement('div'),calls=[],seen=new Set();document.body.append(root);const effectRuntime={play:(name,input)=>calls.push({name,key:input.key})},options={registry:createBlockRegistry(),effectIds:new Set(['入场震动']),effectRuntime,format:value=>value.replace('<script>','&lt;script&gt;'),seen,visible:true};
 mountStoryBlockDocument(document,root,'6【心声：角色A#烦躁@入场震动】\n<script>内容',{...options});mountStoryBlockDocument(document,root,'6【心声：角色A#烦躁@入场震动】\n<script>内容追加',{...options});
 assert.equal(root.querySelectorAll('.tisya-story-block').length,1);assert.equal(root.querySelector('.tisya-sb-content').textContent,'<script>内容追加');assert.equal(root.querySelectorAll('script').length,0);assert.equal(calls.length,1);assert.equal(root.querySelector('.tisya-story-block').dataset.paragraph,'P6');
});

test('story block media and audio resolve once and stale streaming sections cannot append',async()=>{
 const document=new Window().document,root=document.createElement('div'),audio=[],seen=new Set();document.body.append(root);const options={registry:createBlockRegistry(),effectIds:new Set(),seen,visible:true,resolveBlock:async()=>({images:[{use:'cg',id:'world:cg',url:'blob:cg',name:'合成CG'}],audio:[{use:'music',id:'world:bgm',url:'blob:bgm'}]}),playAudio:async row=>audio.push(row.id)};
 mountStoryBlockDocument(document,root,'6【CG：门前】\n雨声。',options);mountStoryBlockDocument(document,root,'6【CG：门前】\n雨声。追加',options);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(root.querySelectorAll('.tisya-sb-media img').length,1);assert.equal(root.querySelector('.tisya-sb-media img').src,'blob:cg');assert.deepEqual(audio,['world:bgm']);assert.equal(root.querySelector('.tisya-story-block').dataset.paragraph,'P6');
});
