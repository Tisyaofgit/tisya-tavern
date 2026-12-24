import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {readingLibrary} from '../reader-library.js';
import {inspectMessage,mountMessageReader} from '../reader.js';
import {capture,validate} from '../model.js';
import {sha256} from '../engine/common.mjs';
import {createChapterShelf,historyHints,chapterRecords} from '../chapter-library.js';
import {safeDataInspection} from '../inspection-report.js';

const message=(title,extra='')=>({is_user:false,mes:'<reply><task/><anchor phase="before"/><title>'+title+'|雨夜|港口|镜海</title><body>1 '+title+'正文。</body><anchor phase="after"/><extra>'+extra+'</extra><cells/><vars/><archive/><actions>出发|选择哨兵|探路</actions></reply>'});
const play='<theater title="纸船">一只猫。</theater>';
const mail='【信件：甲|乙】\n等你靠岸。';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<120;i++){if(fn())return;await wait(5)}assert.fail('chapter UI timed out')}
function fixture(t,chat,options={}){
 const w=new Window(),d=w.document,root=d.createElement('div');
 d.body.append(root);
 t.after(()=>w.happyDOM.abort());
 const ctx={chat,chatMetadata:{},getCurrentChatId:()=>ctx.id,id:'a'},calls=[];
 const chapters={document:d,project:m=>m,inspect:inspectMessage,peek:async()=>null,bulletins:()=>[],...options};
 const base={context:()=>ctx,validate,capture:i=>capture(ctx,i),openReader:(...a)=>calls.push(a)};
 const lib=readingLibrary({...base,chapters});
 function read(index,filter='all',opts={}){
  const token=base.capture(index),library=lib.forMessage(token,{filter});
  return mountMessageReader(d,root,{source:token.text,message:token.message,library,formatBody:s=>s,getPresentation:chapters.getPresentation,...opts});
 }
 return {w,d,ctx,root,lib,calls,read,shelf:createChapterShelf({...base,...chapters})};
}

test('章节按所选回复排序，按类型跨过无关楼层，保留信件和正文，选择永不入册',async t=>{
 const chat=[message('灯塔',play),{mes:'私人输入',is_user:true},message('暗潮',mail),{mes:'SYSTEM',is_system:true},{role:'tool',mes:'TOOL'},message('归航',play)];
 chat.at(-1).swipes=['另一候选',chat.at(-1).mes];chat.at(-1).swipe_id=1;
 const {lib,root,read,calls,w}=fixture(t,chat);
 const close=lib.mount(root,new AbortController().signal,5);
 const list=()=>[...root.querySelectorAll('[data-chapter-floor]')].map(n=>n.dataset.chapterFloor);
 await until(()=>list().length);
 assert.deepEqual(list(),['1','3','6']);
 assert.doesNotMatch(root.innerText,/私人输入|另一候选|选择哨兵|SYSTEM|TOOL/);
 const picker=root.querySelector('select');
 picker.value='type:theater';picker.dispatchEvent(new w.Event('change'));
 assert.deepEqual(list(),['1','6']);
 root.querySelector('[data-chapter-floor]').click();
 assert.equal(calls[0][3].filter,'type:theater');close();
 const single=read(0,'type:theater');
 await until(()=>root.querySelector('.tisya-chapter-nav'));
 assert.ok(root.querySelector('.tisya-theater-reader').shadowRoot.textContent.includes('一只猫'));
 assert.doesNotMatch(root.querySelector('.tisya-reader-panel').textContent,/灯塔正文|选择哨兵/);
 assert.equal(root.querySelector('button.action,[data-reader-tab=actions]'),null);
 root.querySelector('.tisya-chapter-nav button:last-child').click();
 assert.equal(calls.at(-1)[0].id,5);assert.equal(calls.at(-1)[3].filter,'type:theater');single.dispose();
 const mixed=read(2);await until(()=>root.querySelector('.tisya-chapter-nav'));
 assert.match(root.querySelector('.tisya-reader-panel').textContent,/暗潮正文.*等你靠岸/s);
 assert.equal(root.querySelector('.tisya-journey-mail-open'),null);mixed.dispose();
 const body=read(2,'body');await until(()=>root.querySelector('.tisya-chapter-nav'));
 assert.equal(root.querySelector('[data-chapter-type]'),null);body.dispose();
});

test('新增扩展直接继承目录、筛选与翻页。位置隐藏不删已收录的正文附录',async t=>{
 const chat=Array.from({length:13},(_,i)=>message('海'+i,'<chess>第七局</chess>'));
 const {lib,root,ctx,shelf}=fixture(t,chat,{getPanels:()=>[{id:'chess',name:'棋谱'}]});
 const close=lib.mount(root,new AbortController().signal,12);
 await until(()=>root.querySelector('[data-chapter-floor]'));
 assert.equal(root.querySelectorAll('[data-chapter-floor]').length,3);
 assert.equal(root.querySelector('option[value="type:chess"]').textContent,'棋谱');
 root.querySelector('.tisya-chapter-nav button').click();
 assert.equal(root.querySelectorAll('[data-chapter-floor]').length,10);
 assert.deepEqual(lib.report(),{status:'available',chapters:13,extensions:13,failed:0});
 const rows=await shelf.load();ctx.chat[1].swipe_id=1;
 assert.throws(()=>shelf.open(rows[1]),/变化/);
 await assert.rejects(shelf.load(),/变化/);
 ctx.id='b';assert.throws(()=>shelf.open(rows[0]),/变化/);close();
});

test('历史分组只按原楼层、分支、摘要和当前可见结果归类，每个查询都释放',async t=>{
 const a=message('渡口'),b=message('下一天');a.extra={tisya_engine:{uid:'uid'}};b.extra={tisya_engine:{uid:'another'}};
 const ref={branch:'main',entry_id:'uid',host_message_sha256:sha256(a.mes)};
 const db={state:{runtime:{sources:{k:ref}},tables:{T_DYN_EXTENSION_BLOCKS:{a:{metadata:{extension_group:{},source_key:{source_pointer:{source_key:'k'}}}}}}}};
 const rows=[{origin:{source:'k'},items:[{kind:'forum',text:'原帖'}]}];
 let opened=0,released=0;
 const {shelf}=fixture(t,[a,b],{readHistory:()=>historyHints(db,rows),getPresentation:async m=>{
  opened++;assert.equal(m,a);return {audienceEntries:['danmaku'],dispose(){released++}};
 }});
 await shelf.load();
 assert.deepEqual(shelf.select('type:forum').map(x=>x.floor),[1]);
 assert.deepEqual(shelf.select('type:danmaku').map(x=>x.floor),[1]);
 assert.equal(opened,1);assert.equal(released,1);
 db.state.runtime.scope={branch_ref:'other'};assert.equal(historyHints(db,rows).size,0);
 const reference={tableId:'T_DYN_EXTENSION_BLOCKS',recordId:'id',snapshotId:'past'};
 const p={reference,kind:'theater',value:{title:'夜'},contextKey:'k',allowed:true};
 assert.deepEqual(chapterRecords({contextKey:'k',projections:[p]}),[{kind:'theater',reference}]);
 assert.deepEqual(chapterRecords({contextKey:'k',projections:[{...p,allowed:false}]}),[]);
});

test('历史手机只读本轮可核对的快照，不挂载在线手机或输出底稿',async t=>{
 const {read,root}=fixture(t,[message('信号','<phone>PRIVATE_RAW</phone>')],{readPhone:async()=>[{label:'旧消息',text:'昨日来信'}]});
 const ui=read(0,'type:phone');await until(()=>root.querySelector('.tisya-chapter-nav'));
 assert.match(root.querySelector('.tisya-reader-panel').textContent,/昨日来信/);
 assert.equal(root.querySelector('iframe'),null);assert.doesNotMatch(root.textContent,/PRIVATE_RAW/);ui.dispose();
});

test('切换时回收迟到的权限结果，拒绝陈旧目录，章节诊断不带原文',async t=>{
 let release,dispose=0,version=0;
 const {root,lib}=fixture(t,[message('PRIVATE_TITLE','<theater title="纸船">@record</theater>')],{
  getVersion:()=>version,getPresentation:()=>new Promise(done=>{release=done})
 });
 const close=lib.mount(root,new AbortController().signal,0);
 await until(()=>release);version++;
 release({audienceEntries:['forum'],dispose(){dispose++}});
 await until(()=>dispose);assert.equal(root.querySelector('[data-chapter-floor]'),null);close();
 const data=safeDataInspection({chapterHistory:{chapters:7,extensions:2,failed:1,why:'PRIVATE_TITLE'}});
 assert.deepEqual(data.chapterHistory,{status:'error',chapters:7,extensions:2,failed:1,error:'CHAPTER_PARTIAL'});
 assert.doesNotMatch(JSON.stringify(data),/PRIVATE_TITLE/);
});

test('自动建档只在原会话重读，保留筛选并回收失效的呈现',async t=>{
 let resolve,freed=0,version=0;
 const updated=new Set();
 const {root,lib,read,ctx,calls,w}=fixture(t,[message('归航',play)],{
  subscribe:fn=>{updated.add(fn);return ()=>updated.delete(fn)},getVersion:()=>version,
  getPresentation:()=>new Promise(done=>{resolve=done})
 });
 const emit=()=>{version++;for(const fn of updated)fn()};
 const close=lib.mount(root,new AbortController().signal,0);
 await until(()=>root.querySelector('[data-chapter-floor]'));
 const picker=root.querySelector('select');picker.value='type:theater';picker.dispatchEvent(new w.Event('change'));
 emit();await until(()=>root.querySelector('[data-chapter-floor]'));
 assert.equal(root.querySelector('select').value,'type:theater');close();
 const view=read(0,'type:theater');await until(()=>resolve);emit();
 resolve({dispose(){freed++}});await until(()=>calls.length===1);
 assert.equal(calls[0][3].filter,'type:theater');assert.equal(freed,1);view.dispose();
 const old=read(0);emit();ctx.id='b';ctx.chatMetadata={};await wait(95);
 assert.equal(calls.length,1);assert.equal(lib.report().chapters,0);old.dispose();
 assert.equal(updated.size,0);
});

test('世界的章节按单封、单场收录，保持返回位置并拒绝已失效的楼层',async t=>{
 const letter=mail+'\n【信件：丙|乙】\n另一封来信。';
 const {d,ctx,root,lib,calls}=fixture(t,[message('清晨',letter),message('夜航',play+'\n<theater title="回信">第二场。</theater>'),{is_user:true,mes:'不收录'}]);
 const latest=lib.latest();
 assert.equal(latest.ordinal,2);assert.equal(latest.title,'夜航');assert.equal(latest.place,'港口');
 latest.open();assert.equal(calls.pop()[3].novel,true);
 const ui=lib.mountWorld(root,'./');
 await ui.ready;
 const select=key=>root.querySelector('[data-collection="'+key+'"]').click();
 const entries=()=>[...root.querySelectorAll('.tg-entry')];
 assert.equal(entries().length,2);
 assert.doesNotMatch(root.textContent,/不收录|选择哨兵/);
 for(const [kind,word,other] of [['letter','另一封来信','等你靠岸'],['theater','第二场','一只猫']]){
  select(kind);
  assert.equal(entries().length,2);
  root.scrollTop=43;
  entries()[0].click();
  const [token,,,page]=calls.pop();
  assert.equal(page.item.type,kind);
  const target=d.createElement('div');d.body.append(target);
  const view=mountMessageReader(d,target,{source:token.text,library:lib.forMessage(token,page),formatBody:x=>x});
  await until(()=>target.querySelector('.tisya-chapter-heading strong'));
  const visible=kind==='theater'?target.querySelector('.tisya-theater-reader').shadowRoot.textContent:target.textContent;
  assert.ok(visible.includes(word));assert.ok(!visible.includes(other));
  assert.equal(target.querySelector('[data-reader-tab]'),null);
  view.dispose();target.remove();
  assert.equal(root.scrollTop,43);
  assert.equal(root.querySelector('[aria-pressed=true]').dataset.collection,kind);
 }
 ctx.chatMetadata={};
 entries()[0].click();assert.equal(calls.length,0);
 assert.throws(()=>latest.open());
 ui.dispose();assert.equal(root.childElementCount,0);
});

test('公开论坛按帖收进章节，详情只读，不将位置指令、私有栏或其它帖子混入',async t=>{
 const extra='@POSITION:after-body\n<forum source_key="F1" name="晨报">'+
  '<post id="1" author="甲" title="候船"><text>靠岸了</text><reply floor="1" author="乙">看见了</reply></post>'+
  '<post id="2" author="丙" title="启航"><text>下一班</text><reply floor="2" author="丁">等我一下</reply>'+
  '<reply floor="3" visibility="private">HIDDEN_REPLY</reply></post>'+
  '<post visibility="private" title="HIDDEN_POST"><text>HIDDEN_TEXT</text></post></forum>';
 const {lib,d,root,calls}=fixture(t,[message('近海',extra)]);
 const ui=lib.mountWorld(root,'./');await ui.ready;
 root.querySelector('[data-collection="forum"]').click();
 const entries=[...root.querySelectorAll('.tg-entry')];
 assert.equal(entries.length,2);assert.doesNotMatch(root.textContent,/HIDDEN|@POSITION/);
 assert.match(entries[0].textContent,/启航.*晨报.*1 条回复/);
 entries[0].click();const [token,,,page]=calls.pop();
 const target=d.createElement('div');d.body.append(target);
 const view=mountMessageReader(d,target,{source:token.text,library:lib.forMessage(token,page),formatBody:x=>x});
 await until(()=>target.querySelector('.tisya-forum-snapshot'));
 const stage=target.querySelector('.tisya-forum-snapshot').shadowRoot;
 assert.match(stage.querySelector('article').textContent,/启航丙.*下一班/);
 assert.match(stage.querySelectorAll('article')[1].textContent,/丁.*2 楼.*等我一下/);
 assert.doesNotMatch(stage.querySelector('section').textContent,/靠岸了|HIDDEN|@POSITION/);
 assert.equal(stage.querySelector('form,textarea,.tisya-forum-tools'),null);
 stage.querySelector('.tisya-forum-bar button').click();
 assert.equal(stage.querySelectorAll('.tisya-forum-card').length,2);
 view.dispose();ui.dispose();
});

test('章节目录为公开动态使用中文名称',async t=>{
 const {shelf}=fixture(t,[message('街角','<news>甲</news><notice>乙</notice><rumor>丙</rumor><messages>丁</messages><settlement>戊</settlement>')]);
 await shelf.load();
 assert.deepEqual(['news','notice','rumor','messages','settlement'].map(k=>shelf.names.get(k)),['新闻','公告','风闻','留言','结算']);
});
