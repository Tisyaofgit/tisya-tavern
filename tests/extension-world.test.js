import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../engine/common.mjs';
import {characterWorld,extensionWorld} from '../engine/extension-world.mjs';
import {createSource,createExtensionSources} from '../engine/extension-sources.mjs';

function entry(id,disable=false,managed=false){
 const name='测试世界'+id;
 const def={format:'tisya.matrix-definition/1',id,revision:1,name,kind:'world',
  matrix:{changes:[{tableId:'T_STATIC_WORLDS',recordId:id,values:{name,notes:'PRIVATE_NOTES'}}]}};
 if(managed)def.payloadDigest=digest(def);
 return {comment:'【初始化】'+name,disable,content:JSON.stringify(def)};
}
test('only linked definitions count, including integrity-checked non-injecting Tisya metadata',async()=>{
 const names=[],books={card:{entries:[entry('w'),entry('off',true),{content:'PRIVATE'}]},managed:{entries:[entry('w',true,true)]},conflict:{entries:[entry('two')]}};
 const read=async name=>{names.push(name);return books[name]};
 const expected={id:'w',name:'测试世界w'};
 assert.deepEqual(await characterWorld(['card','card'],read),expected);assert.deepEqual(names,['card']);
 assert.deepEqual(await characterWorld(['managed'],read),expected);
 assert.equal(await characterWorld(['card','conflict'],read),null);
 const broken=books.managed.entries[0];broken.content=broken.content.replace('PRIVATE','ALTERED');
 assert.equal(await characterWorld(['managed'],read),null);
});
test('no guessing between existing worlds or across stale sessions, no side effects before save',async()=>{
 const db={contextKey:'test',state:{tables:{T_STATIC_WORLDS:{a:{},b:{}}},runtime:{scope:{branch_ref:'main',session_ref:'s'}}},revision:1};
 await assert.rejects(extensionWorld(db,{}),{code:'AUDIENCE_WORLD_CHOICE'});
 await assert.rejects(extensionWorld(db,{worldId:'old'}),{code:'AUDIENCE_WORLD_CHOICE'});
 assert.equal((await extensionWorld(db,{worldId:'a'},()=>assert.fail())).id,'a');
 db.state.tables.T_STATIC_WORLDS={};
 const previous=db.state.runtime.scope;
 db.state.runtime.scope={};await assert.rejects(extensionWorld(db,{}),{code:'AUDIENCE_UNBOUND'});db.state.runtime.scope=previous;
 let card={id:'a',name:'A'};
 const service=createExtensionSources({database:{read:async()=>structuredClone(db),commit:()=>assert.fail('must not write a stale choice')},getScope:()=>({}),lookupWorld:async()=>card});
 const draft=await service.read();await service.save(draft);
 draft.forum.sources=[createSource('forum',0)];card={id:'b',name:'B'};
 await assert.rejects(service.save(draft),{code:'AUDIENCE_CHANGED'});
 db.revision++;
 await assert.rejects(service.save(draft),{code:'AUDIENCE_CHANGED'});
 assert.deepEqual(db.state.tables.T_STATIC_WORLDS,{});
});
