import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativePluginHost,parseNativePlugin,preflightNativePlugin,NATIVE_PLUGIN_FORMAT} from '../engine/native-plugin.mjs';

function plugin({id='studio.native',source='return {activate(){api.notify("active:"+api.id)},deactivate(){api.notify("disposed:"+api.id)}};',permissions=['host.ui'],dependencies=[]}={}){return {format:NATIVE_PLUGIN_FORMAT,manifest:{id,version:'1.0.0',name:'合成程序包',host_range:'*',dependencies,publisher:'test'},source,permissions};}
async function preflight(row,hostVersion='0.2.0'){const value=await preflightNativePlugin(row.pack??row,{hostVersion});return {kind:'native',pack:value.pack,enabled:row.enabled===true,sourceDigest:value.sourceDigest,permissionDigest:value.permissionDigest,authorization:row.authorization??null,preflight:value};}
async function authorized(row){const next=await preflight({...row,enabled:true});next.authorization={accepted:true,sourceDigest:next.sourceDigest,permissionDigest:next.permissionDigest};return next;}

test('native packages are valid JSON with exact manifests and fail closed on unknown permissions',async()=>{
 const value=plugin();assert.equal(parseNativePlugin(value,{hostVersion:'0.2.0'}).manifest.id,'studio.native');const result=await preflightNativePlugin(value,{hostVersion:'0.2.0'});assert.equal(result.sourceDigest.length,64);assert.equal(result.permissionDigest.length,64);assert.equal(result.pack.manifest.id,'studio.native');assert.notEqual(result.pack,value);
 assert.throws(()=>parseNativePlugin({...value,permissions:['filesystem']}),/权限/);assert.throws(()=>parseNativePlugin({...value,manifest:{...value.manifest,host_range:'0.2.0'}},{hostVersion:'0.3.0'}),/宿主/);assert.throws(()=>parseNativePlugin({...value,source:'return {};',extra:true}),/字段/);
 const sparse=plugin();sparse.manifest.dependencies=new Array(1);assert.throws(()=>parseNativePlugin(sparse),error=>error.code==='NATIVE_PLUGIN_JSON');const extra=plugin();extra.manifest.dependencies.extra='forbidden';assert.throws(()=>parseNativePlugin(extra),error=>error.code==='NATIVE_PLUGIN_JSON');
});

test('disabled or unauthorized source never executes; explicit authorization activates and disposes',async()=>{
 const events=[],host=createNativePluginHost({hostVersion:'0.2.0',capabilities:{'host.ui':()=>({notify:text=>events.push(text)})}}),pack=plugin();let row=await preflight({pack,enabled:false});await host.reconcile([row]);assert.deepEqual(events,[]);assert.deepEqual(host.active(),[]);
 row=await authorized({pack});await host.reconcile([row]);assert.deepEqual(events,['active:studio.native']);await host.reconcile([row]);assert.deepEqual(events,['active:studio.native'],'idempotent rescan must not rerun activation');const {preflight:ignored,...rawMatrixRow}=row;await host.reconcile([rawMatrixRow]);assert.deepEqual(events,['active:studio.native'],'raw Matrix rows must be preflighted before an idempotent rescan');await assert.rejects(host.reconcile([{...rawMatrixRow,sourceDigest:'0'.repeat(64)}]),error=>error.code==='NATIVE_PLUGIN_INTEGRITY');assert.deepEqual(host.active(),['studio.native']);
 row.enabled=false;await host.reconcile([row]);assert.deepEqual(events,['active:studio.native','disposed:studio.native']);await host.dispose();
});

test('code or permission changes revoke the old authorization and require a new receipt',async()=>{
 const events=[],host=createNativePluginHost({hostVersion:'0.2.0',capabilities:{'host.ui':()=>({notify:text=>events.push(text)})}}),pack=plugin();let row=await authorized({pack});await host.reconcile([row]);
 const changed=plugin({source:'return {activate(){api.notify("replacement")}};'}),next=await preflight({pack:changed,enabled:true});next.authorization=row.authorization;await host.reconcile([next]);assert.deepEqual(host.active(),[]);assert(events.includes('disposed:studio.native'));assert(!events.includes('replacement'));
 const elevated=plugin({permissions:['host.ui','network']});const elevatedRow=await preflight({pack:elevated,enabled:true});elevatedRow.authorization=row.authorization;await host.reconcile([elevatedRow]);assert.deepEqual(host.active(),[]);
});

test('capability facade only exposes declared services and dependency order is deterministic',async()=>{
 const events=[],host=createNativePluginHost({hostVersion:'0.2.0',capabilities:{'host.ui':()=>({notify:text=>events.push(text)}),network:()=>({fetch:async()=>({ok:true})})}});
 const dependent=plugin({id:'studio.dependent',dependencies:['studio.base'],source:'return {activate(){api.notify("dependent")},deactivate(){api.notify("dependent-off")}};'}),base=plugin({id:'studio.base',source:'return {activate(){api.notify("base");api.missing?.()},deactivate(){api.notify("base-off")}};'});
 const rows=[await authorized({pack:dependent}),await authorized({pack:base})];await host.reconcile(rows);assert.deepEqual(events,['base','dependent']);await host.reconcile(rows.map(row=>({...row,enabled:false})));assert.deepEqual(events,['base','dependent','dependent-off','base-off']);
 const missing=plugin({id:'studio.missing',dependencies:['absent']});await assert.rejects(host.reconcile([await authorized({pack:missing})]),/依赖未安装/);
});

test('activation failures are visible and do not remain registered as active',async()=>{
 const host=createNativePluginHost({hostVersion:'0.2.0',capabilities:{'host.ui':()=>({notify(){}})}}),pack=plugin({source:'throw new Error("synthetic failure")'});await assert.rejects(host.reconcile([await authorized({pack})]),/启用失败.*synthetic failure/);assert.deepEqual(host.active(),[]);
});

test('tools and panels use controlled registration and are released before plugin disposal',async()=>{
 const events=[],host=createNativePluginHost({hostVersion:'0.2.0',capabilities:{'host.ui':pack=>({notify:text=>events.push(text),registerTool:descriptor=>host.register(pack.manifest.id,'tool',descriptor),registerPanel:descriptor=>host.register(pack.manifest.id,'panel',descriptor)})}});
 const source='const off=api.registerTool({id:"hello",title:"问候",run(value){api.notify(value)}});api.registerPanel({id:"panel",title:"面板",run(node){node.textContent="合成面板"}});return {deactivate(){api.notify("off"),off()}};';
 const row=await authorized({pack:plugin({source,permissions:['host.ui']})});await host.reconcile([row]);const registrations=host.registrations('studio.native');assert.equal(registrations.length,2);await host.invoke(registrations[0].key,'工具已执行');const panel={textContent:''};await host.invoke(registrations[1].key,panel);assert.equal(panel.textContent,'合成面板');await host.reconcile([{...row,enabled:false}]);assert.deepEqual(host.registrations(),[]);assert.deepEqual(events,['工具已执行','off']);await assert.rejects(host.invoke(registrations[0].key),/已停用/);
});

test('worldline native panel references mount only through authorized active plugins and dispose on deactivation',async()=>{
 const events=[],host=createNativePluginHost({hostVersion:'0.2.0',capabilities:{'host.ui':pack=>({notify:text=>events.push(text),registerPanel:descriptor=>host.register(pack.manifest.id,'panel',descriptor)})}}),source='api.registerPanel({id:"dossier",title:"档案",run(context){api.notify("mount");return()=>api.notify("unmount")}});return {};';const row=await authorized({pack:plugin({source,permissions:['host.ui']})});await host.reconcile([row]);const controller=new AbortController(),dispose=await host.mount('native:studio.native:dossier',{signal:controller.signal});assert.deepEqual(events,['mount']);await host.reconcile([{...row,enabled:false}]);assert.deepEqual(events,['mount','unmount']);await assert.rejects(()=>host.mount('native:studio.native:dossier',{}),{code:'NATIVE_PLUGIN_AUTHORIZATION'});await dispose();
});

function localHost(events=[],extra={}){
 const capabilities={'host.ui':pack=>({
  notify:value=>events.push(value),
  registerTool:d=>host.register(pack.manifest.id,'tool',d),
  registerPanel:d=>host.register(pack.manifest.id,'panel',d)
 }),...extra};
 const host=createNativePluginHost({hostVersion:'0.2.0',capabilities});
 return {host,events,capabilities};
}
test('retiring a provider releases active dependents before it and prevents their tools from running',async()=>{
 const {host,events}=localHost();
 const base=await authorized({pack:plugin({id:'s.base'})}),child=await authorized({pack:plugin({id:'s.child',dependencies:['s.base'],source:'api.registerTool({id:"go",title:"go",run(){api.notify("tool")}});return {dispose(){api.notify("child-off")}}'})});
 await host.reconcile([child,base]);const key=host.registrations()[0].key;
 await host.reconcile([child,{...base,authorization:null}]);
 assert.deepEqual(host.active(),[]);assert.deepEqual(host.registrations(),[]);
 assert.deepEqual(events.slice(-2),['child-off','disposed:s.base']);
 await assert.rejects(host.invoke(key),{code:'NATIVE_PLUGIN_REGISTRATION'});
 await host.reconcile([child,base]);await host.deactivate('s.base');assert.deepEqual(host.active(),[]);
});
test('a disabled package with an absent dependency stays dormant and does not block an unrelated authorized tool',async()=>{
 const {host}=localHost(),idle=await preflight({pack:plugin({id:'s.idle',dependencies:['s.absent']})});
 await host.reconcile([idle,await authorized({pack:plugin()})]);assert.deepEqual(host.active(),['studio.native']);await host.dispose();
});
test('late panel completion cannot attach to an identically named replacement or a closed view',async()=>{
 const {host}=localHost();
 const source='api.registerPanel({id:"view",title:"view",run:async ctx=>{await ctx.ready;return ctx.release}});return {}';
 const row=await authorized({pack:plugin({source})}),ref='native:studio.native:view';
 await host.reconcile([row]);
 let releases=0;
 const gate=Promise.withResolvers(),open=host.mount(ref,{ready:gate.promise,release:()=>releases++});
 await host.reconcile([]);await host.reconcile([row]);gate.resolve();
 await assert.rejects(open,{code:'NATIVE_PLUGIN_PANEL_STALE'});assert.equal(releases,1);
 const another=Promise.withResolvers(),c=new AbortController();
 const pending=host.mount(ref,{ready:another.promise,signal:c.signal,release:()=>releases++});
 c.abort();another.resolve();await assert.rejects(pending,{code:'NATIVE_PLUGIN_PANEL_STALE'});
 await assert.rejects(host.mount(ref,{signal:c.signal}),{code:'NATIVE_PLUGIN_PANEL_STALE'});
 assert.equal(releases,2);await host.dispose();assert.equal(releases,2);
});
test('stale tool calls and unregister handles cannot act on a later installation',async()=>{
 const {host,events}=localHost(),record=await authorized({pack:plugin({source:'const off=api.registerTool({id:"go",title:"view",run:async ctx=>{ctx.capture(off);await ctx.ready;api.notify("late")}});return {}'})});
 await host.reconcile([record]);const key=host.registrations()[0].key;
 const pending=Promise.withResolvers();let off;
 const job=host.invoke(key,{capture:cb=>{off=cb},ready:pending.promise});
 await host.reconcile([]);await host.reconcile([record]);off();
 assert.equal(host.registrations().length,1);pending.resolve();
 await assert.rejects(job,{code:'NATIVE_PLUGIN_AUTHORIZATION'});assert.deepEqual(events,[]);await host.dispose();
});
test('tools are hidden until activation is complete and revocation interrupts pending activation',async()=>{
 const gate=Promise.withResolvers(),start=Promise.withResolvers();
 const {host,events}=localHost([],{'chat.read':()=>({messages:()=>{start.resolve();return gate.promise;}})});
 const row=await authorized({pack:plugin({permissions:['host.ui','chat.read'],source:'api.registerTool({id:"go",title:"go",run(){api.notify("bad")}});return {async activate(){await api.messages();api.notify("ready")}}'})});
 const job=host.reconcile([row]);await start.promise;
 assert.deepEqual(host.registrations(),[]);assert.deepEqual(host.active(),[]);
 await host.reconcile([]);gate.resolve();await job;
 assert.deepEqual(events,[]);assert.deepEqual(host.active(),[]);
});
test('one failing cleanup cannot leak sibling registrations or skip disposal',async()=>{
 const {host,events}=localHost(),source='api.registerPanel({id:"view",title:"x",run:()=>()=>{throw Error("PRIVATE")},dispose(){api.notify("panel")}});return {deactivate(){throw Error("PRIVATE")},dispose(){api.notify("release")}}';
 await host.reconcile([await authorized({pack:plugin({source})})]);
 await host.mount('native:studio.native:view',{});
 await assert.rejects(host.dispose(),{code:'NATIVE_PLUGIN_DISPOSAL'});
 assert.deepEqual(events,['panel','release']);assert.deepEqual(host.active(),[]);assert.deepEqual(host.registrations(),[]);
 assert.doesNotMatch(JSON.stringify(host.report()),/PRIVATE|studio/);
});
test('missing host services never execute the optional entry and diagnostics do not reveal source',async()=>{
 const {host,events}=localHost(),row=await authorized({pack:plugin({permissions:['host.ui','storage'],source:'api.notify("PRIVATE");return {}'})});
 await assert.rejects(host.reconcile([row]),{code:'NATIVE_PLUGIN_CAPABILITY'});assert.deepEqual(events,[]);
 assert.equal(host.report().code,'NATIVE_PLUGIN_CAPABILITY');assert.equal(host.report().active,0);
 assert.doesNotMatch(JSON.stringify(host.report()),/PRIVATE|studio|source|storage/);
});
test('a panel loses access and releases subscriptions on revocation even while the world stays open',async()=>{
 const {host}=localHost(),source='api.registerPanel({id:"p",title:"t",run(ctx){ctx.capture(ctx);ctx.subscribe(()=>{});}});return {}';
 const row=await authorized({pack:plugin({source})});
 await host.reconcile([row]);
 let ctx,subscriptions=0;const gate=Promise.withResolvers();
 const close=await host.mount('native:studio.native:p',{getState:()=>({ok:true}),capture:v=>ctx=v,subscribe(){subscriptions++;return ()=>subscriptions--;},actions:{perform:()=>gate.promise}});
 const pending=ctx.actions.perform();
 assert.equal(subscriptions,1);assert.equal(host.report().mounts,1);
 await host.reconcile([{...row,authorization:null}]);gate.resolve('discard');
 await assert.rejects(pending,{code:'NATIVE_PLUGIN_PANEL_STALE'});
 assert.throws(()=>ctx.getState(),{code:'NATIVE_PLUGIN_PANEL_STALE'});
 assert.equal(ctx.signal.aborted,true);assert.equal(subscriptions,0);await close();assert.equal(subscriptions,0);
});
test('closing a workshop detail releases both mounted and still pending content',async()=>{
 const {host}=localHost(),source='api.registerPanel({id:"p",title:"t",async run(node){await node.ready;return node.release}});return {}';
 await host.reconcile([await authorized({pack:plugin({source})})]);
 const [{key}]=host.registrations();let count=0;
 const panel={release:()=>count++},first=new AbortController();
 await host.invoke(key,panel,first.signal);first.abort();assert.equal(count,1);
 const gate=Promise.withResolvers(),second=new AbortController(),late=host.invoke(key,{...panel,ready:gate.promise},second.signal);
 second.abort();gate.resolve();await assert.rejects(late,{code:'NATIVE_PLUGIN_PANEL_STALE'});
 assert.equal(host.report().mounts,0);await host.dispose();assert.equal(count,2);
});

test('failed replacement of a trusted program releases earlier registrations and needs an explicit restore',async()=>{
 const {host,events}=localHost();
 const old=await authorized({pack:plugin({source:'api.registerTool({id:"inspect",title:"test",run(){}});return {deactivate(){api.notify("off")}};'})});
 await host.reconcile([old]);
 assert.equal(host.registrations().length,1);
 const pack=plugin({source:'return {activate(){throw Error("PRIVATE_ACTIVATION")}};'});
 pack.manifest.version='1.1.0';
 const next=await authorized({pack});
 await assert.rejects(host.reconcile([next]),{code:'NATIVE_PLUGIN_ACTIVATION'});
 assert.deepEqual(events,['off']);
 assert.deepEqual(host.active(),[]);
 assert.deepEqual(host.registrations(),[]);
 assert.equal(host.report().code,'NATIVE_PLUGIN_ACTIVATION');
 assert.doesNotMatch(JSON.stringify(host.report()),/PRIVATE_ACTIVATION|studio\.native|inspect/);
 await host.reconcile([old]);
 assert.equal(host.registrations().length,1);
 await host.dispose();
});
