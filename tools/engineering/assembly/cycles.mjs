// Review-only experiment. Nothing is written to the product checkout.
// Node 24, cwd = product for `--import`. See README for the comparison suite.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire,registerHooks} from 'node:module'
import {resolve,relative} from 'node:path'
import {pathToFileURL} from 'node:url'

const preloader=new URL(import.meta.url).searchParams.get('mode')
if(!preloader&&!process.argv[2])throw Error('Pass the product checkout')
const root=resolve(preloader?process.cwd():process.argv[2])
const read=file=>readFileSync(resolve(root,file),'utf8')
const url=file=>pathToFileURL(resolve(root,file)).href
const identity='engine/identity.mjs',reply='engine/reply.mjs',proposals='engine/main-proposals.mjs'
const extracted='engine/reply-envelope-a03.mjs',foundation='tables/foundation/engine.js'
const oldImport="import {validateCreationProposal} from './creation.mjs';"
const nextImport="import {validateMatrixProposal as validateCreationProposal} from '../tables/foundation/engine.js';"
function once(text,from,to){
 assert.equal(text.split(from).length,2,'Expected one matching source location')
 return text.replace(from,()=>to)
}
function edits(mode){
 if(mode==='original')return new Map()
 const changes=new Map([[identity,once(read(identity),oldImport,nextImport)]])
 if(mode==='direct')return changes
 assert.equal(mode,'split')
 // Copy the exact declaration, never a reimplementation. Preserve the public export.
 const src=read(reply)
 const block=src.match(/^export function envelope\(raw\)\{[\s\S]*?^\}/m)?.[0]
 assert(block)
 const deps=[
  "import {fail} from './common.mjs';",
  "import {normalizeEnvelope,envelopeTags,replyEnding} from './tags.mjs';",
  "import {xmlTokens} from '../reader-core.js';",
  "import {groupedExtraSlots,collapseEmptyReplySlots} from '../native-mvu-wire.js';",
 ]
 const moved=[...deps,block].join('\n')
 const redirect="import {envelope} from './reply-envelope-a03.mjs';"
 changes.set(extracted,moved)
 changes.set(reply,once(deps.slice(1).reduce((s,line)=>once(s,line+'\n',''),src),block,redirect+'\nexport {envelope};'))
 changes.set(proposals,once(read(proposals),"import {envelope} from './reply.mjs';",redirect))
 return changes
}
function hook(mode){
 const changes=new Map([...edits(mode)].map(([file,code])=>[url(file),code]))
 return registerHooks({
  resolve(specifier,context,next){
   if(specifier==='./reply-envelope-a03.mjs'&&changes.has(url(extracted))&&
      [url(reply),url(proposals)].includes(context.parentURL))
     return {url:url(extracted),format:'module',shortCircuit:true}
   return next(specifier,context)
  },
  load(href,context,next){
   if(changes.has(href))return {format:'module',shortCircuit:true,source:changes.get(href)}
   return next(href,context)
  }
 })
}
function graphInfo(modules){
 function reach(file){
  const all=new Set([file])
  for(const f of all)for(const next of modules.get(f))all.add(next)
  return all
 }
 const closure=new Map([...modules].map(([f])=>[f,reach(f)]))
 const seen=new Set(),cycles=[]
 for(const [key,items] of closure){
  if(seen.has(key))continue
  const mutual=[...items].filter(f=>closure.get(f).has(key))
  mutual.forEach(f=>seen.add(f))
  if(mutual.length>1||modules.get(key).includes(key))cycles.push(mutual.sort())
 }
 return {size:modules.size,cycles,identityReach:closure.get(identity).size,
  configReach:closure.get('engine/config.mjs').size,creationReachable:closure.get(identity).has('engine/creation.mjs')}
}
async function run(){
 const {build}=createRequire(resolve(root,'package.json'))('esbuild')
 const audit=JSON.parse(execFileSync(process.execPath,['tools/architecture/audit.mjs'],{
  cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}))
 assert.equal(audit.base,'f3469974a8bad4752d06ae69730092b85ed3e702')
 const original=new Map(audit.modules.map(m=>[m.file,m.imports]))
 assert(!original.has(extracted))
 const variant=async mode=>{
  const changes=edits(mode)
  const entries=new Set([...original.keys(),...changes.keys()])
  const result=await build({absWorkingDir:root,entryPoints:[...entries],bundle:true,splitting:true,write:false,
   metafile:true,format:'esm',platform:'browser',target:'chrome110',treeShaking:false,outdir:'.audit-no-write',
   external:['/script.js','/scripts/*','/lib.js'],packages:'external',loader:{'.css':'text'},logLevel:'silent',
   plugins:[{name:'a03-memory',setup(b){
    b.onResolve({filter:/reply-envelope-a03\.mjs$/},()=>({path:resolve(root,extracted)}))
    b.onLoad({filter:/\.mjs$/},({path})=>{
     const key=relative(root,path)
     if(changes.has(key))return {contents:changes.get(key),loader:'js',resolveDir:resolve(root,'engine')}
    })
   }}]})
  return new Map([...entries].map(file=>[file,[...new Set(result.metafile.inputs[file].imports
    .filter(item=>!item.external&&entries.has(item.path)).map(item=>item.path))].sort()]))
 }
 const baseline=graphInfo(original),direct=graphInfo(await variant('direct')),split=graphInfo(await variant('split'))
 assert.deepEqual(baseline.cycles,audit.cycles)
 assert.deepEqual(baseline.cycles.map(c=>c.length),[10])
 assert.deepEqual(direct.cycles,[[proposals,reply]])
 assert.equal(direct.creationReachable,false)
 assert.deepEqual(split.cycles,[])
 const creation=await import(url('engine/creation.mjs'))
 assert.equal(creation.validateCreationProposal,(await import(url(foundation))).validateMatrixProposal)
 console.log(JSON.stringify({baseline,direct,split,validatorSame:true}))
}
if(preloader)hook(preloader)
else await run()
