// Inspect a trusted checkout. Construct a synthetic host without registering or using real storage.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,posix} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parse,version} from 'acorn'

if(!process.argv[2])throw Error('node services.mjs <clean product checkout>')
const root=resolve(process.argv[2]),base='f3469974a8bad4752d06ae69730092b85ed3e702'
const read=file=>readFileSync(resolve(root,file),'utf8')
const exec=(cmd,args)=>execFileSync(cmd,args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}).trim()
function check(){
 assert.equal(exec('git',['rev-parse','HEAD']),base)
 assert.equal(exec('git',['status','--porcelain','-uno']),'')
}
check()
assert.equal(version,'8.15.0')
const source=JSON.parse(exec(process.execPath,['tools/architecture/audit.mjs']))
assert.equal(source.base,base)
const names=new Map([...read('docs/modules.md').matchAll(/\[([A-Z]+) · ([^\]]+)\]\(module-files\.md#/g)].map(([,k,v])=>[k,v]))
const owner=new Map(source.modules.map(m=>[m.file,m.owner]))
const handwritten=source.modules.filter(m=>!m.generated)
const groupKeys=source.groups.map(g=>g.key)
const keyOf=n=>n?.name??n?.value
const keys=n=>{
 assert.equal(n?.type,'ObjectExpression')
 return n.properties.map(p=>{assert(!p.computed&&p.type==='Property');return keyOf(p.key)})
}
const prop=(n,k)=>n.properties.find(p=>keyOf(p.key)===k)?.value
const at=n=>n.loc.start.line
const distinct=xs=>[...new Set(xs)]
const hostPlan=JSON.parse(readFileSync(new URL('./host-groups.json',import.meta.url),'utf8'))
const named=[],calls=[],assembly=[],indexUses=[],publicReads=[],writes=[],api={}
const exposed={}, files=[]
function visit(n,parent,fn,depth,scan){
 if(!n?.type)return
 let scope=fn,d=depth
 if(/^(?:FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(n.type)){
  d++
  scope=n.id?.name??(parent?.type==='VariableDeclarator'?parent.id?.name:null)??fn
 }
 scan(n,parent,scope,d)
 for(const child of Object.values(n)){
  if(Array.isArray(child))for(const c of child)visit(c,n,scope,d,scan)
  else if(child?.type)visit(child,n,scope,d,scan)
 }
}
for(const {file,owner:group,imports,roots,dependents} of handwritten){
 const code=read(file),tree=parse(code,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true})
 const bindings=new Map()
 for(const stmt of tree.body){
  if(stmt.type==='ImportDeclaration'&&stmt.source.value.startsWith('.')){
   const path=posix.join(posix.dirname(file),stmt.source.value)
   for(const s of stmt.specifiers)if(s.type==='ImportSpecifier')bindings.set(s.local.name,{name:keyOf(s.imported),path})
  }
  if(stmt.type==='ExportNamedDeclaration'){
   const def=stmt.declaration
   for(const id of [def?.id,...(def?.declarations??[]).map(d=>d.id),...stmt.specifiers.map(x=>x.exported)]){
    if(id&&/Service$/.test(keyOf(id))){
     assert.equal(def?.type,'FunctionDeclaration')
     named.push({name:keyOf(id),file,owner:group,line:at(stmt)})
    }
   }
  }
 }
 const destinations=distinct(imports.map(k=>owner.get(k))).filter(x=>x!==group)
 files.push({file,owner:group,roots,edges:imports.length,inbound:dependents.length,
  across:imports.filter(k=>owner.get(k)!==group).length,destinations})
 visit(tree,null,null,0,(n,parent,scope,d)=>{
  if(n.type==='MemberExpression'){
   const k=keyOf(n.property)
   if(file==='index.js'&&n.object.name==='matrixHost'){
    assert(!n.computed)
    indexUses.push({name:k,line:at(n),invoked:parent.type==='CallExpression'&&parent.callee===n})
   }
   if(n.object.type==='MemberExpression'&&n.object.property?.name==='Tisya'&&!n.computed)
    publicReads.push({file,name:k,line:at(n)})
  }
  if(n.type==='AssignmentExpression'&&file==='index.js'&&n.left.object?.name==='window'&&n.left.property?.name==='Tisya')
   api.global=keys(n.right.arguments[0])
  if(n.type==='VariableDeclarator'&&n.id.name==='registries'&&file==='engine/worldline-workspace.mjs')api.world=keys(n.init)
  if(n.type==='VariableDeclarator'&&n.id.name==='POINTS'&&file==='engine/workshop-pack.mjs')api.points=n.init.elements.map(keyOf)
  if(n.type==='VariableDeclarator'&&n.id.name==='registry'&&file==='config/core.js')api.configuration=keys(n.init)
  if(file==='engine/host.mjs'&&n.type==='ReturnStatement'&&scope==='createMatrixHost'&&d===1&&n.argument?.type==='ObjectExpression'){
   for(const name of keys(n.argument)){
    const value=prop(n.argument,name)
    assert(!Object.hasOwn(exposed,name))
    exposed[name]={line:at(value),alias:value.type==='MemberExpression'?code.slice(value.start,value.end):null}
   }
  }
  if(n.type!=='CallExpression')return
  const callee=n.callee
  if(file==='engine/host.mjs'&&callee.object?.name==='storage'&&callee.property?.name==='commit')writes.push({line:at(n),scope})
  if(callee.type!=='Identifier')return
  const imported=bindings.get(callee.name)
  if(file==='index.js'&&callee.name==='createNativePluginHost')api.permissions=keys(prop(n.arguments[0],'capabilities'))
  if(!imported)return
  const {name,path}=imported
  if(/Service$/.test(name))calls.push({name,path,file,line:at(n)})
  if(file==='index.js'&&(/^create[A-Z]/.test(name)||name==='matrixConfigurationService')){
   assert(owner.has(path),path)
   assembly.push({name,path,owner:owner.get(path),line:at(n),insideFunction:d>0})
  }
 })
}
const services=named.map(row=>{
 const sites=calls.filter(c=>c.name===row.name&&c.path===row.file).map(({file,line})=>({file,line}))
 assert(sites.length>0,row.name)
 return {...row,sites}
})
assert.equal(services.reduce((a,b)=>a+b.sites.length,0),calls.length)
const {createMatrixHost}=await import(pathToFileURL(resolve(root,'engine/host.mjs')))
const ctx={extensionSettings:{},chatMetadata:{},chat:[],chatId:'synthetic'}
const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]})})
const flatten=hostPlan.flatMap(g=>g.names)
assert.equal(distinct(hostPlan.map(g=>g.id)).length,hostPlan.length)
assert.deepEqual([...flatten].sort(),Object.keys(exposed).sort())
assert.deepEqual([...flatten].sort(),Object.keys(host).sort())
for(const [key,row] of Object.entries(exposed)){
 row.type=typeof host[key]
 row.indexUses=indexUses.filter(x=>x.name===key).map(({line,invoked})=>({line,invoked}))
}
const groups=source.groups.map(({key,tests})=>{
 const chosen=files.filter(f=>f.owner===key)
 const out=source.cross.filter(c=>c.edge.startsWith(key+'>')&&c.edge!==key+'>'+key)
 const incoming=source.cross.filter(c=>c.edge.endsWith('>'+key)&&c.edge!==key+'>'+key)
 const sum=edges=>edges.reduce((a,b)=>a+b.count,0)
 assert(names.has(key),key)
 return {key,title:names.get(key),files:chosen.length,entryFactories:distinct(assembly.filter(a=>a.owner===key).map(a=>a.name)).length,
   imports:sum(out),dependents:sum(incoming),out:out.map(c=>c.edge.split('>')[1]),tests}
})
const count={owners:groupKeys.length,scripts:source.summary.scripts,generated:source.generated.length,
 ...Object.fromEntries(['graphModules','edges','crossOwnerEdges','unassignedRoots'].map(k=>[k,source.summary[k]])),
 handwritten:files.length,serviceFiles:files.filter(x=>/service/i.test(posix.basename(x.file))).length,
 serviceExports:named.length,serviceOwners:distinct(named.map(s=>s.owner)).length,serviceCallSites:calls.length,
 factoryImports:distinct(assembly.map(a=>a.path+'#'+a.name)).length,assemblySites:assembly.length,
 assemblyOwners:distinct(assembly.map(a=>a.owner)).length,globalKeys:api.global.length,
 publicReadFiles:distinct(publicReads.map(c=>c.file)).length,publicReadKeys:distinct(publicReads.map(c=>c.name)).length,
 hostKeys:flatten.length,hostFunctions:Object.values(exposed).filter(x=>x.type==='function').length,
 hostRefs:indexUses.length,hostReferencedNames:distinct(indexUses.map(s=>s.name)).length,
 hostInvocations:indexUses.filter(s=>s.invoked).length,directWrites:writes.length}
assert.equal(groups.reduce((n,g)=>n+g.files,0),count.scripts-count.generated)
assert.equal(groups.reduce((n,g)=>n+g.imports,0),count.crossOwnerEdges)
assert.equal(groups.reduce((n,g)=>n+g.dependents,0),count.crossOwnerEdges)
assert.equal(count.hostKeys,90)
assert.equal(count.hostFunctions,88)
assert.equal(count.serviceExports,13)
assert.equal(count.serviceCallSites,18)
assert.equal(count.directWrites,6)
assert.deepEqual(Object.keys(api).sort(),['configuration','global','permissions','points','world'])
check()
process.stdout.write(JSON.stringify({base,count,groups,services,assembly,hostPlan,exposed,writes,api,publicReads,files,generated:source.generated,cycles:source.cycles},null,2)+'\n')
