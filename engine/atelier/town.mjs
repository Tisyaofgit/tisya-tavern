import {selectCandidates} from '../condition-engine.mjs'
import {settleBalances,transferBalances,changes} from '../settlement.mjs'
import {awaken,seek,settleResidents} from './agency.mjs'
import {ready} from './grid.mjs'
export function town(rules){
 const a={people:rules.residents.map(r=>({...r,why:"还没开门",hunger:1,learn:0,coins:11,at:-1,now:'刚到街口'})),visits:0,service:0,budget:0,rank:0,law:'',mastery:0,orders:[],trade:0,log:[],routes:0,met:[0,0],passage:null}
 if(rules.systems?.agency===true){
  a.agency=true
  a.people.forEach(awaken)
 }
 return a
}
export const milestones=[
 ['验一只怀表',3,'先找出失准的缘由','拆到最后一层，齿轮里夹着极细的一截船票。'],
 ['校齐两岸的钟',7,'拿着怀表去校码头的公钟','两岸都准了。下工的人跑到码头，船却刚刚离岸。'],
 ['做一座慢钟',12,'替末班船做一座只给船夫看的钟','钟面上多了一根短针。最后一个夜班工人过桥，它才肯走。'],
 ['收第一个学徒',18,'把图纸留给后来人','弥音收下那块走慢的表。新来的孩子刚掏出学费，她便说：“慢七分钟。你找得到缘由，我倒给你钱。”']
]
export const laws={study:['免夜课学费','免收来客费用，停收人头税。'],ship:['开工坊夜线','多一个外港订单。修理铺每班多收 4 枚钱币，在店的修表人有夜船可坐。']}
export function live(s,minutes,profiles){
 const decisions=[]
 const a=s.town,n=s.shifts,paid=a.law==='study'
 let places=Array.from({length:s.rooms.length},()=>[]),today=[]
 const room=(type)=>s.rooms.findIndex(t=>ready(t)&&t.type===type)
 for(const [j,u] of a.people.entries()){
  u.onQuay=false
  if(j===2&&a.passage?.choice==='sail'){
   u.at=-1;u.now='在外港跑船';u.why='慢钟启用那天上了船';continue
  }
  let i=-1,food=room('tea')
  const venues=[]
  for(const [z,r] of s.rooms.entries()){
   if(!ready(r)||places[z].length>=2)continue
   const values=[r.type===u.want?50:0,r.items.includes('books')?u.curiosity:0,places[z].length?u.social:0,r.level*5,
    r.type==='shop'&&j===0&&r.items.includes('desk')?(a.trade?115:22):0]
   const score=values.reduce((x,y)=>x+y,0)
   venues.push({index:z,priority:score,values})
  }
  const [chosen]=selectCandidates(venues)
  if(chosen){
   i=chosen.index
   u.why=chosen.values.map((v,k)=>v?['兴趣','求知','有人作伴','设施','工作台'][k]+' +'+v:'').filter(Boolean).join(' · ')
  }
  if(a.agency){
   const choice=seek(s,u,places,minutes,profiles?.(j))
   decisions[j]=choice
   if(choice){i=choice.index;u.why=choice.label+' · '+choice.goal}
  }
  u.hunger++
  if(j===2&&a.passage?.choice==='wait'){
   const friend=a.people[a.passage.friend]
   if(friend.at>=0&&places[friend.at].length<2){i=friend.at;u.why='答应了等'+friend.name+'一起收工'}
  }
  if(a.agency&&u.vigor<12&&u.hunger<4){u.at=-1;u.now='在家休息';u.why='体力不足，改日再去';continue}
  if((n+j)%5===0){u.why='轮到休息日';u.now='在家休息';u.hunger=0;u.at=-1;continue}
  if(u.hunger>=4){
   if(food>=0&&s.rooms[food].items.includes('oven')){i=food;u.why='肚子饿了，先去找茶炉'}
   else{u.hunger=0;u.why='饿了，街里没有可用的茶炉';u.now='去街尾吃饭';u.at=-1;continue}
  }
  if(i<0)i=room('hall')
  if(i<0||places[i].length>=2){u.onQuay=true;u.why='没有可到达的空座';u.now='等下一班';u.at=-1;continue}
  if(!paid&&u.coins<2&&!(j===0&&a.trade&&s.rooms[i].type==='shop')){u.coins+=5;u.why='钱不够，得先赚 5 '+s.rules.economy.currency;u.now='去码头打短工';u.at=-1;continue}
  const t=s.rooms[i];u.at=i;places[i].push(u.name)
  const job=j===0&&t.type==='shop'&&a.trade>=1
  const limits={coins:Number.MAX_SAFE_INTEGER}
  if(!paid&&!job){
   // One coin goes to the district; one is consumed by the visit.
   const moved=transferBalances({guest:{values:{coins:u.coins},limits},district:{values:{coins:a.budget},limits}},
    [{from:'guest',to:'district',key:'coins',value:1}])
   u.coins=settleBalances(moved.guest,limits,changes({cost:{coins:1}})).values.coins
   a.budget=moved.district.coins
  }
  if(job){
   const reward=settleBalances({coins:u.coins,budget:a.budget},{...limits,budget:limits.coins},changes({gain:{coins:3,budget:paid?0:1}})).values
   u.coins=reward.coins;a.budget=reward.budget
  }
  if(t.type==='tea'&&t.items.includes('oven'))u.hunger=0
  const rule={...s.rules.sites[t.type],...t.custom}
  const gain=1+(rule.effect==='study'?rule.amount:0)+2*Number(t.items.includes('song'))+Number(t.level>1)+Number(t.items.includes('books'))
  u.learn+=gain
  u.now=job?['','在修理铺当学徒','校准码头的钟','试制夜船慢钟','领着新人上工'][a.trade]:({hall:'听夜课',shop:'见习修表',tea:'给邻居温汤'})[t.type]??rule.activity
  if(t.type==='hall'&&u.want==='tea')u.now='来夜校等船'
  if(u.learn>=5&&j===1&&t.type==='hall')u.now='帮新生补课'
  a.visits++;t.visits=(t.visits||0)+1
  if(j===0&&t.type==='shop'&&t.items.includes('desk')){
   let value=gain+(t.items.includes('lamp')?2:0)
   a.mastery+=value
   today.push(u.name+'练表 +'+value)
  }
  if(t.type==='shop'&&a.law==='ship')a.routes++
 }
 settleResidents(s,decisions,minutes)
 const passenger=a.people[2]
 for(let j=0;j<2;j++)if(passenger.at>=0&&a.people[j].at===passenger.at)a.met[j]++
 if(a.law==='ship'&&room('shop')>=0)s.coins+=4
 a.service=s.rooms.filter(ready).length
 const rank=a.service>=3&&a.visits>=12&&a.trade>=2?3:a.visits>=6&&a.trade>=1?2:a.visits>=3?1:0
 if(rank>a.rank){a.rank=rank;today.push('街区晋为'+ranks[rank])}
 a.log=today;s.seen=places.map(list=>list.join('、'))
}
export const ranks=['旧巷','灯市','工匠街','外港学区']
export function order(s){
 let a=s.town,v=milestones[a.trade]
 if(!v||a.mastery<v[1])throw Error(a.people[0].name+'还得多来几次修理铺')
 if(a.trade>=1&&!s.rooms.some(t=>ready(t)&&t.type==='shop'&&t.level>=2))throw Error('请先把修理铺升至二级')
 if(a.trade===3&&a.rank<2)throw Error('等街区发展成工匠街')
 a.trade++;const text=v[3].replace('弥音',()=>a.people[0].name);a.orders.push(text);s.coins+=12;a.budget+=2;return text
}
export function enact(s,id){
 let a=s.town
 if(a.rank<1||a.budget<3||a.law||!Object.hasOwn(laws,id))throw Error('议案尚不满足条件')
 a.law=id;a.budget-=3;return '议事厅通过了「'+laws[id][0]+'」。下一班起生效。'
}

// Resolve only once, after a slow clock has been installed and a boat is in port.
export function crossing(s){
 const a=s.town,u=a.people[2]
 if(a.trade<3||!s.track.ship||a.passage||u.at<0)return ''
 const friend=Number(a.met[1]>a.met[0]),meet=a.met[friend],other=a.people[friend].name
 const score=15*meet+u.social+(a.law==='study'?15:0)
 const wait=score>=100
 const text=wait?u.name+'把船票塞进了'+other+'的工具袋。“这么好的钟，怎么没人拿来等你下工？”':u.name+'赶上了慢钟开出的第一班船。船走了七分钟，窗里还看得见那只挥个不停的手。'
 const why='同席 '+meet+' 次 × 15 ＋ 合群 '+u.social+(a.law==='study'?' ＋ 夜课 15':'')+' ＝ '+score+'，满 100 留下'
 a.passage={choice:wait?'wait':'sail',text,why,friend,at:s.shifts}
 return text
}
