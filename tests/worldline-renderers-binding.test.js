import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlinePanelRuntime} from '../engine/worldline-panel-runtime.mjs';
import {createPanelRendererRegistry} from '../engine/worldline-registries.mjs';
import {registerBuiltinWorldlinePanelRenderers} from '../engine/worldline-renderers.mjs';
import {mountWorldlineBindingEditor} from '../engine/worldline-binding-editor.mjs';
import {defaultWorldlineConfig} from '../engine/worldline-config.mjs';

function workspace(){const value=createWorldlineWorkspace();value.importPackage({id:'world.ui',version:'1.0.0',characters:[{id:'hero',label:'主角',binding:'user'}],resources:[{id:'young',kind:'portrait'},{id:'old',kind:'portrait'}],bindings:[],forms:[],panels:[{id:'hero',target:{role:'character.hero',fields:['name','life_stage']},renderer:'character-dossier',slot:'tisya-world-drawer'}],blocks:[]});return value;}

test('built-in character dossier renders live whitelisted fields and resolves its portrait through controlled actions',async()=>{
 const document=new Window().document,root=document.createElement('div');document.body.append(root);const registry=registerBuiltinWorldlinePanelRenderers(createPanelRendererRegistry()),runtime=createWorldlinePanelRuntime({root,workspace:workspace(),renderers:registry,readFields:()=>({name:'角色A',life_stage:'青年',secret:'隐藏'}),resolveAsset:async reference=>{assert.equal(reference.role,'character.hero');return 'blob:portrait';}});await runtime.open('world.ui:hero');await new Promise(resolve=>setTimeout(resolve,0));assert.equal(root.querySelector('img').src,'blob:portrait');assert.match(root.textContent,/角色A/);assert.match(root.textContent,/青年/);assert.doesNotMatch(root.textContent,/隐藏/);await runtime.dispose();
});

test('binding editor selects existing live fields and saves a manual rule to the same world configuration',async()=>{
 const document=new Window().document,root=document.createElement('div');document.body.append(root);let config=defaultWorldlineConfig(),changes=0;const worldline={read:async()=>structuredClone(config),save:async next=>{config=structuredClone(next);changes++;return config;}},reader={describeRole:async()=>[{key:'life_stage',label:'生命阶段',type:'TEXT',value:'青年'}]},editor=mountWorldlineBindingEditor(document,{workspace:workspace(),worldline,reader,listTargets:()=>[],onChange:()=>{}});await editor.mount(root);const value=root.querySelector('input[aria-label="比较值"]');value.value='青年';value.oninput();const save=[...root.querySelectorAll('button')].find(row=>row.textContent==='保存字段绑定');await save.onclick();assert.equal(changes,1);assert.equal(config.binding_rules.length,1);assert.equal(config.binding_rules[0].field,'life_stage');assert.equal(config.binding_rules[0].value,'青年');assert.equal(config.binding_rules[0].resource,'world.ui:young');editor.dispose();
});
