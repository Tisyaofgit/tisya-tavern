import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneService} from '../phone-core.mjs';
import {currentPhoneHost} from './fixtures/phone-host-current.mjs';
import {chatKey} from '../engine/controller.mjs';
import {fixture} from './fixtures/phone-life-dom.mjs';

test('real phone boot mounts configured life apps and no preview identities',async()=>{
 const f=await fixture({world:{apps:['wallet','album'],appNames:{wallet:'青鸟银行'}}});
 assert.equal(f.root.querySelectorAll('.tisya-home-apps button').length,2);assert.match(f.root.querySelector('.tisya-home-apps').textContent,/青鸟银行/);assert.doesNotMatch(f.root.textContent,/余舟|林间|青禾/);assert.equal(f.root.querySelector('.phone').style.getPropertyValue('--accent'),'#328f78');
 assert.throws(()=>f.app.navigate({app:'shop'}),/没有启用/);assert.equal(f.win.localStorage.length,0);await f.close();
});
test('host transfer form writes once into the current database and survives service reload',async()=>{
 const f=await fixture({appId:'wallet'});await f.app.handle('nav',{app:'wallet',tab:'transfer'});
 assert.match(f.root.querySelector('[name="to"]').textContent,/朋友/);assert.doesNotMatch(f.root.textContent,/演示联系人|余舟/);
 f.input('[name="amount"]','12.34');f.input('[name="to"]','person-2');await f.submit('[data-action="wallet.transfer"]');
 assert.equal(f.service.readLife().state.wallet.accounts.find(a=>a.id==='cash').balance,98766);assert.equal((await f.matrix.read()).life.state.wallet.ledger.length,1);assert.ok(f.saves>=3);
 const restored=createPhoneService({seed:{accounts:{me:{name:'我'}},documents:[]},contextKey:chatKey(f.original),storage:(await currentPhoneHost({context:f.original,storage:f.matrix.storage})).phoneStorage});await restored.init();assert.equal(restored.readLife().state.wallet.accounts[0].balance,98766);await f.close();
});
test('commerce checkout uses configured fee and hides model-owned logistics controls',async()=>{
 const f=await fixture({appId:'shop'});await f.app.handle('cart.add',{productId:'novel',qty:1});await f.app.handle('nav',{app:'shop',tab:'cart'});
 assert.match(f.root.querySelector('#screen').textContent,/1\.37/);assert.match(f.root.querySelector('#screen').textContent,/云币|¤/);await f.submit('[data-action="order.quote"]');assert.equal(f.service.readLife().state.commerce.orders.length,0);assert.equal(f.service.readLife().state.wallet.accounts[0].balance,100000);await f.click('[data-action="order.checkout"]');
 const o=f.service.readLife().state.commerce.orders[0];assert.equal(o.total,2437);assert.equal(o.deliveryFee,137);assert.equal(f.service.readLife().state.wallet.accounts[0].balance,97563);
 await f.app.handle('nav',{app:'shop',tab:'order',detail:o.id});assert.equal(f.root.querySelector('[data-action="order.advance"]'),null);assert.match(f.root.textContent,/下一轮剧情/);await assert.rejects(()=>f.app.dispatch({type:'order.advance',orderId:o.id}),/实际回执/);await f.close();
});
test('loan quote and consent use world APR, terms and selected funding account',async()=>{
 const f=await fixture({appId:'wallet'});await f.app.handle('nav',{app:'wallet',tab:'loan'});assert.match(f.root.textContent,/4%/);assert.equal(f.root.querySelector('[name="loanMonths"]').options.length,2);
 f.input('[name="loanAmount"]','200');f.input('[name="loanMonths"]','2');await f.submit('form[data-action="ui"]');assert.equal(f.service.readLife().state.wallet.loans.length,0);assert.match(f.root.textContent,/45 个故事日/);
 await f.click('[data-action="wallet.loan.borrow"]');assert.equal(f.service.readLife().state.wallet.loans.length,1);assert.equal(f.service.readLife().state.wallet.accounts.find(a=>a.id==='savings').balance,920000);await f.close();
});
test('unconfigured values stay unknown and accountless personal media remains usable',async()=>{
 const f=await fixture({character:{accounts:[],posts:[],wallet:{accounts:[{id:'unknown',name:'待确认',balance:null}]}},world:{calendar:null,economy:{},travel:{speeds:{}}},appId:'wallet'});
 assert.match(f.root.textContent,/未配置/);assert.doesNotMatch(f.root.querySelector('.tisya-u-hero-amount').textContent,/0\.00/);await f.app.handle('nav',{app:'album'});assert.match(f.root.textContent,/相册/);await f.app.handle('nav',{app:'music'});assert.match(f.root.textContent,/音乐/);await f.app.handle('nav',{app:'calendar'});assert.match(f.root.textContent,/尚未提供日历起点/);assert.equal(f.service.readLife().state.social.activeAccountId,null);await f.close();
});
