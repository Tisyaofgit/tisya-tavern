// A01-28 … 31. Standalone, deterministic design fixture. All minutes use the same local day.
export const stages = [730,1020,1050,1110,1200,1260,1980]
export const defaults = Object.freeze({
  atMarket:true, letter:'early', witness:false, publicCopy:false, desk:'relief',
  reply:'ask', work:'good', signature:'name', say:'quiet'
})
export const choices = {
  atMarket:[true,false], letter:['early','edge','late','lost'], witness:[false,true], publicCopy:[false,true],
  desk:['same','relief','empty'], reply:['ask','yes','no','wait'],
  work:['good','late','failed'], signature:['name','shop'], say:['quiet','correct']
}
export function settings(p={}) {
  const v={...defaults,...p}
  for (const [k,x] of Object.entries(v)) if (!choices[k]?.includes(x)) throw Error('OPTION')
  return v
}
export function moment(n) {
  return (n>=1440?'次日 ':'')+[Math.floor(n/60)%24,n%60].map(x=>String(x).padStart(2,'0')).join(':')
}
// The small ledger is a fixture, not a second persistence path. The same event can
// have several permitted observations. Private reasons have no public count.
export function start(p={}, branch='main') {
  return {p:settings(p),branch,now:705,events:[],effects:[],receipts:[],blocked:false}
}
function has(s,k){return s.events.some(e=>e.id===k)}
function report(s,t,id,label,views={},meta={}) {
  if (has(s,id)) throw Error('DUPLICATE_OCCURRENCE')
  s.events.push({t,id,label,views,...meta})
}
function effect(s,t,source,kind) {
  if(!has(s,source)) throw Error('NO_BASIS')
  if(s.effects.some(e=>e.source===source&&e.kind===kind)) return false
  s.effects.push({t,source,kind})
  return true
}
function timetable(p) {
  const note={early:960,edge:1020,late:1170,lost:Infinity}[p.letter]
  const need=705+Number(cross([1275],1,4).first)
  const jobs=[
    [720,'rumor'],[730,'echo'],[need,'request'],[note,'note'],[970,'witness'],
    [note+20,'post'],[1020,'cut'],[1050,'door'],[1050,'answer'],
    [1080,'return'],[1085,'review'],[1090,'roster'],[1095,'verify'],[1100,'expiry'],
    [1110,'start'],[1170,'finish'],[1185,'inspect'],[1200,'close'],[1205,'late'],
    [1245,'hang'],[1260,'depart'],[1980,'echo2']
  ]
  // Cutoffs precede a same-minute delivery. Other ties use the declared causal order.
  return jobs.filter(([t])=>Number.isFinite(t)).sort((a,b)=>a[0]-b[0]||
    Number(['cut','expiry','close'].includes(b[1]))-Number(['cut','expiry','close'].includes(a[1])))
}
function step(s,t,key) {
  const p=s.p, did=k=>has(s,k)
  const log=(label,views,meta)=>report(s,t,key,label,views,meta)
  const rumor={claim:'gift',version:'girl',root:'shop-boy'}
  const named=did('note')||did('witness')
  switch(key){
   case 'rumor':
    log('伙计把送样人当作绣者，告诉婆婆和船夫。',{boat:'伙计说，那方燕子是送样的姑娘绣的。'},
      {...rumor,from:'boy',heard:['pear','boat']})
    break
   case 'echo':
    if(!p.atMarket){log('婆婆又讲给船夫。账房临时换了路。',{boat:'婆婆又给你讲了一遍。她说是听那伙计讲的。'},
      {...rumor,from:'pear',heard:['boat']});break}
    log('婆婆又讲给船夫和账房。船夫只听，没应声。',{boat:'卖梨的婆婆也讲了一遍。她说是听那伙计讲的。',clerk:'卖梨的婆婆说，送样的姑娘会绣燕子。'},
      {...rumor,from:'pear',heard:['boat','clerk']})
    break
   case 'request':
    if(!p.atMarket){log('夜校也需要认船的记号。账房没有绣铺的线索，先备白纸。',{school:'今晚得给孩子们认船，先拿一张白纸来。'});break}
    log('账房把线索报给先生。夜校借来原样，打听绣者。',{clerk:'你把梨摊上的话告诉了先生。',school:'账房报来一条线索，借了原样。先生想在灯罩上添一只这样的燕子。',boat:'夜校来量船头那盏旧灯了。'})
    break
   case 'note':
    if(!p.atMarket)break
    log('夜校收到青禾的工簿摘页，按样号具名。',{school:'青禾在摘页上按样号列明了绣者是阿满。'},
      {claim:'gift',version:'artisan',root:'workshop',from:'shop',heard:['clerk']})
    break
   case 'witness':
    if(p.atMarket&&p.witness)log('另一位见证人当面认出原样，作独立说明。',{school:'当日坐在绣架旁描花样的人，认出这是阿满绣的那方。'},
      {claim:'gift',version:'artisan',root:'designer',from:'designer',heard:['clerk']})
    break
   case 'post':
    if(p.publicCopy&&did('note'))log('青禾另准公开署名，婆婆与船夫听到更正，工簿原文仍留校内。',
      {boat:'有人念了青禾准许贴出的那句更正。原先那方帕子，阿满绣的。'},
      {claim:'gift',version:'artisan',root:'workshop',from:'clerk',heard:['pear','boat']})
    break
   case 'cut':
    if(!did('request')||!p.atMarket)break
    if(named)report(s,t,'offer','截单前已核名。夜校向阿满发一份邀约。',{school:'这班信船捎去一张请阿满接活的帖子。'})
    else log('到点仍缺具名依据，只寄问名条。',{school:'写给青禾绣铺的条子只有一句，烦请告知绣者姓名。'})
    break
   case 'door':
    if(!did('cut')&&!did('offer'))break
    if(did('offer'))log('邀约送到。本人现在可以回答。',{man:'夜校想请你绣一只船灯上的燕子。请帖上只写了你的名字。'})
    else log('绣铺收到问名条。',{man:'夜校在打听，先前那方燕子是谁绣的。'})
    break
   case 'answer':
    if(!did('offer'))break
    if(p.reply==='ask'){s.blocked=true;break}
    if(p.reply==='wait')log('本人明确选了今晚不回话。',{man:'你决定今晚先不回这封信。'})
    else log(p.reply==='yes'?'阿满在回帖上按了印。':'阿满婉谢了这趟急活。',{man:p.reply==='yes'?'你把盖了印的回帖交给船家。':'你托船家把谢辞送了回去。'})
    break
   case 'return':
    if(did('answer')&&p.reply!=='wait')log('夜校收到回帖。',{school:p.reply==='yes'?'回帖上有阿满的印。':'他回了信，今晚不接。'})
    break
   case 'review':
    if(did('return')&&p.reply==='yes')log('值班人已核本案的回帖。',{school:'经手人核过了原帖、当事人和数量。'})
    break
   case 'roster':
    if(!did('review'))break
    if(p.desk==='same') {
      report(s,t,'signed','原班当值人复核并签发。',{school:'签讫，用去一个名额。'})
      effect(s,t,'signed','slot')
    }else log('经手人交班，旧班核验保留，签署权随班次结束。',{school:'原班交了钥匙。新班须自己看过这笔活。'})
    break
   case 'verify':
    if(!did('roster')||p.desk!=='relief')break
    log('接班人按本案重验，阿满不必再按印。',{school:'接班人重新核过这张回帖。'})
    report(s,t,'signed','接班人签发。',{school:'签讫，用去一个名额。'})
    effect(s,t,'signed','slot')
    break
   case 'expiry':
    if(did('offer')&&!did('signed'))log('签发期满，未用名额。',{school:'这一班没有签成。'})
    break
   case 'start':
    if(did('signed'))log('签好的凭帖送到，阿满开工。',{man:'凭帖到了，灯罩也到了。你可以动针了。'})
    else if(did('offer')&&p.reply==='yes')log('送来逾期通知，未开工。',{man:'夜校递来消息，今晚的凭帖没签下来。'})
    break
   case 'finish':
    if(did('signed'))log('灯罩离开绣铺，走水路送验。',{man:'你把灯罩卷进一张油纸，交给来取的人。'})
    break
   case 'inspect':
    if(!did('finish')||p.work==='late')break
    if(p.work==='failed')log('试灯时布面洇色，退回。保留做过的工。',{school:'红线洇开了。经办人写下返工的理由。'})
    else {
      report(s,t,'accepted','实物核收。此单的校内声望只结一次。',{school:'经办人验过灯罩，签了收据。'})
      effect(s,t,'accepted','standing')
    }
    break
   case 'close':
    if(did('finish')&&!did('accepted'))log('当晚验收截止，未取得声望。',{school:'今夜没能收下新灯罩。'})
    break
   case 'late':
    if(did('finish')&&p.work==='late')log('迟到的包裹登记待议，未追认。',{school:'迟到五分钟。收件人收好包裹，留待明天再议。'})
    break
   case 'hang':
    if(did('accepted')) {
      const credit=p.signature==='name'
      log('船夫与孩子看见新灯罩，读到'+(credit?'阿满的名字。':'青禾铺号。'),
        {boat:credit?'灯脚缝了两个字，阿满。':'灯脚缝着青禾绣铺四个字。',school:'灯罩挂上船头了。'},
        {claim:'lamp',version:credit?'artisan':'shop',root:'label',from:'maker',heard:['boat','child']})
    }else log('照旧用纸灯。孩子在灯边系了一条红绳。',{boat:'孩子在旧灯旁系了一条红绳。'})
    break
   case 'depart':
    log('末班船照常开走。',{boat:'最后一个孩子跨过跳板，船离了岸。'})
    break
   case 'echo2': {
    const visible=did('accepted')&&p.signature==='name'
    if(did('finish'))report(s,t,'receipt',did('accepted')?'阿满次日拿到收据。':'阿满次日拿到回信。',{man:did('accepted')?'夜校的回单上写着，灯罩一件，验收。':p.work==='late'?'信上写着，过了收件的时辰，另候消息。':'信上写着，洇色，烦请重做。'})
    if(visible){
      log('孩子凭灯脚的名字来找阿满。求认计划得到本人可知的回应。',{man:'一个孩子来找你，说他在船上认得了你的名字。'},
        {claim:'lamp',version:'artisan',root:'label',from:'child',heard:['man']})
      effect(s,t,key,'recognition')
    } else if(did('accepted'))log('孩子只认得铺号，来绣铺找那位师傅。',{man:'孩子指着招牌问，昨晚的燕子是哪一位师傅绣的？'},
        {claim:'lamp',version:'shop',root:'label',from:'child',heard:['man']})
    if(did('post')&&p.say==='correct')report(s,t,'reply','婆婆碰见伙计，当面改口。',{boat:'婆婆在渡口喊住卖货的伙计，把听来的更正告诉了他。'},
      {claim:'gift',version:'artisan',root:'workshop',from:'pear',heard:['boy','boat']})
    break
   }
  }
}
export function advance(snapshot,until,op,branch=snapshot.branch,failAt='') {
  if(branch!==snapshot.branch)throw Error('STALE_BRANCH')
  if(!Number.isSafeInteger(until)||until>1980||!op)throw Error('RANGE')
  const seen=snapshot.receipts.find(r=>r.op===op)
  if(seen) {
    if(seen.until!==until)throw Error('CONFLICT')
    return snapshot
  }
  if(until<snapshot.now)throw Error('REWIND')
  if(snapshot.blocked)return snapshot
  const s=JSON.parse(JSON.stringify(snapshot))
  for(const [t,k]of timetable(s.p)){
    if(t<=snapshot.now||t>until)continue
    step(s,t,k)
    if(k===failAt)throw Error('INTERRUPTED')
    if(s.blocked){s.now=t;break}
  }
  if(!s.blocked)s.now=until
  s.receipts.push({op,until})
  return s
}
// A fresh branch inherits the elapsed facts, not pending operations.
// This fixture permits varying only the reply at its decision point.
export function answer(snapshot,reply,branch) {
  if(!snapshot.blocked||reply==='ask'||!branch||branch===snapshot.branch)throw Error('DECISION')
  const s=JSON.parse(JSON.stringify(snapshot))
  s.branch=branch;s.p=settings({...s.p,reply});s.receipts=[];s.blocked=false
  step(s,s.now,'answer')
  return s
}
export function count(s,claim,version) {
  const matches=s.events.filter(e=>e.claim===claim&&e.version===version)
  const all=key=>[...new Set(matches.flatMap(e=>e[key]))]
  return {speakers:all('from').length,people:all('heard').length,receipts:matches.reduce((a,e)=>a+e.heard.length,0),roots:all('root').length}
}
export function readAs(s,viewer) {
  return s.events.flatMap(e=>Object.hasOwn(e.views,viewer)?[{t:e.t,text:e.views[viewer]}]:[])
}
export function evaluate(s) {
  const did=k=>has(s,k)
  return {
    invitation:did('offer'), signed:did('signed'), accepted:did('accepted'),
    recognition:s.effects.some(e=>e.kind==='recognition'),
    known:did('witness')||did('note'), heard:did('post'),
    wait:s.blocked, reason:s.blocked?'ask':did('accepted')?'accepted':did('inspect')?'failed':did('close')?'late':
      did('signed')?'signed':did('expiry')?s.p.reply==='no'?'declined':s.p.reply==='wait'?'silent':'vacant':
      did('offer')?'pending':did('cut')?'inquiry':did('request')&&!s.p.atMarket?'paper':'open'
  }
}
// Constant rate expressed as exact integer units per hour, measured in minutes.
// Store one rational balance (denominator 60), not the rounded UI value.
export function cross(parts,rate=1,target=1) {
  if(![rate,target,...parts].every(Number.isSafeInteger)||rate<1||target<1||parts.some(n=>n<0))throw Error('RATES')
  let amount=0n,at=0n,first=null
  const per=BigInt(rate),limit=60n*BigInt(target)
  for(const n of parts){
    const end=at+BigInt(n)
    if(first===null&&amount+per*BigInt(n)>=limit)first=at+(limit-amount+per-1n)/per
    amount+=per*BigInt(n);at=end
  }
  return {numerator:String(amount),denominator:60,first:first===null?null:String(first)}
}
