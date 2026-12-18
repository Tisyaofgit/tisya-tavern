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
  intro.append(hint('随正文共用一次生成。合批只处理有公开依据的已启用项和一条待回短信。关闭此处的项目不会删除已有世界配置。'),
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
 async function planning(){
  const view=await api.preferences(),o=view.options;
  show('场外规划');
  const cfg=el('article'),intent=field(cfg,'创作意图与本次修订',o.intent,2000,3);
  const route=choose(cfg,'规划专用连接',[['','未连接'],...view.routes.map(r=>[r.id,r.name])],o.planner?.connection??'',()=>{model.value=''});
  const model=field(cfg,'模型覆盖（可留空）',o.planner?.model,160);
  period(cfg,'每 N 轮规划 · 0 为手动',o.planEvery,v=>o.planEvery=v);
  cfg.append(check('包含场外待办的目标和行动',o.includeTasks,v=>{dirty();o.includeTasks=v}),
   check('允许下一拍引导进入正文',o.guide,v=>{dirty();o.guide=v}),
   hint('独立计费。提交世界摘要、最近四轮已采纳片段、上版规划和创作意图。勾选引导后只把本拍机会送入正文。规划保存在本档，未来安排不会自动变成事实。'));
  if(view.paused.plan)cfg.append(hint('自动规划已暂停。成功手动规划一次即可恢复。'));
  cfg.append(bar(button('保存规划设置',async()=>{
   o.planner=route.value?{connection:route.value,model:model.value}:null;o.intent=intent.value;
   await api.configure(o,view.token);await planning();notify('已保存。');
  },'primary'),button('规划一次',()=>generate('plan',view,planning))));
  panel.append(cfg);
  const plan=view.plan;
  if(!plan){panel.append(hint('尚无规划。先保存意图与连接，再点“规划一次”。'));return}
  function block(title,entries){
   const box=el('article');box.append(el('h3','',title));
   for(const [key,body] of entries)if(body)box.append(el('strong','',key),el('div','tisya-phone-arc-copy',body));
   panel.append(box);return box;
  }
  block('未来规划',[['主线',plan.主线],['当前局势',plan.局势],['下一拍',plan.引导]]);
  const next=el('article'),hook=field(next,'本拍可见引导',plan.引导,1800,3);
  next.append(hint('从章节选一拍后可改成主控看得到的线索。保存只影响下一拍，需在设置中开启引导。'),
   button('保存本拍引导',async()=>{
    await api.editPlan(JSON.stringify({...plan,引导:hook.value}),view.token);await planning();notify('已保存本拍引导。');
   }));
  panel.append(next);
  for(const [i,ch] of plan.章节.entries()){
   const chapter=block('第 '+(i+1)+' 章 · '+ch.章名,[['目标',ch.目标],...ch.分拍.map((v,j)=>['第 '+(j+1)+' 拍',v]),['高潮',ch.高潮],['转向',ch.转向]]);
   const actions=bar();
   for(const [n,beat] of ch.分拍.entries())actions.append(button('选第 '+(n+1)+' 拍',()=>{
    hook.value=beat;dirty();hook.focus();
   }));
   chapter.append(actions);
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
