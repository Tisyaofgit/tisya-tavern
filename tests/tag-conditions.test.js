import test from 'node:test';
import assert from 'node:assert/strict';
import {createTagRegistry,compileTagProjection,evaluateTagConditions,tagConditionReferences} from '../engine/tag-system.mjs';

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

test('unattached and other-world tags do not consume the first eligible opportunity',async()=>{
 const input=structuredClone(state);
 input.runtime={scope:{world_ref:'other'}};
 input.tables.T_STATIC_WORLDS.other={values:{world_tag_ids:[]}};
 let descriptions=0,draws=0;
 const gates={
  async describeConditionRules(){descriptions++;return service().describeConditionRules();},
  async evaluateConditionEntries({entryRefs,dryRun}){
   assert.equal(dryRun,false);assert.deepEqual(entryRefs.map(ref=>ref.uid),[tag.id]);
   return {results:[{uid:tag.id,state:++draws===1?'matched':'not_matched'}]};
  }
 };
 const run=()=>evaluateTagConditions({state:input,service:gates});
 assert.deepEqual(await run(),{});
 input.tables.T_PREF_SCOPES.off={values:{tag_id:tag.id,strength:0}};
 assert.deepEqual(await run(),{});assert.equal(descriptions,0);assert.equal(draws,0);
 input.tables.T_STATIC_WORLDS.other.values.world_tag_ids=[tag.id];
 input.tables.T_PREF_SCOPES.on={values:{tag_id:tag.id,strength:2}};
 const conditionResults=await run();
 assert.equal(descriptions,1);assert.equal(draws,1);assert.deepEqual(conditionResults,{[tag.id]:'matched'});
 assert.match(compileTagProjection({state:input,worldId:'other',conditionResults}).text,/完整/);
});

test('coordinate fallbacks, owner membership and preferences share the same candidate rules and order',()=>{
 const make=(id,owner,trigger={})=>({...tag,id,owners:[owner],slot:'synthetic-slot',trigger:{condition_ref:'gate-'+id,...trigger}});
 const coordinate=(id,x)=>make(id,'character',{types:['coordinate'],center:{x},radius:{x:30}});
 const tags=[make('pref','user'),make('pair','relation'),coordinate('close',50),coordinate('fallback',42),coordinate('far',100),make('named','character')];
 const packs=[{...pack,tags}],globalRows={p:{tag_id:'pref',strength:'喜爱'}};
 const input={tables:{
  T_CHAR_DOSSIER:{one:{values:{persona_coordinates_json:{x:50}}},two:{values:{character_tag_ids:['named']}}},
  T_DYN_RELATION_AXES:{one:{values:{relation_tag_ids:['pair']}}}
 }};
 const ids=()=>tagConditionReferences(input,globalRows,packs).map(row=>row.uid);
 assert.deepEqual(ids(),['pref','pair','close','fallback','named']);
 const projection=compileTagProjection({state:input,globalRows,packs,conditionResults:{close:'not_matched',fallback:'matched'}});
 assert.deepEqual(projection.hits.map(hit=>hit.tag.id),['fallback']);
 const fixed=coordinate('fixed',50);delete fixed.trigger.condition_ref;tags.push(fixed);
 assert.deepEqual(ids(),['pref','pair','close','fallback','named'],'an early weak match can still determine slot order');
 tags.unshift(tags.pop());
 assert.deepEqual(ids(),['pref','pair','close','named'],'a possible tie remains eligible');
 input.tables.T_CHAR_DOSSIER.one.values.character_tag_ids=['fixed'];
 assert.deepEqual(ids(),['pref','pair','named']);
});

test('filtering conditional candidates preserves the complete projection for 500 worlds and 16 truth masks',()=>{
 let seed=1234;
 const next=()=>{seed=(seed*1664525+1013904223)>>>0;return seed%65536;};
 const pick=xs=>xs[(next()>>>8)%xs.length];
 for(let i=0;i<500;i++){
  const tags=Array.from({length:6},(_,j)=>({
   id:'t'+j,label:'synthetic'+j,owners:[pick(['character','world','relation'])],scopes:['story'],
   slot:pick(['s','t']),status:pick(['enabled','enabled','disabled']),
   trigger:{types:['coordinate','world'],center:{x:pick([25,40,50,50,80])},...(j<4?{condition_ref:'r'+j}:{})},
   resources:{corpora:[corpus.id],techniques:[],chains:[]}
  }));
  const packs=[{...pack,tags}],ids=()=>tags.filter(()=>next()>54000).map(x=>x.id);
  const world={runtime:{scope:{world_ref:'w'}},tables:{
   T_STATIC_WORLDS:{w:{values:{world_tag_ids:ids()}},other:{values:{world_tag_ids:ids()}}},
   T_CHAR_DOSSIER:{c:{values:{character_tag_ids:ids(),persona_coordinates_json:{x:pick([50,40])}}}},
   T_DYN_RELATION_AXES:{r:{values:{relation_tag_ids:ids(),relation_coordinates_json:{x:pick([50,40])}}}},
   T_PREF_SCOPES:{p:{values:{strength:next()>32767?0:2,tag_id:pick(tags).id}}}
  }};
  const candidates=new Set(tagConditionReferences(world,{},packs).map(x=>x.uid));
  for(let mask=0;mask<16;mask++){
   const entries=tags.filter((t,j)=>t.trigger.condition_ref&&t.status!=='disabled'&&(mask&(1<<j))).map(t=>[t.id,'matched']);
   const args={state:world,packs,worldId:'w',tier:pick(['full','coordinate_only','brief'])};
   const project=values=>compileTagProjection({...args,conditionResults:Object.fromEntries(values)});
   assert.deepEqual(project(entries.filter(([id])=>candidates.has(id))),project(entries),'world '+i+', mask '+mask);
  }
 }
});
