import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlineStoryRuntime} from '../engine/worldline-story.mjs';
import {defaultWorldlineConfig,worldlineValues,worldlineFromValues,WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs';
import {worldSoundBank} from '../engine/world-sound.mjs';
import {createAudioController} from '../engine/audio-controller.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';

const rule=(role,value,id,use='music',field='entity_ref')=>({id:role+'-'+id,role:'sound.'+role,use,field,value,resource:'sound:asset:'+id});
const person={entity:'a',label:'甲',aliases:['小甲'],group:'人物',table:'T_CHAR_DOSSIER'};
const place={entity:'b',label:'港口',group:'地点',table:'T_STATIC_PLACES'};
const talk={blockId:'dialogue',role:'小甲'},plain={blockId:'body'};
const track=id=>({id,name:'PRIVATE_'+id,url:'tisya-media://'+id,trackKind:'音乐'});
class Player{currentTime=0;duration=5;async play(){this.paused=false}pause(){this.paused=true}}
function sample(t,bindings=[],extra={}){
 const workspace=createWorldlineWorkspace(),view={contextKey:'key',targets:[person,place],rows:[],conditions:{}};
 const catalog=['song','port','line','wind','base'].map(track);
 const mediaAtlas={view:()=>view,audioCatalog:()=>catalog,request:async()=>view};
 let config=worldlineFromValues(worldlineValues({...defaultWorldlineConfig(),binding_rules:bindings}));
 const worldline={readSnapshot:async()=>({contextKey:'key',config}),save:async(next,options)=>{
  assert.equal(options.contextKey,'key');config=worldlineFromValues(worldlineValues(next));return config;
 }};
 const audio=createAudioController({win:{Audio:Player},resolveLocal:async url=>'blob:'+url,settings:{autoMusic:true},...extra});
 t.after(()=>audio.dispose());
 const read=async()=>({contextKey:'key',state:{tables:{[WORLDLINE_TABLE]:{[WORLDLINE_RECORD]:{values:worldlineValues(config)}}}}});
 workspace.syncConfiguration(config);
 const sounds=[];
 const runtime=createWorldlineStoryRuntime({workspace,reader:{},mediaAtlas,audio:{...audio,sfx:async t=>sounds.push(t.id)},read,resolveResource:async()=>''});
 return {view,catalog,workspace,worldline,mediaAtlas,audio,runtime,sounds,bank:()=>worldSoundBank({workspace,config,mediaAtlas,audio,contextKey:'key'})};
}
test('one save, one derived list, actor above place above default, independent one-shots',async t=>{
 const {runtime,audio,sounds,bank}=sample(t,[rule('world','*','base'),rule('object','a','song'),rule('scene','房间','song'),rule('object','b','port'),rule('object','a','line','voice'),rule('scene','港口','wind','sfx')]);
 assert.equal(bank().tracks.length,3);
 await runtime.playDocument([plain]);assert.equal(audio.state().track,'base');
 await runtime.playDocument([plain],{place:'外城、港口'});assert.equal(audio.state().track,'port');assert.deepEqual(sounds.splice(0),['wind']);
 await runtime.playDocument([talk,talk,plain],{place:'港口'});
 assert.equal(audio.state().track,'song');assert.equal(audio.state().manualQueue,false);
 assert.deepEqual(sounds.sort(),['line','wind']);
 await runtime.playDocument([{...talk,blockId:'heart'}]);
 assert.equal(sounds.length,2);
 await runtime.playDocument([plain],{place:'港口'});assert.equal(audio.state().track,'port');
 audio.setPlayer({autoMusic:false});assert.equal(audio.state().track,null);
 await runtime.playDocument([talk]);assert.equal(audio.state().track,null);
 assert.equal(sounds.at(-1),'line');
 audio.setPlayer({autoMusic:true});await runtime.follow();assert.equal(audio.state().track,'song');
 assert.deepEqual(sounds,['line','wind','wind','line']);
});
test('bound imports respect aliases, ambiguous actors, conditions, chat and field values',async t=>{
 const {view,catalog,bank,runtime,audio}=sample(t);
 catalog[0].entity_ref='a';view.rows=[{id:'song',trigger_condition:'gate'}];
 await runtime.playDocument([talk]);assert.equal(audio.state().track,null);
 view.conditions.song={state:'matched'};
 view.targets.push({...person,entity:'copy'});await runtime.playDocument([talk]);assert.equal(audio.state().track,null);
 view.targets.pop();view.contextKey='other';assert.equal(bank().tracks.length,0);
 view.contextKey='key';await runtime.playDocument([talk]);assert.equal(audio.state().track,'song');
 const field=sample(t,[{...rule('field',3,'song','music','level'),role:'character.hero',operator:'min'}]).bank();
 assert.equal(field.match(talk,{role:'character.hero',fields:{level:2}}).size,0);
 assert.equal(field.match(talk,{role:'character.hero',fields:{level:3}}).get('music').id,'song');
});
test('a pending request, pause and cross-chat playback stay manual until explicitly released',async t=>{
 let finish;
 const {audio,runtime,workspace}=sample(t,[rule('object','a','song')],{sources:{stream:()=>new Promise(r=>finish=r)}});
 const manual={...track('PRIVATE_REQUEST'),source:'网易云',url:'https://example.org/secret'};
 const request=audio.play(manual,{manual:true});
 await runtime.playDocument([talk]);assert.equal(audio.state().manualQueue,true);
 finish('blob:private');await request;
 audio.pause();await runtime.playDocument([talk]);assert.equal(audio.state().status,'paused');
 runtime.chatChanged();assert.equal(audio.state().track,manual.id);
 await audio.resume();await runtime.playDocument([talk]);assert.equal(audio.state().track,manual.id);
 const report=safeRuntimeInspection({worldline:{workspace:workspace.report(),audio:audio.report()}});
 assert.equal(report.worldline.workspace.soundBindings,1);
 assert.equal(report.worldline.audio.manualQueue,true);assert.equal(report.worldline.audio.autoMusic,true);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE|secret|tisya-media|example\.org/);
 await runtime.follow();assert.equal(audio.state().track,'song');
 runtime.chatChanged();assert.equal(audio.state().track,null);
});
test('only the live floor can play, even when the prior floor completes late',async t=>{
 const {runtime,audio}=sample(t,[rule('object','a','song')]);let done;
 const late=runtime.playDocument([plain],{resolve:()=>new Promise(r=>done=r)});
 await runtime.playDocument([talk]);done({audio:[{...track('wind'),use:'music'}]});await late;
 await runtime.playDocument([plain],{isCurrent:()=>false,resolve:()=>assert.fail()});
 assert.equal(audio.state().track,'song');
});
test('music page and field editor share stable references without a character pack',async t=>{
 const f=sample(t),win=new Window(),d=win.document;
 d.body.innerHTML='<div id="chat"></div>';
 const drawer=mountWorldDrawer(d,{...f,worldlineStory:f.runtime});t.after(async()=>{drawer.dispose();await win.happyDOM.abort()});
 await drawer.open('bindings');
 const root=d.querySelector('.tw-sound');
 assert.ok(root);
 await [...root.querySelectorAll('button')].find(b=>b.textContent==='保存声音绑定').onclick();
 const {config}=await f.worldline.readSnapshot();
 assert.equal(config.binding_rules[0].resource,'sound:asset:song');
 assert.doesNotMatch(JSON.stringify(config),/PRIVATE|tisya-media/);
 await f.runtime.playDocument([talk]);assert.equal(f.audio.state().track,'song');
 await drawer.open('audio');await new Promise(r=>setImmediate(r));
 const tap=selector=>d.querySelector('.tisya-world-panel [data-a="'+selector+'"]').click();
 tap('world');assert.match(d.querySelector('.tm-world').textContent,/PRIVATE_song/);
 tap('scene:0');await new Promise(r=>setImmediate(r));
 assert.equal(f.audio.state().manualQueue,true);
 tap('follow');await new Promise(r=>setImmediate(r));
 assert.equal(f.audio.state().manualQueue,false);assert.equal(f.audio.state().track,'song');
 tap('auto');assert.equal(f.audio.settings().autoMusic,false);assert.equal(f.audio.state().track,null);
});

test('a re-render is quiet, an accepted swipe sounds again and deleted assets stay out of the list',async t=>{
 const {runtime,workspace,catalog,audio,sounds,bank}=sample(t,[rule('scene','港口','wind','sfx'),rule('object','a','song')]);
 const message={swipe_id:0,mes:'PRIVATE_BODY'},options={place:'港口',message};
 await runtime.playDocument([talk],options);await runtime.playDocument([talk],options);
 assert.deepEqual(sounds,['wind']);
 message.swipe_id++;await runtime.playDocument([talk],options);assert.deepEqual(sounds,['wind','wind']);
 const removed=catalog.shift();audio.addTrack(removed);
 assert.equal(bank().tracks.length,0);
 await runtime.playDocument([talk],options);
 const report=safeRuntimeInspection({worldline:{workspace:{...workspace.report(),...runtime.soundReport()},audio:audio.report()}});
 assert.equal(report.worldline.workspace.soundIssue,'AUDIO_BINDING_UNAVAILABLE');
 assert.equal(report.worldline.workspace.inactiveSounds,1);assert.doesNotMatch(JSON.stringify(report),/PRIVATE|wind|tisya-media/);
});
test('different packages, opening references and personal collections never merge their automatic defaults',async t=>{
 const {workspace,mediaAtlas,audio}=sample(t);
 for(const id of ['one','two'])workspace.importPackage({id:'world.'+id,version:'1.0.0',openings:[{id:'start',worldline_ref:'line.'+id}],resources:[{id:'song',kind:'music'}],bindings:[{default:true,use:'song'}]},{assets:{song:'tisya-media://'+id}});
 for(const id of ['one','two']){
  const ref='line.'+id,rows=worldSoundBank({workspace,mediaAtlas,audio,config:{worldline_ref:ref}}).tracks;
  assert.deepEqual(rows.map(r=>r.track.id),['world.'+id+':song']);
  assert.equal(workspace.selectResource({role:'',use:'music',context:{worldline:ref}}).resource.id,rows[0].track.id);
 }
});
test('the world queue is ephemeral, stays local on next, and an automatic online selection never becomes manual',async t=>{
 const {audio,runtime}=sample(t,[{...rule('object','a','online'),resource:'sound:queue:netease:51'}],{sources:{stream:t=>t.url}});
 audio.addTrack({id:'netease:51',source:'网易云',url:'https://example.org/51',name:'one'});
 await runtime.playDocument([talk]);assert.equal(audio.state().track,'netease:51');assert.equal(audio.state().manualQueue,false);
 const collection=[track('x'),track('y')];
 await audio.play(collection[0],{manual:true,collection});await audio.next();
 assert.equal(audio.state().track,'y');assert.equal(audio.state().manualQueue,true);
 assert.deepEqual(audio.playlist().map(t=>t.id),['netease:51']);
});

test('a qualified location inherits its nearest unique parent only from a structured place',async t=>{
 const {bank,view,runtime,audio}=sample(t,[rule('world','*','base'),rule('object','a','song'),rule('object','b','port'),rule('object','c','line'),rule('scene','港口东门','wind')]);
 view.targets.push({...place,entity:'c',label:'港口北门'});
 const match=(p,block=plain)=>bank().match(block,{place:p}).get('music')?.id;
 assert.equal(match('港口北门'),'line');
 assert.equal(match('港口北门值班室'),'line');
 assert.equal(match('港口东门'),'wind');
 assert.equal(match('城市·港口北防浪堤'),'port');
 assert.equal(match('港口人'),'base');
 assert.equal(match('',{...plain,title:'港口南门'}),'base');
 await runtime.playDocument([talk],{place:'港口南门'});assert.equal(audio.state().track,'song');
 await runtime.playDocument([plain],{place:'港口南门'});assert.equal(audio.state().track,'port');
 view.targets.push({...place,entity:'other',label:'别处',aliases:['港口']});
 assert.equal(match('港口南门'),'base');
 view.targets.push({...place,entity:'duplicate',label:'港口北门'});
 assert.equal(match('港口北门'),'base');
});

test('delayed settings recover just the current music, preserving manual control and one-shot silence',async t=>{
 const {workspace,runtime,audio,sounds}=sample(t,[rule('object','a','song'),rule('object','a','line','voice')]);
 workspace.syncConfiguration(null);
 await runtime.playDocument([talk]);assert.equal(audio.state().track,null);
 workspace.syncConfiguration({binding_rules:[rule('object','a','song')]});
 await audio.play(track('base'),{manual:true});
 assert.equal(await runtime.restoreMusic(),false);assert.equal(audio.state().track,'base');
 audio.releaseMusic();assert.equal(await runtime.restoreMusic(),true);
 assert.equal(audio.state().track,'song');assert.deepEqual(sounds,[]);
 assert.equal(await runtime.restoreMusic(),false);
 runtime.chatChanged();assert.equal(await runtime.restoreMusic(),false);
});

test('stop wins over an unresolved floor and the next floor may still play',async t=>{
 const {audio,runtime,sounds}=sample(t);
 const wait=Promise.withResolvers(),result={audio:[{...track('line'),use:'voice'}, {...track('port'),use:'music'}]};
 const before=runtime.playDocument([talk],{resolve:()=>wait.promise});
 audio.stop();wait.resolve(result);await before;
 assert.equal(audio.state().track,null);assert.deepEqual(sounds,[]);
 await runtime.playDocument([talk],{resolve:()=>result});
 assert.equal(audio.state().track,'port');assert.deepEqual(sounds,['line']);
});
test('a same-floor repaint shares pending ambience instead of restarting the load',async t=>{
 const wait=Promise.withResolvers();let calls=0;
 const {audio,runtime}=sample(t,[],{resolveLocal:()=>{calls++;return wait.promise;}});
 const row={...track('room'),use:'ambience'},first=runtime.playAudio(row),second=runtime.playAudio(row);
 wait.resolve('blob:room');await Promise.all([first,second]);
 assert.equal(calls,1);assert.equal(audio.state().ambience,'room');
 assert.equal(audio.report().sharedAmbience,1);
 const report=safeRuntimeInspection({worldline:{audio:audio.report()}}).worldline.audio;
 assert.equal(report.sharedAmbience,1);assert.doesNotMatch(JSON.stringify(report),/room|blob:/);
});
test('a paused floor stays quiet on repaint and disabled short sounds cannot return after resolving',async t=>{
 const {runtime,audio,sounds}=sample(t);
 const result={audio:[{...track('line'),use:'voice'},{...track('wind'),use:'ambience'}]};
 await audio.play(track('manual'),{manual:true});audio.pause();
 await runtime.playDocument([talk],{resolve:()=>result});
 assert.equal(audio.state().ambience,null);assert.deepEqual(sounds,[]);
 await audio.resume();
 const wait=Promise.withResolvers(),pending=runtime.playDocument([talk],{resolve:()=>wait.promise});
 audio.setVolume('sfx',0);audio.setVolume('sfx',.5);wait.resolve(result);await pending;
 assert.deepEqual(sounds,[]);assert.equal(audio.state().ambience,'wind');assert.equal(audio.state().track,'manual');
});

test('sound diagnostics retain fixed rejection codes and counts without private clip data',()=>{
 const safe=audio=>safeRuntimeInspection({worldline:{audio}}).worldline.audio;
 const report=safe({shortCode:'PRIVATE',discardedShort:4,sharedAmbience:2,track:'PRIVATE',url:'blob:PRIVATE'});
 assert.equal(report.shortCode,'AUDIO_SHORT_DISCARDED');assert.equal(report.discardedShort,4);assert.equal(report.sharedAmbience,2);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
 const hidden=safe({discardedShort:'PRIVATE',sharedAmbience:-2});
 assert.equal(hidden.shortCode,undefined);assert.equal(hidden.sharedAmbience,undefined);
});
