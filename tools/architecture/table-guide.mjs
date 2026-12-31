// Markdown excerpt for the handbook. All names and keys here are schema
// metadata from a blank workspace. Never accept a live state as input.
const labels={cells:'现状',owned:'随主表',archive:'归档',proposals:'提案',configuration:'配置',registration:'登记',executor:'执行器',program:'程序'};
const code=value=>'`'+value+'`';
const list=values=>values.map(code).join('、')||'—';
export function tableGuide({summary:s,tables,routes,unbound,onDemand,separate}){
 const lines=[
  '## 固定业务表与支撑表',
  '',
  '原目录 '+s.baseTables+' 表、'+s.baseFields+' 栏。启动时补入 '+s.addedTables+' 张表，并为 '+s.extended+' 张原表补栏。最终共 '+s.tables+' 表、'+s.fields+' 栏，按 '+s.domains+' 个维护范围列出。'+s.program+' 张表由程序维护。当前 '+s.forms+' 张表开放内置简表，共 '+s.columns+' 栏。',
  '',
  '每行的“指向”列按目标表去重。自己指向自己时写“自身”。“被引用”统计有多少张表指向本表，含自引用。公共坐标、动态目标与注册命名空间单列。栏数右侧的增量已包含在总数内。“档案根”表示对象可按原档身份归档，独立于简表是否启用。维护入口按业务域给出，实际提交仍要通过工作区的权限和事务校验。',
  ''
 ];
 for(const [domain,{note,paths}] of Object.entries(routes)){
  const group=tables.filter(t=>t.domain===domain);
  lines.push('### '+domain+'（'+group.length+'）','',note+'参见 '+list(paths)+'。','',
   '| 表与标识 | 栏数 | 归属 | 简表 | 指向 | 被引用 |',
   '| --- | ---: | --- | --- | --- | ---: |');
  for(const t of group){
   const label=t.label&&t.label!==t.id?t.label+' ':'';
   const delta=t.source==='extension'?' 新表':t.added.length?'（+'+t.added.length+'）':'';
   const targets=t.requires.map(id=>id===t.id?'自身':code(id)).join('、')||'—';
   const title=t.foundation?t.foundation.format+'（'+t.foundation.columns.length+'）':'—';
   lines.push('| '+label+code(t.id)+' | '+t.fields+delta+' | '+labels[t.policy]+(t.archiveRoot?' · 档案根':'')+' | '+title+' | '+targets+' | '+t.usedBy.length+' |');
  }
  lines.push('');
 }
 lines.push('## 按需出现的表','',
  '以下 '+s.onDemand+' 个固定标识来自按需使用的模块。建立时机由功能和数据决定。这里的数量不能与启动表相加当成某一份存档的实际表数。','');
 function extra(groups){
  lines.push('| 功能 | 标识 | 维护入口 |','| --- | --- | --- |');
  for(const g of groups)lines.push('| '+g.domain+' | '+list(g.tables)+' | '+code(g.source)+' |');
  lines.push('');
 }
 extra(onDemand);
 lines.push('## 独立模块的声明','',
  '另有 '+s.separate+' 个表标识对应的注册模块在七组入口的静态导入图中尚不可达。即使别处出现同名读保护，也不能据此认定已经接通建表。','');
 extra(separate);
 lines.push('## 引用复核','',
  '检查 '+s.relations+' 条原始关系、'+s.derivations+' 个派生声明与 '+s.parameters+' 个参数绑定。按“源表、栏位、目标表”合并后得到 '+s.edges+' 条可定位的表间或表内关联，按表对合并为 '+s.pairs+' 对，其中 '+s.self+' 对指向自身。另有 '+s.common+' 条公共坐标关联、'+s.dynamic+' 条动态目标和 '+s.registry+' 条注册命名空间关联。参数绑定和派生声明的数量不与关联数相加。','',
  '下列 '+s.noTarget+' 个引用栏在已核对的声明里没有固定目标或选择器。部分随主表或运行时对象确定，部分需要继续核对调用代码。遇到这些栏位时，保持原业务入口。','',
  '| 表 | 待核字段 |','| --- | --- |');
 for(const [table,items] of Object.entries(Object.groupBy(unbound,r=>r.table)))
  lines.push('| '+code(table)+' | '+list(items.map(i=>i.field))+' |');
 return lines.join('\n')+'\n';
}
