// Each suite runs in its own process. A single shortcut test creates five full Matrix windows.
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {IDBFactory} from 'fake-indexeddb';
import {createPhoneService} from '../../phone-core.mjs';
import {currentPhoneHost,matrixMemoryStorage} from './phone-host-current.mjs';
import {phoneProfile,currentCalendar} from './phone-current.mjs';
import {chatKey} from '../../engine/controller.mjs';
import {bootPhone} from '../../phone-app.mjs';

const baseWorld={name:'青鸟之城',apps:['weibo','wallet','shop','food','album','music','map','calendar'],appNames:{wallet:'青鸟银行',weibo:'鸟鸣'},theme:{background:'#edf5ef',panel:'#fff',text:'#234',accent:'#328f78',radius:16},currency:{name:'云币',symbol:'¤',minorUnits:2},economy:{loan:{annualRateBps:400,terms:[2,4],periodDays:45,periodsPerYear:8,minAmount:10000,maxAmount:1000000},investments:[{id:'fund-1',name:'城市储蓄',annualRateBps:120,apr:0.012,description:'故事内计划'}],deliveryFees:{shop:137,food:211}},travel:{speeds:{walk:5}},places:[{id:'house',name:'青鸟公寓',x:0,y:0,known:true},{id:'garden',name:'天空花园',x:15,y:0,known:true}],catalog:[{id:'novel',name:'云间手札',price:2300,stock:3,kind:'physical',placeId:'house',tags:[]},{id:'noodle',name:'热汤面',price:1600,stock:9,kind:'food',placeId:'house',tags:[]}]};
const baseCharacter={name:'阿青',accounts:[{id:'main',name:'青鸟',handle:'bluebird',owned:true},{id:'friend',name:'朋友',handle:'friend',owned:false,personId:'person-2'}],wallet:{accounts:[{id:'cash',name:'零钱',balance:100000},{id:'savings',name:'青鸟银行卡',balance:900000}],defaultAccountId:'cash',fundingAccountId:'savings'},contacts:[{id:'person-2',name:'朋友'}],posts:[{id:'post-1',authorId:'friend',text:'今天在天空花园。',visibility:'public',mediaIds:[],createdAt:{year:2033,month:4,day:8,minute:840,totalMinutes:-90}}],position:'house'};
const profile=(w={},c={})=>{const {calendar={...currentCalendar(),month:4,day:8,hour:15,minute:30},...world}=w;return phoneProfile({worldId:'tisya-world-1',personId:'person-1',world:{...baseWorld,...world},character:{...baseCharacter,...c},calendar});};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function fixture({world={},character={},appId='home',initialize=true,slow=false}={}){
 let context={chatId:'life-dom',characterId:0,groupId:null,chatMetadata:{},chat:[]},selection='profile-1',app,saves=0,serial=0,nextWriteGate=null;
 const original=context,key=chatKey(context),win=new Window({url:'http://localhost/phone.html?chat='+encodeURIComponent(key)+'&app='+appId,settings:{disableIframePageLoading:true}}),doc=win.document;
 doc.body.innerHTML='<div id="tisya-phone-root" style="height:800px"></div>';Object.defineProperty(win,'indexedDB',{value:new IDBFactory(),configurable:true});
 const matrix=await currentPhoneHost({context,getContext:()=>context,profile:profile(world,character),storage:matrixMemoryStorage({onWrite:async()=>{saves++;if(nextWriteGate){const gate=nextWriteGate;nextWriteGate=null;gate.started=true;await gate.pending;}if(slow)await wait(25);}})}),storage=matrix.phoneStorage;
 const service=createPhoneService({seed:{accounts:{me:{name:'我'}},documents:[]},contextKey:key,storage,idFactory:()=>`life-dom-${++serial}`,onChange:()=>app?.refresh()});await service.init();if(initialize)await service.initLife(profile(world,character));
 const host={contextKey:()=>chatKey(context),selectionKey:()=>selection,service:async()=>service,open:()=>{},openIdentity:()=>{}};win.Tisya={phone:host};
 app=await bootPhone({win,doc});const root=app.getRoot?.();
 const settle=async()=>{await wait(5);await app.settled?.();await wait(5);};
 const click=async selector=>{const target=root.querySelector(selector);assert.ok(target,selector);target.click();await settle();};
 const input=(selector,value)=>{const target=root.querySelector(selector);assert.ok(target,selector);target.value=value;target.dispatchEvent(new win.Event('input',{bubbles:true}));return target;};
 const submit=async selector=>{root.querySelector(selector).dispatchEvent(new win.Event('submit',{bubbles:true,cancelable:true}));await settle();};
 return {win,doc,root,app,service,original,host,matrix,settle,click,input,submit,get saves(){return saves;},holdNextWrite(){const gate={started:false};gate.pending=new Promise(resolve=>{gate.release=resolve;});nextWriteGate=gate;return gate;},setSelection:value=>{selection=value;},switchChat:()=>{context={...context,chatId:'other',chatMetadata:{}};},close:()=>{app.dispose();return win.happyDOM.close();}};
}

export {fixture,wait};
