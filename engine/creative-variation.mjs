// Literal clues only. Numbers are useful even when shorter than a phrase.
// Bound input and output. No comparison against unselected records.
const limit=8000
const compact=s=>s.slice(0,limit).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
const quantities=s=>new Set(s.slice(0,limit).normalize('NFKC').match(/[零〇一二三四五六七八九十百千万两\d]{2,}(?:分钟|小时|星期|个月|秒|天|年|次|米|元|块|人|趟)/gu)||[])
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

// Compare only the two excerpts offered by the caller. No store or model access.
// Keep both sides of every clue. An editor decides what is deliberate.
const beats=[
 ['换手',/接班|换班|顶班|代班|交接|临时.{0,6}(?:换|托|替|顶)|轮到/],
 ['托付',/托付|委托|拜托|求助|央求|求救|请托/],
 ['短缺',/不足|不够|短缺|只剩|耗尽|告罄|用完/],
 ['中断',/停摆|断掉|断了|中断|封闭|封路|停工|停电|抛锚|坏了/],
 ['相约',/承诺|约好|答应|许诺|说好|保证/],
 ['误认',/认错|误认|误以为|当成|错把|认成|误会/],
 ['留一份',/录下|录好|录一|录完|合录|录制|拍下|抄下|拓下|留样|存档|备份/],
 ['索取或转用',/挪用|转借|改作|拿去.{0,6}[做当用]|拿这.{0,4}[做当用]|给我.{0,5}一份|改成|转卖|转赠/],
 ['查证',/核对|查验|对照|查清|查了|对账|查账|回查|翻查|求证|复核/],
 ['公开',/公示|公布|公开|贴出|宣布|揭晓|广播|发榜/],
 ['挡回',/拒绝|回绝|不肯|不许|不准|不愿|不答应|推回|驳回|退回|摇头/],
 ['换办法',/另找|另做|改用|另请|另寻|转而|改走|绕行|绕道|换用|代替/],
 ['分配',/分给|分到|分发|分摊|分配|分走|平分|均分/],
 ['补偿',/赔偿|赔给|赔付|补给|补偿|偿还|还清|退款|退钱|赔了/],
 ['解除',/撤销|撤回|作废|解除|取消|解散|撕掉/],
 ['搁置',/暂缓|推迟|延期|推到明天|改期|不再追究|暂且搁下/],
 ['接续',/重开|恢复|重新开|开工|复工|复航|重启|重新上路/]
]
const changes=new Set(beats.slice(7).map(([label])=>label))
const splitKeep=s=>s.slice(0,400).normalize('NFKC').trim().split(/[\r\n]+/).map(s=>s.trim()).filter(Boolean).sort((a,b)=>b.length-a.length)
function sample(raw,keep){
 let s=raw.slice(0,limit).normalize('NFKC').replace(/^\s*\d+ +/gm,'')
 for(const x of keep)s=s.replaceAll(x,'\u0000')
 const units=[],actions=[],starts=new Map(),lines=[]
 let n=0
 for(const part of s.split(/[。!?；;\n]+/u)){
  if(!compact(part))continue
  n++
  for(const bit of part.split('\u0000')){
   const text=bit.trim().replace(/^[”’」]+/u,'').trim(),key=compact(text)
   if(key.length<2)continue
   const line={n,text,key}
   for(const part of text.matchAll(/[\p{L}\p{N}]{2,}/gu)){
    lines.push({n,text,key:part[0].toLowerCase(),offset:part.index})
   }
   if(key.length>=6)units.push(line)
   if(key.length>=8&&bit===part){
    const head=key.slice(0,3)
    if(!starts.has(head))starts.set(head,[])
    starts.get(head).push(line)
   }
   // A handoff and the ensuing act can share a sentence, but a single
   // clause cannot supply the whole sequence by matching three keywords.
   for(const clause of text.split(/[,，:：、]+/)){
    let best
    for(const [label,re] of beats){
     const hit=re.exec(clause)
     if(hit&&(!best||hit.index<best.at))best={n,label,at:hit.index,text:excerpt(clause,hit.index)}
    }
    if(best)actions.push(best)
   }
  }
 }
 return {s,units,actions,starts,lines}
}
function excerpt(s,i=0){
 const start=Math.max(0,i-12)
 return (start?'…':'')+s.slice(start,start+42)+(s.length>start+42?'…':'')
}
const spot=(u,i=0)=>({n:u.n,text:excerpt(u.text,i)})
const pairs=s=>{
 const set=new Set()
 for(let i=1;i<s.length;i++)set.add(s.slice(i-1,i+1))
 return set
}
// Rolling, capped postings keep repeated boilerplate from making this quadratic.
function echoes(left,right,internal){
 const index=new Map(),out=[]
 function add(u,grams){
  for(const g of grams){
   if(!index.has(g))index.set(g,[])
   const row=index.get(g)
   if(row.length===8)row.shift()
   row.push({u,size:grams.size})
  }
 }
 if(!internal)for(const u of left.units)add(u,pairs(u.key))
 for(const v of right.units){
  const grams=pairs(v.key),votes=new Map()
  for(const g of grams)for(const {u,size} of index.get(g)||[]){
   if(internal&&u.n===v.n)continue
   const hit=votes.get(u)||{count:0,size}
   hit.count++;votes.set(u,hit)
  }
  let best,score=0
  for(const [u,{count,size}] of votes){
   const same=u.key===v.key,similarity=same?1:2*count/(size+grams.size)
   if(!same&&(count<5||similarity<0.64))continue
   if(!best||similarity>score){
    best={kind:same?'同句':'近句',a:spot(u),b:spot(v)}
    score=similarity
   }
  }
  if(best)out.push(best)
  if(out.length===4)break
  if(internal)add(v,grams)
 }
 return out
}
// Sentences can contain the same clause twice or carry an earlier line
// inside a longer sentence. Do not report overlapping runs as two uses.
function withinDraft(self){
 const out=echoes(self,self,true),starts=new Map()
 for(const row of self.units){
  if(out.length>=4)break
  for(let i=0;i+8<=row.key.length;i++){
   const word=row.key.slice(i,i+8),hit=starts.get(word)
   if(!hit){starts.set(word,{row,i});continue}
   if(hit.row===row&&i-hit.i<8||out.some(x=>x.a.n===hit.row.n&&x.b.n===row.n))continue
   out.push({kind:'重用片段「'+word+'」',a:spot(hit.row,hit.i),b:spot(row,i)})
   break
  }
 }
 return out
}
// Three different actions, same order in two short, disjoint passages.
// Require a change of course or outcome, not just background or shared nouns.
function path(left,right,internal){
 const seen=new Map(),route=[]
 for(let i=0;i<left.length;i++){
  const a=left[i]
  if(!seen.has(a.label))seen.set(a.label,[])
  seen.get(a.label).push(i)
 }
 for(let j=0;j<right.length;j++){
  const b=right[j]
  for(const i of seen.get(b.label)?.slice(0,24)||[]){
   if(internal&&left[i].n>=b.n)break
   route.length=0
   let p=i
   for(let k=j;k<Math.min(right.length,j+12)&&right[k].n-b.n<=10;k++){
    const v=right[k]
    if(route.some(x=>x.label===v.label))continue
    const match=left.slice(p,p+6).findIndex(u=>u.label===v.label&&u.n-left[i].n<=10&&(!internal||u.n<b.n))
    if(match<0)continue
    const u=left[p+match];p+=match+1
    route.push({label:v.label,a:{n:u.n,text:u.text},b:{n:v.n,text:v.text}})
    if(route.length>=3&&u.n>left[i].n&&v.n>b.n&&changes.has(v.label))return route
   }
  }
 }
 return []
}
// Locate the longest common fragment at each offset. Never join material
// across a protected expression. Short echoes do not count as a repeated line.
function fragments(left,right){
 const index=new Map(),found=new Map(),twice=new Set(),seen=new Set()
 for(const {key} of right.lines)for(let i=0;i+2<=key.length;i++){
  const w=key.slice(i,i+2)
  if(seen.has(w))twice.add(w)
  seen.add(w)
 }
 for(const line of left.lines){
  for(let i=0;i+2<=line.key.length;i++){
   const key=line.key.slice(i,i+2)
   if(!index.has(key))index.set(key,[])
   const hits=index.get(key)
   if(hits.length<8)hits.push({line,i})
  }
 }
 for(const row of right.lines){
  for(let j=0;j+2<=row.key.length;j++){
   const key=row.key.slice(j,j+2)
   let length=1,item,at
   for(const hit of index.get(key)||[]){
    let n=2
    while(n<32&&j+n<row.key.length&&row.key[j+n]===hit.line.key[hit.i+n])n++
    if(n>length){length=n;item=hit.line;at=hit.i}
   }
   if(!item)continue
   const word=row.key.slice(j,j+length)
   if(length<4&&(/^[这那一两他她它有我在到上下也又把就的跟了过]|[的了着是有个]$/u.test(word)||
     length===2&&index.get(key).length<2&&!twice.has(key)))continue
   if(!found.has(word))found.set(word,{word,a:spot(item,item.offset+at),b:spot(row,row.offset+j)})
   j+=length-1
  }
 }
 const places=[]
 for(const hit of [...found.values()].sort((a,b)=>b.word.length-a.word.length)){
  if(!places.some(x=>x.word.includes(hit.word)))places.push(hit)
  if(places.length===8)break
 }
 return places
}
export function reviewVariation(current,prior='',protect=''){
 const keep=splitKeep(protect),self=sample(current,keep),other=prior.slice(0,limit).trim()?sample(prior,keep):null
 const literal=other?repeatedDetails(other.s,self.s):{same:false,numbers:[],phrases:[]}
 const places=other?fragments(other,self):[]
 if(keep.length&&other){
  const pieces=sample=>sample.s.split('\u0000').map(compact).filter(Boolean)
  const a=pieces(other),b=pieces(self)
  literal.same=!!a.length&&a.length===b.length&&a.every((w,i)=>w===b[i])
  literal.phrases=places.filter(x=>x.word.length>=8).map(x=>x.word.slice(0,8))
 }
 const partial=current.length>limit||prior.length>limit
 if(partial)literal.same=false
 const openings=[]
 for(const [head,rows] of self.starts)if(rows.length>=3&&new Set(rows.map(x=>x.key)).size>=3){
  openings.push({head,lines:rows.slice(0,5).map(x=>x.n)})
  if(openings.length===3)break
 }
 return {...literal,places,partial,protected:keep.length,paired:!!other,
  within:withinDraft(self),across:other?echoes(other,self,false):[],openings,
  loop:path(self.actions,self.actions,true),parallel:other?path(other.actions,self.actions,false):[],
  cues:[...new Set((other||self).actions.map(x=>x.label))]}
}
// Local questions only. No requested answer, mandated plot or prompt insertion.
const questions=[
 ['换手','换了经手人，哪件事照样办得成？哪件事终于有人肯试了？'],
 ['挡回','如果两边都乐意，真的动手以后，谁先发现自己想要的和对方不同？'],
 ['索取或转用','把索取与拒绝都拿掉。一起做这件事时，各自最舍不得省掉哪一步？'],
 ['查证','让大家起初就知道实情。知道以后，谁偏偏有理由维持现状？'],
 ['短缺','让上一回辛苦换来的东西派上用场。如今有了余裕，谁会用在意料之外的地方？'],
 ['误认','两人都认对了，为什么偏偏只有一个人愿意打招呼？'],
 ['复述','如果删去第二次说明，读者究竟会漏掉什么？把篇幅留给那一点。'],
 ['句首','连续几句都从同一个地方看过去。谁听见的、摸到的会和眼前所见打架？'],
 ['欲求','这件事做起来，最让人快活的究竟是哪一步？谁愿意为它多留一会儿？'],
 ['结果','上次费力挣来的结果，今天能让谁直接少走一步？'],
 ['声口','遮住说话人的名字，哪句话换个人就说不出口？'],
 ['节奏','上一场把最要紧的事留到末尾。这次从事成以后起笔，还剩什么值得看？'],
 ['对象','它平时怎样被使用、怎样消耗？有没有一种用途，换成别的东西就做不成？'],
 ['地点','在这里待惯了的人，有什么从不解释的做法？新人会先照着做，还是另想办法？']
]
export function routeQuestions(review,page=0,field=''){
 const keys=new Set([...(review.within.length||review.across.length?['复述']:[]),...(review.openings.length?['句首']:[]),...(review.parallel.length?review.parallel.map(x=>x.label):review.cues)])
 const open=questions.slice(8)
 const offset=[...field].reduce((n,ch)=>(n*31+ch.codePointAt(0))%open.length,0)
 const list=questions.filter(([k])=>keys.has(k)).reverse().concat(open.slice(offset),open.slice(0,offset))
 const start=page*2%list.length
 return [list[start][1],list[(start+1)%list.length][1]]
}
