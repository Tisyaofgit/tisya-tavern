import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountPhoneDesk} from '../phone-desk.js';
import {createPhoneWorkspace} from '../engine/phone-workspace.mjs';
import {phonePersona} from '../engine/phone-prompt.mjs';
import {setTimeout as delay} from 'node:timers/promises';

function setup(t){
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);w.confirm=()=>true;
 const db={state:{tables:{}},contextKey:'story',revision:0},scope={key:'story',selection:'a',user:'远山'},calls=[];
 let handle=async()=>'<reply><body>好。</body></reply>';
 const cards=Array.from({length:24},(_,i)=>({avatar:'avatar_'+i,name:'来客'+i}));
 cards[0].data={extensions:{tisya_phone:{format:'tisya.phone/1',apps:[{id:'news',name:'学报',type:'feed',items:[{title:'夜讯',body:'<strong>报导</strong>'}]}]}}};
 const service=createPhoneWorkspace({database:{read:async()=>structuredClone(db),commit:async(p,guard)=>{
  guard();assert.equal(db.revision,p.expectedRevision);db.revision++;
  for(const {tableId,recordId,values,remove}of p.changes){
   const r=db.state.tables[tableId]??={};if(remove)delete r[recordId];else r[recordId]={values};
  }
  return structuredClone(db);
 }},getScope:()=>scope,getCards:()=>cards,connections:()=>[{id:'profile:aux',name:'副线',model:'aux'}],
 getPersona:async()=>phonePersona({prompts:{},story:{}},{},{}),request:async args=>{calls.push(args);return handle(args)}});
 const opened=[];
 const api=mountPhoneDesk(root,{service,...Object.fromEntries(['Chat','Network','Life','Identity'].map(k=>['open'+k,()=>opened.push(k)]))});
 t.after(async()=>{api.dispose();await w.happyDOM.abort()});
 const $=s=>root.shadowRoot.querySelector(s),all=s=>[...root.shadowRoot.querySelectorAll(s)];
 const wait=async pred=>{for(let i=0;i<400;i++){if(pred())return;await delay(3)}assert.fail('timeout '+$('main')?.textContent.slice(-230))};
 const click=async label=>{
  const b=all('button').find(n=>typeof label==='string'?n.textContent===label:label.test(n.textContent));
  assert.ok(b,'missing '+label+' '+$('main')?.textContent.slice(-220));b.click();
  await wait(()=>!$('main')?.hasAttribute('aria-busy'));await delay(1);
 };
 const type=(node,value)=>{node.value=value;node.dispatchEvent(new w.Event('input'))};
 const saveRoute=async()=>{await click('辅 API');$('select').value='profile:aux';await click('保存连接')};
 return {db,api,$,all,click,type,wait,calls,saveRoute,opened,setHandler:fn=>handle=fn};
}
test('desk batch preview stays local, uses stable original numbers across pages and preserves hand edits',async t=>{
 const {db,api,$,all,click,type,calls}=setup(t);
 await click('通讯录');await click('初始化填表');assert.equal(all('.entry').length,20);
 await click('清空选择');assert.match(all('.entry')[0].textContent,/远山.*本人/);await click('下一页');assert.equal(all('.entry').length,5);
 await click(/^来客21/);assert.match($('main').textContent,/档案／23/);
 type($('article input:nth-child(1)'),'来客二十一');
 type(all('article input')[1],'123');type(all('article input')[2],'南街');
 await click('保留到预览');assert.equal(api.requestLeave().allowed,false);assert.equal(db.revision,0);
 await click('确认入档');assert.equal(db.revision,1);assert.equal(Object.keys(db.state.tables.X_PHONE_DIRECTORY).length,1);
 type($('section input'),'123');await click(/^来客二十一/);assert.equal(all('article input')[2].value,'南街');
 assert.equal(calls.length,0);
});
test('phone apps, literal news, route to native UI, editing notes and tasks and package install',async t=>{
 const {click,$,type,opened,calls}=setup(t);
 for(const label of ['常规聊天','社交网络','生活应用','世界与身份'])await click(label);
 assert.deepEqual(opened,['Chat','Network','Life','Identity']);
 await click('学报');await click(/^夜讯/);assert.equal($('.prose').textContent,'<strong>报导</strong>');assert.equal($('.prose strong'),null);await click('桌面');
 await click('备忘录');await click('新建备忘');type($('input'),'约定');type($('textarea'),'明早');await click('保存');
 await click(/^约定/);assert.equal($('textarea').value,'明早');await click('删除');await click('桌面');
 await click('待办');await click('新增待办');type($('input'),'浇花');$('input[type=checkbox]').click();await click('保存');
 assert.match($('main').textContent,/已完成 · 浇花/);await click('桌面');
 await click('应用管理');await click('填入示例');await click('预览应用');await click('确认安装');await click('港口简报');await click(/^渡船时刻/);assert.match($('main').textContent,/九点开船/);
 await click('桌面');await click('应用管理');await click('移除');assert.equal(calls.length,0);
});
test('SMS UI distinguishes local records, manual sends, failure, retry and stop',async t=>{
 const {click,$,type,calls,saveRoute,setHandler,wait}=setup(t);await saveRoute();
 await click('短信');await click(/^来客0/);type($('textarea'),'你好');await click('记录收到');assert.equal(calls.length,0);
 setHandler(async()=>{throw Error('private')});type($('textarea'),'晚安');await click('发送');assert.match($('main').textContent,/重试/);assert.doesNotMatch($('main').textContent,/private/);
 setHandler(async()=>'<reply><body>好梦。</body></reply>');await click('重试');assert.match($('.thread').textContent,/好梦/);assert.equal(calls.length,2);
 setHandler(({signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))));
 type($('textarea'),'明天见');const sent=click('发送');await wait(()=>calls.length===3);await click('停止');await sent;
 await click('撤回末条');assert.doesNotMatch($('.thread').textContent,/明天见/);
});
test('auxiliary preview is paged, persists only after explicit review and keeps addresses out of later requests',async t=>{
 const {db,click,$,calls,setHandler,saveRoute}=setup(t);await saveRoute();
 await click('通讯录');await click('初始化填表');assert.match($('main').textContent,/请求 2 次/);
 setHandler(async()=>'<reply><cells>【手机联络档案／'+(calls.length===1?2:21)+'】\n3 住址：东港九号</cells></reply>');
 await click('辅助填表');assert.equal(calls.length,2);assert.match($('main').textContent,/辅助拟填 · 东港九号/);
 assert.equal(db.state.tables.X_PHONE_DIRECTORY,undefined);await click('确认入档');
 assert.equal(Object.values(db.state.tables.X_PHONE_DIRECTORY).filter(r=>r.values.origins.address==='辅助拟填').length,2);
 await click('桌面');await click('短信');await click(/^来客0/);$('textarea').value='到家了？';
 setHandler(async()=>'<reply><body>快到了。</body></reply>');await click('发送');
 assert.doesNotMatch(JSON.stringify(calls.at(-1).messages),/东港九号/);
});
