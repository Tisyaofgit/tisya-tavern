import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWorldlinePack,worldlinePackAsWorkshop} from '../engine/worldline-package.mjs';
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createBlockRegistry} from '../engine/worldline-registries.mjs';

const source=`
id: world.example
version: 1.0.0
name: 合成世界
stages:
  - {id: youth, label: 青年}
forms:
  - id: form.hero
    label: 角色扩展
    fields:
      - {id: life_stage, label: 生命阶段, type: enum, options: [youth, elder]}
resources:
  - {id: hero.default, kind: portrait, file: assets/hero/default.webp}
  - {id: hero.youth, kind: portrait, file: assets/hero/youth.webp}
  - {id: theme.calm, kind: music, file: assets/audio/calm.mp3}
bindings:
  - match: {role: character.hero, field: life_stage, equals: youth}
    use: hero.youth
  - {role: character.hero, default: true, use: hero.default}
  - match: {role: character.hero, field: emotion, equals: calm}
    use: theme.calm
panels:
  - id: hero
    target: {role: character.hero, fields: [name, life_stage]}
    renderer: character-dossier
    slot: tisya-world-drawer
blocks:
  - {id: whisper, extends: heart}
`;

test('YAML package declares stages, forms, resources, bindings, panels and blocks without manual IDs',()=>{
 const pack=parseWorldlinePack(source);assert.equal(pack.format,'tisya.worldline-pack/1');assert.equal(pack.stages[0].id,'youth');assert.equal(pack.forms[0].fields[0].type,'enum');assert.equal(pack.resources[0].id,'world.example:hero.default');assert.equal(pack.bindings[0].use,'world.example:hero.youth');assert.equal(pack.panels[0].slot,'tisya-world-drawer');
});

test('workspace imports once, replays identical bytes and rejects same-version mutation',()=>{
 const workspace=createWorldlineWorkspace(),first=workspace.importPackage(source),second=workspace.importPackage(source);assert.equal(first.status,'imported');assert.equal(second.status,'replayed');assert.equal(workspace.report().resources,3);assert.equal(workspace.registries.blocks.get('body').default,true);assert.equal(workspace.registries.blocks.get('world.example:whisper').slot,'anchor');assert.throws(()=>workspace.importPackage(source.replace('青年','少年')),{code:'WORLDLINE_PACK_CONTENT'});
});

test('simple one-way matching, role defaults, manual pins and ambiguity use one selector',()=>{
 const workspace=createWorldlineWorkspace();workspace.importPackage(source);
 let selected=workspace.selectResource({role:'character.hero',use:'portrait',context:{fields:{life_stage:'youth'}}});assert.equal(selected.resource.id,'world.example:hero.youth');assert.equal(selected.rule,'match');
 selected=workspace.selectResource({role:'character.hero',use:'portrait',context:{fields:{life_stage:'elder'}}});assert.equal(selected.resource.id,'world.example:hero.default');assert.equal(selected.rule,'default');
 workspace.setPin('character.hero','portrait','world.example:hero.youth');selected=workspace.selectResource({role:'character.hero',use:'portrait',context:{fields:{life_stage:'elder'}}});assert.equal(selected.rule,'manual');
 const ambiguous=source.replace('  - {role: character.hero, default: true, use: hero.default}','  - match: {role: character.hero, field: life_stage, equals: youth}\n    use: hero.default');const other=createWorldlineWorkspace();other.importPackage(ambiguous);assert.throws(()=>other.selectResource({role:'character.hero',context:{fields:{life_stage:'youth'}}}),{code:'WORLDLINE_BINDING_AMBIGUOUS'});
});

test('panel snapshots expose only declared current fields and model projection omits raw YAML and file paths',async()=>{
 const workspace=createWorldlineWorkspace();workspace.importPackage(source);const snapshot=await workspace.panelSnapshot('world.example:hero',{readFields:()=>({name:'角色A',life_stage:'youth',secret:'不应显示'})});assert.deepEqual(snapshot.fields,{name:'角色A',life_stage:'youth'});assert(!('secret' in snapshot.fields));
 const projection=workspace.modelProjection({role:'character.hero',context:{fields:{life_stage:'youth',emotion:'calm'}}}),text=JSON.stringify(projection);assert(projection.resources.includes('world.example:hero.youth'));assert(!text.includes('assets/'));assert(!text.includes('bindings:'));assert(!text.includes('secret'));
});

test('unsafe paths, unknown fields and frontend declarations fail without execution',()=>{
 assert.throws(()=>parseWorldlinePack(source.replace('assets/hero/default.webp','../secret.webp')),{code:'WORLDLINE_PACK_PATH'});
 assert.throws(()=>parseWorldlinePack(source+'\nrun: alert(1)'),{code:'WORLDLINE_PACK_FORMAT'});
 const registry=createBlockRegistry();assert.throws(()=>registry.register('body',{}),{code:'REGISTRY_DUPLICATE'});
});

test('worldline YAML enters the existing workshop Matrix lifecycle as one declarative contribution',async()=>{
 const wrapped=worldlinePackAsWorkshop(source),assembler=createWorkshopAssembler({hostVersion:'0.2.0'}),preflight=await assembler.preflight(wrapped);assert.equal(preflight.contributions[0].point,'worldline.pack');
 const projected=await assembler.project([{pack:wrapped,enabled:true}]);assert.equal(projected.draft.worldlinePacks.length,1);assert.equal(projected.draft.worldlinePacks[0].pack.resources.length,3);
 const workspace=createWorldlineWorkspace();for(const row of projected.draft.worldlinePacks)workspace.importPackage(row.pack);assert.equal(workspace.report().packages,1);assert.equal(workspace.selectResource({role:'character.hero',context:{fields:{life_stage:'youth'}}}).resource.id,'world.example:hero.youth');
});

test('ZIP binary mappings survive workshop projection and resolve workspace resource locators',async()=>{
 const wrapped=worldlinePackAsWorkshop(source,{assets:{'hero.default':'tisya-media://local-default','hero.youth':'tisya-media://local-youth','theme.calm':'tisya-media://local-calm'}}),assembler=createWorkshopAssembler({hostVersion:'0.2.0'}),projected=await assembler.project([{pack:wrapped,enabled:true}]),row=projected.draft.worldlinePacks[0];assert.equal(row.assets['hero.youth'],'tisya-media://local-youth');
 const workspace=createWorldlineWorkspace();workspace.importPackage(row.pack,{assets:row.assets});const selected=workspace.selectResource({role:'character.hero',context:{fields:{life_stage:'youth'}}});assert.equal(selected.resource.locator,'tisya-media://local-youth');
});
