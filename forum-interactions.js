const messages={
 FORUM_CHANGED:'身份、聊天或原帖已变更，请重新打开。',FORUM_UNBOUND:'请先接入当前聊天。',
 FORUM_INPUT:'请检查署名和内容。',SAVE_CONFLICT:'存档已有变化，请重新打开。'
};
export async function mountForumInteractions(root,{service,assertCurrent}){
 const doc=root.ownerDocument;
 const el=(tag,text,cls)=>{
  const node=doc.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
 };
 const status=el('p','正在读取论坛…','tisya-note');
 status.setAttribute('role','status');
 const list=el('div');
 root.replaceChildren(status,list);
 let busy=false,form=null;
 function button(label,run){
  const b=el('button',label);b.type='button';
  b.onclick=()=>{if(!busy)run();};return b;
 }
 function error(err,committed=false){
  try{assertCurrent();}catch{root.replaceChildren(el('p',messages.FORUM_CHANGED));return;}
  status.textContent=committed?'操作已保存，请重新打开查看。':Object.hasOwn(messages,err?.code)?messages[err.code]:'暂时无法操作，请重新打开论坛。';
  status.scrollIntoView?.({block:'nearest'});
 }
 async function execute(input){
  if(busy)return;
  if(form&&!['forward','reply'].includes(input.kind)){
   form.querySelector('small').textContent='请先发送或取消正在编辑的内容。';
   form.scrollIntoView?.({block:'nearest'});return;
  }
  busy=true;list.inert=true;
  let committed=false;
  try{
   assertCurrent();
   const id=await service.write(input);
   committed=true;
   const view=await service.read();
   assertCurrent();
   render(view);
   status.textContent=input.kind==='delete'?'已撤回。':input.kind==='forward'?'已转发到本组。':input.kind==='reply'?'已发送。':input.kind==='follow'?'追帖已更新。':'投票已更新。';
   const target=input.kind==='reply'||input.kind==='forward'?id:input.target;
   nodes.get(input.thread)?.get(target)?.scrollIntoView?.({block:'nearest'});
  }catch(err){error(err,committed);}
  finally{busy=false;list.inert=false;}
 }
 function editor(anchor,thread,row,name,kind){
  if(form?.querySelector('textarea').value.trim()){
   form.querySelector('small').textContent='请先发送或取消正在编辑的内容。';
   form.scrollIntoView?.({block:'nearest'});return;
  }
  form?.remove();
  form=el('form',null,'tisya-forum-compose');
  const forward=kind==='forward',label=forward?'转发到本组':row.key==='root'?'评论帖子':'回复 '+row.label+' · '+row.author;
  const area=el('textarea');area.rows=3;area.required=!forward;
  area.placeholder=forward?'写转发附言，也可直接转发':'写下你的回复…';area.setAttribute('aria-label',label);
  const modes=el('div',null,'tisya-forum-modes');
  modes.setAttribute('role','group');modes.setAttribute('aria-label','发布身份');
  const hint=el('small');
  const named=button(name?'本人 · '+name:'暂无绑定身份',()=>select('role'));
  const anon=button('匿名观众',()=>select('anonymous'));
  named.disabled=!name;
  modes.append(named,anon);
  const controls=el('div',null,'tisya-forum-tools');
  const send=el('button');send.type='submit';
  controls.append(button('取消',()=>{form.remove();form=null;}),send);
  let actor;
  function select(mode){
   actor=mode;
   named.setAttribute('aria-pressed',String(actor==='role'));
   anon.setAttribute('aria-pressed',String(actor==='anonymous'));
   hint.textContent=actor==='anonymous'?'仅本条匿名，引用和转发也隐藏你的姓名和头像。':'署名随本条保存，切换身份不会修改旧楼。';
   send.textContent=(actor==='anonymous'?'匿名':'')+(forward?'转发':'发送');
  }
  select(name?'role':'anonymous');
  form.append(el('b',label),area,modes,hint,controls);
  const active=form;
  active.onsubmit=ev=>{
   ev.preventDefault();
   if(form!==active||busy)return;
   if(!area.value.trim()&&!forward){hint.textContent='请输入内容。';area.focus();return;}
   void execute({thread,target:row.key,kind,actor,text:area.value});
  };
  anchor.append(form);area.focus();
 }
 const nodes=new Map();
 function render({name,threads}){
  form=null;nodes.clear();list.replaceChildren();
  status.textContent=threads.length?'互动保存在本次聊天，转发仅限原论坛组。':'本条没有可读取的论坛帖子。';
  const following=threads.filter(t=>t.following);
  if(following.length){
   const links=el('div',null,'tisya-forum-tools');links.append(el('b','本轮追帖'));
   for(const t of following)links.append(button(t.title,()=>nodes.get(t.key)?.get('root')?.focus()));
   list.append(links);
  }
  for(const thread of threads){
   const section=el('section',null,'tisya-forum-topic');
   const refs=new Map(),groups=new Map();
   nodes.set(thread.key,refs);
   list.append(section);
   for(const row of thread.lines.values()){
    const rootPost=row.key==='root',parent=thread.lines.get(row.quote);
    const nested=!row.forward&&parent&&parent.key!=='root';
    const item=el('article',null,nested?'tisya-forum-inner':'');
    item.tabIndex=-1;
    refs.set(row.key,item);
    const group=(nested&&groups.get(parent.key))||el('div',null,'tisya-forum-group');
    if(!group.parentNode)section.append(group);
    group.append(item);groups.set(row.key,group);
    if(row.deleted){item.append(el('small',row.label+' · 已删除'));continue;}
    item.append(rootPost?el('h3',thread.title):el('b',row.label+'　'+(row.author||'未署名')));
    if(parent&&(row.forward||nested)){
     const text=(row.forward?'转自 ':'回复 ')+parent.label+(parent.deleted?' · 已删除':parent.author?' · '+parent.author:'');
     const link=button(text,()=>refs.get(parent.key)?.focus());
     link.className='tisya-forum-quote';
     if(row.forward)link.append(el('span',Array.from(parent.text||thread.title).slice(0,90).join('')));
     item.append(link);
    }
    if(row.text)item.append(el('p',row.text));
    const toolbar=el('div',null,'tisya-forum-tools');
    const apply=kind=>void execute({thread:thread.key,target:row.key,kind});
    for(const [kind,title,vote] of [['up','赞',1],['down','踩',-1]]){
     const b=button(title,()=>apply(kind));
     b.setAttribute('aria-pressed',String(vote===row.vote));toolbar.append(b);
    }
    if(rootPost)toolbar.append(button(thread.following?'取消追帖':'追帖',()=>apply('follow')));
    toolbar.append(button('转发',()=>editor(item,thread.key,row,name,'forward')),
     button(rootPost?'评论':'回复',()=>editor(item,thread.key,row,name,'reply')));
    if(row.own){
     const del=button('删除',()=>{
      const confirm=button('确认删除',()=>apply('delete'));
      const undo=button('取消',()=>{undo.remove();confirm.replaceWith(del);});
      del.replaceWith(confirm,undo);
     });
     toolbar.append(del);
    }
    item.append(toolbar);
   }
  }
 }
 try{const view=await service.read();assertCurrent();render(view);}
 catch(err){error(err);}
}
