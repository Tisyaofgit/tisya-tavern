import test from 'node:test';
import assert from 'node:assert/strict';
import {createMessageEventScheduler,messageEventId} from '../message-event-scheduler.js';
import {createMessageCacheScheduler} from '../message-cache-scheduler.js';

function manualTimer(){let id=0;const jobs=new Map();return {jobs,window:{setTimeout(fn){jobs.set(++id,fn);return id;},clearTimeout(key){jobs.delete(key);}},run(){const batch=[...jobs.values()];jobs.clear();for(const fn of batch)fn();}};}

test('message events coalesce by floor and preserve full-refresh fallbacks',()=>{
 const timer=manualTimer(),calls=[],nodes=new Map([['2',{id:2}],['4',{id:4}]]);let checked=0;
 const scheduler=createMessageEventScheduler({decorate:node=>calls.push(node?.id??'all'),findById:id=>nodes.get(id),onBefore:()=>checked++,schedule:timer.window.setTimeout,cancel:timer.window.clearTimeout});
 scheduler.notify('MESSAGE_UPDATED',['2']);scheduler.notify('MESSAGE_EDITED',[4]);scheduler.notify('MESSAGE_RECEIVED',['2']);timer.run();
 assert.equal(checked,3);assert.deepEqual(calls,[2,4]);
 scheduler.notify('MESSAGE_SWIPED',[{messageId:2}]);timer.run();assert.deepEqual(calls,[2,4,'all'],'unknown host payload must not skip changes');
 scheduler.notify('MESSAGE_RECEIVED',['2']);scheduler.notify('GENERATION_ENDED',[]);timer.run();assert.deepEqual(calls,[2,4,'all','all']);
 scheduler.notify('MESSAGE_EDITED',[4]);scheduler.dispose();timer.run();assert.deepEqual(calls,[2,4,'all','all']);
 assert.equal(messageEventId('MESSAGE_UPDATED',['07']),'07');assert.equal(messageEventId('MESSAGE_DELETED',[2]),null);
});

test('cache cleanup is deferred, superseded and validated against its chat generation',async()=>{
 const timer=manualTimer(),jobs=[];let scope='A',messages=[{mes:'a'}];
 const schedule=createMessageCacheScheduler({...timer,getScope:()=>scope,getMessages:()=>messages,reconcile:(...args)=>{jobs.push(args);return Promise.resolve();},delay:5});
 schedule();schedule();timer.run();await Promise.resolve();assert.equal(jobs.length,1);assert.equal(jobs[0][0],'A');
 const stale=jobs[0][2].isCurrent;assert.equal(stale(),true);schedule();assert.equal(stale(),false);timer.run();await Promise.resolve();assert.equal(jobs.length,2);
 scope='B';messages=[{mes:'b'}];schedule();const current=jobs[1][2].isCurrent;assert.equal(current(),false);timer.run();await Promise.resolve();assert.equal(jobs.length,3);assert.equal(jobs[2][0],'B');
 schedule();schedule.dispose();timer.run();await Promise.resolve();assert.equal(jobs.length,3);
});

test('ordinary generation updates busy controls without remounting history or losing queued edits',()=>{
 const timer=manualTimer(),calls=[];
 const scheduler=createMessageEventScheduler({decorate:node=>calls.push(node??'all'),findById:id=>id,
  onGenerationStart:type=>calls.push('controls-'+type),schedule:timer.window.setTimeout,cancel:timer.window.clearTimeout});
 scheduler.notify('GENERATION_STARTED',['normal']);timer.run();
 assert.deepEqual(calls,['controls-normal']);
 scheduler.notify('MESSAGE_EDITED',[2]);scheduler.notify('GENERATION_STARTED',['swipe']);timer.run();
 assert.deepEqual(calls,['controls-normal','controls-swipe','2']);
 scheduler.notify('GENERATION_STARTED',['normal']);scheduler.notify('GENERATION_STOPPED');timer.run();
 assert.deepEqual(calls,['controls-normal','controls-swipe','2','all']);
 scheduler.notify('GENERATION_STARTED',['regenerate']);scheduler.dispose();timer.run();
 assert.equal(calls.length,4);
});

test('generation completion touches only the tail and explicitly changed rows, with deletion fallback',()=>{
 const timer=manualTimer(),calls=[];
 const scheduler=createMessageEventScheduler({decorate:node=>calls.push(node??'all'),findById:id=>id,
  onGenerationStart:()=>calls.push('started'),onGenerationEnd:()=>{calls.push('controls');return 8;},
  schedule:timer.window.setTimeout,cancel:timer.window.clearTimeout});
 scheduler.notify('MESSAGE_UPDATED',[2]);scheduler.notify('MESSAGE_RECEIVED',[8]);scheduler.notify('GENERATION_ENDED');timer.run();
 assert.deepEqual(calls,['controls','2','8']);calls.length=0;
 scheduler.notify('GENERATION_STARTED',['normal']);scheduler.notify('GENERATION_STOPPED');timer.run();
 assert.deepEqual(calls,['controls','8']);calls.length=0;
 scheduler.notify('MESSAGE_DELETED',[8]);scheduler.notify('GENERATION_ENDED');timer.run();
 assert.deepEqual(calls,['all']);
});

test('a burst schedules once and batches unique mounted nodes with the generation tail',()=>{
 const timer=manualTimer(),calls=[],lookups=[],node={id:2},tail={id:8};
 let scheduled=0;
 const scheduler=createMessageEventScheduler({
  decorate:()=>calls.push('all'),decorateBatch:nodes=>calls.push(nodes),
  findById:id=>{lookups.push(id);return id==='8'?tail:node;},
  onGenerationEnd:()=>{calls.push('finish');return 8;},
  schedule:fn=>{scheduled++;return timer.window.setTimeout(fn);},cancel:timer.window.clearTimeout,
 });
 for(let i=0;i<100;i++)scheduler.notify('MESSAGE_EDITED',[2]);
 scheduler.notify('MESSAGE_SWIPED',['02']);
 scheduler.notify('MESSAGE_RECEIVED',[8]);
 scheduler.notify('GENERATION_ENDED');
 assert.equal(scheduled,1);
 timer.run();
 assert.deepEqual(lookups,['2','02','8']);
 assert.deepEqual(calls,['finish',[node,tail]]);
});

test('missing or ambiguous targets cause one full decoration and no partial batch',()=>{
 const timer=manualTimer(),calls=[];
 const scheduler=createMessageEventScheduler({
  decorate:node=>calls.push(node),decorateBatch:nodes=>calls.push(nodes),findById:id=>id==='3'?null:id,
  schedule:timer.window.setTimeout,cancel:timer.window.clearTimeout,
 });
 scheduler.notify('MESSAGE_UPDATED',[2]);scheduler.notify('MESSAGE_UPDATED',[3]);timer.run();
 assert.deepEqual(calls,[null]);
 scheduler.notify('MESSAGE_UPDATED',[2]);scheduler.notify('MESSAGE_DELETED',[3]);timer.run();
 assert.deepEqual(calls,[null,null]);
});

test('a chat switch invalidates even an already runnable callback and leaves the next queue intact',()=>{
 const timer=manualTimer(),calls=[];
 const scheduler=createMessageEventScheduler({
  decorate:()=>calls.push('all'),decorateBatch:nodes=>calls.push(nodes),findById:id=>id,
  onGenerationEnd:()=>{calls.push('finish');return 8;},
  schedule:timer.window.setTimeout,cancel:timer.window.clearTimeout,
 });
 scheduler.notify('GENERATION_ENDED');
 scheduler.notify('MESSAGE_EDITED',[2]);
 const stale=[...timer.jobs.values()][0];
 scheduler.cancelPending();
 assert.equal(timer.jobs.size,0);
 scheduler.notify('MESSAGE_EDITED',[3]);
 stale();assert.deepEqual(calls,[]);
 timer.run();assert.deepEqual(calls,[['3']]);
 scheduler.notify('MESSAGE_DELETED');
 scheduler.dispose();
 scheduler.notify('MESSAGE_RECEIVED',[4]);timer.run();
 assert.deepEqual(calls,[['3']]);
});

test('a control-only update creates no empty batch and reentrant edits belong to the next flush',()=>{
 const timer=manualTimer(),calls=[];
 const scheduler=createMessageEventScheduler({
  decorate:()=>calls.push('all'),findById:id=>id,onGenerationStart:type=>calls.push(type),
  decorateBatch:nodes=>{calls.push(nodes);if(nodes.includes('2'))scheduler.notify('MESSAGE_UPDATED',[3]);},
  schedule:timer.window.setTimeout,cancel:timer.window.clearTimeout,
 });
 scheduler.notify('GENERATION_STARTED',['normal']);timer.run();
 assert.deepEqual(calls,['normal']);
 scheduler.notify('MESSAGE_UPDATED',[2]);timer.run();
 assert.deepEqual(calls,['normal',['2']]);
 timer.run();assert.deepEqual(calls,['normal',['2'],['3']]);
});
