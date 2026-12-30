// One command for the pinned design baseline. Independent of product startup and release checks.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync,spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
const [,,checkout,mode='plan',...items]=process.argv
if(!checkout)throw Error('node verify.mjs <product checkout> [plan|probes|tests|compare|baseline]')
const root=resolve(checkout)
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
const verify=()=>{
 assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
 assert.equal(git('status','--porcelain','-uno'),'','Use a clean trusted test checkout')
}
const names={
 cycle:'database-identity matrix-identity matrix-identity-save matrix-creation matrix-main-proposals reply-envelope-literals reply-envelope-prompt matrix-reply-sheets matrix-reply-recovery matrix-preferences-rendering configuration story-dossiers',
 system:'shell shell-world-panel shell-inspection default-activation generation-idle-guard message-event-scheduler native-plugin matrix-lifecycle matrix-host-lifecycle worldline-panel-runtime inspection-report native-regex-diagnostic native-runtime-diagnostic native-render-diagnostic legacy-migration archive-lifecycle archive-link-diagnostic workspace-tasks database-snapshot idb-framework',
 restore:'matrix-configuration-assistant matrix-preference-editor preference-persistence user-revision shell-selection form-number-migration review-caption-migration reply-workspace-reuse',
 settlement:'state-linkage offstage-life message-event-scheduler',
 timeline:'timeline',
 inventory:'quest-events inventory',
 views:'common-unit-registration state-formulas state-registry form-field-alias form-time-text visible-form-references narrative-material-rebuild story-dossiers matrix-native-preset-layers matrix-request-layers matrix-history-window',
 workspace:'world-drawer worldline-theater-characters worldline-package-workspace worldline-schema-matrix workshop-pack workshop-service worldline-panel-runtime worldline-renderers-binding',
 drafts:'settings-unsaved',
}
const files=key=>names[key].split(' ').map(n=>'tests/'+n+'.test.js')
const targets=[...new Set(Object.keys(names).flatMap(files))]
const probes=['cycles','lifetime','settlement','field-views','workspace','contribution','recovery','cutover']
const here=name=>new URL('./'+name+'.mjs',import.meta.url)
function run(args){
 const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit'})
 if(r.error)throw r.error
 assert.equal(r.status,0,'Check did not finish successfully')
}
verify()
for(const f of targets)assert(existsSync(resolve(root,f)),f)
assert.equal(targets.length,63)
switch(mode){
 case 'plan':
  console.log({base:git('rev-parse','HEAD'),uniqueTestFiles:targets.length,comparisonFiles:files('cycle').length,probes})
  for(const n of probes)run(['--check',fileURLToPath(here(n))])
  break
 case 'probes':
  for(const n of items.length?[...new Set(items)]:probes){
   assert(probes.includes(n),'Unknown probe')
   console.log('Review:',n)
   run([fileURLToPath(here(n)),root])
  }
  break
 case 'tests':
  run(['--test','--test-concurrency=2',...targets])
  break
 case 'compare':
  for(const variant of ['original','direct','split']){
   console.log('Imports:',variant)
   run([...(variant==='original'?[]:['--import',here('cycles').href+'?mode='+variant]),
    '--test','--test-concurrency=2',...files('cycle')])
  }
  break
 case 'baseline':
  for(const [name,expected] of [['atlas','ATLAS_INDEX_DIVERGENCE'],['watchlist','WATCHLIST_DRAFT_DROPPED']]){
   const r=spawnSync(process.execPath,['tools/architecture/'+name+'-check.mjs'],{cwd:root,encoding:'utf8'})
   if(r.error)throw r.error
   assert.equal(r.status,1,'Expected the baseline mismatch. Inspect the exact revision and output.')
   const rows=r.stdout.trim().split('\n').map(line=>JSON.parse(line))
   assert(rows.some(row=>row.code===expected))
   if(name==='atlas')assert.deepEqual(rows.filter(row=>row.code===expected).map(row=>row.path),['runtime','host_mock_cas'])
   else assert(rows.some(row=>row.code==='OK'&&row.saveFirst))
   console.log('Known failing check reproduced:',expected)
  }
  break
 default: throw Error('Unknown mode')
}
verify()
