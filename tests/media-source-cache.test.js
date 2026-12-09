import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {parseGitSource,gitAssetUrl,listGitAssets,mediaKindFromPath} from '../engine/media-sources.mjs';
import {createMediaCache} from '../engine/media-cache.mjs';
import {createMediaAssetStore} from '../media-atlas.js';
import {MEDIA_STORES} from '../engine/media-database.mjs';

const bytes=new TextEncoder().encode('synthetic audio bytes');
const sha256=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',value))].map(x=>x.toString(16).padStart(2,'0')).join('');

test('Git input expands owner, repository, ref, directory and commit-pinned asset URLs',()=>{
 const source=parseGitSource('https://github.com/example/world-assets/tree/main/images/cast');assert.equal(source.owner,'example');assert.equal(source.repository,'world-assets');assert.equal(source.requested_ref,'main');assert.equal(source.path,'images/cast');
 const url=gitAssetUrl(source,'人物/立绘 01.webp','a'.repeat(40));assert.match(url,/raw\.githubusercontent\.com\/example\/world-assets\/a{40}\//);assert.match(url,/%E4%BA%BA%E7%89%A9/);assert.match(url,/%20/);
 assert.throws(()=>parseGitSource('https://user:secret@github.com/example/repo'),{code:'MEDIA_GIT_CREDENTIAL'});assert.throws(()=>parseGitSource('file:///tmp/repo'),{code:'MEDIA_GIT_PROTOCOL'});
});

test('Git directory listing filters images and audio without executing repository content',async()=>{
 const calls=[],fetch=async url=>{calls.push(url);if(url.includes('/commits/'))return Response.json({sha:'b'.repeat(40)});return Response.json([{type:'file',path:'images/a.png',size:12,sha:'git-blob'},{type:'file',path:'audio/b.mp3',size:24,sha:'git-audio'},{type:'file',path:'run.js',size:10}]);};
 const result=await listGitAssets('https://github.com/example/assets',{fetch});assert.equal(result.assets.length,2);assert.equal(mediaKindFromPath('a.PNG'),'image');assert.equal(mediaKindFromPath('a.mp3'),'audio');assert.equal(mediaKindFromPath('run.js'),null);assert(result.assets.every(x=>x.url.includes('b'.repeat(40))));assert(!calls.some(x=>x.includes('run.js')));
});

test('remote downloads are verified, cached, reported and cleared without deleting local originals',async()=>{
 const cache=createMediaCache({indexedDB,fetch:async()=>new Response(bytes,{status:200,headers:{'content-type':'audio/mpeg'}}),URL,crypto});await cache.ready;const hash=await sha256(bytes),asset={id:'world.track.one',url:'https://assets.example/one.mp3',sha256:hash,source:{source_id:'git-test'},bytes:bytes.byteLength,mime:'audio/mpeg'};
 await cache.download(asset);const blob=await cache.readBytes(asset);assert.equal(await blob.text(),'synthetic audio bytes');assert((await cache.load(asset)).startsWith('blob:'));assert.equal((await cache.report()).files,1);assert.equal((await cache.report()).bytes,bytes.byteLength);
 const local=createMediaAssetStore({indexedDB,URL,crypto}),file=new Blob(['local image'],{type:'image/png'});file.arrayBuffer=Blob.prototype.arrayBuffer.bind(file);Object.defineProperty(file,'size',{value:11});const saved=await local.put(file);assert(saved.created);
 const key=asset.id+'@'+hash;assert.equal((await cache.clear({mode:'unused',referencedKeys:[key]})).removed,0);assert.equal((await cache.clear({mode:'all'})).removed,1);assert.equal(await cache.readBytes(asset),null);assert((await local.load(saved.locator)).startsWith('blob:'));
 local.dispose();cache.dispose();
});

test('local media store accepts audio separately from image validation',async()=>{
 const store=createMediaAssetStore({indexedDB,URL,crypto});await store.ready;const audio=new Blob([bytes],{type:'audio/mpeg'}),saved=await store.put(audio,{kind:'audio'});assert.equal(saved.bytes,bytes.byteLength);assert((await store.load(saved.locator)).startsWith('blob:'));
 await assert.rejects(()=>store.put(new Blob(['not audio'],{type:'image/png'}),{kind:'audio'}),/仅支持/);store.dispose();
});

test('media database version two exposes a separate remote cache store',()=>{assert.equal(MEDIA_STORES.remoteAssets,'remote-assets');});

test('registered cache_key is identical across Git download and later playback metadata',async()=>{
 const cache=createMediaCache({indexedDB,fetch:async()=>new Response(bytes,{status:200,headers:{'content-type':'audio/mpeg'}}),URL,crypto});await cache.ready;const key='git-test:commit:audio/track.mp3';
 const downloaded={id:'source:audio/track.mp3',cache_key:key,url:'https://assets.example/track.mp3',source:{source_id:'git-test'}},playing={id:'tisya-matrix-record-id',cache_key:key,url:'https://assets.example/track.mp3'};
 await cache.download(downloaded);assert.equal(await (await cache.readBytes(playing)).text(),'synthetic audio bytes');assert.equal((await cache.report()).files,1);cache.dispose();
});

test('manual media store also accepts local video without a separate library',async()=>{
 const store=createMediaAssetStore({indexedDB,URL,crypto});await store.ready;const saved=await store.put(new Blob(['video'],{type:'video/mp4'}),{kind:'video'});assert(saved.locator.startsWith('tisya-media://'));store.dispose();
});
