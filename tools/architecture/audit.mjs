// Read-only repository census. Works offline with the normal build dependencies.
// node tools/architecture/audit.mjs > /path/outside/the/checkout/architecture.json
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {readFileSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {strict as assert} from 'node:assert';

const root=fileURLToPath(new URL('../../',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
const read=file=>readFileSync(path.join(root,file),'utf8');
const hash=()=>git('rev-parse','HEAD').trim();
const clean=()=>assert.equal(git('status','--porcelain','-uno'),'','Commit or isolate tracked changes first.');
const base=hash();
clean();
const files=git('ls-files','-z').split('\0').filter(Boolean);
const tracked=new Set(files);
const inventory=files.map(file=>({file,bytes:statSync(path.join(root,file)).size}));
const owners=new Map(),groups=[];
const titles=new Map([...read('docs/modules.md').matchAll(/^\| \[(\w+) · ([^\]]+)\]\(module-files\.md#/gm)].map(([,key,title])=>[key,title]));
for(const part of read('docs/module-files.md').split(/^## /m).slice(1)){
 const [key]=part.split(/\r?\n/),name=titles.get(key);
 assert(name,'Missing owner title '+key);
 const tests=[];
 for(const [,file] of part.matchAll(/\]\(\.\.\/([^)]+)\)/g)){
  assert(tracked.has(file),file);
  if(file.startsWith('tests/')){tests.push(file);continue;}
  assert(!owners.has(file),'Two owners: '+file);
  owners.set(file,key);
 }
 groups.push({key,name,tests});
}
const scripts=files.filter(f=>/\.m?js$/.test(f)&&!/^(docs|tests|diagnostics|tools|preview|vendor|config-evidence)\//.test(f));
assert.deepEqual([...owners.keys()].sort(),[...scripts].sort(),'Check docs/module-files.md');
const host=['/script.js','/scripts/*','/lib.js'];
// These are separate loading boundaries. HTML consoles include several scripts
// by concatenation, while status/ is loaded via a URL at runtime.
const entries={
 extension:['index.js'],worker:['engine/workspace-thread.mjs'],workshop:['engine/atelier/entry.js'],
 phone:['phone-app.mjs'],status:['status/view.js','status/folio-reader.js'],
 worldbook:['worldbook/console-v2.js','worldbook/console-v3.js','worldbook/console-v4.js'],
 characters:['character-group/app.js','character-group/host.js','character-group/advanced.js']
};
const generated=new Set(['runtime.js','workspace-worker.js','workshop.js','card-runtime.js','reply-ui-original.js',
 'reader-core.js','settings-core.js','chat-effects-core.js','visual-core.js','typography-core.js','preset-hearts.js',
 'preset-heart-variants.js','phone-life/style.mjs']);
const source=scripts.filter(f=>!['runtime.js','workspace-worker.js','workshop.js'].includes(f));
const result=await build({
 absWorkingDir:root,entryPoints:source,bundle:true,splitting:true,write:false,metafile:true,
 format:'esm',platform:'browser',target:'chrome110',treeShaking:false,outdir:'.audit-no-write',
 external:host,packages:'external',loader:{'.css':'text'},logLevel:'silent'
});
const graph=new Map(source.map(f=>[f,new Set()]));
const counts={};
const excluded=new Set();
for(const file of source){
 const data=result.metafile.inputs[file];
 assert(data,'Missing module '+file);
 for(const link of data.imports){
  if(link.external||!graph.has(link.path)){excluded.add(link.path);continue;}
  graph.get(file).add(link.path);
  counts[link.kind]=(counts[link.kind]||0)+1;
 }
}
const order=[...graph.keys()];
assert.equal(new Set(groups.map(g=>g.key)).size,groups.length,'Duplicate owner group');
const incoming=new Map(order.map(file=>[file,[]]));
const pairs=new Map(),reached=new Map();
for(const [f,deps]of graph)for(const to of deps){
 incoming.get(to).push(f);
 const a=owners.get(f),b=owners.get(to);
 const key=a+'>'+b;
 pairs.set(key,(pairs.get(key)??0)+1);
}
for(const [key,entry]of Object.entries(entries)){
 const seen=new Set(entry);
 for(const f of seen)for(const to of graph.get(f))seen.add(to);
 reached.set(key,seen);
}
// Strong components of the actual module graph, not the much coarser owner map.
const index=new Map(),low=new Map(),stack=[],active=new Set(),cycles=[];
function walk(v){
 const next=index.size;
 index.set(v,next);low.set(v,next);stack.push(v);active.add(v);
 for(const w of graph.get(v)){
  if(!index.has(w)){walk(w);low.set(v,Math.min(low.get(v),low.get(w)));}
  else if(active.has(w))low.set(v,Math.min(low.get(v),index.get(w)));
 }
 if(low.get(v)!==next)return;
 const cluster=[];
 let w;
 do{w=stack.pop();active.delete(w);cluster.push(w);}while(w!==v);
 if(cluster.length>1||graph.get(v).has(v))cycles.push(cluster.sort());
}
for(const f of order)if(!index.has(f))walk(f);
cycles.sort((a,b)=>b.length-a.length);
// Source-text indicators are candidates for manual review, not access proofs.
const probes={
 tables:/\.tables\b/, schema:/\.schema\b/, dom:/\b(?:document|ownerDocument|createElement|querySelector|HTMLElement)\b/,
 persistence:/\b(?:localStorage|sessionStorage|indexedDB)\b/, transaction:/\.transaction\s*\(/,
 dossier:/\bT_CHAR_DOSSIER\b/, watchlist:/\bfocus_character_refs\b/,
 databaseRead:/\b(?:readDatabase|peekDatabase|readGlobalPreferences|peekGlobalPreferences)\s*\(/,
 databaseWrite:/\b(?:commitDatabase|commitGlobalPreferences|commitChanges)\s*\(/,
 conditionRead:/\b(?:projectConditions|evaluateConditionReferences|evaluateReferences|evaluateConditions)\s*\(/,
 decision:/\b(?:compileConditionGate|decide|combineTruth|evaluateTrigger)\s*\(/,
 random:/\b(?:Math\.random|crypto\.getRandomValues)\s*\(/,
 refresh:/\b(?:requestAnimationFrame|queueMicrotask|replaceChildren)\s*\(/
};
const modules=source.map(file=>{
 const flags=generated.has(file)?[]:(text=>Object.keys(probes).filter(k=>probes[k].test(text)))(read(file));
 return {file,owner:owners.get(file),generated:generated.has(file),signals:flags,
  roots:[...reached].filter(([,set])=>set.has(file)).map(([k])=>k),
  imports:[...graph.get(file)].sort(),dependents:incoming.get(file).sort()};
});
// Keep service entry points distinct from lexical clues and transitive reach.
// A named dependency is evidence of an import, not of a call on every turn.
const services={
 dispatch:['engine/lifecycle.mjs','workspace-tasks.js','engine/workspace-queries.mjs','engine/workspace-program.mjs','engine/parameter-registry.mjs'],
 fields:['engine/record-source.mjs','engine/record-formats.mjs','engine/record-composition.mjs','engine/record-parameters.mjs'],
 conditions:['tables/condition-service.js','engine/condition-engine.mjs','engine/worldline-config.mjs'],
 state:['engine/action-entries.mjs','engine/state-linkage.mjs','engine/record-turn.mjs','engine/record-pulses.mjs','engine/world-clock.mjs'],
 storage:['engine/controller.mjs','engine/runtime.mjs','engine/workshop-service.mjs','engine/archive-shelf-records.mjs'],
 delivery:['engine/host.mjs','engine/record-macro-session.mjs','engine/context-recorder.mjs','message-event-scheduler.js','message-cache-scheduler.js']
};
const serviceConsumers=[];
const byFile=new Map(modules.map(m=>[m.file,m]));
for(const [area,paths] of Object.entries(services))for(const file of paths){
 const entry=byFile.get(file);
 assert(entry,'Missing service entry '+file);
 const direct=entry.dependents.map(f=>byFile.get(f));
 serviceConsumers.push({area,file,owner:entry.owner,roots:entry.roots,
  consumers:direct.map(({file,owner,roots})=>({file,owner,roots}))});
}
const unplaced=modules.filter(m=>!m.roots.length).map(m=>m.file);
const ownerReview=groups.map(({key})=>{
 const rows=modules.filter(m=>m.owner===key);
 const used=serviceConsumers.filter(s=>s.consumers.some(c=>c.owner===key)).map(s=>s.file);
 return {key,modules:rows.length,reached:rows.filter(m=>m.roots.length).length,used,
  signals:Object.fromEntries(Object.keys(probes).map(k=>[k,rows.filter(m=>m.signals.includes(k)).length]))};
});
assert.equal(ownerReview.reduce((n,g)=>n+g.modules,0),source.length);
const cross=[...pairs].map(([edge,count])=>({edge,count})).sort((a,b)=>b.count-a.count);
const entryCounts=Object.fromEntries([...reached].map(([k,s])=>[k,s.size]));
const summary={files:files.length,bytes:inventory.reduce((n,f)=>n+f.bytes,0),owners:groups.length,
 scripts:scripts.length,graphModules:source.length,edges:cross.reduce((n,e)=>n+e.count,0),
 crossOwnerEdges:cross.filter(e=>{const [a,b]=e.edge.split('>');return a!==b;}).reduce((n,e)=>n+e.count,0),
 entryCounts,unassignedRoots:modules.filter(m=>!m.roots.length).length,cycles:cycles.length,signals:Object.fromEntries(Object.keys(probes).map(k=>[k,modules.filter(m=>m.signals.includes(k)).length])),
 domAndTables:modules.filter(m=>m.signals.includes('dom')&&m.signals.includes('tables')).length};
clean();
assert.equal(hash(),base,'HEAD moved during scan');
const report={base,summary,entries,groups,ownerReview,serviceConsumers,unplaced,cycles,cross,modules,inventory,
 excludedImports:[...excluded].sort(),importKinds:counts,generated:[...generated].filter(file=>owners.has(file)).sort()};
process.stdout.write(JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--check')){
 const missing=serviceConsumers.filter(s=>!s.roots.length).map(s=>s.file);
 assert.deepEqual(missing,[],'Review service entries outside the declared entry graph');
 assert.deepEqual(cycles,[],'Review circular imports before publishing');
}
