import test from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';
import {createCommunication,communicationMessages,mountCommunication,communicationScope,readTurnDirection,contractorMessages,appendContractorMessages,appendDeliveryMaterial,assertDeliveryTail,TURN_DIRECTION_KEY} from '../communication.js';
function fixture(){let c={saveChat:async()=>true,chatId:'one',characterId:0,characters:[{avatar:'a'}],chatMetadata:{},chat:[{is_user:false,mes:'旧候选',swipe_id:0}],userAvatar:'persona-a'},calls=[],saved=[],answer=async()=> '我听见了。';const service=createCommunication({getContext:()=>c,persist:async(_,s)=>{saved.push(structuredClone(s.meta));return true;},request:async(...args)=>{calls.push(args);return answer(...args);}});return {service,c,calls,saved,setContext:value=>c=value,setAnswer:value=>answer=value};}
test('pure OOC persists outside story, supplies reference and preserves untouched RP',async()=>{const f=fixture(),original=structuredClone(f.c.chat);f.service.setDraft('希望角色主动提要求');await f.service.talk();assert.deepEqual(f.c.chat,original);assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],'communication');assert.equal(f.calls[0][1].reference.text,'旧候选');assert.equal(f.service.view().turns.length,1);assert.equal(f.service.view().draft,'');assert.equal(f.saved.length,2);const built=communicationMessages(f.calls[0][1],'人格');assert.equal(built[0].content,'人格');assert.equal(JSON.parse(built.at(-1).content).text,'希望角色主动提要求');});
test('request failure, cancellation and changed candidate keep draft without late acceptance',async()=>{for(const scenario of ['failure','candidate','cancel']){const f=fixture();f.service.setDraft('原草稿');f.setAnswer(async()=>{if(scenario==='failure')throw Error('offline');if(scenario==='candidate')f.c.chat[0].swipe_id=1;else f.service.cancel();return '过期';});await assert.rejects(f.service.talk());assert.equal(f.service.view().draft,'原草稿');assert.equal(f.service.view().turns.length,0);assert.equal(f.service.busy(),false);}});
test('persona and chat drafts isolated, persistence restores same scope',async()=>{const f=fixture();f.service.setDraft('甲');await f.service.flush();f.c.userAvatar='persona-b';assert.equal(f.service.view().draft,'');f.service.setDraft('乙');await f.service.flush();f.c.userAvatar='persona-a';assert.equal(f.service.view().draft,'甲');const restored=createCommunication({getContext:()=>f.c,persist:async()=>true});assert.equal(restored.view().draft,'甲');f.setContext({...f.c,chatId:'two',chatMetadata:{}});assert.equal(f.service.view().draft,'');});
test('dynamic directions and reroll revisions stay before the locked three-rule delivery tail',()=>{
 const messages=[{role:'system',content:'[FLOW]\n[/FLOW]'},{role:'assistant',content:'[COMMIT.READY]\n[/COMMIT.READY]'},{role:'system',content:'[PREPARE_STEP]\n[/PREPARE_STEP]'},{role:'user',content:'[DELIVERY.NOW]\n开始响应吧。\n[/DELIVERY.NOW]'}],presentation={role:'system',content:'[RECORD.PRESENTATION]\n[/RECORD.PRESENTATION]'},directions=contractorMessages('重投仍保持第二人称');
 appendDeliveryMaterial(messages,[presentation]);appendContractorMessages(messages,directions);appendDeliveryMaterial(messages,[{role:'user',content:'revision-material'}]);assertDeliveryTail(messages);assert.deepEqual(messages.slice(-3).map(row=>row.content.match(/^\[([^\]]+)\]/)[1]),['COMMIT.READY','PREPARE_STEP','DELIVERY.NOW']);assert(messages.findIndex(row=>row===presentation)<messages.findIndex(row=>row.content.includes('[COMMIT.READY]')));assert.equal(messages.filter(row=>row===presentation).length,1);
 messages.push({role:'system',content:'后置内容'});assert.throws(()=>assertDeliveryTail(messages),error=>error.code==='DELIVERY_TAIL_ORDER');
});

test('combined request adds separate messages once and never appends note to RP',async()=>{const f=fixture();f.service.setDraft('别停在我的台词');await f.service.withStory('你好',async()=>{f.c.chat.push({is_user:true,mes:'你好'});const rows=await f.service.directions();assert.equal(rows.length,2);assert.equal(JSON.parse(rows[1].content).text,'别停在我的台词');f.service.ended(true);});assert.equal(f.c.chat.at(-1).mes,'你好');assert.equal(f.service.view().draft,'');assert.equal(f.service.view().feedback[0].messageId,1);assert.deepEqual(await f.service.directions(),[]);assert.equal(f.calls.length,0);});
test('combined wrong input, no dispatch, source mutation and send failure retain note',async()=>{for(const scenario of ['wrong','none','mutated','failed']){const f=fixture();f.service.setDraft('方向');await assert.rejects(f.service.withStory('你好',async()=>{if(scenario==='none')return;if(scenario==='failed')throw Error('network');if(scenario==='mutated')f.c.chat[0].mes='改了';f.c.chat.push({is_user:true,mes:scenario==='wrong'?'别的':'你好'});await f.service.directions();}));assert.equal(f.service.view().draft,'方向');assert.deepEqual(await f.service.directions(),[]);}});
test('cross-chat late response never enters new metadata',async()=>{const f=fixture(),old=f.c;f.service.setDraft('旧聊天');f.setAnswer(async()=>{f.setContext({...old,chatId:'two',chatMetadata:{},chat:[]});return '晚到';});await assert.rejects(f.service.talk());assert.equal(f.service.view().turns.length,0);f.setContext(old);assert.equal(f.service.view().draft,'旧聊天');});
test('mount isolates keyboard, leaves native composer and displays API text safely',async()=>{const w=new Window(),d=w.document;d.body.innerHTML='<div id="nonQRFormItems"><textarea id="send_textarea">RP草稿</textarea><button id="send_but">发送</button></div>';const f=fixture();let count=0,ui;const controller=createCommunication({getContext:()=>f.c,persist:async()=>true,request:async()=>'<img src=x onerror=bad()>',onChange:()=>ui?.refresh()});ui=mountCommunication(d,{controller,sendStory:async()=>count++});const input=d.querySelector('#tisya-contractor-input');input.value='评价';input.dispatchEvent(new w.Event('input'));let bubbled=0;d.addEventListener('keydown',()=>bubbled++);input.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));assert.equal(bubbled,0);ui.root.querySelector('select').value='talk';ui.root.querySelector('select').dispatchEvent(new w.Event('change'));d.querySelector('#send_but').click();await w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#send_textarea').value,'RP草稿');assert.equal(count,0);assert.equal(ui.root.querySelector('img'),null);assert.match(ui.root.textContent,/<img/);ui.dispose();assert.ok(d.querySelector('#send_but'));await w.happyDOM.abort();});
test('native send clears after durable dispatch and restores on stop or empty output',async()=>{
 for(const outcome of ['reply','stop','empty','rejected']){const f=fixture();f.service.setDraft('主动回答');await f.service.beginNative('我的 RP','normal',{});f.c.chat.push({is_user:true,mes:'我的 RP'});assert.equal(JSON.parse((await f.service.directions())[1].content).text,'主动回答');if(outcome==='reply')f.c.chat.push({is_user:false,mes:'角色回答'});if(outcome==='stop')await f.service.stopped();await f.service.finishNative(outcome!=='rejected');assert.equal(f.service.view().draft,outcome==='reply'?'':'主动回答');assert.equal(f.service.view().feedback.length,outcome==='reply'?1:0);assert.equal(f.c.chat[1].mes,'我的 RP');assert.equal(f.calls.length,0);}
});
test('minimized requirements keep draft and the original single composer',async()=>{const w=new Window(),d=w.document;d.body.innerHTML='<div id="nonQRFormItems"><textarea id="send_textarea">RP</textarea><button id="send_but">发送</button></div>';const f=fixture();f.service.setDraft('不要转述到结尾');const ui=mountCommunication(d,{controller:f.service});assert.equal(ui.root.open,false);assert.match(ui.root.querySelector('summary').textContent,/本轮要求 ·/);ui.root.open=true;ui.refresh();ui.root.open=false;ui.refresh();assert.equal(f.service.view().draft,'不要转述到结尾');assert.equal(d.querySelector('#send_textarea').value,'RP');assert.equal(ui.root.querySelectorAll('button').length,1);ui.dispose();await w.happyDOM.abort();});
test('the shortcut opens requirements without a collapsed row and preserves draft and sending mode when closed',async()=>{
 const w=new Window(),d=w.document;d.body.innerHTML='<div id="nonQRFormItems"><textarea id="send_textarea">原剧情草稿</textarea><button id="send_but">发送</button></div>';const f=fixture();f.service.setDraft('本轮要求仍在');const ui=mountCommunication(d,{controller:f.service});
 try{assert.ok(ui.trigger,'requirements exposes one movable shortcut');assert.equal(ui.root.hidden,true);assert.equal(ui.trigger.getAttribute('aria-expanded'),'false');assert.equal(ui.trigger.dataset.hasDraft,'true');assert.ok(ui.trigger.querySelector('svg'));
  ui.trigger.click();assert.equal(ui.root.hidden,false);assert.equal(ui.root.open,true);const mode=ui.root.querySelector('select');mode.value='talk';mode.dispatchEvent(new w.Event('change'));ui.trigger.click();assert.equal(ui.root.hidden,true);assert.equal(ui.trigger.textContent,'交流');assert.equal(ui.trigger.getAttribute('aria-expanded'),'false');
  ui.trigger.click();assert.equal(mode.value,'talk');assert.equal(d.querySelector('#tisya-contractor-input').value,'本轮要求仍在');assert.equal(d.querySelector('#send_textarea').value,'原剧情草稿');d.querySelector('#tisya-contractor-input').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(ui.root.hidden,true);assert.equal(d.activeElement,ui.trigger);assert.equal(f.service.view().draft,'本轮要求仍在');
  ui.trigger.click();ui.root.querySelector('summary').focus();ui.root.open=false;await w.happyDOM.whenAsyncComplete();assert.equal(ui.root.hidden,true);assert.equal(d.activeElement,ui.trigger);
 }finally{ui.dispose();assert.equal(d.querySelector('#tisya-communication-toggle'),null);await w.happyDOM.abort();}
});
test('a busy conversation can be folded and reopened to stop without dispatching another request',async()=>{
 const w=new Window(),d=w.document;d.body.innerHTML='<div id="nonQRFormItems"><textarea id="send_textarea">剧情</textarea><button id="send_but">发送</button></div>';const f=fixture();let release;f.setAnswer(()=>new Promise(resolve=>release=resolve));f.service.setDraft('待回复的交流');const ui=mountCommunication(d,{controller:f.service});
 try{assert.ok(ui.trigger);ui.trigger.click();ui.root.querySelector('select').value='talk';ui.refresh();d.querySelector('#send_but').click();for(let i=0;i<10&&!release;i++)await new Promise(resolve=>setImmediate(resolve));ui.refresh();assert.equal(f.calls.length,1);assert.equal(ui.trigger.dataset.busy,'true');assert.equal(ui.root.querySelector('textarea').disabled,true);
  ui.trigger.click();assert.equal(ui.root.hidden,true);ui.trigger.click();const cancel=ui.root.querySelector('button');assert.equal(cancel.hidden,false);cancel.click();release('迟到的回答');await w.happyDOM.whenAsyncComplete();assert.equal(f.calls.length,1);assert.equal(f.service.view().draft,'待回复的交流');assert.equal(f.service.view().turns.length,0);assert.equal(d.querySelector('#send_textarea').value,'剧情');
 }finally{ui.dispose();await w.happyDOM.abort();}
});
test('requirements travel with the user message through reload, branch, repeated tool payloads and rerolls',async()=>{
 const f=fixture();const note='不要替我说话\n</tisya> "保留停点"';f.service.setDraft(note);await f.service.beginNative('递出礼物','normal');f.c.chat.push({is_user:true,mes:'递出礼物',extra:{unrelated:3}});
 const directives=await f.service.directions();assert.equal(f.service.view().draft,'');assert.equal(readTurnDirection(f.c.chat[1]),note);assert.equal(f.c.chat[1].extra.unrelated,3);assert.equal(JSON.parse(directives[1].content).text,note);
 f.c.chat.push({is_user:false,mes:'回应',swipe_id:0});const payload=[{role:'user',content:'递出礼物'}];appendContractorMessages(payload,directives);appendContractorMessages(payload,await f.service.directions());assert.equal(payload.length,3);await f.service.finishNative(true);
 const branch={...f.c,chatId:'fork',chat:structuredClone(f.c.chat),chatMetadata:structuredClone(f.c.chatMetadata)};
 const restored=createCommunication({getContext:()=>branch,persist:async()=>true});for(const type of ['swipe','regenerate','continue']){await restored.beginNative('',type,{automatic_trigger:true});assert.equal(JSON.parse((await restored.directions())[1].content).text,note);}
 restored.setDraft('下一轮还没发的新要求');await restored.beginNative('','swipe');assert.equal(JSON.parse((await restored.directions())[1].content).text,note);assert.equal(restored.view().draft,'下一轮还没发的新要求');
 // Fresh normal input never recycles the old message's instructions.
 restored.setDraft('');await restored.beginNative('新的行动','normal');assert.deepEqual(await restored.directions(),[]);
 branch.chat.splice(1,1);await restored.beginNative('','swipe');assert.deepEqual(await restored.directions(),[]);
});
test('failed message persistence blocks dispatch without clearing the requirement draft',async()=>{
 const f=fixture();f.c.saveChat=async()=>{throw Error('磁盘失败');};f.service.setDraft('保留这条');await f.service.beginNative('行动','normal');f.c.chat.push({is_user:true,mes:'行动',extra:{file:{name:'附件'}}});await assert.rejects(f.service.directions(),/磁盘失败/);assert.equal(f.service.view().draft,'保留这条');assert.equal(f.c.chat[1].extra[TURN_DIRECTION_KEY],undefined);assert.equal(f.c.chat[1].extra.file.name,'附件');await f.service.stopped();
});
test('a stopped generation restores the consumed draft but keeps its saved message association',async()=>{
 const f=fixture();f.service.setDraft('停在回应之前');await f.service.beginNative('行动','normal');f.c.chat.push({is_user:true,mes:'行动'});await f.service.directions();assert.equal(f.service.view().draft,'');await f.service.stopped();assert.equal(f.service.view().draft,'停在回应之前');assert.equal(readTurnDirection(f.c.chat[1]),'停在回应之前');
});
test('OOC mode uses the one native send control, RP mode leaves native sending untouched',async()=>{
 const w=new Window(),d=w.document;d.body.innerHTML='<div id="nonQRFormItems"><textarea id="send_textarea">角色行动</textarea><button id="send_but">发送</button></div>';const f=fixture();let native=0;d.querySelector('#send_but').onclick=()=>native++;const ui=mountCommunication(d,{controller:f.service});f.service.setDraft('问问创作思路');ui.refresh();
 assert.equal([...ui.root.querySelectorAll('button')].filter(b=>!b.hidden).length,0);d.querySelector('#send_but').click();assert.equal(native,1);ui.root.querySelector('select').value='talk';ui.refresh();d.querySelector('#send_but').click();await w.happyDOM.whenAsyncComplete();assert.equal(native,1);assert.equal(f.calls.length,1);assert.equal(f.service.view().draft,'');assert.equal(d.querySelector('#send_textarea').value,'角色行动');ui.dispose();await w.happyDOM.abort();
});
test('changed or corrupt saved requirements stop replay instead of borrowing a neighbouring turn',async()=>{
 const f=fixture();f.c.chat.push({is_user:true,mes:'行动',extra:{[TURN_DIRECTION_KEY]:{format:'tisya.turn-direction/1',text:'方向'}}});await f.service.beginNative('','swipe');f.c.chat.at(-1).extra[TURN_DIRECTION_KEY].text='改了';await assert.rejects(f.service.directions(),/已变化/);f.c.chat.at(-1).extra[TURN_DIRECTION_KEY]={format:'wrong',text:'坏值'};await assert.rejects(f.service.beginNative('','swipe'),/损坏/);
});
test('stop during message save cannot consume the draft or dispatch a late request',async()=>{
 const f=fixture();let release;f.c.saveChat=()=>new Promise(r=>release=r);f.service.setDraft('仍在保存的要求');await f.service.beginNative('动作','normal');f.c.chat.push({is_user:true,mes:'动作'});const pending=f.service.directions();await f.service.stopped();release(true);await assert.rejects(pending,/已变化/);assert.equal(f.service.view().draft,'仍在保存的要求');assert.equal(readTurnDirection(f.c.chat[1]),'');
});

test('editing attached directions preserves RP and next-turn draft; clear and cold replay use saved new value',async()=>{
 const f=fixture(),message={is_user:true,mes:'角色行动',extra:{keep:{value:1},[TURN_DIRECTION_KEY]:{format:'tisya.turn-direction/1',text:'旧要求'}}};f.c.chat.push(message);f.service.setDraft('下一轮的草稿');
 await f.service.editDirection(message,'新要求','旧要求');assert.equal(message.mes,'角色行动');assert.deepEqual(message.extra.keep,{value:1});assert.equal(f.service.view().draft,'下一轮的草稿');
 const restored=createCommunication({getContext:()=>f.c,persist:async()=>true});await restored.beginNative('','normal',{automatic_trigger:true});assert.equal(JSON.parse((await restored.directions())[1].content).text,'新要求');
 await restored.editDirection(message,'','新要求');assert.equal(message.extra[TURN_DIRECTION_KEY],undefined);await restored.beginNative('','swipe');assert.deepEqual(await restored.directions(),[]);
});
test('attached-direction save failure and conflicts retain old metadata and allow exact retry',async()=>{
 const f=fixture(),message={is_user:true,mes:'角色行动',extra:{keep:1,[TURN_DIRECTION_KEY]:{format:'tisya.turn-direction/1',text:'旧'}}};f.c.chat.push(message);const old=structuredClone(message);
 f.c.saveChat=async()=>false;await assert.rejects(f.service.editDirection(message,'新','旧'),/未确认/);assert.deepEqual(message,old);
 f.c.saveChat=async()=>true;await assert.rejects(f.service.editDirection(message,'新','不对应'),/其他操作/);await f.service.editDirection(message,'新','旧');assert.equal(readTurnDirection(message),'新');
});
test('native rewrite edits attached direction before saving RP, keeps errors editable, and cancel discards only the unsaved note',async()=>{
 const {syncTurnDirectionEditor}=await import('../communication.js');const w=new Window(),d=w.document;d.body.innerHTML='<div class="mes"><div class="mes_text"><textarea class="edit_textarea">行动</textarea></div><button class="mes_edit_done">保存</button><button class="mes_edit_cancel">取消</button></div>';
 const f=fixture(),message={is_user:true,mes:'行动',extra:{[TURN_DIRECTION_KEY]:{format:'tisya.turn-direction/1',text:'原要求'}}};f.c.chat.push(message);const node=d.querySelector('.mes'),errors=[];let saves=0;
 node.querySelector('.mes_edit_done').onclick=()=>{saves++;assert.equal(readTurnDirection(message),'新要求');};syncTurnDirectionEditor(d,node,message,{controller:f.service,onError:e=>errors.push(e.message)});
 const note=node.querySelector('.tisya-turn-direction-editor textarea');note.value='新要求';f.c.saveChat=async()=>false;node.querySelector('.mes_edit_done').click();await w.happyDOM.whenAsyncComplete();assert.equal(saves,0);assert.equal(note.value,'新要求');assert.equal(note.disabled,false);assert.match(errors[0],/未确认/);
 f.c.saveChat=async()=>true;node.querySelector('.mes_edit_done').click();await w.happyDOM.whenAsyncComplete();assert.equal(saves,1);note.value='未保存';node.querySelector('.mes_edit_cancel').click();assert.equal(readTurnDirection(message),'新要求');await w.happyDOM.abort();
});

test('native early preparation snapshots the note before the user row exists, then final payload durably binds it once',async()=>{
 const f=fixture();f.service.setDraft('本轮要求');await f.service.beginNative('新的行动','normal');
 const early=await f.service.directions({prepare:true});assert.equal(JSON.parse(early[1].content).text,'本轮要求');assert.equal(f.service.view().draft,'本轮要求');assert.equal(f.c.chat.length,1);
 f.c.chat.push({is_user:true,mes:'新的行动'});const actual=await f.service.directions();assert.deepEqual(actual,early);assert.equal(readTurnDirection(f.c.chat.at(-1)),'本轮要求');assert.equal(f.service.view().draft,'');assert.deepEqual(await f.service.directions(),early);
});


test('an unfinished old-chat request cannot lock or clear a new chat generation',async()=>{
 const f=fixture(),old=f.c;let release;const pending=new Promise(resolve=>release=resolve);
 f.service.setDraft('旧聊天要求');const oldRun=f.service.withStory('旧行动',()=>pending);await new Promise(resolve=>setImmediate(resolve));assert.equal(f.service.busy(),true);
 const next={...old,chatId:'two',chatMetadata:{},chat:[]};f.setContext(next);f.service.contextChanged();assert.equal(f.service.busy(),false);
 f.service.setDraft('新聊天要求');await f.service.beginNative('新行动','normal');next.chat.push({is_user:true,mes:'新行动'});await f.service.directions();assert.equal(f.service.busy(),true);
 release();await assert.rejects(oldRun,/宿主未发送|聊天|生成|变化/);assert.equal(f.service.busy(),true);assert.equal(f.service.view().draft,'');assert.equal(next.chatId,'two');
 await f.service.stopped();assert.equal(f.service.busy(),false);f.setContext(old);assert.equal(f.service.view().draft,'旧聊天要求');
});

test('plain delivery stays last with a custom root, user directions and worldbook examples',async()=>{
 const {compilePrompts,baseline}=await import('../engine/config.mjs');
 const compiled=compilePrompts(baseline,{tags:{reply:'result.v2'},prompts:{},story:{userName:'甲',play:{choices:{}}}},{});
 const tail=compiled.layerPlan.entries.filter(row=>row.enabled).slice(-3).map(({role,content})=>({role,content}));
 const example={role:'user',content:'书中例子 [DELIVERY.NOW]，保持原文。'},late={role:'system',content:'补充资料'};
 const messages=[example,...tail,late];
 assert.match(tail[2].content,/完整的<result\.v2>闭合块/);
 assert.throws(()=>assertDeliveryTail(messages,compiled),{code:'DELIVERY_TAIL_ORDER'});
 appendContractorMessages(messages,contractorMessages('看看街市'));
 appendDeliveryMaterial(messages,[late]);
 assertDeliveryTail(messages,compiled);
 assert.deepEqual(messages.slice(-3),tail);
 assert.equal(messages[0],example);
 assert.equal(messages.filter(row=>row===late).length,1);
 const bad=[[...tail,tail[2]],tail.slice(0,2),[tail[0],tail[2],tail[1]],[tail[1],tail[2]],[...tail.slice(0,2),{...tail[2],role:'system'}],[...tail.slice(0,2),{...tail[2],content:tail[2].content.replace('result.v2','reply')}]];
 for(const rows of bad)assert.throws(()=>assertDeliveryTail(rows,compiled),{code:'DELIVERY_TAIL_ORDER'});
});
