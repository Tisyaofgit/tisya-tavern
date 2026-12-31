// Explicit confirmation and opted-in turn rules use the same eligibility,
// operand and calculation checks. Rendering never executes an instruction.
import {numericType} from './record-subjects.mjs';
import {parameterSlots} from './record-parameters.mjs';
export {numericType};
import {readerAccess,readerFieldAllowed,readerTableAllowed} from './archive-reader.mjs';
import {variableWritable} from './archive-variables.mjs';
import {decimal,decode,digest,fail,own,stable} from './common.mjs';
import {creationFieldAllowed,materialFieldAllowed,matrixFieldVisible,modelWriteFieldAllowed} from './prompt-boundary.mjs';
import {createRecordSource} from './record-source.mjs';

const validKey=k=>typeof k==='string'&&!!k&&k.trim()===k&&!/[\u0000-\u001f]/u.test(k)&&!own(Object.prototype,k);
const requireDefinition=ok=>{if(!ok)fail('COMMAND_DEFINITION','请检查指令名称、坐标、操作和输入值');};
const invalid=()=>fail('COMMAND_VALUE','指令值不符合字段类型或范围');
const stale=()=>fail('COMMAND_STALE','指令或当前档案已变化，请重新确认');
const denied=()=>fail('COMMAND_ACCESS','该字段不可用于当前指令');
const props=['name','table','recordId','field','op','value','valueMacro'];
const validName=name=>validKey(name)&&/^[\p{L}\p{N}_-]{1,36}$/u.test(name);
export const invalidSource=()=>fail('COMMAND_SOURCE','请选择当前可读取的单个数值宏。');
export function validateCommand(command){
    requireDefinition(command&&typeof command==='object'&&Object.getPrototypeOf(command)===Object.prototype&&
        Reflect.ownKeys(command).every(k=>props.includes(k)&&own(Object.getOwnPropertyDescriptor(command,k),'value')));
    const {name,table,recordId,field,op,value,valueMacro}=command;
    requireDefinition(validName(name)&&
        [table,recordId,field].every(validKey)&&!table.includes('#')&&['set','add','toggle'].includes(op));
    const dynamic=own(command,'valueMacro');
    requireDefinition(op==='toggle'?!dynamic&&(!own(command,'value')||value===''):parameterSlots.command.valid(command));
    return Object.freeze({name,table,recordId,field,op,...(dynamic?{valueMacro}:op==='toggle'?{}:{value})});
}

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
    if(numericType(spec.type)){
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
            !numericType(spec.type)&&!texts.has(spec.type)&&!switches.has(spec.type)||
            !variableWritable(source,table,recordId,key))continue;
        const cell=reader.cell(table,recordId,key);
        if(cell?.state!=='known'||!fits(spec,cell.value))continue;
        const ops=numericType(spec.type)?['set','add']:switches.has(spec.type)?['set','toggle']:['set'];
        const option=Object.freeze({key,label:typeof spec.label==='string'?spec.label:key,type:spec.type,ops:Object.freeze(ops)});
        entries.push({option,spec,value:cell.value});
    }
    return entries;
}
export function commandOptions(snapshot,table,recordId,{access}={}){
    return Object.freeze(select(snapshot,table,recordId,null,access).map(({option})=>option));
}

// Native views and their live authorization must agree on scalar types.
export const nativeBookScalar=type=>['TEXT','LONG_TEXT','NUMBER','INTEGER','ENUM'].includes(type);

// Bound to one dispatcher snapshot. The book selects columns, but only the
// original Matrix declaration and the live row can grant access to them.
export function createNativeBookAccess(snapshot){
    const access=readerAccess(snapshot),{source,schema,scope}=access;
    const {index,reader}=selection(snapshot,access),columns=new Map();
    const reject=()=>fail('BOOK_ACCESS','请检查本表的记录、字段和读写权限。');
    function inspect(table,id,creating){
        if(!validKey(table)||!validKey(id)||table.includes('#')||id.includes('#')||
            /^(?:T_SYS_|T_PREF_|M_|R_)/.test(table)||!own(schema,table))return null;
        const sheet=schema[table];
        if(!readerTableAllowed(table,sheet)||sheet.id&&sheet.id!==table)return null;
        const records=source.tables?.[table],exists=own(records,id);
        const row=exists?records[id]:{values:{},states:{}};
        if(!row?.values)return null;
        if(exists){
            if(!reader.resolve({table,recordId:id,subject:'record'}).length)return null;
        }else if(!creating||!access.filter(table,id,row))return null;
        if(!columns.has(table)){
            const fields=new Map();
            for(const f of sheet.fields)fields.set(f.key,fields.has(f.key)?null:f);
            columns.set(table,fields);
        }
        const fields=columns.get(table),blocked=index.get(JSON.stringify([table,id]));
        const declaration=sheet.id?sheet:{...sheet,id:table};
        function column(key){
            const spec=fields.get(key),state=row.states?.[key];
            if(!spec||!validKey(key)||reserved.test(key)||!readerFieldAllowed(key)||
                !nativeBookScalar(spec.type)||spec.ref||
                spec.formula||spec.derivation||spec.derivation_ref||spec.derived||spec.merged_into||
                spec.classification?.startsWith('derived')||
                state==='derived'||own(row.formulas,key)||!access.fieldAllowed(table,id,key)||
                !materialFieldAllowed(spec,declaration)||!matrixFieldVisible(spec,row,scope,table,source,id))return null;
            let cell=state==='known'?reader.cell(table,id,key):null;
            if(state==='known'&&!cell){
                // Narrative macros omit blank text. An editor must still
                // allow a cleared column to be filled on the next visit.
                const slot=Object.getOwnPropertyDescriptor(row.values,key);
                if(slot&&!own(slot,'value'))return null;
                if(slot?.value!=null){
                    if(!texts.has(spec.type)||typeof slot.value!=='string'||slot.value.trim())return null;
                    cell={value:slot.value};
                }
            }
            // Direct editing can author static definitions and previously
            // unfilled cells. Automatic commands still require a known instance.
            const writable=!blocked?.has('')&&!blocked?.has(key)&&!sheet.read_only&&sheet.editable!==false&&
                !spec.effective_read_only&&spec.editable!==false&&!row.metadata?.[key]?.read_only&&
                creationFieldAllowed(spec)&&modelWriteFieldAllowed(spec,declaration)&&
                (state!=='known'||table.startsWith('T_STATIC_')||variableWritable(source,table,id,key));
            return {cell,writable};
        }
        return column;
    }
    return Object.freeze({
        visible:(table,id)=>!!inspect(table,id,false),
        row(table,id,fields){
            const column=inspect(table,id,false);
            if(!column)return null;
            const values={},readOnly=[];
            for(const {key} of fields){
                const item=column(key);
                if(item?.cell)values[key]=item.cell.value;
                if(!item?.writable)readOnly.push(key);
            }
            return {values,readOnly};
        },
        assertWrite(table,id,keys){
            const column=inspect(table,id,true);
            if(!column||!Array.isArray(keys)||!keys.length||keys.some(key=>!column(key)?.writable))reject();
        }
    });
}

// Values are supplied only by the authorized projector. Never parse text
// or coerce unknown facts. A computed delta can be negative even on a
// nonnegative field. Its final balance is checked separately in change().
function projectedOperand(command,spec,inputs){
    const n=parameterSlots.command.read(command,key=>inputs?.get(key));
    if(!numericType(spec.type)||n===null)invalidSource();
    if(!fits(command.op==='add'?{type:spec.type}:spec,n))invalid();
    return n;
}
function operand(command,spec){
    if(command.valueMacro){
        if(!numericType(spec.type))invalidSource();
        return;
    }
    const {op}=command;
    if(op==='toggle')return;
    const value=parameterSlots.command.read(command);
    if(numericType(spec.type)&&!/^[+-]?\d+(?:\.\d+)?$/.test(value))invalid();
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

export async function runRecordCommand({command,snapshot,openWork,current,intentRef,inputs}){
    const definition=validateCommand(command),fixed=Object.isFrozen(command);
    requireDefinition(validKey(intentRef)&&typeof openWork==='function'&&typeof current==='function');
    if(current()!==true)stale();
    const {table,recordId,field,op}=definition;
    const {contextKey,revision}=snapshot??{};
    if(!validKey(contextKey)||!Number.isSafeInteger(revision)||revision<0)stale();
    const [target]=select(snapshot,table,recordId,field);
    if(!target?.option.ops.includes(op))denied();
    const value=definition.valueMacro?projectedOperand(definition,target.spec,inputs):operand(definition,target.spec);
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
export function bindTurnCommands(snapshot,commands,{stats={},facts}={}){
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
  entries.set(c.name,{cell,command:c,op:c.op,value:operand(c,spec)});
 }
 const keys=Object.keys(bindings);
 function apply(names,values,repetitions=new Map(),changes={},inputs=facts){
  for(const name of new Set(names)){
   if(!entries.has(name))denied();
   const {cell,command,op,value}=entries.get(name),{alias,spec}=cell;
   if(values[alias]!==cell.value)stale();
   let delta=value;
   if(command.valueMacro){
    // A dynamic amount must be evaluated at each boundary, never multiplied.
    if(repetitions.has(name))denied();
    delta=projectedOperand(command,spec,inputs);
    stats.valueApplications=(stats.valueApplications??0)+1;
   }else if(repetitions.has(name)){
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
  if(start.cell!==stop.cell||start.op!=='set'||stop.op!=='set'||start.command.valueMacro||stop.command.valueMacro)denied();
  validateStateValues(start.value,stop.value);
  const actual=values[start.cell.alias];
  if(actual!==start.cell.value)stale();
  return actual===start.value?true:actual===stop.value?false:null;
 }
 return {bindings,parameters,keys,owner,apply,activeState};
}
