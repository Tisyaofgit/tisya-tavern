import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlinePanelRuntime} from '../engine/worldline-panel-runtime.mjs';
import {createPanelRendererRegistry} from '../engine/worldline-registries.mjs';

function setup(){
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.panel',version:'1.0.0',resources:[],bindings:[],blocks:[],forms:[],stages:[],panels:[{id:'status',target:{role:'character.hero',fields:['name','life_stage']},renderer:'status',slot:'tisya-world-drawer'}]});
 let values={name:'角色A',life_stage:'youth',secret:'hidden'},disposed=0;const renderers=createPanelRendererRegistry();renderers.register('status',{mount(context){const node=context.root.ownerDocument.createElement('div');context.root.append(node);const render=state=>{node.textContent=state.fields.name+':'+state.fields.life_stage;};render(context.getState());const unsubscribe=context.subscribe(render);return()=>{disposed++;unsubscribe();node.remove();};}});
 const document=new Window().document,root=document.createElement('div');document.body.append(root);const runtime=createWorldlinePanelRuntime({root,workspace,renderers,readFields:()=>values});return {workspace,runtime,root,values:()=>values,setValues:value=>values=value,disposed:()=>disposed};
}

test('panel runtime mounts declared fields, subscribes to current values and disposes stale instances',async()=>{
 const f=setup();assert.equal((await f.runtime.open('world.panel:status')).status,'mounted');assert.equal(f.root.textContent,'角色A:youth');f.setValues({name:'角色A',life_stage:'elder'});await f.runtime.update();assert.equal(f.root.textContent,'角色A:elder');assert.equal(f.runtime.report().subscriptions,1);f.runtime.close();assert.equal(f.disposed(),1);assert.equal(f.runtime.report().subscriptions,0);await f.runtime.dispose();
});

test('custom frontend cannot execute without the explicit authorized loader',async()=>{
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.frontend',version:'1.0.0',resources:[],bindings:[],blocks:[],forms:[],stages:[],frontend:{'panel.js':'code'},panels:[{id:'status',target:{role:'character.hero',fields:['name']},renderer:'custom',slot:'tisya-world-drawer',frontend:'panel.js'}]});
 const document=new Window().document,root=document.createElement('div');document.body.append(root);const runtime=createWorldlinePanelRuntime({root,workspace,renderers:createPanelRendererRegistry(),readFields:()=>({name:'A'})});await assert.rejects(()=>runtime.open('world.frontend:status'),{code:'WORLDLINE_FRONTEND_PERMISSION'});await runtime.dispose();
});

test('closing a pending mount revokes subscriptions and action access immediately',async()=>{
 const f=setup(),renderers=createPanelRendererRegistry(),pending=Promise.withResolvers(),started=Promise.withResolvers();
 let ctx,disposed=0,performed=0;
 renderers.register('status',{async mount(c){ctx=c;c.subscribe(()=>{});started.resolve();await pending.promise;return()=>disposed++;}});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:f.values,onAction:async()=>performed++});
 const open=view.open('world.panel:status');await started.promise;view.close();
 assert(ctx.signal.aborted);assert.equal(view.report().subscriptions,0);
 await assert.rejects(ctx.actions.perform('read'),{code:'WORLDLINE_PANEL_STALE'});
 assert.throws(()=>ctx.getState(),{code:'WORLDLINE_PANEL_STALE'});assert.equal(performed,0);
 pending.resolve();assert.equal((await open).status,'stale');assert.equal(disposed,1);
});
test('a late snapshot cannot replace another panel state or expose its fields to an earlier context',async()=>{
 const f=setup(),g=Promise.withResolvers(),renderers=createPanelRendererRegistry(),contexts=[];
 let calls=0;renderers.register('status',{mount(c){contexts.push(c);}});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:()=>++calls===2?g.promise:{name:'current'}});
 await view.open('world.panel:status');const delayed=view.open('world.panel:status');
 await view.open('world.panel:status');g.resolve({name:'outdated'});assert.equal((await delayed).status,'stale');
 assert.equal(contexts.at(-1).getState().fields.name,'current');assert.throws(()=>contexts[0].getState(),{code:'WORLDLINE_PANEL_STALE'});
 await view.dispose();
});
test('a failed renderer releases every listener and leaves the root ready to reopen',async()=>{
 const f=setup(),renderers=createPanelRendererRegistry();let fail=true;
 renderers.register('status',{mount(c){c.subscribe(()=>{});c.root.textContent='pending';if(fail)throw Error('failed');}});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:f.values});
 await assert.rejects(view.open('world.panel:status'),/failed/);assert.equal(view.report().subscriptions,0);assert.equal(f.root.textContent,'');
 fail=false;await view.open('world.panel:status');assert.equal(view.report().subscriptions,1);await view.dispose();
});
