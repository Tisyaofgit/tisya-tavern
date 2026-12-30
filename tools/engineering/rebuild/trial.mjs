// Optional isolated overlay for the two probes and the adjacent tests.
// Run with node --import /.../trial.mjs from the pinned product root.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
assert.equal(git('status','--porcelain','-uno'),'')
assert.equal(git('rev-parse','--show-toplevel'),process.cwd())
const local=file=>pathToFileURL(resolve(file)).href
function edit(source,from,to){
 assert.equal(source.split(from).length,2,'Expected one exact match for trial')
 return source.replace(from,to)
}
registerHooks({
 load(url,context,next){
  const result=next(url,context)
  if(url!==local('tables/service.js')&&url!==local('engine/worldline-config.mjs'))return result
  let source=Buffer.from(result.source).toString('utf8')
  if(url===local('tables/service.js')){
   // Keep the standalone foundation callback intact. Suppress only the duplicate
   // registration in the composite that already has a Matrix subscription.
   source=edit(source,'archiveListeners.add(fn);const unsubscribe=matrixHost.subscribe(fn);',
    'const unsubscribe=matrixHost.subscribe(fn);')
  }else{
   // Use the exact patch to be submitted. Do not mutate the authoritative view.
   source=edit(source,'next.revision+=1;projectWorldlineConfig({state:bundle.state}, {conditionStates:{}});',
    'next.revision+=1;const changes=worldlineChanges(next);'+
    'const tables={...bundle.state.tables,[WORLDLINE_TABLE]:{...bundle.state.tables[WORLDLINE_TABLE],[WORLDLINE_RECORD]:{values:changes[0].values}}};'+
    'projectWorldlineConfig({state:{...bundle.state,tables}},{conditionStates:{}});')
   source=edit(source,'changes:worldlineChanges(next),schema:[WORLDLINE_SCHEMA]','changes,schema:[WORLDLINE_SCHEMA]')
  }
  return {...result,source}
 }
})
