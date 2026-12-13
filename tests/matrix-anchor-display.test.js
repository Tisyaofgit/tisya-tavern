import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';
import {Window} from 'happy-dom';
import {anchorDisplaySource,anchorDisplayDiagnostic} from '../engine/anchor-display.mjs';
import {baseline} from '../engine/config.mjs';
import {configureTags,tagRevision} from '../engine/tags.mjs';
import {parseReply} from '../engine/reply.mjs';
import {readMatrixPublic} from '../engine/display.mjs';
import {inspectMessage,prepareReaderMessage,startReaderCache} from '../reader.js';
import {readReplyDetails} from '../reply-details.js';
import {replyFormatRevision,readPublicReplyEnvelope} from '../reply-formats.js';
import {runReplyDisplay} from '../reply-protocol.js';
import {createMessageCache,messageCacheOwner} from '../message-cache.js';
import {mountMessageAppearance} from '../message-ui.js';
import {DISPLAY_DEFAULTS} from '../display-settings.js';

const registry=baseline.prompts.find(p=>p.identifier==='tisya_registry').content;
const examples=registry.match(/<anchor phase="before">([\s\S]+?)<\/anchor>/)[1].trim().split('\n').slice(0,6);
const after=registry.match(/<anchor phase="after">([\s\S]+?)<\/anchor>/)[1].trim().split('\n')[1];
function sample({joined=false,self=false,before=examples}={}){
 const lines=xs=>xs.join(joined?'':'\n');
 const body=lines(Array.from({length:26},(_,i)=>(i+1)+' '+(i===0?'**图书馆**':i===25?'雨停了。':'窗外在下雨。')));
 return '<reply><task>PRIVATE_TASK</task><anchor phase="before">'+lines([...before,'人物|借书人','输入评价|@rendering{emotion.憋笑}|保留评价'])+'</anchor>'+
  '<title>借书|清晨|图书馆|港口</title><body min="2000" max="5000" unit="字">'+body+'</body>'+
  '<anchor phase="after">'+lines(['余波|窗台还湿着','与用户互动|@rendering{emotion.好奇}|保留互动'])+'</anchor>'+
  '<extra><cells>【人物原点档案／甲】\n98：PRIVATE_CELL | P2..P6、P9..P25</cells>'+(self?'<vars/>':'<vars></vars>')+
  '</extra><archive>PRIVATE_ARCHIVE</archive>'+(self?'<proposals/>':'<proposals></proposals>')+
  '<actions min="4" max="6">'+lines(['看书|翻开书|阅读','放下|放下书|等待','起身|站起来|离开','归还|交回书|登记'])+'</actions></reply>';
}

test('copied registry examples are display-only omissions with both paired and self-closing empty slots',()=>{
 for(const self of [false,true]){
  const raw=sample({self}),saved=raw,clean=sample({self,before:[]});
  assert.throws(()=>parseReply(raw,'strict'),{code:'TISHA_OUTPUT_XML_TAG'});
  assert.equal(parseReply(clean,'valid').fragments.length,26);
  const inspection=inspectMessage(raw),view=readPublicReplyEnvelope(raw),rendered=runReplyDisplay({source:raw});
  assert.equal(inspection.body.paragraphs.value.length,26);
  assert.equal(view.v3.actions.length,4);
  assert.deepEqual(view,readMatrixPublic(clean));
  assert.deepEqual(readReplyDetails(raw),readReplyDetails(clean));
  assert.match(JSON.stringify(readReplyDetails(raw)),/保留评价/);
  assert.match(rendered.body,/雨停了/);
  assert.doesNotMatch(JSON.stringify([view,rendered,inspection]),/PRIVATE_|契约者点的这味菜/);
  const diagnostic=anchorDisplayDiagnostic(inspection);
  assert.deepEqual(diagnostic,{status:'available',code:'TISYA_DISPLAY_ANCHOR_TEMPLATE_SKIPPED',skipped:6,bodyAvailable:true,actionsMalformed:false});
  assert.equal(raw,saved);assert.equal(anchorDisplaySource(anchorDisplaySource(raw)),anchorDisplaySource(raw));
  assert.throws(()=>parseReply(raw,'strict-again'),{code:'TISHA_OUTPUT_XML_TAG'});
 }
});

test('a flattened message still displays the last paragraph without turning joined options into one action',()=>{
 const raw=sample({joined:true});
 for(const source of [raw,'<start></start>'+raw]){
  const inspection=inspectMessage(source),view=readPublicReplyEnvelope(source);
  assert.equal(inspection.actions.error,'TISYA_V3_REPLY_ACTION');
  assert.equal(anchorDisplayDiagnostic(inspection).actionsMalformed,true);
  assert.equal(inspection.body.paragraphs.value.length,1);
  assert.deepEqual(view.v3.actions,[]);assert.equal(view.v3.actionError,inspection.actions.error);
  assert.match(view.blocks.body,/雨停了。/);assert.match(runReplyDisplay({source}).body,/图书馆/);
 }
});

test('aliases and copied after rows work while data, code, other phases and unknown markup stay strict',()=>{
 const raw=sample().replace('余波|窗台还湿着',after+'\n余波|窗台还湿着');
 assert.equal(inspectMessage(raw).anchorTemplatesSkipped,7);
 assert.match(JSON.stringify(readReplyDetails(raw)),/窗台还湿着/);
 configureTags({reply:'packet',anchor:'note.'});
 try{
  const aliased=raw.replaceAll('reply>','packet>').replaceAll('<anchor ','<note. ').replaceAll('</anchor>','</note.>');
  assert.equal(inspectMessage(aliased).anchorTemplatesSkipped,7);
  assert.match(runReplyDisplay({source:aliased}).body,/雨停了/);
 }finally{configureTags({});}
 for(const token of [after,'情节|<普通内容>','情节|<script>bad()</script>',examples[0]+'还有别的内容']){
  const source=sample({before:[token]});
  assert.equal(anchorDisplaySource(source),source);assert(inspectMessage(source).body.error);
 }
 const pure=sample({before:[]});
 for(const source of [pure.replace('PRIVATE_CELL',examples[0]),pure.replace('PRIVATE_TASK','<![CDATA['+examples[0]+']]>'),pure.replace('**图书馆**','\x60'+examples[0]+'\x60')])assert.equal(anchorDisplaySource(source),source);
 for(const source of [raw.replace('</reply>',''),raw+raw,raw.replace('</extra>','<vars/></extra>'),raw.replace('<vars></vars>','<vars><vars>hidden</vars></vars>')])assert.throws(()=>runReplyDisplay({source}));
});

test('stale XML errors are refreshed on the same saved message and the actual message widget mounts',async()=>{
 const w=new Window(),d=w.document;
 Object.defineProperty(w,'indexedDB',{value:new IDBFactory()});Object.defineProperty(w,'crypto',{value:webcrypto});
 const message={mes:sample({joined:true}),name:'中性样本',send_date:'test'},saved=JSON.stringify(message);
 const identity={scope:'test',owner:messageCacheOwner(message),source:message.mes};
 const old=createMessageCache(w,{version:'reader-six-w54.1'}),variant='tisya-matrix-v6-action-labels:'+tagRevision()+':'+replyFormatRevision()+':'+JSON.stringify({showPsychology:false,playerName:null});
 await old.prepare({...identity,variant},()=>({structured:true,body:{error:'TISHA_OUTPUT_XML_TAG'}}));await old.saveView(identity,{folds:{task:true}});await old.dispose();
 const cache=startReaderCache(w);
 w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
 d.body.className='tisya-active';d.body.innerHTML='<div id="chat"><div class="mes" mesid="0"><div class="mes_block"><div class="mes_text">PRIVATE_NATIVE</div></div></div></div>';
 const errors=[],ui=mountMessageAppearance(d,{getMessage:()=>message,getNativeDisplay:source=>runReplyDisplay({source}),formatBody:s=>s,formatPreparedBody:s=>s,getMotion:()=>false,getDisplay:()=>DISPLAY_DEFAULTS,onError:e=>errors.push(e.message)});
 try{
  const result=await prepareReaderMessage(identity);
  assert.equal(result.inspection.body.error,undefined);assert.equal(result.viewState.folds.task,true);
  ui.sync(d.querySelector('.mes'));await new Promise(resolve=>setTimeout(resolve,30));
  const root=d.querySelector('.tisya-message-visual').shadowRoot;
  assert.match(root.querySelector('.story').textContent,/雨停了/);
  assert.doesNotMatch(root.textContent,/PRIVATE_|契约者点的这味菜/);
  assert.equal(JSON.stringify(message),saved);assert.deepEqual(errors,[]);
 }finally{ui.dispose();await cache.dispose();await w.happyDOM.abort();}
});
