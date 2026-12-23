// The archive owns navigation and the current story. Keep private text out of
// the DOM while folded, and dispose the reader on any change of scope.
export function mountPhoneArchive({el,openDesk,owner,snapshot,active,canEdit,run}){
 const root=el('details'),body=el('div');
 root.className='tisya-phone-archive';
 root.append(el('summary','手机消息 · 私聊'),body);
 let reader,serial=0;
 function clear(){
  serial++;reader?.dispose();reader=null;body.replaceChildren();
 }
 function reset(){clear();root.open=false}
 function action(label,fn){
  const b=el('button',label);b.type='button';b.onclick=fn;return b;
 }
 async function load(session,page){
  if(!active()||!root.open)return;
  const key=snapshot()?.contextKey,here=owner(),ticket=++serial;
  const live=()=>active()&&root.open&&ticket===serial&&owner()===here&&snapshot()?.contextKey===key;
  body.replaceChildren(el('p','正在读取手机消息…'));
  try{
   const desk=reader??=openDesk();
   const data=await desk.archiveMessages(key,session?.thread,page);
   if(!live())return;
   desk.current();
   body.replaceChildren();
   if(!session){
    body.append(el('p','已收发的短信自动保存。纪要随常规归档生效，只供原会话回忆。'));
    if(!data.sessions.length)body.append(el('p','当前身份还没有已收发的短信。'));
    for(const item of data.sessions)body.append(action(item.label,()=>load(item)));
    return;
   }
   const nav=el('div');nav.className='review-actions';
   nav.append(action('全部会话',()=>load()));
   if(data.page>0)nav.append(action('更早',()=>load(session,data.page-1)));
   if(data.page<data.last)nav.append(action('较新',()=>load(session,data.page+1)));
   body.append(nav,el('strong',session.label));
   const messages=el('div');messages.className='review-paper';
   if(!data.rows.length)messages.append(el('p','这页没有当前分支的短信。'));
   for(const row of data.rows){
    const time=Number.isFinite(row.at)?new Date(row.at).toLocaleString('zh-CN',{hour12:false}):'';
    messages.append(el('small',row.from+'　'+time),el('p',row.text));
    if(row.memo.length){
     const note=el('details');
     note.append(el('summary',row.ready?'已归档纪要':row.legacy?'旧版待核纪要':'纪要 · 随下次归档生效'),el('p',row.memo.join('\n')));
     messages.append(note);
    }
    if(!row.fields.length&&!row.legacy)continue;
    const extra=el('details'),inputs=[];
    extra.append(el('summary',row.legacy?'核对旧版资料':'核对联络资料'));
    for(const f of row.fields){
     const label=el('label'),input=el('input');input.type='checkbox';
     label.append(input,el('span',f.label+' · '+f.value));extra.append(label);inputs.push([f,input]);
    }
    const feedback=el('p');
    extra.append(action(row.legacy?'确认旧纪要与所选资料':'补入所选空项',async()=>{
     if(!live())return;
     if(!canEdit()){feedback.textContent='请先保存本轮修改。';return}
     const fields=inputs.filter(([,n])=>n.checked).map(([f])=>f);
     if(!fields.length&&!row.legacy){feedback.textContent='请勾选需要补入的资料。';return}
     await run(async()=>{
      const draft=await desk.reviewSms(...session.thread,data.page,row.id);
      if(!live()||fields.some(f=>draft.proposals[f.key]!==f.value))throw Error('资料已更新，请重新核对。');
      await desk.resolveSms(draft,Object.fromEntries(fields.map(f=>[f.key,f.value])),row.legacy?draft.memo:{},{contactOnly:!row.legacy});
      return '已保存所选手机资料。';
     });
    }),feedback);messages.append(extra);
   }
   body.append(messages);
  }catch{
   if(live()){clear();body.append(el('p','手机资料已变化或暂不可读，请重新展开。'))}
  }
 }
 root.ontoggle=()=>{if(root.open)void load();else clear()};
 return {root,reset};
}
