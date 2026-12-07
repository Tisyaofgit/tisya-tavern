import test from 'node:test';
import assert from 'node:assert/strict';
import {scanWorldlineWorldbooks,stageWorldlineWorldbooks} from '../engine/worldline-worldbook.mjs';

const yaml=`format: tisya.worldline-pack/1
id: world.book
version: 1.0.0
name: 世界书包
characters:
  - {id: hero, label: 主角, binding: user}
resources:
  - {id: portrait, kind: portrait}
bindings:
  - {role: character.hero, default: true, use: portrait}
`;
function helper(entries){return {getWorldbookNames:async()=>['合成世界书'],getWorldbook:async name=>{assert.equal(name,'合成世界书');return entries;}};}

test('worldbook scanner reads disabled machine YAML without treating ordinary prose as a package',async()=>{
 const rows=[{uid:1,comment:'【世界整合包】合成',content:yaml,disable:true},{uid:2,comment:'普通资料',content:'id: not.a.pack\n这段正文不执行。'}],candidates=await scanWorldlineWorldbooks({getContext:()=>({}),getHelper:()=>helper(rows)});assert.equal(candidates.length,1);assert.equal(candidates[0].pack.id,'world.book');assert.equal(candidates[0].uid,'1');assert.equal(candidates[0].pack.characters[0].binding,'user');
});

test('worldbook candidates enter the existing workshop draft once and conflicting copies fail',async()=>{
 const rows=[{uid:1,content:yaml},{uid:2,content:yaml}],calls=[],service={stage:async(pack,scope)=>{calls.push({pack,scope});return {differences:['合成差异']};}};const result=await stageWorldlineWorldbooks(service,{getContext:()=>({}),getHelper:()=>helper(rows),scope:'story'});assert.equal(result.count,1);assert.equal(calls.length,1);assert.equal(calls[0].pack.format,'tisya.workshop-pack/1');assert.equal(calls[0].pack.contributions[0].point,'worldline.pack');assert.equal(calls[0].scope,'story');
 await assert.rejects(
  ()=>scanWorldlineWorldbooks({getContext:()=>({}),getHelper:()=>helper([{uid:1,content:yaml},{uid:2,content:yaml.replace('name: 世界书包','name: 不同内容')}])}),
  {code:'WORLDLINE_WORLDBOOK_DUPLICATE'}
 );
});
