import test from 'node:test';
import assert from 'node:assert/strict';
import {readWorldlineGitRepository,stageWorldlineGit} from '../engine/worldline-git.mjs';
const commit='a'.repeat(40),yaml=`format: tisya.worldline-pack/1
id: world.git
version: 1.0.0
resources:
  - {id: hero, kind: portrait, file: assets/hero.webp}
bindings:
  - {role: character.hero, default: true, use: hero}
`;
function fetcher(){const calls=[];return {calls,fetch:async url=>{calls.push(url);if(url.includes('/commits/'))return {ok:true,json:async()=>({sha:commit})};if(url.includes('/git/trees/'))return {ok:true,json:async()=>({truncated:false,tree:[{type:'blob',path:'pack/manifest.yaml'},{type:'blob',path:'pack/assets/hero.webp'}]})};if(url.includes('manifest.yaml'))return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(yaml).buffer};throw Error('unexpected synthetic request');}};}

test('Git world packs pin a full commit, parse YAML and map declared assets without embedding binaries',async()=>{
 const f=fetcher(),result=await readWorldlineGitRepository('https://github.com/synthetic/world/tree/main/pack',{fetch:f.fetch});assert.equal(result.source.resolved_commit,commit);assert.equal(result.pack.id,'world.git');assert.equal(result.assets.hero,'https://raw.githubusercontent.com/synthetic/world/'+commit+'/pack/assets/hero.webp');assert.equal(result.counts.yaml,1);assert(f.calls.every(url=>!url.includes('@')));
 const staged=[],service={stage:async(pack,scope)=>{staged.push({pack,scope});return {differences:['合成']};}},saved=await stageWorldlineGit(service,'https://github.com/synthetic/world/tree/main/pack',{fetch:fetcher().fetch,scope:'story'});assert.equal(saved.differences[0],'合成');assert.equal(staged[0].pack.contributions[0].point,'worldline.pack');assert.equal(staged[0].pack.entries.assets.hero,result.assets.hero);assert.equal(staged[0].scope,'story');
});

test('Git package fails closed when a declared binary is absent',async()=>{
 const f=fetcher(),original=f.fetch,fetch=async url=>{if(url.includes('/git/trees/'))return {ok:true,json:async()=>({truncated:false,tree:[{type:'blob',path:'pack/manifest.yaml'}]})};return original(url);};await assert.rejects(()=>readWorldlineGitRepository('https://github.com/synthetic/world/tree/main/pack',{fetch}),{code:'WORLDLINE_GIT_ASSET'});
});
