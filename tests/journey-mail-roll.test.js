import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyMailTurn,journeyLetterRoll,journeyMailPlan} from '../engine/journey-mail-roll.mjs';
const item='T_STATIC_ITEMS_SKILLS',entity='T_SYS_ENTITIES';
const record=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))});
const state={runtime:{scope:{world_ref:'world',branch_ref:'main'}},schema:{
 [item]:{fields:['category','tradeable','name','bound_owner_ref'].map(key=>({key}))},
 [entity]:{fields:['kind','name'].map(key=>({key}))}},
 tables:{[item]:{gift:record({name:'银叶',category:'纪念物',tradeable:true}),bound:record({name:'私物',category:'纪念物',tradeable:true,bound_owner_ref:'other'}),skill:record({name:'私授功法',category:'技能',tradeable:true})},
 [entity]:{office:record({kind:'organization',name:'行会'})}}};
const chat=Array.from({length:9},(_,i)=>({is_user:i%2===0,mes:'叙事',extra:{tisya_engine:{uid:'floor-'+i}}}));
const turn=journeyMailTurn(chat,'normal','session','world','main');
function fixture(){return {traveler:{id:'self',name:'旅人'},prefs:{range:'followed',speed:'fast',mode:'journey',personal:true,notice:false,work:false,letterChance:100,giftChance:100},
 contacts:[{id:'p',name:'船夫',followed:true},{id:'x',name:'商人'}],inbox:[],outbox:[]};}
test('per-turn rolls are independent, stable on retry and cold swipe; 0 and 100 are exact',()=>{
 for(const type of ['quiet','continue','impersonate'])assert.equal(journeyMailTurn(chat,type,'session','world','main'),null);
 const cold=journeyMailTurn([...structuredClone(chat),{mes:'previous candidate'}],'swipe','session','world','main');
 assert.deepEqual(cold.seed,turn.seed);assert.equal(journeyLetterRoll(cold,34),journeyLetterRoll(turn,34));
 assert(!journeyLetterRoll(turn,0));assert(journeyLetterRoll(turn,100));
 const v=fixture();assert.equal(journeyMailPlan(v,turn,state).gift.id,'gift');v.prefs.giftChance=0;assert.equal(journeyMailPlan(v,turn,state).gift,null);
 v.prefs.enabled=false;assert.equal(journeyMailPlan(v,turn,state),null);v.prefs.enabled=true;
 v.prefs.letterChance=0;assert.equal(journeyMailPlan(v,turn,state),null);
});
test('enabled types, range, pen-pal mode and actual reply delay narrow the candidate set',()=>{
 const v=fixture();v.contacts[0].followed=false;assert.equal(journeyMailPlan(v,turn,state),null);
 v.prefs.range='all';v.prefs.notice=true;v.prefs.personal=false;assert.equal(journeyMailPlan(v,turn,state).sender.id,'office');assert.equal(journeyMailPlan(v,turn,state).gift,null);
 v.prefs.mode='pen';v.contacts=[v.contacts[0]];const result=journeyMailPlan(v,turn,state);assert.equal(result.kind,'personal');assert.equal(result.gift,null);
 v.outbox.push({id:'sent',who:'p',title:'问候',text:'路上可好？',atFloor:8,sequence:2});
 v.prefs.speed='slow';assert.equal(journeyMailPlan(v,turn,state),null);v.prefs.speed='fast';assert.equal(journeyMailPlan(v,turn,state).pending.id,'sent');
});
test('thread summary uses only the responding correspondent and preserves anonymity, swipe and reply boundaries',()=>{
 const v=fixture();v.inbox=[{id:'signed1',who:'p',day:1,title:'私人称呼',text:'SIGNED-PRIVATE'}];
 assert.deepEqual(journeyMailPlan(v,turn,state).summary,[]);
 v.outbox=[{id:'a',who:'p',title:'敲门',text:'ANONYMOUS-TEXT',anonymous:true,atFloor:2,sequence:1},
 {id:'s',who:'x',title:'别人的信',text:'OTHER-PRIVATE',atFloor:2,sequence:2}];
 let plan=journeyMailPlan(v,turn,state);assert.equal(plan.pending.id,'a');assert.match(JSON.stringify(plan.summary),/ANONYMOUS-TEXT/);assert.doesNotMatch(JSON.stringify(plan.summary),/SIGNED-PRIVATE|OTHER-PRIVATE/);
 v.inbox.push({id:'r',who:'p',day:4,reply:'a',title:'开门',text:'ANON-RESPONSE'});plan=journeyMailPlan(v,turn,state);assert.equal(plan.pending,null);
 v.inbox.push({id:'future',who:'p',day:19,title:'下一轮',text:'FUTURE'});assert.doesNotMatch(JSON.stringify(journeyMailPlan(v,turn,state).summary),/FUTURE|ANON-RESPONSE/);
});
test('designated NPC correspondents bypass random sender selection without accessing player correspondence',()=>{
 const v=fixture();v.prefs.senderId='x';v.prefs.recipientId='p';
 v.outbox=[{id:'u-out',who:'x',title:'私函',text:'USER-ONLY',sequence:1,atFloor:2}];
 const plan=journeyMailPlan(v,turn,state);assert.equal(plan.sender.id,'x');assert.equal(plan.recipient.id,'p');assert.equal(plan.pending,null);assert.deepEqual(plan.summary,[]);
 v.prefs.recipientId='missing';assert.equal(journeyMailPlan(v,turn,state),null);
 v.prefs.recipientId='x';assert.equal(journeyMailPlan(v,turn,state),null);
});
test('a gift hit without an existing tradeable item requests a registered new definition and never invents an item reference',()=>{
 const v=fixture();const empty={...state,tables:{...state.tables,[item]:{}}};
 const plan=journeyMailPlan(v,turn,empty);assert.deepEqual(plan.gift,{id:'',name:''});
});
