import test from 'node:test';
import assert from 'node:assert/strict';
import {profile,setup,dispatch,prepare,accept} from './fixtures/phone-life-host.mjs';

test('living weibo has one editable entity and an explicitly read-only suite projection',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'post-user','social.publish',{text:'同一个帖子',visibility:'public'});
  const post=service.readLife().state.social.posts[0],document=Object.values(service.getState().suite.documents).find(d=>d.meta?.lifeProjection?.entityId===post.id);
  assert.ok(document);assert.equal(document.text,post.text);assert.equal(document.at,null);assert.deepEqual(document.meta.lifeStoryTime,post.createdAt);assert.equal(service.readLife().state.clock.year,2033);
  assert.deepEqual(service.lifeRouteForDocument(document.id),{appId:'weibo',detail:post.id,bindingKey:service.readLife().bindingKey});
  await assert.rejects(service.dispatch({kind:'message',threadId:document.id,text:'第二份编辑'}),/只读正文投影/);
  await assert.rejects(service.applyLocal({blocks:[{type:'weibo',thread:document.id,text:'另改'}]}),/只读正文投影/);
  assert.equal(service.readLife().state.social.posts.length,1);
});

test('accepted NPC replies populate the same social domain and its frozen projection; impersonation/private reads fail',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'own-public','social.publish',{text:'公开',visibility:'public'});const own=service.readLife().state.social.posts[0].id;await prepare(service);
  await accept(service,{updates:[{type:'social.npc.comment',postId:own,authorId:'other',text:'看到了。'},{type:'social.npc.post',postId:'npc-new',authorId:'other',text:'一条新消息'}]});
  assert.equal(service.readLife().state.social.comments.length,1);assert.equal(service.readLife().state.social.posts.length,2);
  assert.ok(Object.values(service.snapshot('uid-a:candidate-a').suite.documents).some(d=>d.meta?.lifeProjection?.entityId==='npc-new'));
  const privateResult=await dispatch(service,'own-private','social.publish',{text:'私密',visibility:'private'});const secret=service.readLife().state.social.posts[0].id;assert.equal(secret,privateResult.result.postId);assert.equal(service.readLife().state.social.posts[0].visibility,'private');await prepare(service,'r2');const before=service.export();
  await assert.rejects(accept(service,{requestId:'r2',sourceId:'uid-b:candidate-a',updates:[{type:'social.npc.comment',postId:secret,authorId:'other',text:'不该知道'}]}),/读取.*依据|权限|私密|不可|不能|无权/);assert.equal(service.export(),before);
});

test('archive import performs revision CAS after media staging and rejects life journal tampering',async()=>{
  const {service}=await setup();await service.initLife(profile());const oldArchive=service.export(),revision=service.getState().revision;
  await dispatch(service,'after-backup','wallet.transfer',{to:'person-b',amount:100});const before=service.export();
  await assert.rejects(service.import(oldArchive,{expectedRevision:revision}),/导入期间已有新操作/);assert.equal(service.export(),before);
  const tampered=JSON.parse(before);tampered.life.state.wallet.accounts[0].balance+=1;await assert.rejects(service.import(tampered),/不一致|守恒|无法读取/);assert.equal(service.export(),before);
});
