import {levelKeys,landings,levelContext} from './floor-links.mjs'
import {initializeObject} from './tokens.mjs'
import {prng,changeScene,landscape,names,colorDecor} from './design.mjs'
// A child belongs to a placed instance, not the coordinate where it was created.
export const defs={
 city:['港城','港湾里挤着屋顶和白帆。','city'],
 town:['山城','白墙顺着山脊排开。','city'],
 school:['夜校','钟楼临街，校门朝着运河。','school'],
 house:['民居','百叶窗外伸着一排花盆。','home'],
 shop:['钟表铺','门口挂一只走得很慢的钟。','store'],
 bakery:['面包坊','条纹雨篷下飘出刚出炉的甜香。','store'],
 tower:['灯塔','红白塔身高过了街边的树。','tower'],
 room:['房间','门楣上的铜字被人摸得发亮。','room'],
 lab:['工坊','门缝里漏出细碎的金属敲击声。','lab'],
 class:['讲堂','粉笔在木框上留下一道白痕。','class'],
 desk:['书桌','桌边留下两道被袖口磨白的弧。','desk'],
 drawer:['抽屉','黄铜拉环上刻着一道弯月。','drawer'],
 case:['木匣','铜搭扣上嵌着一枚小星。','box'],
 shelf:['书柜','整整一排书，只有一册书脊朝里。','shelf'],
 bed:['床','蓝条纹的床单掖得很齐。'],chair:['椅子','木头坐面上有一道划痕。'],
 clock:['怀表','指针停在五点五十三分。'],lamp:['台灯','绿色玻璃罩下拢着一团暖光。'],
 paper:['信笺','纸角印着一艘小船。'],ink:['墨水瓶','深蓝色的墨迹凝在瓶口。'],
 book:['笔记本','皮面起了毛，书页里夹着线。'],pot:['盆栽','叶片向光亮的那一头歪去。'],
 cup:['茶杯','杯沿有一小块缺口。'],rug:['地毯','细密的金线勾着菱形花纹。'],
 tree:['海松','树梢被海风梳向一边。'],pink:['花树','落花在石板缝里积成了一条粉线。'],
 light:['街灯','铁架上的玻璃灯闪着暖光。'],well:['喷泉','细小的水珠溅湿了石沿。'],
 bench:['长椅','朝向水面的那端坐垫略矮。'],flower:['花圃','花丛里传来蜜蜂的嗡鸣。'],
 ship:['帆船','一面白帆吃饱了风。'],rock:['山岭','山尖露出浅色的岩石。'],
 guest:['居民','正等着钟楼报时。'],seal:['印章','小小的铜印，底下沾着朱砂。']
}
const dims={world:[15,13],city:[100,100],school:[9,8],home:[7,7],store:[7,6],tower:[6,6],room:[7,6],lab:[7,6],class:[8,7],desk:[6,4],drawer:[5,3],box:[4,3],shelf:[5,3],empty:[5,4]}
export const kindName={world:'海域',city:'城市',school:'楼层',home:'楼层',store:'店铺',tower:'塔室',room:'房间',lab:'房间',class:'房间',desk:'桌面',drawer:'抽屉',box:'匣内',shelf:'架内',empty:'内部'}
export const valid=(m,x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>0&&y>0&&x<=m.w&&y<=m.h
export const key=(x,y)=>x+','+y
export const at=p=>'('+p.x+','+p.y+')'
export const obj=(m,p=m.pick)=>m.items[key(p.x,p.y)]
export const size=m=>m.w+' × '+m.h
export const inner=m=>!['world','city'].includes(m.kind)
export const tabletop=m=>['desk','drawer','box','shelf','empty'].includes(m.kind)
export const noise=(x,y,s=0)=>{let z=(Math.imul(x,32452843)^Math.imul(y,104729)^Math.imul(s,49979687))>>>0;z=Math.imul(z^(z>>>16),0x45d9f3b);return ((z^(z>>>16))>>>0)%1000}
export function base(m,x,y){
 if(!valid(m,x,y))return 'void'
 if(m.kind==='world'){
  let d=((x-7)**2/32+(y-6)**2/23)
  if(m.plan?.generated){
   if(['8,7','4,5','12,10','8,3','3,11'].includes(key(x,y)))return 'grass'
   if(x===9&&y===11)return 'water'
   const noiseHere=noise(x,y,m.seed)/1000
   if(m.plan.layout===2)return d<1.75+noiseHere?'grass':'water'
   if(m.plan.layout===1)return d<.6+noiseHere*.75||(d<2.8&&noiseHere>.71)?'grass':'water'
   if(m.plan.layout===3)return d>.24&&d<1.64+noiseHere?'grass':'water'
   d+=noiseHere*.34-.1
  }
  return (d<1+noise(x,y)/3900||(x-12)**2+(y-10)**2<5||(x-2)**2+(y-11)**2<4)&&!(x===9&&y>6)?'grass':'water'
 }
 if(m.kind==='city'){
  if(m.plan?.generated)return landscape(m,x,y)
  const edge=54+Math.round(1.35*Math.sin((x-50)/6))
  if(y>edge&&y<edge+4&&x%9!==6)return 'water'
  if(y===edge||y===edge+4)return 'quay'
  if(x%5===3||y%5===2||x%9===6&&y>edge&&y<edge+4)return 'road'
  return noise(x>>2,y>>2,m.seed)%5===0?'square':'grass'
 }
 if(tabletop(m))return m.kind==='desk'?'desk':'felt'
 return m.kind==='school'||m.kind==='tower'?'tile':'wood'
}
export const ground=(m,x,y)=>m.terrain[key(x,y)]||(m.foundation&&valid(m,x,y)?m.foundation:base(m,x,y))
export const tiles={void:'留空',soil:'泥土地',oak:'浅橡木',walnut:'胡桃木',porcelain:'蓝白瓷砖',slate:'青石砖',water:'水面',grass:'草地',road:'石板路',square:'广场',quay:'堤岸',tile:'地砖',wood:'木地板',felt:'绒布',desk:'桌板'}
export const kit=m=>m.kind==='world'?['city','town','tree','pink','ship','rock']:m.kind==='city'?['house','school','shop','bakery','tower','tree','pink','well','bench','flower','light','ship']:tabletop(m)?['drawer','case','clock','lamp','paper','ink','book','cup','pot','seal']:['lab','room','class','desk','shelf','case','chair','bed','lamp','pot','book','rug','clock']
export const floors=m=>inner(m)?(tabletop(m)?['desk','felt','oak','walnut','porcelain']:['tile','wood','felt','oak','walnut','porcelain','slate']):['grass','soil','road','square','water','quay','slate']
export const skies=['晨曦','晴昼','夕照','星夜','雨雾','默认']
export const walls=['白灰墙','青瓷砖','胡桃木','浅橡木','红砖','敞开','默认']
function make(kind,title,seed){
 const [w,h]=dims[kind]
 return {kind,title,seed,w,h,items:{},terrain:{},pick:{x:Math.ceil(w/2),y:Math.ceil(h/2)},cam:null,revision:0}
}
function insert(m,x,y,k,name,desc,sub=defs[k][2],id=key(x,y)){
 const o=initializeObject(defs,k,x,y,{id,name,desc,inside:sub})
 m.items[key(x,y)]=o;return o
}
function build(kind,title,seed=0,story=false,plan=null){
 const m=make(kind,title,seed);if(plan)m.plan=plan
 const add=(...args)=>insert(m,...args)
 const focus=(x,y)=>{m.pick={x,y};m.home={x,y}}
 const populate=rows=>rows.forEach(row=>add(...row))
 if(kind==='world'){
  for(let x=1;x<=m.w;x++)for(let y=1;y<=m.h;y++){
   const v=noise(x,y,plan?.generated?seed:0)
   if(base(m,x,y)==='grass'&&v<480)add(x,y,v<135?'rock':v<210?'pink':'tree')
  }
  populate([[8,7,'city','潮生港','旧港沿着运河铺展开来。末班船每晚等钟楼的铃声。'],[4,5,'town','白榆城'],[12,10,'city','雾岬港'],[8,3,'town','琥珀岭'],[9,11,'ship'],[3,11,'town','芦岛']])
  focus(8,7)
 }else if(kind==='city'){
  for(let y=1;y<=100;y++)for(let x=1;x<=100;x++){
   let t=base(m,x,y),v=noise(x,y,seed)
   if(t==='grass'||t==='square'){
    const n=x%5===0&&y%5===0
    let k=n?['house','shop','house','bakery'][v%4]:v<92?'tree':v<129?'pink':v<156?'flower':v<162?'well':''
    if(plan?.generated){
     const d=plan.density
     if(!n)k=v<34*d?'tree':v<61*d?'pink':v<78*d?'flower':v<83*d?'light':v<90*d?'bench':v<116*d?['house','shop','bakery'][v%3]:''
     if(k==='pink'&&plan.theme===3)k='tree'
     if(plan.layout===2&&v%11===0)k='rock'
    }
    if(k)add(x,y,k)
   }
   if(t==='quay'&&x%5===0)add(x,y,'light')
   if(t==='water'&&v<30)add(x,y,'ship')
  }
  for(let y=46;y<=59;y++)for(let x=45;x<=57;x++)delete m.items[key(x,y)]
  const center=story
  populate([[51,50,'school',center?'潮汐夜校':title+'学堂','钟楼上有两个钟面。朝街的准，朝海的慢了七分钟。'],[49,50,'pink'],[50,49,'flower'],[46,50,'shop','弥音的钟表铺'],[51,48,'tree'],[52,48,'tree'],[48,48,'house','水手公寓'],[54,50,'house'],[55,48,'bakery'],[53,51,'light'],[49,51,'bench'],[47,51,'tree'],[49,52,'guest','弥音'],[51,52,'guest','小岚'],[54,52,'guest','贺舟'],[52,52,'guest','南枝'],[50,53,'well'],[47,53,'pink'],[49,54,'light'],[52,54,'light'],[54,53,'tree'],[56,53,'pink'],[46,53,'tower','西防波堤'],[50,56,'ship'],[54,56,'ship'],[52,58,'bakery'],[50,59,'pink'],[48,59,'tree'],[55,59,'tower'],[45,48,'pink'],[47,49,'light'],[45,52,'flower'],[52,46,'shop'],[50,46,'pink'],[48,46,'tree'],[55,51,'flower'],[46,47,'house']])
  for(const [x,y,k,n] of [[10,10,'tower','北角灯塔'],[90,80,'shop','南星修理厂'],[80,15,'bakery','盐田面包坊'],[10,85,'house','旧税关']])add(x,y,k,n)
  focus(51,50)
 }else if(kind==='school'){
  populate([[2,2,'class','初等讲堂'],[5,2,'room','阅览室'],[7,3,'lab','校时室','两扇窗，一扇向海，一扇对着码头公钟。'],[2,5,'room','教员休息室'],[5,6,'class','航海教室'],[3,1,'shelf'],[6,1,'pot'],[1,4,'pot'],[2,7,'bench'],[3,7,'bench'],[7,6,'pot'],[8,5,'guest','弥音'],[4,4,'guest','南枝'],[3,5,'guest','小岚'],[9,2,'shelf'],[4,7,'rug'],[8,7,'light']])
  focus(7,3)
 }else if(kind==='home'){
  populate([[2,2,'room','起居室'],[5,2,'room','卧室'],[3,5,'desk'],[5,4,'shelf'],[2,6,'pot'],[1,4,'pot'],[6,6,'rug']]);focus(2,2)
 }else if(kind==='class'){
  for(let i of [2,4,6])for(let j of [3,5]){add(i,j,'desk');add(i,j+1,'chair')}
  populate([[1,1,'pot'],[4,1,'shelf'],[7,1,'pot'],[8,4,'guest','小岚']]);focus(4,3)
 }else if(kind==='desk'){
  populate([[1,1,'lamp','铜座绿灯'],[3,1,'book','夜班考勤簿'],[5,1,'ink'],[2,3,'paper','没寄出的信','信写到一半。「他们说末班船不能为一个人等。那，要是钟慢了呢？」'],[4,3,'drawer','带锁眼的抽屉','锁眼里塞着一截折断的铅笔尖。'],[6,2,'cup']]);focus(4,3)
 }else if(kind==='drawer'){
  populate([[1,2,'ink'],[2,1,'book','轮渡时刻表'],[4,2,'case','榉木表匣','木头上压出一枚很浅的指纹。'],[2,3,'seal']]);focus(4,2)
 }else if(kind==='box'){
  populate([[2,2,'clock','慢七分钟的怀表','表停在五点五十三分。背面那行字已经磨得很浅了。「妈，这回你慢慢走。」'],[4,1,'paper','旧船票','背面有一条褪了色的铅笔线。末班船，六点整。']]);focus(2,2)
 }else if(kind==='shelf'){
  populate([[1,1,'book'],[3,1,'case'],[2,3,'paper'],[5,2,'seal']]);focus(3,1)
 }else if(kind==='empty'){focus(3,2)}
 else{
  populate([[1,1,'shelf'],[2,1,'shelf'],[1,3,'pot'],[4,3,'desk',kind==='lab'?'校时长桌':'落地窗边的桌子'],[4,4,'chair'],[3,3,'lamp'],[5,1,'pot'],[2,5,'rug'],[3,5,'rug'],[6,3,'case'],[5,5,'guest','弥音']])
  if(kind==='room')add(6,2,'bed')
  else add(6,2,'shelf')
  focus(4,3)
 }
 // Only the original school owns the story trail. Other rooms use ordinary inventories.
 if(story){
  if(['world','city','school','lab','desk','drawer'].includes(kind))obj(m).story=true
 }else{
  if(kind==='city'){
   const school=obj(m)
   school.desc=defs.school[1]
   for(const [k,o] of Object.entries(m.items))if(o.k==='guest')delete m.items[k]
  }
  if(kind==='desk'){
   insert(m,2,3,'paper')
   insert(m,4,3,'drawer')
   insert(m,3,1,'book')
  }
  if(kind==='drawer'){insert(m,2,1,'book');insert(m,4,2,'case')}
  if(kind==='box'){insert(m,2,2,'seal');insert(m,4,1,'paper')}
 }
 changeScene(m,add,story)
 return m
}
export function atlas(title='旧海行省',city='潮生港',school='潮汐夜校',plan=null){
 const root=build('world',title,plan?.generated?prng(plan.seed)(900000)+1:1,true,plan)
 obj(root).name=city
 if(plan?.generated)obj(root).desc='沿路牌去往'+city+'的'+school+'。'
 const a={maps:{w:root},path:['w'],counter:0,undo:[],school,plan}
 enter(a);obj(current(a)).name=school
 return a
}
export const current=a=>a.maps[a.path.at(-1)]
const must=(ok,note)=>{if(!ok)throw Error(note)}
export function select(m,x,y){
 must(valid(m,x,y),'坐标超出地图');m.pick={x,y}
}
export function enter(a,number=1){
 const o=obj(current(a))
 must(o?.inside,'这件物品没有内部布局')
 const k=levelKeys(a.path.at(-1),o)[number-1]
 must(Number.isInteger(number)&&k,'找不到这一层')
 if(number===1)peek(a)
 must(a.maps[k],'本层记录不完整')
 a.path.push(k)
 return current(a)
}
export function switchFloor(a,number){
 const ctx=levelContext(a),k=ctx?.keys[number-1]
 must(Number.isInteger(number)&&k&&a.maps[k],'找不到这一层')
 a.path[a.path.length-1]=k
 return current(a)
}
// The new map and its parent link become visible in one undoable edit.
// Floors use a fresh ID even after undo and are never named by coordinates.
export function addFloor(a,{name='',kind,w,h,surface,hidden=true},sibling=false){
 const anchor=sibling?levelContext(a):null
 must(!sibling||anchor,'请选择建筑入口')
 const m=anchor?.m||current(a),p=m.pick,o=obj(m),cell=key(p.x,p.y)
 const parent=anchor?.parent||a.path.at(-1)
 const number=landings(o).length+1
 must(o?.k!=='guest'&&valid(m,p.x,p.y)&&!['water','void'].includes(ground(m,p.x,p.y)),'请选择有地面的格子或建筑')
 must(['city','room','desk'].includes(kind)&&[w,h].every(n=>Number.isInteger(n)&&n>0&&n<=100),'宽和深限 1 到 100 格')
 must(typeof name==='string'&&name.trim().length<=18&&!/[<>\u0000-\u001f]/.test(name),'名称限单行 18 字')
 const label=name.trim()||o?.name||({room:'新房间',city:'新街区',desk:'新桌面'})[kind]
 const child=make(kind,label,noise(p.x,p.y,a.counter+1))
 must(floors(child).includes(surface),'请选择适用的地面材质')
 const entrance=tabletop(m)?'case':inner(m)?'room':m.kind==='city'?'house':'town'
 const serial=a.counter+1
 const entry=o?{...o}:initializeObject(defs,entrance,p.x,p.y,{id:'u'+serial,name:label,desc:'从这里进入内部布局。',inside:kind})
 if(!o)entry.hidden=hidden!==false
 if(!o?.inside){entry.inside=kind;entry.id='ou'+serial}
 if(number>1)entry.levels=[...(o.levels||[]),o.id+'~'+serial]
 const id=levelKeys(parent,entry).at(-1)
 must(!Object.hasOwn(a.maps,id),'入口编号冲突')
 if(number>1)child.title=label+' · '+number+'F'
 Object.assign(child,{w,h,foundation:surface,grown:true,pick:{x:Math.ceil(w/2),y:Math.ceil(h/2)}})
 child.home={...child.pick}
 if(number>1&&!anchor)peek(a)
 if(anchor)a.path.pop()
 commit(a,m,[cell],()=>{m.items[cell]=entry;a.counter=serial;a.maps[id]=child})
 a.undo.at(-1).created=id
 a.path.push(id)
 return child
}
export function exitTo(a,i){
 must(Number.isInteger(i)&&i>=0&&i<a.path.length,'找不到上一层')
 a.path.length=i+1
 return current(a)
}
export const child=(a,o)=>o?.inside?a.maps[a.path.at(-1)+'/'+o.id]:null
export const near=(m,p)=>Math.abs(p.x-m.pick.x)+Math.abs(p.y-m.pick.y)
function commit(a,m,ids,fn){
 const keys=[...new Set(ids)]
 const finish={sky:m.sky,walls:m.walls,grown:m.grown}
 const old=keys.map(k=>({k,o:m.items[k],tile:m.terrain[k],art:m.tilesArt?.[k]}))
 fn()
 a.undo.push({path:a.path.slice(),old,finish,pick:m.pick})
 if(a.undo.length>48)a.undo.shift()
 m.revision++
}
export function edit(a,op,arg){
 const m=current(a),p=m.pick,k=key(p.x,p.y),o=obj(m)
 must(valid(m,p.x,p.y),'不能放在界外')
 if(!['pave','layout'].includes(op))must(ground(m,p.x,p.y)!=='void','先在这里铺设地面')
 if(op==='layout'){
  const {places,paint,sky,sides}=arg
  const ids=places.map(q=>key(q.x,q.y))
  must(ids.length<=m.w*m.h&&new Set(ids).size===ids.length,'布局有重叠')
  must(!sky||skies.includes(sky),'未知天色')
  must(sides.length===4&&sides.every(t=>!t||inner(m)&&walls.includes(t)),'墙面不适用')
  for(const [id,t] of paint){
   const [x,y]=id.split(',').map(Number)
   must(valid(m,x,y)&&ground(m,x,y)!=='void'&&!m.items[id]&&floors(m).includes(t),'铺设范围已变化')
  }
  for(const q of places){
   must(valid(m,q.x,q.y)&&ground(m,q.x,q.y)!=='void'&&kit(m).includes(q.k)&&!obj(m,q),'落点不可用')
   must(((paint.get(key(q.x,q.y))||ground(m,q.x,q.y))==='water')===(q.k==='ship'),'地面不匹配')
  }
  commit(a,m,[...ids,...paint.keys()],()=>{
   if(sky)m.sky=sky
   if(sides.some(Boolean))m.walls=sides.map((t,i)=>t||m.walls?.[i]||'默认')
   for(const [id,t] of paint)m.terrain[id]=t
   for(const q of places){
    const v=insert(m,q.x,q.y,q.k,q.name,q.desc,undefined,'u'+(++a.counter))
    v.appearance=q.look;v.usage=q.use
   }
  })
 }else if(op==='tileArt'){
  must(!arg||arg.source===ground(m,p.x,p.y),'铺面已更改，请重新选择地块')
  commit(a,m,[k],()=>{
   if(arg)(m.tilesArt??={})[k]=structuredClone(arg)
   else if(m.tilesArt){delete m.tilesArt[k];if(!Object.keys(m.tilesArt).length)delete m.tilesArt}
  })
 }else if(op==='decorate'){
  must(o&&o.k!=='guest','先选一件物品')
  commit(a,m,[k],()=>m.items[k]={...o,decor:structuredClone(arg)})
 }else if(op==='stamp'){
  must(arg?.length>0&&arg.length<=25,'请先选择组合')
  const spots=arg.map(t=>({...t,x:p.x+t.dx,y:p.y+t.dy}))
  const ids=spots.map(t=>key(t.x,t.y));must(new Set(ids).size===ids.length,'组合内有重叠')
  for(const q of spots){
   must(valid(m,q.x,q.y)&&ground(m,q.x,q.y)!=='void'&&kit(m).includes(q.k)&&!obj(m,q),'组合超出边界、已有物件或本层不适用')
   must((ground(m,q.x,q.y)==='water')===(q.k==='ship'),'组合跨到了不适用的地面')
  }
  commit(a,m,ids,()=>{for(let t of spots){
   let v=insert(m,t.x,t.y,t.k,t.name,t.desc,undefined,'u'+(++a.counter))
   if(t.decor)v.decor=structuredClone(t.decor)
  }})
 }else if(op==='place'){
  must(kit(m).includes(arg),'本层不支持这种部件')
  must(!o,'这一格已经有东西了')
  must((ground(m,p.x,p.y)==='water')===(arg==='ship'),'陆地和水面不匹配')
  commit(a,m,[k],()=>insert(m,p.x,p.y,arg,undefined,undefined,undefined,'u'+(++a.counter)))
 }else if(op==='pave'){
  const [type,cells]=arg
  must((floors(m).includes(type)||type==='void'&&m.foundation)&&cells.length&&cells.length<=10000,'不能铺设这类地面')
  for(let q of cells){
   must(valid(m,q.x,q.y),'超出地图')
   const here=obj(m,q)
   must(!here||type!=='void'&&(here.k==='ship')===(type==='water'),'先移开水陆不符的物件')
  }
  commit(a,m,cells.map(q=>key(q.x,q.y)),()=>{for(let q of cells){const id=key(q.x,q.y);if(type===m.foundation)delete m.terrain[id];else m.terrain[id]=type}})
 }else if(op==='move'){
  const z=key(arg.x,arg.y),item=obj(m,arg)
  must(item&&!o,'要移到没有其他物件的格子')
  must((ground(m,p.x,p.y)==='water')===(item.k==='ship'),'这里的地面不合适')
  commit(a,m,[k,z],()=>{delete m.items[z];m.items[k]={...item,...p}})
 }else{
  must(o,'请先选一件东西')
  if(op==='attach'){
   must(!o.inside&&o.k!=='guest','已经有内部结构或不可布置')
   commit(a,m,[k],()=>m.items[k]={...o,inside:'empty',id:'u'+(++a.counter)})
  }else if(op==='remove'){
   commit(a,m,[k],()=>delete m.items[k])
  }else if(op==='describe'){
   const name=arg.name.trim(),desc=arg.desc.trim()
   must(name.length>0&&name.length<=18&&desc.length<=120&&!/[\n\r]/.test(desc+name),'名称限 1 到 18 字，描述限单行 120 字')
   commit(a,m,[k],()=>m.items[k]={...o,name,desc,hidden:!!arg.hidden,...(desc!==o.desc?{appearance:desc,usage:''}:{})})
   const cm=child(a,o);if(cm&&!cm.foundation)cm.title=name
  }else throw Error('没有这个操作')
 }
}
export function undo(a){
 must(a.undo.length,'没有更早的改动')
 const e=a.undo.pop();a.path=e.path.slice()
 if(e.created)delete a.maps[e.created]
 for(let i=1;i<a.path.length;i++){
  const parent=a.maps[a.path[i-1]],o=Object.values(parent.items).find(v=>landings(v).includes(a.path[i].split('/').at(-1)))
  if(o)parent.pick={x:o.x,y:o.y}
 }
 const m=current(a)
 for(const {k,o,tile,art}of e.old){
  if(art)(m.tilesArt??={})[k]=art
  else if(m.tilesArt){delete m.tilesArt[k];if(!Object.keys(m.tilesArt).length)delete m.tilesArt}
  if(o){m.items[k]=o;const cm=child(a,o);if(cm&&!cm.foundation)cm.title=o.name}else delete m.items[k]
  if(tile)m.terrain[k]=tile;else delete m.terrain[k]
 }
 for(const [k,v] of Object.entries(e.finish||{}))if(v===undefined)delete m[k];else m[k]=v
 m.pick=e.pick;m.revision++
}
export function route(a){
 return a.path.map((id,i)=>{
  const m=a.maps[id]
  return {title:m.title,site:obj(m),p:m.pick,kind:m.kind}
 })
}
export function brief(a,profile={},radius=3){
 const stack=route(a),m=current(a)
 let out=[]
 for(let i=0;i<stack.length;i++){
  const v=stack[i],loc=v.site
  if(loc?.hidden){out.push('后续内部位置未公开。');return out.join('\n')}
  if(i<stack.length-1)out.push(v.title+' '+at(v.p)+' → '+loc.name)
 }
 out.push(m.title+'｜'+size(m)+'｜焦点 '+at(m.pick)+'。本层 X 向右下，Y 向左下。')
 const list=[]
 for(let y=Math.max(1,m.pick.y-radius);y<=Math.min(m.h,m.pick.y+radius);y++)
 for(let x=Math.max(1,m.pick.x-radius);x<=Math.min(m.w,m.pick.x+radius);x++){
  const o=obj(m,{x,y})
  if(o&&!o.hidden&&near(m,o)<=radius)list.push(o)
 }
 list.sort((a,b)=>near(m,a)-near(m,b))
 for(const o of list.slice(0,16))out.push(at(o)+' '+displayName(a,o)+'｜'+(o.k==='guest'&&profile[o.slot]?profile[o.slot]+(o.desc!==defs.guest[1]?o.desc:''):o.desc)+(colorDecor(o)?' '+colorDecor(o)+'。':''))
 return out.join('\n')
}

export function peek(a){
 const m=current(a),o=obj(m)
 if(!o?.inside)return null
 const k=a.path.at(-1)+'/'+o.id
 return a.maps[k]??=build(o.inside,o.name,noise(o.x,o.y,m.seed)+a.path.length,!!o.story,a.plan)
}

export function locateStory(a){
 const world=a.maps.w,port=Object.values(world.items).find(o=>o.story)
 const city=port&&a.maps['w/'+port.id],school=city&&Object.values(city.items).find(o=>o.story)
 must(port&&school,'原港口或学校已移除，可用撤回恢复')
 exitTo(a,0);select(world,port.x,port.y);enter(a);select(city,school.x,school.y)
}
export function packAtlas(a){
 const pack={...a,undo:[],maps:{}}
 const todo=['w']
 while(todo.length){
  const id=todo.pop(),m=a.maps[id]
  pack.maps[id]=m
  for(const o of Object.values(m.items)){
   if(o.inside)for(const k of levelKeys(id,o))if(a.maps[k])todo.push(k)
  }
 }
 return JSON.stringify(pack).replaceAll('<','\\u003c')
}

export function displayName(a,o){
 return o?.k==='guest'&&a.team?.[names.indexOf(o.slot)]?.values.name||o?.name
}
export function sample(m){
 const out=[]
 for(let o of Object.values(m.items)){
  let dx=o.x-m.pick.x,dy=o.y-m.pick.y
  if(Math.abs(dx)<=1&&Math.abs(dy)<=1&&kit(m).includes(o.k)&&!o.hidden)
    out.push({k:o.k,dx,dy,decor:o.decor?{...o.decor}:undefined})
 }
 return out
}
export const turn=parts=>parts.map(v=>({...v,dx:-v.dy,dy:v.dx}))
