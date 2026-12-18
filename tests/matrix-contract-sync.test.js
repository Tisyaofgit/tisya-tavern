import test from 'node:test';
import assert from 'node:assert/strict';
import {preferenceTextKey} from '../engine/preferences.mjs';
import {baseline,compilePrompts,identitySlots} from '../engine/config.mjs';

const get=(p,id)=>p.prompts.find(row=>row.identifier===id).content;
const config=(choices={},tags={})=>({tags,prompts:{},story:{userName:'甲',play:{choices}}});

test('the same visible reply name spans opening, registry and the final plain-text user instruction',()=>{
 for(const reply of ['reply','result.v2']){
  const p=compilePrompts(baseline,config({},{reply}),{});
  const text=p.layerPlan.entries.filter(e=>e.enabled).map(e=>e.content).join('\n');
  for(const id of ['tisya_new_chat','tisya_registry','tisya_delivery_warning']){
   const part=get(p,id);
   assert(part.includes('<'+reply+'>'));
   if(id!=='tisya_delivery_warning')assert(part.includes('根块前后不得有任何内容'));
   if(id==='tisya_registry')assert(part.includes('</'+reply+'>'));
   if(reply!=='reply')assert.doesNotMatch(part,/<\/?reply\b/);
  }
  assert.equal(text.split(get(p,'tisya_delivery_warning')).length,2);
  assert(!text.includes('@CALL @DELIVER_ONCE once'));
  assert.equal(text.split('@DELIVER_ONCE :=').length,2);
  assert.doesNotMatch(text,/\[(?:RULE\.REGISTRY|TASK\.START|DREAM\.RULES|DREAM\.HISTORY)\]|\[RULE\.WISH\]\.ACTIVE|@RULES\b|@DELIVERY\b|<TisyaKnowledgeBase>|@FORMAT\.THOUGHT|N07-C\/D/);
  assert.match(get(p,'tisya_new_chat'),/将全部可用注意力集中于本轮任务/);
  assert.match(get(p,'tisya_session_reset'),/@RR\.FOCUS := .*K0–K3.*\[REGISTRY\]/);
  assert.match(get(p,'tisya_creative_guide'),/@DESIGN\.SCOPE := 仅在场面创作中执行@DESIGN/);
  const defs=[...text.matchAll(/^[ \t]*@([a-zA-Z0-9_.]+)\s*:=/gm)].map(m=>m[1]);
  assert.equal(defs.length,new Set(defs).size);
 }
});

test('empty wishes stay separate from preferences, and an actual wish is bound once',async()=>{
 for(const wish of ['','先喝一杯热茶']){
  const c=config(),slots=await identitySlots({},c,wish);
  slots.tisya_preference_texts=JSON.stringify({[preferenceTextKey('USER','probe')]:{group:'USER',kind:'user',selection:JSON.stringify('probe'),id:'probe',evidence_quote:'',name:'测试',enabled:true,text:'保留器物细节'}});
  const p=compilePrompts(baseline,c,slots),text=get(p,'tisya_contractor_wish');
  assert.match(text,/@WISH.ACTIVE := 仅取本区 CONTRACTOR.WISH/);
  assert.doesNotMatch(text,/@WISH.ACTIVE := \[|@u 为/);
  assert.equal(text.split('[CONTRACTOR.WISH]').length-1,wish?1:0);
  assert.equal(text.split('[USER.PREFERENCES]').length,2);
  if(wish){
   assert.match(text,/@WISH.GOAL := @WISH.ACTIVE非空/);
   assert(text.indexOf('[/CONTRACTOR.WISH]')<text.indexOf('[USER.PREFERENCES]'));
   assert.equal(text.split(wish).length,2);
  }
 }
});

test('a named thought format never grants permission to read another mind',()=>{
 for(const id of ['N03-B','N03-F','S01-E','S08-Mind-A']){
  const choices={[id.slice(0,id.lastIndexOf('-'))]:id,'S08-MindVoice':'S08-MindVoice-C','S09-Blocks':['S09-Thought'],N01:'N01-C'};
  const p=compilePrompts(baseline,config(choices),{});
  const text=p.layerPlan.entries.filter(e=>e.enabled).map(e=>e.content).join('\n');
  assert.equal(text.match(/@U\s*:=/g)?.length,1);
  assert.match(text,/DIRECTOR:=@U/);
  assert.doesNotMatch(text,/EXTERNAL_ONLY|DISABLE\(|MUTEX\(|NO_OTHER_MIND|@FORMAT\.THOUGHT/);
  assert.match(text,/当前镜头、体裁与心理比重均允许逐次直写心声时/);
  assert.match(text,/该句=>@BODY\.BLOCK\.THOUGHT/);
  assert.match(text,/已获准展开的内心独白 => @BODY\.BLOCK\.THOUGHT/);
 }
});
