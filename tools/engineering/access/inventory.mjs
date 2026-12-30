// Thin extension to the product audit. Text hits are review hints, never a call count.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
import {execFileSync} from 'node:child_process'
if(!process.argv[2])throw Error('Pass the product checkout after npm ci')
const root=resolve(process.argv[2])
const {transform}=createRequire(resolve(root,'package.json'))('esbuild')
const source=JSON.parse(execFileSync(process.execPath,['tools/architecture/audit.mjs'],{
  cwd:root,encoding:'utf8',maxBuffer:32*1024*1024
}))
const hints={
  tables:/\.tables\b/,
  rawName:/\bT_CHAR_DOSSIER\b/,
  hostRead:/\.readDatabase\s*\(/,
  hostCommit:/\.commitDatabase\s*\(/,
  bridgeRead:/\b(?:database|db|bridge)\s*\.\s*read\s*\(/,
  bridgeCommit:/\b(?:database|db|bridge)\s*\.\s*commit\s*\(/,
  transaction:/\.transaction\s*\(/,
  storageCommit:/\bstorage\.commit\s*\(/,
  browser:/\b(?:localStorage|sessionStorage|indexedDB)\b/,
  dom:/\b(?:document|ownerDocument|createElement|querySelector|HTMLElement)\b/
}
const files=source.modules.filter(x=>!source.generated.includes(x.file))
const output=[]
for(let i=0;i<files.length;i+=8) {
 const items=await Promise.all(files.slice(i,i+8).map(async ({file,owner})=>{
   const js=readFileSync(resolve(root,file),'utf8')
   const {code}=await transform(js,{loader:'js',target:'esnext',legalComments:'none'})
   return {file,owner,tags:Object.keys(hints).filter(k=>hints[k].test(code))}
 }))
 output.push(...items)
}
const count=items=>Object.fromEntries(Object.keys(hints).map(k=>[k,items.filter(x=>x.tags.includes(k)).length]))
// Two sections of module-files start with prose links. Read their titles from the index.
const names=new Map([...readFileSync(resolve(root,'docs/modules.md'),'utf8')
 .matchAll(/\[([A-Z]+) · ([^\]]+)\]\(module-files\.md#/g)].map(([,k,v])=>[k,v]))
const groups=source.groups.map(({key,name})=>{
 if(name.includes(']('))name=names.get(key)
 assert.ok(name,key)
 const selected=output.filter(x=>x.owner===key)
 return {key,name,files:selected.length,...count(selected)}
})
assert.equal(groups.reduce((s,g)=>s+g.files,0),source.summary.scripts-source.generated.length)
const joint=output.filter(x=>x.tags.includes('tables')&&x.tags.includes('dom')).map(x=>x.file)
console.log(JSON.stringify({base:source.base,summary:source.summary,generated:source.generated,cycles:source.cycles,
  sources:output.length,hints:count(output),joint,groups,output},null,2))
