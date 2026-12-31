/* Synthetic, in memory. Based on tests/worldline-theater-characters.test.js and tests/world-drawer.test.js. */
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountWorldDrawer} from '../../engine/world-drawer.mjs';
import {createWorldlineConfigService,WORLDLINE_RECORD,WORLDLINE_TABLE,defaultWorldlineConfig,worldlineValues} from '../../engine/worldline-config.mjs';

async function verify(saveFirst){
 const window=new Window(), {document}=window, $=q=>document.querySelector(q);
 const target={entity:'away',label:'合成乙',table:'T_CHAR_DOSSIER'};
 const initial={...defaultWorldlineConfig(),user_ref:'player'};
 const data={contextKey:'synthetic-world',revision:1,state:{tables:{
  [WORLDLINE_TABLE]:{[WORLDLINE_RECORD]:{values:worldlineValues(initial)}},
  T_SYS_ENTITIES:{player:{values:{name:'合成甲'}},away:{values:{name:target.label}}}
 }}};
 let commits=0,prompts=0;
 const worldline=createWorldlineConfigService({
  read:async()=>structuredClone(data),
  commit:async({expectedRevision,contextKey,changes})=>{
   assert.equal(contextKey,data.contextKey);assert.equal(expectedRevision,data.revision);
   assert.equal(changes.length,1);const [patch]=changes;
   assert.equal(patch.tableId,WORLDLINE_TABLE);assert.equal(patch.recordId,WORLDLINE_RECORD);
   data.state.tables[patch.tableId][patch.recordId].values=structuredClone(patch.values);
   ++data.revision;++commits;return structuredClone(data);
  }
 });
 window.confirm=()=>{++prompts;return false;};
 const drawer=mountWorldDrawer(document,{
  workspace:{report:()=>({packages:0})},worldline,
  mediaAtlas:{avatar:()=>({}),view:()=>({targets:[target]})},
  onMountExtra:()=>{},audio:{},effects:{},onError:err=>{throw err;}
 });
 const check=()=>$('.tisya-world-watchlist input');
 const watch=()=>$('[data-overview=fav]').click();
 const snapshot=async step=>{
  const state=await worldline.read();
  console.log(JSON.stringify({step,commits,prompts,checked:check().checked,
   panel:$('.tisya-overview-details').hidden?'overview':'details',savedCount:state.focus_character_refs.length,
   targetSelected:!!state.interaction_target_ref,playerKept:state.user_ref==='player'}));
 };
 try{
  await drawer.open('overview');
  watch();const old=check();old.click();assert.equal(old.checked,true);
  const save=[...document.querySelectorAll('button')].find(b=>b.textContent==='保存关注角色');
  assert.equal(save.disabled,false);await snapshot('勾选关注');
  if(saveFirst){
   await save.onclick();assert.equal(commits,1);await snapshot('保存关注角色');
  }else{
   const done=$('.tisya-overview-done');assert.equal(done.textContent,'完成');done.click();
   assert.equal($('.tisya-overview-details').hidden,true);
   assert.equal($('.tisya-overview-main').hidden,false);
   // A future explicit save or cancellation can rerender the control.
   if(!check())throw Error('WATCHLIST_CONTROL_MISSING');
   await snapshot('点完成');
   watch();assert.equal(check(),old);assert.equal(check().checked,true);
   await snapshot('原页再开关注');$('.tisya-overview-done').click();
  }
  $('[data-overview=talk]').click();
  const select=$('select[aria-label="当前互动 NPC"]');select.value=target.entity;await select.onchange();
  watch();await snapshot('切互动并重绘后重开关注');
  const state=await worldline.read();
  assert.equal(state.user_ref,'player');assert.equal(state.interaction_target_ref,target.entity);
  const saved=state.focus_character_refs.includes(target.entity);
  if(saveFirst)assert.ok(saved&&check().checked,'Explicitly saved selection is missing');
  assert.equal(prompts,0);assert.equal(saved,saveFirst,'Unexpected implicit save');
  assert.equal(check().checked,true,'WATCHLIST_DRAFT_DROPPED');
  if(!saveFirst){
   const commit=[...document.querySelectorAll('button')].find(b=>b.textContent==='保存关注角色');
   await commit.onclick();
   const after=await worldline.read();
   assert.deepEqual(after.focus_character_refs,[target.entity]);assert.equal(after.interaction_target_ref,target.entity);
  }
  assert.equal(commits,2);assert.equal(prompts,0);
  console.log(JSON.stringify({saveFirst,code:'OK',commits,prompts}));
 }finally{drawer.dispose();await window.happyDOM.close();}
}
await verify(false);
await verify(true);
