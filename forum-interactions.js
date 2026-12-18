const messages={
 FORUM_CHANGED:'身份、聊天或原帖已变更，请重新打开。',FORUM_UNBOUND:'请先接入当前聊天。',
 FORUM_INPUT:'请检查署名和内容。',SAVE_CONFLICT:'存档已有变化，请重新打开。'
};
export async function mountForumInteractions(root,{service,assertCurrent,subscribe}){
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
 let busy=false,form=null,closed=false,unsubscribe,view,active,onlyFollowing=false,returnTop=0;
 const scroller=root.closest('.tisya-sheet')??root;
 const collapsed=new Set();
 function dispose(){
  if(closed)return;
  closed=true;unsubscribe?.();nodes.clear();view=null;form=null;root.replaceChildren();
 }
 function stale(){
  if(closed)return;
  dispose();root.textContent=messages.FORUM_CHANGED;
 }
 function current(){
  if(closed)return false;
  try{assertCurrent();return true}catch{stale();return false}
 }
 function canChange(){
  if(!current()||busy)return false;
  if(form?.querySelector('textarea').value.trim()){
   form.querySelector('small').textContent='请先发送或取消正在编辑的内容。';
   form.scrollIntoView?.({block:'nearest'});return false;
  }
  return true;
 }
 function button(label,run){
  const b=el('button',label);b.type='button';
  b.onclick=()=>{if(!busy&&current())run();};return b;
 }
 function error(err,committed=false){
  if(!current())return;
  if(committed){dispose();root.textContent='操作已保存，请重新打开查看。';return}
  if(['FORUM_CHANGED','SAVE_CONFLICT'].includes(err?.code))return stale();
  status.textContent=Object.hasOwn(messages,err?.code)?messages[err.code]:'暂时无法操作，请重新打开论坛。';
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
   if(!current())return;
   const fresh=await service.read();
   if(!current())return;
   view=fresh;
   if(input.kind==='forward')active=[input.thread,id];
   render();
   status.textContent=input.kind==='delete'?'已撤回。':input.kind==='forward'?'已转发。':input.kind==='reply'?'已发送。':input.kind==='follow'?'追帖已更新。':'投票已更新。';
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
  const forward=kind==='forward',label=forward?'转发到':row.key==='root'||row.forward?'评论帖子':'回复 '+row.label+' · '+row.author;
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
  form.append(el('b',label));
  const destination=el('select');
  if(forward){
   destination.setAttribute('aria-label','转发目标论坛');
   for(const route of [{key:'',name:row.source||thread.source,allowed:true},...(row.destination?[]:thread.routes)]){
    const option=el('option',route.name+(route.allowed?'':' · 权限不足'));
    option.value=route.key;option.disabled=!route.allowed;destination.append(option);
   }
   form.append(destination,el('small','仅在当前故事内转发。请检查附言，避免带出未公开的消息。'));
  }
  form.append(area,modes,hint,controls);
  const active=form;
  active.onsubmit=ev=>{
   ev.preventDefault();
   if(form!==active||busy)return;
   if(!area.value.trim()&&!forward){hint.textContent='请输入内容。';area.focus();return;}
   void execute({thread:thread.key,target:row.key,kind,actor,text:area.value,destination:destination.value});
  };
  anchor.append(form);area.focus();
 }
 const nodes=new Map();
 function render(){
  const {threads,name}=view;
  form=null;nodes.clear();list.replaceChildren();
  const topics=[];
  for(const thread of threads){
   const parents=new Map();
   for(const row of thread.lines.values()){
    let topic=parents.get(row.quote);
    if(row.key==='root'||row.forward){
     topic={thread,row,lines:[],following:row.forward?row.following:thread.following,
      title:row.forward?row.author+' 转发了《'+thread.headline+'》':thread.headline,
      source:row.source||thread.source};
     topics.push(topic);
    }
    topic??=parents.get('root');
    parents.set(row.key,topic);topic.lines.push(row);
   }
  }
  function jump(thread,row){
   if(!canChange())return;
   const topic=topics.find(t=>t.thread===thread&&t.lines.includes(row));
   if(!topic)return;
   if(!active)returnTop=scroller.scrollTop;
   active=[thread.key,topic.row.key];collapsed.clear();render();
   const target=nodes.get(thread.key)?.get(row.key);
   target?.focus();target?.scrollIntoView?.({block:'nearest'});
  }
  if(!topics.length){status.textContent='本条没有可读取的论坛帖子。';return}
  if(active===undefined&&topics.length===1)active=[topics[0].thread.key,'root'];
  const selected=topics.find(t=>t.thread.key===active?.[0]&&t.row.key===active?.[1]);
  const menu=el('div',null,'tisya-forum-bar');list.append(menu);
  if(!selected){
   active=null;
   const followed=topics.filter(t=>t.following);
   status.textContent='本轮讨论';
   for(const [flag,label] of [[false,'全部 '+topics.length],[true,'追帖 '+followed.length]]){
    const b=button(label,()=>{onlyFollowing=flag;render()});
    b.setAttribute('aria-pressed',String(flag===onlyFollowing));menu.append(b);
   }
   if(onlyFollowing&&!followed.length)list.append(el('p','还没有追帖。在帖子里点「追帖」就会收进这里。'));
   for(const t of onlyFollowing?followed:topics){
    const link=button('',()=>jump(t.thread,t.row));
    link.className='tisya-forum-card';
    const replies=t.lines.slice(1).filter(r=>!r.deleted);
    link.append(el('small',t.source+'　·　'+replies.length+' 条回复'+(t.following?'　◆ 已追帖':'')),
     el('strong',t.title),el('span',(t.row.text||'').slice(0,140)));
    const last=replies.at(-1);
    if(last)link.append(el('small',(last.author||'未署名')+'　'+last.text.slice(0,70)));
    list.append(link);
   }
   return;
  }
  status.textContent=selected.source;
  menu.append(button('‹ 帖子列表',()=>{if(!canChange())return;active=null;render();scroller.scrollTop=returnTop}));
  const {thread}=selected;
   const section=el('section',null,'tisya-forum-topic');
   const refs=new Map(),groups=new Map();
   nodes.set(thread.key,refs);
   list.append(section);
   for(const row of selected.lines){
    const rootPost=row===selected.row,parent=thread.lines.get(row.quote);
    const nested=!rootPost&&parent&&parent!==selected.row;
    const item=el('article',null,nested?'tisya-forum-inner':'');
    item.tabIndex=-1;
    refs.set(row.key,item);
    const group=(nested&&groups.get(parent.key))||el('div',null,'tisya-forum-group');
    if(!group.parentNode)section.append(group);
    group.append(item);groups.set(row.key,group);
    if(row.deleted){item.append(el('small',row.label+' · 已删除'));continue;}
    if(rootPost){
     item.append(el('h3',selected.title));
     if(row.author&&!row.forward)item.append(el('b',row.author));
    }else item.append(el('b',row.label+'　'+(row.author||'未署名')));
    if(parent&&(row.forward||nested)){
     const text=(row.forward?'转自 ':'回复 ')+parent.label+(parent.deleted?' · 已删除':parent.author?' · '+parent.author:'');
     const link=button(text,()=>jump(thread,parent));
     link.className='tisya-forum-quote';
     if(row.forward&&!parent.deleted)link.append(el('span',Array.from(parent.text||thread.title).slice(0,90).join('')));
     item.append(link);
    }
    if(row.text)item.append(el('p',row.text));
    const toolbar=el('div',null,'tisya-forum-tools');
    const apply=kind=>void execute({thread:thread.key,target:row.key,kind});
    for(const [kind,title,vote] of [['up','赞',1],['down','踩',-1]]){
     const b=button(title,()=>apply(kind));
     b.setAttribute('aria-pressed',String(vote===row.vote));toolbar.append(b);
    }
    if(rootPost)toolbar.append(button(selected.following?'取消追帖':'追帖',()=>apply('follow')));
    toolbar.append(button('转发',()=>editor(item,thread,row,name,'forward')),
     button(rootPost?'评论':'回复',()=>editor(item,thread,row,name,'reply')));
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
   const keys=new Map([...refs].map(([k,n])=>[n,k]));
   for(const group of new Set(groups.values())){
    const [head,...children]=group.children;
    if(!children.length)continue;
    const toggle=button('',()=>{
     if(!canChange())return;
     if(collapsed.has(headKey))collapsed.delete(headKey);else collapsed.add(headKey);
     update();
    });
    const headKey=keys.get(head);
    function update(){
     const hide=collapsed.has(headKey);
     toggle.textContent=(hide?'展开':'收起')+' '+children.length+' 条回复';
     toggle.setAttribute('aria-expanded',String(!hide));
     for(const item of children)item.hidden=hide;
    }
    toggle.className='tisya-forum-toggle';head.append(toggle);update();
   }
 }
 unsubscribe=subscribe?.(()=>{if(!busy)stale()});
 try{const data=await service.read();if(current()){view=data;render()}}
 catch(err){error(err);}
 return {dispose};
}
