import {roll} from '../random.mjs'
export const tones={
 dusk:['靛蓝潮汐','#10182c','#1a2641','#fcd38c','#97e1d2','#263454','#a15b7c','#ffbc83'],
 leaf:['青竹夜雨','#102825','#183731','#f7d798','#ace5bf','#224046','#338881','#e7cc84'],
 rose:['玫瑰暮色','#27172e','#412338','#ffcfb7','#edb2da','#3b2a52','#cf6272','#ffd593']
}
export const effects={study:'每人研习',income:'每班收入',bond:'每班情谊',fund:'街区公帑'}
export const metrics={bond:'情谊',visits:'到访人次',lessons:'上课',orders:'交付',rank:'街区等级',meet:'同席',checks:'查证'}
export const extraSite={title:'候船邮局',roof:'#456889',shape:'clock',cost:30,base:5,effect:'income',amount:4,activity:'替夜班工人捎信',metric:'bond',goal:2,badge:'有人等你下班',reward:10}
export const palette=r=>r.theme==='custom'?['自调',r.colors.night,r.colors.panel,r.colors.gold,r.colors.mint,r.colors.sky,r.colors.low,r.colors.light]:tones[r.theme]
import {harborRules,validateHarbor} from './harbor.mjs'
export const catalogRules={
 systems:harborRules,
 version:1,economy:{currency:'贝币',era:'潮历',days:30,months:12,pace:48,growth:100,price:100},theme:'dusk',colors:{night:'#17182b',panel:'#242340',gold:'#fcd38c',mint:'#97e1d2',sky:'#263454',low:'#a15b7c',light:'#ffbc83'},
 sites:{
 hall:{title:'讲习室',roof:'#3b797c',shape:'gable',cost:40,base:4,effect:'bond',amount:1},
 shop:{title:'修理铺',roof:'#ac5149',shape:'clock',cost:50,base:4,effect:'study',amount:1},
 tea:{title:'小食堂',roof:'#785681',shape:'chimney',cost:35,base:4,effect:'fund',amount:1},
 x_post:{...extraSite}
 },
 residents:[
 {name:'弥音',want:'shop',curiosity:65,social:20,wish:'找人修一块总慢七分钟的表'},
 {name:'小岚',want:'hall',curiosity:50,social:75,wish:'攒够学费给妹妹报个名'},
 {name:'贺舟',want:'tea',curiosity:30,social:55,wish:'等一班开往外港的船'}],
 visit:{chance:35,pity:4,threshold:3},
 medal:{title:'第一盏灯',visits:3,reward:16}
}
export const shapes={gable:'尖顶',clock:'钟楼',chimney:'烟囱'}
export function validate(c){
 const must=(v,k)=>{if(!v)throw Error('规则不符 · '+k)}
 function walk(v,b,k){
  if(typeof b==='number'){
   const [lo,hi]=({version:[1,1],days:[1,100],months:[1,40],pace:[1,500],growth:[1,500],price:[1,500],goal:[1,100],pity:[0,20],threshold:[1,40],visits:[1,100],amount:[0,10],base:[1,40],cost:[0,300]})[k]||[0,100]
   must(Number.isInteger(v)&&v>=lo&&v<=hi,k+' 需要 '+lo+'–'+hi)
  }else if(typeof b==='string'){
   const opts=({shape:shapes,want:c.sites,effect:effects,metric:metrics,theme:{...tones,custom:true}})[k]
   must(typeof v==='string'&&!/[<>]/.test(v)&&v.trim()&&v.length<=(k==='wish'?56:12)&&(!opts||Object.hasOwn(opts,v)),k)
   if(k==='roof'||Object.hasOwn(catalogRules.colors,k))must(/^#[0-9a-f]{6}$/i.test(v),k)
  }else if(k==='sites'){
   must(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length<=12,k)
   for(let id of ['hall','shop','tea'])must(Object.hasOwn(v,id),id)
   for(let id of Object.keys(v)){
    const primary=['hall','shop','tea'].includes(id)
    must(primary||/^x_[a-z][a-z0-9_]{0,20}$/.test(id),'新增建筑编号须以 x_ 开头')
    walk(v[id],primary?b[id]:extraSite,id)
    if(!primary)must(v[id].goal<=({orders:4,rank:3,checks:1}[v[id].metric]||100),'门槛超出本局上限')
   }
  }else{
   must(v&&typeof v==='object'&&Array.isArray(v)===Array.isArray(b)&&Object.keys(v).length===Object.keys(b).length,k)
   for(let a in b){must(Object.hasOwn(v,a),a);walk(v[a],b[a],a)}
  }
 }
 must(c&&typeof c==='object'&&!Array.isArray(c),'世界模板')
 const {systems,...source}=c,{systems:_,...base}=catalogRules
 walk(source,base,'世界模板')
 if(Object.hasOwn(c,'systems'))validateHarbor(systems,c.sites)
 must(new Set(c.residents.map(r=>r.name.trim())).size===3,'居民重名')
 return structuredClone(c)
}
export function prizes(s){
 const a=s.town,m=s.rules.medal
 const readings={bond:s.bond,visits:a.visits,lessons:s.lessonCount,orders:a.trade,rank:a.rank,meet:a.met[0]+a.met[1],checks:Number(!!s.checked)}
 const extras={}
 for(const [id,z] of Object.entries(s.rules.sites))if(id.startsWith('x_'))extras[id]=[z.badge,readings[z.metric],z.goal,z.reward,'开放建造「'+z.title+'」',metrics[z.metric]]
 return {
  street:[m.title,a.visits,m.visits,m.reward,'解锁夜航灯架'],
  learn:['有人接拍',s.lessonCount,1,8,'可领取学费补贴'],
  duel:['给空座的掌声',+s.won,1,12,'证据检定技能 +5'],
  mentor:['把七分钟还给你',a.trade,4,24,'开设师徒夜课'],...extras
 }
}
export const initialTrack=()=>({earned:{},claimed:{},audit:[],miss:0,ship:false})
export function unlock(s){
 for(let [k,[title,n,min]] of Object.entries(prizes(s)))if(n>=min&&!s.track.earned[k]){
  s.track.earned[k]={when:s.shifts,n};s.last+=' ✦ '+title+' 已达成。'
 }
}
export function claim(s,k){
 const t=s.track
 if(!Object.hasOwn(t.earned,k)||t.claimed[k])throw Error('未达成，或已领取')
 const [title,,,n]=prizes(s)[k]
 t.claimed[k]=true;s.coins+=n;return title+' · 收到 '+n+' '+s.rules.economy.currency
}
export function arrival(s){
 const a=s.track,v=s.rules.visit
 if(a.ship||s.town.visits<v.threshold)return ''
 const guaranteed=v.pity>0&&a.miss+1>=v.pity
 const n=guaranteed?null:roll(s.eventRng,100),ok=guaranteed||n<=v.chance
 a.audit.push({at:s.shifts,n,guaranteed,chance:v.chance,ok})
 if(!ok){a.miss++;return ''}
 a.ship=true
 return '夜船靠岸。船夫送来一台留声机，说里面存着上个港口的笑声。'
}
