import test from 'node:test'
import {strict as assert} from 'node:assert'
import {sourceOwners,exportsOf,lookup,renderIndex,generatedFiles} from '../tools/architecture/api-index.mjs'

// Parse isolated in-memory modules. Deliberate throws make execution visible.
async function inspect(sources){
 const owners=new Map(Object.keys(sources).map(f=>[f,f.includes('/')?'BASE':'UI']))
 const plugins=[{name:'virtual-fixture',setup(build){
  build.onResolve({filter:/.*/},args=>({path:args.path,namespace:'fixture'}))
  build.onLoad({filter:/.*/},args=>({contents:sources[args.path]}))
 }}]
 const rows=await exportsOf(owners,{plugins})
 return {rows,doc:renderIndex({owners,titles:new Map([['BASE','底座'],['UI','界面']])},rows)}
}

test('application scope excludes generated bundles, tests and third party modules, and rejects unowned or repeated sources',()=>{
 const files=['engine/svc.mjs','index.js','tests/f.test.js','vendor/pkg/index.js','tools/b.js',
  'diagnostics/debug.js','preview/old.js','config-evidence/data.js','docs/sample.js','notes.txt',...generatedFiles]
 const guide='## BASE\n\n共享服务\n\n[服务](../engine/svc.mjs) [检查](../tests/f.test.js)\n\n## UI\n\n入口\n\n[入口](../index.js)\n'+
  generatedFiles.map(f=>'[生成](../'+f+')').join(' ')
 assert.deepEqual([...sourceOwners(files,guide).owners],[['engine/svc.mjs','BASE'],['index.js','UI']])
 assert.throws(()=>sourceOwners([...files,'new.js'],guide))
 assert.throws(()=>sourceOwners(files,guide+' [副本](../index.js)'))
 assert.throws(()=>sourceOwners(files,guide+' [未跟踪](../missing.js)'))
})

test('local bindings, re-exports and renamed imports resolve to the declaring group without running source',async()=>{
 const {rows,doc}=await inspect({
  'engine/plan.mjs':[
   'throw Error("PRIVATE_LITERAL")',
   'export default async function build(){}',
   'export class Plan{}',
   'const run = async (value)=>value, retry=()=>run(1); export {run as execute,retry};',
   'export const label = \x60example\\nexport function fake() {}\\nPRIVATE_LITERAL\x60;',
   '// export const privateValue = 20'
  ].join('\n').replaceAll('\\n','\n'),
  'facade.js':'export {execute as dispatch, default as create} from "./engine/plan.mjs"',
  'view.js':'import {dispatch as local} from "./facade.js"; export {local as use};',
  'status.js':'import {method} from "/private-host-location.js"; export {method};',
  'empty.js':'throw Error("PRIVATE_LITERAL")'
 })
 assert.deepEqual(lookup(rows,'--name','use'),[{
  file:'view.js',owner:'UI',name:'use',kind:'function',original:'run',source:'engine/plan.mjs',sourceOwner:'BASE'
 }])
 assert.deepEqual(lookup(rows,'--name','run').map(r=>r.name),['execute','dispatch','use'])
 assert.equal(lookup(rows,'--file','plan.mjs').length,5)
 assert.equal(lookup(rows,'--name','create')[0].original,'build')
 assert.equal(lookup(rows,'--name','retry')[0].kind,'function')
 assert.equal(lookup(rows,'--name','Plan')[0].kind,'class')
 assert.equal(lookup(rows,'--name','label')[0].kind,'binding')
 assert.equal(lookup(rows,'--lookup','FACAD')[0].file,'facade.js')
 assert.match(doc,/无静态导出/)
 assert.doesNotMatch(doc+JSON.stringify(rows),/PRIVATE_LITERAL|fake|privateValue|private-host-location/)
})

test('wildcard exports preserve aliases, exclude default and ambiguous names, and never collapse independent implementations',async()=>{
 const {rows,doc}=await inspect({
  'a.js':'export default class Start{}; export function common(){};export const x=1',
  'b.js':'export const common=()=>false; export * from "./d.js";',
  'c.js':'export * from "./a.js"; export * from "./b.js";',
  'd.js':'export * from "./b.js"; export {x} from "./a.js"'
 })
 assert.deepEqual(lookup(rows,'--file','c.js').map(r=>r.name),['x'])
 assert.deepEqual(lookup(rows,'--duplicates').filter(r=>r.name==='common').map(r=>[r.file,r.source]),[['a.js','a.js'],['b.js','b.js'],['d.js','b.js']])
 assert.match(doc,/同名导出/)
})

test('index is deterministic across declaration order and changes when a public name changes',async()=>{
 const values=await inspect({'a.js':'export const second=2; export const first=1'})
 const reversed=await inspect({'a.js':'export const first=7; export const second=9'})
 const renamed=await inspect({'a.js':'export const first=7; export const third=9'})
 assert.equal(values.doc,reversed.doc)
 assert.notEqual(values.doc,renamed.doc)
})


test('failed parsing never echoes source snippets',async()=>{
 await assert.rejects(inspect({'a.js':'export function { PRIVATE_LITERAL'}),error=>
  error.message.includes('index')&&!JSON.stringify(error).includes('PRIVATE_LITERAL'))
})
