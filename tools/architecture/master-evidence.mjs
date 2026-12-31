// Reconcile only the remaining L14 coordinates. An archive reference can
// explain a field without certifying a product binding or a writable row.
import {statusEvidence} from './master-status.mjs';
import {extraEvidence} from './master-extra.mjs';
import {projectionEvidence} from './master-projections.mjs';

const gateByTag=new Map([
 ['心事','仅程序'],['此刻','仅程序'],['命途','仅程序'],['扩展','分来源'],['手机','限会话'],
 ['资料','核准'],['档案','核准'],['上下文','核准'],['补注','核准']
]);

// No name-only aliases. A change to these boundaries requires fresh evidence.
const pending=[
 {tag:'命途',table:'章控',key:'evidence',source:'status/chapters.js',via:'blankChapter',
  reason:'章内只有日志来源。外层卷页的 evidence 不能移作章控字段。'},
 ...[
  ['source','小剧场按选中设定生成，来源名称不能用作论坛或弹幕的分组码。'],
  ['access','小剧场的候选角色范围不等于论坛或弹幕的来源读权。'],
  ['receipt','小剧场来源不接受旁听或喊话设置。']
 ].map(([key,reason])=>({tag:'扩展',table:'theater',key,source:'engine/extension-sources.mjs',via:'normalizeSource',reason})),
 ...[
  ['对方','合批只给出回信人等分项，未证实与原对方记录等价。'],
  ['主控','本机称呼不能代替主控记录。'],
  ['已送达','近期消息包括多个方向，不能整体当成已送达的原文。'],
  ['限用事实','清单各项的依据不等于会话的限用事实。'],
  ['可填空项','合批使用空项清单。独立短信里的同名标题不能证明合批同形。']
 ].map(([key,reason])=>({tag:'手机',table:'handset',key,source:'engine/companion-service.mjs',via:'createCompanion.before',reason}))
];

const coordinate=({tag,table,key})=>JSON.stringify([tag,table,key]);
const codeOf=field=>[field.tag,field.table,field.key].map(x=>x.replaceAll('.','\\.')).join('.');

export function indexEvidence(fields,matched,product,master){
 const unpaired=new Map(),evidence=new Map(),counts={product:0,master:0,review:0,writeRows:0};
 for(const f of fields){
  if(matched.has(f.code))continue;
  if(f.row!=='')counts.writeRows++;
  if(!gateByTag.has(f.tag)||f.gate!==gateByTag.get(f.tag)||f.label!==f.key||f.code!==codeOf(f))
   throw Error('MASTER_EVIDENCE_BOUNDARY');
  const id=coordinate(f);
  if(unpaired.has(id))throw Error('MASTER_EVIDENCE_DUPLICATE');
  unpaired.set(id,f);
 }
 if(counts.writeRows)throw Error('MASTER_EVIDENCE_WRITE');
 for(const [scope,rows] of [['product',product],['master',master],['review',pending]]){
  for(const row of rows){
   const id=coordinate(row),field=unpaired.get(id);
   if(!field)throw Error('MASTER_EVIDENCE_OVERLAP');
   const {source,via,kind,reason}=row;
   if(!via||!source||source.startsWith('masters/')!==(scope==='master')||scope!=='review'&&!kind)
    throw Error('MASTER_EVIDENCE_SOURCE');
   unpaired.delete(id);
   counts[scope]++;
   evidence.set(field.code,{scope,kind:kind??'unresolved',source,via,...(reason?{reason}:{})});
  }
 }
 if(unpaired.size)throw Error('MASTER_EVIDENCE_MISSING');
 return {counts,evidence};
}

export function checkEvidence(fields,matched){
 const product=[...statusEvidence(),...extraEvidence()];
 const result=indexEvidence(fields,matched,product,projectionEvidence(fields));
 for(const [code,row] of result.evidence)if(row.scope==='product')matched.add(code);
 return {...result,controlProbe:product.filter(r=>r.tag==='此刻'&&r.table==='自建').length};
}
