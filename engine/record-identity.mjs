// A missing persisted code is resolved only by an explicit migration.
const eventCode=row=>String(row?.values?.short_code??'').trim()||undefined;
export function eventCodes(state){
 const codes=new Map();
 for(const [id,row] of Object.entries(state.tables?.T_DYN_EVENTS??{})){
  const code=eventCode(row);
  if(code)codes.set(id,code);
 }
 return codes;
}
export function nextEventNumber(codes){
 let high=0;
 for(const value of codes.values()){
  const match=/^e?(\d+)$/i.exec(String(value));
  if(match)high=Math.max(high,Number(match[1]));
 }
 return high+1;
}
export const identityFieldHidden=(table,key)=>table==='T_DYN_EVENTS'&&key==='title'||table==='T_DYN_RELATIONS_PACTS'&&key==='name';
export function recordIdentityLabel(state,table,id,{read,codes}={}){
 const value=(t,i,k)=>read?read(t,i,k):state.tables?.[t]?.[i]?.values?.[k];
 if(table==='T_DYN_EVENTS')return codes?codes.get(id):eventCode(state.tables?.[table]?.[id]);
 if(table==='T_DYN_RELATIONS_PACTS'){
  const name=i=>value('T_SYS_ENTITIES',i,'name')??value('T_SYS_ENTITIES',i,'instance_name');
  const a=name(value(table,id,'subject_ref')),b=name(value(table,id,'target_ref'));
  if(a&&b)return a+' → '+b;
 }
 // One live-appearance row belongs to one entity. Its owner is the stable
 // revision identity shown to the model; the mutable state name remains a
 // legacy coordinate so older replies can still be reviewed and replayed.
 if(table==='T_DYN_ENTITY_STATE'){
  const entity=value(table,id,'entity_id'),name=value('T_SYS_ENTITIES',entity,'name')??value('T_SYS_ENTITIES',entity,'instance_name');
  if(name)return name;
 }
 return value(table,id,'name')??value(table,id,'label')??value(table,id,'title')??value(table,id,'instance_name');
}
