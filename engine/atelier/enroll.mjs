// Explicit hand-off to the existing identity service. The workshop's free
// form text cannot be treated as IDs, proof, permissions or reference lists.
export function handoff(person,schema){
 const values={},name=person.values.name?.trim();
 for(const field of schema){
  const key=field.key,v=person.values[key];
  if(!person.visible.includes(key)||['name','true_name','true_name_lock'].includes(key)||field.lock_level||field.alias_of||field.formula||field.read_only||field.program_owned||field.prompt_omit)continue;
  if(!['TEXT','LONG_TEXT'].includes(field.type)||field.enum||field.ref||typeof v!=='string'||!v.trim())continue;
  values[key]=v.trim();
 }
 return {name,values};
}
export function mountEnrollment(doc,{roles,current},get){
 const box=doc.createElement('dialog');
 box.className='tisya-atelier-enroll';
 doc.body.append(box);
 let busy=false,epoch=0;
 const node=(tag,t)=>{const e=doc.createElement(tag);e.textContent=t;return e};
 const close=node('button','取消');
 close.onclick=()=>{if(!busy)box.close()};
 box.oncancel=e=>{if(busy)e.preventDefault()};
 box.onclose=()=>{epoch++;box.replaceChildren()};
 const note=node('p','');
 function choose(){
  if(!current()||box.open)return
  ++epoch;close.textContent='取消'
  note.textContent='先选一位已经采用的工坊人物。核对将写入的字段后再登记。登记同行会保留当前主控和场景。'
  box.replaceChildren(node('h2','登记人物'),note)
  for(let i=0;i<4;i++){
   const item=node('button',(i?'同行 '+i:'主控')+'　'+get(i).values.name)
   item.onclick=()=>{if(box.open&&!busy)preview(i,true)}
   box.append(item)
  }
  box.append(close);box.showModal()
 }
 async function preview(index=0,choosing=false,edition=null){
  if(!current()||box.open!==choosing||busy)return;
  const token=++epoch,valid=()=>current()&&token===epoch&&box.open;
  close.textContent='取消';note.textContent='核对本聊人物…';box.replaceChildren(note,close);if(!choosing)box.showModal();
  try{
   const service=roles(),person=edition||get(index),main=index===0;
   const {entries,schema}=await service.list();
   if(!valid())return;
   const input=handoff(person,schema);
   if(entries.some(row=>[row.name,row.comment,row.title].some(v=>typeof v==='string'&&v.replace(/^【角色】/u,'')===input.name))){
    note.textContent='已有同名人物，不会重复登记。请使用已有档案，或给新角色改名。';return
   }
   const draft=await service.previewCreate(input,{bindOnCommit:main});
   if(!valid())return;
   const apply=node('button',main?'新建并设为本聊主控':'登记为同行，保留当前主控');
   apply.className='main';
   note.textContent=(main?'新人物将成为本聊主控，原角色保留。':'只新建档案，不更换主控，不设为在场。')+'只登记已勾选的普通文本字段。关联表、引用和原始语料留在工坊。';
   const list=node('dl','');
   for(const {label,after} of draft.diff)list.append(node('dt',label),node('dd',after));
   box.replaceChildren(node('h2',main?'新主控预览':'同行档案预览'),note,list,apply,close);
   apply.onclick=async()=>{
    if(!valid()||busy)return;
    busy=apply.disabled=close.disabled=true;note.textContent='正在登记…';
    try{
     await service.commitEdit(draft);
     if(valid()){apply.remove();note.textContent=(main?'已新建并绑定主控。':'已登记同行，主控未变。')+'工坊进度请另点保存。';close.textContent='完成'}
    }catch(error){
     if(!valid())return;
     if(error.databaseReceipt){apply.remove();note.textContent='档案已保存，请到身份页选择，勿重复创建。'}
     else{apply.disabled=false;note.textContent='未能登记。请检查名称和字段，若聊天有更新请重新预览。'}
    }finally{busy=apply.disabled=close.disabled=false}
   }
  }catch{if(valid())note.textContent='未能预览，请核对姓名和公开文字字段。'}
 }
 return {preview,choose,locked:()=>busy};
}
