import test from 'node:test';
import assert from 'node:assert/strict';
import {createTagRegistry,compileTagProjection,evaluateTagConditions} from '../engine/tag-system.mjs';

const manifest={package:'synthetic.tag.conditions',name:'合成条件标签',version:'1.0.0',schema_version:1,namespace:'synthetic.tag.conditions'};
const corpus={id:'synthetic.corpus.scene',label:'场景',slot:'scene',brief:'简短',full:'完整'};
const tag={id:'synthetic.tag.scene',label:'条件场景',owners:['world'],scopes:['story'],slot:'scene',trigger:{types:['world'],condition_ref:'synthetic.rule.scene'},resources:{corpora:[corpus.id],techniques:[],chains:[]},status:'enabled'};
const pack={manifest,enabled:true,poles:[],axes:[],corpora:[corpus],techniques:[],chains:[],tags:[tag]};
const state={tables:{T_STATIC_WORLDS:{world:{values:{name:'合成世界',world_tag_ids:[tag.id],tag_pack_status:'enabled',tag_pack_json:JSON.stringify(pack)}}},T_CHAR_DOSSIER:{},T_DYN_RELATION_AXES:{},T_PREF_SCOPES:{}}};

function service(state='matched'){
 return {
  async describeConditionRules(){return [{id:'synthetic.rule.scene',name:'合成规则',revision:7,valid:true}];},
  async evaluateConditionEntries({entryRefs}){return {results:entryRefs.map(ref=>({uid:ref.uid,state,ruleRef:ref.ruleRef,ruleVersion:ref.ruleVersion}))};}
 };
}

test('tag condition references use the sole condition service and gate the actual projection',async()=>{
 const refs=createTagRegistry([pack]).tags.get(tag.id);
 assert.equal(refs.trigger.condition_ref,'synthetic.rule.scene');
 const matched=await evaluateTagConditions({state,service:service('matched')});
 assert.deepEqual(matched,{[tag.id]:'matched'});
 assert.match(compileTagProjection({state,conditionResults:matched}).text,/完整/);
 assert.doesNotMatch(compileTagProjection({state,conditionResults:{[tag.id]:'not_matched'}}).text,/完整/);
 assert.doesNotMatch(compileTagProjection({state,conditionResults:{}}).text,/完整/);
});

test('unknown, missing and invalid conditions fail closed without entering the projection',async()=>{
 let reported=0;const failed=await evaluateTagConditions({state,service:{async describeConditionRules(){return [];}},onError:()=>{reported++;}});
 assert.deepEqual(failed,{[tag.id]:'unknown'});assert.equal(reported,1);
 assert.doesNotMatch(compileTagProjection({state,conditionResults:failed}).text,/完整/);
 const invalid={...pack,tags:[{...tag,trigger:{condition_ref:''}}]};assert.throws(()=>createTagRegistry([invalid]),/条件引用无效/);
});
