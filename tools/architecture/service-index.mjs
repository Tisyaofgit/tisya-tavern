import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {serviceIndex,workForms} from '../../engine/service-registry.mjs'
import {createServiceTools} from '../../engine/service-tools.mjs'
import {evolutionForms} from '../../engine/evolution.mjs'
import {createParameterRegistry} from '../../engine/parameter-registry.mjs'

// Ask the registry for the sharing relationship. A matching spelling or
// data type cannot establish identity. Check both directions by reference.
function catalogIndex(registry){
 const atoms=registry.atoms(),owners=new Map(),shared=[]
 assert(Object.isFrozen(atoms))
 for(const atom of atoms){
  assert(Object.isFrozen(atom))
  assert.equal(registry.atom(atom.id),atom,'Unstable atom '+atom.id)
  const keys=registry.references(atom.id)
  assert(Array.isArray(keys)&&keys.length&&Object.isFrozen(keys),'Missing atom references '+atom.id)
  for(const key of keys){
   assert(!owners.has(key),'Repeated binding '+key)
   assert.equal(registry.atomFor(key),atom,'Inconsistent atom binding '+key)
   owners.set(key,atom)
  }
  if(keys.length>1||keys[0]!==atom.id)shared.push({atom,keys:[...keys].sort()})
 }
 const keys=[...registry.keys()].sort()
 assert.deepEqual([...owners.keys()].sort(),keys,'Incomplete atom coverage')
 return {keys,owners,atoms,shared}
}

// Only declared contracts are indexed. This script never opens a live
// workspace, scans registered extensions or calls any tool implementation.
export function renderServices(exports){
 const {api}=serviceIndex(createServiceTools())
 const forms=[...Object.values(workForms),...evolutionForms,...api.tools.map(t=>t.form)]
 const main=createParameterRegistry(JSON.parse(readFileSync(new URL('../../engine/catalog.json',import.meta.url))))
 const catalog=catalogIndex(main)
 const out=['# 公共工具和参数索引','',
  '[如何装配](services.md) · [全库导出](api-index.md) · [程序表单](../engine/service-registry.mjs) · [工具登记](../engine/service-tools.mjs) · [演化](../engine/evolution.mjs)','',
  '由 `node tools/architecture/api-index.mjs --write` 生成。登记只维护一次。工具按正式名称调用，括号内为兼容名称。星号表示必填。条件互斥、范围和读写授权由各自的实现检查。','']
 const row=(...cells)=>out.push('| '+cells.map(v=>String(v).replaceAll('|','\\|').replace(/[\r\n]/g,' ')).join(' | ')+' |')
 const table=(...head)=>{row(...head);row(...head.map(()=> '---'))}
 const code=word=>'`'+word+'`'
 const label=item=>item.label+(item.aliases?.length?'（'+item.aliases.join('、')+'）':'')
 const anchor=(kind,key)=>{
  assert(/^[A-Za-z0-9_.-]+$/.test(key),'Unexpected anchor key')
  return kind+'-'+key
 }
 const anchors=new Set(),refs=new Set()
 function mark(kind,key){
  const name=anchor(kind,key)
  assert(!anchors.has(name),'Repeated index entry '+name)
  anchors.add(name)
  return '<a name="'+name+'"></a>'+code(key)
 }
 function ref(kind,key){
  const name=anchor(kind,key)
  refs.add(name)
  return '['+code(key)+'](#'+name+')'
 }
 const toolByForm=new Map(api.tools.map(t=>[t.form.id,t.id]))
 out.push('[工具](#工具) · [表单](#申请与定义表单) · [服务参数](#参数原子) · [共享原子](#共享原子与引用) · [数据库参数](#内置数据库参数)','')
 out.push('## 工具','','在 `window.Tisya.matrix.serviceRegistry` 中用 `describe` 查工具，`parameter` 查参数。扩展自己的登记从相应的服务组 `registry` 读取。','')
 table('工具','名称','已复用入口','输入表单','返回形状')
 for(const t of api.tools){
  const [file,symbol]=t.source.split('#')
  const entry=exports.find(r=>r.file==='engine/'+file&&r.name===symbol)
  assert(entry,'Unresolved provider '+t.source)
  assert.equal(api.describe(t.id).entry,t.id)
  row(mark('tool',t.id),label(t),'['+symbol+'](../engine/'+file+') · ['+entry.owner+'](api-index.md#'+entry.owner.toLowerCase()+')',ref('form',t.form.id),code(t.result))
 }
 out.push('','## 申请与定义表单','','同一名称在具体表单中只有一个正式键。`order` 在检索时指定升降序，在任务中指定同优先度的次序。`at` 的取值取决于时钟或阈值的定义。','')
 table('表单','含义','参数键')
 for(const form of forms){
  for(const key of form.fields)assert.equal(api.parameter(key)?.id,key,'Missing field '+key)
  const tool=toolByForm.get(form.id)
  row(mark('form',form.id),form.label+(tool?' · '+ref('tool',tool):''),form.fields.map(k=>ref('field',k)+(form.required.includes(k)?'＊':'')).join('、'))
 }
 out.push('','## 参数原子','','共 '+api.parameters.length+' 个服务参数键。类型列用于选取输入控件，字面量、引用和公式沿用各自的类型检查。','')
 table('正式键','显示名与别名','类型','被哪些表单使用')
 for(const p of api.parameters)row(mark('field',p.id),label(p),code(p.type),forms.filter(f=>f.fields.includes(p.id)).map(f=>ref('form',f.id)).join('、'))
 const linked=new Set(catalog.shared.map(item=>item.atom.id))
 out.push('','## 共享原子与引用','',
  '服务参数定义调用接口，数据库原子定义可复用的字段约束。内置目录共 '+catalog.atoms.length+' 个数据库原子，绑定 '+catalog.keys.length+' 个正式参数键。其中 '+catalog.shared.filter(s=>s.keys.length>1).length+' 个原子被多个参数引用。共享定义的字段各自保存取值，按所在记录单独验权。','',
  '在 [createParameterRegistry](../engine/parameter-registry.mjs) 返回的登记表上，用 '+code('atomFor(parameterKey)')+' 找定义，'+code('references(atomId)')+' 反查所有绑定。下表列出跨键引用。单独使用同名原子的参数直接列在[数据库参数表](#内置数据库参数)。','')
 table('原子标识','值类型','引用数','正式参数键')
 for(const {atom,keys} of catalog.shared)
  row(mark('atom',atom.id),code(atom.value_type),keys.length,keys.map(k=>ref('binding',k)).join('、'))
 out.push('','## 内置数据库参数','','下表来自[正式目录](../engine/catalog.json)，共 '+catalog.keys.length+' 个参数。按 `parameter_key` 或表和列的组合查询，实例还需记录标识。不同表中的同名列有独立的事实归属。该表不包含实例值与工作区运行时安装的扩展。','')
 table('正式键','显示名','表和列','类型','引用原子')
 for(const key of catalog.keys){
  const field=main.get(key),atom=catalog.owners.get(key),shared=linked.has(atom.id)
  assert.equal(main.forField(field.binding.table_id,field.key)?.parameter_key,key)
  row(shared?mark('binding',key):code(key),field.label,code(field.binding.table_id+'.'+field.key),code(field.value_type),shared?ref('atom',atom.id):'同键')
 }
 for(const id of refs)assert(anchors.has(id),'Unresolved index reference '+id)
 return out.join('\n')+'\n'
}
