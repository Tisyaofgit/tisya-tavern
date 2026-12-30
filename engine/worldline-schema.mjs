import {clone,digest,fail,sha256} from './common.mjs';
import {parseWorldlinePack} from './worldline-package.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const types={text:'TEXT',long_text:'LONG_TEXT',number:'NUMBER',integer:'INTEGER',boolean:'BOOLEAN',enum:'ENUM',ref:'REF',json:'JSON'};
export const worldlineFormTableId=(packageId,formId)=>'T_WORLDLINE_'+sha256(String(packageId)+':'+String(formId)).slice(0,24).toUpperCase();

function schemaFor(pack,form,targets){
 const fields=[{key:'row_uuid',label:'稳定记录ID',type:'ID',required:true,read_only:true},{key:'owner_ref',label:'所属实体',type:'REF',ref:'T_SYS_ENTITIES',required:false,description:'由面板或表单引用选择已有实体，不复制角色档案。'}];
 for(const field of form.fields){
  check(types[field.type],'WORLDLINE_FORM_TYPE','世界包字段类型未登记');
  check(!fields.some(row=>row.key===field.id),'WORLDLINE_FORM_FIELD','世界包字段与系统字段冲突');
  fields.push({key:field.id,label:field.label,type:types[field.type],required:field.required===true,...(field.type==='enum'?{enum:[...field.options],options:[...field.options]}:{}),...(field.type==='ref'?{ref:targets.get(field.ref)??field.ref}:{}),...(field.description?{description:field.description}:{})});
 }
 return {id:worldlineFormTableId(pack.id,form.id),label:form.label,sheet:'世界扩展',worldline_pack:pack.id,worldline_form:form.id,fields};
}
export function worldlineFormSchemas(input){
 const rows=Array.isArray(input)?input:[input],out=[];
 for(const item of rows){const pack=parseWorldlinePack(item?.pack??item);
  // Resolve before installing any rows. Forward and cyclic references are legal.
  const targets=new Map();
  for(const {id} of pack.forms){
   const table=worldlineFormTableId(pack.id,id);
   for(const key of [id,pack.id+':'+id]){
    check(!targets.has(key),'WORLDLINE_FORM_AMBIGUOUS','表单本地名与完整引用冲突');
    targets.set(key,table);
   }
  }
  for(const form of pack.forms)out.push(schemaFor(pack,form,targets));
 }
 return out;
}
const compatible=(ok,message)=>check(ok,'WORLDLINE_SCHEMA_CONFLICT',message);
function occupancy(state,id){
 // The package-only opener receives presence evidence, never the stored rows.
 // A missing preview has no authority to certify an installed table as empty.
 const rows=state?.tables?.[id];
 if(rows&&typeof rows==='object'&&!Array.isArray(rows)){
  for(const key in rows)if(Object.hasOwn(rows,key))return true;
  return false;
 }
 return state?.worldlineOccupied?.[id];
}
function additions(state,old,next){
 compatible(Array.isArray(old.fields)&&['id','worldline_pack','worldline_form'].every(k=>old[k]===undefined||old[k]===next[k]),
  '已安装的世界表单归属或定义不一致');
 const installed=new Map(),missing=[];
 for(const field of old.fields){
  compatible(typeof field?.key==='string'&&field.key&&!installed.has(field.key),'已安装的世界表单字段身份不明确');
  installed.set(field.key,field);
 }
 for(const field of next.fields){
  const previous=installed.get(field.key);
  if(!previous){missing.push(field);continue;}
  compatible(previous.type===field.type,'世界包不能改变已有字段类型');
  for(const key of ['required','read_only']){
   const flag=previous[key]===undefined?false:previous[key];
   compatible(flag===(field[key]===true),'世界包不能隐式改变必填或只读约束');
  }
  if(field.type==='ENUM'){
   const lists=[previous.enum,previous.options].filter(v=>v!==undefined);
   compatible(lists.length&&lists.every(v=>Array.isArray(v)&&v.length===field.enum.length&&v.every((x,i)=>x===field.enum[i])),
    '世界包不能隐式改变已有枚举');
  }
  if(field.type==='REF')compatible(previous.ref===field.ref,'世界包不能隐式改变引用目标');
 }
 if(missing.some(field=>field.required))compatible(occupancy(state,next.id)===false,'新增必填列前请先核对并迁移已有记录');
 return missing;
}
export function missingWorldlineSchemas(state,input){
 const wanted=worldlineFormSchemas(input),out=[];
 for(const table of wanted){
  const old=state?.schema?.[table.id];
  if(old===undefined){
   compatible(occupancy(state,table.id)!==true,'已有记录缺少原始世界表定义，请核对存档');
   out.push(table);
   continue;
  }
  compatible(old&&typeof old==='object','已安装的世界表单定义无效');
  const fields=additions(state,old,table);
  if(fields.length)out.push({...clone(table),fields});
 }
 return out;
}
export async function ensureWorldlineSchemas(database,input){
 check(database&&typeof database.read==='function'&&typeof database.commit==='function','WORLDLINE_SCHEMA_SERVICE','世界表单缺少统一 Matrix 服务');
 const current=await database.read();if(!current)return {status:'unbound',schemas:0};const missing=missingWorldlineSchemas(current.state,input);if(!missing.length)return {status:'current',schemas:0,revision:current.revision};
 const result=await database.commit({operationId:'worldline-schemas:'+digest(missing),contextKey:current.contextKey,expectedRevision:current.revision,changes:[],schema:missing,source:{kind:'worldline-schema'}});
 return {status:'committed',schemas:missing.length,revision:result.revision};
}
