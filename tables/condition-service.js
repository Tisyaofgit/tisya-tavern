import {conditionCells,conditionForm,compileConditionForm} from './condition-form.js';
import {check} from './schema.js';
import {Runtime} from '../engine/runtime.mjs';
import {readerAccess,readerAuxiliary,readerFieldAllowed} from '../engine/archive-reader.mjs';
import {createRecordSource} from '../engine/record-source.mjs';
import {matrixRecordVisible,matrixFieldVisible} from '../engine/prompt-boundary.mjs';
import {normalizeTables,evaluateConditionGroup,MechanicalError} from '../engine/mechanical_runtime.mjs';
import {digest as matrixDigest,stableId} from '../engine/common.mjs';
import {captureMessages,chatKey,NS} from '../engine/controller.mjs';
import {CONDITION_PROVIDER,planConditionResult} from './condition-runtime.js';
import {normalizeMediaCondition} from './media-condition.mjs';
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
export function createConditionService({database,getContext,draw=random}){
 check(database,'条件服务必须接入 Matrix 数据库');
 return databaseConditions({database,getContext,draw});
}

// Source routes own gate definitions; the ordinary form commit owns receipts.
// This adapter never initializes or writes an origin/session book.
function databaseConditions({database,getContext,draw}){
 check(typeof database.read==='function'&&typeof database.commitGate==='function','条件服务缺少统一表单读取或受控机会提交接口');
 check(typeof getContext==='function','条件服务缺少当前聊天来源');
 let queue=Promise.resolve();
 const serial=fn=>{const work=queue.then(fn);queue=work.catch(()=>{});return work;};
 const requireMessages=context=>check((context.chat??[]).every(m=>m.extra?.[NS]?.uid),'聊天消息尚未登记，先完成本轮表单准备');
 const chatStamp=()=>{const context=getContext();requireMessages(context);return matrixDigest(captureMessages(context));};
 const rowValues=(state,table,id)=>state.tables?.[table]?.[id]?.values;
 const metadata=(state,table,id,index)=>index?index.get(table+'#'+id)??{}:Object.values(state.tables?.X_RECORD_META??{}).find(r=>r.values.table_id===table&&r.values.record_id===id)?.values??{};
 const scopeAllowed=(state,table,id,index)=>{
  const m=metadata(state,table,id,index),scope=state.runtime?.scope??{},v=rowValues(state,table,id)??{};
  if(scope.world_ref&&(table==='T_STATIC_WORLDS'&&id!==scope.world_ref||[v.world_ref,v.scope_world_id].some(x=>x&&!['GLOBAL',scope.world_ref].includes(x))))return false;
  return !['废弃','归档'].includes(m.record_status)&&[['world_ref','scope_world_id'],['session_ref','scope_session_id'],['branch_ref','scope_branch_id']].every(([s,k])=>!m[k]||m[k]==='GLOBAL'||!scope[s]||scope[s]===m[k]);
 };
 const policyOf=row=>{
  const policy={chance:row.condition_chance??100,cooldown:row.condition_cooldown_turns??0,limit:row.condition_limit??null,start:row.condition_start_turn??0,end:row.condition_end_turn??null};
  check(Number.isFinite(policy.chance)&&policy.chance>=0&&policy.chance<=100,'概率须为0—100');
  for(const key of ['cooldown','start'])check(Number.isSafeInteger(policy[key])&&policy[key]>=0,'回合参数须为非负整数');
  for(const key of ['limit','end'])check(policy[key]===null||Number.isSafeInteger(policy[key])&&policy[key]>=0,'次数/期限须为非负整数');
  check(policy.end===null||policy.end>=policy.start,'结束回合早于开始');return policy;
 };
 async function current(){
  const key=chatKey(getContext()),stamp=chatStamp(),db=await database.read();
  check(db?.state&&db.contextKey===key&&key===chatKey(getContext())&&stamp===chatStamp(),'条件表单来源未准备或聊天已变化');
  return {db,key,stamp};
 }
 function conditionGroups(db,ownerTable,ownerId,fields){
  const state=db.state,groups=[],refs=[];
  for(const field of fields){
   const owner=rowValues(state,ownerTable,ownerId),ref=owner?.[field];if(ref==null||ref==='')continue;
   check(typeof ref==='string','条件须引用唯一的标准条件组');
   const first=rowValues(state,'M_CONDITIONS',ref);check(first,'条件节点引用已不存在');
   check(first.owner_table===ownerTable&&first.owner_row_uuid===ownerId&&first.owner_field===field,'条件组归属与来源记录不一致');
   const nodes=Object.values(state.tables?.M_CONDITIONS??{}).map(r=>r.values).filter(n=>n.owner_table===ownerTable&&n.owner_row_uuid===ownerId&&n.owner_field===field&&n.group_key===first.group_key);
   check(nodes.length>0&&nodes.length<=128,'条件组为空或超出128项');
   for(const node of nodes)for(const key of ['lhs_ref',...(node.rhs_kind==='reference'?['rhs_ref']:[])])if(node[key]){
    check(typeof node[key]==='string','条件格位须为标准引用ID');
    const reference=rowValues(state,'M_FIELD_REFERENCES',node[key]);check(reference,'条件格位引用不存在');refs.push(reference);
   }
   groups.push({field,first,nodes});
  }
  return {groups,refs};
 }
 function definition(db,id,projection){
  const state=db.state,route=rowValues(state,'T_SYS_SOURCE_ROUTES',id);
  check(route?.activation_condition,'条件规则尚未登记到当前规范表单；旧规则需先按稳定格位迁移');
  check(scopeAllowed(state,'T_SYS_SOURCE_ROUTES',id,projection?.meta),'条件来源不属于当前生效作用域');
  const {groups,refs}=conditionGroups(db,'T_SYS_SOURCE_ROUTES',id,['activation_condition','expiry_condition']);
  const record=state.tables.T_SYS_SOURCE_ROUTES[id];for(const key of ['activation_condition','expiry_condition','condition_chance','condition_cooldown_turns','condition_limit','condition_start_turn','condition_end_turn'])if(route[key]!=null||record.states?.[key]==='unknown')check(['known','derived'].includes(record.states?.[key]),'条件定义字段尚未确认：'+key);
  const policy=policyOf(route);
  projection?.select(groups);
  if(projection?.panel)return {id,name:route.source_name||id,groups,refs};
  const acl=Object.values(state.tables?.M_ACCESS_RULES??{}).map(r=>r.values).filter(a=>a.owner_table==='T_SYS_SOURCE_ROUTES'&&a.owner_row_uuid===id||refs.some(ref=>a.owner_table===ref.target_table&&a.owner_row_uuid===ref.target_row_uuid));
  const fieldDefinitions=refs.map(ref=>({table:ref.target_table,field:state.schema?.[ref.target_table]?.fields.find(f=>f.key===ref.target_field)??null}));
  const revision=parseInt(matrixDigest({route,groups,refs,acl,fieldDefinitions}).slice(0,12),16)+1;
  return {id,name:route.source_name||id,revision,mode:'gate',policy,route,groups,refs,acl};
 }
 // The atlas selects routes while a Matrix CHILD_REF points at an activation
 // node. Both identify the same live route, never an independent predicate.
 function mediaDefinition(state,ref){
  const table='T_SYS_SOURCE_ROUTES',field='activation_condition';
  check(typeof ref==='string'&&ref,'条件媒体没有规范条件引用');
  const route=rowValues(state,table,ref),node=rowValues(state,'M_CONDITIONS',ref);
  check(!(route&&node),'媒体条件引用有歧义');
  const id=route?ref:node?.owner_row_uuid,owner=route??rowValues(state,table,id);
  const first=rowValues(state,'M_CONDITIONS',owner?.[field]);
  check(id&&first?.owner_table===table&&first.owner_row_uuid===id&&first.owner_field===field&&first.group_key,'媒体条件缺少有效的激活组');
  if(node)check(node.owner_table===table&&node.owner_field===field&&node.group_key===first.group_key,'媒体条件节点不属于当前激活组');
  return id;
 }
 function publicSource(state,table,id,field='',index){
  const row=state.tables?.[table]?.[id],schema=state.schema?.[table],m=metadata(state,table,id,index);
  if(!row||!scopeAllowed(state,table,id,index)||table==='T_CHAR_SECRETS'||['D','E','Access D','Access E'].includes(row.values.lock_level)||schema?.fields.find(f=>f.key===field)?.lock_level)return false;
  const rules=Object.values(state.tables?.M_ACCESS_RULES??{}).map(r=>r.values).filter(r=>r.owner_table===table&&r.owner_row_uuid===id&&(!r.owner_field||r.owner_field===field||r.row_uuid===m.default_disclosure)&&['read','disclose'].includes(r.permission));
  if(m.default_disclosure&&!rules.some(r=>r.row_uuid===m.default_disclosure))throw Error('条件依赖的读取权限引用不完整');
  if(!rules.length)return true;
  // Public gate outcomes must not expose an author/character-only fact.
  const publicRules=rules.filter(r=>r.audience_kind==='public');
  if(publicRules.some(r=>r.decision==='conditional'))throw Error('条件依赖的动态披露权限尚未完成绑定，未放行');
  return publicRules.some(r=>r.decision==='allow'&&r.value_state==='known')&&!publicRules.some(r=>r.decision==='deny'||r.value_state!=='known');
 }
 function evaluate(db,rule,prepared={}){
  const owner=rule.owner??{table:'T_SYS_SOURCE_ROUTES',id:rule.id,field:'activation_condition'};
  if(!publicSource(db.state,owner.table,owner.id,owner.field,prepared.meta)||rule.refs.some(ref=>!publicSource(db.state,ref.target_table,ref.target_row_uuid,ref.target_field??'',prepared.meta)))return {status:'private',changes:[],basis:[]};
  const engine=()=>prepared.engine??=prepared.createEngine?.()??new Runtime(db.state);
  // Resolve only this rule's formula-backed inputs through their existing owner.
  for(const ref of rule.refs)if(ref.reference_kind==='cell'&&ref.resolution_status==='resolved'){
   const r=db.state.tables[ref.target_table]?.[ref.target_row_uuid];
   if(r&&Object.hasOwn(r.formulas??{},ref.target_field))try{
    const value=engine().get([ref.target_table,ref.target_row_uuid,ref.target_field,[]]);
    if(prepared.derived)prepared.derived(ref,value);else prepared.tables=null;
   }catch(error){if(error.code==='VALUE_UNAVAILABLE'||prepared.derived&&error.code==='FORMULA_DRAW_REQUIRED')return {status:'unknown',changes:[],basis:[]};throw error;}
  }
  const tables=prepared.tables??=normalizeTables(engine().mechanicalPayload());
  for(const ref of rule.refs){const r=tables[ref.target_table]?.find(r=>r.row_uuid===ref.target_row_uuid);if(r?.__value_states?.[ref.target_field]==='derived')r.__value_states[ref.target_field]='known';}
  const evaluateGroup=group=>{
   try{return evaluateConditionGroup(tables,group.first,group.first.group_key).passed;}
   catch(error){if(error instanceof MechanicalError&&['VALUE_STATE','MISSING_FIELD','MISSING_INPUT'].includes(error.code))return null;throw error;}
  };
  const active=evaluateGroup(rule.groups.find(g=>g.field==='activation_condition')),expiry=rule.groups.find(g=>g.field==='expiry_condition'),expired=expiry?evaluateGroup(expiry):false;
  const status=active===false||expired===true?'unmatched':active===null||expired===null?'unknown':'ready';
  return {status,changes:[],basis:rule.refs.map(r=>({table:r.target_table,id:r.target_row_uuid,field:r.target_field}))};
 }
 const receipts=state=>Object.values(state.runtime?.receipts??{}).flatMap(r=>r.result?.source?.kind==='worldbook-condition'?r.result.source.receipts??[]:[]);
 async function describeConditionRules(){
  const {db}=await current(),out=[],prepared={};
  for(const [id,row]of Object.entries(db.state.tables?.T_SYS_SOURCE_ROUTES??{}))if(row.values.activation_condition){
   try{const rule=definition(db,id);evaluate(db,rule,prepared);out.push({id,name:rule.name,revision:rule.revision,provider:CONDITION_PROVIDER,valid:true});}
   catch(error){out.push({id,name:row.values.source_name||id,provider:CONDITION_PROVIDER,valid:false,diagnostic:error.message});}
  }
  return out;
 }
 async function evaluateConditionEntries({requestId,entryRefs,trigger='normal',dryRun=true,signal}={}){
  const permit=dryRun?null:database.captureGate?.();
  return serial(async()=>{
  check(typeof requestId==='string'&&requestId&&Array.isArray(entryRefs)&&entryRefs.length<=512,'世界书条件请求无效');
  const {db,key,stamp}=await current(),guard=()=>{signal?.throwIfAborted();check(key===chatKey(getContext())&&stamp===chatStamp(),'世界书条件来源已变化');};guard();
  const opportunity='prompt:'+matrixDigest([stamp,trigger]),turn=(db.state.runtime?.turn_order??[]).length,history=receipts(db.state),seen=new Set(),prepared={};
  // Validate the entire batch before consuming chance or writing a receipt.
  const plans=entryRefs.map(ref=>{
   const address=JSON.stringify([ref.bookRef,String(ref.uid)]),lane=JSON.stringify([ref.ruleRef,ref.bookRef,String(ref.uid)]);check(!seen.has(address),'同一世界书条目重复');seen.add(address);
   const rule=definition(db,ref.ruleRef);check(ref.provider===CONDITION_PROVIDER&&ref.ruleVersion===rule.revision,'世界书条件规则提供者或版本不符');
   const chance=ref.chance??rule.policy.chance;check(Number.isFinite(chance)&&chance>=0&&chance<=100,'世界书概率无效');
   const prior=history.filter(r=>r.lane===lane),old=prior.find(r=>r.opportunity===opportunity);if(old)check(old.chance===chance,'同一机会的概率配置已改变，未重新抽签');
   const evaluation=evaluate(db,rule,prepared),withChance={...rule,policy:{...rule.policy,chance}},options={opportunity,turn,receipts:prior};
   return {ref,lane,rule:withChance,evaluation,options,plan:planConditionResult(withChance,evaluation,options)};
  });
  const recorded=[];
  for(const row of plans)if(row.plan.status==='eligible'&&!dryRun){row.plan=planConditionResult(row.rule,row.evaluation,{...row.options,draw:draw()});const receipt={...row.plan,lane:row.lane};delete receipt.changes;delete receipt.basis;recorded.push(receipt);}
  guard();let final=db;
  if(recorded.length){
   const source={kind:'worldbook-condition',opportunity,turn,receipts:recorded};
   final=await database.commitGate({operationId:'worldbook-condition:'+matrixDigest([opportunity,recorded.map(r=>r.lane)]),expectedRevision:db.revision,contextKey:key,changes:[],source},permit,guard);
   check(final?.contextKey===key&&final.receipt?.result?.source?.kind==='worldbook-condition','条件机会写入尚未获得完整回执');guard();
  }
  const stateHash=matrixDigest(final.state),revision=final.revision;
  return {requestId,contextRevision:matrixDigest([key,revision,stateHash,stamp]),results:plans.map(({ref,plan})=>({bookRef:ref.bookRef,uid:ref.uid,ruleRef:ref.ruleRef,ruleVersion:ref.ruleVersion,state:plan.matched?'matched':plan.status==='unknown'?'unknown':'not_matched',reasonCode:plan.status})),
   async assertCurrent(){guard();const now=await database.read();guard();check(now?.contextKey===key&&now.revision===revision&&matrixDigest(now.state)===stateHash,'条件扫描后规范表单已变化，已停止发送');}};
 });}
 async function listConditionRules(){
  const {db}=await current(),rules=[];
  for(const [id,row]of Object.entries(db.state.tables.T_SYS_SOURCE_ROUTES??{}))if(row.values.activation_condition&&scopeAllowed(db.state,'T_SYS_SOURCE_ROUTES',id)){
   try{rules.push(conditionForm(definition(db,id),db.state));}catch(error){rules.push({id,name:row.values.source_name||id,editable:false,diagnostic:error.message});}
  }
  return {format:'tisya.condition-form/1',revision:db.revision,contextKey:db.contextKey,rules,cells:conditionCells(db.state,(t,r,f)=>publicSource(db.state,t,r,f))};
 }
 async function saveConditionRule(input,expected,contextKey){return serial(async()=>{
  check(typeof database.commit==='function','条件编辑未接入规范表单提交');
  const {db,key,stamp}=await current();check(db.revision===expected&&key===contextKey,'表单或当前会话已变化，请重新载入');
  const old=input.id?conditionForm(definition(db,input.id),db.state):null;
  check(!old||input.revision===old.revision,'条件版本已改变，请重新载入');
  check(!Object.entries(db.state.tables.T_SYS_SOURCE_ROUTES??{}).some(([id,r])=>id!==input.id&&r.values.source_name===input.name?.trim()&&scopeAllowed(db.state,'T_SYS_SOURCE_ROUTES',id)),'条件名称重复');
  const compiled=compileConditionForm(db.state,input,conditionCells(db.state,(t,r,f)=>publicSource(db.state,t,r,f)),old);policyOf(compiled.route);
  if(!old){const scope=db.state.runtime?.scope??{};compiled.changes.push({tableId:'X_RECORD_META',recordId:stableId('T_SYS_SOURCE_ROUTES#'+compiled.id),values:{table_id:'T_SYS_SOURCE_ROUTES',record_id:compiled.id,record_revision:1,record_status:'生效',default_source_status:'用户确认',...(scope.world_ref?{scope_world_id:scope.world_ref}:{}),...(scope.session_ref?{scope_session_id:scope.session_ref}:{}),...(scope.branch_ref?{scope_branch_id:scope.branch_ref}:{})}});}
  const result=await database.commit({operationId:'condition-edit:'+crypto.randomUUID(),expectedRevision:db.revision,contextKey:key,changes:compiled.changes,source:{kind:'condition-form'}},{assertCurrent:()=>check(key===chatKey(getContext())&&stamp===chatStamp(),'条件编辑来源已变化')});
  return conditionForm(definition(result,compiled.id),result.state);
 });}
 async function evaluateMediaConditions({recordIds=[]}={}){
  check(Array.isArray(recordIds)&&recordIds.length<=512&&new Set(recordIds).size===recordIds.length&&recordIds.every(id=>typeof id==='string'&&id),'媒体条件请求无效');
  const key=chatKey(getContext()),db=await database.read();check(db?.state&&db.contextKey===key&&key===chatKey(getContext()),'媒体条件来源不属于当前聊天');
  const table='T_SYS_MEDIA_ASSETS',routes=new Set(),access=recordIds.length?readerAccess(db):null;
  const field=db.state.schema?.[table]?.fields?.find(f=>f.key==='trigger_condition');
  const requests=recordIds.map(recordId=>{
   const media=db.state.tables?.[table]?.[recordId],blocked=reasonCode=>({recordId,state:'not_matched',reasonCode});
   if(!media||!scopeAllowed(db.state,table,recordId,access.meta))return blocked('out_of_scope');
   try{
    const visible=access.filter(table,recordId,media);
    if(!visible||field?.lock_level||Object.hasOwn(media.values,'trigger_condition')&&!Object.hasOwn(visible.values,'trigger_condition'))return blocked('private');
    if(!visible.values.trigger_condition)return blocked('missing_condition');
    if(!['known','derived'].includes(media.states?.trigger_condition??'known'))return blocked('invalid_condition');
    const route=mediaDefinition(db.state,visible.values.trigger_condition);
    if(!scopeAllowed(db.state,'T_SYS_SOURCE_ROUTES',route,access.meta))return blocked('out_of_scope');
    routes.add(route);return {recordId,route};
   }catch{return blocked('invalid_condition');}
  });
  const decisions=projectConditions(db,[...routes]);
  const results=requests.map(request=>{
   if(!request.route)return request;
   const {recordId,route}=request,decision=decisions.get(route);
   if(!decision)return {recordId,state:'not_matched',reasonCode:'private'};
   const {matched,revision}=decision;
   return {recordId,state:matched===true?'matched':matched===null?'unknown':'not_matched',reasonCode:matched===true?'ready':matched===null?'unknown':'unmatched',conditionRevision:revision};
  });
  check(key===chatKey(getContext()),'媒体条件求值期间聊天已变化');return {contextKey:key,revision:db.revision,results};
 }
 function compileMediaCondition(state,input){
  check(!Object.entries(state.tables.T_SYS_SOURCE_ROUTES??{}).some(([id,row])=>row.values.source_name===input.name?.trim()&&scopeAllowed(state,'T_SYS_SOURCE_ROUTES',id)), '条件名称重复');
  const cells=conditionCells(state,(t,r,f)=>publicSource(state,t,r,f)),compiled=compileConditionForm(state,normalizeMediaCondition(input,cells),cells);policyOf(compiled.route);return compiled;
 }
 const referenceStats={batches:0,references:0,rejected:0,code:null};
 const referenceReport=()=>({...referenceStats});
 function reportTagCandidates(candidates,skipped){
  if(![candidates,skipped].every(n=>Number.isSafeInteger(n)&&n>=0))return;
  referenceStats.tagCandidates=(referenceStats.tagCandidates??0)+candidates;
  referenceStats.tagSkipped=(referenceStats.tagSkipped??0)+skipped;
 }
 function validateReferences(refs){
  check(Array.isArray(refs)&&refs.length<=512&&new Set(refs).size===refs.length&&refs.every(id=>typeof id==='string'&&id),'条件引用请求无效');
 }
 // The owner pins a single Matrix view and checks its lifetime across awaits.
 // Projection is synchronous so no other read, opportunity or receipt can intervene.
 function projectConditionReferences({conditionRefs=[]},db){
  let code='CONDITION_REFERENCE_INVALID';
  try{
   validateReferences(conditionRefs);
   code='CONDITION_SOURCE_STALE';
   const context=getContext(),key=chatKey(context);
   check(key&&db?.state&&db.contextKey===key&&Number.isSafeInteger(db.revision)&&db.revision>=0,'条件表单来源未准备或聊天已变化');
   requireMessages(context);
   code='CONDITION_PROJECTION_FAILED';
   const decisions=projectConditions(db,conditionRefs);
   const results=Object.fromEntries(conditionRefs.map(id=>{
    const matched=decisions.get(id)?.matched;
    return [id,matched===true?'matched':matched===null?'unknown':'not_matched'];
   }));
   referenceStats.batches++;referenceStats.references+=conditionRefs.length;referenceStats.code='CONDITION_PROJECTION_OK';
   return {contextKey:key,revision:db.revision,results};
  }catch(error){referenceStats.rejected++;referenceStats.code=code;throw error;}
 }
 async function evaluateConditionReferences({conditionRefs=[]}={}){
  validateReferences(conditionRefs);
  const {db}=await current();
  return projectConditionReferences({conditionRefs},db);
 }
 // Read-only conditions borrow the caller's snapshot. Neither listing nor testing
 // a gate consumes a worldbook opportunity, even for a probabilistic route.
 function projectConditions(db,refs){
  const panel=refs===undefined,out=panel?[]:new Map(),state=db?.state;
  const route='T_SYS_SOURCE_ROUTES',nodes='M_CONDITIONS',links='M_FIELD_REFERENCES';
  const routes=state?.tables?.[route];
  if(!routes||!panel&&(!Array.isArray(refs)||!refs.length))return out;
  const access=readerAccess(db),{scope,meta}=access,reader=createRecordSource(db,{access});
  const ids=new Map(Object.entries(state.tables[nodes]??{}).map(([key,r])=>[r?.values,key]));
  const prepared={tables:Object.create(null),meta,panel,select},cells=new Map(),rules=[];
  function visible(table,id,key){
   const row=state.tables[table]?.[id],schema=state.schema?.[table];
   if(!row?.values||!Array.isArray(schema?.fields)||!scopeAllowed(state,table,id,meta))return false;
   const view=access.filter(table,id,row);
   if(!view||!matrixRecordVisible(state,table,id,scope,meta))return false;
   if(key===undefined)return Object.keys(row.values).every(k=>Object.hasOwn(view.values,k))&&
    !schema.fields.some(f=>f.lock_level&&Object.hasOwn(row.values,f.key));
   const field=schema.fields.find(f=>f.key===key);
   if(!field||!readerFieldAllowed(key,field.ref)||!matrixFieldVisible(field,view,scope,table,state,id))return false;
   const formula=Object.hasOwn(row.formulas??{},key);
   if(!Object.hasOwn(view.values,key)&&(Object.hasOwn(row.values,key)||!formula&&!Object.hasOwn(row.states??{},key)))return false;
   if(table==='X_WORLD_CLOCKS'||readerAuxiliary(table))return true;
   // The reader decides disclosure (including unrevealed clues). Compare
   // original typed values below, never the rendered label or unit.
   if(!reader.resolve({table,recordId:id,subject:'record'}).length)return false;
   return !['known','derived'].includes(row.states?.[key])&&(!formula||table!=='T_DYN_CLUES')||reader.cell(table,id,key)!==null;
  }
  // Feed only the selected groups and their scalar cells to the same
  // mechanical evaluator. A normal panel read never clones the workspace.
  function cell(table,id){
   const address=JSON.stringify([table,id]);
   if(!cells.has(address)){
    const row={row_uuid:id,__value_states:{}};
    cells.set(address,row);(prepared.tables[table]??=[]).push(row);
   }
   return cells.get(address);
  }
  prepared.derived=(ref,value)=>{
   const row=cell(ref.target_table,ref.target_row_uuid);
   row[ref.target_field]=value;row.__value_states[ref.target_field]='derived';
  };
  prepared.createEngine=()=>{
   // Formula reads, including nested GETs, are subject to the same grants.
   const engine=new Runtime(state),get=engine.get.bind(engine);
   engine.get=target=>{
    const path=engine.resolve(target);
    if(!visible(...path)){prepared.denied=true;throw Error('CONDITION_PRIVATE');}
    return get(path);
   };
   return engine;
  };
  function select(groups){
    for(const {nodes:group}of groups)for(const node of group){
     const nid=ids.get(node);
     check(visible(nodes,nid),'条件节点不可用');
     if(node.predicate_kind==='comparison')check(node.lhs_ref&&(node.rhs_kind!=='reference'||node.rhs_ref),'条件引用缺失');
     Object.assign(cell(nodes,nid),node);
     for(const key of ['lhs_ref',...(node.rhs_kind==='reference'?['rhs_ref']:[])])if(node[key]){
      const rid=node[key],ref=rowValues(state,links,rid);
      // Two comparisons can share their anchor's cell within this same verified group.
      const owner=rowValues(state,nodes,ref.owner_row_uuid);
      check(visible(links,rid)&&ref.owner_table===nodes&&ref.owner_field===key&&owner?.[key]===rid&&
       (ref.owner_row_uuid===nid||group.includes(owner))&&
       ref.resolution_status==='resolved'&&ref.reference_kind==='cell','条件引用不可用');
      const {target_table:t,target_row_uuid:r,target_field:k}=ref;
      check(typeof k==='string'&&!!k&&visible(t,r,k),'条件格位不可用');
      Object.assign(cell(links,rid),ref);
      const origin=state.tables[t][r],target=cell(t,r);
      if(!Object.hasOwn(target,k)){
       target[k]=origin.values[k];target.__value_states[k]=origin.states?.[k]??'unknown';
      }
     }
    }
  }
  for(const id of panel?Object.keys(routes):new Set(refs)){
   try{
    if(typeof id!=='string'||!id||!Object.hasOwn(routes,id)||!visible(route,id)||!routes[id].values.activation_condition)continue;
    const rule=definition(db,id,prepared);
    if(typeof rule.name==='string'&&rule.name.trim())rules.push(rule);
   }catch{/* malformed or undisclosed routes never enter the selection */}
  }
  for(const rule of rules){
   try{
    prepared.denied=false;
    const {status}=evaluate(db,rule,prepared);
    if(prepared.denied||status==='private'){prepared.engine=null;continue;}
    if(panel)out.push({id:rule.id,label:rule.name});
    else out.set(rule.id,{revision:rule.revision,matched:status==='unknown'?null:status==='ready'});
   }catch{if(prepared.denied)prepared.engine=null;}
  }
  return out;
 }
 return {canonicalConditions:true,describeConditionRules,listConditionRules,saveConditionRule,compileMediaCondition,evaluateConditionEntries,evaluateMediaConditions,evaluateConditionReferences,projectConditionReferences,referenceReport,reportTagCandidates,projectConditions};
}
