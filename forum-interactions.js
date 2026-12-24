import {forumTopics} from './engine/forum-interactions.mjs';
const messages={
 FORUM_CHANGED:'身份、聊天或原帖已变更，请重新打开。',FORUM_UNBOUND:'请先接入当前聊天。',
 FORUM_INPUT:'请检查署名和内容。',SAVE_CONFLICT:'存档已有变化，请重新打开。'
};
export async function mountForumInteractions(root,options){
 const ui=forumView(root,options);
 await ui.load();
 return {dispose:ui.dispose};
}
function forumView(root,{service,assertCurrent,subscribe,initialTopic,onBack,snapshot=null}){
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
 let busy=false,form=null,closed=false,unsubscribe,view,active=initialTopic,onlyFollowing=false,returnTop=0;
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
  const topics=forumTopics(threads);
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
  if(!snapshot&&active===undefined&&topics.length===1)active=[topics[0].thread.key,'root'];
  const selected=topics.find(t=>t.thread.key===active?.[0]&&t.row.key===active?.[1]);
  const menu=el('div',null,'tisya-forum-bar');list.append(menu);
  if(!selected&&initialTopic&&!snapshot)return stale();
  if(!selected){
   active=null;
   const followed=topics.filter(t=>t.following);
   status.textContent=snapshot?topics[0].source:'本轮讨论';
   if(snapshot)menu.append(el('small',topics.length+' 篇帖子'));
   else for(const [flag,label] of [[false,'全部 '+topics.length],[true,'追帖 '+followed.length]]){
    const b=button(label,()=>{onlyFollowing=flag;render()});
    b.setAttribute('aria-pressed',String(flag===onlyFollowing));menu.append(b);
   }
   if(onlyFollowing&&!followed.length)list.append(el('p','还没有追帖。在帖子里点「追帖」就会收进这里。'));
   for(const t of onlyFollowing?followed:topics){
    const link=button('',()=>jump(t.thread,t.row));
    link.className='tisya-forum-card';
    const replies=t.lines.slice(1).filter(r=>!r.deleted);
    if(snapshot){
     link.append(byline(t.row.author,replies.length+' 回复'),el('strong',t.title),el('span',t.row.text.slice(0,140)));
     list.append(link);continue;
    }
    link.append(el('small',t.source+'　·　'+replies.length+' 条回复'+(t.following?'　◆ 已追帖':'')),
     el('strong',t.title),el('span',(t.row.text||'').slice(0,140)));
    const last=replies.at(-1);
    if(last)link.append(el('small',(last.author||'未署名')+'　'+last.text.slice(0,70)));
    list.append(link);
   }
   return;
  }
  status.textContent=selected.source;
  if(snapshot)menu.append(el('small',selected.lines.length-1+' 回复'));
  menu.append(button('‹ 帖子列表',()=>{if(!canChange())return;if(onBack)return onBack();active=null;render();scroller.scrollTop=returnTop}));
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
     if(!snapshot&&row.author&&!row.forward)item.append(el('b',row.author));
    }else if(!snapshot)item.append(el('b',row.label+'　'+(row.author||'未署名')));
    if(snapshot)item.append(byline(row.author,rootPost?'楼主':row.label));
    if(parent&&(row.forward||nested)){
     const text=(row.forward?'转自 ':'回复 ')+parent.label+(parent.deleted?' · 已删除':parent.author?' · '+parent.author:'');
     const link=button(text,()=>jump(thread,parent));
     link.className='tisya-forum-quote';
     if(row.forward&&!parent.deleted)link.append(el('span',Array.from(parent.text||thread.title).slice(0,90).join('')));
     item.append(link);
    }
    if(row.text)item.append(el('p',row.text));
    if(snapshot)continue;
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
 function byline(author,label){
  const bar=el('span',null,'ts-byline'),avatar=el('i',Array.from(author||'匿')[0]);
  avatar.setAttribute('aria-hidden','true');
  avatar.className='ts-color-'+(author?.codePointAt(0)%4||0);
  bar.append(avatar,el('b',author||'未署名'),el('small',label));
  return bar;
 }
 async function load(){
  unsubscribe=subscribe?.(()=>{if(!busy)stale()});
  try{const data=await service.read();if(current()){view=data;render()}}
  catch(err){error(err);}
 }
 if(snapshot){view=snapshot;render();}
 return {dispose,load,capture:()=>active?.[0]??null,restore(key){
  if(closed||!snapshot)return;
  active=snapshot.threads.some(t=>t.key===key)?[key,'root']:null;
  render();
 }};
}

// The model may put public threads directly in <extra>. These have no
// Matrix record IDs or interaction grants. Read only the projected panel,
// never reopen the raw reply or turn a source_key into write permission.
export function publicForum(template,row){
 if(row.ruleName||row.nativeHosted||row.tag?.toLowerCase()!=='forum')return null;
 const forum=template.content.firstElementChild;
 if(forum?.localName!=='forum'||template.content.childElementCount!==1||!forum.querySelector('post'))return null;
 const visible=node=>!node.hasAttribute('hidden')&&!node.hasAttribute('private')&&
  ['','public'].includes((node.getAttribute('visibility')??'').trim().toLowerCase());
 const name=(node,key,limit=100)=>node.getAttribute(key)?.trim().slice(0,limit)||'';
 const source=name(forum,'name')||row.label||'论坛',threads=[];
 const plain=node=>!!node&&visible(node)&&!node.childElementCount?node.textContent.trim():'';
 if(visible(forum))for(const post of forum.children){
  if(post.localName!=='post'||!visible(post))continue;
  const text=plain([...post.children].find(n=>n.localName==='text'));
  const headline=name(post,'title',250);
  if(!text&&!headline)continue;
  const lines=new Map([['root',{key:'root',label:'楼主',author:name(post,'author'),text}]]);
  let i=0;
  for(const child of post.children){
   if(child.localName!=='reply')continue;
   const body=plain(child);
   if(!body)continue;
   const n=name(child,'floor'),key='r'+(++i);
   lines.set(key,{key,quote:'root',label:(/^\d{1,8}$/.test(n)?n:i)+' 楼',author:name(child,'author'),text:body});
  }
  threads.push({key:'p'+threads.length,source,headline:headline||text.slice(0,60),lines});
 }
 return {threads,source};
}

export function mountPublicForum(doc,panel,row,snapshot,topic){
 const host=doc.createElement('div');host.className='tisya-forum-snapshot';
 const shadow=host.attachShadow({mode:'open'}),style=doc.createElement('style'),root=doc.createElement('section');
 style.textContent=snapshotStyle;
 root.setAttribute('aria-label',snapshot.source);
 shadow.append(style,root);panel.append(host);
 const ui=forumView(root,{snapshot,assertCurrent(){},initialTopic:topic?[topic,'root']:undefined});
 return {source:row.html,capture:()=>ui.capture(),restore:ui.restore,refresh(){},dispose(){ui.dispose();host.remove();}};
}
const snapshotStyle=`
:host{display:block;min-width:0;max-width:100%;color-scheme:light;line-height:1.55;text-align:left;white-space:normal;letter-spacing:normal;font-family:system-ui,sans-serif}
*{box-sizing:border-box}
section[aria-label]{border:1px solid #c4d3c9;border-radius:14px;overflow:hidden;background:#fffdf6;color:#153e3c;font-size:15px;overflow-wrap:anywhere}
p,h3{margin:0}
.tisya-note{padding:14px 16px 11px;font:bold 20px/1.4 var(--tisya-title-font,serif);background:#154b49;color:#fffae8}
.tisya-note:before{content:'◈';margin-right:8px;color:#efcf8d}
.tisya-forum-bar,.ts-byline{display:flex;align-items:center;gap:8px}
.tisya-forum-bar{background:#ebf1e9;min-height:38px;padding:0 16px;color:#386259}
.tisya-forum-bar button{order:-1;padding:0 8px 0 0;min-height:44px;font-weight:600}
.tisya-forum-bar small{margin-left:auto}
button{display:block;min-width:0;background:none;color:inherit;font:inherit;border:0;text-align:left;cursor:pointer;white-space:normal;overflow-wrap:anywhere}
button:focus-visible{outline:2px solid #ba753c;outline-offset:-3px}
.tisya-forum-card,.tisya-forum-group{width:100%;border-top:1px solid #d5dfd6;padding:15px 16px 17px}
.tisya-forum-card:is(:hover,:active){background:#f0f5ec}
.ts-byline{font-size:13px;color:#46645e}
.ts-byline b{font-weight:500;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:0}
.ts-byline small{margin-left:auto;flex:none;font-size:12px;color:#92512c}
i{display:grid;place-items:center;flex:none;width:28px;height:28px;font:600 14px/1 serif;color:#fff;border-radius:50%;background:#427675}
.ts-color-1{background:#995c48}.ts-color-2{background:#5a6a92}.ts-color-3{background:#7b6456}
strong,h3{display:block;font:700 17px/1.55 var(--tisya-title-font,serif);color:#153e3c;margin:9px 0 4px}
h3{margin:0 0 12px;font-size:19px}
.tisya-forum-card>span:last-child{color:#506561;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:14px;line-height:1.6}
article p{margin-top:9px;white-space:pre-wrap;color:#233e39;line-height:1.8}
`;
