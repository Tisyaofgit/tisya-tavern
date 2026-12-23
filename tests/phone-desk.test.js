import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountTurnReview} from '../engine/turn-review-ui.mjs';
import {reviewFixture} from './fixtures/pet-review.mjs';
import {mountPhoneDesk} from '../phone-desk.js';
import {createPhoneWorkspace} from '../engine/phone-workspace.mjs';
import {phonePersona} from '../engine/phone-prompt.mjs';
import {setTimeout as delay} from 'node:timers/promises';

function setup(t,life,mediaReader=null){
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
 const api=mountPhoneDesk(root,{service,mediaReader,...Object.fromEntries(['Chat','Network','Life','Identity'].map(k=>['open'+k,()=>opened.push(k)])),...(life?{openLife:life}:{})});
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
 return {db,api,service,$,all,click,type,wait,calls,saveRoute,opened,setHandler:fn=>handle=fn,reads:()=>reads};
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
test('the in-screen composer keeps advanced actions local and archives only delivered messages',async t=>{
 const {service,db,$,calls,click,type}=setup(t);
 await click('短信');await click(/^来客0/);
 const screen=$('.tisya-phone-media-screen'),input=$('[aria-label="写短信"]');
 assert.ok(screen.contains(input));assert.ok(screen.contains($('.tisya-phone-compose-row .primary')));
 assert.equal($('.tisya-phone-compose-tray').hidden,true);
 await click('更多');assert.equal($('.tisya-phone-compose-tray').hidden,false);
 await click('拍一拍');assert.equal(input.value,'〔拍一拍〕');assert.equal($('.tisya-phone-compose-tray').hidden,true);
 type(input,'我住在码头七号。');await click('更多');await click('记录收到');
 assert.doesNotMatch($('main').textContent,/手动归档|手机归档/);
 assert.doesNotMatch($('.thread').textContent,/手动归档|手机归档/);
 const {sessions}=await service.archiveMessages('story');assert.equal(sessions.length,1);
 const read=()=>service.archiveMessages('story',sessions[0].thread);
 assert.equal((await read()).rows[0].text,'我住在码头七号。');
 type($('textarea'),'未送达');await click('更多');await click('随下轮正文');
 assert.equal((await read()).rows.length,1);await click('更多');await click('撤回末条');
 assert.equal((await read()).rows.length,1);await click('更多');await click('撤回末条');
 assert.equal((await service.archiveMessages('story')).sessions.length,0);
 assert.equal(calls.length,0);assert.deepEqual(Object.keys(db.state.tables),['X_PHONE_DESK']);
});
async function openArchive(t,f){
 const doc=f.$('main').ownerDocument,fixture=reviewFixture();fixture.state.contextKey='story';
 const ui=mountTurnReview(doc,{service:fixture.service,openDesk:()=>({...f.service,dispose(){}})});t.after(()=>ui.dispose());await ui.ready;
 const get=s=>ui.root.querySelector(s);
 get('.tisya-review-notice').click();await ui.refresh();
 get('.tisya-review-tabs button:nth-child(2)').click();
 const fold=get('.tisya-phone-archive');
 assert.ok(!fold.open);assert.doesNotMatch(fold.textContent,/码头|CANARY/);
 fold.open=true;
 await f.wait(()=>fold.querySelector('button'));fold.querySelector('button').click();
 await f.wait(()=>fold.querySelector('.review-paper'));
 return fold;
}
test('private archive is lazy, paged, literal, cleared on collapse and scoped',async t=>{
 const f=setup(t),{service,db,reads,calls}=f;
 for(let i=0;i<21;i++)await service.record('builtin/sms',service.catalog.contacts[0].key,'<img>CANARY'+i,'in');
 const before=reads(),version=db.revision,fold=await openArchive(t,f);
 assert.equal(reads()-before,2);assert.match(fold.textContent,/CANARY20/);assert.equal(fold.querySelector('img'),null);
 assert.doesNotMatch(fold.textContent,/CANARY19/);fold.querySelectorAll('button')[1].click();
 await f.wait(()=>fold.textContent.includes('CANARY19'));assert.doesNotMatch(fold.textContent,/CANARY20/);
 await assert.rejects(service.archiveMessages('other'),{code:'PHONE_DESK_CHANGED'});
 fold.open=false;await f.wait(()=>!fold.querySelector('.review-paper'));assert.doesNotMatch(fold.textContent,/CANARY/);
 assert.equal(calls.length,0);assert.equal(db.revision,version);
});
test('one phone turn delivers chat, an app update, optional aside and a memo, contacts stay opt-in at central review',async t=>{
 const f=setup(t),{db,$,all,click,type,calls,setHandler,saveRoute}=f;await saveRoute();
 await click('短信');await click(/^来客0/);
 $('[aria-label="学报"]').click();$('[aria-label="缇斯亚吐槽"]').click();
 type($('textarea'),'明天在哪里见？');
 setHandler(async()=>'<reply><extra><sms>住址是码头七号，分机073。明早见。</sms><item n="1">校报新消息。</item><aside>很准时嘛。</aside></extra><archive>【手机纪要／1】\n1 交流：报了分机。\n2 约定：明早再见。\n【手机联络档案／1】\n2 电话：073\n3 住址：码头七号</archive></reply>');
 await click('发送');assert.equal(calls.length,1);
 const wire=calls[0].messages;
 assert.equal(wire.length,23);assert.match(wire[10].content,/1 学报/);assert.match(wire[10].content,/吐槽\] 开/);
 assert.match($('.thread').textContent,/很准时嘛/);assert.match($('.thread').textContent,/校报新消息/);
 assert.equal(db.state.tables.X_PHONE_DIRECTORY,undefined);
 assert.doesNotMatch($('.thread').textContent,/手动归档|手机归档/);
 const before=db.revision,fold=await openArchive(t,f);
 assert.match(fold.textContent,/明早再见/);assert.match(fold.textContent,/随下次归档生效/);
 const option=fold.querySelector('input');assert.equal(option.checked,false);option.click();
 const apply=[...fold.querySelectorAll('button')].find(n=>n.textContent==='补入所选空项');
 await apply.onclick();assert.equal(db.revision,before+1);
 const [contact]=Object.values(db.state.tables.X_PHONE_DIRECTORY);
 assert.equal(contact.values.phone_number,'073');assert.equal(contact.values.origins.phone_number,'短信归档');assert.ok(!contact.values.address);
 await click('桌面');await click('学报');assert.match($('main').textContent,/校报新消息/);
 await click('桌面');await click('短信');await click(/^来客0/);
 setHandler(async()=>'<reply><extra><sms>知道了。</sms></extra><archive/></reply>');
 type($('textarea'),'一言为定');await click('发送');
 assert.equal(calls.length,2);const next=calls[1].messages;
 assert.doesNotMatch(next[10].content,/明早再见/);assert.doesNotMatch(next[10].content,/2 电话|073|学报/);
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

test('planner preference switch requires design, persists on this desk and resets on disconnect',async t=>{
 const {click,$,calls}=setup(t);
 await click('场外规划');
 const check=()=>$('[aria-label="规划联动用户偏好"]'),route=()=>$('[aria-label="规划专用连接"]');
 const choose=value=>{const picker=route();picker.value=value;picker.onchange()};
 assert.ok(check().disabled&&!check().checked);choose('profile:aux');
 const design=()=>$('[aria-label="启用设计规划、世界纲要与实施进度"]');
 design().click();assert.equal(check().disabled,false);check().click();await click('保存规划设置');
 assert.ok(check().checked);await click('桌面');await click('场外规划');assert.ok(check().checked);
 choose('');assert.ok(check().disabled&&!check().checked);
 design().click();await click('保存规划设置');assert.equal(check().checked,false);assert.equal(calls.length,0);
});

test('planning desk displays closed items while a turn with no eligible topic can save feedback alone',async t=>{
 const {click,$,all,type,service,calls}=setup(t);
 const page=service.companion,original=await page.preferences();
 let written;
 const data={...original,options:{...original.options,design:true},design:{时间主线锚:[]},
  plan:{章节:[],伏笔:[],人物:[]},outline:{条目:[]},closed:[{条目:'渡船',状态:'改道',变化:'改走岸边'}],
  progress:{at:{count:4},rows:[],topics:[],paragraphs:1,note:''}};
 page.preferences=async()=>structuredClone(data);
 page.editProgress=async(rows,note)=>{written={rows,note};data.progress.note=note};
 await click('场外规划');
 assert.match($('main').textContent,/本版已收手/);
 assert.match($('main').textContent,/改走岸边/);
 assert.ok(!all('button').some(n=>n.textContent==='添一条进度'));
 const note=all('label').find(n=>n.textContent.includes('给下次规划的反馈'))?.querySelector('textarea');assert.ok(note);type(note,'只想散步');
 await click('保存进度与反馈');
 assert.deepEqual(written,{rows:[],note:'只想散步'});assert.equal(calls.length,0);
});

test('the progress form warns about old pending work without erasing it or making a model call',async t=>{
 const {service,click,all,type,calls}=setup(t),page=service.companion;
 const view=await page.preferences();
 const record={条目:'船',状态:'失效',变化:'船已开',未决:'买票',段号:[1],关联节点:[]};
 page.preferences=async()=>({...view,progress:{at:{count:1},note:'',rows:[record],topics:[{编号:'船',节点:[]}],paragraphs:1}});
 await click('场外规划');
 const warning=all('p').find(el=>el.textContent.includes('未决栏还有内容'));
 const pick=all('select').find(el=>el.getAttribute('aria-label')==='实施状态');
 const pending=all('label').find(n=>n.textContent.includes('未决、偏离或新条件')).querySelector('textarea');
 const set=label=>{pick.value=label;pick.dispatchEvent(new pick.ownerDocument.defaultView.Event('change'))};
 assert.equal(warning.hidden,false);set('受阻');assert.equal(warning.hidden,true);
 set('改道');assert.equal(warning.hidden,false);assert.equal(pending.value,'买票');
 type(pending,'');assert.equal(warning.hidden,true);
 assert.equal(record.未决,'买票');assert.equal(calls.length,0);
});

test('the planning form shows cited paragraphs and the last action locally, updating on edits',async t=>{
 const {service,click,all,type,calls}=setup(t),page=service.companion;
 const base=await page.preferences();
 const evidence=['她把信递过去。','<img src=x>他还没拆信。','她站在门边。'];
 const record={条目:'甲',状态:'兑现',变化:'他拆了信。',未决:'',段号:[1],关联节点:[]};
 let saved;
 page.preferences=async ({reviewProgress}={})=>{
  assert.equal(reviewProgress,true);
  return {...base,progress:{at:{count:1},note:'',input:'只送信。',rows:[record],topics:[{编号:'甲',节点:[]},{编号:'乙',节点:[]}],paragraphs:3},
   review:{paragraphs:evidence,targets:[{编号:'甲',收手:'送到。'},{编号:'乙',收手:'回信。'}]}};
 };
 page.editProgress=async(rows,note)=>{saved={rows,note}};
 await click('场外规划');
 const box=all('details').find(el=>el.textContent.includes('核对所引段落'));
 assert.ok(box);assert.doesNotMatch(box.textContent,/递过去/);
 const emit=(el,name)=>el.dispatchEvent(new el.ownerDocument.defaultView.Event(name));
 box.open=true;emit(box,'toggle');
 assert.match(box.textContent,/递过去.*站在门边/);
 const field=all('label').find(x=>x.textContent.includes('成稿段号')).querySelector('input');
 type(field,'2、2、3、9');
 assert.equal(box.textContent.split('站在门边').length,2);
 assert.match(box.textContent,/段号超出本轮/);assert.match(box.textContent,/还没拆信/);
 assert.doesNotMatch(box.textContent,/递过去/);assert.equal(box.querySelector('img'),null);
 type(field,'2');
 const topic=all('select').find(el=>el.getAttribute('aria-label')==='条目编号');
 topic.value='乙';emit(topic,'change');
 assert.match(all('fieldset').at(-1).textContent,/收手条件.*回信/);
 await click('保存进度与反馈');
 assert.deepEqual(saved,{rows:[{...record,条目:'乙',段号:[2]}],note:''});
 assert.equal(calls.length,0);
});

test('planned goals, settled work and archived lines remain distinct, paged, read-only and on demand',async t=>{
 const {service,click,all,$,calls}=setup(t),page=service.companion;
 const base=await page.preferences();
 const view={...base,options:{...base.options,design:true},closed:[{条目:'甲',状态:'改道',变化:'已经改道'}],
  design:{时间主线锚:[]},plan:{章节:[],人物:[],伏笔:[],主线:'旧方向',引导:'旧的下一拍'},
  outline:{已落实:['已收信','已收信'],条目:[{编号:'甲',方向:'旧方向',收手:'开船'}]}};
 page.preferences=async()=>view;
 let n=0;
 page.archiveReview=async token=>{
  n++;assert.equal(token,base.token);
  return {主线:[],支线:[{线:'渡口',事件:['e01']}],个人线:[],伏笔池:[],意象池:[],核销:[],待核:[],
   事件:Array.from({length:10},(_,i)=>({编号:'e0'+(i+1),轮:i+1,段:'P1',核心意象:'票根'+(i+1)+'。',结果:'已归航'}))};
 };
 await click('场外规划');
 assert.equal(n,0);
 const text=$('main').textContent;
 assert.equal(text.split('已收信').length,2);
 assert.match(text,/本版条目已全部收手/);
 assert.doesNotMatch(text,/旧的下一拍|本版仍可推进/);
 await click('核对正式归档');assert.equal(n,1);
 const reveal=name=>{
  const box=all('details').find(x=>x.textContent.includes(name));assert.ok(box,name);
  box.open=true;box.dispatchEvent(new box.ownerDocument.defaultView.Event('toggle'));return box;
 };
 assert.match(reveal('支线 · 1').textContent,/渡口.*已归航/);
 const images=reveal('事件中的意象');
 assert.match(images.textContent,/票根10。/);assert.doesNotMatch(images.textContent,/票根1。/);
 await click('显示更早的记录');
 assert.match(images.textContent,/票根1。/);
 assert.equal(images.textContent.split('票根10。').length,2);
 assert.equal(n,1);assert.equal(calls.length,0);
});

test('a received voice note keeps a transcript and reads only the clicked message using its contact',async t=>{
 const heard=[];
 const {click,$,type}=setup(t,null,{stop(){},play:input=>heard.push(input)});
 await click('短信');await click(/^来客0/);type($('textarea'),'【语音】到站了。');await click('记录收到');
 const b=$('.bubble.in .tisya-phone-speak');assert.equal(b.textContent,'▶ 语音');
 assert.equal($('.bubble.in details summary').textContent,'转文字');
 assert.equal($('.bubble.in details .prose').textContent,'到站了。');
 b.onclick({isTrusted:false});assert.equal(heard.length,0);
 b.onclick({isTrusted:true});assert.equal(heard.length,1);
 assert.equal(heard[0].text,'到站了。');assert.ok(heard[0].contact);
 type($('textarea'),'回复。');await click('记录发出');
 assert.equal($('.bubble.out .tisya-phone-speak'),null);
});

test('a mixed reply expands only its own voice when the host has no TTS, and gallery remembers a per-thread choice',async t=>{
 const {click,$,all,type,calls,service}=setup(t);
 await click('短信');await click(/^来客0/);type($('textarea'),'〔拍一拍〕\n〔语音｜8秒〕别跑。\n往左看。');
 await click('记录收到');
 assert.equal($('.tisya-phone-media-pat').textContent,'来客0 拍了拍你');
 assert.equal(all('.tisya-phone-media-time').length,1);
 const speak=$('.tisya-phone-voice-play');
 await speak.onclick({isTrusted:false});assert.equal($('.bubble details').open,false);
 await speak.onclick({isTrusted:true});assert.equal($('.bubble details').open,true);
 assert.equal($('.bubble .prose').textContent,'别跑。');assert.equal(calls.length,0);
 await click('换装');await click('星海');await click('仅此会话');await click('保存图库与外观');
 const {profile}=await service.media();
 assert.equal(profile.background,null);assert.equal(Object.values(profile.threads)[0].background.id,'stars');
 await click('拍一拍');assert.equal($('textarea').value,'〔拍一拍〕');
 assert.equal(calls.length,0);
});
