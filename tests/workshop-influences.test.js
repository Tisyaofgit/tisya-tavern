import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs';
import {createWorkshopPackageService} from '../engine/workshop-service.mjs';

function pack(key='capacity',version='1.0.0',op='add'){
 return {
  format:'tisya.workshop-pack/1',
  manifest:{id:'sample.'+key,version,name:'合成定义',host_range:'*',capabilities:['rule.influence']},
  contributions:[{id:'rule',point:'rule.influence',target:'influences',data:{rules_ref:'entry:rules'}}],
  entries:{rules:[{key,steps:[{key:'first',op,version:1}]}]}
 };
}
const assembler=()=>createWorkshopAssembler({hostVersion:'0.2.0'});
const snapshot=(contextKey,revision=0,rows={})=>({contextKey,revision,state:{tables:{T_PREF_SCOPES:rows}}});
async function saved(content,contextKey,revision=1){
 const {sourceDigest}=await assembler().preflight(content);
 const values={owner_type:'workshop_pack',enabled:true,tag_config_json:JSON.stringify({pack:content,sourceDigest})};
 return snapshot(contextKey,revision,{['workshop:'+content.manifest.id]:{values}});
}
function setup(onRules){
 const db={global:snapshot('global'),story:null};
 const service=createWorkshopPackageService({
  assembler:assembler(),store:{read:async()=>structuredClone(db.global)},
  storyStore:{packages:async()=>structuredClone(db.story),read:async()=>assert.fail('unnecessary full read')},
  onRules
 });
 return {db,service};
}

test('only data references, declared capability and known versioned operations are allowed',async()=>{
 for(const [edit,code] of [
  [p=>p.manifest.capabilities=[],'WORKSHOP_CAPABILITY_DENIED'],
  [p=>p.contributions[0].target='other','WORKSHOP_TARGET'],
  [p=>p.contributions[0].data.rules_ref='inline','WORKSHOP_REFERENCE'],
  [p=>p.contributions[0].data.rules_ref='entry:absent','WORKSHOP_REFERENCE_MISSING'],
  [p=>p.contributions[0].data.operators=[],'WORKSHOP_DATA'],
  [p=>p.entries.rules[0].steps[0].op='unknown','INFLUENCE_OPERATOR'],
  [p=>p.entries.rules[0].steps[0].version=2,'INFLUENCE_OPERATOR'],
  [p=>p.entries.rules[0].steps[0].apply='PRIVATE_SCRIPT','FACTOR_SHAPE'],
  [p=>p.entries.rules[0].steps[0].apply=()=>1,'WORKSHOP_JSON'],
  [p=>p.entries.rules=[],'INFLUENCE_RULE'],
  [p=>p.entries.rules.push(p.entries.rules[0]),'INFLUENCE_RULE']
 ]){
  const p=pack();edit(p);
  const a=assembler();
  await assert.rejects(a.preflight(p),{code});
  assert.doesNotMatch(JSON.stringify(a.report()),/PRIVATE|capacity/);
 }
});

test('a composed program is paired only with its original verified JSON projection',async()=>{
 const a=assembler(),p=pack(),b=pack('strength');
 const result=await a.project([{pack:p,enabled:true},{pack:b,enabled:true}]);
 const proof=a.influences(result);
 assert.equal(proof.program.size,2);
 assert.deepEqual(result.draft.influenceRules,[...p.entries.rules,...b.entries.rules]);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),result);
 assert.throws(()=>a.influences(structuredClone(result)),{code:'INFLUENCE_RULE'});
 assert.throws(()=>assembler().influences(result),{code:'INFLUENCE_RULE'});
 assert.throws(()=>result.draft.influenceRules[0].steps[0].op='max',TypeError);
 result.draft.influenceRules=[];
 assert.equal(a.influences(result).rules.length,2);
 assert.equal(a.influences(result).program,proof.program);
});

test('enabled packages conflict on a duplicate rule key across scopes, disabled providers stay inactive',async()=>{
 const a=assembler(),b=pack();b.manifest.id='second.pack';
 const rows=[{pack:pack(),scope:'global',enabled:true},{pack:b,scope:'story',enabled:true}];
 await assert.rejects(a.project(rows),{code:'INFLUENCE_RULE'});
 rows[1].enabled=false;
 assert.equal(a.influences(await a.project(rows)).program.size,1);
 rows[0].enabled=false;
 assert.equal(a.influences(await a.project(rows)).program.size,0);
});

test('an unbound workspace gets global definitions, a story gets both, a switch removes the previous contribution',async()=>{
 const received=[],{db,service}=setup((rules,meta)=>{
  assert(meta.current());assert.equal(meta.program.size,rules.length);
  received.push([meta.storyContextKey,meta.storyRevision,meta.globalRevision,rules.map(r=>r.key)]);
 });
 db.global=await saved(pack(),'global',4);
 await service.refresh();
 db.story=await saved(pack('strength'),'one',7);
 await service.refresh();
 db.story=snapshot('two',7);
 await service.refresh();
 db.global=snapshot('global',5);
 await service.refresh();
 assert.deepEqual(received,[[null,null,4,['capacity']],['one',7,4,['capacity','strength']],['two',7,4,['capacity']],['two',7,5,[]]]);
});

test('a private draft cannot become an active story definition or suppress a later chat restoration',async()=>{
 const calls=[],{db,service}=setup((rules,meta)=>calls.push([meta.storyContextKey,rules.map(r=>r.key)]));
 db.story=await saved(pack(),'first');
 await service.refresh();
 await assert.rejects(service.stage(pack('capacity','1.0.0','min'),'story'),{code:'WORKSHOP_VERSION_CONTENT'});
 await service.stage(pack('draft'),'story');
 assert.equal(calls.length,1);
 db.story=await saved(pack('other'),'second');
 await service.refresh();
 assert.deepEqual(calls,[['first',['capacity']],['second',['other']]]);
 assert(service.hasChanges());
 assert(service.list().some(row=>row.pack.manifest.id==='sample.draft'));
 service.discard();
 await service.refresh();
 assert.deepEqual(service.list().map(row=>row.pack.manifest.id),['sample.other']);
});

test('the async adoption guard prevents a late old story from overwriting the new one',async()=>{
 const gate=Promise.withResolvers(),started=Promise.withResolvers(),applied=[];
 const {db,service}=setup(async(rules,meta)=>{
  if(meta.storyContextKey==='first'){started.resolve();await gate.promise;}
  if(meta.current())applied.push(rules[0]?.key);
 });
 db.story=await saved(pack(),'first');
 const older=service.refresh();await started.promise;
 db.story=await saved(pack('newer'),'second');
 await service.refresh();
 gate.resolve();await older;
 assert.deepEqual(applied,['newer']);
 assert.deepEqual(service.list().map(row=>row.pack.manifest.id),['sample.newer']);
});

test('a rejected activation keeps the prior saved view and corrupt input does not reach the workspace',async()=>{
 const calls=[],{db,service}=setup(async rules=>{
  if(rules[0]?.key==='broken')throw Error('rejected');
  calls.push(rules[0]?.key);
 });
 db.story=await saved(pack(),'one');await service.refresh();
 db.story=await saved(pack('broken'),'one',2);
 await assert.rejects(service.refresh(),/rejected/);
 assert.equal(service.list()[0].pack.manifest.id,'sample.capacity');
 const record=Object.values(db.story.state.tables.T_PREF_SCOPES)[0];
 record.values.tag_config_json=record.values.tag_config_json.replace('"add"','"min"');
 await assert.rejects(service.refresh(),{code:'WORKSHOP_SOURCE_CHANGED'});
 assert.deepEqual(calls,['capacity']);
});
