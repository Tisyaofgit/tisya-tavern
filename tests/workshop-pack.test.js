import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshopAssembler,createBuiltinWorkshopRegistry,parseWorkshopPack,WORKSHOP_PACK_FORMAT} from '../engine/workshop-pack.mjs';
import {preferenceGroup,preferenceOptions,validatePreferences,validatePreferenceTexts} from '../engine/preferences.mjs';
import {createTagRegistry,validateExtensionPack} from '../engine/tag-system.mjs';
import {appearanceValues} from '../appearance-settings.js';

const pack=()=>({format:WORKSHOP_PACK_FORMAT,manifest:{id:'studio.rain',version:'1.2.0',name:'雨夜城市',host_range:'>=0.2.0 <1.0.0',capabilities:['preference.option','corpus.item','theme.tokens'],publisher:'合成测试'},entries:{slow:'慢热关系正文',rain:'雨声与潮湿街道的语料正文',brief:'雨夜摘要',tokens:{装饰程度:'丰富'}},contributions:[{id:'slow',point:'preference.option',target:'N02',data:{name:'慢热关系',text_ref:'entry:slow'}},{id:'rain',point:'corpus.item',target:'world.rules',data:{label:'雨夜街道',full_ref:'entry:rain',brief_ref:'entry:brief'}},{id:'tokens',point:'theme.tokens',target:'body',data:{values_ref:'entry:tokens'}}]});
const assembler=()=>createWorkshopAssembler({hostVersion:'0.2.0'});
const hasCode=expected=>error=>error?.code===expected;

test('one declarative package projects into all three real consumers through one draft',async()=>{
 const service=assembler(),check=await service.preflight(pack());assert.equal(check.differences.length,3);assert.match(check.sourceDigest,/^[a-f0-9]{64}$/);
 const result=await service.project([{pack:pack(),enabled:true}]),row=Object.values(result.draft.preferenceTexts)[0];
 assert.equal(validatePreferenceTexts(result.draft.preferenceTexts),result.draft.preferenceTexts);
 assert.equal(validatePreferences({choices:{N02:'custom:studio.rain:slow'},textOverrides:result.draft.preferenceTexts}).choices.N02,'custom:studio.rain:slow');
 assert.throws(()=>validatePreferences({choices:{N02:'custom:studio.rain:absent'},textOverrides:result.draft.preferenceTexts}),hasCode('PREFERENCE_OPTION'));
 assert(preferenceOptions(preferenceGroup('N02'),{},result.draft.preferenceTexts).some(option=>option.id==='custom:'+row.id&&option.effect==='慢热关系正文'));
 assert.deepEqual(validateExtensionPack(result.tagPack),[]);assert.equal(createTagRegistry([{...result.tagPack,enabled:true}]).corpora.get('studio.rain:rain').full,'雨声与潮湿街道的语料正文');
 assert.equal(appearanceValues({显示区块:result.draft.appearance},'body').装饰程度,'丰富');assert.equal(result.receipts[0].sourceDigest,check.sourceDigest);
});

test('disabled packages are preflighted but never projected or reported as active',async()=>{
 const result=await assembler().project([{pack:pack(),enabled:false}]);assert.deepEqual(result.draft,{preferenceTexts:{},appearance:{},corpora:[],tagPacks:[],worldlinePacks:[],themes:[],fonts:[],effects:[],influenceRules:[]});assert.deepEqual(result.receipts,[]);
});

test('unknown fields, executable code and undeclared capabilities fail closed',async()=>{
 const code=pack();code.plugin=()=>{};assert.throws(()=>parseWorkshopPack(code),hasCode('WORKSHOP_FORMAT'));
 const capability=pack();capability.manifest.capabilities=['preference.option','theme.tokens'];await assert.rejects(assembler().preflight(capability),hasCode('WORKSHOP_CAPABILITY_DENIED'));
 const unknown=pack();unknown.contributions[0].point='dom.execute';await assert.rejects(assembler().preflight(unknown),hasCode('WORKSHOP_CONTRIBUTION'));
});

test('every entry is strict JSON even when no contribution references it',()=>{
 const invalid=[
  value=>{value.entries.unused=()=>{};},
  value=>{value.entries.unused=undefined;},
  value=>{value.entries.unused=NaN;},
  value=>{value.entries.unused=Infinity;},
  value=>{value.entries.unused=1n;},
  value=>{value.entries.unused=Symbol('code');},
  value=>{value.entries.unused=new Date(0);},
  value=>{value.entries.unused=[undefined];},
  value=>{value.entries.unused=new Array(1);},
  value=>{value.entries.loop=value.entries;}
 ];
 for(const mutate of invalid){const value=pack();mutate(value);assert.throws(()=>parseWorkshopPack(value),hasCode('WORKSHOP_JSON'));}
 const shared={text:'可重复引用的普通数据'},value=pack();value.entries.first=shared;value.entries.second=shared;assert.equal(parseWorkshopPack(value).entries.first.text,shared.text);
});

test('references and targets are resolved only against declared entries and real owners',async()=>{
 for(const mutate of [p=>p.contributions[0].data.text_ref='entry:absent',p=>p.contributions[0].target='NOT-A-GROUP',p=>p.contributions[2].target='window',p=>p.contributions[0].data.text_ref='https://invalid']){
  const value=pack();mutate(value);await assert.rejects(assembler().preflight(value));
 }
});

test('appearance tokens retain the existing field validation instead of accepting arbitrary CSS',async()=>{
 const value=pack();value.entries.tokens={position:'fixed'};await assert.rejects(assembler().preflight(value),/配置损坏/);
 const css=pack();css.contributions[2].data.values={color:'red'};await assert.rejects(assembler().preflight(css),hasCode('WORKSHOP_DATA'));
});

test('dependencies are topologically ordered and missing, disabled, incompatible and cyclic dependencies fail',async()=>{
 const base=pack();base.manifest.id='studio.base';base.contributions=base.contributions.slice(2);base.manifest.capabilities=['theme.tokens'];
 const child=pack();child.manifest.id='studio.child';child.manifest.dependencies=[{id:'studio.base',range:'>=1.0.0 <2.0.0'}];child.contributions=child.contributions.slice(0,1);child.manifest.capabilities=['preference.option'];
 const ordered=await assembler().project([{pack:child,enabled:true},{pack:base,enabled:true}]);assert.deepEqual(ordered.receipts.map(row=>row.packageId),['studio.base','studio.child']);
 await assert.rejects(assembler().project([{pack:child,enabled:true}]),hasCode('WORKSHOP_DEPENDENCY_MISSING'));
 await assert.rejects(assembler().project([{pack:child,enabled:true},{pack:base,enabled:false}]),hasCode('WORKSHOP_DEPENDENCY_DISABLED'));
 const old=structuredClone(base);old.manifest.version='0.9.0';await assert.rejects(assembler().project([{pack:child,enabled:true},{pack:old,enabled:true}]),hasCode('WORKSHOP_DEPENDENCY_VERSION'));
 base.manifest.dependencies=[{id:'studio.child',range:'>=1.0.0'}];await assert.rejects(assembler().project([{pack:child,enabled:true},{pack:base,enabled:true}]),hasCode('WORKSHOP_DEPENDENCY_CYCLE'));
});

test('host range, duplicate package IDs and duplicate appearance writes fail closed',async()=>{
 const wildcard=pack();wildcard.manifest.host_range='*';assert.equal((await assembler().preflight(wildcard)).pack.manifest.host_range,'*');const incompatible=pack();incompatible.manifest.host_range='>=9.0.0';await assert.rejects(assembler().preflight(incompatible),hasCode('WORKSHOP_HOST_RANGE'));
 await assert.rejects(assembler().project([{pack:pack(),enabled:true},{pack:pack(),enabled:true}]),hasCode('WORKSHOP_PACKAGE_DUPLICATE'));
 const other=pack();other.manifest.id='studio.other';other.contributions=other.contributions.slice(2);other.manifest.capabilities=['theme.tokens'];const one=pack();one.contributions=one.contributions.slice(2);one.manifest.capabilities=['theme.tokens'];await assert.rejects(assembler().project([{pack:one,enabled:true},{pack:other,enabled:true}]),hasCode('WORKSHOP_THEME_CONFLICT'));
});

test('repeated projection is identical and any source change changes the receipt digest',async()=>{
 const service=assembler(),input=[{pack:pack(),enabled:true}],first=await service.project(input),second=await service.project(input);assert.deepEqual(second,first);
 const changed=pack();changed.entries.slow+='。';const check=await service.preflight(changed);assert.notEqual(check.sourceDigest,first.receipts[0].sourceDigest);
});

test('registry rejects duplicate descriptors and exposes immutable contract copies',()=>{
 const registry=createBuiltinWorkshopRegistry();assert.equal(registry.list().length,11);assert.deepEqual(registry.get('rule.influence').schema,['rules_ref']);const point=registry.get('preference.option');assert.throws(()=>registry.register(point),hasCode('WORKSHOP_POINT'));point.schema.push('code');assert(!registry.get('preference.option').schema.includes('code'));
});

test('complete tag packages use the existing validator and preserve all registry collections',async()=>{
 const legacy={manifest:{package:'studio.complete',name:'完整合成标签包',version:'1.0.0',schema_version:1,namespace:'studio'},poles:[],axes:[],corpora:[{id:'rain',label:'雨夜',slot:'style',full:'完整语料'}],techniques:[],chains:[],tags:[]};
 const value={format:WORKSHOP_PACK_FORMAT,manifest:{id:'studio.complete',version:'1.0.0',name:'完整标签迁移',host_range:'*',capabilities:['tag.pack'],dependencies:[]},entries:{complete:legacy},contributions:[{id:'all',point:'tag.pack',target:'tags',data:{pack_ref:'entry:complete'}}]};
 const result=await assembler().project([{pack:value,enabled:true}]);assert.equal(result.draft.tagPacks.length,1);assert.equal(result.draft.tagPacks[0].corpora[0].full,'完整语料');assert.equal(createTagRegistry(result.draft.tagPacks.map(pack=>({...pack,enabled:true}))).corpora.get('rain').full,'完整语料');
 const collision=structuredClone(value);
 collision.entries.complete.tags.push({id:'studio.other',label:'幼驯染'});
 await assert.rejects(assembler().preflight(collision),hasCode('WORKSHOP_TAG_PACK'));
 await assert.rejects(assembler().project([{pack:collision,enabled:true}]),hasCode('WORKSHOP_TAG_PACK'));
 const broken=structuredClone(value);broken.entries.complete.corpora={};await assert.rejects(assembler().preflight(broken),hasCode('WORKSHOP_TAG_PACK'));
});

function editions(version='1.2.0',range='1.2.0'){
 const base=pack(),extra=pack();
 base.manifest.version=version;
 extra.manifest.id='studio.extra';extra.manifest.dependencies=[{id:base.manifest.id,range}];
 extra.contributions=[extra.contributions[1]];extra.manifest.capabilities=['corpus.item'];
 return [{pack:extra,enabled:true,scope:'story'},{pack:base,enabled:true,scope:'global'}];
}
test('a release candidate cannot stand in for the pinned release, while the host uses its API line',async()=>{
 const a=createWorkshopAssembler({hostVersion:'0.2.0-alpha.1'});
 for(const range of ['1.2.0','>=1.2.0 <2.0.0']){
  await assert.rejects(a.project(editions('1.2.0-rc.1',range)),e=>e.code==='WORKSHOP_DEPENDENCY_VERSION'&&e.message.includes('studio.extra')&&e.message.includes('1.2.0-rc.1')&&e.message.includes(range));
 }
 const result=await a.project(editions('1.3.1','>=1.2.0 <2.0.0'));
 assert.deepEqual(result.receipts.map(r=>r.version),['1.3.1','1.2.0']);
 await assert.rejects(a.project(editions('9007199254740993.0.0','9007199254740992.0.0')),hasCode('WORKSHOP_DEPENDENCY_VERSION'));
});
test('a global package cannot resolve a story-only dependency',async()=>{
 const a=assembler(),rows=editions();
 rows[0].scope='global';rows[1].scope='story';
 await assert.rejects(a.project(rows),hasCode('WORKSHOP_DEPENDENCY_SCOPE'));
 rows[0].scope='story';assert.equal((await a.project(rows)).receipts.length,2);
 rows[0].scope='other';await assert.rejects(a.project(rows),hasCode('WORKSHOP_PACKAGE_SCOPE'));
});
test('range syntax is checked completely before resolution and errors name the dependent package',async()=>{
 const a=assembler(),[extra]=editions('1.2.0','>9.0.0 malformed');
 await assert.rejects(a.preflight(extra.pack),hasCode('WORKSHOP_VERSION_RANGE'));
 const [child]=editions();
 await assert.rejects(a.project([child]),e=>e.code==='WORKSHOP_DEPENDENCY_MISSING'&&e.message.includes('studio.extra')&&e.message.includes('studio.rain')&&e.message.includes('1.2.0'));
 const disabled=editions();disabled[1].enabled=false;
 await assert.rejects(a.project(disabled),e=>e.code==='WORKSHOP_DEPENDENCY_DISABLED'&&e.message.includes('studio.extra')&&e.message.includes('studio.rain'));
});
test('preflight source receipts are verified when supplied, including disabled persisted records',async()=>{
 const a=assembler(),checked=await a.preflight(pack(),{enabled:true});
 assert.equal((await a.project([checked])).receipts[0].sourceDigest,checked.sourceDigest);
 const forged=structuredClone(checked);forged.pack.entries.slow='PRIVATE_REPLACEMENT';
 await assert.rejects(a.project([forged]),hasCode('WORKSHOP_SOURCE_CHANGED'));
 const row={pack:pack(),enabled:false,recordId:'workshop:studio.rain',kind:'content',scope:'story'};
 await assert.rejects(a.project([row]),hasCode('WORKSHOP_SOURCE_CHANGED'));
});
test('different carriers cannot publish competing copies of one world and an alias cannot disguise its version',async()=>{
 const {worldlinePackAsWorkshop}=await import('../engine/worldline-package.mjs');
 const one=worldlinePackAsWorkshop({id:'studio.stage',version:'1.0.0'});
 const two=structuredClone(one);two.manifest.id='studio.another';two.entries.world.version='1.0.1';
 const a=assembler(),rows=[{pack:one,enabled:true},{pack:two,enabled:true}];
 await assert.rejects(a.project(rows),hasCode('WORKSHOP_WORLD_DUPLICATE'));
 rows[1].enabled=false;assert.equal((await a.project(rows)).draft.worldlinePacks.length,1);
 two.manifest.id=one.manifest.id;
 await assert.rejects(a.preflight(two),hasCode('WORKSHOP_WORLD_VERSION'));
});
test('inspection follows the last assembly attempt without retaining package data',async()=>{
 const a=assembler(),rows=editions();
 assert.equal(a.report().stage,'empty');
 await a.project(rows);
 assert.deepEqual(a.report(),{stage:'available',code:'OK',packages:2,enabled:2,dependencies:1,checked:0});
 const bad=editions();bad[0].pack.manifest.dependencies[0].id='PRIVATE_DEPENDENCY';
 await assert.rejects(a.project(bad),hasCode('WORKSHOP_DEPENDENCY_MISSING'));
 assert.equal(a.report().code,'WORKSHOP_DEPENDENCY_MISSING');
 assert.doesNotMatch(JSON.stringify(a.report()),/PRIVATE|studio|1\.2\.0/);
 const slow=a.project(rows);await a.project([]);await slow;
 assert.equal(a.report().stage,'empty');
});
