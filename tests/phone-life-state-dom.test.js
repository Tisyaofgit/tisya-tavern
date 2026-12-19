import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneService} from '../phone-core.mjs';
import {currentPhoneHost} from './fixtures/phone-host-current.mjs';
import {chatKey} from '../engine/controller.mjs';
import {validatePhoneLife} from '../phone-life-config.mjs';
import {fixture,wait} from './fixtures/phone-life-dom.mjs';

test('draft autosave retains newer input arriving during an older database save',async()=>{
 const f=await fixture({appId:'weibo',slow:true});let gate;
 const until=async(predicate,label)=>{const deadline=Date.now()+30000;while(!predicate()&&Date.now()<deadline)await wait(10);assert(predicate(),label);};
 try{await f.app.handle('nav',{app:'weibo',tab:'compose'});gate=f.holdNextWrite();const field=f.input('[name="text"]','第一句');assert.equal(f.app.requestLeave().allowed,false);
  await until(()=>gate.started,'older save reached storage');field.value='第一句，第二句';field.dispatchEvent(new f.win.Event('input',{bubbles:true}));gate.release();
  // Finish the blocked transaction before waiting for the queued autosave.
  // The second input still arrives while the first write is held.
  await f.service.settled();
  await until(()=>f.app.requestLeave().allowed,'all draft changes finished saving');await f.settle();
  assert.equal(f.service.readLife().state.social.drafts.main.text,'第一句，第二句');assert.equal(f.root.querySelector('[name="text"]'),field);assert.equal(field.value,'第一句，第二句');assert.equal(f.app.requestLeave().allowed,true);
 }finally{gate?.release();await f.close();}
});
test('old frame rejects changed selection and changed chat without overwriting either archive',async()=>{
 const f=await fixture({appId:'wallet'}),before=JSON.stringify(await f.matrix.read());f.setSelection('new-person');await assert.rejects(()=>f.app.dispatch({type:'wallet.transfer',from:'cash',to:'person-2',amount:1}),/已切换/);assert.equal(JSON.stringify(await f.matrix.read()),before);
 f.setSelection('profile-1');f.switchChat();await assert.rejects(()=>f.app.dispatch({type:'wallet.transfer',from:'cash',to:'person-2',amount:1}),/已切换/);const originalReader=await currentPhoneHost({context:f.original,storage:f.matrix.storage});assert.equal(JSON.stringify(await originalReader.read()),before);await f.close();
});
test('archive validates visual tokens even when world and state config are tampered together',async()=>{
 const f=await fixture(),life=f.service.readLife();life.world.theme.background='url(https://bad.invalid/track)';life.state.config.theme.background=life.world.theme.background;assert.throws(()=>validatePhoneLife(life),/安全颜色/);await f.close();
});

test('sparse account UI uses stable identity and saves only edited facts while unknown cash stays unknown',async t=>{
 const f=await fixture({world:{places:[],catalog:[]},character:{position:null,accounts:[{id:'sparse-main',owned:true,name:null,handle:null},{id:'sparse-alt',owned:true,name:null,handle:null}],posts:[],wallet:{accounts:[{id:'unconfirmed',name:null,balance:null}]},photos:[{id:'private-image',name:'旅途原件',source:'file',visibility:'private'}]},appId:'weibo'});t.after(()=>f.close());
 const initial=f.service.readLife(),main=structuredClone(initial.state.social.accounts.find(row=>row.id==='sparse-main'));
 await f.app.handle('nav',{app:'weibo',tab:'profile',detail:'sparse-main'});assert.match(f.root.querySelector('.tisya-social-profile').textContent,/未填网名/);assert.equal([...f.root.querySelectorAll('.tisya-social-profile p')].some(row=>row.textContent.trim()==='@'),false);assert.deepEqual(f.service.readLife().state.social.accounts.find(row=>row.id==='sparse-main'),main);
 await f.app.handle('nav',{app:'settings'});const switcher=[...f.root.querySelectorAll('[data-action="social.account"]')].find(node=>JSON.parse(node.dataset.payload).accountId==='sparse-alt');assert(switcher);switcher.click();await f.settle();assert.equal(f.service.readLife().state.social.activeAccountId,'sparse-alt');
 await f.app.handle('nav',{app:'weibo',tab:'profile-edit'});assert.equal(f.root.querySelector('[name="name"]').value,'');assert.equal(f.root.querySelector('[name="handle"]').value,'');f.input('[name="name"]','渡口小号');await f.submit('[data-action="social.profile.edit"]');
 const edited=f.service.readLife().state.social.accounts.find(row=>row.id==='sparse-alt');assert.equal(edited.name,'渡口小号');assert.equal(edited.handle,null);assert.equal(f.service.readLife().state.social.accounts.find(row=>row.id==='sparse-main').name,null);
 await f.app.handle('nav',{app:'wallet'});assert.match(f.root.querySelector('.tisya-u-hero-amount').textContent,/未配置/);assert.doesNotMatch(f.root.querySelector('.tisya-u-hero-amount').textContent,/0\.00/);assert.match(f.root.querySelector('#screen').textContent,/未命名账户/);assert.doesNotMatch(f.root.querySelector('#screen').textContent,/null|undefined/);
 await f.app.handle('nav',{app:'album'});assert.match(f.root.textContent,/旅途原件/);assert.equal(f.service.readLife().state.map.position,null);
 const restored=createPhoneService({seed:{accounts:{me:{name:'我'}},documents:[]},contextKey:chatKey(f.original),storage:(await currentPhoneHost({context:f.original,storage:f.matrix.storage})).phoneStorage});await restored.init();const after=restored.readLife();assert.equal(after.state.social.activeAccountId,'sparse-alt');assert.equal(after.state.social.accounts.find(row=>row.id==='sparse-alt').name,'渡口小号');assert.equal(after.state.social.accounts.find(row=>row.id==='sparse-alt').handle,null);assert.equal(after.state.wallet.accounts[0].balance,null);restored.dispose();
});

test('ordinary sparse calendar forms show known titles before timing and enter the schedule only after a later form fill',async t=>{
 const f=await fixture({world:{places:[],catalog:[]},character:{position:null,accounts:[],posts:[]},appId:'calendar'});t.after(()=>f.close());
 const commit=async(values,operationId)=>{const current=await f.matrix.snapshot();await f.matrix.host.commitDatabase({contextKey:current.contextKey,expectedRevision:current.revision,operationId,changes:[{tableId:'X_CALENDAR_EVENTS',recordId:'later-event',values}]});await f.service.refresh();f.app.refresh();await f.settle();};
 await commit({id:'later-event',world_ref:'tisya-world-1',owner_ref:'person-1',title:'渡口碰面'},'ui-sparse-calendar');assert.match(f.root.querySelector('.tisya-phone-pending-calendar').textContent,/时间待定的安排.*渡口碰面/);assert.equal(f.service.readLife().state.calendar.events.length,0);const before=await f.matrix.snapshot();await f.app.handle('nav',{app:'album'});await f.app.handle('nav',{app:'calendar'});assert.deepEqual(await f.matrix.snapshot(),before);
 await commit({at:60},'ui-fill-calendar-time');assert.equal(f.root.querySelector('.tisya-phone-pending-calendar'),null);assert.match(f.root.querySelector('.tisya-u-agenda-card').textContent,/渡口碰面/);assert.equal(f.service.readLife().state.calendar.events.length,1);assert.equal(f.service.readLife().state.calendar.events[0].id,'later-event');assert.equal(f.service.readLife().state.calendar.events[0].at,60);
 const persisted=(await f.matrix.snapshot()).state.tables.X_CALENDAR_EVENTS['later-event'];assert.equal(persisted.values.title,'渡口碰面');assert.equal(persisted.values.at,60);
});
