// Explicit hand-off to the existing identity service. The workshop's free
// form text cannot be treated as IDs, proof, permissions or reference lists.
export function handoff(person,schema){
 const values={},name=person.values.name?.trim();
 for(const field of schema){
  const key=field.key,v=person.values[key];
  if(!person.visible.includes(key)||key==='name'||field.alias_of||field.formula||field.read_only||field.program_owned||field.prompt_omit)continue;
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
 async function preview(){
  if(!current()||box.open)return;
  const token=++epoch,valid=()=>current()&&token===epoch&&box.open;
  close.textContent='取消';note.textContent='核对本聊人物…';box.replaceChildren(note,close);box.showModal();
  const service=roles(),person=get();
  try{
   const {entries,schema}=await service.list();
   if(!valid())return;
   const input=handoff(person,schema);
   if(entries.some(row=>[row.name,row.comment,row.title].some(v=>typeof v==='string'&&v.replace(/^【角色】/u,'')===input.name))){
    note.textContent='已有同名人物。请在管理的身份页选择已有档案，或给新角色改名。';return
   }
   const draft=await service.previewCreate(input);
   if(!valid())return;
   const apply=node('button','新建并设为本聊主控');
   apply.className='main';
   note.textContent='下列字段将进入酒馆人物档案，替换本聊的主控选择。原角色保留。只传已公开的文本字段，关联表、秘密和原始语料留在工坊。';
   const list=node('dl','');
   for(const {label,after} of draft.diff)list.append(node('dt',label),node('dd',after));
   box.replaceChildren(node('h2','新主控预览'),note,list,apply,close);
   apply.onclick=async()=>{
    if(!valid()||busy)return;
    busy=apply.disabled=close.disabled=true;note.textContent='正在登记…';
    try{
     await service.commitEdit(draft);
     if(valid()){apply.remove();note.textContent='已新建并绑定主控。工坊进度请另点保存。';close.textContent='完成'}
    }catch(error){
     if(!valid())return;
     if(error.databaseReceipt){apply.remove();note.textContent='档案已保存，请到身份页选择，勿重复创建。'}
     else{apply.disabled=false;note.textContent='未能登记。请检查名称和字段，若聊天有更新请重新预览。'}
    }finally{busy=apply.disabled=close.disabled=false}
   }
  }catch{if(valid())note.textContent='未能预览，请核对姓名和公开文字字段。'}
 }
 return {preview,locked:()=>busy};
}
