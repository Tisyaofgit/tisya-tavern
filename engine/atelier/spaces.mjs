// Numbered plans are drafts over the existing workshop atlas. No second map store.
import {addFloor, current, select, obj, key, valid, ground, edit, defs} from './atlas.mjs'
import {levelKeys, linkedRoute} from './floor-links.mjs'
import {initializeObject} from './tokens.mjs'

const ensure=(ok,code='SPACE_INPUT')=>{if(!ok)throw Object.assign(Error(code),{code})}
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const line=(s,n=18)=>typeof s==='string'&&s.trim()!==''&&s.length<=n&&!/[<>\u0000-\u001f\u2028\u2029]/.test(s)
const code=p=>key(p.x,p.y)
export const spaceTypes=Object.freeze([
 ['地点','town'],['建筑','house'],['房间','room'],['楼梯','rug'],
 ['桌台','desk'],['座椅','chair'],['立柜','shelf'],['镜面','case'],
 ['录放设备','clock'],['灯','lamp'],['帘架','rug'],['操作点','seal'],
 ['门','room'],['窗口','paper']
].map(([name,icon],i)=>Object.freeze({id:i+1,name,icon})))
// The visible brush numbers 1–8 match the furniture slots in a creation sheet.
export function brushType(n){
 ensure(int(n,1,spaceTypes.length),'SPACE_POINT')
 return n<=8?n+4:n<=12?n-8:n
}
export function brushNumber(type){
 ensure(int(type,1,spaceTypes.length),'SPACE_POINT')
 return type<=4?type+8:type<=12?type-4:type
}
export const surfaces=Object.freeze(['wood','tile','felt','slate'])
const clear=(m,p)=>valid(m,p.x,p.y)&&!['void','water'].includes(ground(m,p.x,p.y))&&!obj(m,p)
const neighbors=p=>[{x:p.x,y:p.y-1},{x:p.x-1,y:p.y},{x:p.x+1,y:p.y},{x:p.x,y:p.y+1}]
// One flood per affected floor. Objects are used from an adjacent walkable cell.
function flood(m,start){
 ensure(start&&clear(m,start),'SPACE_ENTRY')
 const prev=new Map([[code(start),null]]),todo=[start]
 for(let i=0;i<todo.length;i++)for(const q of neighbors(todo[i])){
  if(!clear(m,q)||prev.has(code(q)))continue
  prev.set(code(q),todo[i]);todo.push(q)
 }
 return prev
}
export function walkSpace(m,to,start=m.home){
 ensure(valid(m,to.x,to.y),'SPACE_BOUNDS')
 const prev=flood(m,start),goals=new Set((obj(m,to)?neighbors(to):[to]).map(code))
 let target;for(const k of prev.keys())if(goals.has(k)){target=k;break}
 if(!target)return null
 const [x,y]=target.split(',').map(Number),out=[]
 for(let p={x,y};p;p=prev.get(code(p)))out.push(p)
 return out.reverse()
}
export function checkSpace(m){
 ensure(m.spatial===1&&int(m.w,1,100)&&int(m.h,1,100))
 const prev=flood(m,m.home),ids=new Set()
 for(const [k,o] of Object.entries(m.items)){
  ensure(k===code(o)&&valid(m,o.x,o.y)&&!['void','water'].includes(ground(m,o.x,o.y)),'SPACE_BOUNDS')
  ensure(o.id&&!ids.has(o.id),'SPACE_ID');ids.add(o.id)
  ensure(neighbors(o).some(p=>prev.has(code(p))),'SPACE_BLOCKED')
 }
 return {walkable:prev.size,objects:ids.size}
}
export function spaceFocus(a,id){
 const path=[],maps={...a.maps}
 let k=''
 for(const part of id.split('/')){
  const parent=k;k=k?parent+'/'+part:part
  ensure(maps[k]&&path.length<64,'SPACE_LINK')
  if(parent){
   const m=maps[parent],o=Object.values(m.items).find(o=>levelKeys(parent,o).includes(k))
   ensure(o,'SPACE_LINK');maps[parent]={...m,pick:{x:o.x,y:o.y}}
  }
  path.push(k)
 }
 ensure(linkedRoute(maps,path),'SPACE_LINK')
 return {...a,maps,path,undo:[]}
}
function createLayer(a,info){
 const {name,w=9,h=7,kind='room',surface=kind==='city'?'grass':'wood'}=info
 ensure(line(name)&&['room','city','desk'].includes(kind)&&int(w,3,100)&&int(h,3,100))
 const p=current(a),o=obj(p),parent=a.path.at(-1)
 ensure(o&&a.path.length<64,'SPACE_LINK')
 const old=o.id,first=!a.maps[parent+'/'+old]
 if(first){
  ensure(!o.levels?.length,'SPACE_LINK')
  // addFloor assigns a fresh entrance for a flat item. Keep its original identity instead.
  p.items[code(o)]={...o,inside:null}
 }
 const layer=addFloor(a,{name,w,h,kind,surface,hidden:!!o.hidden})
 if(first){
  const generated=a.path.pop(),stable=parent+'/'+old
  delete a.maps[generated];a.maps[stable]=layer;a.path.push(stable)
  p.items[code(o)]={...o,inside:kind}
 }
 layer.title=name;layer.spatial=1;layer.pick={x:Math.ceil(w/2),y:h};layer.home={...layer.pick}
 return layer
}
function pointInfo(d){
 const {name,desc,gate=1,minutes=1,type}=d
 ensure(int(type,1,spaceTypes.length)&&line(name)&&line(desc,120)&&int(gate,1,5)&&int(minutes,1,240),'SPACE_POINT')
 return {name,desc,k:spaceTypes[type-1].icon,hidden:gate!==1,space:{type,gate,minutes,assignment:d.assignment===true}}
}
function fork(a){
 const m=current(a)
 return {...a,undo:[],path:[...a.path],maps:{...a.maps,[a.path.at(-1)]:{...m,items:{...m.items},terrain:{...m.terrain}}}}
}
export function extendSpace(a,at,info){
 const next=fork(a),m=current(next)
 select(m,at.x,at.y)
 ensure(obj(m)?.id===info.owner&&info.owner,'SPACE_ID')
 createLayer(next,info);checkSpace(current(next))
 return next
}
// Discard the fork on any error. Retain untouched maps, drafts, game and team.
export function paintSpace(a,commands){
 ensure(Array.isArray(commands)&&commands.length>0&&commands.length<=10000)
 const next=fork(a),m=current(next)
 ensure(m.spatial===1,'SPACE_LAYER')
 for(const d of commands){
  ensure(d&&valid(m,d.x,d.y),'SPACE_BOUNDS')
  select(m,d.x,d.y)
  const o=obj(m),k=code(d)
  if(d.op==='floor'){
   ensure(!o,'SPACE_OCCUPIED')
   edit(next,'pave',[d.surface,[m.pick]])
  }else if(d.op==='place'){
   ensure(clear(m,m.pick),'SPACE_OCCUPIED')
   const info=pointInfo(d)
   m.items[k]={...initializeObject(defs,info.k,d.x,d.y,{id:'u'+(++next.counter),inside:null}),...info}
   m.revision++
  }else{
   ensure(o?.space&&o.id===d.id,'SPACE_ID')
   if(d.op==='move'){
    ensure(clear(m,d.to),'SPACE_OCCUPIED')
    select(m,d.to.x,d.to.y);edit(next,'move',{x:d.x,y:d.y})
   }else if(d.op==='remove'){
    ensure(!o.inside,'SPACE_CHILD');edit(next,'remove')
   }else if(d.op==='update'){
    const info=pointInfo(d)
    ensure(!o.inside||info.space.type===o.space.type,'SPACE_CHILD')
    m.items[k]={...o,...info};m.revision++
   }else ensure(false)
  }
 }
 checkSpace(m);next.undo=[]
 return next
}
// Start at the chosen W03 anchor. A plan may contain any number of nested interiors.
export function drawPlan(a,at,plan){
 ensure(plan&&Array.isArray(plan.cells),'SPACE_PLAN')
 const parent=a.path.at(-1),o=obj(current(a),at)
 ensure(o&&o.id===plan.owner&&!a.maps[parent+'/'+o.id],'SPACE_ANCHOR')
 function draw(base,p,node){
  ensure(Array.isArray(node.cells)&&node.cells.length<=10000,'SPACE_PLAN')
  let r=extendSpace(base,p,node)
  const id=r.path.at(-1)
  if(node.cells.length)r=paintSpace(r,node.cells)
  for(const c of node.cells){
   if(c.layers===undefined)continue
   ensure(c.op==='place'&&Array.isArray(c.layers)&&c.layers.length,'SPACE_PLAN')
   for(const child of c.layers){
    const point=obj(current(r),c)
    ensure(point?.space,'SPACE_PLAN')
    r=spaceFocus(draw(r,c,{...child,owner:point.id}),id)
   }
  }
  return r
 }
 return draw(a,at,plan)
}
// Callers resolve proof against the actor, room and time before invoking this function.
export function permitSpace(gate,facts){
 ensure(int(gate,1,5),'SPACE_GATE')
 const f=facts??{}
 return [false,true,f.reserved===true,f.onDuty===true,f.cleanShoes===true&&f.ticket===true,f.reserved===true&&f.consent===true][gate]
}
export function spaceDiagnostics(a){
 try{
  const m=current(a)
  if(m?.spatial!==1)return {stage:'empty',code:'SPACE_EMPTY'}
  const stats=checkSpace(m)
  return {stage:'available',code:'SPACE_READY',...stats,depth:a.path.length}
 }catch{return {stage:'error',code:'SPACE_INVALID'}}
}
export const spaceDataReader=(a,reader)=>async()=>({...await reader?.(),spaces:spaceDiagnostics(a)})

// A flat list can be produced a floor at a time. Both zeroes ask for placement.
// Explicit footprints and walls take precedence over automatic placement.
export function arrangeSpace(owner,rows){
 ensure(Array.isArray(rows)&&rows.length>0&&rows.length<=4000,'SPACE_ROWS')
 const names=new Set(),layers=new Map(),points=new Map(),index=new Map()
 const roots=[],soil=['grass','road','square','soil','water','slate']
 for(const row of rows){
  ensure(row&&typeof row==='object','SPACE_ROW')
  if(row.op==='area')continue
  ensure(typeof row.ref==='string'&&/^[a-zA-Z0-9_-]{1,32}$/.test(row.ref)&&!names.has(row.ref),'SPACE_ID')
  names.add(row.ref)
  if(row.op==='layer'){
   const {name,w,h,surface}=row,kind=row.kind??'room'
   ensure(line(name)&&int(w,3,100)&&int(h,3,100)&&['city','room'].includes(kind),'SPACE_LAYER')
   ensure((kind==='city'?soil:surfaces).includes(surface)&&surface!=='water','SPACE_SURFACE')
   const layer={name,w,h,surface,kind,cells:[]}
   layers.set(row.ref,layer);index.set(layer,{fixed:[],auto:[],areas:[]})
   if(row.parent===null)roots.push(layer)
  }else{
   ensure(row.op==='point','SPACE_ROW')
   const {name,desc,space}=pointInfo(row),type=space.type
   points.set(row.ref,{op:'place',name,desc,type,gate:space.gate,minutes:space.minutes})
  }
 }
 ensure(roots.length===1,'SPACE_ROOT')
 for(const row of rows){
  if(row.op==='layer'){
   if(row.parent!==null){
    const door=points.get(row.parent)
    ensure(door&&door.type!==4,'SPACE_LINK')
    ;(door.layers??=[]).push(layers.get(row.ref))
   }
   continue
  }
  const layer=layers.get(row.parent)
  ensure(layer,'SPACE_LINK')
  const slot=index.get(layer)
  if(row.op==='area'){
   const {surface,x,y,x2,y2}=row
   ensure(surface==='void'||(layer.kind==='city'?soil:surfaces).includes(surface),'SPACE_SURFACE')
   ensure(valid(layer,x,y)&&valid(layer,x2,y2)&&x<=x2&&y<=y2,'SPACE_BOUNDS')
   slot.areas.push({surface,x,y,x2,y2})
  }else{
   const p=points.get(row.ref),{x,y}=row
   if(x===0&&y===0)slot.auto.push(p)
   else{ensure(valid(layer,x,y),'SPACE_BOUNDS');slot.fixed.push({...p,x,y,source:p})}
  }
 }
 const visited=new Set()
 let capacity=0
 function populate(layer,depth=1,siblings=1){
  ensure(depth<63&&!visited.has(layer),'SPACE_LINK');visited.add(layer)
  const {fixed,auto,areas}=index.get(layer),{w,h,kind,surface,cells}=layer
  ensure((capacity+=w*h)<=1000000,'SPACE_VOLUME')
  const m={w,h,kind,terrain:{},items:{},foundation:surface,spatial:1,home:{x:Math.ceil(w/2),y:h}}
  const positions=new Map()
  let painted=0
  for(const a of areas)for(let y=a.y;y<=a.y2;y++)for(let x=a.x;x<=a.x2;x++){
   ensure(++painted<=10000,'SPACE_BOUNDS')
   positions.set(key(x,y),{op:'floor',x,y,surface:a.surface})
  }
  for(const [k,c]of positions){m.terrain[k]=c.surface;cells.push(c)}
  for(const {source,x,y}of fixed){
   ensure(clear(m,{x,y}),'SPACE_OCCUPIED')
   const c=Object.assign(source,{x,y});m.items[code(c)]={id:code(c),x,y};cells.push(c)
  }
  checkSpace(m)
  if(siblings>1&&![...fixed,...auto].some(c=>c.type===4))
   auto.unshift({op:'place',type:4,name:'楼梯',desc:'通往同一入口的其他楼层。',minutes:1,gate:1})
  // Never obstruct the south entrance. Prefer edges and an alternating aisle.
  const candidates=[]
  for(let y=1;y<=h;y++)for(let x=1;x<=w;x++)if(clear(m,{x,y})&&!(x===m.home.x&&y===h))
   candidates.push({x,y,weight:(y%2?0:10)+(x%2?0:4)+(x===m.home.x?7:0)})
  candidates.sort((a,b)=>b.weight-a.weight)
  let attempts=0
  for(const item of auto){
   let placed=false
   while(candidates.length){
    const {x,y}=candidates.pop(),k=key(x,y)
    ensure(++attempts*w*h<=3000000,'SPACE_VOLUME')
    m.items[k]={id:k,x,y}
    try{checkSpace(m)}catch(e){delete m.items[k];if(e.code==='SPACE_BLOCKED')continue;throw e}
    cells.push(Object.assign(item,{x,y}));placed=true;break
   }
   ensure(placed,'SPACE_FULL')
  }
  ensure(cells.length<=10000,'SPACE_VOLUME')
  for(const c of cells)for(const child of c.layers??[])populate(child,depth+1,c.layers.length)
 }
 populate(roots[0]);ensure(visited.size===layers.size,'SPACE_LINK')
 return {...roots[0],owner}
}
