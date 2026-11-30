import {check} from './schema.js';

function orderedRows(group,cells){
 const output={combine:group.combine,rows:[]};
 for(const row of group.rows){
  const cell=cells.find(item=>item.key===row.cell);
  if(!['lt','le','gt','ge'].includes(row.comparator)||['NUMBER','INTEGER'].includes(cell?.type)||row.kind==='reference'||row.comparator==='exists'){output.rows.push(row);continue;}
  check(cell?.type==='ENUM'&&Array.isArray(cell.choices)&&cell.choices.length>1,'关系阶段等大小比较须使用有登记顺序的枚举字段');
  check(group.rows.length===1,'有序枚举的大小比较目前独占一个条件组；请拆成独立媒体条件');
  const index=cell.choices.indexOf(row.value);check(index>=0,'比较阶段不在字段枚举中');
  let values=[];
  if(row.comparator==='lt')values=cell.choices.slice(0,index);
  if(row.comparator==='le')values=cell.choices.slice(0,index+1);
  if(row.comparator==='gt')values=cell.choices.slice(index+1);
  if(row.comparator==='ge')values=cell.choices.slice(index);
  check(values.length>0,'此阶段边界没有可匹配的已登记值');
  output.combine='any';output.rows.push(...values.map(value=>({...row,comparator:'eq',kind:'text',value})));
 }
 return output;
}

export function normalizeMediaCondition(input,cells){
 check(input&&typeof input==='object','媒体条件为空');
 return {...input,active:orderedRows(input.active,cells),expiry:input.expiry?orderedRows(input.expiry,cells):{combine:'all',rows:[]}};
}
