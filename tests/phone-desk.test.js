import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountPhoneDesk} from '../phone-desk.js';
import {createPhoneWorkspace} from '../engine/phone-workspace.mjs';
import {phonePersona} from '../engine/phone-prompt.mjs';
import {setTimeout as delay} from 'node:timers/promises';

function setup(t,life){
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);w.confirm=()=>true;
 const db={state:{tables:{}},contextKey:'story',revision:0},scope={key:'story',selection:'a',user:'远山'},calls=[];
 let reads=0,handle=async()=>'<reply><extra><sms>好。</sms></extra><archive/></reply>';
 const cards=Array.from({length:24},(_,i)=>({avatar:'avatar_'+i,name:'来客'+i}));
 cards[0].data={extensions:{tisya_phone:{format:'tisya.phone/1',apps:[{id:'news',name:'学报',type:'feed',items:[{title:'夜讯',body:'<strong>报导</strong>'}]}]}}};
 const service=createPhoneWorkspace({database:{read:async()=>{reads++;return structuredClone(db)},commit:async(p,guard)=>{
  guard();assert.equal(db.revision,p.expectedRevision);db.revision++;
  for(const {tableId,recordId,values,remove}of p.changes){
   const r=db.state.tables[tableId]??={};if(remove)delete r[recordId];else r[recordId]={values};
  }
  return structuredClone(db);
 }},getScope:()=>scope,getCards:()=>cards,connections:()=>[{id:'profile:aux',name:'副线',model:'aux'}],
 getPersona:async()=>phonePersona({prompts:{},story:{}},{},{}),request:async args=>{calls.push(args);return handle(args)}});
 const opened=[];
 const api=mountPhoneDesk(root,{service,...Object.fromEntries(['Chat','Network','Life','Identity'].map(k=>['open'+k,()=>opened.push(k)])),...(life?{openLife:life}:{})});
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
 return {db,api,$,all,click,type,wait,calls,saveRoute,opened,setHandler:fn=>handle=fn,reads:()=>reads};
}
test('a committed page refreshes notes and messages without a second database read',async t=>{
 const {click,$,type,saveRoute,reads}=setup(t);
 const submit=async label=>{const start=reads();await click(label);assert.equal(reads()-start,1,label)};
 await saveRoute();await click('备忘录');await click('新建备忘');type($('input'),'赶船');
 await submit('保存');await click(/^赶船/);await submit('删除');
 await click('桌面');await click('短信');await click(/^来客0/);
 type($('textarea'),'短信记录');await submit('记录发出');await submit('撤回末条');
 type($('textarea'),'开船了？');await submit('发送');assert.match($('.thread').textContent,/好。/);
});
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
 setHandler(async()=>'<reply><extra><sms>好梦。</sms></extra><archive/></reply>');await click('重试');assert.match($('.thread').textContent,/好梦/);assert.equal(calls.length,2);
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
 setHandler(async()=>'<reply><extra><sms>快到了。</sms></extra><archive/></reply>');await click('发送');
 assert.doesNotMatch(JSON.stringify(calls.at(-1).messages),/东港九号/);
});
test('an incoming local message can be reviewed offline and is never promoted without confirmation',async t=>{
 const {db,$,calls,click,type}=setup(t);
 await click('短信');await click(/^来客0/);type($('textarea'),'我住在码头七号。');await click('记录收到');
 await click('手动归档');assert.match($('.tisya-phone-archive-source').textContent,/码头七号/);
 assert.equal(db.state.tables.X_PHONE_DIRECTORY,undefined);
 await click('确认入档');assert.match($('output').textContent,/至少勾选/);
 type($('[aria-label="住址内容"]'),'码头七号');await click('确认入档');
 assert.equal(calls.length,0);assert.match($('.thread').textContent,/已保存 1 项/);
 const [row]=Object.values(db.state.tables.X_PHONE_DIRECTORY);assert.equal(row.values.address,'码头七号');
 assert.equal(row.values.origins.address,'手填');
 type($('textarea'),'晚安');await click('记录收到');await click('手动归档');
 assert.equal($('[aria-label="住址内容"]'),null);await click('忽略本条');assert.match($('.thread').textContent,/已忽略/);
});
test('the phone memo review may be accepted without changing a contact or the story',async t=>{
 const {db,$,calls,click,type}=setup(t);
 await click('短信');await click(/^来客0/);type($('textarea'),'周五见。');await click('记录收到');
 await click('手动归档');type($('[aria-label="约定内容"]'),'周五见面');type($('[aria-label="待办内容"]'),'带上车票');
 $('[aria-label="待办"]').click();await click('确认入档');
 assert.match($('.thread').textContent,/周五见面/);assert.doesNotMatch($('.thread').textContent,/带上车票/);
 assert.equal(calls.length,0);assert.deepEqual(Object.keys(db.state.tables),['X_PHONE_DESK']);
});
test('one phone turn delivers chat, an app update, optional aside and editable memo with selective contact storage',async t=>{
 const {db,$,all,click,type,calls,setHandler,saveRoute}=setup(t);await saveRoute();
 await click('短信');await click(/^来客0/);
 $('[aria-label="学报"]').click();$('[aria-label="缇斯亚吐槽"]').click();
 type($('textarea'),'明天在哪里见？');
 setHandler(async()=>'<reply><extra><sms>住址是码头七号，分机073。明早见。</sms><item n="1">校报新消息。</item><aside>很准时嘛。</aside></extra><archive>【手机纪要／1】\n1 交流：报了分机。\n2 约定：明早再见。\n【手机联络档案／1】\n2 电话：073\n3 住址：码头七号</archive></reply>');
 await click('发送');assert.equal(calls.length,1);
 const wire=calls[0].messages;
 assert.equal(wire.length,23);assert.match(wire[10].content,/1 学报/);assert.match(wire[10].content,/吐槽\] 开/);
 assert.match($('.thread').textContent,/很准时嘛/);assert.match($('.thread').textContent,/校报新消息/);
 assert.equal(db.state.tables.X_PHONE_DIRECTORY,undefined);
 await click('手机归档 · 待确认 4 项');const before=db.revision;
 type($('[aria-label="约定内容"]'),'明早去港口');$('[aria-label="住址"]').click();
 await click('确认入档');assert.equal(db.revision,before+1);
 const [contact]=Object.values(db.state.tables.X_PHONE_DIRECTORY);
 assert.equal(contact.values.phone_number,'073');assert.equal(contact.values.origins.phone_number,'短信归档');assert.ok(!contact.values.address);
 await click('桌面');await click('学报');assert.match($('main').textContent,/校报新消息/);
 await click('桌面');await click('短信');await click(/^来客0/);
 setHandler(async()=>'<reply><extra><sms>知道了。</sms></extra><archive/></reply>');
 type($('textarea'),'一言为定');await click('发送');
 assert.equal(calls.length,2);const next=calls[1].messages;
 assert.match(next[10].content,/明早去港口/);assert.doesNotMatch(next[10].content,/2 电话|073|学报/);
 assert.doesNotMatch(JSON.stringify(next),/很准时嘛|校报新消息/);assert.equal(all('.thread .in').length,2);
});

test('world shortcuts preserve the requested life app and deferred delivery never silently calls a model',async t=>{
 const apps=[];
 const {click,$,type,calls,all}=setup(t,id=>apps.push(id));
 for(const name of ['地图','日程','商城','外卖','钱包'])await click(name);
 assert.deepEqual(apps,['map','calendar','shop','food','wallet']);
 await click('短信');await click(/^来客0/);type($('textarea'),'先替我留票。');
 await click('随下轮正文');assert.equal(calls.length,0);assert.match($('main').textContent,/已留给下轮正文/);
 await click('撤回末条');type($('textarea'),'留到下一批');await click('等下次合批');
 await click('桌面');await click('更新方式');assert.match($('main').textContent,/等合批 1 条/);
 assert.equal($('input[type=number]').value,'0');await click('全部合批');
 assert.ok(all('select').every(n=>n.value==='aux'));
 await click('保存更新方式');assert.equal($('output').textContent,'已保存。');
 await click('桌面');await click('场外规划');assert.equal($('input[type=number]').value,'0');
 assert.ok(all('input[type=checkbox]').every(n=>!n.checked));assert.equal(calls.length,0);
});
