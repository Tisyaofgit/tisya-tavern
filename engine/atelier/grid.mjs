// Grid positions are 1-based. Positive X goes down-right, positive Y down-left.
export const N=10, dock=[5,10],dirs=[[0,1],[1,0],[0,-1],[-1,0]],direction=['西南','东南','东北','西北']
export const xy=p=>p.join(',')
export const at=p=>'('+xy(p)+')'
export const valid=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isInteger(v)&&v>0&&v<=N)
export const step=(p,[a,b])=>[p[0]+a,p[1]+b]
export const dist=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])
export const foot=t=>[[0,0],[1,0],[0,1],[1,1]].map(d=>step(t.pos,d))
export const door=t=>step(t.pos,[[0,2],[2,1],[1,-1],[-1,0]][t.dir])
export const findRoom=(s,p)=>s.rooms.findIndex(t=>t&&foot(t).some(q=>xy(q)===xy(p)))
export const streets={
 road:['石板路','浅色石板拼得紧，缝里还存着上一阵雨。'],
 tree:['海松','深绿的松针弯向背风的一侧。'],
 plum:['花树','一树粉白，风过的时候，地上便多出一层薄花。'],
 lightpost:['路灯','铁杆上的玻璃灯把石沿照成蜂蜜色。'],
 box:['货箱','码头用的木箱，打着两道黄铜箍。'],
 chair:['长椅','长椅靠背磨得发亮，坐下就能闻到木头里的海盐。'],
 well:['水井','青石井沿压着一截麻绳，木桶悬在半空。'],
 flower:['花圃','红白相间的小花从石槽里垂下来。']
}
const test=(x,t)=>{if(!x)throw Error(t)}
export function path(s,a,b){
 const possible=p=>valid(p)&&s.map.tiles[xy(p)]?.kind==='road'
 if(!possible(a)||!possible(b))return null
 const todo=[[a]],seen=new Set([xy(a)])
 for(const route of todo){
  const end=route.at(-1)
  if(xy(end)===xy(b))return route
  for(let d of dirs){
   const q=step(end,d)
   if(possible(q)&&!seen.has(xy(q))){seen.add(xy(q));todo.push([...route,q])}
  }
 }
 return null
}
export const ready=t=>!!t&&t.access!==false&&t.items.some(Boolean)
export const adjacent=(t,r)=>t?.pos&&r?.pos&&Math.min(...foot(t).flatMap(p=>foot(r).map(q=>dist(p,q))))===1
export function neighbors(s,i){
 const t=s.rooms[i]
 return s.rooms.map((a,j)=>a&&j!==i&&ready(a)&&ready(t)&&a.type!==t.type&&adjacent(a,t)?j:-1).filter(j=>j>=0)
}
export const passInfo=s=>s.rooms.map(t=>t&&path(s,dock,door(t)))
export function link(s){
 for(let [i,t] of s.rooms.entries())if(t){
  t.access=!!path(s,dock,door(t))
  if(!t.access)disperse(s,i)
 }
 s.town.service=s.rooms.filter(ready).length
}
function disperse(s,i){
 s.seen[i]=''
 for(let u of s.town.people)if(u.at===i){u.at=-1;u.now='回到码头';u.why='原来的位置暂时不能去';u.onQuay=true}
}
export function createMap(s){
 s.map={tiles:{},hero:[5,5],counter:2}
 s.rooms[0]=initRoom(s.rooms[0],[2,3],0,1)
 s.rooms[1]=initRoom(s.rooms[1],[7,3],0,2)
 const tile=(kind,p)=>s.map.tiles[xy(p)]={kind,id:++s.map.counter}
 for(let n=1;n<=10;n++){tile('road',[5,n]);if(n!==5)tile('road',[n,5])}
 for(const [k,ps] of Object.entries({
  tree:[[1,1],[2,1],[1,2],[6,1],[10,4],[1,8],[10,10],[9,10]],
  plum:[[3,2],[9,2],[2,8],[8,9]],lightpost:[[4,4],[9,4],[6,6],[4,9]],
  flower:[[1,4],[4,3],[8,2],[9,8],[3,9]],well:[[2,6]],chair:[[6,4],[4,7]],box:[[10,1],[6,10],[7,10],[1,9]]
 }))for(let p of ps)tile(k,p)
 for(const u of s.town.people)u.onQuay=true
 link(s);return s
}
export function initRoom(t,pos,dir,no){
 return {...t,pos:[...pos],dir,id:no,parts:{},items:[...t.items,'',''].slice(0,4)}
}
export function exactFree(s,p,skip=-1){
 if(!valid(p))return false
 const i=findRoom(s,p)
 return (i<0||i===skip)&&!s.map.tiles[xy(p)]&&xy(s.map.hero)!==xy(p)
}
export function checkLot(s,pos,dir,skip=-1){
 test(valid(pos)&&Number.isInteger(dir)&&dir>=0&&dir<4,'请选择地块与朝向')
 const t={pos,dir}
 for(let p of foot(t)){
  test(valid(p),'屋子越过了水岸，试试往里挪一格')
  test(exactFree(s,p,skip),at(p)+' 已被占用，先腾空这里')
 }
 test(valid(door(t)),'门外没有落脚处，请转向')
}
export function mapAction(s,op,v){
 if(op==='walk'){
  test(valid(v)&&path(s,s.map.hero,v),'请沿连通的石板路行走')
  s.map.hero=[...v]
 }else if(op==='relocate'){
  const [i,p,d]=v,t=s.rooms[i]
  test(t,'没有这座建筑');checkLot(s,p,d,i)
  if(xy(p)!==xy(t.pos))disperse(s,i)
  t.pos=[...p];t.dir=d
 }else if(op==='demolish'){
  test(Number.isInteger(v)&&v>=2&&s.rooms[v],'两处原始铺面可以搬迁，不能拆除')
  disperse(s,v);s.rooms[v]=null
 }else if(op==='transfer'){
  const [i,j,n,m]=v,t=s.rooms[i],h=s.rooms[n]
  test(t&&h&&[j,m].every(x=>Number.isInteger(x)&&x>=0&&x<4)&&t.items[j]&&!h.items[m],'请选择一件家具和空位')
  test(i===n||!h.items.includes(t.items[j]),'目标屋里已有同款家具')
  h.items[m]=t.items[j];t.items[j]=''
  h.parts[m]=t.parts[j]||{};delete t.parts[j]
 }else if(op==='unfit'){
  const [i,j]=v,t=s.rooms[i]
  test(t&&Number.isInteger(j)&&t.items[j],'此处没有家具')
  t.items[j]='';delete t.parts[j]
 }else if(op==='paint'){
  const [kind,cells]=v
  test(kind==='erase'||Object.hasOwn(streets,kind),'无此部件')
  test(Array.isArray(cells)&&cells.length>0&&cells.length<=100,'请选择地块')
  for(let p of cells){
   test(valid(p),'地块越界')
   const k=xy(p),old=s.map.tiles[k]
   if(kind==='erase'){
    test(k!==xy(dock)&&k!==xy(s.map.hero),'这里是渡口或旅人的落脚处')
    test(findRoom(s,p)<0,'要移动房屋，请先在查看模式选中它')
    delete s.map.tiles[k]
   }else{
    if(old?.kind===kind)continue
    test(exactFree(s,p),at(p)+' 已占用，请先移除原物')
    s.map.tiles[k]={kind,id:++s.map.counter}
   }
  }
  test(path(s,dock,s.map.hero),'这会困住旅人。先让旅人回到渡口或留一条路')
 }else throw Error('地图操作无效')
 link(s)
}
export const gridOps=['walk','relocate','demolish','transfer','unfit','paint']
export function peopleAt(s){
 const out=[s.map.hero]
 const wait=[[5,8],[5,7],[5,6],[5,10],[5,9],[5,5]]
 for(const [j,u] of s.town.people.entries()){
  const t=s.rooms[u.at]
  if(t){
   const slot=s.town.people.slice(0,j).filter(x=>x.at===u.at).length
   out.push(foot(t)[2+slot])
  }else if(u.onQuay)out.push(wait.find(q=>!out.some(p=>p&&xy(p)===xy(q))&&path(s,dock,q))||dock)
  else out.push(null)
 }
 return out
}
export function roadRuns(s,allow=()=>true){
 const seen=new Set(),runs=[]
 const yes=p=>valid(p)&&allow(p)&&s.map.tiles[xy(p)]?.kind==='road'
 for(const [dx,dy] of [[1,0],[0,1]])for(let y=1;y<=N;y++)for(let x=1;x<=N;x++){
  let a=[x,y],b=a
  if(!yes(a)||yes([x-dx,y-dy]))continue
  while(yes(step(b,[dx,dy]))){seen.add(xy(b));b=step(b,[dx,dy]);seen.add(xy(b))}
  if(b!==a)runs.push(at(a)+'–'+at(b))
 }
 for(const v in s.map.tiles)if(!seen.has(v)&&yes(v.split(',').map(Number)))runs.push('('+v+')')
 return runs
}

export function travelRoutes(prev,next){
 const src=peopleAt(prev),dest=peopleAt(next)
 return src.map((p,j)=>{
  const a=j&&prev.rooms[prev.town.people[j-1].at],b=j&&next.rooms[next.town.people[j-1].at]
  const start=a?door(a):p||dock,end=b?door(b):dest[j]||dock
  if(xy(start)===xy(end))return null
  const route=path(next,start,end)
  return route?.length>1?route:null
 })
}
