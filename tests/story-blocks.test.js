import test from 'node:test';
import assert from 'node:assert/strict';
import {hasStoryBlockHeaders,parseStoryBlocks,storyBlockText} from '../engine/story-blocks.mjs';
import {createBlockRegistry} from '../engine/worldline-registries.mjs';

const registry=createBlockRegistry(),effects=new Set(['入场震动','液化血字','淡入']);
test('bare numbered paragraphs default to body and public headers carry role emotion and effects',()=>{
 const parsed=parseStoryBlocks('6 【心声/角色A#烦躁/从门口望过去@入场震动@液化血字】\n心声内容。\n7【对白/角色A#平静/耳语】\n“先别动。”\n8 普通正文继续。',{registry,effectIds:effects});
 assert.equal(parsed.blocks.length,3);assert.equal(parsed.blocks[0].paragraph_id,'P6');assert.equal(parsed.blocks[0].blockId,'heart');assert.deepEqual(parsed.blocks[0].effects,['入场震动','液化血字']);assert.equal(parsed.blocks[0].title,'从门口望过去');assert.equal(parsed.blocks[1].role,'角色A');assert.equal(parsed.blocks[1].emotion,'平静');assert.equal(parsed.blocks[2].blockId,'body');assert.equal(parsed.paragraphs[2].id,'P8');assert.match(storyBlockText(parsed),/6【心声\/角色A#烦躁\/从门口望过去@入场震动@液化血字】/);
 assert.match(storyBlockText(parsed),/7【对白\/角色A#平静\/耳语】/);
});

test('world blocks inherit base registry definitions without duplicating built-ins',()=>{
 registry.register('world.example:whisper',{slot:'anchor',attributes:['role','emotion','effects'],default:false});const parsed=parseStoryBlocks('1【world.example:whisper/角色A@淡入】\n低声。',{registry,effectIds:effects});assert.equal(parsed.blocks[0].slot,'anchor');assert.equal(parsed.blocks[0].blockId,'world.example:whisper');
});

test('remarks without a role and literal code keep their original section',()=>{
 const code=['```text','999【未知@不存在】','```'].join('\n');
 assert.equal(hasStoryBlockHeaders('1 '+code+'\n2 正文'),false);
 assert.equal(hasStoryBlockHeaders('1 '+code+'\n2【心声】正文'),true);
 const parsed=parseStoryBlocks('1【CG//门前@淡入】'+code+'\n2 正文',{registry,effectIds:effects});
 assert.equal(parsed.blocks[0].role,'');assert.equal(parsed.blocks[0].title,'门前');
 assert.equal(parsed.blocks[0].text,code);assert.match(storyBlockText(parsed),/^1【CG\/\/门前@淡入】/);
 assert.deepEqual(parsed.paragraphs.map(row=>row.id),['P1','P2']);
});

test('unknown blocks and effects fail closed while incomplete streaming prefixes can remain provisional',()=>{
 assert.throws(()=>parseStoryBlocks('1【心声/角色A@不存在】\n内容',{registry,effectIds:effects}),{code:'STORY_BLOCK_EFFECT'});assert.throws(()=>parseStoryBlocks('1【未知】\n内容',{registry,effectIds:effects}),{code:'STORY_BLOCK_UNKNOWN'});
 const parsed=parseStoryBlocks('前言\n1【心声：角色A',{registry,effectIds:effects,tolerant:true});assert.equal(parsed.streaming,true);assert.equal(parsed.blocks.length,0);
});

test('old wrappers and colon headings are converted only by the explicit tool',async()=>{
 const {convertStoryText}=await import('../engine/story-format-migration.mjs');
 const input='1【心声：甲/垂眼#不安】■他听到了吗？■\r\n2【翻译】\r\n◆等一等。◆\r\n3 正文里保留 ◆。';
 assert.throws(()=>parseStoryBlocks(input,{registry}),{code:'STORY_BLOCK_UNKNOWN'});
 const result=convertStoryText(input);assert.equal(result.changed,3);assert.deepEqual(result.issues,[]);
 assert.equal(result.text,'1【心声/甲#不安/垂眼】他听到了吗？\r\n2【翻译】\r\n等一等。\r\n3 正文里保留 ◆。');assert.equal(convertStoryText(result.text).changed,0);
 assert.equal(convertStoryText('1【心声】■没有尾标').issues.length,1);
});
