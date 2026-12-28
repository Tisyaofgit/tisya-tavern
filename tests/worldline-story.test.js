import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlineMatrixReader} from '../engine/worldline-matrix.mjs';
import {createWorldlineStoryRuntime,syncWorldlineEffects} from '../engine/worldline-story.mjs';
import {createEffectRuntime} from '../engine/effect-runtime.mjs';
import {defaultWorldlineConfig,worldlineValues,WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs';

function fixture(storyBinding=null){
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.story',version:'1.0.0',characters:[{id:'hero',label:'主角',binding:'user'}],resources:[{id:'portrait',kind:'portrait'},{id:'calm',kind:'expression'},{id:'bgm',kind:'music'},{id:'voice',kind:'voice'}],bindings:[{role:'character.hero',default:true,use:'portrait'},{match:{role:'character.hero',field:'emotion',equals:'平静'},use:'calm'},{match:{role:'character.hero',field:'emotion',equals:'平静'},use:'voice'},{default:true,use:'bgm'}],effects:[{id:'mist',preset:'fade',duration:123}],panels:[],forms:[],blocks:[]});const state={runtime:{scope:{}},schema:{T_CHAR_DOSSIER:{fields:[{key:'name',type:'TEXT'},{key:'life_stage',type:'TEXT'}]}},tables:{T_SYS_ENTITIES:{hero:{values:{name:'角色A',origin_record_ref:'origin'}}},M_FIELD_REFERENCES:{origin:{values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'hero',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier'}}},T_CHAR_DOSSIER:{dossier:{values:{name:'角色A',life_stage:'青年'},states:{name:'known',life_stage:'known'}}}}};state.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{values:worldlineValues({...defaultWorldlineConfig(),user_ref:'hero'})}};const bundle={state},reader=createWorldlineMatrixReader({workspace,read:async()=>bundle,getStoryBinding:()=>storyBinding}),calls=[],audio={state:()=>({track:calls.includes('world.story:bgm')?'world.story:bgm':null,ambience:null}),play:async row=>calls.push(row.id),sfx:async row=>{calls.push(row.id);return true;}};const story=createWorldlineStoryRuntime({workspace,reader,read:async()=>bundle,mediaAtlas:{view:()=>({targets:[{entity:'hero',table:'T_CHAR_DOSSIER',label:'角色A'}]})},resolveResource:async resource=>'blob:'+resource.id,audio,getStoryBinding:()=>storyBinding});return {workspace,story,calls,bundle};
}

test('package effects inherit registered presets and are revoked when the package disappears',()=>{
 const f=fixture(),document=new Window().document,runtime=createEffectRuntime({document});let ids=syncWorldlineEffects(f.workspace,runtime);assert(ids.has('world.story:mist'));assert.equal(runtime.definition('world.story:mist').duration,123);f.workspace.removePackage('world.story');ids=syncWorldlineEffects(f.workspace,runtime,ids);assert.equal(runtime.definition('world.story:mist'),null);assert(runtime.definition('fade'));runtime.dispose();
});

test('story runtime resolves a display role to the basepoint dossier, live emotion media and deduplicated BGM',async()=>{
 const f=fixture(),result=await f.story.resolveBlock({blockId:'dialogue',slot:'body',role:'角色A',emotion:'平静',title:'门口'});assert.equal(result.role,'character.hero');assert(result.images.some(row=>row.use==='portrait'&&row.id==='world.story:portrait'));assert(result.images.some(row=>row.use==='expression'&&row.id==='world.story:calm'));assert.equal(result.audio[0].id,'world.story:bgm');await f.story.playAudio(result.audio[0]);await f.story.playAudio(result.audio[0]);assert.deepEqual(f.calls,['world.story:bgm']);
});

test('story identity binding overrides a stale worldline user reference',async()=>{
 const f=fixture({database:true,entityId:'hero',dossierId:'dossier'});f.bundle.state.tables[WORLDLINE_TABLE][WORLDLINE_RECORD].values.user_ref='stale-user';const result=await f.story.resolveBlock({blockId:'dialogue',slot:'body',role:'角色A',emotion:'平静',title:''});assert.equal(result.role,'character.hero');assert(result.images.some(row=>row.id==='world.story:portrait'));
});


test('character voice follows role and emotion bindings and uses the SFX channel instead of the BGM playlist',async()=>{
 const f=fixture(),result=await f.story.resolveBlock({blockId:'dialogue',slot:'body',role:'角色A',emotion:'平静',title:'门口'}),voice=result.audio.find(row=>row.use==='voice');assert.equal(voice.id,'world.story:voice');assert.equal(voice.url,'blob:world.story:voice');assert(await f.story.playAudio(voice));assert.deepEqual(f.calls,['world.story:voice']);await f.story.playAudio(result.audio.find(row=>row.use==='music'));assert.deepEqual(f.calls,['world.story:voice','world.story:bgm']);
});

test('a prose document with no bindings skips all Matrix reads',async()=>{
 const workspace=createWorldlineWorkspace(),story=createWorldlineStoryRuntime({workspace,reader:{},read:()=>assert.fail('empty world must not read'),resolveResource:()=>assert.fail()});
 const resolve=story.createBlockResolver();
 const result=await Promise.all(Array.from({length:29},()=>resolve({role:'甲',blockId:'dialogue'})));
 assert(result.every(item=>item===null));
 assert.deepEqual(story.report(),{storySkipped:29,storyReads:0,storyShared:0,storyStale:0});
});

test('one render shares one bound snapshot and asset reads, keeps per-block emotion, then releases them',async()=>{
 const {workspace,bundle}=fixture();let reads=0,assets=0,scope={};
 const read=async()=>{reads++;return bundle;};
 const story=createWorldlineStoryRuntime({workspace,read,reader:createWorldlineMatrixReader({workspace,read}),
  getScope:()=>scope,mediaAtlas:{view:()=>({targets:[{entity:'hero',label:'角色A'}]})},
  resolveResource:async resource=>{assets++;return 'blob:'+resource.id;}});
 const resolve=story.createBlockResolver(),block={role:'角色A',blockId:'dialogue',emotion:'平静'};
 const rows=await Promise.all(Array.from({length:29},(_,i)=>resolve({...block,emotion:i%2?'疑惑':'平静'})));
 assert.equal(reads,1);assert.equal(assets,4);
 assert.equal(rows[0].images.some(x=>x.use==='expression'),true);
 assert.equal(rows[1].images.some(x=>x.use==='expression'),false);
 assert.equal(story.report().storyShared,28);
 const stale=story.createBlockResolver()(block);scope={};
 assert.equal(await stale,null);assert.equal(assets,4);
 assert.equal((await story.createBlockResolver()(block)).role,'character.hero');
 assert.equal(reads,3);assert.equal(assets,8);
});

test('manual pin without automatic bindings still resolves and a new document does not inherit a failed read',async()=>{
 const workspace=createWorldlineWorkspace(),{bundle}=fixture();let reads=0;
 workspace.importPackage({id:'world.single',version:'1.0.0',characters:[],resources:[{id:'rain',kind:'music'}],bindings:[],effects:[],panels:[],forms:[],blocks:[]});
 workspace.setPin('','music','world.single:rain');
 const story=createWorldlineStoryRuntime({workspace,reader:{},read:async()=>{if(!reads++)throw Error('read failed');return bundle;},resolveResource:async r=>'blob:'+r.id});
 await assert.rejects(story.createBlockResolver()({}),/read failed/);
 assert.equal((await story.createBlockResolver()({})).audio[0].id,'world.single:rain');
 workspace.clearPin('','music');
 assert.equal(await story.createBlockResolver()({}),null);assert.equal(reads,2);
});

function mediaFixture(options={}){
 const {workspace,bundle}=fixture(),read=async()=>bundle,reader=createWorldlineMatrixReader({workspace,read});
 const targets=[{entity:'hero',label:'角色A',table:'T_CHAR_DOSSIER'}];
 const story=createWorldlineStoryRuntime({workspace,reader,read,mediaAtlas:{view:()=>({targets})},resolveResource:r=>'blob:'+r.id,...options});
 return {story,targets,block:{role:'角色A',blockId:'dialogue',emotion:'平静'}};
}
test('media binding does not guess a namesake even when only one is registered',async()=>{
 const {story,targets,block}=mediaFixture();
 targets.push({entity:'other',label:'角色A',table:'T_CHAR_DOSSIER'});
 const result=await story.resolveBlock(block);
 assert.equal(result.role,'');assert.deepEqual(result.images,[]);assert.deepEqual(result.audio.map(r=>r.use),['music']);
 const explicit=await story.resolveBlock({...block,role:'character.hero'});
 assert.equal(explicit.role,'character.hero');assert(explicit.audio.some(r=>r.use==='voice'));
 targets[1].label='角色B';targets[1].aliases=['角色A'];
 assert.equal((await story.resolveBlock(block)).role,'');
 targets[1].table='T_MAP';assert.equal((await story.resolveBlock(block)).role,'character.hero');
 assert.equal(story.report().storyAmbiguous,2);
});
test('media binding isolates one bad asset, shares pending reads and retries on reopen',async()=>{
 for(const mode of ['throw','reject','empty']){
  let calls=0,broken=true;
  const {story,block}=mediaFixture({resolveResource:r=>{
   if(r.id==='world.story:portrait'){
    calls++;
    if(broken){
     if(mode==='empty')return '';
     if(mode==='reject')return Promise.reject(Error('missing local file'));
     throw Error('missing local file');
    }
   }
   return 'blob:'+r.id;
  }});
  const resolve=story.createBlockResolver();
  for(const result of await Promise.all([resolve(block),resolve(block)])){
   assert.deepEqual(result.images.map(r=>r.use),['expression']);
   assert.deepEqual(result.audio.map(r=>r.use).sort(),['music','voice']);
  }
  assert.equal(calls,1);assert.equal(story.report().storyAssetMissing,1);
  broken=false;
  assert((await story.resolveBlock(block)).images.some(r=>r.use==='portrait'));assert.equal(calls,2);
 }
});
test('media binding discards late failures after a chat change and propagates snapshot failures',async()=>{
 let scope=1,started,reject;
 const pending=new Promise(ok=>started=ok);
 const {story,block}=mediaFixture({getScope:()=>scope,resolveResource:()=>new Promise((_,bad)=>{reject=bad;started();})});
 const reading=story.resolveBlock(block);await pending;scope++;reject(Error('old chat'));
 assert.equal(await reading,null);assert.equal(story.report().storyStale,1);assert.equal(story.report().storyAssetMissing??0,0);
 const other=mediaFixture({read:async()=>{throw Error('snapshot failed');}});
 await assert.rejects(other.story.resolveBlock(block),/snapshot failed/);
});

test('L08 an invalid last block does not leave its preceding registrations behind',()=>{
 const w=createWorldlineWorkspace(),before=w.report(),events=[];
 w.registries.blocks.subscribe(()=>events.push(w.registries.blocks.count()));
 assert.throws(()=>w.importPackage({id:'bad',version:'1.0.0',blocks:[{id:'first',extends:'heart'},{id:'second',extends:'missing'}]}),{code:'WORLDLINE_BLOCK_PARENT'});
 assert.deepEqual(w.report(),before);assert(!w.registries.blocks.has('bad:first'));assert.deepEqual(events,[]);
});

test('L08 a missing new effect parent never evicts a working effect or registers half a set',()=>{
 const w=createWorldlineWorkspace(),window=new Window(),runtime=createEffectRuntime({document:window.document});
 try{
  w.importPackage({id:'prior',version:'1.0.0',effects:[{id:'ok',preset:'fade'}]});
  const old=syncWorldlineEffects(w,runtime),before=runtime.definition('prior:ok');
  w.removePackage('prior');
  w.importPackage({id:'next',version:'2.0.0',effects:[{id:'one',preset:'fade'},{id:'two',preset:'prior:ok'}]});
  assert.throws(()=>syncWorldlineEffects(w,runtime,old),{code:'WORLDLINE_EFFECT_PARENT'});
  assert.deepEqual(runtime.definition('prior:ok'),before);assert.equal(runtime.definition('next:one'),null);
 }finally{window.close();}
});

test('L08 preview and rejected swaps are silent and retain external registry objects',()=>{
 const w=createWorldlineWorkspace(),blocks=w.registries.blocks,events=[];
 blocks.register('manual',{slot:'body',attributes:[]});
 w.importPackage({id:'old',version:'1.0.0',blocks:[{id:'A',extends:'heart'}]});
 blocks.subscribe(()=>events.push([blocks.has('old:A'),blocks.has('new:B')]));
 const rows=[{pack:{id:'new',version:'2.0.0',blocks:[{id:'B',extends:'manual'}]}}],before=w.report();
 w.replacePackages(rows,{preview:true,checkReady:r=>{assert(!r.blocks.has('old:A'));assert(r.blocks.has('new:B'));}});
 assert.throws(()=>w.replacePackages(rows,{checkReady:()=>{throw Error('invalid');}}),/invalid/);
 assert.deepEqual(w.report(),before);assert(blocks.has('old:A'));assert(!blocks.has('new:B'));assert.deepEqual(events,[]);
 w.replacePackages(rows);assert.equal(blocks,w.registries.blocks);assert(blocks.has('manual'));assert.deepEqual(events,[[false,true]]);
});
