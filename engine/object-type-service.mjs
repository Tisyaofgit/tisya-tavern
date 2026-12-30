import {clone,digest,fail} from './common.mjs';
import {createRecordSource} from './record-source.mjs';
import {typeRegistry,typePatch} from './object-registry.mjs';
import {validateRequirements} from './object-types.mjs';

const address=(table,id)=>JSON.stringify([table,id]);
const check=ok=>{if(!ok)fail('TYPE_STALE','当前故事或表单已有变化，请重新读取。');};
const fixed=code=>/STALE|CONFLICT|CHANGED|DETACHED|CANCEL/.test(code)?'TYPE_STALE':
 ['TYPE_SCOPE','TYPE_STORAGE'].includes(code)?code:/^TYPE_/.test(code)?'TYPE_DEFINITION':'TYPE_FAILED';
const counts=types=>({types:types.length,capabilities:new Set(types.flatMap(t=>t.capabilities)).size});

// Only the editor needs the full list of candidates. Targeted requests
// follow the approved coordinate, even when the underlying name changes.
function editorData(snapshot){
 const source=createRecordSource(snapshot),registry=typeRegistry(snapshot.state),allowed=new Set();
 const tables=[];
 for(const {id,label,records} of source.options()){
  const rows=records.filter(r=>{
   const a=source.identity(id,r.id);
   if(!a||a.table!==id||a.recordId!==r.id)return false;
   allowed.add(address(id,r.id));return true;
  });
  if(rows.length)tables.push({id,label,records:rows});
 }
 const visible=(table,id)=>allowed.has(address(table,id));
 const assignments=[...registry.assignments()],types=registry.types;
 return {tables,visible,all:{types,assignments},
  config:{types,assignments:assignments.filter(a=>visible(a.table,a.recordId))}};
}

export function createObjectTypeService({account,story,visit,evidence,settled,select,heads,assertIdle,saveChanges,timeout=30000}){
 const pending=new Set();
 let generation=0,sequence=0,report={stage:'unavailable'};
 function invalidate(){generation++;sequence++;report={stage:'unavailable'};}
 function capture(){
  const live=visit(),owner=account(),id=story();
  const current=()=>!!owner&&!!id&&live()&&account()===owner&&story()===id;
  return {current,id,owner};
 }
 async function monitor(current,run){
  const token=++sequence;
  const publish=(stage,stats={})=>{if(sequence===token)report=current()?{stage,...stats}:{stage:'unavailable'};};
  publish('collecting');
  let finished=false,timer;
  const valid=()=>!finished&&current();
  try{
   check(valid());
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{
    finished=true;reject(Object.assign(Error('读取或保存超时，请重新核对存档。'),{code:'TYPE_TIMEOUT'}));
   },timeout);});
   const {value,stats,empty}=await Promise.race([run(valid),deadline]);
   check(valid());
   publish(empty?'empty':'available',stats);
   return value;
  }catch(error){
   publish(error?.code==='TYPE_TIMEOUT'?'timeout':'error',{code:fixed(error?.code)});
   throw error;
  }finally{finished=true;clearTimeout(timer);}
 }
 async function wait(){while(pending.size)await Promise.all([...pending]);}
 async function inspect(context,valid,fn){
  await settled();check(valid());
  const stamp=evidence();
  const view=await select((snapshot,mark)=>{
   check(valid()&&snapshot.state.runtime?.scope?.owner_ref===context.owner&&mark?.token);
   return {data:fn(snapshot),token:mark.token,stamp};
  });
  check(view&&valid()&&view.token===(await heads(context.id)).token&&valid()&&stamp===evidence());
  return view;
 }
 function query(fn){
  const context=capture();
  return monitor(context.current,async valid=>{
   await wait();check(valid());
   const {data}=await inspect(context,valid,snapshot=>{
    const source=createRecordSource(snapshot),registry=typeRegistry(snapshot.state);
    const value=fn(source,registry);
    const matched=Array.isArray(value)?value.length:Number(!!value);
    return {value,stats:{...counts(registry.types),matched},empty:value==null||Array.isArray(value)&&!matched};
   });
   return data;
  });
 }
 function find(requires){
  const request=validateRequirements(requires);
  return query((source,registry)=>{
   const rows=[];
   for(const a of registry.find(request)){
    const anchor=source.identity(a.table,a.recordId);
    if(anchor&&anchor.table===a.table&&anchor.recordId===a.recordId)rows.push(a);
   }
   return rows;
  });
 }
 function test(table,recordId,requires){
  const request=validateRequirements(requires);
  return query((source,registry)=>{
   const a=source.identity(table,recordId);
   return a?registry.test(a.table,a.recordId,request):null;
  });
 }
 function describe(table,recordId){
  return query((source,registry)=>{
   const a=source.identity(table,recordId);
   return a?registry.describe(a.table,a.recordId):null;
  });
 }
 function open(){
  const epoch=++generation,context=capture();
  const current=()=>epoch===generation&&context.current();
  let origin=null,busy=false;
  async function run(fn){
   if(busy)fail('TYPE_BUSY','上一项类型操作尚未结束。');
   busy=true;
   try{return await monitor(current,fn);}finally{busy=false;}
  }
  async function read(valid,changed=0){
   const {data,token,stamp}=await inspect(context,valid,editorData);
   const version=crypto.randomUUID(),{tables,config}=data;
   origin={version,visible:data.visible,all:data.all,token,stamp};
   return {value:clone({version,tables,config}),empty:!config.types.length,
    stats:{...counts(config.types),assignments:config.assignments.length,changed}};
  }
  function save(input,version){
   const task=run(async valid=>{
    assertIdle();
    const basis=origin;
    check(basis&&basis.version===version&&basis.stamp===evidence());
    const changes=typePatch(basis.all,input,basis.visible);
    if(changes.length){
     const guard=()=>valid()&&origin===basis&&basis.stamp===evidence();
     await saveChanges({changes,guard,owner:context.owner,token:basis.token,signature:digest(changes)});
     check(guard());
    }else check(basis.token===(await heads(context.id)).token&&valid());
    return read(valid,changes.length);
   });
   pending.add(task);
   const done=()=>pending.delete(task);task.then(done,done);
   return task;
  }
  return Object.freeze({read:()=>run(async valid=>{await wait();return read(valid);}),save,current,
   dispose(){origin=null;if(epoch===generation){generation++;if(report.stage==='collecting')report={stage:'unavailable'};}}});
 }
 return {open,find,describe,test,report:()=>({...report}),wait,pending:()=>pending.size,invalidate};
}
