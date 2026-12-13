import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {readFileSync} from 'node:fs';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url),'utf8'));
import {mountMatrixIdentity} from '../engine/identity-ui.mjs';
import {createStoryIdentity} from '../engine/identity.mjs';
import {createConfiguration} from '../engine/config.mjs';
import {createIdentityService} from '../user-identity-service.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
const button = (root, text) => [...root.querySelectorAll('button')].find(node => node.textContent === text);
const input = (f, selector, value, event = 'input') => {
 const node = f.root.querySelector(selector);
 assert(node, selector);
 if (node.type === 'checkbox') node.checked = value;
 else node.value = value;
 node.dispatchEvent(new f.window.Event(event));
 return node;
};

async function fixture({rolesUnavailable = false,slotHost} = {}) {
 const window = new Window(), root = window.document.createElement('div');
 window.document.body.append(root);
 const books = {'基点书': [{uid: 7, name: '【角色】已有角色', content: '原角色内容', enabled: false}]};
 let active = 'a', failSettings = false, failConfig = false, failBinding = false, failChat = false, settingsHook = () => {};
 const calls = {settings: 0, config: 0, chat: 0, worldbook: 0, profile: 0};
 const ctx = {
  extensionSettings: {}, chatMetadata: {}, chatId: 'chat-a', characterId: 0, name1: '甲',
  powerUserSettings: {
   personas: {a: '甲', b: '乙'},
   persona_descriptions: {a: {description: '甲的心愿'}, b: {description: '乙的心愿'}},
   persona_description: '甲的心愿'
  },
  loadWorldInfo: async name => ({entries: Object.fromEntries((books[name] ?? []).map(row => [row.uid, {...row, comment: row.name}]))})
 };
 const config = createConfiguration({getContext: () => ctx, persist: async () => {calls.config++; if (failConfig) throw Error('配置磁盘失败'); return true;}});
 const saveConfig = config.save;
 config.save = async next => {if (failBinding && next.story.userBinding) throw Error('绑定磁盘失败'); return saveConfig(next);};
 const helper = {
  getWorldbookNames: async () => Object.keys(books),
  getWorldbook: async name => structuredClone(books[name]),
  createWorldbook: async (name, entries) => {calls.worldbook++; books[name] = entries.map((row, uid) => ({...row, uid})); return true;},
  updateWorldbookWith: async (name, update) => {calls.worldbook++; books[name] = update(books[name]).map((row, index) => ({...row, uid: row.uid ?? index + 100}));}
 };
 const identity = createIdentityService({
  slotHost,getContext: () => ctx, getAvatar: () => active,
  applyActive: (id, name) => {active = id; ctx.name1 = name; ctx.powerUserSettings.persona_description = ctx.powerUserSettings.persona_descriptions[id].description;},
  persistSettings: async () => {calls.settings++; if (failSettings) throw Error('身份磁盘失败'); await settingsHook(); return true;},
  persistChat: async () => {calls.chat++; return !failChat;}
 });
 const saveProfile = identity.saveProfile;
 identity.saveProfile = async next => {calls.profile++; return saveProfile(next);};
 const runtime=new Runtime(initializeState(catalog));runtime.newRecord('T_CHAR_DOSSIER',{name:'已有角色'},'7');runtime.newRecord('T_SYS_ENTITIES',{kind:'character'},'7');
 const database={read:async()=>({state:structuredClone(runtime.data),revision:0,contextKey:'chat-a'}),commit:async()=>{throw Error('本组身份范围测试不应写入人物档案');}};
 const roles = rolesUnavailable
  ? {database:true,ensureBook: async () => {}, list: async () => {throw Error('世界书服务未连接');}}
  : createStoryIdentity({config, getContext: () => ctx, getHelper: () => helper,database});
 let view, closed = 0, native = 0;
 const mount = () => mountMatrixIdentity(window.document, root, {identity, config, roles, onClose: () => {assert.equal(view.requestLeave().allowed, true); closed++;}, onNative: () => {assert.equal(view.requestLeave().allowed, true); native++;}});
 view = mount(); await view.ready;
 return {
  window, root, ctx, identity, config, roles, books, calls, get view() {return view;}, active: () => active,
  closed: () => closed, native: () => native,
  failSettings: value => {failSettings = value;}, failConfig: value => {failConfig = value;},
  failBinding: value => {failBinding = value;}, failChat: value => {failChat = value;},
  onSettingsSave: callback => {settingsHook = callback;},
  async reopen() {view.dispose(); view = mount(); await view.ready;},
  async dispose() {view.dispose(); await window.happyDOM.abort();}
 };
}

test('Matrix identity has one persistent save/cancel pair including unavailable role sources', async () => {
 for (const rolesUnavailable of [false, true]) {
  const f = await fixture({rolesUnavailable});
  try {
   assert.equal(f.root.querySelectorAll('footer').length, 1);
   assert.deepEqual([...f.root.querySelector('footer').querySelectorAll('button')].map(node => node.textContent), ['取消修改', '保存']);
   assert.equal([...f.root.querySelectorAll('button')].filter(node => /保存|创建并绑定|继续完成身份切换|使用此用户身份/.test(node.textContent)).length, 1);
   assert.equal(f.view.state().dirty, false);
   if (rolesUnavailable) assert.match(f.root.textContent, /当前表单暂不可读：世界书服务未连接/);
  } finally {await f.dispose();}
 }
});

test('native identity scope options remain drafts and save character and global bindings once',async()=>{
 const f=await fixture();try{
  f.ctx.characters=[{avatar:'card.png'}];await f.view.discardDraft();
  input(f,'[data-identity-picker]','b','change');await tick();input(f,'[data-identity-scope="character"]',true,'change');input(f,'[data-identity-scope="global"]',true,'change');
  assert.equal(f.active(),'a');assert.equal(f.ctx.powerUserSettings.default_persona,undefined);assert.equal(f.ctx.powerUserSettings.persona_descriptions.b.connections,undefined);assert.equal(f.calls.settings,0);
  assert.equal(await f.view.saveDraft(),true,f.root.textContent);assert.equal(f.active(),'b');assert.equal(f.ctx.chatMetadata.persona,'b');assert.equal(f.ctx.powerUserSettings.default_persona,'b');assert.deepEqual(f.ctx.powerUserSettings.persona_descriptions.b.connections,[{type:'character',id:'card.png'}]);assert.equal(f.view.state().dirty,false);
  const writes=f.calls.settings;assert.equal(await f.view.saveDraft(),true);assert.equal(f.calls.settings,writes);
 }finally{await f.dispose();}
});

test('scope binding recovery completes the same submission without reapplying native selection',async()=>{
 const f=await fixture();try{
  f.ctx.groupId=11;await f.view.discardDraft();let selections=0;const select=f.identity.select;f.identity.select=async input=>{selections++;return select(input);};
  input(f,'[data-identity-picker]','b','change');await tick();input(f,'[data-identity-scope="character"]',true,'change');input(f,'[data-identity-scope="global"]',true,'change');f.failChat(true);
  assert.equal(await f.view.saveDraft(),false);assert.equal(selections,1);assert.equal(f.ctx.powerUserSettings.tisya_identity_pending.id,'b');assert.equal(f.view.state().dirty,true);
  f.failChat(false);assert.equal(await f.view.saveDraft(),true,f.root.textContent);assert.equal(selections,1);assert.equal(f.ctx.powerUserSettings.tisya_identity_pending,undefined);assert.deepEqual(f.ctx.powerUserSettings.persona_descriptions.b.connections,[{type:'group',id:11}]);assert.equal(f.ctx.powerUserSettings.default_persona,'b');assert.equal(f.view.state().dirty,false);
 }finally{await f.dispose();}
});

test('one save commits name, wish choices and existing role binding and reads them back on reopen', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-name]', '新的甲');
  input(f, '[data-identity-wish]', '完整新心愿\n空格 与标点。');
  input(f, '[data-wish-option="W00"]', true, 'change');
  input(f, '[data-avatar-mode]', 'bound', 'change');
  input(f, '[data-role-entry]', '7', 'change'); await f.view.settled();
  assert.deepEqual(f.calls, {settings: 0, config: 0, chat: 0, worldbook: 0, profile: 0});
  assert.equal(await f.view.saveDraft(), true);
  assert.equal(f.ctx.powerUserSettings.personas.a, '新的甲');
  assert.equal(f.ctx.powerUserSettings.persona_descriptions.a.description, '完整新心愿\n空格 与标点。');
  assert.deepEqual(f.config.read().story.play.choices.W, ['W00', 'W07']);
  assert.deepEqual(f.config.read().story.userBinding, {database:true,entityId:'7',dossierId:'7'});
  assert.equal(f.view.state().dirty, false);
  await f.reopen();
  assert.equal(f.root.querySelector('[data-identity-name]').value, '新的甲');
  assert.equal(f.root.querySelector('[data-identity-wish]').value, '完整新心愿\n空格 与标点。');
  assert.equal(f.root.querySelector('[data-role-entry]').value, '7');
 } finally {await f.dispose();}
});

test('identity selection is a draft until save and cancellation performs no persistence', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-picker]', 'b', 'change'); await tick();
  assert.equal(f.active(), 'a'); assert.equal(f.calls.settings, 0); assert.equal(f.calls.chat, 0);
  assert.equal(f.root.querySelector('[data-identity-wish]').value, '乙的心愿');
  assert.equal(f.view.state().dirty, true);
  await f.view.discardDraft();
  assert.equal(f.root.querySelector('[data-identity-picker]').value, 'a');
  assert.equal(f.active(), 'a'); assert.equal(f.view.state().dirty, false);
  input(f, '[data-identity-picker]', 'b', 'change'); await tick();
  assert.equal(await f.view.saveDraft(), true);
  assert.equal(f.active(), 'b'); assert.equal(f.ctx.chatMetadata.persona, 'b');
 } finally {await f.dispose();}
});

test('switching identities and leaving use one prompt, preserve drafts on stay, and do not auto-commit the next identity', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-wish]', '甲的未保存内容');
  input(f, '[data-identity-picker]', 'b', 'change'); await tick();
  assert.equal(f.root.querySelectorAll('[role="dialog"]').length, 1);
  assert.equal(await f.view.confirmLeave(), false);
  assert.equal(f.root.querySelectorAll('[role="dialog"]').length, 1);
  await button(f.root, '继续编辑').onclick(); await tick();
  assert.equal(f.root.querySelector('[data-identity-wish]').value, '甲的未保存内容');
  assert.equal(f.root.querySelector('[data-identity-picker]').value, 'a');
  input(f, '[data-identity-picker]', 'b', 'change'); await tick();
  await button(f.root, '保存并切换').onclick(); await tick();
  assert.equal(f.ctx.powerUserSettings.persona_descriptions.a.description, '甲的未保存内容');
  assert.equal(f.active(), 'a');
  assert.equal(f.root.querySelector('[data-identity-picker]').value, 'b');
  assert.equal(f.view.state().dirty, true);
  const leaving = button(f.root, '返回').onclick(); await tick();
  await button(f.root, '放弃修改').onclick();
  assert.equal(await leaving, true); assert.equal(f.closed(), 1); assert.equal(f.active(), 'a');
 } finally {await f.dispose();}
});

test('cancel discards every unsaved field without changing source data or creating roles', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-name]', '未存姓名'); input(f, '[data-identity-wish]', '未存心愿');
  input(f, '[data-wish-option="W00"]', true, 'change');
  input(f, '[data-avatar-mode]', 'ensemble', 'change');
  assert.equal(await f.view.discardDraft(), true);
  assert.equal(f.root.querySelector('[data-identity-name]').value, '甲');
  assert.equal(f.root.querySelector('[data-avatar-mode]').value, 'unbound');
  assert.equal(f.root.querySelector('[data-wish-option="W00"]').checked, false);
  assert.deepEqual(f.calls, {settings: 0, config: 0, chat: 0, worldbook: 0, profile: 0});
 } finally {await f.dispose();}
});


test('partial profile success preserves the rest of the draft and retry does not write the profile twice', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-wish]', '已确认的心愿'); input(f, '[data-wish-option="W00"]', true, 'change');
  input(f, '[data-avatar-mode]', 'ensemble', 'change');
  f.failConfig(true);
  assert.equal(await f.view.saveDraft(), false);
  assert.equal(f.calls.profile, 1); assert.equal(f.ctx.powerUserSettings.persona_descriptions.a.description, '已确认的心愿');
  assert.equal(f.root.querySelector('[data-avatar-mode]').value, 'ensemble');
  assert.equal(f.view.state().dirty, true); assert.match(f.root.querySelector('footer').textContent, /已保存.*心愿/);
  f.failConfig(false);
  assert.equal(await f.view.saveDraft(), true); assert.equal(f.calls.profile, 1);
  assert.equal(f.config.read().story.userMode, 'ensemble'); assert.equal(f.view.state().dirty, false);
 } finally {await f.dispose();}
});


test('concurrent configuration changes reject the entire save before changing the native profile', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-name]', '不能覆盖'); input(f, '[data-avatar-mode]', 'ensemble', 'change');
  const external = f.config.read(); external.tags.body = 'externalbody'; await f.config.save(external);
  assert.equal(await f.view.saveDraft(), false);
  assert.equal(f.calls.profile, 0); assert.equal(f.ctx.powerUserSettings.personas.a, '甲');
  assert.equal(f.root.querySelector('[data-identity-name]').value, '不能覆盖');
  assert.equal(f.config.read().tags.body, 'externalbody');
  await f.view.discardDraft(); assert.equal(f.view.state().dirty, false);
 } finally {await f.dispose();}
});

test('a chat switch during role preflight preserves drafts and cannot save them into the next chat', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-name]', '原聊天草稿'); input(f, '[data-avatar-mode]', 'bound', 'change');
  input(f, '[data-role-entry]', '7', 'change'); await f.view.settled();
  const list = f.roles.list;
  f.roles.list = async book => {const rows = await list(book); f.ctx.chatId = 'chat-b'; return rows;};
  assert.equal(await f.view.saveDraft(), false);
  assert.equal(f.calls.profile, 0); assert.equal(f.calls.config, 0); assert.equal(f.calls.chat, 0);
  assert.equal(f.root.querySelector('[data-identity-name]').value, '原聊天草稿');
  assert.equal(f.config.read().story.userBinding, null);
 } finally {await f.dispose();}
});

test('interrupted identity switching resumes through the same save button after reopen', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-picker]', 'b', 'change'); await tick(); f.failChat(true);
  assert.equal(await f.view.saveDraft(), false); assert.equal(f.identity.hasPending(), true);
  assert.equal(f.view.state().dirty, true);
  await f.reopen();
  assert.equal(f.root.querySelectorAll('footer button').length, 2);
  assert.equal(button(f.root, '继续完成身份切换'), undefined);
  f.failChat(false); assert.equal(await f.view.saveDraft(), true);
  assert.equal(f.identity.hasPending(), false); assert.equal(f.ctx.chatMetadata.persona, 'b');
  assert.equal(f.view.state().dirty, false);
 } finally {await f.dispose();}
});

test('unavailable role sources still allow the native identity draft to be saved', async () => {
 const f = await fixture({rolesUnavailable: true});
 try {
  input(f, '[data-identity-picker]', 'b', 'change'); await tick();
  assert.equal(f.active(), 'a'); assert.equal(await f.view.saveDraft(), true); assert.equal(f.active(), 'b');
  assert.match(f.root.textContent, /当前表单暂不可读：世界书服务未连接/);
 } finally {await f.dispose();}
});

test('failed native profile persistence retains the complete draft and retries the same values', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-name]', '重试姓名'); input(f, '[data-identity-wish]', '重试心愿');
  input(f, '[data-wish-option="W00"]', true, 'change'); input(f, '[data-avatar-mode]', 'ensemble', 'change');
  f.failSettings(true); assert.equal(await f.view.saveDraft(), false);
  assert.equal(f.ctx.powerUserSettings.personas.a, '甲');
  assert.equal(f.ctx.powerUserSettings.persona_description, '甲的心愿');
  assert.equal(f.calls.config, 0); assert.equal(f.root.querySelector('[data-identity-name]').value, '重试姓名');
  assert.equal(f.root.querySelector('[data-avatar-mode]').value, 'ensemble');
  f.failSettings(false); assert.equal(await f.view.saveDraft(), true);
  assert.equal(f.ctx.powerUserSettings.personas.a, '重试姓名');
  assert.equal(f.ctx.powerUserSettings.persona_description, '重试心愿');
  assert.equal(f.config.read().story.userMode, 'ensemble'); assert.equal(f.view.state().dirty, false);
 } finally {await f.dispose();}
});

test('a confirmed profile save followed by chat change retains the receipt and blocks accidental retry in the next chat', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-name]', '已确认姓名'); input(f, '[data-avatar-mode]', 'ensemble', 'change');
  f.onSettingsSave(() => {f.ctx.chatId = 'chat-b';});
  assert.equal(await f.view.saveDraft(), false);
  assert.equal(f.ctx.powerUserSettings.personas.a, '已确认姓名'); assert.equal(f.calls.config, 0);
  assert.equal(f.view.state().reviewRequired, true); assert.deepEqual(f.view.state().receipts, ['姓名与心愿']);
  assert.match(f.root.querySelector('footer').textContent, /已保存.*姓名与心愿/);
  assert.equal(await f.view.saveDraft(), false); assert.equal(f.calls.profile, 1);
  await f.view.discardDraft(); assert.equal(f.view.state().reviewRequired, false);
  assert.equal(f.root.querySelector('[data-identity-name]').value, '已确认姓名');
  assert.equal(f.config.read().story.userMode, undefined);
 } finally {await f.dispose();}
});

test('discarding fresh edits keeps a durable pending identity recovery and still allows leaving', async () => {
 const f = await fixture();
 try {
  input(f, '[data-identity-picker]', 'b', 'change'); await tick(); f.failChat(true);
  assert.equal(await f.view.saveDraft(), false); assert.equal(f.identity.hasPending(), true);
  input(f, '[data-identity-name]', '不需要保留的新名字');
  const leaving = button(f.root, '返回').onclick(); await tick();
  await button(f.root, '放弃修改').onclick();
  assert.equal(await leaving, true); assert.equal(f.closed(), 1);
  assert.equal(f.identity.hasPending(), true); assert.equal(f.ctx.powerUserSettings.personas.b, '乙');
 } finally {await f.dispose();}
});

test('cancelling fresh edits does not force saving an existing legacy wish migration before leaving', async () => {
 const f = await fixture();
 try {
  const legacy = f.config.read(); legacy.story.wish = '既有旧心愿'; await f.config.save(legacy); await f.reopen();
  assert.equal(f.root.querySelector('[data-identity-wish]').value, '甲的心愿\n\n既有旧心愿');
  assert.equal(f.view.state().draftDirty, false); assert.equal(f.view.requestLeave().allowed, true);
  input(f, '[data-identity-name]', '取消的名字');
  const leaving = button(f.root, '返回').onclick(); await tick(); await button(f.root, '放弃修改').onclick();
  assert.equal(await leaving, true); assert.equal(f.calls.profile, 0);
  assert.equal(f.config.read().story.wish, '既有旧心愿');
  assert.equal(f.ctx.powerUserSettings.persona_descriptions.a.description, '甲的心愿');
  assert.equal(await f.view.saveDraft(), true);
  assert.equal(f.ctx.powerUserSettings.persona_descriptions.a.description, '甲的心愿\n\n既有旧心愿');
  assert.equal(f.config.read().story.wish, '');
 } finally {await f.dispose();}
});



test('an avatar without a named persona can save and immediately bind a custom character',async t=>{
 const f=await fixture();t.after(()=>f.dispose());
 f.ctx.powerUserSettings.personas={};f.ctx.powerUserSettings.persona_descriptions={};await f.reopen();
 input(f,'[data-avatar-mode]','bound','change');await f.view.settled();
 input(f,'[data-source-entry]','__custom__','change');await f.view.settled();
 input(f,'[data-simple-core-field=name]','阿楠');input(f,'[data-simple-core-field=content]','人物原文');
 button(f.root,'保存').click();await f.view.settled();
 assert.equal(f.view.state().dirty,false,f.root.querySelector('.tisya-identity-status').textContent);
 assert.equal(f.config.read().story.userBinding.name,'阿楠');assert.equal(f.calls.worldbook,1);
 assert.equal(f.calls.settings,0);assert.equal(f.active(),'a');assert.deepEqual(f.ctx.powerUserSettings.personas,{});
});

test('new user persona uses the common footer, preserves the active identity and can be selected in place',async t=>{
 let avatarCount=0;
 const f=await fixture({slotHost:{
  ensureAvatar:async id=>{avatarCount++;return id;},
  initialize:async(id,{name,description})=>{
   const p=f.ctx.powerUserSettings;p.personas[id]=name;p.persona_descriptions[id]={description};
  }
 }});t.after(()=>f.dispose());
 const p=f.ctx.powerUserSettings;
 p.personas={};p.persona_descriptions={};p.default_persona='original';await f.reopen();
 button(f.root,'新建用户身份').click();
 input(f,'[data-identity-create-name]','  ');assert.equal(await f.view.saveDraft(),false);assert.equal(avatarCount,0);
 input(f,'[data-identity-create-name]','草稿');button(f.root,'取消新建').click();assert.equal(f.view.state().dirty,false);
 button(f.root,'新建用户身份').click();
 input(f,'[data-identity-create-name]','新旅人');input(f,'[data-identity-create-wish]','她的心愿');
 assert.equal(f.calls.settings,0);
 f.roles.list=f.roles.resources=async()=>{throw Error('新建身份不重复读取表单');};
 const save=button(f.root,'保存');save.click();save.click();await f.view.settled();
 assert.equal(f.view.state().dirty,false,f.root.querySelector('.tisya-identity-status').textContent);
 assert.doesNotMatch(f.root.textContent,/新建身份不重复读取表单/);
 const [id]=Object.keys(p.personas);assert.ok(id);assert.equal(avatarCount,1);assert.equal(p.personas[id],'新旅人');
 assert.deepEqual(p.persona_descriptions[id],{description:'她的心愿'});
 assert.equal(f.active(),'a');assert.equal(p.default_persona,'original');assert.equal(f.calls.chat,0);assert.equal(f.calls.worldbook,0);
 const picker=f.root.querySelector('[data-identity-picker]');assert.equal(picker.value,'a');assert.equal(picker.options[1].value,id);assert.equal(picker.disabled,false);
 input(f,'[data-identity-picker]',id,'change');await f.view.settled();await tick();
 assert.equal(f.root.querySelector('[data-identity-wish]').value,'她的心愿');assert.equal(f.active(),'a');
 assert.equal(await f.view.saveDraft(),true);assert.equal(f.active(),id);assert.equal(f.ctx.chatMetadata.persona,id);
 assert.equal(p.default_persona,'original');assert.equal(avatarCount,1);
});

test('failed new persona persistence keeps its reserved slot through retry and reopen',async t=>{
 let inits=0;
 const f=await fixture({slotHost:{ensureAvatar:async id=>id,initialize:async(id,profile)=>{
  const p=f.ctx.powerUserSettings;inits++;p.personas[id]=profile.name;p.persona_descriptions[id]={description:profile.description};f.failSettings(true);
 }}});t.after(()=>f.dispose());
 button(f.root,'新建用户身份').click();input(f,'[data-identity-create-name]','未完的旅人');
 assert.equal(await f.view.saveDraft(),false);const id=f.ctx.powerUserSettings.tisya_identity_creation_pending.id;
 assert.ok(f.root.querySelector('[data-identity-creation-pending]'));
 assert.equal(f.root.querySelector('[data-identity-create]'),null);
 await f.reopen();f.failSettings(false);assert.equal(await f.view.saveDraft(),true);
 assert.equal(inits,1);assert.equal(f.active(),'a');assert.deepEqual(f.ctx.powerUserSettings.personas,{a:'甲',b:'乙',[id]:'未完的旅人'});
 assert.equal(f.ctx.powerUserSettings.tisya_identity_creation_pending,undefined);assert.equal(f.view.state().dirty,false);
});

test('new persona without an open chat needs no world or profile conversion',async t=>{
 const f=await fixture({rolesUnavailable:true,slotHost:{ensureAvatar:async id=>id,initialize:async(id,profile)=>{
  const p=f.ctx.powerUserSettings;p.personas[id]=profile.name;p.persona_descriptions[id]={description:profile.description};
 }}});t.after(()=>f.dispose());
 f.ctx.chatId=null;await f.reopen();
 button(f.root,'新建用户身份').click();input(f,'[data-identity-create-name]','无会话新身份');
 assert.equal(await f.view.saveDraft(),true);assert.equal(f.calls.chat,0);assert.equal(f.calls.config,0);assert.equal(f.calls.profile,0);
 assert.equal(f.root.querySelector('[data-identity-picker]').options.length,3);assert.equal(f.active(),'a');
});
