import {defs,kit,kindName,key,valid,inner,tabletop,floors,tiles,skies,walls,ground,edit,current,obj,noise} from './atlas.mjs'

import {typeId,tokenById,token,finishId,finishName} from './tokens.mjs'
import {prng} from './design.mjs'
const point=(x,y)=>({x,y})
const good=n=>Number.isSafeInteger(n)&&n>0
const check=(yes,msg='请检查物件表和布局格式')=>{if(!yes)throw Object.assign(Error(msg),{code:'LAYOUT_FORMAT'})}
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u001f<>\u007f\u2028\u2029]/.test(s)
const locked=(m,x,y)=>obj(m,point(x,y))||m.home?.x===x&&m.home?.y===y||['road','quay','square','void'].includes(ground(m,x,y))
const allowed=(m,area,x,y)=>valid(m,x,y)&&(!area||area.has(key(x,y)))&&!locked(m,x,y)
const label=(m,k)=>floors(m).find(t=>tiles[t]===k)
export function designArea(m,box){
 if(!box)return null
 const [l,t,r,b]=box
 check(valid(m,l,t)&&valid(m,r,b)&&r>=l&&b>=t,'请检查重绘范围')
 const set=new Set()
 for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)if(!locked(m,x,y))set.add(key(x,y))
 check(set.size,'范围里没有可改动的格子')
 return set
}
function rows(m,area){
 return Array.from({length:m.h},(_,j)=>{
  let prev='',n=0,out=''
  for(let x=1;x<=m.w;x++){
   const c=!allowed(m,area,x,j+1)?'#':ground(m,x,j+1)==='water'?'水':'点'
   if(c!==prev&&n){out+=n+prev;n=0}
   prev=c;n++
  }
  return out+n+prev
 })
}
export function designBrief(m,seed,area=null,last=null){
 const v={点子:seed.slice(0,800),层:kindName[m.kind],尺寸:[m.w,m.h],类型:Object.fromEntries(kit(m).map(k=>[typeId(k),defs[k][0]])),
  格图:rows(m,area),范围:area?[...area].map(k=>k.split(',').map(Number)):'整层',材质:floors(m).map(k=>tiles[k]),天色:area?[]:skies,墙面:area||!inner(m)?[]:walls}
 if(last)v.上版=encodeDesign(last)
 return v
}
// Encode only generated proposals. Do not inspect arbitrary item text or player notes.
export function encodeDesign(d,numeric=false){
 const ids=new Map(),物件=[],布局=[],地面=[]
 const ordered=numeric?[...d.places].sort((a,b)=>a.y-b.y||a.x-b.x):d.places
 for(const q of ordered){
  const data=[typeId(q.k),q.name,q.look,q.use],k=JSON.stringify(data)
  if(!ids.has(k)){ids.set(k,ids.size+1);物件.push([ids.get(k),...data])}
  布局.push([ids.get(k),q.x,q.y])
 }
 // Carry identical horizontal runs instead of repeating thousands of instances.
 function runs(items,paint){
  items.sort((a,b)=>a[2]-b[2]||a[1]-b[1])
  const list=[]
  for(const [t,x,y] of items){
   const a=list.at(-1)
   if(a&&a[0]===t&&a[2]===y&&x===a[1]+a[3])a[3]++
   else list.push([t,x,y,1,1])
  }
  return paint?list:list.map(q=>q[3]===1?q.slice(0,3):[...q,1,1])
 }
 for(const [id,t] of d.paint)地面.push([numeric?token('floor',t).id:tiles[t],...id.split(',').map(Number)])
 return {物件,布局:runs(布局,false),地面:runs(地面,true),天空:numeric&&d.sky?finishId('sky',d.sky):d.sky,四壁:numeric?d.sides.map(k=>k?finishId('wall',k):''):d.sides}
}
export function planLayout(m,data,area=null,prior=null){
 check(data&&Object.keys(data).every(k=>['物件','布局','地面','天空','四壁'].includes(k)))
 const {物件:forms,布局:lines,地面:surface=[],天空:skyValue='',四壁:wallValues=['','','','']}=data
 const sky=typeof skyValue==='number'?finishName('sky',skyValue):skyValue
 check(Array.isArray(wallValues),'请给四面墙')
 const sides=wallValues.map(t=>typeof t==='number'?finishName('wall',t):t)
 check(Array.isArray(forms)&&forms.length<=10000&&Array.isArray(lines)&&lines.length<=10000&&Array.isArray(surface)&&surface.length<=10000)
 check((sky===''||!area&&skies.includes(sky))&&Array.isArray(sides)&&sides.length===4&&sides.every(t=>t===''||!area&&inner(m)&&walls.includes(t)),'天色或墙面超出范围')
 if(prior)check(prior.revision===m.revision&&prior.layer===m,'地图已变化，请重新生成')
 const keep=k=>!!area&&!area.has(k),paint=new Map([...(prior?.paint||[])].filter(([k])=>keep(k)))
 const places=(prior?.places||[]).filter(q=>keep(key(q.x,q.y))),seen=new Set(places.map(q=>key(q.x,q.y)))
 const schemas=new Map(),kitSet=new Set(kit(m))
 for(const row of forms){
  check(Array.isArray(row)&&row.length===5)
  const [id,token,name,look,use]=row,k=tokenById(token,'object')?.key
  check(good(id)&&!schemas.has(id)&&good(token)&&kitSet.has(k)&&text(name,18)&&name.trim()&&text(look,56)&&text(use,56),'物件编号、类型或文字不合规')
  schemas.set(id,{k,name:name.trim(),look,use,desc:[look,use].filter(Boolean).join('。')||defs[k][1]})
 }
 let skipped=0,work=0
 function rect(x,y,w,h,dx,dy,visit){
  check([x,y,w,h,dx,dy].every(good)&&valid(m,x+(w-1)*dx,y+(h-1)*dy)&&dx<=100&&dy<=100,'坐标或铺排越界')
  work+=w*h;check(work<=50000,'重复铺排过多')
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)visit(x+i*dx,y+j*dy)
 }
 for(const row of surface){
  check(Array.isArray(row)&&row.length===5)
  const [name,x,y,w,h]=row,t=typeof name==='number'?floors(m).find(k=>token('floor',k)?.id===name):label(m,name)
  check(t,'本层没有该地面')
  rect(x,y,w,h,1,1,(u,v)=>{
   if(!allowed(m,area,u,v)){skipped++;return}
   paint.set(key(u,v),t)
  })
 }
 for(const line of lines){
  check(Array.isArray(line)&&[3,7].includes(line.length))
  const [id,x,y,w=1,h=1,dx=1,dy=1]=line,f=schemas.get(id)
  check(f,'缺少对应的物件表')
  rect(x,y,w,h,dx,dy,(u,v)=>{
   const z=key(u,v),tile=paint.get(z)||ground(m,u,v)
   if(!allowed(m,area,u,v)||['road','square','quay'].includes(tile)||(tile==='water')!==(f.k==='ship')){
    check(line.length===7,'落点锁定或地面不符');skipped++;return
   }
   check(!seen.has(z),'同一格放了多件物品')
   seen.add(z);places.push({...f,x:u,y:v})
  })
 }
 return {revision:m.revision,layer:m,places,paint,sky:sky||prior?.sky||'',sides:sides.map((s,i)=>s||prior?.sides[i]||''),skipped}
}
export function drawPlan(d){
 const m=d.layer,items={...m.items},terrain={...m.terrain,...Object.fromEntries(d.paint)}
 for(const o of d.places)items[key(o.x,o.y)]=o
 return {...m,cam:m.cam&&{...m.cam},items,terrain,sky:d.sky||m.sky,walls:d.sides.map((s,i)=>s||m.walls?.[i]||'默认')}
}
export function acceptDesign(a,d){
 check(d.layer===current(a)&&d.revision===d.layer.revision,'地图已变化，未采用')
 check(d.places.length||d.paint.size||d.sky||d.sides.some(Boolean),'草稿没有变化')
 edit(a,'layout',d)
}
export function localDesign(m,area,prior,small=false,step=0){
 const group=m.kind==='world'?['tree','pink','rock','town']:m.kind==='city'?['house','tree','bench','flower','bakery','light']:tabletop(m)?['paper','ink','cup','book']:['desk','chair','pot','lamp']
 const options=group.map(k=>[typeId(k),typeId(k),defs[k][0],defs[k][1],''])
 const slots=[]
 for(let y=1;y<=m.h;y++)for(let x=1;x<=m.w;x++){
  if(!allowed(m,area,x,y)||ground(m,x,y)==='water')continue
  slots.push({x,y,n:noise(x,y,m.seed+(m.revision||0)+1+step)})
 }
 slots.sort((a,b)=>a.n-b.n)
 const n=Math.min(slots.length,small?2:Math.max(1,Math.floor(slots.length*.16)))
 return planLayout(m,{物件:options,布局:slots.slice(0,n).map(({x,y},i)=>[options[i%options.length][0],x,y])},area,prior)
}
export function growLayer(a){
 const m=current(a)
 if(!a.autoGrow||m.grown)return false
 const draft=localDesign(m,null,null,true)
 if(!draft.places.length)return false
 acceptDesign(a,draft);m.grown=true
 return true
}

// Fill open lots in related clusters. Paths, water boundaries, entrances,
// existing furniture and nested layers remain owned by the current save.
export function rollScene(m,seed){
 const rand=prng(seed),pick=xs=>xs[rand(xs.length)]
 const inside=inner(m),table=tabletop(m)
 const sets=table?[['paper','ink','seal'],['clock','lamp','book'],['cup','paper','pot']]:
  inside?[['desk','chair','lamp'],['shelf','book','rug'],['bed','pot','case']]:
  m.kind==='world'?[['town','tree','rock'],['city','pink','tree']]:
  [['house','pink','bench'],['shop','light','tree'],['bakery','flower','bench'],['school','well','tree']]
 const accent=pick(table?['oak','walnut','felt']:inside?['oak','porcelain','slate','walnut','wood']:['soil','grass','slate'])
 const places=[],paint=[],open=new Set(),anchors=[]
 const seedInt=rand(900000)+1
 for(let y=1;y<=m.h;y++)for(let x=1;x<=m.w;x++){
  if(!allowed(m,null,x,y)||ground(m,x,y)==='water')continue
  if(inside&&m.w>=6&&(x===Math.ceil(m.w/2)||y===m.h))continue
  open.add(key(x,y))
  anchors.push({x,y,d:noise(x,y,seedInt)})
  if(inside||noise(x>>2,y>>2,seedInt)<160)paint.push([token('floor',accent).id,x,y,1,1])
 }
 const budget=inside?Math.min(9,Math.ceil(anchors.length*.26)):Math.min(160,Math.ceil(anchors.length*.09))
 const forms=new Map()
 for(const p of anchors.sort((a,b)=>a.d-b.d)){
  if(!open.has(key(p.x,p.y))||places.length>=budget)continue
  const group=pick(sets),sign=rand(2)?1:-1
  for(const [j,k] of group.entries()){
   const x=p.x+(j===1?sign:0),y=p.y+(j===2?sign:0)
   if(places.length>=budget||!open.delete(key(x,y)))continue
   const n=typeId(k)
   forms.set(n,[n,n,defs[k][0],defs[k][1],j?'配套陈设':'场景焦点'])
   places.push([n,x,y])
  }
 }
 const wall=pick([201,202,203,204,205])
 return planLayout(m,{物件:[...forms.values()],布局:places,地面:paint,天空:301+rand(5),四壁:inside?[wall,206,206,wall]:['','','','']})
}
