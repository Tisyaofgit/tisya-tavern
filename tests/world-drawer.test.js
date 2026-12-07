import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';

function fixture(detail=null){
 const document=new Window().document,calls=[],workspace={report:()=>({packages:1,resources:2,panels:1,blocks:8}),registries:{mediaUses:{register:(...args)=>calls.push(['use',...args])}}},worldline={read:async()=>({worldline_ref:'world.test',user_ref:'user',interaction_target_ref:'npc'}),save:async next=>{calls.push(['worldline',next]);return next;}},mediaAtlas={view:()=>({targets:[{entity:'npc',label:'角色A',group:'人物',table:'T_CHAR_DOSSIER',origin_record_id:'dossier',life_stage:'青年'}],rows:[{id:'media-1',display_variant:'图片',target:{label:'角色A'}}]}),avatar:()=>({url:'blob:avatar'}),audioCatalog:()=>[],importAsset:async input=>calls.push(['upload',input]),remove:async id=>calls.push(['remove',id])},audio={settings:()=>({bgmVolume:.5,ambVolume:.3,sfxVolume:.4}),state:()=>({playing:false}),setVolume:(...args)=>calls.push(['volume',...args]),stop(){},resume(){}},effects={play:(...args)=>calls.push(['effect',...args])};
 const drawer=mountWorldDrawer(document,{workspace,worldline,mediaAtlas,audio,effects,readAtlasDetail:detail?async()=>detail:null,getMotion:()=>true,setMotion:value=>calls.push(['motion',value])});return {document,drawer,calls};
}
const button=(document,label)=>[...document.querySelectorAll('button')].find(x=>x.textContent===label);

test('world drawer unifies overview, atlas cards, manual resources, audio and effects',async()=>{
 const f=fixture();await f.drawer.open();assert.match(f.document.body.textContent,/world.test/);assert.match(f.document.body.textContent,/1 个包/);
 await f.drawer.open('atlas');assert.equal(f.document.querySelector('.world-hero img').src,'blob:avatar');assert.match(f.document.body.textContent,/角色A/);
 await f.drawer.open('resources');const file=f.document.querySelector('input[type=file]');Object.defineProperty(file,'files',{value:[new Blob(['audio'],{type:'audio/mpeg'})]});await button(f.document,'上传所选资源').onclick();assert.equal(f.calls.find(x=>x[0]==='upload')[1].kind,undefined);const id=f.document.querySelector('input[placeholder="用途 ID，例如 battle-cutin"]');id.value='battle-cutin';const label=f.document.querySelector('input[placeholder="显示名称"]');label.value='战斗切入';await button(f.document,'登记用途').onclick();assert.equal(f.calls.find(x=>x[0]==='use')[1],'battle-cutin');
 await f.drawer.open('audio');const volume=f.document.querySelector('input[aria-label="音乐"]');volume.value='70';volume.oninput();assert.deepEqual(f.calls.find(x=>x[0]==='volume'),['volume','bgm',.7]);
 await f.drawer.open('effects');await button(f.document,'预览 淡入').onclick();assert.equal(f.calls.find(x=>x[0]==='effect')[1],'淡入');f.drawer.dispose();
});

test('world drawer expands a game dossier and changes NPC focus without replacing the protagonist',async()=>{
 const detail={kind:'人物',record:{id:'T_CHAR_DOSSIER#dossier',rev:7,values:{名称:'角色A',描述:'合成摘要'}},sections:[{name:'性格',value:'冷静'}],related:[],history:[{}]},f=fixture(detail);await f.drawer.open('atlas');await button(f.document,'展开人设卡').onclick();assert.match(f.document.body.textContent,/合成摘要/);assert.match(f.document.body.textContent,/冷静/);assert.match(f.document.body.textContent,/1 条可见字段历史/);
 await f.drawer.open();const select=f.document.querySelector('select[aria-label="当前互动 NPC"]');select.value='';await select.onchange();assert.equal(f.calls.find(row=>row[0]==='worldline')[1].user_ref,'user');assert.equal(f.calls.find(row=>row[0]==='worldline')[1].interaction_target_ref,'');f.drawer.dispose();
});
