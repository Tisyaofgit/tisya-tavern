import test from 'node:test';
import assert from 'node:assert/strict';
import {createGenerationVisuals} from '../generation-visuals.js';
import {safeRuntimeInspection} from '../inspection-report.js';

test('assembly owns only idle decorations and ignores late completion and timeout from an older send',()=>{
 const events=[],timers=new Set();
 const visuals=createGenerationVisuals({apply:value=>events.push(value),schedule:fn=>{timers.add(fn);return fn;},cancel:fn=>timers.delete(fn)});
 const empty=visuals.owner();visuals.release();
 visuals.begin();const prior=visuals.owner();visuals.begin();
 visuals.release(empty);visuals.release(prior);prior.timer();
 assert.deepEqual(events,[true]);assert.equal(timers.size,1);
 visuals.release();visuals.release();assert.deepEqual(events,[true,false]);assert.equal(timers.size,0);
 visuals.begin();visuals.owner().timer();
 assert.equal(timers.size,0);assert.deepEqual(events,[true,false,true,false]);
 const result=safeRuntimeInspection({nativeGeneration:{decorations:{...visuals.report(),secret:'PRIVATE_CHAT'}}});
 assert.deepEqual(result.nativeGeneration.decorations,{holds:2,held:false,timeouts:1,errors:0,code:'DECORATION_TIMEOUT'});
 assert.ok(!JSON.stringify(result).includes('PRIVATE_CHAT'));
});
test('a broken decoration cannot reject the host request or leak text through the report',()=>{
 const visuals=createGenerationVisuals({apply(){throw Error('PRIVATE_VIEW');}});
 visuals.begin();visuals.release();
 const value=safeRuntimeInspection({nativeGeneration:{decorations:visuals.report()}});
 assert.deepEqual(value.nativeGeneration.decorations,{holds:1,held:false,timeouts:0,errors:2,code:'DECORATION_ERROR'});
});

test('only an actual send click primes the scene and a cancelled command releases it early',()=>{
 let timer;
 const events=[];
 const visuals=createGenerationVisuals({apply:held=>events.push(held),schedule:(fn,ms)=>timer={fn,ms},cancel:()=>{}});
 const target={closest:selector=>selector==='#send_but'};
 visuals.prime({target,defaultPrevented:true});visuals.prime({target:null});
 assert.deepEqual(events,[]);
 visuals.prime({target});const early=timer;assert.equal(early.ms,4000);
 const owner=visuals.begin();early.fn();assert.equal(visuals.owner(),owner);
 visuals.release(owner);visuals.prime({target});timer.fn();
 assert.deepEqual(events,[true,false,true,false]);
 assert.equal(visuals.report().timeouts,0);
});
