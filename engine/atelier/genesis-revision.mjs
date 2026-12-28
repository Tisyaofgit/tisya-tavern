// Author-selected editing notes. No change to defaults, routing or the preset.
export const directions=[
 ['改变约定','从双方对同一句话的理解差别入手。让一个人把话说得更准，另一个人据此改变要求。先前图方便省下的那句话，最后让谁多担了什么？把代价留在双方的约定里。'],
 ['改变用法','挑一样已经在场、有人还得用的东西。两个人的用法在哪里相冲？让人物亲手取舍其中一项用途。把余波留在这件东西上，写到它再被使用的那一刻。'],
 ['改变知情','找出两人各自能作证的一小段事实。让其中一个人决定只证实哪一部分，对方因此换个做法。把不便落在作证的人还须亲自查清什么，别凭空扩大知情。']
]
export const principle='保留已定事实、时间、知情范围与人物脾性。档案里的往事只作判断依据。让人当下的选择造成后果，别另添意外支付代价。只交原定内容。'
export const variationRule='先换掉两人为什么非得打交道。把旧稿中重复的起因、应对和余波整条让开，别用近义道具或换个数重演。沿用现场未了的事，不得靠新增的关系、授权或私下传递资料来凑因果。让选择本身留下不便。来历用来校准时序，台词无需交代设定。'

// Literal clues only. Numbers are useful even when shorter than a phrase.
// Bound input and output. No comparison against unselected records.
const compact=s=>s.slice(0,8000).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const quantities=s=>new Set(s.slice(0,8000).normalize('NFKC').match(/[零〇一二三四五六七八九十百千万两\d]{2,}(?:分钟|小时|星期|个月|秒|天|年|次|米|元|块|人|趟)/gu)||[])
export function repeatedDetails(a,b){
 const x=compact(a),y=compact(b),phrases=[],numbers=[]
 if(!x||!y)return {same:false,phrases,numbers}
 const seen=quantities(a)
 for(const w of quantities(b))if(seen.has(w)&&numbers.length<6)numbers.push(w)
 const chunks=new Set(),width=8
 const left=Array.from(x),right=Array.from(y)
 for(let i=0;i+width<=left.length;i++)chunks.add(left.slice(i,i+width).join(''))
 for(let i=0;i+width<=right.length&&phrases.length<6;i++){
  const w=right.slice(i,i+width).join('')
  if(!chunks.has(w))continue
  if(!phrases.includes(w))phrases.push(w)
  i+=width-1
 }
 return {same:x===y,phrases,numbers}
}
export function revisionAdvice(i,avoid='',keep='',frame=''){
 if(!Number.isInteger(i)||!directions[i])throw Error('请选择改写方向')
 const old=avoid.trim(),required=keep.trim()
 return principle+(required?'本栏保留「'+required+'」':'')+
  (old?variationRule+'本轮避开已用安排「'+old+'」':'')+directions[i][1]+
  (frame.trim()?'上一稿的惯用画面「'+frame.trim()+'」。本次换一个人先动手，另找一个现场动作起笔，收在对方因这次选择而改变的做法上。':'')
}
export function compareNotice(data,esc){
 const text=[...data.numbers,...data.phrases].join('、')
 return (data.same?'<em>去掉标点和空白后文字相同。</em>':'')+
  (text?'<p>相同细节　'+esc(text)+'</p>':'')+
  '<small>只查字面。对照事情因何而起、谁改变了决定、最后谁承担后果。特意的照应可以保留。</small>'
}
// Report omissions after the existing reader and locks have filtered candidates.
export function repairReview(d,rows,keys,list){
 const requested=new Set(keys),changed=new Set(list.map(x=>x.key)),waiting=[]
 for(const {key,label} of rows)if(requested.has(key)&&d.cells[key]?.status==='return'&&!changed.has(key))waiting.push(label)
 return {waiting}
}
export const waitingNotice=(waiting,esc)=>waiting.length?
 '<p role="status">仍待返修 · '+esc(waiting.join('、'))+'。这些栏没有可采用的新值，仍保留退回状态。</p>':''

export function revisionPanel({root,esc,button,option}){
 let focus
 function clear(){focus?.el.remove();focus=null}
 function open(d,key,card,locked){
  const c=d.cells[key]
  if(!card||!c?.value?.trim()||c.status==='omit')throw Error('请先填写本栏')
  if(focus)focus.el.remove()
  const el=card.ownerDocument.createElement('div')
  el.className='gs-card'
  const history=c.history.map((x,i)=>x.value?option(String(i),'旧稿 '+(i+1),''):'').reverse().join('')
  el.innerHTML='<div class="gs-line"><b>换路对读</b>'+button('closeRevision','收起')+'</div>'+
   '<small>只在本页比对，离开或重绘会清空临时内容。对照稿不会写入意见。</small>'+
   (history?'<label>同栏历史<select data-old-version>'+option('','粘贴另一稿','')+history+'</select></label>':'')+
   '<textarea data-alternate rows="5" maxlength="8000" aria-label="另一稿" placeholder="粘贴要对照的另一稿"></textarea>'+
   button('checkRevision','找相同细节')+'<div data-repeat role="status"></div>'+
   (locked?'<small>过稿栏只读。如要改稿，请先重新编辑。</small>':
    '<label>哪些事实、声音或呼应必须保留？<textarea data-retain rows="2" maxlength="400"></textarea></label>'+
    '<label>哪条安排已经用过？<textarea data-avoid rows="2" maxlength="400" placeholder="谁来求什么，怎样应对，留下什么后果"></textarea></label>'+
    '<label>反复出现的开头或收尾（可空）<textarea data-frame rows="2" maxlength="300"></textarea></label>'+
    '<label>这次从哪里改？<select data-direction>'+directions.map(([label],i)=>option(String(i),label,'0')).join('')+'</select></label>'+
    button('makeRevision','拟一条修改意见')+
    '<div data-revision-preview hidden><label>拟写意见，可编辑<textarea data-advice rows="6" maxlength="2000"></textarea></label>'+
    '<small>采用后追加到本栏意见，可在返修预览中看到。不会自动打回或发送。</small>'+button('takeRevision','追加到本栏意见','main')+'</div>')
  card.appendChild(el)
  focus={d,key,el,c,locked,status:c.status,value:c.value,note:c.note}
  el.querySelector('[data-old-version]')?.addEventListener('change',e=>{
   el.querySelector('[data-alternate]').value=c.history[e.target.value]?.value||''
   reset()
  })
  const reset=()=>{
   if(focus?.el!==el)return
   focus.details=null;el.querySelector('[data-repeat]').textContent=''
  }
  el.addEventListener('input',e=>{
   if(e.target.matches('[data-alternate]'))reset()
   if(e.target.matches('[data-avoid],[data-retain],[data-frame],[data-direction]'))el.querySelector('[data-revision-preview]').hidden=true
  })
  el.scrollIntoView({block:'nearest'})
 }
 function current(d){
  return focus?.d===d&&root.contains(focus.el)&&focus.c===d.cells[focus.key]&&focus.c.status===focus.status&&
   focus.c.value===focus.value&&focus.c.note===focus.note
 }
 function act(d,op){
  if(op==='closeRevision'){clear();return false}
  if(!current(d))throw Error('本栏已变，请重新打开对读')
  const {c,el,locked}=focus,find=k=>el.querySelector('[data-'+k+']')
  if(op==='checkRevision'){
   const other=find('alternate').value
   if(!other.trim())throw Error('请选择旧稿或粘贴另一稿')
   focus.details=repeatedDetails(c.value,other)
   find('repeat').innerHTML=compareNotice(focus.details,esc)
   return false
  }
  if(locked||['pass','omit'].includes(c.status))throw Error('已锁定的栏只能对读')
  if(op==='makeRevision'){
   find('advice').value=revisionAdvice(Number(find('direction').value),find('avoid').value,find('retain').value,find('frame').value)
   find('revision-preview').hidden=false
   return false
  }
  if(op!=='takeRevision'||find('revision-preview').hidden)throw Error('请先预览修改意见')
  const extra=find('advice').value.trim()
  if(!extra||c.note.includes(extra))throw Error('请填写新的修改意见')
  const note=[c.note,extra].filter(Boolean).join('\n')
  if(note.length>2000)throw Error('合并后超过 2000 字，请缩短修改意见')
  const input=el.parentElement.querySelector('textarea[data-edit^="note:"]')
  if(!input||input.value!==c.note)throw Error('本栏已变，请重新打开对读')
  c.note=note;input.value=note;input.closest('details').open=true
  clear();input.scrollIntoView({block:'nearest'})
  return true
 }
 function stats(d){
  if(!focus||!current(d))return null
  const x=focus.details
  return {compared:!!x,same:!!x?.same,phrases:x?.phrases.length||0,numbers:x?.numbers.length||0}
 }
 return {open,act,stats,clear}
}

// Short Han names only for the near-sound heuristic. This is an editing clue,
// never an identity key, a pronunciation dictionary or a replacement rule.
const soundHints=new Map()
for(const group of [
 '安岸桉','柏白百','彬斌滨宾','冰兵炳','辰晨宸陈尘','成诚程城承澄','春椿','丹单旦','东冬栋','峰锋丰枫风',
 '涵寒韩翰汉晗','浩皓昊豪郝','和何禾河贺鹤','华花画桦','辉慧惠卉晖','佳嘉家贾加','建健剑简','洁杰捷婕桀',
 '金锦瑾津今进晋','晶京静景靖井璟菁','君俊军均钧峻骏','岚兰蓝澜','丽莉力立黎李理利礼栗','琳林霖麟临',
 '凌玲灵铃菱','露陆路鹿璐','律绿吕旅','梅美玫眉','明铭茗鸣','宁凝柠','萍平苹','琪琦祺奇启齐绮棋','青清晴卿庆',
 '然冉染','瑞睿蕊锐','珊山姗衫','诗石时世施师史士','舒淑书树叔','苏素宿','婷庭廷亭','童桐彤同',
 '伟薇唯维威玮韦魏蔚','文雯纹闻温','熙希溪曦西惜兮夕汐熹','晓小肖萧潇笑筱','心欣新馨鑫辛信昕','星兴幸醒',
 '秀修绣','徐许旭绪栩煦需','轩宣萱璇玄炫','雪学薛','言妍颜彦燕延炎严宴烟晏岩','杨阳洋扬央漾',
 '一亦意依怡逸易伊艺仪宜毅奕弈懿翊忆','英映莹盈颖影樱','云芸允韵昀','雨宇羽于瑜余渝俞郁昱玉煜语予裕',
 '元源原圆媛远苑','真珍贞甄臻祯振震镇桢','知智志之芝芷直治','朱珠竹祝主','钟中忠仲'
])for(const ch of group)soundHints.set(ch,group[0])
function formOf(label){
 const key=label.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ')
 const han=/^\p{Script=Han}{2,3}$/u.test(key)&&!/(老师|先生|女士|班长|队长|主任|导演|师傅|经理|记者|前辈|小姐|哥哥|姐姐|叔叔|同学|医生|大夫|老板|师父|大哥|大姐)$/u.test(key)
 const syllables=han?[...key]:[]
 const sounds=syllables.map(c=>soundHints.get(c)||c)
 return {label,key,sound:sounds.join(''),given:syllables.slice(1).join(''),tail:sounds.slice(1).join('')}
}
export function nameReview(current,prior=[]){
 const take=list=>[...new Set(list.filter(x=>typeof x==='string'&&x.trim()).map(s=>s.trim()))]
 const a=take(current),b=take(prior),limit=96
 const now=a.slice(0,limit).map(formOf),seen=b.slice(0,limit).map(formOf),hits=[]
 const partial=a.length>limit||b.length>limit
 for(const x of now){
  for(const y of seen){
   const reason=x.key===y.key?'同名或同一人':x.sound&&x.sound===y.sound?'读音可能相近':
    x.given&&x.given===y.given?([...x.given].length===1?'末字相同':'换姓后名字相同'):
    x.tail&&x.tail===y.tail?([...x.tail].length===1?'末字读音相近':'名字的读音相近'):''
   if(reason){
    if(hits.length===8)return {hits,partial:true}
    hits.push({name:x.label,other:y.label,reason})
   }
  }
  if(!seen.some(y=>x.key===y.key))seen.push(x)
 }
 return {hits,partial}
}
