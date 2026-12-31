// Offline ESM inventory. Importing this helper must not trigger a scan or a write.
import {build} from 'esbuild'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {fileURLToPath} from 'node:url'
import path from 'node:path'

const root=fileURLToPath(new URL('../../',import.meta.url))
export const generatedFiles=Object.freeze([
 'runtime.js','workspace-worker.js','workshop.js','card-runtime.js','reply-ui-original.js',
 'reader-core.js','settings-core.js','chat-effects-core.js','visual-core.js','typography-core.js',
 'preset-hearts.js','preset-heart-variants.js','phone-life/style.mjs'
])
const application=file=>/\.m?js$/.test(file)&&!/^(docs|tests|diagnostics|tools|preview|vendor|config-evidence)\//.test(file)
const compare=(a,b)=>a<b?-1:a>b?1:0

export function sourceOwners(files,guide){
 const scripts=files.filter(application),tracked=new Set(files),owners=new Map(),titles=new Map(),tests=new Map()
 for(const part of guide.split(/^## /m).slice(1)){
  const [group,title]=part.trim().split(/\r?\n\s*\r?\n/)
  assert(/^[A-Z0-9]+$/.test(group)&&title&&!titles.has(group),'Check module headers')
  titles.set(group,title)
  tests.set(group,[])
  const before=owners.size
  for(const [,file] of part.matchAll(/\]\(\.\.\/([^)]+)\)/g)){
   assert(tracked.has(file),'Missing file '+file)
   if(file.startsWith('tests/')){tests.get(group).push(file);continue}
   assert(application(file)&&!owners.has(file),'Check ownership of '+file)
   owners.set(file,group)
  }
  assert(owners.size>before,'Empty group '+group)
 }
 assert.equal(owners.size,scripts.length,'Update docs/module-files.md before indexing')
 const allOwners=new Map(owners)
 for(const file of generatedFiles)owners.delete(file)
 return {owners,titles,allOwners,tests,scripts}
}

// esbuild's unbundled output provides the authoritative named exports. Its
// ESM footer connects public names to bindings, including imported aliases.
// Lower arrows for classification and multiline templates to keep their
// text out of the column-zero declaration scan. Never evaluate modules.
const id=/^[$_\p{ID_Start}][$_\p{ID_Continue}]*$/u
function bindings(text,split){
 if(!text)return []
 return text.split(split).map(item=>{
  const [local,name=local]=item.trim().split(' as ')
  assert(id.test(local)&&id.test(name),'Unexpected export syntax, review before indexing')
  return [local,name]
 })
}
function parse(file,text,expected){
 const body=text.match(/^export \{\n((?:  .+\n)+)\};\n?$/m)?.[1]
 const names=bindings(body?.trim(),/,\n/)
 assert.deepEqual(names.map(([,name])=>name).sort(),[...expected].sort(),'Unexpected ESM footer in '+file)
 const kinds=new Map(),imports=new Map(),stars=[]
 for(const [,type,key] of text.matchAll(/^(?:(?:async )?(function\*?|class) |(?:const|let|var) )([$_\p{ID_Continue}]+)/gmu)){
  if(type)kinds.set(key,type==='class'?'class':'function')
 }
 for(const [,key,type] of text.matchAll(/^(?:const |var |let |\}, )([$_\p{ID_Continue}]+) = (?:async )?(function\*?|class)\b/gmu))
  kinds.set(key,type==='class'?'class':'function')
 for(const [,prefix,spec] of text.matchAll(/^(import .+?|export \*) from "([^"]+)";$/gm)){
  const source=spec.startsWith('.')?path.posix.join(path.posix.dirname(file),spec):null
  if(prefix==='export *'){if(source)stars.push(source);continue}
  const m=prefix.match(/^import (?:([^\s,]+)(?:, )?)?(?:\{ (.+) \}|\* as (.+))?$/)
  assert(m,'Unexpected ESM import in '+file)
  if(m[1])imports.set(m[1],{file:source,name:'default'})
  for(const [name,local] of bindings(m[2],', '))imports.set(local,{file:source,name})
  if(m[3])imports.set(m[3],{file:source,name:'*'})
 }
 const direct=new Map(names.map(([local,name])=>[name,imports.get(local)??{
  file,name:local,kind:kinds.get(local)??'binding'
 }]))
 return {direct,stars,names:new Set(direct.keys())}
}

export async function exportsOf(owners,{cwd=root,plugins=[]}={}){
 const files=[...owners.keys()].sort()
 const built=await build({
  absWorkingDir:cwd,entryPoints:Object.fromEntries(files.map((file,i)=>['m'+i,file])),
  outdir:'.api-no-write',write:false,metafile:true,bundle:false,format:'esm',legalComments:'none',
  charset:'utf8',target:'esnext',supported:{'template-literal':false,arrow:false},logLevel:'silent',plugins
 }).catch(()=>{throw Error('Cannot build API index. Check the syntax of tracked modules.')})
 const modules=new Map()
 for(const out of built.outputFiles){
  const output=path.relative(cwd,out.path).split(path.sep).join('/')
  const file=files[Number(path.basename(output,'.js').slice(1))]
  modules.set(file,parse(file,out.text,built.metafile.outputs[output].exports))
 }
 assert.equal(modules.size,files.length)
 // A wildcard cannot forward default. A name from two different origins
 // remains ambiguous unless the exporting module supplies an explicit one.
 let changed
 do{
  changed=false
  for(const row of modules.values())for(const target of row.stars)
   for(const name of modules.get(target)?.names??[])if(name!=='default'&&!row.names.has(name)){
    row.names.add(name)
    changed=true
   }
 }while(changed)
 function origin(file,name,path=new Set()){
  const row=modules.get(file),key=file+':'+name
  if(!row||name==='*')return {file:row?file:null,name,kind:'binding'}
  if(path.has(key))return null
  const seen=new Set(path).add(key)
  const direct=row.direct.get(name)
  if(direct)return direct.kind?direct:origin(direct.file,direct.name,seen)
  const sources=new Map()
  for(const from of row.stars){
   if(!modules.get(from)?.names.has(name))continue
   const hit=origin(from,name,seen)
   if(hit)sources.set(hit.file+':'+hit.name,hit)
  }
  return sources.size===1?[...sources.values()][0]:null
 }
 const rows=[]
 for(const file of files)for(const name of [...modules.get(file).names].sort()){
  const source=origin(file,name)
  if(source)rows.push({file,name,owner:owners.get(file),kind:source.kind,
   original:source.name,source:source.file,sourceOwner:owners.get(source.file)??null})
 }
 return rows
}

function grouped(rows,key){
 const groups=new Map()
 for(const row of rows){
  if(!groups.has(row[key]))groups.set(row[key],[])
  groups.get(row[key]).push(row)
 }
 return groups
}
const duplicates=rows=>[...grouped(rows,'name')].filter(([,list])=>list.length>1)
 .sort(([a],[b])=>compare(a,b))

export function lookup(rows,option,value){
 if(option==='--duplicates')return duplicates(rows).flatMap(([,matches])=>matches)
 if(option==='--name')return rows.filter(r=>r.name===value||r.original===value)
 if(option==='--file')return rows.filter(r=>r.file===value||path.posix.basename(r.file)===value)
 assert.equal(option,'--lookup')
 return rows.filter(r=>[r.file,r.name,r.original].some(v=>v.toLowerCase().includes(value.toLowerCase())))
}

export function renderIndex({owners,titles},rows){
 const files=grouped(rows,'file'),same=duplicates(rows),out=[],line=(s='')=>out.push(s)
 const link=file=>'['+file+'](../'+file+')'
 function label({kind,name,source,original,sourceOwner,file}){
  let text='`'+(kind==='class'?'class ':'')+name+(kind==='function'?'()':'')+'`'
  if(original!==name||source!==file){
   text+=' ← `'+original+'`'
   if(source!==file)text+=' '+(source?sourceOwner+' '+link(source):'索引范围外')
  }
  return text
 }
 line('# 应用导出索引')
 line()
 line('[手册](README.md) · [模块分工](../docs/modules.md) · [同名导出](#同名导出)')
 line()
 line('先按名称检索已有实现，再查所属模块的用例和调用边界。箭头指向声明名与来源。`()` 表示能静态识别的函数，`class` 表示类，其他名称保留为绑定。返回对象上的方法和动态注册项须沿工厂入口查看。')
 line()
 line('索引覆盖 '+owners.size+' 份已跟踪应用源码，其中 '+files.size+' 份提供具名或默认导出。共 '+rows.length+' 个导出入口，含 '+rows.filter(r=>r.kind==='function').length+' 个可识别的函数入口。转导出会占用一个入口。生成文件、第三方脚本、预览、工具和测试不列入。')
 line()
 line('```sh')
 line('node tools/architecture/api-index.mjs --name createServiceEngine')
 line('node tools/architecture/api-index.mjs --file engine/service-tools.mjs')
 line('node tools/architecture/api-index.mjs --lookup search')
 line('node tools/architecture/api-index.mjs --duplicates')
 line('node tools/architecture/api-index.mjs --check')
 line('node tools/architecture/api-index.mjs --write')
 line('```')
 line()
 line('名称精确匹配公开名或声明名，文件精确匹配仓库路径或文件名。`--lookup` 按部分名称和路径检索。新脚本先加入 Git 和[职责清单](../docs/module-files.md)，再重建索引。')
 line()
 line([...titles.keys()].map(id=>'['+id+'](#'+id.toLowerCase()+')').join(' · '))
 for(const [id,title] of titles){
  line()
  line('## '+id)
  line()
  line('['+title+'](../docs/module-files.md#'+id.toLowerCase()+')')
  line()
  for(const [file,group] of owners)if(group===id){
   const entries=files.get(file)
   line('- '+link(file)+'　'+(entries?entries.map(label).join('、'):'无静态导出'))
  }
 }
 line()
 line('## 同名导出')
 line()
 line('共有 '+same.length+' 个公开名出现在不同文件中。请先跟随来源核对转导出，再比较输入、权限、返回值和副作用。同名本身不足以判定重复。')
 line()
 for(const [name,list] of same)line('- `'+name+'`　'+list.map(r=>r.owner+' '+link(r.file)).join(' · '))
 return out.join('\n')+'\n'
}

async function main([option,value,...other]){
 const finding=['--name','--file','--lookup'].includes(option)
 assert(!other.length&&(finding?value?.trim():value===undefined&&['--check','--write','--duplicates'].includes(option)),
  'Usage: api-index.mjs --write | --check | --duplicates | --name NAME | --file PATH | --lookup TEXT')
 const tracked=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024}).split('\0')
 const groups=sourceOwners(tracked,readFileSync(path.join(root,'docs/module-files.md'),'utf8'))
 const rows=await exportsOf(groups.owners)
 if(finding||option==='--duplicates'){
  console.log(JSON.stringify(lookup(rows,option,value),null,2))
  return
 }
 await syncIndexes(groups,option,rows)
}

export async function syncIndexes(groups,option='--check',rows=null){
 rows??=await exportsOf(groups.owners)
 const {renderServices}=await import('./service-index.mjs')
 const registry=path.join(root,'handbook/service-index.md'),data=renderServices(rows)
 if(option==='--write')writeFileSync(registry,data)
 else assert(readFileSync(registry,'utf8').replaceAll('\r\n','\n')===data,
  'Stale service index. Run node tools/architecture/api-index.mjs --write')
 const index=path.join(root,'handbook/api-index.md'),text=renderIndex(groups,rows)
 if(option==='--write')writeFileSync(index,text)
 else assert(readFileSync(index,'utf8').replaceAll('\r\n','\n')===text,
  'Stale API index. Run node tools/architecture/api-index.mjs --write')
 console.log(groups.owners.size+' files / '+rows.length+' exports / '+duplicates(rows).length+' shared names')
}

if(process.argv[1]===fileURLToPath(import.meta.url))await main(process.argv.slice(2))
