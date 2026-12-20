import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {prepareMatrixSheets} from '../tables/foundation/engine.js';
import {acceptReply} from '../engine/reply.mjs';

const scope={world_ref:'tisya-world-a',session_ref:'session',branch_ref:'main',audience:'author'};
function fixture(){
 const e=new Runtime(initializeState(catalog,scope));
 e.newRecord('T_STATIC_WORLDS',{name:'灯潮世界'},'world');
 e.newRecord('T_SYS_ENTITIES',{name:'守灯人',kind:'character'},'owner');
 for(const [id,label]of [['ALIAS_A','甲类记录'],['ALIAS_B','乙类记录']])e.registerTable(id,[
  {key:'name',label:'名称',type:'TEXT',required:true},
  {key:'world_ref',label:'所属世界',type:'REF',ref:'T_STATIC_WORLDS'},
  {key:'owner_ref',label:'所属主体',type:'REF',ref:'T_SYS_ENTITIES'}
 ],label);
 return e;
}
function context(e,round){return prepareMatrixSheets({state:e.data},{operationId:'alias-round-'+round,kind:'rows',mode:'revise',task:'main',tableIds:['ALIAS_A','ALIAS_B'],expandReferences:'direct'});}

// The blind responder receives only the current natural-language prompt. It
// has no access to the engine, catalog, source code, or a prepared answer.
function blindReply(prompt){
 const read=key=>new RegExp(key+'=([^；。]+)').exec(prompt)?.[1];const target=read('目标表'),name=read('新名称'),world=read('世界'),owner=read('主体');if(!target||!name||!world||!owner)throw Error('prompt task missing');
 const marker='@TABLE('+target+')\n',start=prompt.indexOf(marker);
 if(start<0)throw Error('target form missing');
 const rest=prompt.slice(start+marker.length),heading=rest.split('\n',1)[0];
 if(!/^【[a-z]+】$/.test(heading))throw Error('target ID missing');
 const section=rest.slice(heading.length).split('\n@TABLE(',1)[0],lines=[];
 for(const raw of section.split('\n')){
  const match=/^(\d+)：(.*)$/.exec(raw.trim());if(!match)continue;const row=match[1],hint=match[2];
  if(hint.startsWith('名称'))lines.push(row+'：'+name+' | P1');
  else if(hint==='@F.WORLD')lines.push(row+'：'+world+' | P1');
  else if(hint==='@F.OWNER')lines.push(row+'：'+owner+' | P1');
 }
 if(lines.length!==3)throw Error('alias form was not completely readable: '+section);
 return '<reply><title>'+name+'</title><body>1 '+name+'在'+world+'由'+owner+'登记。</body><cells>'+heading+'\n'+lines.join('\n')+'</cells><archive/></reply>';
}
function promptFor(e,round,target,name){
 const c=context(e,round);return {context:c,text:'本轮任务：目标表='+target+'；新名称='+name+'；世界=灯潮世界；主体=守灯人。\n'+c.form+'\n可引用名称：\n'+c.referenceText};
}

test('R12 public field aliases complete five prompt-only reply and persistence rounds',()=>{
 const e=fixture(),names=['潮灯一','潮灯二','潮灯三','潮灯四','潮灯五'];
 for(let round=1;round<=5;round++){
  const tableId=round%2?'ALIAS_A':'ALIAS_B',target=tableId==='ALIAS_A'?'甲类记录':'乙类记录',name=names[round-1],p=promptFor(e,round,target,name);
  assert(p.text.includes('@F.WORLD :='));assert(p.text.includes('@F.OWNER :='));assert(p.text.includes('：@F.WORLD'));assert(p.text.includes('：@F.OWNER'));
  const raw=blindReply(p.text);assert(!raw.includes('：@F.WORLD'));assert(!raw.includes('：@F.OWNER'));
  const result=acceptReply(e,raw,'alias-five-'+round);assert.equal(result.result.operations[0].status,'COMMITTED',JSON.stringify(result.result));
  const record=Object.values(e.rows(tableId)).find(row=>row.values.name===name);assert(record,'round '+round+' did not persist');assert.equal(record.values.world_ref,'world');assert.equal(record.values.owner_ref,'owner');
  const next=context(e,round+1);assert(next.references.some(row=>row.tableId===tableId&&row.recordId===Object.keys(e.rows(tableId)).find(id=>e.rows(tableId)[id]===record)));
 }
 assert.equal(Object.values(e.rows('ALIAS_A')).length+Object.values(e.rows('ALIAS_B')).length,5);
});

test('R12 aliases cannot leak into a reply or bypass actual reference validation',()=>{
 const e=fixture(),p=promptFor(e,1,'甲类记录','别名泄漏'),raw=blindReply(p.text),leaked=raw.replace(/(\d+)：灯潮世界/,'$1：@F.WORLD'),result=acceptReply(e,leaked,'alias-leak');
 assert.equal(result.result.operations[0].status,'FAILED');assert.match(JSON.stringify(result.result),/FORM_ALIAS_LEAK|公共字段别名/);assert.equal(Object.keys(e.rows('ALIAS_A')).length,0);
});
