const KINDS={
 T_PROP_PREFERENCES:'偏好',T_PROP_TAGS:'标签',T_PROP_COORDINATES:'坐标',
 T_PROP_CORPORA:'语料',T_PROP_TECHNIQUES:'技法',T_PROP_CHAINS:'执行链'
};
const OWNERS={user:'用户阅读偏好',character:'角色表现',relation:'关系表现',object:'对象表现'};
const SCOPES={global:'全局默认',story:'当前故事',character:'单角色',pair:'角色组合',scene:'当前场景'};
const OPERATIONS={新增:'新增',修订:'修订',停用:'停用'};
const STATUS={pending:'待确认',redraw_pending:'等待重绘',accepted:'已采用',rejected:'已忽略'};
const text=value=>Array.isArray(value)?value.filter(Boolean).join('；'):String(value??'').trim();
const short=(value,limit=150)=>{const raw=text(value);return raw.length>limit?raw.slice(0,limit-1)+'…':raw;};

// Display only. Adoption and projection stay with main-proposals.mjs; pending
// candidates never need a second store or a second rule compiler.
export function presentMainProposal(row){
 const kind=KINDS[row.tableId]??'提案',owner=OWNERS[row.owner_type]??null;
 const scope=SCOPES[row.scope_type]??(row.scope_type?String(row.scope_type):'未指定');
 const subject=text(row.subject_ref),title=text(row.name)||text(row.target_ref)||'未命名提案';
 const tags=[row.tag_ref,...(Array.isArray(row.aliases)?row.aliases:[])].filter(Boolean).map(String);
 const directive=text(row.directive)||text(row.summary)||text(row.brief)||text(row.full)||text(row.stages);
 const evidence=text(row.evidence_quote)||text(row.evidence)||text(row.source_text);
 const status=STATUS[row.proposal_status]??row.proposal_status;
 return {
  kind,owner,title,status,operation:OPERATIONS[row.operation]??row.operation,
  scope,subject,strength:text(row.strength)||'候选',
  source:text(row.source_key)||'本轮主回复',event:text(row.event_ref),
  tags,preview:short(directive,260),evidence:short(evidence,320),
  revision:Number(row.revision_count??0),tableId:row.tableId,recordId:row.recordId,
  advanced:Object.entries(row).filter(([key,value])=>!['name','target_ref','operation','preference_kind','directive','tag_ref','owner_type','scope_type','subject_ref','strength','summary','brief','full','stages','evidence_quote','evidence','source_text'].includes(key)&&value!==''&&value!=null&&!(Array.isArray(value)&&!value.length))
 };
}

export function proposalCoreFields(row){
 return Object.fromEntries(['operation','preference_kind','owner_type','scope_type','subject_ref','strength','tag_ref'].map(key=>[key,row[key]]));
}
