import {N,xy,at,dist,door,foot,path,ready,streets,dock,neighbors,peopleAt,roadRuns,direction} from './grid.mjs'
import {worlds,houseLabels,people,combo,fixtures,lessons,catalog} from './game.mjs'
import {effects,shapes} from './rules.mjs'
export const choices={
 cut:['短发','垂发','双髻'],hat:['无','水手帽','金色小角','红耳罩'],dress:['短夹克','长风衣','工装围裙'],trait:Object.fromEntries(Object.keys(people).map(k=>[k,catalog['persona.'+k]])),shape:shapes,effect:effects
}
export const colorWords={
 '#fee0aa':'浅金','#3b8382':'孔雀青','#fdd0a6':'蜜桃','#54647d':'烟蓝','#362539':'墨紫','#b95542':'砖红','#4a806f':'松绿','#eab86e':'琥珀','#8c4638':'栗棕','#3b797c':'青瓷','#ac5149':'绛红','#785681':'藕紫','#456889':'靛蓝','#405773':'藏蓝','#b6dfd9':'浅青','#e9b892':'暖麦','#f5d7be':'浅杏','#261d2b':'乌黑','#79543e':'深褐','#4269ac':'海蓝','#a0253d':'胭脂红','#e2e3ee':'银白','#496781':'灰蓝','#9b6f9c':'丁香紫','#f0ba61':'杏黄','#f9b4b2':'樱粉','#6d86b9':'雾蓝','#f6dbb8':'象牙白'
}
export function color(c){
 if(colorWords[c])return colorWords[c]
 const [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255),m=Math.max(r,g,b),l=Math.min(r,g,b),delta=m-l
 if(m<.12)return '近黑'
 if(delta<.085)return m>.9?'雪白':m>.6?'银灰':m>.3?'石灰':'炭灰'
 let h=((m===r?(g-b)/delta:m===g?2+(b-r)/delta:4+(r-g)/delta)*60+360)%360
 return ((m+l)/2>.73?'浅':m<.5?'深':delta<.26?'灰':'')+['红','橙','黄','黄绿','绿','青绿','青','蓝','靛','紫','紫红','玫红'][Math.round(h/30)%12]
}
const base={hair:'#fee0aa',skin:'#fdd0a6',coat:'#3b8382',eye:'#54647d',cut:1,hat:1,dress:0,trait:'calm'}
export function profiles(s,look={}){
 s.map.actors=[{...base,...look,trait:s.p.persona},
 {...base,hair:'#362539',eye:'#eab86e',coat:'#405773',hat:0,cut:2,dress:2,skin:'#f5d7be',trait:'pragmatic'},
 {...base,hair:'#fee0aa',eye:'#4a806f',coat:'#b95542',hat:2,cut:0,trait:'sincere'},
 {...base,hair:'#8c4638',eye:'#496781',coat:'#4a806f',hat:3,cut:0,dress:1,skin:'#e9b892',trait:'stoic_caretaker'}]
 return s
}
export function actorName(s,j){return j?s.town.people[j-1].name:s.core.name}
export const spec=(s,t)=>({...s.rules.sites[t.type],...t.custom})
export const tileTitle=(s,p)=>streets[s.map.tiles[xy(p)]?.kind]?.[0]||'草地'
export function ref(s,target){
 const [type,i,j]=target
 if(type==='person')return s.map.actors[i]
 if(type==='room')return s.rooms[i]
 if(type==='prop')return s.map.tiles[i]
 if(type==='inside')return s.rooms[i].parts[j]||{}
 throw Error('未选定对象')
}
const ambiance={study:'学徒能多学一手本事',income:'来客会多付些零钱',bond:'同伴更容易熟络起来',fund:'一部分进账会留作街坊公用'}
const prose={
 bell:'系铃的红绳磨出了一层细毛。',bench:'木头坐面上并排留着两处浅窝。',lamp:'一盏鲸油灯，把极细的刻度也照得分明。',desk:'桌角有一排给拆下的零件留的浅槽。',light:'灯架挑出窗沿，为夜船指路。',song:'铜喇叭里还存着上个港口的笑声。',books:'旧书的书脊排在一起，高低不齐。',oven:'茶炉上温着一壶水，盖子偶尔轻响。'}
const row=(key,label,value,words,kind='text',extra={})=>({key,label,value,words,kind,...extra})
export function fields(s,target){
 const [type,i,j]=target,obj=ref(s,target)
 let f=[]
 if(type==='person'){
  const a=obj,u=i?s.town.people[i-1]:null
  f=[row('hair','发色',a.hair,color(a.hair)+'色的头发','color'),
   row('cut','发型',a.cut,['发梢剪到耳畔','长发垂在肩后','梳着一对小髻'][a.cut],'select'),
   row('eye','瞳色',a.eye,color(a.eye)+'色的眼睛','color'),
   row('skin','肤色',a.skin,color(a.skin)+'色的皮肤','color'),
   row('coat','衣色',a.coat,'外衣是'+color(a.coat)+'色','color'),
   row('dress','衣着',a.dress,['短夹克收在腰际','长风衣的下摆镶着一线金边','外衣前系着一条帆布围裙'][a.dress],'select'),
   row('hat','头饰',a.hat,['没有戴帽子','戴着一顶镶边水手帽','发间露出一对金色小角','耳朵上罩着红耳套'][a.hat],'select'),
   row('trait','性格',a.trait,people[a.trait],'select')]
  if(u)f.push(row('social','合群',u.social,u.social>=70?'见有人落座，常会挨过去坐。':u.social>=35?'熟人招呼，才肯过去坐坐。':'进屋先找张空桌。','number',{max:100}),row('curiosity','求知',u.curiosity,u.curiosity>=60?'途经书柜，脚步总要慢上一慢。':u.curiosity>=30?'见到合意的书才会翻一翻。':'很少在书架前久留。','number',{max:100}))
  if(u){
   f.push(row('hunger','饥饿',u.hunger,u.hunger===0?'吃饱了':u.hunger<3?'还没到找吃的的时候':'已经有些饿了','fixed'),
   row('learn','研习',u.learn,u.learn===0?'刚来旁听':u.learn<6?'已经摸到一点门道':'做起手上的活很熟练','fixed'))
  }
 }else if(type==='room'){
  const c=spec(s,obj),k=combo(obj),active=ready(obj)
  const mix=neighbors(s,i).length
  const d=path(s,dock,door(obj))
  f=[row('roof','屋瓦',c.roof,color(c.roof)+'色的瓦','color'),row('shape','外观',c.shape,({clock:'屋脊上嵌着一面钟',gable:'三角山墙挑出窄檐',chimney:'烟囱砌在屋脊的一角'})[c.shape],'select'),
  row('level','等级',obj.level,['','刚开张的小铺','扩建过一回，檐下多了一枚星','檐下挂着三枚星'][obj.level],'fixed'),
  row('effect','用途',c.effect,ambiance[c.effect],'select'),row('amount','效果量',c.amount,!c.amount?'暂不提供额外收益':c.amount<3?'只比往常多一点':c.amount<7?'颇有成效':'效果十分显著','number',{max:10}),
  row('base','基础收入',c.base,c.base<4?'收费低廉':c.base<9?'收取寻常班费':'班费不菲','number',{min:1,max:40}),
  row('door','方位',direction[obj.dir],'门朝'+direction[obj.dir]+'，门前是'+tileTitle(s,door(obj)),'auto'),
  row('status','通行',d?d.length-1:'断路',!d?'从渡口走不到这里，暂时停业':!active?'还没添家具，尚未营业':'从渡口沿路走 '+(d.length-1)+' 格到门前，铺面可用','auto')]
  if(k)f.push(row('combo','搭配',lessons[k].title,active?'可以开「'+lessons[k].title+'」':'「'+lessons[k].title+'」要等通路恢复','auto'))
  if(mix)f.push(row('adjacent','相邻',mix,'与 '+mix+' 家异业铺面相连，能互相招徕客人','auto'))
 }else if(type==='inside'){
  const k=s.rooms[i].items[j]
  f=[row('detail','外观',fixtures[k][0],prose[k]),row('use','用途',fixtures[k][2],fixtures[k][2])]
 }else if(type==='prop'){
  f=[row('detail','外观',streets[obj.kind][0],streets[obj.kind][1])]
 }
 return f.map(x=>{
  const manual=obj.senses?.[x.key]?.['v'+x.value],defaultOff=['learn','hunger'].includes(x.key)
  const active=!!manual
  return {...x,description:active?manual:x.words,public:!(obj.hidden?.[x.key]??defaultOff),manual:active}
 })
}
export function bind(s,target,key,value,text,publish){
 const f=fields(s,target).find(x=>x.key===key)
 if(!f||f.kind==='auto')throw Error('位置和通行由地图决定')
 if(typeof text!=='string'||text.length>100||/[\r\n]/.test(text))throw Error('叙事限一行，最多 100 字')
 const [type,i,j]=target
 if(type==='inside')s.rooms[i].parts[j]??={}
 const a=ref(s,target)
 if(f.kind==='color'&&!/^#[a-f0-9]{6}$/.test(value))throw Error('颜色不正确')
 if(f.kind==='select'&&(typeof value!==typeof f.value||!Object.hasOwn(choices[key],value)))throw Error('没有这个选项')
 if(f.kind==='number'&&(!Number.isInteger(value)||value<(f.min||0)||value>f.max))throw Error('数值范围为 '+(f.min||0)+' 到 '+f.max)
 if(['color','select','number'].includes(f.kind)){
  if(type==='person'){
   if(key==='social'||key==='curiosity')s.town.people[i-1][key]=value
   else a[key]=value
   if(!i&&key==='trait')s.p.persona=value
  }else{
   a.custom??={};a.custom[key]=value
   }
 }
 a.hidden??={};a.hidden[key]=!publish
 const tag='v'+fields(s,target).find(z=>z.key===key).value
 a.senses??={};a.senses[key]??={}
 if(text.trim())a.senses[key][tag]=text.trim();else delete a.senses[key][tag]
}
const line=v=>String(v).trim().replace(/[\n\r\t]+/g,' ')
export function records(s,scope='near',form='both',expand=false){
 const table={},hero=s.map.hero
 const allow=p=>scope==='all'||dist(hero,p)<=3
 const word=(id,p,name,detail,extra='',force=false)=>{
  if(!p||(!force&&!allow(p)))return
  const pos=form==='prose'?'':at(p)+' '+extra
  const list=detail.filter(z=>z.public)
  const verb=list.map(z=>{
   const raw=z.kind==='select'?choices[z.key][z.value]:z.kind==='color'?color(z.value):z.value
   if(form==='grid')return z.label+'＝'+raw+'（'+z.description+'）'
   if(z.manual&&['select','color'].includes(z.kind))return z.label+'为'+raw+'。'+z.description
   return z.description
  })
  table[id]=line(pos+name+(verb.length?'｜'+verb.map((v,i)=>v.replace(/[。；，]$/,'')+(i===verb.length-1?'。':form==='grid'?'；':list[i].manual||list[i+1].manual||list[i+1].key==='trait'||list[i+1].key==='door'||list[i+1].key==='effect'||list[i+1].key==='coat'||list[i+1].key==='base'||list[i+1].key==='status'||list[i+1].key==='social'?'。':'，')).join(''):''))
 }
 const who=peopleAt(s)
 for(const [j,p] of who.entries())if(p){
  const u=j?s.town.people[j-1]:null
  const action=u?(u.at>=0?' · 在'+s.rules.sites[s.rooms[u.at].type].title+'里，'+u.now:' · 在码头一带'):' · 旅人'
  word('p'+j,p,'人物 '+actorName(s,j)+action,fields(s,['person',j]))
 }
 for(const [i,t] of s.rooms.entries())if(t){
  const cells=foot(t)
  if(!cells.some(allow)&&!allow(door(t)))continue
  const list=fields(s,['room',i])
  const dc=door(t),x=dc[0]-hero[0],y=dc[1]-hero[1]
  const pos=(!x&&!y)?'旅人就在门前':'门前在旅人的'+(x+y<0?'北':x+y>0?'南':'')+(x-y>0?'偏东':x-y<0?'偏西':'')+'侧'
  list.find(v=>v.key==='door').description+='，'+pos.replace('的偏','的').replace('南偏东','东南').replace('南偏西','西南').replace('北偏东','东北').replace('北偏西','西北')
  const f=list.find(x=>x.key==='effect'),v=list.find(x=>x.key==='amount')
  if(!ready(t)){f.public=false;v.public=false}
  if(!v.value)f.public=false
  if(f.public)f.description='有人到访时，'+f.description
  word('r'+t.id,t.pos,'建筑 '+spec(s,t).title,list,'至 '+at(cells[3])+' 门外'+at(door(t))+' ',true)
  t.items.forEach((k,j)=>{if(k)word('r'+t.id+'f'+j,cells[j],'室内 '+fixtures[k][0]+' · '+spec(s,t).title,fields(s,['inside',i,j]).filter(x=>t.access||x.key!=='use'))})
 }
 const runs=roadRuns(s,allow)
 if(runs.length)table.paths=form==='prose'?'石板路通向沿街铺面。':'道路 '+runs.join('、')+' 石板路'
 for(const [k,z] of Object.entries(s.map.tiles)){
  if(z.kind==='road'&&!z.senses?.detail?.['v'+streets.road[0]])continue
  const p=k.split(',').map(Number)
  word('o'+z.id,p,streets[z.kind][0],fields(s,['prop',k]))
 }
 if(form==='both'&&!expand){
  const set=new Set()
  for(const id in table)if(/^o[0-9]/.test(id)){
   const desc=table[id].split('｜')[1];if(!desc)continue
   if(set.has(desc))table[id]=table[id].split('｜')[0];else set.add(desc)
  }
 }
 return table
}
export function packet(s,scope='near',form='both',prev=null){
 const data=records(s,scope,form,!!prev),old=prev?records(prev,scope,form,true):null
 const out=[(s.locale?.city||worlds[s.p.world].title)+' · '+(s.locale?.landmark||houseLabels[s.p.world])+'｜第 '+s.shifts+' 班｜'+(scope==='near'?'旅人身边三格':'整座街区')]
 if(form!=='prose')out.push('格点 10×10，最上角为 (1,1)，X 向右下，Y 向左下。'+(scope==='all'||dist(s.map.hero,dock)<=3?'渡口 '+at(dock)+'。':''))
 for(const [k,v] of Object.entries(data))if(!old||old[k]!==v)out.push((old?(old[k]?'更新 ':'出现 '):'')+v)
 if(old){
  for(const k in old)if(!(k in data))out.push('退出当前范围或移除 '+old[k].split('｜')[0])
  if(!Object.keys({...old,...data}).some(k=>old[k]!==data[k]))out.push('无变化')
 }
 return out.join('\n')
}
