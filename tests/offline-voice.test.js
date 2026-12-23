import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {Window} from 'happy-dom';
import {createMediaAssetStore} from '../media-atlas.js';
import {offlineVoice,voiceWav} from '../engine/offline-voice.mjs';
import {importRecipe,recipe,model} from '../engine/voice-recipe.mjs';
import {normalizeProfile,profileChange,profileAt,profileId} from '../engine/synthesis-profiles.mjs';
import {createMediaReader} from '../engine/media-reader.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';
import {layout} from '../engine/kokoro-layout.mjs';
import {setTimeout as wait} from 'node:timers/promises';

const secret='PRIVATE_NEVER_REPORT',mix={a:'zm_014',b:'zm_025',mix:.22,speed:.98};
const profile=normalizeProfile({mode:'offline',mix,dictionary:'行长=杭长'});
const input=p=>new Blob([JSON.stringify(p)]);
test('audition/1 round trip keeps the voice, strips foreign keys, never imports a target or execution data',async()=>{
 const v=recipe(secret,mix);
 assert.deepEqual(await importRecipe(input({...v,script:'evil',entity:'unexpected'})),v);
 for(const data of [{...v,mix:-.1},{...v,speed:1.26},{...v,b:'unknown'},{...v,name:0},{...v,model:'unknown'},{...v,format:'invalid'}]){
  await assert.rejects(importRecipe(input(data)),{code:'MEDIA_RECIPE'});
 }
 await assert.rejects(importRecipe(new Blob(['x'.repeat(4097)])),{code:'MEDIA_RECIPE'});
 assert.throws(()=>normalizeProfile({mode:'offline',mix:null}),{code:'MEDIA_RECIPE'});
 const bundle={state:{tables:{}},contextKey:'a',revision:4},actor={entity:'test'};
 const p=profileChange(bundle,actor,null,profile),row=p.changes[0];
 assert.equal(p.expectedRevision,4);
 bundle.state.tables[row.tableId]={[profileId(actor)]:{values:row.values}};
 const restored=profileAt(bundle,actor).profile;
 assert.equal(restored.voice,model);assert.deepEqual(restored.mix,mix);
 assert.throws(()=>profileChange(bundle,actor,null,profile),{code:'MEDIA_CHANGED'});
 assert.equal(normalizeProfile({...profile,mode:'multi'}).mix,undefined);
});
test('offline assets use the shared media library, survive a restart, are separate from bindings and reject damaged packs',async()=>{
 const indexedDB=new IDBFactory(),id='kokoro:'+'a'.repeat(64),s=createMediaAssetStore({indexedDB});
 await s.voicePack('put',id,input(mix));s.dispose();
 const reopened=createMediaAssetStore({indexedDB});
 try{
  assert.equal(await reopened.voicePack('has',id),true);
  assert.deepEqual(JSON.parse(await (await reopened.voicePack('get',id)).text()),mix);
  assert.deepEqual(await reopened.listBindings(),[]);
  await assert.rejects(reopened.voicePack('delete','media:another'));
  const ctrl=new AbortController();
  const r=offlineVoice({crypto},reopened);
  await assert.rejects(r.install(input(mix),ctrl.signal),{code:'MEDIA_PACK'});
  await assert.rejects(r.install({size:layout.bytes,arrayBuffer:()=>new Uint8Array(4)},ctrl.signal),{code:'MEDIA_PACK'});
  assert.equal(r.report().imports,0);assert.equal(r.report().stage,'error');
  await assert.rejects(r.speak(profile,secret,ctrl.signal),{code:'MEDIA_NO_PACK'});
  assert.equal(r.report().stage,'unavailable');
  ctrl.abort();
  await assert.rejects(reopened.voicePack('delete',id,null,ctrl.signal));
  assert.equal(await reopened.voicePack('has',id),true);
  await reopened.voicePack('delete',id);
  assert.equal(await reopened.voicePack('has',id),false);
 }finally{reopened.dispose();}
});
function setup(){
 let made=0,drops=0;const lines=[];
 const o=offlineVoice({}, {voicePack:async()=>({size:layout.bytes,arrayBuffer:()=>new ArrayBuffer(16)})},()=>{
  made++;
  return {terminate(){drops++;},postMessage(data){
   if(data.kind==='load'){queueMicrotask(()=>this.onmessage?.({data:{kind:'ready'}}));return;}
   lines.push(data.line);
   if(data.line==='block')return;
   queueMicrotask(()=>this.onmessage?.({data:{kind:'sample',pcm:Float32Array.of(.5,-.1,.2)}}));
  }};
 });
 return {o,lines,count:()=>[made,drops]};
}
test('in-flight cancel can be immediately followed by a different offline voice, bounded session cache is invalidated on chat reset',async()=>{
 const {o,lines,count}=setup(),ctrl=new AbortController(),signal=new AbortController().signal;
 try{
  const pending=o.speak(profile,'block',ctrl.signal);
  await wait(5);ctrl.abort();
  const next=o.speak(profile,secret,signal);
  await assert.rejects(pending,{code:'MEDIA_CANCEL'});
  const clip=await next;assert.equal(clip.type,'audio/wav');assert.deepEqual(count(),[2,1]);
  assert.equal(await o.speak(profile,secret,signal),clip);
  assert.equal(o.report().hits,1);assert.deepEqual(lines,['block',secret]);
  await o.speak({...profile,mix:{...mix,mix:.8}},secret,signal);
  assert.equal(lines.length,3);
  for(let i=0;i<17;i++)await o.speak(profile,'test'+i,signal);
  assert.equal(o.report().cached,16);
  const safe=safeRuntimeInspection({synthesis:{offline:{...o.report(),name:secret,code:secret}}});
  assert.equal(safe.synthesis.offline.hits,1);assert.ok(!JSON.stringify(safe).includes(secret));
  o.reset();assert.equal(o.report().stage,'empty');assert.equal(o.report().cached,0);assert.deepEqual(count(),[2,2]);
 }finally{o.reset();}
});
test('offline reader has no network fallback and guards text, dictionary, late results and cross-chat reset',async()=>{
 const win=new Window(),{o,lines}=setup();let sent=0,played=0;
 win.Audio=class{async play(){played++}pause(){}removeAttribute(){}};
 win.URL.createObjectURL=()=> 'blob:test';win.URL.revokeObjectURL=()=>{};
 const reader=createMediaReader({win,offline:o,scope:()=>secret,net:{speak(){sent++;}}});
 try{
  await reader.play({profile,text:'行长'});assert.deepEqual(lines,['杭长']);assert.equal(played,1);
  const old=reader.play({profile,text:'block'});await wait(5);reader.reset();await old;
  assert.equal(played,1);assert.equal(sent,0);assert.equal(o.report().cached,0);
  assert.ok(!JSON.stringify(reader.report()).includes(secret));
 }finally{reader.dispose();await win.happyDOM.close();}
});
test('WAV is mono PCM, 24 kHz. Volume is applied before the file is produced',async()=>{
 const buf=await voiceWav([.7,-.3],0).arrayBuffer(),v=new DataView(buf);
 assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(24,true),24000);assert.equal(v.getUint32(44,true),0);
 assert.throws(()=>voiceWav([Infinity]),{code:'MEDIA_INFER'});
});
