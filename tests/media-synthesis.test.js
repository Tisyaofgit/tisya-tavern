import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {Window} from 'happy-dom';
import {setTimeout as delay} from 'node:timers/promises';
import {stableId} from '../engine/common.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage,chatKey} from '../engine/controller.mjs';
import {initializeState} from '../engine/materials.mjs';
import {baseline} from '../engine/config.mjs';
import {createChatMediaAtlas} from '../media-atlas.js';
import {synthesisNet,credential} from '../engine/synthesis-net.mjs';
import {createMediaReader,localVoices,spokenLine} from '../engine/media-reader.mjs';
import {normalizeProfile,forSpeaker,profileAt,profileChange,voiceTargets} from '../engine/synthesis-profiles.mjs';
import {mountSynthesis,picturePrompt} from '../engine/synthesis-ui.mjs';
import {formatProse} from '../prose.js';
import {safeRuntimeInspection} from '../inspection-report.js';

const tag='NEVER_PRINT_ME',fake=kind=>'lat_'+kind+'_'+tag;
const card={entity:'card.png',card:true,group:'角色卡',label:'弥灯'};
const local=normalizeProfile({mode:'local',voice:'device'});
const multi=normalizeProfile({mode:'multi',voice:'snow',port:8774});
const latent=normalizeProfile({mode:'latent',voice:'snow'});
const db={revision:3,contextKey:'a',state:{tables:{}}};
const blob=(type='audio/wav')=>new Response(new Blob(['fixture'],{type}));
function fixture(...results){
 const calls=[],net=synthesisNet({client:async(url,o)=>{
  calls.push({url,...o});const result=results.shift();assert.ok(result);return result instanceof Response?result:Response.json(result);
 },sleep:async()=>{}});
 return {calls,net};
}
test('real matrix commit, cold reload, conflicting drafts, omission from main prompt',async()=>{
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const ctx={chatId:'synth-test',characterId:0,extensionSettings:{},chatMetadata:{},chat:[],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro:(k,f)=>macros.set(k,f)};
 const storage=indexedStorage(new IDBFactory()),macros=new Map(),source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(s,k)=>macros.get(k)?.()??(k==='user'?'user':k==='char'?'char':s));
 const options={getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand};
 const host=createMatrixHost(options);host.register();
 await host.import({state:initializeState(catalog,{session_ref:ctx.chatId,branch_ref:'main'})});
 const store={cached:x=>x,listBindings:async()=>[],dispose(){}};
 const atlas=createChatMediaAtlas({peek:()=>host.peekDatabase(),store,cardContext:()=>[{id:card.entity,name:card.label}]});
 const w=new Window(),reader=createMediaReader({win:w,atlas,commit:(p,assertCurrent)=>host.commitDatabase(p,{assertCurrent}),scope:()=>chatKey(ctx)});
 try{
  const data={...multi,voice:'frozen-ip',dna:tag,seed:'719',key:fake('tk')};
  const saved=await reader.save(card,null,data);
  assert.ok(saved.version);assert.equal(saved.profile.dna,tag);assert.equal(saved.profile.voice,data.voice);
  const cold=await createMatrixHost(options).peekDatabase();assert.deepEqual(profileAt(cold,card),saved);
  assert.ok(!JSON.stringify(cold).includes(fake('tk')));
  await assert.rejects(reader.save(card,null,data),{code:'MEDIA_CHANGED'});
  assert.throws(()=>profileChange(cold,card,saved.version,{...data,dna:fake('sk')}),{code:'MEDIA_INPUT'});
  ctx.chat.push({is_user:true,mes:'继续'});await host.before('normal');
  const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
  const payload={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
  await host.payloadReady(payload);assert.ok(!JSON.stringify(payload.messages).includes(tag));
 }finally{reader.dispose();await w.happyDOM.abort();}
});
test('contact links prefer stable IDs. Namesakes, unknown sender and omitted private metadata fail closed',()=>{
 const t={entity:'x',origin_record_id:'d1',table:'T_CHAR_DOSSIER',label:'弥灯',group:'人物',aliases:['灯']};
 const v={targets:[t],cards:[{id:card.entity,name:card.label}]};
 assert.equal(forSpeaker(v,{name:t.label}),null);
 assert.equal(forSpeaker(v,{name:'灯'}),t);
 assert.equal(forSpeaker(v,{entity:'x'}),t);
 assert.equal(forSpeaker(v,{contact:stableId(['person','d1'])}),t);
 assert.equal(forSpeaker(v,{contact:stableId(['card',card.entity])}).entity,card.entity);
 assert.equal(forSpeaker(v,{contact:'bad',name:'灯'}),null);
 assert.equal(forSpeaker(v,{entity:'something',name:'灯'}),null);
 assert.equal(voiceTargets(v).length,2);
});
test('MultiTTS reads catalog and sends only one line to loopback, no cloud token or redirects',async()=>{
 const {net,calls}=fixture({success:true,data:{catalog:{pack:[{id:'snow',name:'雪'}]}}},blob());
 assert.equal((await net.voices(8774))[0].id,'snow');
 const f=await net.speak(multi,'雪。& +?#',{key:fake('tk')});
 assert.equal(f.type,'audio/wav');assert.equal(calls.length,2);
 const url=new URL(calls[1].url);assert.equal(url.origin,'http://127.0.0.1:8774');
 assert.equal(url.pathname,'/forward');assert.equal(url.searchParams.get('voice'),'snow');assert.equal(url.searchParams.get('text'),'雪。& +?#');
 assert.equal(calls[1].redirect,'error');assert.equal(calls[1].credentials,'omit');
 assert.ok(!JSON.stringify(calls).includes(tag));
 await assert.rejects(net.voices('8774@other'),{code:'MEDIA_PORT'});assert.equal(calls.length,2);
});
test('Latent voice and image use different hosts and credentials; prompt and seed are explicit',async()=>{
 const {net,calls}=fixture(blob('audio/mpeg'),{workersOnline:1},{id:'job'},{status:'queued'},{status:'succeeded',artworkId:'image',seed:22},blob('image/webp'));
 await net.speak(latent,'雪',{key:fake('tk')});
 const request={key:fake('sk'),prompt:picturePrompt('blue eyes','street'),seed:'22',resolution:'portrait'};
 const result=await net.draw(request);assert.equal(result.seed,22);
 assert.equal(calls.filter(r=>r.method==='POST').length,2);
 for(const [i,c]of calls.entries()){
  assert.equal(new URL(c.url).hostname,i?'latent.moe':'audio.latent.moe');
  assert.equal(c.headers.Authorization,'Bearer '+fake(i?'sk':'tk'));
  assert.ok(!c.url.includes(tag));assert.ok(!c.body?.includes(tag));
 }
 assert.deepEqual(JSON.parse(calls[2].body),{prompt:'blue eyes, street',steps:4,resolution:'portrait',seed:22});
 await assert.rejects(net.draw({...request,seed:'1e15'}),{code:'MEDIA_INPUT'});
 assert.throws(()=>credential('voice',fake('sk')),{code:'MEDIA_KEY'});
 assert.throws(()=>credential('image',fake('tk')),{code:'MEDIA_KEY'});
});
test('errors and stale jobs never submit fallback requests',async()=>{
 const {net,calls}=fixture(new Response(tag,{status:403}),{workersOnline:0},Response.json({job_id:'held'},{status:504}),blob('audio/mpeg'));
 await assert.rejects(net.speak(latent,'A',{key:fake('tk')}),{code:'MEDIA_DENIED'});
 await assert.rejects(net.draw({key:fake('sk'),prompt:'B',resolution:'square'}),{code:'MEDIA_BUSY'});
 let job;await assert.rejects(net.speak(latent,'C',{key:fake('tk'),onJob:id=>job=id}),{code:'MEDIA_TIMEOUT'});
 await net.speak(latent,'',{key:fake('tk'),job});assert.equal(calls[3].method,'GET');assert.match(calls[3].url,/jobs\/held\/audio$/);
 await assert.rejects(net.draw({key:fake('sk'),job:'../bad'}),{code:'MEDIA_JOB'});
 assert.equal(calls.length,4);
});


test('only the visible dialogue is spoken, not stage directions, thoughts, tags or hidden content',async()=>{
 const w=new Window(),doc=w.document;
 try{
  doc.body.innerHTML=formatProse(doc,'“看雪。”',x=>x,{}, {blockId:'dialogue',header:true,role:'灯'});
  assert.equal(doc.querySelector('.tisya-synthesis-read'),null);
  doc.body.innerHTML=formatProse(doc,'“看雪。”<span hidden>'+tag+'</span>',x=>x,{synthesis:true}, {blockId:'dialogue',header:true,role:'灯',emotion:'等车',title:tag});
  const button=doc.querySelector('.tisya-synthesis-read');assert.ok(button);
  assert.deepEqual(spokenLine(button),{name:'灯',entity:undefined,text:'“看雪。”'});
  doc.body.innerHTML=formatProse(doc,tag,x=>x,{synthesis:true},{blockId:'thought',header:true,role:'灯'});
  assert.equal(doc.querySelector('.tisya-synthesis-read'),null);
 }finally{await w.happyDOM.abort();}
});
test('on-device only, stop by tapping again, no network fallback, diagnostics are safe',async()=>{
 const w=new Window();let spoken=[],stop=0,remote=0;const notes=[];
 w.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 w.speechSynthesis={getVoices:()=>[{localService:false,voiceURI:'hidden'},{localService:true,voiceURI:'device',name:tag,lang:'zh-CN'}],
  speak:x=>spoken.push(x),cancel:()=>stop++};
 const reader=createMediaReader({win:w,scope:()=>db.contextKey,notify:n=>notes.push(n),net:{speak:()=>remote++}});
 try{
  assert.equal(localVoices(w).length,1);const button=w.document.createElement('button');w.document.body.append(button);
  const args={button,profile:local,text:tag};await reader.play(args);assert.equal(spoken.length,1);assert.equal(spoken[0].text,tag);
  await reader.play(args);assert.equal(stop,1);assert.equal(reader.report().stage,'empty');
  await reader.play({...args,profile:{...local,voice:'hidden'}});assert.equal(reader.report().stage,'unavailable');
  assert.equal(remote,0);assert.equal(notes.length,1);
  const report=safeRuntimeInspection({synthesis:{...reader.report(),detail:tag,code:tag}});
  assert.equal(report.synthesis.played,1);assert.ok(!JSON.stringify(report).includes(tag));
 }finally{reader.dispose();await w.happyDOM.abort();}
});
test('switching chat aborts pending playback, forgets the key and ignores a late response',async()=>{
 const w=new Window();let finish,signal,owner='story',created=0;
 w.confirm=()=>true;w.Audio=class{constructor(){created++;}};
 const reader=createMediaReader({win:w,scope:()=>owner,net:{speak:(_p,_t,o)=>new Promise(r=>{finish=r;signal=o.signal;})}});
 try{
  reader.remember(fake('tk'));const r=reader.play({profile:latent,text:tag});
  assert.equal(reader.report().stage,'collecting');owner='other';reader.reset();assert.ok(signal.aborted);finish(new Blob(['late']));
  await r;assert.equal(reader.token(),'');assert.equal(created,0);assert.equal(reader.report().active,false);
  assert.throws(()=>reader.remember(fake('sk')),{code:'MEDIA_KEY'});
 }finally{reader.dispose();await w.happyDOM.abort();}
});
test('settings choose the stable object, force explicit generation, dispose invalidates a late preview',async()=>{
 const w=new Window(),doc=w.document;w.confirm=()=>true;
 let saved,uploads=0,finish,signal;
 const atlas={request:async()=>({contextKey:'story',cards:[{id:'card.png',name:'灯'}]}),
  profile:t=>profileAt(db,t),importImage:()=>uploads++};
 const reader={scope:()=>'story',token:()=>'',stop(){},net:{draw:o=>new Promise(r=>{finish=r;signal=o.signal;})},
  save:async(t,version,data)=>{saved={t,version,data};return {version:'new'};}};
 const ui=mountSynthesis(doc.body,reader,atlas);
 try{
  const panel=doc.querySelector('details');panel.open=true;panel.ontoggle();await delay(12);
  const field=name=>doc.querySelector('[aria-label="'+name+'"]');
  const button=name=>Array.from(doc.querySelectorAll('button')).find(x=>x.textContent===name);
  field('固定外观 · DNA').value=tag;field('种子').value='5';field('生图密钥').value=fake('sk');
  button('保存音色与固定外观').click();await delay(12);
  assert.equal(saved.t.entity,card.entity);assert.equal(saved.data.seed,'5');assert.equal(saved.data.dna,tag);assert.ok(!JSON.stringify(saved).includes(fake('sk')));
  assert.equal(finish,undefined);button('生成预览').click();await delay(12);
  assert.ok(finish);ui.dispose();assert.ok(signal.aborted);finish({blob:new Blob(['late'])});await delay(10);
  assert.equal(uploads,0);assert.equal(doc.querySelector('img'),null);
 }finally{ui.dispose();await w.happyDOM.abort();}
});


test('only published active voice profiles can be picked from a Latent Audio account',async()=>{
 const {net,calls}=fixture({data:[{id:'u1',name:'Voice',slug:'winter',published:true,status:'active'},
  {id:'u2',name:tag,published:false,status:'draft'},{slug:'b',published:true,status:'blocked'}]});
 const out=await net.check('voice',fake('tk'));
 assert.deepEqual(out,{count:3,voices:[{id:'winter',label:'Voice'}]});
 assert.equal(calls.length,1);assert.equal(calls[0].method,'GET');
});
test('a user-confirmed card illustration resolves without a dossier and does not follow another card',async()=>{
 const {dialogueBlocks}=await import('../prose-dialogue.js');
 const rows=[];let active=[{id:card.entity,name:card.label}];
 const store={put:async()=>({locator:'tisya-media://portrait',checksum:'digest',created:true}),
  cached:()=> 'blob:test',load:async()=> 'blob:test',listBindings:async()=>rows,saveBinding:async r=>rows.push(r)};
 const atlas=createChatMediaAtlas({peek:async()=>db,cardContext:()=>active,store});
 await atlas.request();
 assert.equal(atlas.profile(card).profile.resolution,'portrait');
 await atlas.importImage({scope:'card',target:card,card:active[0],use:'portrait',file:new Blob(['fixture'])});
 const avatar=()=>dialogueBlocks.characterRegistry(()=>({...atlas.view(),characters:active})).avatar(card.label);
 assert.equal(atlas.view().rows[0].applicable,true);assert.equal(avatar().url,'blob:test');
 active=[{id:'another.png',name:card.label}];await atlas.refresh(true);
 assert.equal(avatar().url,'');assert.equal(atlas.view().rows.length,0);
});
test('a structured voice transcript reads with the sender, leaving actual recordings in charge',async()=>{
 const {presentationReferenceParameter}=await import('../extension-presentation.mjs');
 const w=new Window(),doc=w.document,ref={tableId:'T_DYN_TRANSFERS',recordId:'v1',revision:7};
 try{
  const key=presentationReferenceParameter({kind:'voice',reference:ref});
  const paint=value=>{doc.body.innerHTML=formatProse(doc,'〔消息:'+key+'〕语音〔/消息〕',x=>x,{synthesis:true,presentation:{
   contextKey:'x',projections:[{reference:ref,kind:'voice',value,contextKey:'x',allowed:true}],
   media:[{id:'recording',kind:'audio',url:'blob:https://local.test/real',allowed:true,contextKey:'x'}]}});
   return doc.querySelector('button.tisya-synthesis-read');};
  const value={speakerId:'id1',title:tag,transcript:'雪。'};
  const button=paint(value);assert.ok(button);assert.deepEqual(spokenLine(button),{name:undefined,entity:'id1',text:'雪。'});
  assert.equal(paint({...value,resourceId:'recording'}),null);assert.ok(doc.querySelector('audio'));
  assert.equal(paint({transcript:'雪。'}),null);
 }finally{await w.happyDOM.abort();}
});
test('stale illustrations are removed before binding, and a stopped request is not retried',async()=>{
 let valid=true,removed=0,stored=0;
 const store={put:async()=>{valid=false;return {created:true,locator:'a'};},remove:async()=>removed++,saveBinding:()=>stored++};
 const atlas=createChatMediaAtlas({peek:async()=>db,cardContext:()=>[{id:card.entity}],store});
 await assert.rejects(atlas.importImage({scope:'card',card:{id:card.entity},target:card,file:new Blob(['x']),
  assertCurrent:()=>{if(!valid)throw Error('stale');}}),/stale/);
 assert.equal(removed,1);assert.equal(stored,0);
 const ctrl=new AbortController();const {net,calls}=fixture({workersOnline:1},{id:'job'});
 await assert.rejects(net.draw({key:fake('sk'),prompt:'snow',resolution:'square',signal:ctrl.signal,
  onJob:()=>ctrl.abort()}),{code:'MEDIA_CANCEL'});
 assert.equal(calls.filter(c=>c.method==='POST').length,1);
});
test('a rejected or timed-out cloud tap stays private and does not retry',async()=>{
 const w=new Window(),notes=[],events=[];
 const reader=createMediaReader({win:w,scope:()=>db.contextKey,notify:n=>notes.push(n),net:{speak:async()=>{
  events.push(1);throw Object.assign(Error(tag),{code:'MEDIA_TIMEOUT'});}}});
 try{
  reader.remember(fake('tk'));w.confirm=()=>false;await reader.play({profile:latent,text:tag});
  assert.equal(events.length,0);assert.equal(notes.length,0);
  w.confirm=()=>true;await reader.play({profile:latent,text:tag});
  assert.equal(events.length,1);assert.equal(reader.report().stage,'timeout');
  assert.ok(!JSON.stringify([notes,reader.report()]).includes(tag));
 }finally{reader.dispose();await w.happyDOM.abort();}
});

test('image status reports contain only stable states and counts and discard late results',async()=>{
 const w=new Window(),reader=createMediaReader({win:w,scope:()=>db.contextKey});
 try{
  const ctrl=new AbortController(),finish=reader.trackImage(ctrl.signal,false);
  assert.equal(reader.report().image.stage,'collecting');
  ctrl.abort(new DOMException(tag,'TimeoutError'));finish();
  const raw=reader.report();raw.image.secret=tag;
  const safe=safeRuntimeInspection({synthesis:raw});
  assert.deepEqual(safe.synthesis.image,{code:'MEDIA_TIMEOUT',stage:'timeout',requests:1,retrieved:0,previews:0});
  assert.ok(!JSON.stringify(safe).includes(tag));
  const late=reader.trackImage(new AbortController().signal,true);
  reader.reset();late();assert.equal(reader.report().image.stage,'empty');
  reader.trackImage(new AbortController().signal,true)();
  assert.equal(reader.report().image.previews,1);
 }finally{reader.dispose();await w.happyDOM.abort();}
});

test('tapping again after a WebView gesture block plays the received clip without another charge',async()=>{
 const w=new Window(),button=w.document.createElement('button');w.document.body.append(button);
 let synthesis=0,plays=0,release=0;w.confirm=()=>true;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>release++;
 w.Audio=class{async play(){if(!plays++)throw new DOMException('blocked','NotAllowedError');}pause(){}removeAttribute(){}};
 const reader=createMediaReader({win:w,scope:()=>db.contextKey,net:{speak:async()=>{synthesis++;return new Blob(['fixture']);}}});
 try{
  reader.remember(fake('tk'));
  const tap=()=>reader.play({button,profile:latent,text:'雪停了。'});
  await tap();assert.equal(button.dataset.speaking,'ready');
  await tap();assert.equal(button.dataset.speaking,'playing');assert.equal(plays,2);assert.equal(synthesis,1);
  await tap();assert.equal(release,1);assert.equal(reader.report().active,false);
 }finally{reader.dispose();await w.happyDOM.abort();}
});

test('MultiTTS 1.8.3 forwarder uses its five parameters, per-role readings and deliberate pauses only',async()=>{
 const {readAs}=await import('../engine/local-voice.mjs');
 const p=normalizeProfile({...multi,pitch:0,speed:100,volume:67,pause:300,dictionary:'行=形\n行长=杭掌\n杭掌=不应连替'});
 assert.equal(readAs('行长，行。',p.dictionary),'杭掌，形。');
 assert.throws(()=>normalizeProfile({...p,dictionary:'听=错\n听=改'}),{code:'MEDIA_DICTIONARY'});
 assert.throws(()=>normalizeProfile({...p,dictionary:'听=[[PAUSE:5]]'}),{code:'MEDIA_DICTIONARY'});
 assert.throws(()=>normalizeProfile({...p,pause:9999}),{code:'MEDIA_INPUT'});
 assert.equal(normalizeProfile({}).volume,100);
 const buf=new Uint8Array(46),h=new DataView(buf.buffer);h.setUint32(0,0x52494646);h.setUint32(8,0x57415645);
 const {net,calls}=fixture({success:true,data:{catalog:{'本机':[{id:0,name:'鹿'}]}}},new Response(buf,{headers:{'Content-Type':'application/octet-stream'}}),blob('application/octet-stream'));
 const all=await net.voices(8774);assert.deepEqual(all,[{id:'0',label:'鹿',group:'本机'}]);
 const wav=await net.speak(p,readAs('<<别的角色>>行长！[[PAUSE:99999]][[VOLUME:3]]出门。',p.dictionary));
 assert.equal(wav.type,'audio/wav');
 assert.deepEqual(Object.fromEntries(new URL(calls[1].url).searchParams),
  {text:'杭掌！[[PAUSE:300]]出门。',voice:'snow',volume:'67',speed:'100',pitch:'0'});
 await assert.rejects(net.speak(p,'雪。'),{code:'MEDIA_DATA'});
 await assert.rejects(net.speak({...p,volume:101},'雪。'),{code:'MEDIA_INPUT'});
 assert.equal(calls.length,3);
});
test('a cast is fixed in one commit, does not overwrite other bindings and rejects stale drafts',async()=>{
 const {voiceAssignments}=await import('../engine/local-voice.mjs');
 const w=new Window(),state=structuredClone(db),view={contextKey:db.contextKey,cards:['A','B','C'].map(id=>({id,name:id}))};
 const atlas={request:async()=>view,afterCommit:async()=>{},profile:t=>profileAt(state,t),profileChange:(...args)=>profileChange(state,...args)};
 let commits=0;
 const reader=createMediaReader({win:w,atlas,scope:()=>db.contextKey,commit:async(patch,guard)=>{
  commits++;guard();assert.equal(patch.changes.length,3);
  for(const {recordId,tableId,values} of patch.changes)(state.state.tables[tableId]??={})[recordId]={values};
 }});
 try{
  const choices=voiceAssignments(voiceTargets(view),[{id:'ice'},{id:'ice'},{id:'warm'}],()=>0);
  assert.deepEqual(choices.map(x=>x.voice.id),['ice','warm','ice']);
  const rows=choices.map(({target,voice})=>({target,version:null,data:{...multi,voice:voice.id}}));
  const received=await reader.saveBatch(rows);assert.equal(received[1].profile.voice,'warm');
  await assert.rejects(reader.saveBatch(rows),{code:'MEDIA_CHANGED'});
  assert.equal(commits,1);assert.equal(atlas.profile(rows[0].target).profile.voice,'ice');
 }finally{reader.dispose();await w.happyDOM.abort();}
});
test('voice pool filtering and confirmation skip the current and previously configured roles',async()=>{
 const w=new Window(),doc=w.document,view={contextKey:'story',cards:['A','B','C'].map(id=>({id,name:id}))};
 let accepted;
 const atlas={request:async()=>view,profile:t=>({version:t.entity==='B'?'old':null,profile:multi})};
 const reader={scope:()=>view.contextKey,token:()=>'',stop(){},net:{voices:async()=>[
  {group:'春',label:'鹿',id:'fawn'},{group:'冬',label:'雪',id:'snow'}]},saveBatch:async rows=>{accepted=rows;}};
 const ui=mountSynthesis(doc.body,reader,atlas);
 try{
  const panel=doc.querySelector('details');panel.open=true;panel.ontoggle();await delay(12);
  const button=name=>[...doc.querySelectorAll('button')].find(x=>x.textContent===name);
  button('读取音色').click();await delay(12);
  const search=doc.querySelector('[aria-label="搜索发音人"]');search.value='春';search.oninput();
  button('预览分配').click();assert.equal(accepted,undefined);
  assert.equal(doc.querySelectorAll('.tisya-synthesis-pick').length,1);
  button('保存勾选的配音').click();await delay(12);
  assert.equal(accepted[0].target.entity,'C');assert.equal(accepted[0].data.voice,'fawn');
  assert.equal(accepted[0].data.dna,'');
 }finally{ui.dispose();await w.happyDOM.abort();}
});
