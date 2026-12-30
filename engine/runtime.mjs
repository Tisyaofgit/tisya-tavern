import {eventCodes,nextEventNumber} from './record-identity.mjs';
import {isFieldHistoryRecord} from './field-history.mjs';
import {registerFormNumber} from './form-record-codes.mjs';
import {roll as rollPython} from './random.mjs';
import {clone,cloneJson,fail,decode,decimal,digest,stable,stableId,asError,own} from './common.mjs';
import {evaluate,WorldClock} from './math.mjs';
import {worldClockConfiguration} from './world-clock.mjs';
import {executeOperator,compileWorkbookPayload,evaluateCompiledFormula,runCompiledMacro} from './mechanical_runtime.mjs';
import {installActions} from './actions.mjs';
import {appendBusiness,preference} from './business.mjs';
import {advanceWorld} from './world-timeline.mjs';
import {extendAttitudeSchema} from './relation-attitudes.mjs';
import {recordFieldHistory,finalizeFieldHistory,extendFieldHistorySchema} from './field-history.mjs';
import {installOffstage} from './offstage-life.mjs';
const pendingDraw=()=>fail('FORMULA_DRAW_REQUIRED','公式缺少已结算的骰点');
export class Runtime{
 #random={drawn:0,reused:0,pending:0,failed:0};
 #drawTransaction=null;
 randomReport(){return {...this.#random};}
 constructor(state,execution={},adoptState=false,initialSnapshot=null){
  const owned=adoptState?state??{format:'tisya.matrix-state.v1',schema:{},tables:{},runtime:{}}:cloneJson(state??{format:'tisya.matrix-state.v1',schema:{},tables:{},runtime:{}});this.data=extendFieldHistorySchema(extendAttitudeSchema(owned));this.initialSnapshot=initialSnapshot;this.data.runtime??={};this.offstageContext={playerBinding:execution.playerBinding??null};
  for(const [k,v]of Object.entries({revision:0,receipts:{},failures:[],sources:{},archive_queue:[],archive:[],turn_order:[],events:[],preferences:[],scope:{}}))this.data.runtime[k]??=v;
  this.cache=new Map();this.stack=[];this.errors={};this.inTransaction=false;this.activeOperation=null;this.historyContext={};this.historySequence=0;this.writingHistory=false;this.operators={};this.clockListeners=[];installActions(this);installOffstage(this);
  this.operators.MECHANICAL=ctx=>{let compiled,result;if(ctx.rule_ref||ctx.macro_ref){compiled=compileWorkbookPayload(this.mechanicalPayload());result=ctx.rule_ref?evaluateCompiledFormula(compiled,ctx.rule_ref,ctx.owner??{}):runCompiledMacro(compiled,ctx.macro_ref,ctx.owner??{});}else result=executeOperator(ctx.operator,ctx.arguments??{});if(ctx.output_target)this.set(ctx.output_target,result);return {status:'CALCULATED',result,...(compiled?{source_integrity:compiled.source_integrity,derived_projections:compiled.derived_projections}:{})};};
 }
 registerTable(id,fields,label=id){fields=clone(fields);if(!fields.some(f=>f.key==='row_uuid'))fields.unshift({key:'row_uuid',label:'稳定记录ID',type:'ID'});this.data.schema[id]={id,label,sheet:label,fields};this.data.tables[id]??={};}
 declareField(tid,spec){if(!this.data.schema[tid])fail('TABLE_MISSING','请先登记表',{table:tid});if(!spec.key||!spec.type)fail('FIELD_DEFINITION','字段需要key和type');if(this.data.schema[tid].fields.some(f=>f.key===spec.key))fail('FIELD_EXISTS','字段已存在');this.data.schema[tid].fields.push(clone(spec));return spec;}
 rows(tid){return this.data.tables[tid]??{};}
 record(tid,rid){return this.rows(tid)[rid]??fail('RECORD_MISSING','引用记录不存在',{table:tid,record:rid});}
 spec(tid,key){return this.data.schema[tid]?.fields.find(f=>f.key===key)??fail('FIELD_MISSING','字段未登记',{table:tid,field:key});}
 newRecord(tid,values={},rid=crypto.randomUUID()){
  if(!this.data.schema[tid])fail('TABLE_MISSING','请先登记表',{table:tid});if(own(this.rows(tid),rid))fail('DUPLICATE_ID','记录ID已存在',{table:tid,record:rid});
  for(const [k,v]of Object.entries(values)){const s=this.spec(tid,k);if(k==='row_uuid'||['row_uuid','common.row_uuid'].includes(s.alias_of)){if(v!==rid)fail('IDENTITY_CHANGE','ID别名必须与记录ID一致');}else decode(v,s);}
  if(tid==='T_DYN_EVENTS'&&!values.short_code&&this.data.schema[tid].fields.some(f=>f.key==='short_code')){
   values={...values,short_code:String(nextEventNumber(eventCodes(this.data))).padStart(2,'0')};
  }
  if(!isFieldHistoryRecord(tid,{values}))registerFormNumber(this.data,tid,rid);
  const rec={values:{row_uuid:rid},states:{row_uuid:'known'},formulas:{},metadata:{}};this.data.tables[tid]??={};this.data.tables[tid][rid]=rec;
  for(const f of this.data.schema[tid].fields)if(['row_uuid','common.row_uuid'].includes(f.alias_of)){rec.values[f.key]=rid;rec.states[f.key]='known';}
  for(const [k,v]of Object.entries(values))this.set([tid,rid,k,[]],v);
  const s=this.data.runtime.scope;if(tid!=='X_RECORD_META'&&this.data.schema.X_RECORD_META&&['world_ref','session_ref','branch_ref'].some(k=>s[k])){
   const m={table_id:tid,record_id:rid,record_revision:0,record_status:'草稿',default_source_status:'待确认'};for(const [a,b]of [['world_ref','scope_world_id'],['session_ref','scope_session_id'],['branch_ref','scope_branch_id']])if(s[a])m[b]=s[a];const metaId=stableId(tid+'#'+rid);if(!this.rows('X_RECORD_META')[metaId])this.newRecord('X_RECORD_META',m,metaId);
  }return rid;
 }
 find(tid,token){if(own(this.rows(tid),token))return token;const found=Object.entries(this.rows(tid)).filter(([,r])=>['name','label','title'].some(k=>String(r.values[k]??'')===String(token)));if(found.length!==1)fail('LOOKUP_MATCH','名称必须唯一匹配一条记录',{table:tid,token,matches:found.length});return found[0][0];}
 resolve(target,create=false){
  if(Array.isArray(target)&&target.length===4)return target;target=String(target).trim();
  if(target.includes('!')&&!target.includes('#')||/^[A-Z]+\d+$/.test(target)){const mapped=this.data.coordinates?.[target.replace(/\$/g,'')];if(mapped)return this.resolve(mapped,create);fail('COORDINATE_MISSING','坐标尚未绑定实际对象字段',{target});}
  if(target.includes('#')){const sep=target.indexOf('#'),tid=target.slice(0,sep),rest=target.slice(sep+1),dot=rest.indexOf('.');if(dot<0)fail('REFERENCE_SYNTAX','引用缺少字段');const rid=rest.slice(0,dot),[key,...path]=rest.slice(dot+1).split('/');this.record(tid,rid);this.spec(tid,key);return [tid,rid,key,path];}
  const dot=target.lastIndexOf('.');if(dot<0)fail('REFERENCE_SYNTAX','请使用表#记录.字段或对象.属性');const subject=target.slice(0,dot),[prop,...path]=target.slice(dot+1).split('/');
  const bindings=Object.values(this.rows('X_OBJECT_BINDINGS')).map(r=>r.values).filter(v=>String(v.object_ref)===subject&&v.property_key===prop);if(bindings.length>1)fail('BINDING_DUPLICATE','属性有多个数据所有者');if(bindings.length){const b=bindings[0],p=b.target_path??[];return [b.target_table,b.target_record,b.target_field,typeof p==='string'?JSON.parse(p):p];}
  const found=[];for(const [tid,rows]of Object.entries(this.data.tables))for(const [rid,rec]of Object.entries(rows)){if(![rid,String(rec.values.name??''),String(rec.values.subject_ref??'')].includes(subject))continue;for(const f of this.data.schema[tid].fields)if([f.key,f.label].includes(prop))found.push([tid,rid,f.key,path]);const c=rec.values.current_values;if(c&&typeof c==='object'&&!Array.isArray(c)&&(own(c,prop)||create&&!found.length))found.push([tid,rid,'current_values',[prop,...path]]);}
  if(found.length!==1)fail('PROPERTY_MATCH','逻辑属性必须有唯一所有者',{target,matches:found.length});return found[0];
 }
 // Only the explicitly settled field can roll. Dependencies reached
 // through GET, CELL or LOOKUP always require their own evidence.
 settleFormula(target){
  const tx=this.#drawTransaction;
  if(!tx||typeof tx.id!=='string'||!tx.id.trim())fail('FORMULA_TRANSACTION_REQUIRED','公式抽取需要显式事务');
  try{return this.#get(target,true);}
  catch(error){tx.error??=error;throw error;}
 }
 #missingDraw(){this.#random.pending++;pendingDraw();}
 #formula(rec,tid,rid,key,settle){
  const formula=rec.formulas[key],tx=this.#drawTransaction;
  let note,cell,fresh,current,index=0;
  const dice=(site,sides)=>{
   if(!note){
    cell=JSON.stringify([tid,rid,key]);
    fresh=settle&&!tx.seals.has(cell);
    const signature=digest(formula);
    if(fresh)note={operation:tx.id,formula:signature,draws:[]};
    else{
     note=rec.metadata?.[key]?.formula_draw;
     if(note?.formula!==signature||typeof note.operation!=='string'||!Array.isArray(note.draws))return this.#missingDraw();
     const seal=digest([cell,note]),receipts=this.data.runtime.receipts;
     const receipt=own(receipts,note.operation)&&receipts[note.operation];
     current=tx&&tx.id===note.operation&&tx.seals.get(cell)===seal;
     if(!current&&!(receipt?.status==='COMMITTED'&&receipt.operation_id===note.operation&&
        Array.isArray(receipt.formula_draws)&&receipt.formula_draws.includes(seal)))return this.#missingDraw();
    }
   }
   if(fresh){
    const value=this.roll(sides);
    note.draws.push({site,sides,value});
    return value;
   }
   const draw=note.draws[index++];
   if(draw?.site!==site||draw.sides!==sides||!Number.isSafeInteger(draw?.value)||draw.value<1||draw.value>sides)return this.#missingDraw();
   this.#random.reused++;
   return draw.value;
  };
  const value=this.#expression(formula,{},this.data.schema[tid].sheet??tid,dice);
  if(fresh){
   rec.metadata??={};rec.metadata[key]??={};
   rec.metadata[key].formula_draw=note;
   tx.seals.set(cell,digest([cell,note]));
  }else if(note&&index!==note.draws.length)this.#missingDraw();
  if(current)tx.unverified?.delete(cell);
  return value;
 }
 get(target){return this.#get(target,false);}
 #get(target,settle){
  const [tid,rid,key,path]=this.resolve(target),rec=this.record(tid,rid),id=[tid,rid,key].join('/');let value;
  if(settle&&(path.length||!own(rec.formulas??{},key)))fail('FORMULA_TARGET','需要有效的公式字段');
  if(own(rec.formulas??{},key)){
   if(this.stack.includes(id))fail('FORMULA_CYCLE','公式循环依赖',{cycle:[...this.stack,id]});
   if(settle||!this.cache.has(id)){
    this.stack.push(id);
    try{
     const v=this.#formula(rec,tid,rid,key,settle);
     this.set([tid,rid,key,[]],v,'derived',true);
     this.cache.set(id,v);delete this.errors[id];
    }catch(e){
     const pending=e.code==='FORMULA_DRAW_REQUIRED';
     if(!pending||rec.states[key]!=='unknown'||rec.values[key]!==null)this.set([tid,rid,key,[]],null,pending?'unknown':'error',true);
     this.errors[id]=asError(e);throw e;
    }finally{this.stack.pop();}
   }
   value=this.cache.get(id);
  }
  else{const state=rec.states[key]??'unset';if(!['known','derived'].includes(state))fail('VALUE_UNAVAILABLE','引用字段当前不可用',{table:tid,record:rid,field:key,state});value=rec.values[key];}
  for(const p of path){if(value==null||!own(value,p))fail('NESTED_VALUE_MISSING','容器子字段不存在',{target,path});value=value[p];}return value;
 }
 set(target,value,state='known',allowFormula=false){const [tid,rid,key,path]=this.resolve(target,true),rec=this.record(tid,rid),spec=this.spec(tid,key),before={value:clone(rec.values[key]??null),state:rec.states[key]??'unset'};if((key==='row_uuid'||spec.alias_of)&&value!==rid)fail('IDENTITY_CHANGE','记录身份不可变');if(own(rec.formulas??{},key)&&!allowFormula)fail('DERIVED_WRITE','请更新公式输入而非计算结果');
  if(path.length){const root=clone(rec.values[key]);if(!root||typeof root!=='object')fail('NESTED_CONTAINER','需要已初始化的容器');let at=root;for(const p of path.slice(0,-1)){if(!own(at,p))fail('NESTED_VALUE_MISSING','容器路径不存在');at=at[p];}at[path.at(-1)]=value;value=root;}
  else if(['known','derived'].includes(state)){if(typeof value==='string'&&['NUMBER','INTEGER','DECIMAL','FLOAT','RATIO','INT'].includes(spec.type)){const m=/^[+-]?\d+(?:\.\d+)?\/([+-]?\d+(?:\.\d+)?)$/.exec(value.trim());if(m){rec.metadata??={};rec.metadata[key]??={};rec.metadata[key].gauge_max=Number(m[1]);}}
   const decoded=decode(value,spec);value=decoded[0];if(decoded[1]!=='known')state=decoded[1];}
  rec.values[key]=clone(value);rec.states[key]=state;this.timeline?.touch(tid,rid,key,spec.type);this.trackClockWrite?.(tid,rid);recordFieldHistory(this,tid,rid,key,before,{value:clone(value),state});this.cache.clear();this.errors={};return value;
 }
 removeRecord(tid,rid){const rec=this.record(tid,rid);for(const key of Object.keys(rec.values))if(key!=='row_uuid'&&!this.spec(tid,key).alias_of)this.set([tid,rid,key,[]],null,'cleared');delete this.data.tables[tid][rid];this.cache.clear();}
 delta(target,amount){const before=this.get(target);if(typeof before!=='number')fail('NUMBER_TYPE','数值增量需要数值字段');const after=decimal(before,amount);this.set(target,after);return {target:String(target),before,after,delta:amount};}
 expression(text,context={},sheet=''){
  const tx=this.#drawTransaction,drawn=tx?.drawn;
  try{return this.#expression(text,context,sheet,(_site,sides)=>tx?this.roll(sides):this.#missingDraw());}
  catch(error){if(tx&&tx.drawn!==drawn)tx.error??=error;throw error;}
 }
 #expression(text,context,sheet,dice){
  const matches=(v,c)=>{if(typeof c!=='string')return v===c;const m=/^(>=|<=|<>|>|<|=)(.*)$/.exec(c);if(!m)return String(v)===c;const rhs=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(m[2])?Number(m[2]):m[2];return evaluate('a'+m[1]+'b',{}, {a:v,b:rhs});};
  const sumifs=(vals,...pairs)=>{if(pairs.length%2||pairs.some((v,i)=>i%2===0&&v.length!==vals.length))fail('RANGE_SHAPE','条件范围长度不同');return vals.reduce((s,v,i)=>typeof v==='number'&&pairs.every((_,j)=>j%2||matches(pairs[j][i],pairs[j+1]))?decimal(s,v):s,0);};
  const where=(t,f,v,s)=>Object.keys(this.rows(t)).filter(id=>this.get(`${t}#${id}.${f}`)===v).reduce((a,id)=>decimal(a,s?this.get(`${t}#${id}.${s}`):1),0);
  const funcs={GET:t=>this.get(t),CELL:t=>this.get(t),RANGE:(a,b)=>{const m=/^(.*!)\$?([A-Z]+)\$?(\d+)$/i.exec(a),n=/!\$?([A-Z]+)\$?(\d+)$/i.exec(b);if(!m||!n)fail('COORDINATE','范围格式无效');const num=s=>[...s.toUpperCase()].reduce((v,c)=>v*26+c.charCodeAt(0)-64,0),col=x=>{let s='';while(x){x--;s=String.fromCharCode(65+x%26)+s;x=Math.floor(x/26);}return s;},out=[];for(let r=+m[3];r<=+n[2];r++)for(let c=num(m[2]);c<=num(n[1]);c++)out.push(this.get(m[1]+col(c)+r));return out;},LOOKUP:(t,id,f)=>this.get(`${t}#${this.find(t,String(id))}.${f}`),BAG_COUNT:(t,item)=>this.get(t)[item]??0,SUM_BAG_ATTR:(t,attr)=>Object.entries(this.get(t)).reduce((s,[item,q])=>decimal(s,this.get(`X_ITEM_SPECS#${this.find('X_ITEM_SPECS',item)}.${attr}`)*q),0),SUM_WHERE:where,COUNT_WHERE:(t,f,v)=>where(t,f,v),SUMIFS:sumifs,SUMIF:(r,c,v=r)=>sumifs(v,r,c),COUNTIFS:(...p)=>sumifs(Array(p[0].length).fill(1),...p),COUNTIF:(r,c)=>sumifs(Array(r.length).fill(1),r,c)};
  // IFERROR must not turn an absent observation into an accepted fallback.
  const pending=this.#random.pending;
  const positioned={DICE:(site,sides)=>{
   if(this.#random.pending!==pending)pendingDraw();
   return dice(site,sides);
  }};
  try{return evaluate(text,funcs,context,sheet,positioned);}
  finally{if(this.#random.pending!==pending)pendingDraw();}
 }
 roll(sides){
  if(this.#drawTransaction)this.#drawTransaction.attempted=true;
  const result=rollPython(this.data.runtime,sides);
  if(this.#drawTransaction)this.#drawTransaction.drawn++;
  return result;
 }
 recalculate(strict=true){
  this.cache.clear();this.errors={};
  const errors={};
  for(const [tid,rows]of Object.entries(this.data.tables))for(const [rid,rec]of Object.entries(rows))for(const key of Object.keys(rec.formulas??{})){
   try{this.get([tid,rid,key,[]]);}
   catch(e){
    if(strict&&e.code!=='FORMULA_DRAW_REQUIRED')throw e;
    errors[[tid,rid,key].join('/')]=asError(e);
   }
  }
  this.errors=errors;return clone(errors);
 }
 transaction(id,request,callback){if(this.inTransaction)return callback();const requestHash=digest(request),prior=this.data.runtime.receipts[id];if(prior){if(prior.request_sha256!==requestHash)fail('OPERATION_CONFLICT','同一操作ID的输入发生变化',{operation_id:id});return {status:'REPLAY',receipt:clone(prior)};}
  // Successful transactions never need a second mutable state tree. Keep the
  // rollback snapshot serialized and materialize it only on the failure path.
  const before=this.initialSnapshot??JSON.stringify(this.data);this.initialSnapshot=null;
  this.inTransaction=true;this.activeOperation=id;this.historyContext=clone(request?.source??request?.history??{});
  const tx=this.#drawTransaction={id,drawn:0,seals:new Map(),error:null};
  try{
   const result=callback();
   if(tx.error)throw tx.error;
   // A later edit in this same transaction may have removed the field,
   // changed its die or switched its branch. Do not commit orphan dice.
   if(tx.seals.size)tx.unverified=new Set(tx.seals.keys());
   this.recalculate();
   if(tx.unverified?.size)fail('FORMULA_DRAW_INVALIDATED','抽取依据在提交前已改变');
   const revision=this.data.runtime.revision+1;
   finalizeFieldHistory(this,revision);this.data.runtime.revision=revision;
   const receipt={status:'COMMITTED',operation_id:id,request_sha256:requestHash,revision,result,written_utc:new Date().toISOString()};
   if(tx.seals.size)receipt.formula_draws=[...tx.seals.values()];
   this.data.runtime.receipts[id]=receipt;
   const committed=clone(receipt);
   this.#random.drawn+=tx.drawn;
   return committed;
  }catch(e){
   if(tx.attempted||tx.error)this.#random.failed++;
   this.data=JSON.parse(before);this.cache.clear();this.stack=[];this.errors={};
   const failure={status:'FAILED',operation_id:id,request:clone(request),error:asError(e),recorded_utc:new Date().toISOString()};
   this.data.runtime.failures.push(failure);return failure;
  }finally{this.inTransaction=false;this.activeOperation=null;this.historyContext={};this.#drawTransaction=null;}
 }
 render(value,ctx){if(typeof value==='string')return value.replace(/\{([\w]+)\}/g,(_,k)=>own(ctx,k)?String(ctx[k]):fail('ARGUMENT_MISSING','动作参数缺失',{argument:k}));if(Array.isArray(value))return value.map(x=>this.render(x,ctx));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,this.render(v,ctx)]));return value;}
 bagChange(target,item,delta){const bag=clone(this.get(target));if(!bag||typeof bag!=='object'||Array.isArray(bag))fail('BAG_TYPE','目标不是物品容器');const after=decimal(bag[item]??0,delta);if(after<0)fail('INSUFFICIENT_ITEMS','物品数量不足',{target,item,available:bag[item]??0,requested:-delta});if(after===0)delete bag[item];else bag[item]=after;this.set(target,bag);return after;}
 effects(ops,ctx={}){if(typeof ops==='string'){if(ops.trim().startsWith('['))ops=JSON.parse(ops);else return ops.split(';').filter(s=>s.trim()).map(s=>this.micro(s.trim(),ctx));}if(!Array.isArray(ops))fail('EFFECT_TYPE','效果需要操作列表');const out=[];for(let op of ops){op=this.render(op,ctx);const kind=(op.op??'SET').toUpperCase(),t=op.target;
   if(kind==='ADD')out.push(this.delta(t,op.value));else if(kind==='SET'){this.set(t,op.value,op.state??'known');out.push(op);}else if(['BAG_ADD','BAG_REMOVE'].includes(kind)){this.bagChange(t,op.item,op.quantity*(kind==='BAG_ADD'?1:-1));out.push(op);}else if(kind==='TRANSFER'){this.bagChange(t,op.item,-op.quantity);this.bagChange(op.destination,op.item,op.quantity);out.push(op);}else if(kind==='ASSERT'){if(!this.expression(op.condition,ctx))fail('CONDITION','动作条件未满足');}else if(kind==='TAG'){this.tag(t,op.name,op.duration);out.push(op);}else if(kind==='EVENT'){this.data.runtime.events.push(op.value);out.push(op);}else if(kind==='ACTION')out.push(this.action(op.action,op.arguments??{},'nested'));else fail('EFFECT_OPERATOR','未知效果算子',{operator:kind});}return out;
 }
 action(name,args={},id=crypto.randomUUID()){name=name.toUpperCase();const definitions=Object.entries(this.rows('X_ACTIONS')).filter(([rid,r])=>[rid,r.values.name??'',r.values.handler??''].some(v=>String(v).toUpperCase()===name)).map(([,r])=>r.values);if(definitions.length>1)fail('ACTION_DUPLICATE','多个动作定义同名');const d=definitions[0]??{},ctx={...Object.fromEntries(Object.entries(d).filter(([,v])=>v!=null)),...clone(args),action:name},handler=String(d.handler??name).toUpperCase();return this.transaction(id,{action:name,arguments:args},()=>{if(d.enabled===false)fail('ACTION_DISABLED','动作已停用');if(!this.operators[handler])fail('ACTION_OPERATOR','动作执行器未注册',{handler});if(ctx.condition&&!this.expression(ctx.condition,ctx))fail('CONDITION','动作条件未满足');const result=this.operators[handler](ctx);if(ctx.duration_minutes){if(ctx.duration_minutes<0)fail('ACTION_DURATION','动作时长不得为负');this.tick(ctx.duration_minutes);}return result;});}
 clock(){const rows=this.rows('X_WORLD_CLOCKS');let selected=this.data.runtime.calendar_record_id;if(selected==null&&Object.keys(rows).length===1)this.data.runtime.calendar_record_id=selected=Object.keys(rows)[0];return new WorldClock(selected?worldClockConfiguration(this.data,selected):this.data.runtime.calendar);}
 tag(target,name,duration){const tags=clone(this.get(target));if(!Array.isArray(tags))fail('TAGS_TYPE','状态目标必须为列表');const t={name};if(duration!=null){const c=this.clock();t.expires_at=c.ordinal()+c.duration(duration);}this.set(target,[...tags.filter(x=>x.name!==name),t]);}
 tick(delta){return advanceWorld(this,delta);}
 micro(raw,context={}){
  let line=raw.trim(),ctx={...context};const ev=/\|\s*(P\d+(?:\.\.P?\d+)?)\s*$/i.exec(line);if(ev)ctx.evidence=ev[1];line=line.replace(/^(@[A-Za-z_]+\+?)\s*[:：]\s*/,'$1:').replace(/\s*\|\s*(?:P\d+(?:\.\.P?\d+)?|P_AUTO|UI\w*|reroll\w*|auto)\s*$/i,'');if(!line||/^(#|\/\/)/.test(line))return null;
  if(/^@ROW\+:/i.test(line)){const p=JSON.parse(line.slice(line.indexOf(':')+1));for(const k of Object.keys(p.values??{})){const s=this.spec(p.table_id,k);if(s.read_only&&!s.alias_of)fail('DERIVED_WRITE','模型不能填写程序所有字段',{field:k});}return {table_id:p.table_id,record_id:this.newRecord(p.table_id,p.values,p.record_id)};}
  if(/^@FIELD\+:/i.test(line)){const {table_id,...spec}=JSON.parse(line.slice(line.indexOf(':')+1));return this.declareField(table_id,spec);}
  if(/^@ACT:/i.test(line)){const text=line.slice(line.indexOf(':')+1).trim();if(text.startsWith('{')){const p=JSON.parse(text);return this.action(p.action,p.arguments,'micro:'+digest(p));}const m=/^([A-Za-z_]+)\((.*)\)$/.exec(text);if(!m)fail('ACTION_SYNTAX','动作格式错误');let name=m[1].toUpperCase();const args=m[2].split(/,(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)/).map(s=>s.trim().replace(/^"|"$/g,'')),a={actor:args[0]};if(['USE','CRAFT','BUY','SELL'].includes(name)){const it=/^(.+?)(?:[×*](\d+(?:\.\d+)?))?$/.exec(args[1]??'');if(!it)fail('ACTION_ARGUMENTS','动作缺少物品');Object.assign(a,{item:it[1],quantity:Number(it[2]??1)});}else if(name.startsWith('QUEST_'))a.quest=args[1];else if(name==='BUILD_UPGRADE')a.facility=args[1];else if(['ASSIGN_WORKER','ASSIGN'].includes(name)){name='ASSIGN_WORKER';Object.assign(a,{worker:args[0],facility:args[1],role:args[2]??''});}else fail('ACTION_ARGUMENTS','自定义动作请使用JSON参数');return this.action(name,a,'micro:'+digest(line));}
  if(/^@TIME:/i.test(line)){const m=/^@TIME:\s*tick\(([^)]+)\)$/i.exec(line);if(!m)fail('TIME_SYNTAX','请使用@TIME: tick(+1h)');return this.tick(m[1]);}
  for(const kind of ['EVENTS','ANCHORS','PACTS'])if(line.toUpperCase().startsWith('@'+kind+'+:'))return appendBusiness(this,kind,line.slice(kind.length+3).trim(),ctx);
  if(/^@PREF:/i.test(line))return preference(this,line.slice(6).trim(),ctx);
  let sep=line.search(/[:：]/);if(sep<0){const fill=/^([^|]+)\|([^|]+)(?:\|.*)?$/.exec(line);if(fill){line=fill[1]+': ='+fill[2];sep=line.indexOf(':');}else fail('MICRO_SYNTAX','缺少目标分隔符',{line});}
  const target=this.render(line.slice(0,sep).trim(),ctx),op=line.slice(sep+1).trim(),[tid,,key]=this.resolve(target,true),spec=this.spec(tid,key);if(spec.read_only&&!spec.alias_of)fail('DERIVED_WRITE','请更新注册输入字段',{target});const num=/^([+\-*/])\s*([+-]?\d+(?:\.\d+)?)$/.exec(op);
  if(num){const n=Number(num[2]);if(['+','-'].includes(num[1]))return this.delta(target,num[1]==='+'?n:-n);const old=this.get(target);if(typeof old!=='number'||num[1]==='/'&&n===0)fail('NUMBER_TYPE','乘除需要有效数字');this.set(target,num[1]==='*'?decimal(old,n,'*'):old/n);return {target,value:this.get(target)};}
  if(op.startsWith('->')){this.set(target,op.slice(2).trim());return {target,value:this.get(target)};}
  if(/^[+\->~]\[/.test(op)){const chunks=[...op.matchAll(/([+\->~])\[([^\]]+)\]/g)];if(chunks.map(m=>m[0]).join('').replace(/\s/g,'')!==op.replace(/\s/g,''))fail('MICRO_SYNTAX','容器操作含未解析部分',{op});for(const [,symbol,body]of chunks){if(symbol==='>'){const at=body.lastIndexOf('@');if(at<0)fail('TRANSFER_SYNTAX','转移缺少目标');for(const [item,q]of Object.entries(decode(body.slice(0,at).trim(),{type:'BAG'})[0])){this.bagChange(target,item,-q);this.bagChange(body.slice(at+1).trim(),item,q);}}else if(Array.isArray(this.get(target))){let name=body;if(symbol==='~'){const parts=body.split('->');if(parts.length!==2)fail('TAG_REPLACE','状态替换格式错误');this.set(target,this.get(target).filter(x=>x.name!==parts[0]));name=parts[1];}if(symbol==='-')this.set(target,this.get(target).filter(x=>x.name!==name.replace(/\([^)]*\)$/,'')));else{const m=/^(.+?)\((\d+(?:\.\d+)?[dhmt])\)$/.exec(name);this.tag(target,m?m[1]:name,m?.[2]);}}else{if(symbol==='~')fail('BAG_OPERATOR','物品容器不支持状态替换');for(const [item,q]of Object.entries(decode(body,{type:'BAG'})[0]))this.bagChange(target,item,q*(symbol==='+'?1:-1));}}return {target,value:this.get(target)};}
  let value=op.replace(/^=/,'').trim();if(this.resolve(target,true)[3].length)try{value=JSON.parse(value);}catch{}const written=this.set(target,value);return {target,value:written};
 }
 mechanicalPayload(){
  const p={tables:{},child_tables:{},parameters:{},derivations:this.data.definition_meta?.derivations??[],source_manifests:[],parameter_bindings:[]},metadata=new Map(Object.values(this.rows('X_RECORD_META')).map(r=>[r.values.table_id+'#'+r.values.record_id,r.values])),active=new Map();
  const activeChild=(tid,rid,r,trail=new Set())=>{
   const key=tid+'#'+rid;if(active.has(key))return active.get(key);if(trail.has(key))fail('OWNER_CYCLE','子表归属循环',{table:tid,record:rid});
   const {owner_table:owner,owner_row_uuid:ownerId,owner_field:field}=r.values,parent=this.rows(owner)[ownerId];if(!parent)return true;
   const next=new Set(trail);next.add(key);
   if(owner?.startsWith('M_')&&!activeChild(owner,ownerId,parent,next)){active.set(key,false);return false;}
   const spec=this.data.schema[owner]?.fields.find(f=>f.key===field);let enabled=true;
   // Explicit parent references select the live children. Historical rows stay
   // in canonical storage; a legacy import without any parent cell still uses
   // its original owner-based children.
   if(spec?.type==='CHILD_REF'&&spec.ref===tid&&(own(parent.values,field)||own(parent.states,field))){
    const value=parent.values[field],state=parent.states[field]??(value==null?'unset':'known'),selected=(Array.isArray(value)?value:[value]).filter(Boolean);
   // A condition parent stores the first node as a group anchor, not as an
   // exclusive single-child selection. Every row in that registered group is
   // required by evaluateConditionGroup(); ordinary CHILD_REF lists stay exact.
   enabled=['known','derived'].includes(state)&&(tid==='M_CONDITIONS'?selected.some(id=>this.rows(tid)[id]?.values.group_key===r.values.group_key):selected.includes(rid));
   }
   active.set(key,enabled);return enabled;
  };
  for(const [tid,rows]of Object.entries(this.data.tables)){
   if(!/^[TM]_/.test(tid))continue;const child=tid.startsWith('M_'),target=child?p.child_tables:p.tables;
   target[tid]=Object.entries(rows).filter(([rid,r])=>!child||activeChild(tid,rid,r)).map(([rid,r])=>{const common=Object.fromEntries(Object.entries(metadata.get(tid+'#'+rid)??{}).filter(([k])=>!['row_uuid','table_id','record_id'].includes(k))),values={...common,...clone(r.values)},states={...Object.fromEntries(Object.keys(common).map(k=>[k,'known'])),...r.states};return child?{...values,__value_states:states}:{row_uuid:rid,values,value_states:states,record_state:'active',cell_metadata:clone(r.metadata??{})};});
  }
  for(const s of Object.values(this.data.runtime.sources))p.source_manifests.push({entry_id:s.entry_id,revision:s.revision,expected_chunks:s.fragments.length,first_chunk_index:1,sha256:s.body_sha256,byte_length:new TextEncoder().encode(s.body_raw).length,encoding:'UTF-8',newline_normalization:false});return p;
 }
}
