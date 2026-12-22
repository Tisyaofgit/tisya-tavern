import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {renderWorldlineConfiguration} from '../engine/worldline-ui.mjs';
import {renderMediaSourceManager} from '../engine/media-manager-ui.mjs';
import {defaultWorldlineConfig,normalizeWorldlineConfig} from '../engine/worldline-config.mjs';
import {mountJourneyStatus} from '../engine/journey-status.mjs';

function fixture(){
 const document=new Window().document,body=document.createElement('div');document.body.append(body);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const field=(label,control)=>{const n=el('label',label);n.append(control);return n;};
 const input=(value,onchange,{options=null}={})=>{const n=el(options?'select':'input');if(options)for(const value of options){const o=el('option',value);o.value=value;n.append(o);}n.value=value;n.oninput=()=>onchange(n.value);return n;};
 const button=(label,fn)=>{const n=el('button',label);n.type='button';n.onclick=async()=>{try{await fn();}catch(error){throw error;}};return n;};
 return {document,body,el,field,input,button};
}
const atlas={view:()=>({targets:[{entity:'user',label:'用户',group:'人物'},{entity:'npc',label:'关注角色',group:'人物'}],cards:[]}),listConditions:async()=>({rules:[],cells:[]})};

test('world configuration UI edits NPC focus and world status profile through one saved draft',async()=>{
 const f=fixture(),calls=[];let config=defaultWorldlineConfig();const service={read:async()=>config,save:async next=>{calls.push(next);config=next;return next;}};let created=null;
 const view=renderWorldlineConfiguration(f.document,f.body,{service,mediaAtlas:atlas,onCreateUser:value=>{created=value;}});await view.ready;
 const interaction=f.body.querySelector('select[aria-label="当前互动对象（可为 NPC）"]');interaction.value='npc';interaction.dispatchEvent(new f.document.defaultView.Event('change'));assert(view.isDirty());
 const before=interaction.value;const profileField=f.body.querySelector('.worldline-json-field');profileField.value=JSON.stringify([{id:'age',label:'关注对象年龄',source:'interaction',field:'age',type:'number'}]);profileField.dispatchEvent(new f.document.defaultView.Event('input'));await view.prepareSave();assert.equal(calls[0].status_profile.sections[0].fields[0].source,'interaction');assert.equal(calls.length,1);assert.equal(calls[0].interaction_target_ref,before);assert.equal(calls[0].user_ref,'');assert.equal(view.isDirty(),false);view.dispose();
});

test('world status renderer shows custom NPC fields and progress with escaped text',()=>{
 const f=fixture(),host=f.document.createElement('div');f.body.append(host);const view=mountJourneyStatus(f.document,host);view.update({empty:false,sections:[{id:'npc',title:'关注角色',layout:'cards',fields:[{id:'name',label:'名称',value:'<角色>',type:'text'},{id:'progress',label:'进度',value:35,type:'progress',min:0,max:100}]}]});
 assert.equal(host.querySelector('.js-value').textContent,'<角色>');assert.equal(host.querySelector('progress').value,35);assert.equal(host.querySelectorAll('script').length,0);view.dispose();
});

test('local audio and Git images share the pending media batch and cache remains separate',async()=>{
 const f=fixture(),calls=[];const file=new Blob(['audio'],{type:'audio/mpeg'});
 const mediaAtlas={...atlas,audioCatalog:()=>[],importAudio:async input=>{calls.push(['audio',input]);},importRemoteImage:async input=>{calls.push(['image',input]);}};
 const cache={report:async()=>({files:0,bytes:0,pending:0}),clear:async()=>({}),download:async asset=>{calls.push(['download',asset]);}},audio={unlock:async()=>{},play:async()=>{},stop(){},settings:()=>({bgmVolume:.5,ambVolume:.3,sfxVolume:.4}),state:()=>({playing:false}),resume:async()=>{},seek:async()=>{},position:()=>({current:0,duration:0}),subscribe:()=>()=>{},setVolume(){}};
 const view=renderMediaSourceManager(f.document,f.body,{mediaAtlas,cache,audio,button:f.button,field:f.field,input:f.input,el:f.el});
 f.body.querySelector('[aria-label="绑定角色"]').value='npc';
 const fileInput=f.body.querySelector('input[aria-label="本地音频文件"]');Object.defineProperty(fileInput,'files',{value:[file]});const add=[...f.body.querySelectorAll('button')].find(x=>x.textContent==='加入本地音频');assert.ok(add,[...f.body.querySelectorAll('button')].map(x=>x.textContent).join('|'));await add.onclick();assert(view.isDirty());await view.prepareSave();assert.equal(calls[0][0],'audio');assert.equal(calls[0][1].file,file);assert.equal(calls[0][1].target.entity,'npc');assert.equal(view.isDirty(),false);view.dispose();
});

test('worldline identity keeps the original chat key and a rejected change remains a draft',async t=>{
 const f=fixture(),base=defaultWorldlineConfig();let changedChat=true,saves=0;
 const service={readSnapshot:async()=>({config:base,contextKey:'chat-before'}),save:async(next,{contextKey})=>{
  assert.equal(contextKey,'chat-before');assert.equal(next.user_ref,'user');assert.equal(next.interaction_target_ref,'npc');
  if(changedChat)throw Error('世界配置所属会话已切换');
  saves++;return {...next,revision:next.revision+1};
 }};
 const view=renderWorldlineConfiguration(f.document,f.body,{service,mediaAtlas:atlas});
 t.after(()=>{view.dispose();return f.document.defaultView.happyDOM.abort();});await view.ready;
 for(const [label,id]of [['当前用户实体（身份）','user'],['当前互动对象（可为 NPC）','npc']]){
  const select=f.body.querySelector('select[aria-label="'+label+'"]');select.value=id;select.onchange();
 }
 await assert.rejects(view.prepareSave(),/会话已切换/);assert.equal(saves,0);assert.equal(view.isDirty(),true);
 changedChat=false;const result=await view.prepareSave();assert.equal(saves,1);assert.equal(result.revision,base.revision+1);assert.equal(view.isDirty(),false);
});
