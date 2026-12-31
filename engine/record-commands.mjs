// Explicit confirmation and opted-in turn rules use the same eligibility,
// operand and calculation checks. Rendering never executes an instruction.
import {readerAccess} from './archive-reader.mjs';
import {variableWritable} from './archive-variables.mjs';
import {decimal,decode,digest,fail,own,stable} from './common.mjs';
import {creationFieldAllowed,modelWriteFieldAllowed} from './prompt-boundary.mjs';
import {createRecordSource} from './record-source.mjs';

const validKey=k=>typeof k==='string'&&!!k&&k.trim()===k&&!/[\u0000-\u001f]/u.test(k)&&!own(Object.prototype,k);
const requireDefinition=ok=>{if(!ok)fail('COMMAND_DEFINITION','请检查指令名称、坐标、操作和输入值');};
const invalid=()=>fail('COMMAND_VALUE','指令值不符合字段类型或范围');
const stale=()=>fail('COMMAND_STALE','指令或当前档案已变化，请重新确认');
const denied=()=>fail('COMMAND_ACCESS','该字段不可用于当前指令');
const props=['name','table','recordId','field','op','value'];
export function validateCommand(command){
    requireDefinition(command&&typeof command==='object'&&Object.getPrototypeOf(command)===Object.prototype&&
        Reflect.ownKeys(command).every(k=>props.includes(k)&&own(Object.getOwnPropertyDescriptor(command,k),'value')));
    const {name,table,recordId,field,op,value}=command;
    requireDefinition(validKey(name)&&/^[\p{L}\p{N}_-]{1,36}$/u.test(name)&&
        [table,recordId,field].every(validKey)&&!table.includes('#')&&['set','add','toggle'].includes(op));
    requireDefinition(op==='toggle'?!own(command,'value')||value==='':typeof value==='string');
    return Object.freeze({name,table,recordId,field,op,...(op==='toggle'?{}:{value})});
}

const numbers=new Set(['NUMBER','INTEGER','INT','DECIMAL','FLOAT','RATIO']);
const switches=new Set(['BOOLEAN','BOOL']);
const texts=new Set(['TEXT','LONG_TEXT','LONGTEXT']);
const reserved=/^(?:deleted|visibility|default_disclosure|hidden_remainder|target_.*|native_.*|.*_(?:key|refs))$/i;
const empty=Object.freeze([]);

// readerAccess checks disclosure. A candidate grant or a conditional rule
// cannot authorize a final write. Both row and field restrictions apply.
const selections=new WeakMap();
function selection(snapshot,access){
    if(selections.has(access))return selections.get(access);
    const index=new Map();
    for(const [id,rule] of Object.entries(access.source.tables?.M_ACCESS_RULES??{})){
        const v=rule.values??rule;
        if(!['write_candidate','commit'].includes(v.permission))continue;
        const known=k=>!own(rule.states,k)||rule.states[k]==='known';
        if(v.permission==='commit'&&v.audience_kind==='public'&&v.decision==='allow'&&v.value_state==='known'&&
            !v.condition_ref&&rule.states?.condition_ref!=='unknown'&&rule.states?.owner_field!=='unknown'&&
            ['permission','decision','value_state','audience_kind','owner_table','owner_row_uuid'].every(known)&&
            access.filter('M_ACCESS_RULES',id,rule.values?rule:{values:v}))continue;
        const key=JSON.stringify([v.owner_table??v.owner_form,v.owner_row_uuid]);
        if(!index.has(key))index.set(key,new Set());
        index.get(key).add(known('owner_field')&&v.owner_field||'');
    }
    const context={index,reader:createRecordSource(snapshot,{access})};
    selections.set(access,context);
    return context;
}
function fits(spec,value){
    if(numbers.has(spec.type)){
        if(!Number.isFinite(value)||Number.isInteger(value)&&!Number.isSafeInteger(value))return false;
    }else if(switches.has(spec.type)){
        if(typeof value!=='boolean')return false;
    }else if(!texts.has(spec.type)||typeof value!=='string'||!value.trim()||['?','~','!','∅','—'].includes(value.trim())||
        spec.max_length!=null&&value.length>spec.max_length)return false;
    try{
        const [parsed,state]=decode(value,spec);
        return state==='known'&&parsed===value;
    }catch{return false;}
}
function select(snapshot,table,recordId,only,access=readerAccess(snapshot)){
    if(!validKey(table)||table.includes('#')||!validKey(recordId))return empty;
    const {source,schema,scope}=access;
    if(source!==snapshot?.state||scope.audience!=='reader')return empty;
    const sheet=schema[table],row=source.tables?.[table]?.[recordId];
    if(!Array.isArray(sheet?.fields)||sheet.id&&sheet.id!==table||sheet.read_only||sheet.editable===false||
        /^(?:T_SYS_|T_PREF_|M_|R_)/.test(table)||!row?.values)return empty;
    const declaration=sheet.id?sheet:{...sheet,id:table};
    const {index,reader}=selection(snapshot,access);
    const blocked=index.get(JSON.stringify([table,recordId]));
    if(blocked?.has(''))return empty;
    const entries=[],seen=new Set();
    for(const spec of sheet.fields){
        const key=spec?.key;
        if(only&&key!==only)continue;
        if(seen.has(key))return empty;
        seen.add(key);
        if(!validKey(key)||reserved.test(key)||blocked?.has(key)||!own(row.values,key)||
            spec.effective_read_only||spec.ref||spec.derivation||spec.derived||spec.merged_into||
            spec.classification?.startsWith('derived')||row.metadata?.[key]?.read_only||
            !creationFieldAllowed(spec)||!modelWriteFieldAllowed(spec,declaration)||
            !numbers.has(spec.type)&&!texts.has(spec.type)&&!switches.has(spec.type)||
            !variableWritable(source,table,recordId,key))continue;
        const cell=reader.cell(table,recordId,key);
        if(cell?.state!=='known'||!fits(spec,cell.value))continue;
        const ops=numbers.has(spec.type)?['set','add']:switches.has(spec.type)?['set','toggle']:['set'];
        const option=Object.freeze({key,label:typeof spec.label==='string'?spec.label:key,type:spec.type,ops:Object.freeze(ops)});
        entries.push({option,spec,value:cell.value});
    }
    return entries;
}
export function commandOptions(snapshot,table,recordId,{access}={}){
    return Object.freeze(select(snapshot,table,recordId,null,access).map(({option})=>option));
}

function operand(command,spec){
    const {op,value}=command;
    if(op==='toggle')return;
    if(numbers.has(spec.type)&&!/^[+-]?\d+(?:\.\d+)?$/.test(value))invalid();
    let result;
    try{result=decode(value,{type:spec.type});}catch{invalid();}
    const [parsed,state]=result;
    if(state!=='known'||!fits(op==='add'?{type:spec.type}:spec,parsed))invalid();
    if(typeof parsed==='number'&&Number.isInteger(parsed)&&/\.\d*[1-9]/.test(value))invalid();
    return parsed;
}
// The editor checks the operand without changing the target or calculating a
// speculative new balance. Dispatch checks the live balance and bounds again.
export function validateOperand(command,option){
    if(!option?.ops.includes(command.op))denied();
    return operand(command,option);
}
// Compare decoded operands. Two spellings of a number or boolean do not
// define two states, while text fields keep their literal spellings.
export function validateStateValues(start,stop){
    if(start===stop)fail('MACRO_STATE','进入和退出指令必须设为两个不同的字段值。');
}
function change(spec,op,previous,value){
    let next=value;
    if(op==='toggle')next=!previous;
    if(op==='add'&&value===0)return previous;
    if(op==='add'){
        try{next=Number.isInteger(previous)&&Number.isInteger(value)?previous+value:decimal(previous,value);}
        catch{invalid();}
    }
    if(!fits(spec,next))invalid();
    return next;
}

export async function runRecordCommand({command,snapshot,openWork,current,intentRef}){
    const definition=validateCommand(command),fixed=Object.isFrozen(command);
    requireDefinition(validKey(intentRef)&&typeof openWork==='function'&&typeof current==='function');
    if(current()!==true)stale();
    const {table,recordId,field,op}=definition;
    const {contextKey,revision}=snapshot??{};
    if(!validKey(contextKey)||!Number.isSafeInteger(revision)||revision<0)stale();
    const [target]=select(snapshot,table,recordId,field);
    if(!target?.option.ops.includes(op))denied();
    const value=operand(definition,target.spec);
    const scopeOf=db=>stable(db.state.runtime?.scope??{});
    const scope=scopeOf(snapshot),schema=stable(target.spec),signature=digest(definition);
    const owner='RECORD_COMMAND';
    let verified=false,replay=false;
    function active(){
        return current()===true&&snapshot.contextKey===contextKey&&snapshot.revision===revision&&
            scopeOf(snapshot)===scope&&stable(target.spec)===schema&&sameDefinition();
    }
    function sameDefinition(){
        if(fixed)return true;
        const latest=validateCommand(command);
        return props.every(key=>latest[key]===definition[key]);
    }
    function verifySource(live,mode){
        if(!active()||live.contextKey!==contextKey||!Number.isSafeInteger(live.revision)||
            (mode.replay?live.revision<revision:live.revision!==revision)||scopeOf(live)!==scope)stale();
        const [actual]=select(live,table,recordId,field);
        if(!actual?.option.ops.includes(op))denied();
        if(stable(actual.spec)!==schema||!mode.replay&&actual.value!==target.value)stale();
        verified=true;
        replay=mode.replay;
        return true;
    }
    const work=openWork({
        id:'record.command',version:'1',current:active,verifySource,
        permit:(actor,key,mode)=>actor===owner&&key==='target'&&['read','write'].includes(mode),
        bindings:{target:{tableId:table,recordId,field}},
        parameters:{target:{owner,check:x=>fits(target.spec,x)}},
        tasks:[{id:'apply',owner,reads:['target'],writes:['target'],run({values}){
            if(!verified||replay||!active()||values.target!==target.value)stale();
            return {changes:{target:change(target.spec,op,values.target,value)}};
        }}]
    });
    try{
        const receipt=await work.run({intentRef,input:{signature}});
        if(!verified||!active()||receipt?.status!==(replay?'replay':'committed')||![0,1].includes(receipt.changed))stale();
        return Object.freeze({changed:receipt.changed,replayed:replay});
    }finally{work.close();}
}

// A turn may choose several branches. Look up each writable cell once and
// fold the chosen commands in trigger order. The host still owns CAS.
export function bindTurnCommands(snapshot,commands){
 const access=readerAccess(snapshot),entries=new Map(),cells=new Map(),bindings={},parameters={};
 const owner='RECORD_COMMAND';
 for(const raw of commands){
  const c=validateCommand(raw),{table,recordId,field}=c;
  const id=JSON.stringify([table,recordId,field]);
  if(!cells.has(id)){
   const [target]=select(snapshot,table,recordId,field,access);
   cells.set(id,target?{...target,alias:'target'+cells.size}:null);
  }
  const cell=cells.get(id);
  // A revoked destination cannot be invoked. Keep unrelated, non-selected
  // branches from requesting access to the missing field.
  if(!cell?.option.ops.includes(c.op))continue;
  const {alias,spec}=cell;
  bindings[alias]={tableId:table,recordId,field};
  parameters[alias]={owner,check:x=>fits(spec,x)};
  entries.set(c.name,{cell,op:c.op,value:operand(c,spec)});
 }
 const keys=Object.keys(bindings);
 function apply(names,values,repetitions=new Map()){
  const changes={};
  for(const name of new Set(names)){
   if(!entries.has(name))denied();
   const {cell,op,value}=entries.get(name),{alias,spec}=cell;
   if(values[alias]!==cell.value)stale();
   let delta=value;
   if(repetitions.has(name)){
    const count=repetitions.get(name);
    if(op!=='add'||!Number.isSafeInteger(count)||count<1)denied();
    if(count>1){
     try{delta=Number.isInteger(value)?value*count:decimal(value,count,'*');}
     catch{delta=NaN;}
     if(!Number.isFinite(delta)||Number.isInteger(delta)&&!Number.isSafeInteger(delta))
      fail('MACRO_TIME_LIMIT','周期合计超出可安全计算的范围。');
    }
   }
   changes[alias]=change(spec,op,own(changes,alias)?changes[alias]:values[alias],delta);
  }
  return changes;
 }
 // Read through the exact binding used by settlement. A third value
 // belongs to the record owner, never coerce or overwrite it.
 function activeState(t,values){
  const start=entries.get(t.activate),stop=entries.get(t.deactivate);
  if(!start||!stop)return null;
  if(start.cell!==stop.cell||start.op!=='set'||stop.op!=='set')denied();
  validateStateValues(start.value,stop.value);
  const actual=values[start.cell.alias];
  if(actual!==start.cell.value)stale();
  return actual===start.value?true:actual===stop.value?false:null;
 }
 return {bindings,parameters,keys,owner,apply,activeState};
}
