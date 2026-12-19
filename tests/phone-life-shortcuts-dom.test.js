import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures/phone-life-dom.mjs';

test('life desktop shortcuts open the selected world application in a fresh phone frame',async()=>{
 for(const appId of ['map','calendar','food','shop','wallet']){
  const f=await fixture({appId});
  try{
   assert.ok(f.root.querySelector('[data-utility-app="'+appId+'"]'),appId);
   assert.equal(f.service.readLife().state.commerce.orders.length,0);
  }finally{await f.close()}
 }
});
