import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountWorkshop} from '../engine/world-workshop.mjs';
import {workshopSession,resumeWorkshop,planWorkshop} from '../engine/workshop-store.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';
import {atlas,enter,current,packAtlas} from '../engine/atelier/atlas.mjs';
import {handoff} from '../engine/atelier/enroll.mjs';
import {setup} from '../engine/atelier/studio.js';
import {open,defaults,advance} from '../engine/atelier/game.mjs';
import {catalogRules,validate} from '../engine/atelier/rules.mjs';
import {lifeInfo,attributes} from '../engine/atelier/traveler.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};

const secret='CANARY_PRIVATE_TEST';
const fresh=()=>({atlas:setup(atlas()),game:open(defaults,{name:'值班员'},1)});
const bundle=()=>({contextKey:'A',revision:1,state:{tables:{}}});
function write(db,p){
 assert.equal(p.contextKey,db.contextKey);
 assert.equal(p.expectedRevision,db.revision);
 assert.ok(p.schema.every(t=>t.prompt_omit&&t.fields.every(f=>f.prompt_omit)));
 for(const c of p.changes){
  const t=db.state.tables[c.tableId]??={};
  if(c.remove)delete t[c.recordId];else t[c.recordId]={values:c.values};
 }
 db.revision++;
}
test('world layer, individual roles and game state share one fence; deletes only detached layers',()=>{
 const b=bundle(),data=fresh();
 enter(data.atlas);enter(data.atlas);
 data.atlas.team[1].linked[0].push({secret});
 let {version,patch}=planWorkshop(b,null,data);write(b,patch);
 const round=resumeWorkshop(b);
 assert.equal(current(round.progress.atlas).title,current(data.atlas).title);
 assert.equal(round.progress.atlas.team[1].linked[0][0].secret,secret);
 assert.equal(planWorkshop(b,version,round.progress),null);
 round.progress.atlas.team[0].values.name='新名';
 const change=planWorkshop(b,version,round.progress);assert.equal(change.patch.changes.length,2);
 write(b,change.patch);
 assert.throws(()=>planWorkshop(b,version,data),{code:'WORKSHOP_CONFLICT'});
 const replace=planWorkshop(b,change.version,fresh());assert.equal(replace.patch.changes.filter(c=>c.remove).length,2);
 write(b,replace.patch);assert.equal(resumeWorkshop(b).version,replace.version);
 assert.equal(JSON.parse(packAtlas(resumeWorkshop(b).progress.atlas)).path.length,2);
});
test('CAS failure permits retry and late chat switch prevents cross-chat saves',async()=>{
 const b=bundle(),data=fresh();let online=false,live=true,read=async()=>b;
 const editor=workshopSession({live:()=>live,read:()=>read(),commit:(p,check)=>{check();if(!online)throw Error('busy');write(b,p)}});
 await editor.load();await assert.rejects(editor.save(data),/busy/);
 assert.deepEqual(b,bundle());online=true;await editor.save(data);
 const same=structuredClone(b);
 read=async()=>{live=false;return b};
 await assert.rejects(editor.save(data),{code:'CHAT_CHANGED'});assert.deepEqual(b,same);
 live=true;read=async()=>({...b,contextKey:'B'});
 await assert.rejects(editor.save(data),{code:'WORKSHOP_DATA'});
 assert.deepEqual(b,same);
});
test('damaged data does not silently reset a game',()=>{
 const b=bundle(),{patch}=planWorkshop(b,null,fresh());
 write(b,patch);const c=patch.changes[1];delete b.state.tables[c.tableId][c.recordId];
 assert.throws(()=>resumeWorkshop(b),{code:'WORKSHOP_DATA'});
});
test('handoff includes the chosen text traits only, no secrets, arrays, ids or raw input',()=>{
 const p=fresh().atlas.team[0];Object.assign(p.values,{true_name:secret,pronouns:secret,summary:secret,row_uuid:secret});
 p.linked[0].push({secret});p.visible.push('pronouns','row_uuid');
 const input=handoff(p,catalog.tables.find(t=>t.id==='T_CHAR_DOSSIER').fields);
 assert.ok(input.values.public_identity);assert.ok(input.values.hair_color);assert.ok(!JSON.stringify(input).includes(secret));
});
test('shopping, crafting, equipping, rest, calendar, quest claim, mastery and combat share the same ledger',()=>{
 let s=fresh().game;
 const run=(k,id)=>{s=advance(s,k,id)},life=k=>run('life',k);
 assert.equal(lifeInfo(s),'');assert.throws(()=>life('craft'));assert.equal(s.coins,110);
 life('buy:ore');life('craft');s=advance(s,'gear',['player','wear','harbor_sword']);assert.equal(s.coins,98);assert.equal(s.life.inventory.ore,0);assert.equal(attributes(s).power,6);
 life('purchase:harbor_coat');s=advance(s,'gear',['player','wear','harbor_coat']);life('use:bread');assert.throws(()=>life('use:bread'));
 run('shift');run('shift');life('claim-0');assert.throws(()=>life('claim-0'));life('claim-1');
 assert.equal(s.life.rep,4);assert.ok(attributes(s).rank>=2);
 life('rest');life('view-numbers');assert.match(lifeInfo(s),/4 日.*饱腹/);
 life('view-words');assert.match(lifeInfo(s),/短剑/);assert.doesNotMatch(lifeInfo(s),/\/100/);
 run('duel');assert.ok(s.battle.hp>=16);assert.throws(()=>life('rest'));
 run('move','hit');assert.ok(s.battle.enemy<=11);
});
test('world rules bound prices, date and experience rate',()=>{
 const r=structuredClone(catalogRules);
 Object.assign(r.economy,{currency:'铜板',era:'白露',pace:24,days:1,months:1,growth:200,price:150});
 let s=open(defaults,{name:'试验'},1,null,{},r);
 s=advance(s,'life','buy:ore');assert.equal(s.coins,92);
 s=advance(s,'shift');s=advance(s,'life','view-numbers');assert.equal(attributes(s).rank,2);
 assert.match(lifeInfo(s),/白露 2 年 1 月 1 日/);
 for(const key of ['pace','days','months','growth','price'])assert.throws(()=>validate({...r,economy:{...r.economy,[key]:0}}));
});
test('opening launcher performs no reads, deferred panel has no media controls; stale loads cannot mount',async()=>{
 const w=new Window(),body=w.document.body,db=bundle();let loads=0,reads=0,release;
 const service={scope:()=>secret,load(){loads++;return new Promise(r=>{release=r})},read:()=>{reads++;return db},name:()=>secret};
 const panel=mountWorkshop(body,{assetBase:'',service,current:()=>true});
 assert.equal(reads+loads,0);assert.match(body.textContent,/暂未开放/);
 assert.equal(body.querySelectorAll('input,select,audio,iframe').length,0);
 body.querySelector('[data-workshop=map]').click();assert.equal(reads,1);
 assert.equal(panel.diagnostic().stage,'collecting');
 let opened=false;panel.dispose();release({openAtelier(){opened=true}});await panel.settled();
 assert.equal(opened,false);assert.deepEqual(db,bundle());assert.equal(body.querySelector('iframe'),null);await w.happyDOM.close();
});
test('workshop diagnostics redact unknown codes and private details for every terminal state',()=>{
 for(const stage of ['empty','collecting','unavailable','available','error','timeout']){
  const report=safeRuntimeInspection({workshop:{stage,code:secret,saves:2,changed:-1,info:secret}});
  assert.deepEqual(report.workshop,{stage,code:'OK',saves:2,changed:0});assert.ok(!JSON.stringify(report).includes(secret));
 }
});
test('a timed out workshop can reopen; late results never replace the next game',async()=>{
 const w=new Window(),body=w.document.body,db=bundle();let trigger,finish,opened=0;
 const module={openAtelier:()=>{opened++;return {dispose(){},dirty:()=>false}}};
 const service={scope:()=>1,load:()=>new Promise(r=>{finish=r}),read:async()=>db,name:()=>secret};
 const panel=mountWorkshop(body,{assetBase:'',service,current:()=>true});
 const old=w.setTimeout;w.setTimeout=(cb,ms,...args)=>{if(ms===30000){trigger=cb;return 0}return old.call(w,cb,ms,...args)};
 body.querySelector('[data-workshop=hero]').click();trigger();await panel.settled();
 assert.equal(panel.diagnostic().stage,'timeout');assert.equal(panel.diagnostic().code,'WORKSHOP_TIMEOUT');
 service.load=async()=>module;body.querySelector('[data-workshop=map]').click();await panel.settled();
 finish(module);await Promise.resolve();assert.equal(opened,1);
 assert.equal(panel.diagnostic().stage,'available');assert.ok(!JSON.stringify(panel.diagnostic()).includes(secret));
 panel.dispose();await w.happyDOM.close();
});
test('local load errors expose a fixed code and leave launcher usable',async()=>{
 const w=new Window(),body=w.document.body;
 const service={scope:()=>1,load:async()=>{throw Error(secret)},read:async()=>bundle(),name:()=>secret};
 const panel=mountWorkshop(body,{assetBase:'',service,current:()=>true});
 body.querySelector('[data-workshop=hero]').click();await panel.settled();
 assert.equal(panel.diagnostic().code,'WORKSHOP_LOAD');
 assert.doesNotMatch(body.textContent,/CANARY/);assert.ok(body.querySelector('[data-workshop=world]'));panel.dispose();await w.happyDOM.close();
});

test('workshop delivery switches and nested navigation alone update the manifest and revoke prior access',()=>{
 const b=bundle(),data=fresh()
 b.state.runtime={scope:{session_ref:'one',branch_ref:'b'}}
 const save=()=>{
  const {version}=resumeWorkshop(b),next=planWorkshop(b,version,data)
  if(!next)return 0
  write(b,next.patch)
  return next.patch.changes.length
 }
 save()
 assert.equal(save(),0)
 for(const life of ['numbers','words','off']){
  data.atlas.share={map:life==='numbers',life,owner:life==='off'?null:'p'}
  assert.equal(save(),1)
  assert.deepEqual(resumeWorkshop(b).progress.atlas.share,data.atlas.share)
  assert.equal(save(),0)
 }
 data.atlas.path.pop()
 assert.equal(save(),1)
 b.state.runtime.scope.branch_ref='other'
 assert.equal(resumeWorkshop(b).progress.atlas.share,undefined)
})
