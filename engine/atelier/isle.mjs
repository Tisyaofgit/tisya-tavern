import {xy,at,step,foot,door,peopleAt,findRoom,path,dock,dirs,valid,checkLot,streets} from './grid.mjs'
import {spec} from './story.mjs'
import {doll,furniture} from './art.mjs'
export const W=392,H=263,ox=196,oy=51,dx=18,dy=9
export const screen=([i,j])=>[ox+(i-j)*dx,oy+(i+j-2)*dy]
export function hit(x,y){return [Math.round(1+((y-oy)/dy+(x-ox)/dx)/2),Math.round(1+((y-oy)/dy-(x-ox)/dx)/2)]}
const ink='#20213a',slate='#34344a',wood='#844339',dark='#492d3c',tan='#dd955c',gold='#ffbf5b',sun='#fff7c4',sea='#17547a'
function mix(a,b,w){
 return '#'+[1,3,5].map(i=>Math.floor(parseInt(a.slice(i,i+2),16)*(1-w)+parseInt(b.slice(i,i+2),16)*w).toString(16).padStart(2,'0')).join('')
}
export function painter(canvas){
 const c=canvas.getContext('2d');c.imageSmoothingEnabled=false
 function r(x,y,w,h,t){c.fillStyle=t;c.fillRect(Math.round(x),Math.round(y),w,h)}
 r.img=(...a)=>c.drawImage(...a)
 // Rasterize edges onto the same pixel grid as the actors.
 function line(x1,y1,x2,y2,color){
  const n=Math.max(1,Math.abs(x2-x1),Math.abs(y2-y1))
  for(let i=0;i<=n;i++)r(x1+(x2-x1)*i/n,y1+(y2-y1)*i/n,1,1,color)
 }
 function poly(ps,col){
  const ys=ps.map(p=>p[1])
  for(let y=Math.min(...ys);y<Math.max(...ys);y++){
   const xs=[]
   ps.forEach(([x1,y1],i)=>{
    const [x2,y2]=ps[(i+1)%ps.length]
    if(Math.min(y1,y2)<=y&&y<Math.max(y1,y2))xs.push(Math.round(x1+(x2-x1)*(y+.5-y1)/(y2-y1)))
   })
   if(xs.length>1)r(Math.min(...xs),y,Math.max(...xs)-Math.min(...xs),1,col)
  }
 }
 function dot(x,y,a,b,color){
  for(let i=-b;i<=b;i++){const w=Math.round(a*Math.sqrt(Math.max(0,1-i*i/(b*b+.01))));r(x-w,y+i,2*w+1,1,color)}
 }
 function dia(x,y,w,d,b,ed){
  const points=[[x,y-d],[x+w,y],[x,y+d],[x-w,y]]
  if(b)poly(points,b)
  if(ed)points.forEach(([xx,yy],i)=>line(xx,yy,...points[(i+1)%4],ed))
 }
 return {r,c,dia,line,poly,dot}
}
const xyAll=Array.from({length:100},(_,i)=>[i%10+1,Math.floor(i/10)+1]).sort((a,b)=>a[0]+a[1]-b[0]-b[1])
export function draw(canvas,s,state,art={},frame=0,travel=[]){
 const {r,c,dia,line,poly,dot}=painter(canvas)
 let seed=123
 const rnd=n=>{seed=seed*16807%2147483647;return seed%n}
 const star=(x,y,t)=>{r(x-1,y,3,1,t);r(x,y-2,1,5,t);r(x,y,1,1,sun)}
 const sky=['#35466f','#846588','#ed997e','#ffcf90']
 for(let i=0;i<24;i++)r(0,i*2,W,2,mix(sky[i>>3],sky[(i>>3)+1],i%8/8))
 for(let i=0;i<75;i++)r(rnd(W),rnd(25),1,1,'#ffe7c477')
 dot(64,29,16,16,'#ffb48065');dot(64,29,13,13,'#ffe2a1');dot(64,29,12,12,sun)
 for(let j=0;j<26;j++){let x=rnd(W),y=12+rnd(28);r(x-14,y,28,1,'#ffc59b9a');r(x-7,y-1,19,2,'#ffc59b77');r(x-4,y-2,11,1,'#ffd3a577')}
 for(let j=0;j<3;j++)for(let x=0;x<W;x+=2){
  let h=Math.round(8+6*Math.sin(x*.056+j)+3*Math.sin(x*.166)*Math.sin(x*.031)+1.5*Math.sin(x*.24))-j*3
  if(h>0)r(x,49-h,2,h,['#946377','#655775','#4e506d'][j])
 }
 for(let i=0;i<4;i++){let x=95+9*i,y=[21,17,22,12][i];line(x-3,y-1,x,y+1,slate);line(x+3,y-1,x,y+1,slate)}
 for(let x=0;x<W;x+=4){
  if(x>12&&x<89)continue
  let h=2+rnd(6);r(x,49-h,5,h,slate);r(x+2,47-h,1,3,slate);r(x+2,50-h,1,1,gold)
 }
 for(let i=0;i<3;i++){
  let x=307+i*29,y=29+i*4
  r(x,y,2,22,slate);line(x-2,y+2,x+16,y-2,slate);line(x,y,x+7,y-1,slate);r(x+12,y,1,5,slate);r(x+11,y+5,3,2,slate)
 }
 for(let i=0;i<112;i++)r(0,48+i*2,W,2,i<12?mix('#916379','#286684',i/12):mix('#286684','#092741',(i-12)/100))
 for(let i=0;i<950;i++){
  let x=rnd(W),y=49+rnd(214)
  r(x,y,1+rnd(12),1,['#132d4c4a','#58becc2a','#aad5eb21'][rnd(3)])
 }
 for(let j=0;j<104;j++){
  const x=64+(rnd(30)-16)*(1+j/82),y=50+j
  r(x-4+((frame+j)%4),y,4+rnd(13),1,j<30?'#ffc482b5':'#ffbd7a60')
 }
 for(let i=0;i<34;i++){let x=rnd(W),y=62+rnd(190);if((i+frame)%6===1)star(x,y,'#80c6c9')}
 function skiff(x,y,dir){
  r(x-16,y+4,33,1,'#1a3249');r(x-11,y+6,21,1,'#ffad6980')
  poly([[x-15,y-3],[x+15,y-3],[x+10,y+2],[x-10,y+2]],ink);r(x-14,y-3,27,1,tan);r(x-1,y-27,1,25,dark)
  poly([[x+dir,y-25],[x+dir*10,y-7],[x+dir,y-5]],'#ffe2a9')
  poly([[x-dir*2,y-20],[x-dir*10,y-5],[x-dir*2,y-5]],'#d47353');r(x-1,y-28,6,2,'#e85c40')
  r(x-11,y-2,2,1,sun)
 }
 skiff(48,196+Number(frame%6>2),-1);skiff(343,91+Number(frame%6<3),1);skiff(308,229,1)
 // Quay wall, stone facing, mooring beams.
 for(let d=16;d>=1;d--)dia(ox,132+d,181,91,d>13?'#11354a':d>9?'#322c43':d>6?'#5d4658':'#995c53')
 for(let i=1;i<=10;i++)for(let p of [[i,10],[10,i]]){
  let [x,y]=screen(p);let dx=p[0]===10?9:-9
  r(x+dx-1,y+5,4,14,ink);r(x+dx,y+6,1,9,tan);r(x+dx-5,y+19,10,1,'#c9906b91')
 }
 const hasRoad=p=>s.map.tiles[xy(p)]?.kind==='road'
 for(const p of xyAll){
  const [x,y]=screen(p)
  dia(x,y,18,9,['#74a078','#6f9e74','#77a37a','#7ba578'][rnd(4)],'#567f68')
  for(let i=0;i<7;i++)r(x-9+rnd(17),y-3+rnd(7),2,1,i%3?'#538065':'#adbd75')
  if(hasRoad(p)){
   dia(x,y,18,9,'#be946b','#86634f');dia(x,y,15,7,'#edca89')
   for(const [q,d] of dirs.entries())if(hasRoad(step(p,d))){
    const [u,v]=screen(step(p,d))
    dia((x+u)/2,(y+v)/2,14,7,'#ebc784')
   }
   for(let i=0;i<6;i++)r(x-7+rnd(14),y-2+rnd(5),3,1,i%2?'#c79c70':'#f8d997')
  }
 }
 for(let i=0;i<8;i++){
  const x=99-3*i,y=173+i*1.5
  line(x-8,y-4,x+9,y+5,dark);line(x-9,y-3,x+8,y+6,'#d28954')
  if(!(i%3)){r(x+8,y-3,3,11,ink);r(x+8,y-3,3,2,gold)}
 }
 const selected=state.p,room=state.ri??findRoom(s,selected)
 const target=state.tool==='house'||state.tool==='move',inside=state.tool==='furnish'||state.tool==='carry'
 const flat=state.flat||inside||target||['road','erase','plant'].includes(state.tool)
 const selRoute=room>=0&&s.rooms[room]?path(s,dock,door(s.rooms[room])):null
 if(selRoute&&!flat&&state.tool==='inspect')for(let p of selRoute){let [x,y]=screen(p);dia(x,y,3,2,'#b66440');r(x-1,y-1,2,2,sun)}
 if(state.grid||flat){
  for(const p of xyAll)dia(...screen(p),18,9,null,'#eaf6c657')
  for(let i=1;i<=10;i++){
   c.fillStyle='#fff5cb';c.font='bold 8px monospace';c.textAlign='center'
   for(let j of [0,1]){const [x,y]=screen(j?[0,i]:[i,0]);c.fillStyle=ink;c.fillRect(x-6,y-4,12,9);c.fillStyle=sun;c.fillText(i,x,y+3)}
  }
 }
 const roadDraft=state.pending||[]
 for(const p of roadDraft)dia(...screen(p),17,8,state.bad?'#e76867cc':'#ffd578cc',sun)
 function prop(x,y,k){
  dia(x+1,y+1,13,6,'#2237514a')
  const h=flat?0.43:1
  if(k==='tree'||k==='plum'){
   const a=k==='tree'?['#193e45','#225854','#33765f','#57a06c','#9aba64']:['#542f4c','#8d445b','#cd5e70','#fc9491','#ffd3ae']
   r(x-2,y-12*h,5,Math.ceil(13*h),dark);r(x-1,y-10*h,2,Math.ceil(11*h),tan)
   if(k==='tree'){
    for(let i=0;i<3;i++){
     let z=Math.round(y-(5+7*i)*h),w=11-i*2
     for(let n=0;n<w;n++){
      let v=Math.round(z-n*h*1.45)
      r(x-w+n,v,2*(w-n)+1,2,a[0]);r(x-w+n+1,v,Math.max(1,Math.round((w-n)*1.4)),1,n%4===0?a[2]:a[1]);r(x-w+n+2,v-1,Math.max(1,w-n-2),2,i===2?a[3]:a[2])
     }
     r(x-w+3,z-3,3,1,a[4])
    }
   }else{
    for(const [i,j,w] of [[0,15,12],[-8,12,6],[7,15,7],[-3,21,8],[4,22,6]]){
     const Y=Math.round(y-j*h),X=x+i,ht=Math.round((w-1)*h)
     dot(X,Y,w,ht,a[0]);dot(X,Y-2,w-1,ht,a[2]);dot(X-2,Y-3,w-3,Math.max(1,ht-1),a[3])
     for(let m=0;m<5;m++)r(X-4+rnd(8),Y-5+rnd(7),2,1,a[m%2?2:4])
    }
   }
  }else if(k==='box'){
   for(let i=0;i<2;i++){const u=x-8+i*8,v=y-9+i*2;r(u,v,10,9,dark);r(u+1,v+1,8,6,'#af6350');r(u,v+1,9,1,tan);r(u+2,v,1,8,gold);r(u+7,v,1,8,gold)}
  }else if(k==='lightpost'){
   r(x-2,y-3,5,4,ink);const z=flat?y-6:y-16;r(x,z,2,y-z,ink);r(x-3,z-5,8,8,dark);r(x-2,z-4,6,5,gold);r(x-1,z-4,4,4,sun);r(x-4,z-6,10,2,ink);r(x-2,z-8,6,2,wood);r(x,z-10,2,2,gold)
   dot(x,z-1,9,9,frame%3===1?'#ffba5412':'#ffbf5b26')
  }else if(k==='well'){
   dot(x,y,10,4,dark);dot(x,y-3,10,4,'#e5af7e');dot(x,y-4,7,2,ink)
   for(let i of [-8,7])r(x+i,y-14,2,12,wood)
   r(x-10,y-15,20,3,dark);r(x-9,y-15,18,1,gold);r(x,y-12,1,8,tan)
  }else if(k==='chair')furniture(r,x,y,'bench')
  else if(k==='flower'){r(x-8,y-3,16,5,wood);r(x-9,y-3,18,1,tan);for(let i=0;i<7;i++)dot(x-7+i*2,y-5-i%3,1,2,[sun,'#ff8781','#e14a53'][i%3])}
 }
 function house(x,y,t){
  const z=spec(s,t),a=z.roof,l=mix(a,'#ffdc95',.32),b=mix(a,ink,.43),w='#ffd28a'
  // Lit isometric walls and timber braces.
  dia(x,y+1,36,18,'#253146')
  for(let side of [-1,1]){
   for(let i=0;i<33;i++){
    const X=x+side*i,Y=y+14-Math.floor(i/2)
    r(X,Y-27,1,29,ink);r(X,Y-25,1,24,side<0?'#e59c60':'#a1614d')
    if(i%8===0||i===31)r(X,Y-26,2,26,side<0?wood:dark)
    r(X,Y-4,1,3,wood);r(X,Y-21,1,3,dark)
    const entrance=(side<0?t.dir===0:t.dir===1)&&i>=18&&i<=29
    if(entrance){r(X,Y-17,1,18,ink);r(X,Y-15,1,15,i===18||i===29?dark:wood);r(X,Y-14,1,7,i%6===0?dark:gold)}
    else if(i%16>=4&&i%16<=13){
     r(X,Y-17,1,13,dark);if(i%16!==4&&i%16!==13){
      r(X,Y-16,1,10,i%16===8?wood:t.access?w:'#806075');r(X,Y-12,1,1,dark)
      if(t.access&&i%16===5)r(X,Y-15,1,7,sun)
     }
    }
   }
  }
  r(x-1,y-9,3,24,dark);r(x-1,y-8,1,19,tan)
  for(let d of [-1,1]){r(x+27*d,y-23,2,17,dark);r(x+27*d-1,y-19,4,6,'#f45c45');r(x+27*d,y-18,2,4,gold)}
  if(z.shape==='chimney'){r(x+13,y-60,7,29,ink);r(x+14,y-59,4,27,wood);r(x+12,y-61,9,3,tan)
   for(let i=0;i<3;i++)dot(x+15+i*2,y-65-i*4-frame%3,2+i,2,'#ffeac16b')}
  // A ridge spans the row of windows, with successive courses of tiles.
  for(let i=0;i<35;i++){
   const X=x-34+i,Y=y-25+Math.floor(i/2),h=17-Math.floor(Math.abs(i-17)*.94)
   r(X,Y-h,1,h+2,ink);r(X,Y-h+2,1,h,wood);if(i%4!==0)r(X,Y-h+3,1,Math.max(1,h-2),w)
  }
  for(let side of [-1,1]){
   for(let j=18;j>=0;j--){
    let u=x-17+j*side,v=y-36+j+Math.round(j*.5)*side
    for(let i=0;i<36;i++){
     const X=u+i,Y=v-Math.floor(i/2)
     r(X,Y,1,side===1?3:2,j>=17?ink:j%4===0?b:i%6===1?l:side===1?a:b)
     if(j%4===1&&i%6!==0)r(X,Y,1,1,l)
     if(!j)r(X,Y-2,2,3,side===1?gold:b)
    }
   }
  }
  line(x-35,y-27,x-17,y-37,ink);line(x-17,y-37,x,y-11,ink)
  line(x-34,y-24,x-17,y-34,gold);line(x-17,y-34,x-1,y-10,gold)
  if(z.shape==='clock'){
   r(x-9,y-49,18,19,ink);r(x-8,y-49,16,18,wood);r(x-7,y-48,14,16,tan)
   for(let j=0;j<11;j++){r(x-j,y-59+j,1+j*2,2,ink);if(j>1)r(x-j+1,y-59+j,j*2-1,1,l)}
   dot(x,y-40,7,7,ink);dot(x,y-40,6,6,sun);r(x,y-44,1,5,ink);r(x,y-40,4,1,ink)
   r(x,y-66,1,8,gold);star(x,y-66,sun)
  }else{
   dot(x-17,y-24,5,5,dark);dot(x-17,y-24,3,3,gold);r(x-17,y-27,1,7,wood);r(x-20,y-24,7,1,wood)
   if(z.shape==='gable'){r(x+16,y-61,1,12,dark);r(x+17,y-61,10,5,'#ed6345');r(x+18,y-60,5,1,sun)}
  }
  for(let k=0;k<t.level;k++)star(x+4+k*5,y-15-k*2,sun)
  if(art[t.type])r.img(art[t.type],x-28,y-49,56,28)
  if(!t.access){r(x-6,y-9,13,11,'#a83c43');r(x,y-8,2,5,sun);r(x,y-2,2,2,sun)}
 }
 const people=peopleAt(s),rows=[]
 state.hits=[]
 for(let p of xyAll){
  const [x,y]=screen(p),k=s.map.tiles[xy(p)]?.kind
  if(k&&k!=='road')rows.push([y,()=>prop(x,y,k)])
 }
 for(let [i,t] of s.rooms.entries())if(t){
  const [x,u]=screen(t.pos),y=u+9
  const selectedHouse=room===i&&state.tool==='inspect'
  if(flat){
   foot(t).forEach((p,j)=>{
    const [cx,cy]=screen(p)
    dia(cx,cy,18,9,selectedHouse?'#ffd69a':'#cf966a',selectedHouse?sun:wood)
    const k=t.items[j]
    if(k)rows.push([cy,()=>art[k]?r.img(art[k],cx-8,cy-17,16,18):furniture(r,cx,cy+3,k)])
   })
   dia(x,y,36,18,null,selectedHouse?sun:ink)
  }else{
   if(selectedHouse)dia(x,y,37,19,'#fff79788',sun)
   rows.push([y+6,()=>{house(x,y,t);state.hits.push({x,y:y-21,w:29,h:22,p:t.pos})}])
  }
  const [ax,ay]=screen(door(t))
  if(flat||selectedHouse){dia(ax,ay,8,4,t.access?'#266e68':'#af4241',sun);r(ax-1,ay-2,3,4,sun)}
 }
 if(target){
  let ok=true
  try{checkLot(s,selected,state.dir,state.tool==='move'?room:-1)}catch{ok=false}
  const t={pos:selected,dir:state.dir}
  for(const p of foot(t))if(valid(p))dia(...screen(p),18,9,ok?'#a3f593bb':'#ff5d6599',sun)
  if(valid(door(t)))dia(...screen(door(t)),13,7,'#d27951',sun)
 }
 if(!target&&(!flat||inside||state.tool==='walk'||state.grid)){
  people.forEach((p,j)=>{
   if(!p&&!travel[j])return
   const [x,y]=travel[j]||screen(p)
   if(j&&!travel[j]&&s.town.people[j-1].at>=0&&!flat){
    if(!flat)rows.push([y+18,()=>{r(x-3,y+5,7,4,ink);r(x-2,y+6,5,2,s.map.actors[j].coat)}])
    return
   }
   rows.push([y+4,()=>{
    if(art.figures?.[j])r.img(art.figures[j],x-13,y-21,26,26)
    else doll(r,x,y+3,{...s.map.actors[j],image:j?null:art.hero},(frame+j)%6===3?1:0)
    state.hits.push({x,y:y-6,w:7,h:11,p,j})
    if(j===0){r(x-3,y-24,7,2,gold);r(x-2,y-22,5,1,gold);r(x-1,y-21,3,1,sun)}
   }])
  })
 }
 for(const [,paint] of rows.sort((a,b)=>a[0]-b[0]))paint()
 const [x,y]=screen(selected)
 if(state.tool!=='photo'&&!target&&(!flat&&room<0||flat)){
  dia(x,y,18,9,'#ffe28538',sun);dia(x,y,16,8,null,'#ffb543')
  for(let q of [[0,9],[18,0],[0,-9],[-18,0]])r(x+q[0]-1,y+q[1]-1,3,3,sun)
 }
 if(room>=0&&s.rooms[room]&&!flat){
  const [x,y]=screen(s.rooms[room].pos)
  dia(x,y+9,36,18,null,'#ffc87588');star(x,y-57,sun)
 }
}
