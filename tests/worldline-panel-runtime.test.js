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

test('automatic panel refresh compares only declared data, explicit refresh remains available',async t=>{
 const f=setup(),renderers=createPanelRendererRegistry(),seen=[];
 let context;
 renderers.register('status',{mount(c){
  context=c;
  const paint=state=>{seen.push(state.version);c.root.textContent=state.fields.name;};
  paint(c.getState());return c.subscribe(paint);
 }});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:f.values});
 t.after(()=>view.dispose());
 await view.open('world.panel:status');
 const node=f.root.firstChild.firstChild;
 f.workspace.syncConfiguration(null);
 f.setValues({...f.values(),secret:'changed'});
 assert.equal(await view.update({ifChanged:true}),false);
 assert.equal(f.root.firstChild.firstChild,node);
 assert.equal(context.getState().version,1);
 assert.deepEqual(seen,[1]);
 assert.equal(await view.update(),true);
 const readFields=target=>{
  assert.deepEqual(target.fields,['name','life_stage']);
  return {name:'B',life_stage:{version:1,list:[0,false,null]},secret:'hidden'};
 };
 assert.equal(await view.update({ifChanged:true,readFields}),true);
 assert.equal(await view.update({ifChanged:true,readFields}),false);
 assert.equal(Object.hasOwn(context.getState().fields,'secret'),false);
 assert.equal(await view.update({ifChanged:true,readFields:()=>({name:'B',life_stage:{version:2,list:[0,false,null]}})}),true);
 assert.equal(await view.update({ifChanged:true,readFields:()=>({name:'B',life_stage:{version:2,list:[0,false,'']}})}),true);
 assert.equal(await view.update({ifChanged:true}),true);
 assert.equal(f.root.textContent,'角色A');
 assert.deepEqual(seen,[1,2,3,4,5,6]);
});

test('newer unchanged data, a changed owner or remount cancels late reads before delivery',async t=>{
 const f=setup(),view=f.runtime,id='world.panel:status';
 t.after(()=>view.dispose());
 await view.open(id);
 for(const kind of ['identical','revoked','remount','late failure']){
  const pending=Promise.withResolvers();
  let active=true;
  const job=view.update({ifChanged:true,current:()=>active,readFields:()=>pending.promise});
  if(kind==='identical')assert.equal(await view.update({ifChanged:true}),false);
  else if(kind==='remount')await view.open(id);
  else active=false;
  if(kind==='late failure')pending.reject(Error('expired'));
  else pending.resolve({name:'stale'});
  assert.equal(await job,false);
  assert.equal(f.root.textContent,'角色A:youth');
 }
 let reads=0;
 assert.equal(await view.update({current:()=>false,readFields:()=>reads++}),false);
 assert.equal(reads,0);
 await assert.rejects(view.update({ifChanged:true,readFields:()=>{throw Error('current failure');}}),/current failure/);
 assert.equal(f.root.textContent,'角色A:youth');
});

test('authorized external panels retain notifications for resources outside their field snapshot',async t=>{
 const workspace=createWorldlineWorkspace();
 workspace.importPackage({id:'world.external',version:'1.0.0',frontend:{'panel.js':'code'},
  panels:[{id:'status',target:{role:'character.hero',fields:['name']},renderer:'custom',slot:'tisya-world-drawer',frontend:'panel.js'}]});
 const root=new Window().document.createElement('div'),versions=[];
 const view=createWorldlinePanelRuntime({root,workspace,readFields:()=>({name:'A'}),renderers:createPanelRendererRegistry(),
  frontendLoader:async()=>({mount:context=>context.subscribe(state=>versions.push(state.version))})});
 t.after(()=>view.dispose());
 await view.open('world.external:status');
 assert.equal(view.affected({complete:true,fields:[],records:[]}),true);
 assert.equal(await view.update({ifChanged:true}),true);
 assert.deepEqual(versions,[2]);
});

test('the first snapshot may finish after a newer commit or fail late without blocking the opening panel',async t=>{
 const f=setup(),renderers=createPanelRendererRegistry(),initial=Promise.withResolvers(),seen=[],id='world.panel:status';
 renderers.register('status',{mount(c){seen.push(c.getState().fields.name);c.root.textContent=seen[0];}});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:()=>initial.promise});
 t.after(()=>view.dispose());
 const open=view.open(id);
 assert.equal(view.report().opening,id);
 assert.equal(view.report().mounted,null);
 assert.equal(view.affected({complete:true,fields:[],records:[]}),true);
 assert.equal(await view.update({readFields:()=>({name:'latest'}),ifChanged:true}),true);
 assert.deepEqual(await open,{status:'mounted',panelId:id,version:1});
 assert.equal(view.report().opening,null);
 initial.reject(Error('superseded'));
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(seen,['latest']);
 assert.equal(f.root.textContent,'latest');
});

test('updates during an asynchronous mount settle before reveal and notify late subscribers once',async t=>{
 const f=setup(),renderers=createPanelRendererRegistry(),started=Promise.withResolvers(),release=Promise.withResolvers();
 const last=Promise.withResolvers(),seen=[];
 renderers.register('status',{async mount(c){
  c.root.textContent=c.getState().fields.name;
  started.resolve();await release.promise;
  return c.subscribe(state=>{seen.push(state.version);c.root.textContent=state.fields.name;});
 }});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:f.values});
 t.after(()=>view.dispose());
 const open=view.open('world.panel:status');
 await started.promise;
 assert.equal(f.root.firstChild.style.display,'none');
 assert.equal(await view.update({readFields:()=>({name:'intermediate'})}),true);
 const update=view.update({readFields:()=>last.promise});
 release.resolve();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(view.report().mounted,null);
 assert.equal(f.root.firstChild.style.display,'none');
 last.resolve({name:'final'});
 assert.equal(await update,true);
 assert.equal((await open).version,2);
 assert.deepEqual(seen,[2]);
 assert.equal(f.root.firstChild.style.display,'contents');
 assert.equal(f.root.textContent,'final');
});

test('closing while an opening refresh is pending cancels delivery and releases the mounted renderer',async()=>{
 const f=setup(),renderers=createPanelRendererRegistry(),started=Promise.withResolvers(),release=Promise.withResolvers();
 const read=Promise.withResolvers();let disposed=0,paints=0;
 renderers.register('status',{async mount(c){
  c.subscribe(()=>paints++);started.resolve();await release.promise;
  return ()=>disposed++;
 }});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:f.values});
 const open=view.open('world.panel:status');
 await started.promise;
 const update=view.update({readFields:()=>read.promise});
 release.resolve();await new Promise(resolve=>setImmediate(resolve));
 await view.dispose();
 assert.equal((await open).status,'stale');
 read.resolve({name:'too late'});
 assert.equal(await update,false);
 assert.equal(disposed,1);
 assert.equal(paints,0);
 assert.equal(f.root.textContent,'');
 assert.equal(view.report().opening,null);
});

test('an update arriving while a previous renderer disposes supplies the next initial snapshot',async t=>{
 const f=setup(),renderers=createPanelRendererRegistry(),release=Promise.withResolvers(),id='world.panel:status';
 let reads=0;
 renderers.register('status',{mount(c){c.root.textContent=c.getState().fields.name;return ()=>release.promise;}});
 const view=createWorldlinePanelRuntime({root:f.root,workspace:f.workspace,renderers,readFields:()=>{reads++;return f.values();}});
 t.after(()=>view.dispose());
 await view.open(id);
 const next=view.open(id);
 assert.equal(view.report().opening,id);
 assert.equal(await view.update({readFields:()=>({name:'new'})}),true);
 release.resolve();
 assert.equal((await next).status,'mounted');
 assert.equal(f.root.textContent,'new');
 assert.equal(reads,1);
});
