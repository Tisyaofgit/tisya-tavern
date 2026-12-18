// All numbers in this workbench are synthetic and confined to the page.
const calendar={
 tide:{mode:'MONTH_FIXED',year:17,month:10,day:30,hour:23,minute:40,months_per_year:10,days_per_month:30,day_hours:24,hour_minutes:60},
 season:{mode:'SEASON_FIXED',year:4,season:4,seasons_per_year:4,days_per_season:36,day:36,day_hours:20,hour_minutes:60,hour:19,minute:40},
 leap:{mode:'MONTH_TABLE',year:2028,month:2,day:28,hour:23,minute:40,day_hours:24,hour_minutes:60,month_lengths:[31,28,31,30,31,30,31,31,30,31,30,31],leap_rule:'GREGORIAN'}
};
const definitions={
 tide:['潮历','一年十月，每月三十日。'],
 season:['四季历','一年四季，每季三十六日。一天二十小时。'],
 leap:['公历','逐月天数，按公历计算闰日。']
};
const levels=[0,80,200,360,560,800],ranks=[0,30,85,170,290];
const skills=['听潮','辨星'];
const init=()=>({xp:184,practice:[72,18],stamina:44,potions:2,minutes:0,last:'准备出发。'});
let sheets,cal,stack,section;
function resetPanel(){
 sheets=Object.fromEntries(Object.keys(calendar).map(k=>[k,{data:init(),history:[]}]));
 cal='tide';stack=sheets[cal];section='属性';
}
function meter(name,value,max,scope=''){
 return '<div class="stat"><div><span>'+name+'</span><b>'+value+'　/　'+max+'</b></div><progress aria-label="'+name+scope+'" max="'+max+'" value="'+value+'"></progress></div>';
}
function grade(n,thresholds){
 const tier=thresholds.filter(x=>x<=n).length;
 const base=thresholds[tier-1],cap=thresholds[tier];
 return {tier,text:cap?meter('经验',n-base,cap-base):'<p>已达示例上限</p>'};
}
function act(key,label,disabled=false){
 return '<button type="button" data-do="'+key+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
}
function perform(key){
 const v=stack.data,next=structuredClone(v);
 if(key==='undo'){
  if(stack.history.length)stack.data=stack.history.pop();
  return panel();
 }
 if(key==='rest'){next.stamina=Math.min(80,v.stamina+15);next.minutes+=60;next.last='休整 1 小时，体力恢复 '+(next.stamina-v.stamina)+' 点。'}
 else if(key==='drink'){
  if(!v.potions||v.stamina>=80)return;
  next.potions--;next.stamina=Math.min(80,v.stamina+25);next.last='饮用一瓶月露，体力恢复 '+(next.stamina-v.stamina)+' 点。';
 }else if(key==='0'||key==='1'){
  const index=Number(key);
  if(v.stamina<12)return;
  next.minutes+=30;next.stamina-=12;next.xp+=20;next.practice[index]+=15;
  const promoted=grade(next.xp,levels).tier!==grade(v.xp,levels).tier;
  const trained=grade(next.practice[index],ranks).tier!==grade(v.practice[index],ranks).tier;
  next.last=skills[index]+'练习了 30 分钟。体力 −12，人物经验 +20，技能经验 +15。'+(promoted?'人物升级。':'')+(trained?skills[index]+'进阶。':'');
 }else if(key==='day'){next.minutes+=calendar[cal].day_hours*60;next.last='世界时钟推移一天，人物数值保持原样。'}
 else return;
 stack.history.push(v);stack.data=next;panel();
}
function panel(){
 const v=stack.data,rank=grade(v.xp,levels),clock=new WorldClock(calendar[cal]);
 clock.advance(v.minutes);
 const tabs=['属性','背包','技能','时间历法'];
 const detail={
  '属性':'<div class="attributes">'+[['力量',61],['体质',74],['敏捷',82],['智力',65],['意志',79],['魅力',66]].map(([n,x])=>meter(n,x,100)).join('')+'</div><p class="caption">属性按世界标尺显示。人物升级后，六项数值暂时保持原值。</p>',
  '背包':'<div class="item"><div><b>月露　× '+v.potions+'</b><p>随身 · 每瓶恢复 25 点体力，最多恢复到 80。</p></div>'+act('drink','饮用一瓶',!v.potions||v.stamina>=80)+'</div><div class="item"><div><b>黄铜星盘　× 1</b><p>随身 · 辨星所用。刻度盘的背面留着一道划痕。</p></div><small>工具</small></div><div class="item"><div><b>旧海图　× 1</b><p>船舱 · 存在舱内的长匣，暂时无法取用。</p></div><small>寄存</small></div>',
  '技能':skills.map((n,i)=>{const g=grade(v.practice[i],ranks);return '<div class="item"><div><b>'+n+'　·　第 '+g.tier+' 阶</b>'+g.text+'</div>'+act(String(i),'练习半小时',v.stamina<12)+'</div>'}).join('')+'<p class="caption">每次练习消耗 12 点体力，人物经验 +20，所选技能经验 +15。跨阶后保留多出的经验。</p>',
  '时间历法':'<div class="item"><div><b>'+clock.text()+'</b><p>'+definitions[cal][1]+'</p></div>'+act('day','推移一天')+'</div><p class="caption">三份世界样例各自保留进度。切换可试跨年、换季和闰日。</p><div class="choices">'+Object.entries(definitions).map(([k,[name]])=>'<button data-cal="'+k+'" aria-pressed="'+(cal===k)+'">'+name+'</button>').join('')+'</div>'
 }[section];
 $('#player').innerHTML='<div class="char-top"><div class="art"></div><div class="id"><small>主控　/　USER</small><h2>艾黎 <span>Lv. '+rank.tier+'</span></h2><div class="place">观星台　·　'+definitions[cal][0]+'</div><button id="date" data-tab="时间历法">'+clock.text()+'　›</button>'+rank.text+meter('体力',v.stamina,80)+'</div></div>'+
 '<div class="choices">'+tabs.map(t=>'<button data-tab="'+t+'" aria-pressed="'+(t===section)+'">'+t+'</button>').join('')+'</div><div class="detail">'+detail+'</div>'+
 '<div class="receipt"><p role="status">'+v.last+'</p><div class="choices">'+act('rest','休整一小时')+act('undo','撤回上一步',!stack.history.length)+'</div></div><details><summary>查看试算规则</summary><p>人物累计经验达到 '+levels.join('、')+' 时依次升级。两项技能各自累计，门槛为 '+ranks.join('、')+'。这里的等级、物品和消耗都是试算值。撤回同时还原本次变动的时间、背包与人物数值。</p></details>';
 $('#player').onclick=e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.tab){section=b.dataset.tab;panel()}
  else if(b.dataset.cal){cal=b.dataset.cal;stack=sheets[cal];panel()}
  else perform(b.dataset.do);
 };
}
resetPanel();
show('danmaku');
