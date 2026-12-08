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
