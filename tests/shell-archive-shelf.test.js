import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,click,waitForShell,unexpectedErrors} from './shell-fixture.js';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';

test('welcome opens saved people with no live chat, world book, binding or model call',async()=>{
 const f=await setup({welcome:true}),owner_ref='contractor:shelf';
 f.ctx.extensionSettings.tisya_engine={owner_ref};
 const e=new Runtime(initializeState(catalog,{session_ref:'雪港',branch_ref:'main',owner_ref}));
 e.newRecord('T_CHAR_DOSSIER',{name:'雪梨',true_name:'HIDDEN'},'person');
 await f.matrixStorage.set(crypto.randomUUID(),{state:e.data,local_revision:1});
 const doc=f.w.document,root=()=>doc.querySelector('#tisya-archive-shelf');
 await click(f,'menu');await click(f,'archive-shelf');
 await waitForShell(()=>root()?.textContent.includes('雪港'),'saved story on welcome');
 root().querySelector('.tisya-shelf-row').click();
 await waitForShell(()=>root()?.textContent.includes('雪梨'),'saved person');
 root().querySelector('.tisya-shelf-row').click();
 await waitForShell(()=>root()?.textContent.includes('保存人物 YAML'),'person export');
 assert.doesNotMatch(root().textContent,/HIDDEN|带入当前故事/);
 assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 assert.ok(!f.ctx.chatMetadata?.tisya_engine);
});

test('from the actual destination atlas, search a detached save by name, preview and adopt exactly one independent person',async()=>{
 const f=await setup({nativePresets:true}),{matrix,worldDrawer}=f.w.Tisya;
 const owner_ref=f.ctx.extensionSettings.tisya_engine.owner_ref;
 const id=crypto.randomUUID(),e=new Runtime(initializeState(catalog,{owner_ref,session_ref:'已离开的海港',branch_ref:'main'}));
 e.newRecord('T_CHAR_DOSSIER',{name:'青禾',diction:'雨停了么？',true_name:'HIDDEN_SOURCE'},'source-id');
 await f.matrixStorage.set(id,{state:e.data,local_revision:3});
 const head=await f.matrixStorage.stat(id),before=await matrix.readDatabase(),player=matrix.config.read().story.userBinding;
 const d=f.w.document,atlas=()=>d.querySelector('.tw-atlas')?.shadowRoot;
 const shelf=()=>d.querySelector('#tisya-archive-shelf');
 const action=op=>atlas()?.querySelector('[data-transfer="'+op+'"]');
 const btn=text=>[...shelf()?.querySelectorAll('button')??[]].find(b=>b.textContent.includes(text));
 const wait=async predicate=>{
  for(let i=0;i<600;i++){if(predicate())return;await new Promise(r=>setTimeout(r,50))}
  assert.fail('Unreached shelf action '+[shelf(),atlas()].map(el=>el?.querySelector('[role=status]')?.textContent).join(' '));
 };
 try{
  await worldDrawer.open('atlas');atlas().querySelector('[data-import-person]').click();action('shelf').click();
  await wait(()=>btn('跨档找人'));
  const input=shelf().querySelector('input[type=search]');input.value='青禾';btn('跨档找人').click();
  await wait(()=>btn('青禾'));btn('青禾').click();
  await wait(()=>btn('带入当前故事'));btn('带入当前故事').click();
  await wait(()=>action('save'));assert.doesNotMatch(atlas().textContent,/HIDDEN_SOURCE/);
  assert.equal((await matrix.readDatabase()).revision,before.revision);
  action('save').click();action('save').click();await wait(()=>action('view'));
  const after=await matrix.readDatabase();
  assert.equal(after.revision,before.revision+1);
  const selected=Object.entries(after.state.tables.T_CHAR_DOSSIER).filter(([,r])=>r.values.name==='青禾');
  assert.equal(selected.length,1);assert.notEqual(selected[0][0],'source-id');
  assert.equal(selected[0][1].values.diction,'雨停了么？');
  assert.deepEqual(await f.matrixStorage.stat(id),head);
  assert.deepEqual(matrix.config.read().story.userBinding,player);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('confirming deletion in the home menu removes the native conversation and keeps the saved person and events available',async()=>{
 const owner_ref='contractor:shelf-deletion',owner=crypto.randomUUID();
 let removed=false;
 const f=await setup({welcome:'existing',configureContext:async(ctx,{window:w,matrixStorage})=>{
  ctx.extensionSettings.tisya_engine={owner_ref};
  ctx.characters=ctx.characters.slice(0,1);
  const e=new Runtime(initializeState(catalog,{session_ref:'旧港',branch_ref:'main',owner_ref}));
  e.newRecord('T_CHAR_DOSSIER',{name:'小满'},'person');
  e.newRecord('T_DYN_EVENTS',{title:'港口停航'},'event');
  await matrixStorage.set(owner,{state:e.data,local_revision:4});
  const fetch=w.fetch;
  w.fetch=async(url,...args)=>String(url)==='/api/characters/chats'?{ok:true,json:async()=>removed?[]:[{file_name:'旧港.jsonl',mes:'旧故事'}]}:fetch(url,...args);
  w.fixture.deleteCharacterChatByName=async(id,name)=>{assert.equal(id,0);assert.equal(name,'旧港');removed=true;};
 }});
 const d=f.w.document,head=await f.matrixStorage.stat(owner);
 d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();
 await click(f,'directory-delete');
 assert.match(d.querySelector('.tisya-directory-warning').textContent,/本地存档库会保留/);
 await click(f,'directory-delete-confirm');
 await waitForShell(()=>removed&&!d.querySelector('[data-home-chat]'),'native chat removed');
 await click(f,'menu');await click(f,'archive-shelf');
 const shelf=()=>d.querySelector('#tisya-archive-shelf');
 await waitForShell(()=>shelf()?.textContent.includes('旧港'),'deleted conversation still has a save');
 shelf().querySelector('.tisya-shelf-row').click();
 await waitForShell(()=>shelf()?.textContent.includes('小满'),'person still found');
 Array.from(shelf().querySelectorAll('button')).find(b=>b.textContent.startsWith('历史')).click();
 await waitForShell(()=>shelf()?.textContent.includes('港口停航'),'events retained');
 assert.deepEqual(await f.matrixStorage.stat(owner),head);
 assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
});
