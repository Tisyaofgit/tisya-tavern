import {closesTopic} from './engine/arc-design.mjs';
import {destinations} from './engine/companion-policy.mjs';

export function companionPages({el,service,show,bar,panel,hint,button,check,field,notify,pager,dirty,leave}){
 const api=service.companion;
 function choose(parent,title,options,current,fn){
  const label=el('label','',title),input=el('select');
  input.setAttribute('aria-label',title);
  for(const [value,text]of options){
   const option=el('option','',text);option.value=value;input.append(option);
  }
  input.value=current;input.onchange=()=>{dirty();fn(input.value)};
  label.append(input);parent.append(label);return input;
 }
 function period(box,title,current,fn){
  const n=field(box,title,String(current),3);n.type='number';n.min='0';n.max='999';n.step='1';
  n.setAttribute('aria-label',title);n.oninput=()=>{dirty();fn(n.value===''?0:Number(n.value))};
  return n;
 }
 async function generate(lane,view,reopen){
  if(!leave())return;
  const msg=el('article');msg.append(hint('正在请求一次辅助更新…'));
  const stop=el('button','','停止');stop.onclick=()=>{service.stop();stop.disabled=true};
  msg.append(stop);panel.prepend(msg);
  try{
   const ok=await api.run(lane,view.token);
   await reopen();notify(ok?(lane==='plan'?'规划已写入本档。':'已更新，可在回执和会话查看。'):'没有可更新的项目，未调用模型。');
  }finally{msg.remove()}
 }
 async function schedule(){
  const view=await api.preferences(),o=view.options;
  show('更新方式');
  const intro=el('article'),box=el('article'),summary=hint(''),action=el('article');
  const next=()=>{
   const n=o.every;
   summary.textContent='随正文 '+(view.queue-view.queueAux)+' 条 · 等合批 '+view.queueAux+' 条。'+(n>0?'每 '+n+' 个采纳回合最多 1 次辅助请求，距下次 '+(n-Math.max(0,view.at.count-view.base)%n)+' 轮。':'只在手动合批时请求。')+
    (o.planEvery?'场外规划另计。':'');
   if((n>0||o.planEvery)&&Number.isInteger(n)&&n>=0){
    const count=p=>p>0?Math.floor(10/p):0;
    summary.textContent+=' 从周期起点算，10 轮合批 '+count(n)+' 次，规划 '+count(o.planEvery)+' 次。空批跳过。';
   }
  };
  const inputs=[];
  function preset(dest){
   for(const [id,input]of inputs){o.views[id]=dest;input.value=dest}
   dirty();next();
  }
  intro.append(hint('随正文共用一次生成。论坛、弹幕合批时会将本轮已采纳的完整正文发给辅 API，按各组知情范围回复。关闭此处的项目会保留世界配置。'),
   bar(button('全部随正文',()=>preset('main')),button('全部合批',()=>preset('aux')),button('全关',()=>preset('off'))));
  for(const [id,label]of Object.entries(destinations)){
   const input=choose(box,label,[['main','随正文'],['aux','合批'],['off','关闭']],o.views[id],dest=>{o.views[id]=dest;next()});
   input.parentNode.className='tisya-phone-update-route';inputs.push([id,input]);
  }
  period(action,'每 N 轮合批 · 0 为手动',o.every,v=>{o.every=v;next()});next();
  action.append(summary,hint('只计已确认并保存的回合。不追补，失败暂停。保存后生效，合批沿用本机辅 API。'));
  if(view.paused.aux)action.append(hint('自动合批已暂停。处理后手动合批成功即可恢复。'));
  action.append(bar(button('保存更新方式',async()=>{await api.configure(o,view.token);await schedule();notify('已保存。')},'primary'),
   button('现在合批',()=>generate('aux',view,schedule)),button('查看回执',()=>leave()&&journal())));
  panel.append(intro,box,action);
  if(view.waiting.length){
   const queue=el('article');queue.append(el('h3','','待回短信'),hint('移出后仍可在会话中手动发送或撤回。'));
   for(const [i,q] of view.waiting.entries()){
    queue.append(hint((q.lane==='main'?'随正文 · ':'等合批 · ')+(q.preview||'原会话不可用')),
     button('移出第 '+(i+1)+' 条',async()=>{if(leave()){await api.hold(i,view.token);await schedule()}}));
   }
   panel.append(queue);
  }
 }
 async function journal(page){
  const news=await api.bulletins(page,false);show('更新回执',schedule);
  if(!news.rows.length)panel.append(hint('本页暂无可见更新。短信和归档可到对应的会话查看。'));
  for(const row of news.rows.slice().reverse()){
   const card=el('article');card.append(el('h3','','第 '+row.origin.count+' 轮'));
   for(const item of row.items)card.append(el('strong','',item.label),el('div','tisya-phone-arc-copy',item.text));
   panel.append(card);
  }
  pager(panel,news,journal);
 }
 function archivePanel(view){
  const card=el('article'),list=el('div');
  const load=button('核对正式归档',async()=>{
   const index=await api.archiveReview(view.token);
   if(!panel.contains(card))return;
   const byId=new Map(index.事件.map(e=>[e.编号,e]));
   const groups=[];
   const add=(title,rows,describe)=>{
    if(!rows.length)return;
    const group=el('details');
    group.append(el('summary','',title+' · '+rows.length));
    group.ontoggle=()=>{
     if(!group.open||group.childElementCount>1)return;
     let end=rows.length;
     const more=button('显示更早的记录',()=>draw());
     function draw(){
      more.remove();
      const first=Math.max(0,end-8);
      while(end>first){
       const [name,copy]=describe(rows[--end]);
       group.append(el('strong','',name),el('div','tisya-phone-arc-copy',copy));
      }
      if(end)group.append(more);
     }
     draw();
    };
    groups.push(group);
   };
   const lineLast=r=>byId.get(r.事件.at(-1));
   for(const k of ['主线','支线','个人线']){
    const rows=index[k].slice().sort((a,b)=>(lineLast(a)?.轮??0)-(lineLast(b)?.轮??0));
    add(k,rows,row=>{
     const e=lineLast(row);
     return [row.线+' · '+row.事件.length+' 件',e?['第 '+e.轮+' 轮',e.结果||e.经过,e.未完].filter(Boolean).join(' · '):''];
    });
   }
   for(const k of ['伏笔池','意象池']){
    add(k,index[k].slice().sort((a,b)=>a.轮-b.轮),r=>[r.名称+' · '+r.类型+' · '+r.阶段,r.已出现]);
   }
   add('事件中的意象',index.事件.filter(e=>e.核心意象),e=>['第 '+e.轮+' 轮 · '+e.段,e.核心意象]);
   add('核销',index.核销.slice().sort((a,b)=>a.轮-b.轮),r=>['第 '+r.轮+' 轮 · '+r.编号,r.阶段]);
   add('待核',index.待核,r=>[r.编号||'第 '+r.轮+' 轮',r.原因]);
   list.replaceChildren(...(groups.length?groups:[hint('本支还没有可核对的剧情记录。')]));
   load.remove();
  });
  card.append(el('h3','','本支剧情记录'),hint('只读已确认的归档。事件里的意象与已单独登记的意象分开列出。'),load,list);
  panel.append(card);
 }
 async function planning(){
  const view=await api.preferences({reviewProgress:true}),o=view.options;
  show('场外规划');
  const cfg=el('article'),intent=field(cfg,'创作意图与本次修订',o.intent,2000,3);
  const route=choose(cfg,'规划专用连接',[['','未连接'],...view.routes.map(r=>[r.id,r.name])],o.planner?.connection??'',()=>{model.value='';syncSharing(true)});
  const model=field(cfg,'模型覆盖（可留空）',o.planner?.model,160);
  const sharing=check('规划联动用户偏好',o.sharePreferences===true,v=>{dirty();o.sharePreferences=v});
  function syncSharing(reset=false){
   const toggle=sharing.querySelector('input');
   toggle.disabled=!o.design||!route.value;
   if(reset||toggle.disabled)toggle.checked=o.sharePreferences=false;
  }
  syncSharing();
  period(cfg,'每 N 轮规划 · 0 为手动',o.planEvery,v=>o.planEvery=v);
  cfg.append(check('包含场外待办的目标和行动',o.includeTasks,v=>{dirty();o.includeTasks=v}),
   check('启用设计规划、世界纲要与实施进度',o.design===true,v=>{dirty();o.design=v;syncSharing()}),
   sharing,hint('默认关闭。开启后，仅将已确认、启用且适用的文字偏好指引交给本档规划连接。偏好中的反馈原话、候选和评分不随此项发送。切换连接请先保存，再重新开启。'),
   hint('开启后先保存连接和意图，再点「规划一次」。同次生成设计、时间主线锚、未来规划与世界纲要。正常回合参考短纲要、上轮进度与本版收手记录。兑现、改道或失效的条目不再开放填写，直到修订或重新规划。'),
   hint('再规划会把本段进度、用户输入与反馈、最近四轮正文节选、最多八条已确认归档、上版底稿交给规划连接。请确认该连接可接收这些资料。'),
   check('允许下一拍引导进入正文',o.guide,v=>{dirty();o.guide=v}),
   hint('独立计费。提交世界摘要、最近四轮已采纳片段、上版规划和创作意图。仅在关闭设计规划时使用单拍引导。规划保存在本档，未来安排不会自动变成事实。'));
  if(view.paused.plan)cfg.append(hint('自动规划已暂停。成功手动规划一次即可恢复。'));
  cfg.append(bar(button('保存规划设置',async()=>{
   o.planner=route.value?{connection:route.value,model:model.value}:null;o.intent=intent.value;
   await api.configure(o,view.token);await planning();notify('已保存。');
  },'primary'),button('规划一次',()=>generate('plan',view,planning))));
  panel.append(cfg);
  if(view.progress){
   const item=view.progress;
   const form=el('article');form.append(el('h3','','纲要实施进度表 · 第 '+item.at.count+' 轮'),
    hint(item.issue?'自动记录未通过。正文已保留，请按原文补记。':'只记录本轮确实写出的变化。保存后供后续规划参考，不改正文或正史。'));
   const rows=el('div'),items=[],review=view.review;
   const parts=input=>input.value.split(/[、,，\s]+/).filter(Boolean);
   if(review){
    if(item.input)form.append(el('strong','','本轮输入'),el('div','tisya-phone-arc-copy',item.input));
    if(!review.paragraphs)form.append(hint('本轮成稿与段号无法核对，请先查看聊天原文。'));
   }
   function add(data={}){
    const card=el('fieldset'),entry={card};
    entry.topic=choose(card,'条目编号',item.topics.map(t=>[t.编号,t.编号+' · '+t.节点.join('、')]),data.条目??item.topics[0].编号,dirty);
    entry.status=choose(card,'实施状态',['铺垫','推进','兑现','受阻','改道','失效'].map(k=>[k,k]),data.状态??'推进',dirty);
    entry.change=field(card,'实际变化',data.变化,480,3);
    entry.numbers=field(card,'成稿段号（共 '+item.paragraphs+' 段）',data.段号?.join('、'),480);
    entry.nodes=field(card,'相关节点编号',data.关联节点?.join('、'),360);
    entry.open=field(card,'未决、偏离或新条件',data.未决,480,2);
    const warning=hint('这条已经收手，但未决栏还有内容。若接下来是另一件事，请把它写进反馈。');
    const syncWarning=()=>{warning.hidden=!closesTopic(entry.status.value)||!entry.open.value.trim()};
    entry.status.addEventListener('change',syncWarning);entry.open.addEventListener('input',syncWarning);
    syncWarning();card.append(warning);
    if(review){
     const target=hint(''),box=el('details'),label=el('summary','','核对所引段落与结尾'),excerpt=el('div');
     box.append(label,excerpt);card.append(target);
     if(review.paragraphs)card.append(box);
     const syncTarget=()=>{
      const goal=review.targets?.find(t=>t.编号===entry.topic.value);
      target.hidden=!goal;target.textContent=goal?'收手条件　'+goal.收手:'';
     };
     const syncExcerpt=()=>{
      excerpt.replaceChildren();
      if(!box.open||!review.paragraphs)return;
      const last=review.paragraphs.length,numbers=parts(entry.numbers).map(Number);
      const chosen=new Set(numbers.filter(n=>Number.isInteger(n)&&n>=1&&n<=last));
      if(numbers.some(n=>!chosen.has(n)))excerpt.append(hint('有段号超出本轮成稿，请核对。'));
      if(!chosen.size)excerpt.append(hint('填入段号后可在这里对照成稿。'));
      for(const n of [...chosen].sort((a,b)=>a-b)){
       excerpt.append(el('strong','',n===last?'第 '+n+' 段 · 结尾':'第 '+n+' 段'),el('div','tisya-phone-arc-copy',review.paragraphs[n-1]));
      }
      if(!chosen.has(last))excerpt.append(el('strong','','结尾 · 第 '+last+' 段'),el('div','tisya-phone-arc-copy',review.paragraphs[last-1]));
     };
     entry.topic.addEventListener('change',syncTarget);syncTarget();
     box.addEventListener('toggle',syncExcerpt);entry.numbers.addEventListener('input',syncExcerpt);
    }
    card.append(button('移除此行',()=>{card.remove();dirty()}));items.push(entry);rows.append(card);
   }
   item.rows.forEach(add);
   form.append(rows,item.topics.length?button('添一条进度',()=>{add();dirty()}):hint('这一轮没有可填条目。仍可单独保存反馈。'));
   const note=field(form,'给下次规划的反馈',item.note,2000,2);
   form.append(button('保存进度与反馈',async()=>{
    const changes=items.filter(r=>rows.contains(r.card)).map(r=>({条目:r.topic.value,状态:r.status.value,变化:r.change.value,段号:parts(r.numbers).map(Number),未决:r.open.value,关联节点:parts(r.nodes)}));
    await api.editProgress(changes,note.value,view.token);await planning();notify('进度与反馈已保存。');
   }));panel.append(form);
  }
  const plan=view.plan;
  if(o.design)archivePanel(view);
  if(!plan){panel.append(hint('尚无规划。先保存意图与连接，再点“规划一次”。'));return}
  function block(title,entries){
   const box=el('article');box.append(el('h3','',title));
   for(const [key,body] of entries)if(body)box.append(el('strong','',key),el('div','tisya-phone-arc-copy',body));
   panel.append(box);return box;
  }
  let finished=false;
  if(view.design){
   const d=view.design,done=[...new Set(view.outline.已落实??[])],closed=new Set(view.closed?.map(t=>t.条目));
   const available=view.outline.条目.filter(t=>!closed.has(t.编号));
   finished=closed.size>0&&!available.length;
   if(done.length)block('近期已完成 · 立纲时',done.map((s,i)=>[String(i+1),s]));
   if(available.length)block('本版仍可推进',available.map(t=>[t.编号+' · '+t.方向,[t.条件,'收手条件　'+t.收手].join('\n')]));
   if(finished)panel.append(hint('本版条目已全部收手。可以继续自由行动，或按需要再规划。'));
   if(view.closed?.length)block('本版已收手',view.closed.map(t=>[t.条目+' · '+t.状态,t.变化]));
   block('场外创作设计',[['本段复盘',d.复盘],['全书大纲',d.整卷],['子纲 · 本段故事',d.本段],['照应',d.照应]]);
   for(const n of d.时间主线锚)block('时间主线锚 · '+n.编号,Object.entries(n).filter(([key])=>key!=='编号'));
   const ref=el('article');ref.append(el('h3','','世界纲要'),hint('只保留执笔可以看到的材料。规划中的未定事项不作事实。'));
   const sheet=field(ref,'短纲要原文',JSON.stringify(view.outline,null,2),4800,12);
   ref.append(button('保存世界纲要',async()=>{await api.editOutline(sheet.value,view.token);await planning();notify('世界纲要已保存。')}));
   panel.append(ref);
  }
  if(!finished)block(view.design?'近期目标与局势':'未来规划',[[view.design?'近期目标':'主线',plan.主线],['当前局势',plan.局势],['下一拍',plan.引导]]);
  const next=el('article'),hook=field(next,'本拍可见引导',plan.引导,1800,3);
  next.append(hint('从章节选一拍后可改成主控看得到的线索。保存只影响下一拍，需在设置中开启引导。'),
   button('保存本拍引导',async()=>{
    await api.editPlan(JSON.stringify({...plan,引导:hook.value}),view.token);await planning();notify('已保存本拍引导。');
   }));
  if(!o.design)panel.append(next);
  for(const [i,ch] of plan.章节.entries()){
   const chapter=block((view.design?'细纲 · ':'')+'第 '+(i+1)+' 章 · '+ch.章名,[['目标',ch.目标],...ch.分拍.map((v,j)=>['第 '+(j+1)+' 拍',v]),['高潮',ch.高潮],['转向',ch.转向]]);
   const actions=bar();
   for(const [n,beat] of ch.分拍.entries())actions.append(button('选第 '+(n+1)+' 拍',()=>{
    hook.value=beat;dirty();hook.focus();
   }));
   if(!o.design)chapter.append(actions);
  }
  for(const f of plan.伏笔)block('伏笔',Object.entries(f));
  for(const {姓名,...p}of plan.人物)block(姓名||'场外人物',Object.entries(p));
  const edit=el('details');edit.append(el('summary','','校对与修改规划'));
  const area=field(edit,'规划原文',JSON.stringify(plan,null,2),48000,12);
  edit.append(button('保存修改',async()=>{await api.editPlan(area.value,view.token);await planning();notify('本档规划已更新。')}));
  panel.append(edit);
 }
 return {schedule,planning,journal};
}
