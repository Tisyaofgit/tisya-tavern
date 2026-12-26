import {columnCounts,columnPlan,macroText,projectSource} from './engine/extension-topics.mjs';
export const topicLibrary=[
 ["关系推理", "从{{主控}}和搭档的一次破例推关系，再留一种同样说得通的解释。", "抓住刚发生的破例，追问一句。", "只写旁人凭哪件小事改了对两人关系的猜测。"],
 ["同人段子", "把眼前小事改成三句同人笑话，末句翻案。标明虚构。", "借一个在场物件接梗，末尾翻案。", "用一次错接话写出默契，笑点落在最后一个动作。"],
 ["细节考据", "对照两个能核对的细节，分清看见了什么、哪一步靠猜。", "只点刚发生的一个细节，别提前揭底。", "从一个物件的去向补出原场景里漏看的动作。"],
 ["CP向", "挑一句换个人说就不对味的话，写出偏爱的证据，让楼下有得争。", "抓两人的半拍默契，短促接梗。", "让一个人顺手替另一个人留个位置，别替两人定义关系。"],
 ["人物分析", "从{{主控}}舍得做和舍不得做的两件事，试着解释一个矛盾。", "用半句看出人物嘴硬或犹豫。", "让一次下意识的选择撞上这个人平常的规矩。"],
 ["反方开麦", "先认下楼里最有力的证据，再换个角度拆掉结论。", "接上一条，只反驳其中一步。", "让另一个人有理有据地误读同一个动作。"],
 ["伏笔押注", "押一个下一次能验证的猜想，讲明看到什么就认输。", "留一句能回头核对的猜想。", "留下一处可再解释的反常，停在有答案之前。"],
 ["路人目击", "从只听到半句话的围观者说起，给另一位目击者纠正的机会。", "只说这个位置真能看到的事。", "在允许出场的人物中，选最没看懂的那个来讲。"],
 ["群像接力", "追一件小事怎样经几个人的手变了意思，让最后一个人抢走笑点。", "给一直没被提到的人补一条。", "用人物轮流接手的一件事写出各自不同的习惯。"],
 ["道具证词", "让一件在场物品作证，只说它碰得到的部分，标明拟人玩笑。", "让一个物件替观众吐槽。", "固定在一个物件附近，只写它周围的人怎么动。"],
 ["回旋镖", "翻出一句能核对的旧话，看说话的人今天怎样亲手推翻它。", "在旧话应验的那一刻接梗。", "让当初定规矩的人悄悄破一次例。"],
 ["称呼考古", "比较两次有出处的称呼，追问那一次改口是说给谁听的。", "盯住称呼变了的半秒。", "让一次临时改口留下微妙的余地。"]
];
const names=['主控','互动对象','世界','来源'];
const units={forum:'帖',danmaku:'条',theater:'幕'};
const template=()=>({mode:'fixed',extra:0,free:true,rows:[]});
export function topicEditor({current:s,draft,macro={},ui,page,refresh}){
 const {el,button,row,grid,section,select,check,change}=ui,{view}=s,unit=units[view],key='columns-'+s.id;
 const box=section(key,'固定栏目与偏爱'),summary=el('small'),preview=el('small'),result=el('small');
 box.classList.add('tisya-topics-panel');
 const cfg=s.columns,actors={...macro.names},seed=macro.seed??[];
 if(view==='theater'&&(!s.cast.startsWith('player_')||s.timeline==='offstage'))actors.actor='';
 const bar=el('div',null,'tisya-topics-macros');
 let target;
 const watch=n=>{
  n.addEventListener('focus',()=>{target=n;paint()});
  n.addEventListener('input',()=>{if(target===n)paint()});
 };
 function inserts(){
  return row(...names.map(v=>button('＋ '+v,()=>{
   if(!target||!target.isConnected)target=bar.parentElement.querySelector('[data-source-field=name]');
   if(!target)return;
   const t='{{'+v+'}}';
   if(target.maxLength>0&&target.value.length-target.selectionEnd+target.selectionStart+t.length>target.maxLength)throw Error('插入后超过本字段长度。');
   target.setRangeText(t,target.selectionStart,target.selectionEnd,'end');
   target.focus();target.dispatchEvent(new target.ownerDocument.defaultView.Event('input',{bubbles:true}));
  },'storyMacro',v)));
 }
 bar.append(el('small','故事宏 · 点选输入框后插入，换世界自动换名'),inserts(),preview,
  section('macro-help','宏的写法',el('small','{{主控}} 也可写作 {{故事主控}}、{{user}}、{user} 或独立的 user。英文连写用 {user}only，保留 username、user_id、网址和代码。字面量前加反斜杠。未绑定或不可见时使用通称。')));
 function paint(){
  const projected=projectSource(s,actors);
  preview.textContent='本轮 · '+projected.name+(target&&target.dataset.sourceField!=='name'?'　'+macroText(target.value,actors,projected.name):'');
  try{
   const {total,required,weighted}=columnCounts(s),visible=Math.min(total,s.show??total);
   const list=columnPlan(projected,actors,seed,{limit:8});
   summary.textContent=(!s.enabled||!draft[view].enabled?'未启用 · ':'')+(total?'本轮 '+total+unit+' · 必出 '+required+' · 偏爱 '+weighted+' 种'+(visible<total?' · 仅显示 '+visible+unit:''):'本轮暂停')+
    (total&&cfg?.mode==='fixed'&&required>(s.posts??s.count??1)?' · 已扩至必出数':'')+
    (total&&total===required&&weighted?' · 没有抽选空位，请增加总数或加抽数':'');
   result.textContent=list?'试排　'+list.map(a=>a[0]||'随兴').join(' / ')+(total>list.length?' …':''):'';
  }catch{summary.textContent='请核对份数与栏目写法';result.textContent=''}
 }
 function field(obj,k,label,type='text'){
  const l=el('label',label),n=el(type==='textarea'?'textarea':'input');
  n.dataset.topicField=k;
  if(type==='textarea')n.rows=3;else n.type=type;
  if(type==='number'){n.min=k==='n'?'1':'0';n.step='1';n.inputMode='numeric'}else watch(n);
  n.value=String(obj[k]??'');
  let editing=false;
  n.oninput=()=>{
   const set=()=>{
    if(k==='count'&&!n.value)delete obj[k];
    else obj[k]=type==='number'?n.valueAsNumber:n.value;
   };
   if(editing)set();else change(set,false);
   editing=true;refresh();
  };
  n.onblur=()=>{editing=false};l.append(n);return l;
 }
 const setup=()=>s.columns??=template();
 const countKey=view==='forum'?'posts':'count';
 const index={forum:1,danmaku:2,theater:3}[view];
 const own=cfg?.rows??[],shared=new Map();
 const lib=topicLibrary.map(t=>({name:t[0],text:t[index]}));
 for(const v of ['forum','danmaku','theater'])for(const source of [...draft[v].sources,...draft[v].templates]){
  for(const t of source.columns?.rows??[])if(t.share&&source!==s&&!shared.has(t.name))shared.set(t.name,t.text);
 }
 const add=(name,text)=>change(()=>{
  const c=setup(),found=c.rows.find(t=>t.name===name);
  if(found){found.mode='soft';found.n=2}
  else c.rows.push({name,text,n:2,mode:'soft'});
  page.set(s.id,Math.floor((found?c.rows.indexOf(found):c.rows.length-1)/8));
 });
 const pick=(name,text)=>button('＋ '+name,()=>add(name,text),'topicAdd',name);
 box.append(summary,result,el('small','先排必出，再按相对权重抽取。份数不设固定上限，实际输出受材料和连接容量限制。合批逐号生成，不自动补跑。'));
 if(view==='theater')box.append(field(s,'count','每轮幕数 · 留空默认 1，填 0 暂停','number'));
 if(!cfg)box.append(button('按本组份数分配 · 含合批',()=>change(setup),'topicEnable'));
 if(cfg){
  const mode=select('排法',cfg.mode,{fixed:'按每轮总数',plus:'必出数 ＋ 加抽'},v=>{
   const n=columnCounts(s);
   if(v==='plus')cfg.extra=Math.max(0,n.total-n.required);
   else if((s[countKey]??1)>0)s[countKey]=n.total;
   cfg.mode=v;
  },'topicMode');
  box.append(cfg.mode==='plus'?grid(mode,field(cfg,'extra','加抽'+unit+'数','number')):mode);
  if(cfg.mode==='plus')box.append(el('small','加抽填 0 只排必出。上方每轮总量填 0 仍会暂停本组。'));
  box.append(check('随兴也参与抽取 · 权重 1',cfg.free,on=>cfg.free=on,'topicFree'));
 }
 box.append(row(button('追番三连',()=>change(()=>{
  const c=setup(),head=lib.slice(0,3).map(({name,text})=>({name,text,mode:'pin',n:1}));
  c.rows=[...head,...c.rows.filter(t=>!head.some(x=>x.name===t.name)).map(t=>t.mode==='pin'?{...t,mode:'off'}:t)];
  c.mode='plus';c.extra=0;page.set(s.id,0);
 }),'topicTrio'),button('＋ 自定义栏目',()=>{let n=1;const used=new Set(own.map(t=>t.name));while(used.has('自定义'+n))n++;add('自定义'+n,'')},'topicCustom')));
 const pos=Math.min(page.get(s.id)||0,Math.max(0,Math.ceil(own.length/8)-1));
 const rows=el('div');
 for(const t of own.slice(pos*8,pos*8+8)){
  const card=el('div',null,'tisya-topics-panel-row');
  const style=select('出现方式',t.mode,{pin:'必出',soft:'偏爱',off:'未选'},v=>{t.mode=v;t.n=v==='soft'?2:1},'topicChoice');
  card.append(field(t,'name','栏目名'),t.mode==='off'?style:grid(style,field(t,'n',t.mode==='pin'?'每轮至少几'+unit:'相对权重','number')),
   field(t,'text','本栏怎么写','textarea'),inserts(),
   check('同世界其他来源也可选用',!!t.share,v=>t.share=v,'topicShare'),
   button('移除本栏',()=>change(()=>own.splice(own.indexOf(t),1)),'topicRemove'));
  rows.append(card);
 }
 box.append(rows);
 if(own.length>8){
  const pages=row();
  for(const delta of [-1,1])if(pos+delta>=0&&(pos+delta)*8<own.length)pages.append(button(delta<0?'上一页':'下一页',()=>ui.flip(()=>page.set(s.id,pos+delta))));
  pages.append(el('small','第 '+(pos+1)+' / '+Math.ceil(own.length/8)+' 页'));box.append(pages);
 }
 const selected=new Set(own.filter(t=>t.mode!=='off').map(t=>t.name));
 box.append(el('b','内置标签 · 选中即偏爱 ×2'),row(...lib.filter(t=>!selected.has(t.name)).map(t=>pick(t.name,t.text))));
 if(shared.size)box.append(el('b','本世界共享写法'),row(...[...shared].filter(([name])=>!selected.has(name)).map(([name,text])=>pick(name,text))));
 if(cfg)box.append(button('停用分配并移除本组栏目',()=>change(()=>{delete s.columns}),'topicClear'));
 return {box,bar,watch,paint};
}
