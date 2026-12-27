// R01: a variable names an existing parameter on one exact record. A view
// owns no data, defaults, commands or receipts. The host owns the frame,
// registry and grants and rebinds when changing the published schema.
import {createParameterRegistry} from './parameter-registry.mjs'
import {archiveFieldReader,OBJECT_ARCHIVE_TABLES} from './object-archive.mjs'
import {indexedKnowledgeScope} from './character-knowledge.mjs'
import {matrixRecordIndex} from './prompt-boundary.mjs'
import {validKey,validateCondition} from './condition-engine.mjs'
import {knowledgeConditionValue} from './knowledge-retrieval.mjs'
import {liveArchiveFrame} from './state-domains.mjs'

const own=(a,k)=>a!=null&&Object.hasOwn(a,k)
const exact=(a,keys)=>a&&Object.getPrototypeOf(a)===Object.prototype&&Object.keys(a).every(k=>keys.includes(k))
const text=x=>typeof x==='string'&&x.length>0&&x.length<=256&&x.trim()===x
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid archive variable'),{code:'ARCHIVE_VARIABLE_RULE'})}
const area=['world_ref','session_ref','branch_ref','archive','scenario','instance']
const frameKeys=[...area,'actor','purpose','epoch','now','revision']
const same=(a,b)=>frameKeys.every(k=>own(a,k)&&own(b,k)&&a[k]===b[k])
const snap=f=>Object.freeze(Object.fromEntries(frameKeys.map(k=>[k,f[k]])))
const permitted=(g,viewer,key,rule)=>same(g,viewer)&&g.key===key&&g.allowed===true&&g.revoked===false&&
 knowledgeConditionValue(rule.read,g)===true
const numeric=t=>t==='NUMBER'||t==='INTEGER'
const fixed=(t,root)=>t.startsWith('T_STATIC_')||t.startsWith('T_TYPE_')||t==='M_QUANTITIES'&&!!root&&fixed(root)

// Apply this guard to both individual amendments and group settlement.
// Never let a state effect target a template, an alias or a formula.
export function variableWritable(state,table,record,key,param){
 const spec=state.schema?.[table]?.fields.find(f=>f.key===key),row=state.tables?.[table]?.[record]
 return !!spec&&!fixed(table,row?.values.owner_table)&&!spec.read_only&&spec.editable!==false&&!spec.alias_of&&
  !state.schema[table].read_only&&!state.schema[table].program_owned&&row?.states?.[key]==='known'&&
  !own(row.formulas,key)&&(!param||!param.read_only&&param.type===spec.type&&param.value_type===spec.type&&
    param.binding.table_id===table&&param.binding.field_key===key)
}

function compile(parameters,object,variables,registry){
 const specs=new Map(),seen=new Set()
 check(Array.isArray(variables)&&variables.length<=4096)
 for(const v of structuredClone(variables)){
  check(exact(v,['key','parameter','record','axis','unit','measure','min','max','integer','read','write'])&&
   validKey(v.key)&&!specs.has(v.key)&&text(v.parameter)&&text(v.record))
  const p=parameters.get(v.parameter)
  check(p&&p.parameter_key===v.parameter&&p.type===p.value_type&&
   (numeric(p.type)||['TEXT','ENUM','BOOLEAN'].includes(p.type)))
  const {table_id:table,field_key:field}=p.binding,record=v.record
  check(table!=='__COMMON__'&&(table!==object.table||record===object.record))
  const coord=JSON.stringify([table,record,field])
  check(!seen.has(coord));seen.add(coord)
  const binding={table,record,field}
  for(const k of ['axis','unit'])if(own(v,k)){check(text(v[k]));binding[k]=v[k]}
  if(own(v,'measure'))check(text(v.measure)&&!own(v,'unit')&&numeric(p.type))
  if(own(v,'integer'))check(numeric(p.type)&&typeof v.integer==='boolean')
  for(const k of ['min','max'])if(own(v,k))check(numeric(p.type)&&Number.isFinite(v[k]))
  const lo=Math.max(p.minimum??-Infinity,v.min??-Infinity),hi=Math.min(p.maximum??Infinity,v.max??Infinity)
  check(lo<=hi)
  validateCondition(v.read,registry)
  if(own(v,'write')){check(!fixed(table,object.table)&&!p.read_only);validateCondition(v.write,registry)}
  const accepts=value=>numeric(p.type)?Number.isFinite(value)&&value>=lo&&value<=hi&&
   (!(v.integer||p.type==='INTEGER')||Number.isSafeInteger(value)):
   p.type==='BOOLEAN'?typeof value==='boolean':typeof value==='string'&&
    (p.type!=='ENUM'||Array.isArray(p.enum)&&p.enum.includes(value))
  specs.set(v.key,{v,p,binding,accepts,current:parameters.guard(v.parameter),unit:v.unit??v.measure})
 }
 return specs
}

// Grants must echo the exact frame and requested variable. The existing
// condition engine can only narrow an explicit permission. Missing is never
// silently converted to zero/false, or initialized as though newly issued.
export function bindArchiveVariables({parameters,scope,object,variables,registry={},frame,access}){
 check(exact(scope,area)&&area.every(k=>text(scope[k]))&&exact(object,['table','record'])&&
  OBJECT_ARCHIVE_TABLES.includes(object.table)&&text(object.record)&&typeof parameters?.guard==='function'&&typeof parameters?.get==='function'&&
  typeof frame==='function'&&typeof access==='function')
 const target={...object},place={...scope},specs=compile(parameters,target,variables,registry)
 function evaluate(key,request,expected){
  try{
   if(key!==undefined&&!specs.has(key))return []
   const f=frame(),viewer=snap(f),state=f.state
   if(expected&&!same(expected,viewer))return []
   const recordIndex=f.recordIndex??matrixRecordIndex(state),area=indexedKnowledgeScope(state,place)
   if(!liveArchiveFrame({...f,recordIndex},area,target))return []
   const read=archiveFieldReader(state,target,{...area,subject_ref:f.actor,audience:'character'},recordIndex)
   const out=[]
   for(const {v,p,binding,accepts,current,unit} of key===undefined?specs.values():[specs.get(key)]){
    const {table,record,field}=binding
    const g=access(v.key,viewer)
    if(!permitted(g,viewer,v.key,v))continue
    const def=state.schema[table]?.fields.find(x=>x.key===field)
    if(p.type!==def?.type||!current(state))continue
    const cell=read.inspect(binding)
    if(!cell||own(cell,'value')&&!accepts(cell.value))continue
    const derived=cell.status==='derived'||own(state.tables[table][record].formulas,field)
    const layer=derived?'derived':fixed(table,target.table)?'definition':'instance'
    const writable=!!v.write&&g.adopt===true&&variableWritable(state,table,record,field,p)&&knowledgeConditionValue(v.write,g)===true
    if(request===undefined){
     out.push({key:v.key,layer,...cell,writable,...(unit?{unit}:{})})
    }else if(writable&&request.unit===unit&&accepts(request.value)&&read.inspect(binding,request.value)?.value===request.value){
     out.push({viewer,before:cell.value,tableId:table,recordId:record,field})
    }
   }
   const end=frame()
   return end.state===state&&same(viewer,end)&&liveArchiveFrame({...end,recordIndex},area,target)?out:[]
  }catch{return []}
 }
 function propose(key,request){
  if(!validKey(key)||!exact(request,['value','unit'])||!own(request,'value'))return null
  const input=Object.freeze({...request}),old=evaluate(key,input)[0]
  if(!old||old.before===input.value)return null
  const {tableId,recordId,field,viewer}=old
  const change=Object.freeze({tableId,recordId,values:Object.freeze({[field]:input.value})})
  // This is only a proposal for the current Matrix owner. It must supply
  // its context, original operation ID, revision and pre-write check.
  function assertCurrent(){
   const next=evaluate(key,input,viewer)[0]
   if(!next||next.before!==old.before)throw Object.assign(Error('Stale archive variable'),{code:'ARCHIVE_VARIABLE_STALE'})
  }
  return Object.freeze({expectedRevision:viewer.revision,change,assertCurrent})
 }
 return Object.freeze({list:()=>evaluate(),get:key=>validKey(key)?evaluate(key)[0]??null:null,propose})
}

function summary(list){
 return {stage:list.length?'available':'empty',visible:list.length,
  known:list.filter(x=>own(x,'value')).length,writable:list.filter(x=>x.writable).length}
}
export const archiveVariablesDataReader=(view,reader)=>async()=>{
 const base=await reader?.()
 try{return {...base,archiveVariables:summary(view.list())}}
 catch{return {...base,archiveVariables:{stage:'error'}}}
}

// Host reads are opt-in, through the verified panel projection. Never retain
// the borrowed state beyond the synchronous selector or return it to a caller.
export function createArchiveVariableReader(readPanelFacts,context,readHistoricalFacts){
 let latest=null
 function open({scope,object,variables,registry={},frame,access,history}){
  const config=structuredClone({scope,object,variables,registry})
  const owner=context(),rules=new Map(config.variables.map(v=>[v.key,v]))
  const pastAccess=history?.access,when=structuredClone(history?.when)
  if(history!==undefined){
   check(typeof readHistoricalFacts==='function'&&typeof pastAccess==='function')
   validateCondition(when,config.registry)
  }
  let generation=0,closed=false,active=null,point=null,view,last
  const live=()=>!closed&&!!owner&&owner===context()
  const observe=()=>({...frame(),state:active,revision:active?.runtime.revision,recordIndex:undefined})
  // A historical grant must name the exact accepted revision. Current
  // permissions can narrow it, never substitute for missing past evidence.
  function grant(key,viewer,at){
   if(!at)return access(key,viewer)
   const g=pastAccess(key,viewer,at)
   return g?.snapshotId===at.snapshotId&&knowledgeConditionValue(when,g)===true?g:null
  }
  function project(state,key,at=null){
   active=state;point=at
   try{
    view??=bindArchiveVariables({...config,parameters:createParameterRegistry(state),frame:observe,
     access:(k,v)=>grant(k,v,point)})
    return key===undefined?view.list():[view.get(key)].filter(Boolean)
   }finally{active=null;point=null}
  }
  // Recheck grants after the host's asynchronous load. Keep only scalar
  // frame stamps for this check, never the state or a write proposal.
  function delivered(row,viewer,at){
   const g=grant(row.key,viewer,at),rule=rules.get(row.key)
   if(!permitted(g,viewer,row.key,rule))return null
   return {...row,writable:!at&&row.writable&&g.adopt===true&&knowledgeConditionValue(rule.write,g)===true}
  }
  async function read(key,locator,historyRead=false){
   if(!live())return []
   const turn=++generation
   const stamp={owner,stage:'collecting',...(historyRead?{historical:true}:{})}
   latest=last=stamp
   try{
    const start=snap(frame())
    const current=()=>{
     if(!live()||generation!==turn)return false
     const now=snap(frame())
     return frameKeys.every(k=>k==='revision'||start[k]===now[k])
    }
    let present,then,anchor
    const select=({state,past})=>{
     if(!current())return []
     present=Object.freeze({...start,revision:state.runtime.revision})
     const rows=project(state,key)
     if(!historyRead)return rows
     if(!past?.point?.snapshotId||!rows.length)return []
     anchor=past.point
     then=Object.freeze({...start,revision:past.state.runtime.revision})
     const visible=new Set(rows.map(x=>x.key))
     return project(past.state,key,anchor).filter(x=>visible.has(x.key))
    }
    const rows=historyRead?await readHistoricalFacts(structuredClone(locator),select):await readPanelFacts(select)
    if(!current()||!Array.isArray(rows)){stamp.stage='unavailable';return []}
    const visible=[]
    for(const row of rows){
     const now=delivered(row,present,null)
     if(!now)continue
     const shown=historyRead?delivered(row,then,anchor):now
     if(shown)visible.push(shown)
    }
    if(!current()){stamp.stage='unavailable';return []}
    Object.assign(stamp,summary(visible))
    return visible
   }catch{stamp.stage='error';return []}
  }
  return Object.freeze({read:key=>read(key),...(history?{readAt:(locator,key)=>read(key,locator,true)}:{}),
   close(){closed=true;generation++;view=null;if(latest===last)latest=null}})
 }
 function report(){
  if(!latest||!latest.owner||context()!==latest.owner)return {stage:'empty'}
  const {owner,...counts}=latest
  return counts
 }
 return Object.freeze({open,report})
}
