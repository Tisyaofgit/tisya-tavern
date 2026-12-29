import {DEFAULT_TAGS,rewriteTagReferences} from './tags.mjs';
import {fail,digest} from './common.mjs';
import {programOwnedTable} from './prompt-boundary.mjs';

export const REPLY_FORM_OWNERSHIP_VERSION='tisya.reply-form-ownership/11';
export const ARCHIVE_ROUTES=Object.freeze({
 '事件与参与':Object.freeze(['T_DYN_EVENTS','T_DYN_EVENT_LINKS','T_DYN_EVENT_PARTICIPANTS','T_DYN_STAGE_SUMMARIES']),
 '事实与认知':Object.freeze(['T_STATIC_FACTS','T_DYN_COGNITION','T_CHAR_SECRETS']),
 '回忆与关系来历':Object.freeze(['T_CHAR_ANCHORS','T_CHAR_RELATION_ORIGINS']),
 '线索':Object.freeze(['T_DYN_CLUES'])
});
export const ARCHIVE_TABLE_IDS=Object.freeze([...new Set(Object.values(ARCHIVE_ROUTES).flat())]);
// These were available from the former shared archive catalog even in an
// empty world. Retain their creation surfaces at their immediate entry point.
export const CELLS_BOOTSTRAP_TABLE_IDS=Object.freeze([
 'M_UNITS','M_UNIT_RATIOS','T_SYS_ENTITIES','T_CHAR_DOSSIER','T_STATIC_ITEMS_SKILLS','T_STATIC_PLACES','T_STATIC_ORGANIZATIONS','T_STATIC_WORLD_RULES',
 'T_DYN_ENTITY_STATE','T_DYN_ENTITY_GAUGES','T_DYN_TRANSFERS','T_DYN_ACTIVITIES_LIFELINES','T_DYN_TASKS','T_DYN_TIMERS'
]);
const memoryTables=new Set(ARCHIVE_TABLE_IDS);
export const PROPOSAL_TABLE_IDS=Object.freeze(['T_PROP_PREFERENCES','T_PROP_TAGS','T_PROP_COORDINATES','T_PROP_CORPORA','T_PROP_TECHNIQUES','T_PROP_CHAINS']);
const proposalTables=new Set(PROPOSAL_TABLE_IDS);
export function assertReplyFormVersion(version){
 if(version!==REPLY_FORM_OWNERSHIP_VERSION)fail('REPLY_FORM_VERSION','这份表单需要先在「格式转换与迁移」中转换。',{version});
 return version;
}
export const CELLS_PROTOCOL='[CELL_PROMPTS]\n<cells> 填当前状态、本轮业务变化及新人物档案；状态依据可标 | Pn，任务保留接受证据。';
export const ARCHIVE_PROTOCOL=[
 '<archive> 填本轮需保留的经过、事实、认知、关系来历和线索；猜测归所属人物。事件实际结束时生命周期=已结束；认知纠正新增同主体记录并关联旧记录，阶段与召回编号由程序填写。',
 '每组先写标题，再按该表行号填写。所有表组的正文段号均可留空。前史、初始化人物或设定没有对应正文时，直接填值，不编段号。',
 '引用时，段号取自本轮 <body>，在对应字段行末标 | P3、| P3..P5 或 | P3、P7。'
].join('\n');
export const PROPOSALS_PROTOCOL=[
 '<proposals> 填偏好、标签、坐标组、语料、技法和执行链的新增／修订／停用简表，禁止写 JSON、数据库路径或内部操作。',
 '提案来自本轮正文与用户明确反馈，确认前不生效。偏好提案的反馈原话只取 [CURRENT_USER_INPUT] 中本轮新说的创作要求。仅在 [PREVIOUS_USER_INPUT]、旧正文或既有偏好中出现的要求，不得重复提案或改换强度再提。角色在故事里的台词和动作不算阅读偏好。新增＝目标留空；修订／停用＝已有资源ID或唯一名称。执行链每阶段一行，使用页面六个文字位置，禁止填写结构标记。'
].join('\n');
export const REPLY_FORM_PROTOCOL=CELLS_PROTOCOL+'\n'+ARCHIVE_PROTOCOL+'\n'+PROPOSALS_PROTOCOL;
const deliveryCheck="只填有据变更，各表归位一次。cells 写现状。在场不等于新登场，已有名字直接引用，没改档就省去人物档案组。双层历史事件写入 archive，正文段号可省略。选项首栏直接写动作短名，别套尖括号。提案组头只写表号。人物说的话和你替主控添的戏都不能当作用户偏好证据。收好扩展面板、进度表、信件、cells 和 vars 之后，先独行写 </extra>。下一行才开 <archive>。archive、proposals 和 actions 都与 extra 平级，最后闭合 reply。新事件用【e】，该组省略第3行。同批场景只有一个时，场上对象引用同一个场景，不能简写名字。第47行沿用已经出现的剧情线短名。人物声称能过关，不替守门的人作批准决定。正文、进度和归档都只能写到眼下办妥的手续，不能拿刚出现的物件自动抵掉早先的条件。第48行用“相关节点”的编号，不填纲要条目号。只递条件、未获对方同意，不成立契约。条件格写“是”或“否”，可附本轮段号，如“是，P3”或“否，P3..P5”。旧记录中的段号不沿用，未知整格填 ?。枚举值前不加“条目”等前缀，单次经历不作习惯。同一新事件的参与另开【ep】。每换一次参与者，就重写一次第3行，如“3：【e】”。如需定位原文，可写“3：【e】 | P8”。人物相互矛盾的说法留在事件经过。结果只记最后看清的动作和已确认的决定。只看见下笔，未见批文，就不能替当事人宣告获准。按最后实际做出的动作分清谁选择、谁邀请、谁接受。邀请后对方自己决定同行，别夸成强迫。只交目标表列出的行号。数量格和人名分开，不能再抄一遍字段名。缺依据或引用目标则省略对应的可选行。";
export function formDeliveryCheck(tags){
 return rewriteTagReferences(deliveryCheck,DEFAULT_TAGS,{...DEFAULT_TAGS,...tags});
}

const ownedSchema=schema=>schema?.fields?.some(f=>f.key==='owner_row_uuid')&&schema.fields.some(f=>f.key==='owner_table'||f.key==='owner_form');
export function replyFormOwner(state,tableId){
 if(!state?.schema?.[tableId])return null;
 if(ownedSchema(state.schema[tableId]))return 'owned';
 if(proposalTables.has(tableId))return 'proposals';
 return memoryTables.has(tableId)?'archive':'cells';
}

// Select writable roots without treating a reference to the other group as an
// authorization to edit it. Only owned detail schemas follow their parent.
export function replyFormTableIds(state,block,tableIds=Object.keys(state.schema??{})){
 if(!['cells','archive','proposals'].includes(block))fail('REPLY_FORM_BLOCK','未知表单入口',{block});
 const selected=new Set(tableIds.filter(id=>replyFormOwner(state,id)===block));
 for(const id of selected)for(const field of state.schema[id]?.fields??[])if(replyFormOwner(state,field.ref)==='owned')selected.add(field.ref);
 return [...selected];
}

function assertTaskAcceptance(state,changes,block){
 for(const change of changes)if(change.tableId==='T_DYN_TASKS'){
  const task={...(state.tables?.[change.tableId]?.[change.recordId]?.values??{}),...(change.values??{})},code='REPLY_TASK_ACCEPTANCE';
  if(!task.status)fail(code,'任务必须明确状态，不能将愿望默记为已接受',{block,table:change.tableId,record:change.recordId});
  if(['接受','进行','完成'].includes(task.status)&&!task.accept_evidence)fail(code,'已接受任务需要明确接受证据；可沿用该记录已有的接受证据',{block,table:change.tableId,record:change.recordId});
 }
}
export function assertReplyFormOwnership(state,changes,block,{version=REPLY_FORM_OWNERSHIP_VERSION,generatedIdentities=[]}={}){
 if(!['cells','archive','proposals'].includes(block))fail('REPLY_FORM_BLOCK','未知表单入口',{block});
 assertReplyFormVersion(version);
 // Only parser-created minimum identity objects may accompany an archive
 // reference. Authored cross-group records never receive this exemption.
 const generated=new Set(generatedIdentities);
 const pending=new Map();
 for(const change of changes){const key=change.tableId+'#'+change.recordId;pending.set(key,{...(pending.get(key)??{}),...(change.values??{})});}
 const values=(tableId,recordId)=>{
  const stored=state.tables?.[tableId]?.[recordId],change=pending.get(tableId+'#'+recordId);
  return stored||change?{...(stored?.values??{}),...(change??{})}:null;
 };
 const resolve=(tableId,recordId,trail=new Set())=>{
  const owner=replyFormOwner(state,tableId),key=tableId+'#'+recordId;
  if(!owner)fail('REPLY_FORM_OWNER','表单所属表尚未登记',{block,table:tableId,record:recordId});
  if(programOwnedTable(tableId,state.schema[tableId]))fail('REPLY_FORM_OWNER','所属业务父记录由程序管理，不能通过明细改写其内容或读取规则',{block,table:tableId,record:recordId});
  if(owner!=='owned')return {block:owner,table:tableId,record:recordId};
  if(trail.has(key))fail('REPLY_FORM_OWNER','所属明细形成循环，不能确定业务父记录',{block,table:tableId,record:recordId});
  const row=values(tableId,recordId),parentTable=row?.owner_table??row?.owner_form,parentId=row?.owner_row_uuid;
  if(!parentTable||!parentId||!values(parentTable,parentId))fail('REPLY_FORM_OWNER','所属明细缺少已存在或同批创建的业务父记录',{block,table:tableId,record:recordId,parentTable,parentId});
  const next=new Set(trail);next.add(key);return resolve(parentTable,parentId,next);
 };
 for(const change of changes){
  const prior=state.tables?.[change.tableId]?.[change.recordId];
  if(prior&&replyFormOwner(state,change.tableId)==='owned')for(const key of ['owner_table','owner_form','owner_row_uuid','owner_field'])if(Object.hasOwn(change.values??{},key)&&digest(change.values[key]??null)!==digest(prior.values?.[key]??null))fail('REPLY_FORM_OWNER','已有所属明细不能改挂业务父记录或字段',{block,table:change.tableId,record:change.recordId,field:key});
  if(generated.has(change)){
   if(!prior)continue;
   // A newly discovered dossier may complete the origin link of an already
   // registered subject. This parser-owned operation cannot overwrite facts.
   const v=change.values??{},link=values('M_FIELD_REFERENCES',v.origin_record_ref),dossier=link?.target_table==='T_CHAR_DOSSIER'&&values('T_CHAR_DOSSIER',link.target_row_uuid);
   if(change.tableId==='T_SYS_ENTITIES'&&!prior.values.origin_record_ref&&['unclassified','character'].includes(prior.values.kind)&&Object.keys(v).every(k=>['kind','origin_record_ref'].includes(k))&&v.kind==='character'&&link?.owner_table==='T_SYS_ENTITIES'&&link.owner_row_uuid===change.recordId&&link.owner_field==='origin_record_ref'&&dossier?.name===(prior.values.name??prior.values.instance_name))continue;
  }
  const target=resolve(change.tableId,change.recordId);
  if(target.block!==block)fail('REPLY_FORM_OWNERSHIP','【'+(state.schema[change.tableId]?.label??change.tableId)+'】属于 <'+target.block+'>，请核对表头及所属记录。当前分组未写入。',{block,expected:target.block,table:change.tableId,record:change.recordId,owner_table:target.table,owner_record:target.record});
 }
 // Tasks remain current business records. Moving their entry point must not
 // lose the former archive acceptance check or demand copied evidence again.
 assertTaskAcceptance(state,changes,block);
 return changes;
}
