import {composite} from './pixel-render.js'
import {building,flatSpec} from './pixel-spec.mjs'
import {puppet} from './sprite.mjs'
import {painter} from './isle.mjs'
import {valid,inner,tabletop,obj,ground,base,key,noise} from './atlas.mjs'
import {doll} from './art.mjs'
export const DX=32,DY=16
const ink='#2b2940',wine='#633140',wood='#9e523b',bark='#633d38',tan='#df9655',peach='#ffd386',cream='#fff5c5',gold='#f6af3c',red='#cf4945',moss='#457047',blue='#315777',teal='#2f8d8d',dark='#162941'
const hues=[teal,'#c35b49','#5265a0','#a35168','#579573']
function mix(a,b,f){return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-f)+parseInt(b.slice(i,i+2),16)*f).toString(16).padStart(2,'0')).join('')}
const shade=(a,n)=>mix(a,n>0?'#fff4bd':'#161830',Math.abs(n))
const cache=new Map(),mapIDs=new WeakMap();let count=0
function memo(k,w,h,fn){
 if(!cache.has(k)){
  const v=document.createElement('canvas');v.width=w;v.height=h;fn(v)
  if(cache.size>460)cache.delete(cache.keys().next().value)
  cache.set(k,v)
 }
 return cache.get(k)
}
function tools(v,seed){
 const o=painter(v),{r,c,dia,line,dot,poly}=o
 let n=seed+1
 const rnd=a=>{n=n*16807%2147483647;return n%a}
 function block(x,y,w,h,t,l=shade(t,-.24),d=shade(t,-.44),outline=ink){
  const m=w/2
  poly([[x-w,y-h],[x,y+m-h],[x,y+m],[x-w,y]],l)
  poly([[x+w,y-h],[x,y+m-h],[x,y+m],[x+w,y]],d)
  if(outline){line(x-w,y,x,y+m,outline);line(x+w,y,x,y+m,outline);for(let z of [-w,0,w])line(x+z,y+(z?0:m),x+z,y+(z?0:m)-h,outline)}
  dia(x,y-h,w,m,t,outline)
 }
 function rect(x,y,w,h,fill,border=ink){r(x,y,w,h,border);if(w>2&&h>2)r(x+1,y+1,w-2,h-2,fill)}
 function beam(x,y,dx,dy,h,t){for(let i=0;i<h;i++)line(x,y-i,x+dx,y+dy-i,t)}
 function star(x,y){r(x-2,y,5,1,gold);r(x,y-3,1,7,gold);r(x-1,y,3,1,cream);r(x,y-1,1,3,cream)}
 function leaves(x,y,w,h,tones){
  dot(x,y,w,h,tones[0]);dot(x,y-1,w-1,h-1,tones[1]);dot(x-1,y-2,w-2,h-2,tones[2])
  for(let i=0;i<w*h*.46;i++){
   let a=rnd(2*w)-w,b=rnd(2*h)-h
   if(a*a/w/w+b*b/h/h>.77)continue
   let d=(a/w+b/h)*.5
   const col=tones[Math.max(1,Math.min(4,Math.floor(2.8-1.65*d)+(rnd(3)-1)))]
   r(x+a,y+b,1+rnd(3),1+rnd(2),col)
  }
 }
 function plant(x,y,k,small=false){
  let a=k==='pink'?['#783846','#b74766','#ec7282','#ff9f9c','#ffd7ac']:['#174c4a','#256744','#439948','#92c64c','#d7ec75']
  if(small){rect(x-4,y-7,9,8,red,bark);r(x-5,y-7,11,2,tan);leaves(x,y-10,7,6,a);return}
  r(x-3,y-29,6,29,bark);r(x-2,y-19,2,18,tan)
  for(let z of [-1,1])beam(x,y-7,z*10,-10,2,bark)
  for(let [u,v,w,h]of [[0,20,15,12],[-9,19,9,8],[10,20,9,9],[0,25,13,10],[7,30,8,8],[-6,31,10,10],[1,37,9,8]])leaves(x+u,y-v,w,h,a)
  for(let i=0;i<9;i++)r(x+rnd(17)-8,y-4+rnd(8),2,1,a[3])
 }
 function windows(x,y,w,h,side,kind,high){
  const Y=y+w/2
  for(let i=1;i<w;i++){
   const gy=Y-Math.floor(i/2),u=x+i*side
   if(i===w-2||i===2){r(u,gy-h,1,h,bark);r(u+side,gy-h,1,h,shade(tan,-.2))}
   if(i%5===0)r(u,gy-4,1,3,wood)
   r(u,gy-5,1,1,bark)
  }
  function pane(offset,ww,top,bottom,isDoor){
   for(let i=0;i<ww;i++){
    let u=x+side*(offset+i),v=Y-Math.floor((offset+i)/2)
    r(u,v-top,1,top-bottom,dark)
    if(i>0&&i<ww-1){
     r(u,v-top+1,1,top-bottom-2,isDoor?wood:'#4186a1')
     if(!isDoor){
      r(u,v-top+3,1,top-bottom-5,side<0?'#a6e4de':'#64bad0')
      if(i<3)r(u,v-top+3,1,top-bottom-5,cream)
      r(u,v-top+Math.floor((top-bottom)*.46),1,1,blue)
     }else{
      r(u,v-top+2,1,6,peach);r(u,v-7,1,5,tan)
      if(i===3)r(u,v-8,1,2,cream)
     }
     if(i===Math.floor(ww/2))r(u,v-top+1,1,top-bottom-2,bark)
    }
    r(u,v-top-1,1,1,tan);if(!isDoor)r(u,v-bottom,1,2,side<0?cream:peach)
   }
  }
  const small=w<20
  if(small){pane(4,8,13,3,false);return}
  pane(4,8,17,6,false);pane(14,9,18,side===-1?0:6,side===-1)
  if(high){beam(x,y+w/2-21,w*side,-w/2,3,wood);beam(x,y+w/2-22,w*side,-w/2,1,peach)
   pane(4,8,34,25,false);pane(14,9,34,25,false)}
 }
 function roof(x,y,w,t){
  const rim=shade(t,-.53),hi=shade(t,.45),dim=shade(t,-.23)
  block(x,y,w,3,dim,rim,ink)
  const f=w/2
  // Tile courses on four planes.
  for(let i=0;i<w-3;i++){
   const n=w-i
   let z=y-3-Math.floor(i*.8)
   dia(x,z,n,n/2,i%5?t:rim)
   for(let side of [-1,1]){
    const b=side<0?t:dim
    line(x,z+n/2,x+n*side,z,i%5?b:rim)
    if(i%5===1)line(x,z+n/2-1,x+n*side,z-1,side<0?hi:t)
    for(let q=4;q<n;q+=5)r(x+side*q,z+Math.round((n-q)/2),1,1,rim)
   }
  }
  const z=y-2-Math.floor(w*.8)
  for(let sign of [-1,1]){line(x,z,x+sign*w,y-3,ink);line(x,z-1,x+sign*w,y-4,hi)}
  line(x,z,x,y+f-3,hi);r(x-1,z-1,3,3,gold)
 }
 function clock(x,y,w=7){
  dot(x,y,w+1,w+1,ink);dot(x,y,w,w,tan);dot(x,y,w-1,w-1,cream)
  r(x,y-w+2,1,w-1,ink);line(x,y,x+3,y+1,ink)
  r(x-1,y-1,2,2,red)
 }
 function cottage(x,y,k,q){
  let big=k==='school'||k==='city',w=big?28:k==='town'?22:26,h=big?39:k==='house'&&q%2?37:22
  let T=big?teal:k==='bakery'?red:k==='shop'?'#4a648d':hues[q%5]
  block(x,y,w,4,'#edc180',tan,bark);block(x,y-4,w-2,h,'#ffebb3','#f9da9b','#c28363')
  for(let side of [-1,1])windows(x,y-4,w-2,h,side,k,h>30)
  const top=y-h-4
  roof(x,top,w,T)
  if(big||k==='town'){
   block(x+2,top-8,12,20,cream,'#f3c27b','#b77453')
   roof(x+2,top-27,14,'#33717a');clock(x,top-19)
   r(x+2,top-49,1,10,ink);r(x+3,top-49,10,5,red);r(x+4,top-48,6,1,'#ffa573')
  }else{
   block(x+9,top-13,4,10,peach,bark,wood);block(x+9,top-23,6,2,tan)
   if(k==='shop')clock(x-10,top-4,5)
  }
  if(['shop','bakery'].includes(k)){
   for(let i=1;i<=23;i++){
    const col=(i>>2)%2===0?cream:k==='shop'?teal:red
    const u=x-i,v=y+w/2-Math.floor(i/2)-22
    line(u,v,u-5,v+5,col);line(u-1,v,u-6,v+5,col);r(u-5,v+5,1,3,col)
    r(u-5,v+8,1,1,bark)
   }
  }
  for(let i=0;i<2;i++){let u=x+8+11*i,v=y+w/2-8-i*5;r(u-4,v,8,2,wood);r(u-3,v-2,7,2,moss);r(u-1,v-3,2,2,red);r(u+2,v-3,2,2,cream)}
 }
 function desk(x,y,k,q){
  if(k==='chair'||k==='bench'){
   for(const d of [-8,8])rect(x+d,y-8,3,11,bark)
   block(x,y-5,12,3,peach,tan,bark)
   beam(x-12,y-7,12,-6,7,bark);beam(x-12,y-9,12,-6,4,tan);return
  }
  if(k==='bed'){block(x,y,19,6,wood);block(x,y-6,19,5,'#608ec3');block(x-5,y-15,9,3,cream);return}
  if(k==='shelf'||k==='drawer'||k==='case'){
   const w=k==='shelf'?20:18,h=k==='shelf'?29:11
   block(x,y,w,h,tan,wood,bark)
   block(x,y-h,w+2,3,peach,tan,wood)
   if(k==='shelf'){
    for(let side of [-1,1])for(let row=0;row<3;row++){
     for(let j=2;j<19;j++){
      let b=y+9-row*9-Math.floor(j/2)
      r(x+j*side,b-9,1,9,ink);r(x+j*side,b-8,1,6,[red,'#75a49b',gold,'#8b6b9e',cream][Math.floor(j/3+row)%5])
      if(j%3===0)r(x+j*side,b-7,1,5,bark)
      r(x+j*side,b-2,1,1,tan)
     }
    }
   }else{
    for(let sign of [-1,1]){beam(x,y+5,sign*w,-w/2,1,tan);rect(x+sign*10-2,y-4,5,5,gold)}
    if(k==='case')for(let d of [5,14])beam(x-18+d,y-h-4-Math.floor(d/2),18,9,2,gold)
   }
   return
  }
  for(let d of [-17,0,16]){let b=d===0?9:1;r(x+d-1,y+b-15,4,15,bark);r(x+d,y+b-14,1,13,tan)}
  block(x,y-10,21,5,wood,tan,bark);block(x,y-15,24,3,peach,tan,wood)
  dia(x-3,y-18,15,7,'#5e9385',wood);dia(x-7,y-19,8,4,cream,tan)
  beam(x-11,y-20,4,2,1,'#a78668')
  item(x+10,y-20,'lamp',q)
 }
 function tinyRoom(x,y,k,q){
  block(x,y,28,4,peach,tan,bark)
  for(let sign of [-1,1]){
   beam(x-28*sign,y-4,28*sign,-14,20,ink);beam(x-27*sign,y-5,27*sign,-14,17,sign>0?'#f4ddab':'#d8aa86')
   beam(x-28*sign,y-23,28*sign,-14,2,wood)
   for(let i=8;i<19;i++){
    const b=y-12-i/2
    r(x+sign*(28-i),b-9,1,10,ink)
    if(i!==8&&i!==13&&i!==18)r(x+sign*(28-i),b-8,1,8,'#9de1dc')
   }
  }
  for(let j of [-9,8]){
   block(x+j,y-4,8,7,'#d07c48',wood,bark)
   block(x+j,y-11,9,1,k==='lab'?teal:cream)
   r(x+j,y-14,3,3,ink)
   if(k==='class')block(x+j-6,y+2,4,5,tan)
  }
  plant(x+12,y-12,'tree',true)
 }
 function item(x,y,k,q,appearance){
  if(['house','school','shop','city','town','bakery'].includes(k))cottage(x,y,k,q)
  else if(['desk','chair','drawer','bed','case','shelf','bench'].includes(k))desk(x,y,k,q)
  else if(['class','room','lab'].includes(k))tinyRoom(x,y,k,q)
  else if(k==='tree'||k==='pink'||k==='pot')plant(x,y,k,k==='pot')
  else if(k==='tower'){
   block(x,y,19,7,cream)
   for(let j=0;j<6;j++){
    const t=j%2?red:cream
    for(let u=0;u<10;u++){const w=Math.round(14-(j*10+u)/8);r(x-w,y-7-j*10-u,2*w+1,1,ink);r(x-w+1,y-7-j*10-u,2*w-1,1,t);r(x+2,y-j*10-u-7,w-2,1,shade(t,-.22))}
   }
   block(x,y-65,13,4,wood);block(x,y-69,9,10,gold,cream,gold);roof(x,y-79,12,red);star(x,y-91)
  }else if(k==='well'){
   for(let j=0;j<7;j++)dot(x,y-j,19,9,j===0?ink:j===6?cream:'#b4adc0')
   dot(x,y-7,16,7,blue);dot(x,y-6,15,6,'#4ebcd6')
   block(x,y-6,6,9,cream)
   dot(x,y-17,9,4,wood);dot(x,y-18,9,4,cream);dot(x,y-19,7,2,'#68dedc')
   for(let i=-10;i<=10;i++){r(x+i,y-27+Math.floor(i*i*.17),1,2,cream);r(x+i,y-25+Math.floor(i*i*.11),1,2,'#8fe0ed')}
  }else if(k==='light'){
   block(x,y,5,4,blue);r(x-1,y-29,3,27,ink);r(x,y-28,1,26,tan)
   rect(x-5,y-35,11,11,gold);r(x-3,y-34,5,8,cream)
   for(let i=0;i<=6;i++)r(x-i,y-41+i,2*i+1,1,ink)
   r(x,y-43,1,4,gold)
  }else if(k==='ship'){
   for(let i=0;i<5;i++)dot(x,y-i,19+i,4,i%2?wood:dark)
   dot(x,y-6,20,3,tan);r(x,y-43,2,38,bark)
   poly([[x-1,y-39],[x-17,y-13],[x-1,y-9]],cream);poly([[x+3,y-32],[x+16,y-11],[x+3,y-9]],'#fd8351');r(x+1,y-43,10,4,red);r(x-24,y,9,1,cream)
  }else if(k==='rock'){
   poly([[x-23,y],[x-2,y-38],[x+23,y],[x,y+7]],blue)
   poly([[x-23,y],[x-2,y-38],[x,y+6]],'#96abc0');poly([[x-10,y-24],[x-2,y-38],[x+6,y-24],[x-1,y-28]],cream)
  }else if(k==='flower'){
   block(x,y,14,4,wood)
   for(let i=0;i<21;i++){const u=x-10+rnd(20),z=y-5-rnd(5);dot(u,z,3,3,moss);dot(u,z-2,2,2,[red,cream,gold][i%3])}
  }else if(k==='lamp'){
   dot(x,y-2,7,3,ink);dot(x,y-3,6,2,gold);r(x-1,y-17,2,13,bark);r(x,y-16,1,12,peach)
   dot(x,y-15,9,3,ink);dot(x,y-15,7,2,cream);for(let j=0;j<7;j++)r(x-9+j,y-16-j,18-j*2,1,j===3?'#56bbaa':teal)
   r(x-1,y-24,2,2,gold)
  }else if(k==='paper'||k==='book'){
   if(k==='book')block(x,y,16,5,'#9e484d',cream,wood)
   dia(x,y-(k==='book'?6:1),15,8,cream,bark);for(let i=0;i<4;i++)beam(x-7+i*2,y-(k==='book'?5:0)-i,6,3,1,'#957c69')
   r(x+4,y-(k==='book'?7:2),3,3,red)
  }else if(k==='clock'){
   dot(x-3,y-8,12,7,bark);dot(x-3,y-10,12,8,gold);dot(x-3,y-10,10,7,ink);dot(x-3,y-10,9,6,cream)
   line(x-3,y-10,x-7,y-14,ink);line(x-3,y-10,x-1,y-7,red)
   for(let i=0;i<10;i++)r(x+7+i,y-12+Math.round(3*Math.sin(i/3)),2,2,gold)
   star(x-10,y-17)
  }else if(k==='rug'){dia(x,y,28,14,red,bark);dia(x,y,23,11,red,gold);dia(x,y,12,6,cream,gold)}
  else if(k==='guest'){
   const a=appearance||{hair:'#723e37',coat:teal,hat:q%3,cut:q%2}
   if(a.portrait)puppet(r,x,y,a)
   else if(a.image)r.img(a.image,x-12,y-26,25,28)
   else{
    doll((u,b,w,h,t)=>r(x+(u-x)*2,y+(b-y)*2,w*2,h*2,t),x,y,a,0)
    for(let u of [-4,6]){r(x+u,y-24,3,5,ink);r(x+u,y-22,2,2,a.eye||wine);r(x+u,y-24,1,1,cream)}
    r(x+1,y-18,2,1,wine);r(x+8,y-19,2,1,'#e79377')
    r(x-8,y-30,3,1,'#ffffff80')
    r(x-7,y-2,4,1,wood);r(x+3,y-2,4,1,wood)
   }
  }else{
   const t=k==='ink'?blue:k==='seal'?red:cream
   block(x,y,9,10,t);dot(x,y-10,7,3,k==='ink'?ink:wood)
   if(k==='cup'){rect(x+7,y-9,5,7,cream,wood);r(x+8,y-8,3,4,dark)}
   else block(x,y-11,5,5,tan)
  }
 }
 return {...o,block,item,rnd,beam}
}

const groundCol={soil:'#bc915f',walnut:'#976346',oak:'#e5b77d',slate:'#7a959b',porcelain:'#ddecee',water:'#247fa0',grass:'#8bc569',road:'#c3b398',square:'#ebcf9a',quay:'#b8794c',tile:'#f8dbab',wood:'#d59759',desk:'#b67142',felt:'#44877b'}
const variants=[{}, {grass:'#a8cc87',square:'#ffdfb6',water:'#439db7',road:'#debda5'}, {grass:'#c7aa4d',water:'#388b91',road:'#c09e75'}, {grass:'#e2f0f4',water:'#5489ac',square:'#b0cddd',road:'#a4aab7'}, {grass:'#326063',water:'#194374',road:'#5b6275',square:'#696280',quay:'#644256'}, {grass:'#e2b571',water:'#2ca9ae',road:'#d09366',square:'#f6d295'}]
function groundSprite(t,q,mask,season=0){
 return memo('g:'+season+t+q+':'+mask,68,64,canvas=>{
  const {dia,r,rnd,line,beam}=tools(canvas,q+10)
  const x=34,y=26,w=32,C=variants[season][t]||groundCol[t],main=shade(C,q*.012-(q%3)*.026)
  if(mask&4)for(let i=0;i<13;i++){line(x-w,y+i,x,y+16+i,i===12?ink:i<3?wood:i%5?bark:'#96563a');if(i<12)line(x,y+16+i,x+w,y+i,i<3?bark:i%5?dark:wood)}
  dia(x,y,32,16,main,shade(main,-.07))
  if(t==='water'){
   for(let i=0;i<24;i++){let u=rnd(38)-19,b=rnd(12)-6;r(x+u-2,y+b,2+rnd(6),1,i%4===0?'#61b5c4':'#328cad')}
   for(let sign of [-1,1])if(mask&(sign===1?2:1)){
    beam(x+32*sign,y+3,-32*sign,-16,4,wood);beam(x+32*sign,y+9,-32*sign,-16,5,dark)
    for(let i=0;i<6;i++){const a=rnd(28);r(x+sign*(a+1),y-6+a/2,6,1,'#afefdf')}
   }
  }else if(t==='grass'||t==='soil'){
   for(let j=0;j<37;j++){let u=rnd(46)-23,h=14-2*Math.floor(Math.abs(u)*.3),b=rnd(Math.max(3,h))-h/2;r(x+u,y+b,rnd(3)+1,1,j%2?shade(C,-.15):shade(C,.19))}
   if(q===2||q===6){for(let i=0;i<4;i++){let u=rnd(28)-14,v=rnd(12)-6;r(x+u,y+v,1,3,moss);r(x+u-1,y+v,3,1,cream)}}
  }else if(['wood','quay','desk','walnut','oak'].includes(t)){
   for(let i=0;i<32;i+=8){
    const u=x-32+i,b=y-i/2
    line(u,b,u+32,b+16,shade(C,-.28));line(u+1,b,u+32,b+15,shade(C,.23))
    for(let j=0;j<4;j++){let a=rnd(23)+2;line(u+3+a,b+a/2-2,u+7+a,b+a/2,C===groundCol.wood?'#bd784c':'#925337')}
    if(t!=='desk'){line(u+15,b+7,u+23,b+3,bark);r(u+14,b+6,1,1,wood)}
   }
  }else if(t==='felt'){
   for(let j=0;j<18;j++)r(x-18+rnd(37),y-6+rnd(12),1,1,'#68a498')
   dia(x,y,31,15,null,'#387568')
  }else {
   const n=t==='tile'?16:t==='road'?8:16
   for(let i=0;i<32;i+=n){
    for(const d of [1,-1]){
     let u=x+32*d-d*i,b=y-i/2
     line(u,b,u-32*d,b+16,shade(C,-.15))
     if(d===1)line(u-1,b,u-32*d,b+15,shade(C,.35))
    }
   }
   if(t==='porcelain'){dia(x,y,10,5,'#377497');dia(x,y,6,3,cream);dia(x,y,3,2,blue)}
   if(t==='tile'){dia(x,y,6,3,'#bd895f');dia(x,y,3,2,cream)}
   if(t==='road')for(let j=0;j<17;j++)r(x-19+rnd(39),y-5+rnd(10),2,1,'#b3a389')
  }
 })
}
const skyColors={晨曦:['#e1a285','#608398'],晴昼:['#66acd5','#c7ddd8'],夕照:['#bb686b','#473c64'],星夜:['#111835','#374e70'],雨雾:['#9aaeba','#586f7c']}
const wallColors={白灰墙:'#ede5d4',青瓷砖:'#76c4c0',胡桃木:'#90614f',浅橡木:'#ecc187',红砖:'#c06e52'}
function wallSprite(sign,q,low,style='默认'){
 return memo('wall:'+sign+q+low+style,72,90,canvas=>{
  const {r,line,beam,poly}=tools(canvas,q)
  const x=36,y=61,h=low?8:42
  if(style==='敞开')return
  const color=wallColors[style]
  beam(x,y,sign*32,16,h,color?shade(color,sign>0?-.13:0):sign<0?'#f9da99':'#cf9269')
  if(color&&style!=='白灰墙')for(let i=0;i<32;i++){
   const bottom=y+Math.floor(i/2)
   if(style.endsWith('木')){if(i%6===0)r(x+sign*i,bottom-h,1,h,shade(color,-.25))}
   else for(let j=0;j<h;j+=7)r(x+sign*i,bottom-j-1,1,(i+(style==='红砖'&&j%2?4:0))%8?1:7,shade(color,-.26))
  }
  beam(x,y,sign*32,16,5,wood);beam(x,y-4,sign*32,16,1,gold)
  beam(x,y-h,sign*32,16,4,bark);beam(x,y-h-3,sign*32,16,2,peach)
  if(low||style!=='默认'&&q%3!==0)return
  for(let j of [0,30]){r(x+sign*j-1,y-h+j/2,3,h,wood);r(x+sign*j,y-h+j/2,1,h,tan)}
  if(q%3!==2){
   for(let j=6;j<26;j++){
    const u=x+sign*j,b=y-10+Math.floor(j/2)
    r(u,b-25,1,25,dark);if(j!==6&&j!==25&&j!==15&&j!==16){
     r(u,b-23,1,21,'#7cbecb');r(u,b-21,1,13,'#bae7da');r(u,b-9,1,2,'#58aeb9');r(u,b-15,1,1,blue);if(j<10||j>=22)r(u,b-23,1,21,red)
    }
    r(u,b,1,3,wood);r(u,b,1,1,cream)
   }
  }else{
   beam(x+sign*8,y-12,sign*14,7,18,bark);beam(x+sign*9,y-13,sign*12,6,16,peach)
   for(let j=0;j<4;j++)line(x+sign*12,y-19+j*2,x+sign*19,y-15+j*2,wood)
  }
 })
}
const heights={tower:93,house:62,shop:52,bakery:52,city:89,town:53,school:89,pink:47,tree:47,light:41,well:26,water:0,guest:43,desk:45,chair:14,case:19,drawer:19,shelf:40,room:38,lab:38,class:38}
const houseSprites=new WeakMap(),paved=new WeakMap()
export function surfaceSpec(type,tile=false){
 const spec=flatSpec(tile,type),base=document.createElement('canvas')
 base.width=spec.w;base.height=spec.h
 const ctx=base.getContext('2d')
 if(tile)ctx.drawImage(groundSprite(type,3,0),-2,-10)
 else ctx.drawImage(sprite({k:type},3,{}),-12,-24)
 spec.base=base
 return spec
}
function finishTile(t,f){
 if(!paved.has(f)){
  const spec=surfaceSpec(t,true)
  paved.set(f,composite(document.createElement('canvas'),spec.create(f),-1,spec))
 }
 return paved.get(f)
}
function sprite(o,q,cast,season=0){
 const art=o.decor?.facade||o.decor?.pixel
 if(art&&typeof art==='object'){
  let image=houseSprites.get(o.decor)
  if(!image){
   image=document.createElement('canvas');image.width=96;image.height=142
   const ctx=image.getContext('2d')
   if(o.decor.flip){ctx.translate(96,0);ctx.scale(-1,1)}
   const spec=o.decor?.pixel?surfaceSpec(o.k):building
   ctx.drawImage(composite(document.createElement('canvas'),spec.create(art),-1,spec),12,24)
   houseSprites.set(o.decor,image)
  }
  return image
 }
 const custom=o.k==='guest'?cast[o.slot]:null
 const id='item:'+season+o.k+q+JSON.stringify([custom,o.decor])
 function make(canvas){
  const {item,dot,c,r,star,line,beam}=tools(canvas,q+5)
  if(o.k!=='rug')dot(52,110,Math.min(27,8+(heights[o.k]||14)*.34),7,'#26203943')
  if(o.decor?.flip){c.translate(96,0);c.scale(-1,1)}
  item(48,108,o.k,q,custom)
  if(!custom&&(season||o.decor?.tint)){
   const img=c.getImageData(0,0,96,142),data=img.data
   let tint=o.decor?.tint||([null,'#fa95b0','#da6b35','#eaf8ff','#6377b6','#66b694'][season])
   const rgb=tint&&[1,3,5].map(t=>parseInt(tint.slice(t,t+2),16))
   for(let i=0;i<data.length;i+=4){
    if(data[i+3]<145)continue
    const [red,g,b]=[data[i],data[i+1],data[i+2]],v=(red+g+b)/3
    if(season===4&&!o.decor?.tint){
     if((b>red*1.25&&b>156)||(red>229&&g>175&&b<125)){data[i]=255;data[i+1]=207;data[i+2]=104}
     else{data[i]=red*.68;data[i+1]=g*.71;data[i+2]=b*.88+26}
    }else if(rgb&&v>58&&((o.decor?.tint&&v<220)||(g>red*1.09&&g>b&&o.k==='tree')||o.k==='pink'||(season===3&&i/384<90&&b>110))){
     const w=season===3&&!o.decor?.tint?0.92:.76
     for(let n=0;n<3;n++)data[i+n]=data[i+n]*(1-w)+rgb[n]*w*(v/240+.41)
    }
   }
   c.putImageData(img,0,0)
  }
  const top=108-(heights[o.k]||24),badge=o.decor?.badge
  if(badge===1){r(33,top-9,1,20,ink);for(let j=0;j<13;j++)r(34+j,top-8,1,8-Math.floor(j*.6),j<3?cream:red)}
  if(badge===2){r(32,103,31,5,wood);for(let j=0;j<8;j++){dot(34+j*4,102,3,3,moss);dot(34+j*4,99-j%2,2,2,j%2?cream:red)}}
  if(badge===3)for(let [u,v]of [[28,81],[65,90],[72,74]]){r(u-3,v,7,1,cream);r(u,v-4,1,9,gold);r(u-1,v-1,3,3,cream)}
  if(badge===4)for(let i=0;i<29;i++){let z=top+12+Math.round(6*Math.sin(Math.PI*i/28));r(34+i,z,1,1,ink);if(i%7===0){dot(34+i,z+3,3,3,red);r(33+i,z+1,3,4,cream)}}
  if(badge===5){r(58,91,3,22,bark);r(50,89,20,11,ink);r(51,90,18,9,peach);r(54,93,12,1,bark);r(55,96,10,1,red)}
 }
 return memo(id,96,142,make)
}
export const project=(cam,x,y)=>[Math.round(cam.w/2+DX*(x-cam.x-y+cam.y)),Math.round(cam.h/2+cam.drop+DY*(x-cam.x+y-cam.y))]
export const inverse=(cam,u,v)=>({x:cam.x+(u-cam.w/2)/(DX*2)+(v-cam.h/2-cam.drop)/(DY*2),y:cam.y-(u-cam.w/2)/(DX*2)+(v-cam.h/2-cam.drop)/(DY*2)})
export function viewport(m){
 if(!m.cam){
  const inside=inner(m)
  m.cam={x:inside?(m.w+1)/2:m.pick.x,y:inside?(m.h+1)/2:m.pick.y,zoom:m.kind==='world'?952:inside?Math.min(1024,(m.w+m.h)*32+60):548}
 }
 let w=Math.round(m.cam.zoom)
 return {...m.cam,w,h:Math.round(w*.707),drop:tabletop(m)?13:inner(m)?21:36}
}
export function pan(m,x,y){
 m.cam.x=Math.min(m.w,Math.max(1,x));m.cam.y=Math.min(m.h,Math.max(1,y))
}
export function zoom(m,k){
 viewport(m);m.cam.zoom=Math.max(192,Math.min(1024,Math.round(m.cam.zoom*k)))
}
export function draw(canvas,m,opt={}){
 const cam=viewport(m),season=inner(m)?0:m.plan?.theme||0
 if(canvas.width!==cam.w)canvas.width=cam.w
 if(canvas.height!==cam.h)canvas.height=cam.h
 const {r,c,line,dia,dot}=painter(canvas),inside=inner(m)
 c.imageSmoothingEnabled=false
 const gradient=c.createLinearGradient(0,0,0,cam.h)
 const colors=skyColors[m.sky]|| (inside?['#304557','#172739']:['#155d84','#183d62'])
 gradient.addColorStop(0,colors[0]);gradient.addColorStop(1,colors[1])
 c.fillStyle=gradient;c.fillRect(0,0,cam.w,cam.h)
 const backdrop=opt.art?.('sky',m.sky)||opt.art?.('scene',m.kind)
 if(backdrop)c.drawImage(backdrop,0,0,cam.w,cam.h)
 const wall=(sign,q,low,style,u,v)=>{
  c.drawImage(wallSprite(sign,q,low,style),u,v)
  const src=style!=='敞开'&&opt.art?.('wall',style)
  if(!src)return
  const h=low?8:42
  c.save();c.transform(sign,.5,0,1,u+36,v+61-h);c.drawImage(src,0,0,32,h);c.restore()
 }
 if(!backdrop)for(let i=0;i<90;i++){let x=noise(i,17)*cam.w/1000,y=noise(5,i)*cam.h/1000;r(x,y,inside?1:3+i%8,1,'#7fc5d54a')}
 let visible=[],drawn=[],hits=[],tileCnt=0
 const k=Math.ceil(cam.w/128+cam.h/64+5)
 const selected=m.pick
 const nearEdge=(x,y)=>valid(m,x,y)&&ground(m,x,y)!=='water'
 for(let y=Math.max(1,Math.floor(cam.y)-k);y<=Math.min(m.h,cam.y+k);y++)for(let x=Math.max(1,Math.floor(cam.x)-k);x<=Math.min(m.w,cam.x+k);x++){
  let [u,v]=project(cam,x,y)
  if(u< -54||u>cam.w+55||v< -32||v>cam.h+108)continue
  visible.push({x,y,u,v,n:noise(x,y,m.seed)%8})
 }
 visible.sort((a,b)=>a.v-b.v||a.u-b.u)
 for(let {x,y,u,v,n} of visible){
  const t=ground(m,x,y)
  if(t==='void')continue
  const mask=t==='water'?Number(nearEdge(x-1,y))+2*Number(nearEdge(x,y-1)):Number(x===m.w||y===m.h)*4
  c.drawImage(groundSprite(t,n,mask,season),u-34,v-26)
  const local=m.tilesArt?.[key(x,y)]
  const finish=local?.source===t?finishTile(t,local):opt.art?.('floor',t)
  if(finish)c.drawImage(finish,u-32,v-16)
  tileCnt++
  if(inside&&(x===1||y===1||m.foundation)){
   if(x===1||ground(m,x-1,y)==='void')wall(-1,y%3,tabletop(m),m.walls?.[3],u-36,v-77)
   if(y===1||ground(m,x,y-1)==='void')wall(1,x%3,tabletop(m),m.walls?.[0],u-36,v-77)
  }
  const o=obj(m,{x,y})
  if(o)drawn.push({o,u,v,n})
 }
 if(opt.grid||opt.flat)for(const {x,y,u,v} of visible)dia(u,v,32,16,null,ground(m,x,y)==='void'?'#8eaedf66':inside?'#ffebca80':'#203b5290')
 if(opt.stroke?.length){const set=new Set(opt.stroke.map(p=>key(p.x,p.y)));for(const p of visible)if(set.has(key(p.x,p.y)))dia(p.u,p.v,31,15,'#fff19775',cream)}
 const [sx,sy]=project(cam,selected.x,selected.y)
 const selectedObj=obj(m)
 if(!opt.clean&&!opt.mini){dia(sx,sy,32,16,'#ffe56845',ink);dia(sx,sy-1,32,16,null,cream);dia(sx,sy-2,32,16,null,gold)}
 for(let {o,u,v,n}of drawn){
  const image=(!o.decor?.facade&&!o.decor?.pixel&&opt.art?.('object',o))||sprite(o,n,opt.cast||{},season),scale=opt.flat?.41:1
  if(!opt.clean&&!opt.mini&&!opt.flat&&v>sy&&Math.abs(u-sx)<29&&v-sy<(o.decor?.facade||o.decor?.pixel?84:heights[o.k]||21)+3)c.globalAlpha=.43
  c.drawImage(image,u-Math.round(48*scale),v-Math.round(108*scale),Math.round(96*scale),Math.round(142*scale))
  c.globalAlpha=1;hits.push({o,u,v,image,scale})
  if(o.inside&&opt.grid)dia(u,v+3,5,3,gold,ink)
 }
 // Front walls are cut away so furniture and residents stay legible.
 if(inside&&m.walls)for(const {x,y,u,v} of visible){
  if(ground(m,x,y)==='void')continue
  if(x===m.w&&m.walls[1]!=='默认')wall(-1,y%3,true,m.walls[1],u-4,v-61)
  if(y===m.h&&m.walls[2]!=='默认')wall(1,x%3,true,m.walls[2],u-68,v-61)
 }
 if([1,2,3,4].includes(season))for(let j=1;j<95;j++){
  let u=Math.floor(noise(j,9)*cam.w/1000),v=Math.floor(noise(13,j)*cam.h/1000)
  r(u,v,1+j%3,1,season===1?'#ffe0e5':season===2?'#eb9548':season===3?'#ffffffbb':'#ffdc8060')
 }
 if(!opt.clean&&!opt.mini){
  const z=selectedObj&&!opt.flat?(selectedObj.decor?.facade||selectedObj.decor?.pixel?84:heights[selectedObj.k]||20):0
  const y=sy-z-10
  dia(sx,y-6,12,13,ink,cream);dia(sx,y-6,9,10,gold)
  dia(sx,y-6,5,6,wine);dia(sx,y-6,2,4,cream)
  if(selectedObj)hits.push({o:selectedObj,u:sx,v:y-6,marker:true})
  for(let [u,v] of [[-31,0],[31,0],[0,16]]){dia(sx+u,sy+v,4,2,gold,ink);r(sx+u-1,sy+v-1,3,1,cream)}
 }
 return {cam,hits,tileCnt}
}
export function point(scene,u,v,onlyFloor=false){
 if(!onlyFloor)for(let i=scene.hits.length-1;i>=0;i--){
  const {o,u:x,v:y,image,scale,marker}=scene.hits[i]
  if(marker){if(Math.abs(u-x)<=13&&Math.abs(v-y)<=15)return {x:o.x,y:o.y};continue}
  const p=Math.floor((u-x)/scale+48),q=Math.floor((v-y)/scale+108)
  if(p>=0&&q>=0&&p<96&&q<142&&image.getContext('2d').getImageData(p,q,1,1).data[3]>150)return {x:o.x,y:o.y}
 }
 const p=inverse(scene.cam,u,v)
 return {x:Math.round(p.x),y:Math.round(p.y)}
}
export function mini(canvas,m){
 const {c,dia}=painter(canvas),w=canvas.width,h=canvas.height
 if(!mapIDs.has(m))mapIDs.set(m,++count)
 const id='map:'+mapIDs.get(m)+':'+m.kind+':'+m.seed+':'+m.revision
 const tileMap=memo(id,m.w,m.h,cv=>{
  const ctx=cv.getContext('2d')
  for(let y=1;y<=m.h;y++)for(let x=1;x<=m.w;x++){
   const p=obj(m,{x,y})
   ctx.fillStyle=!p?groundCol[ground(m,x,y)]||'#14233b':p.inside?['school','city','town','lab','desk','clock','tower'].includes(p.k)?'#ffbc4b':'#9b5744':p.k==='tree'?'#28604a':p.k==='pink'?'#ef9090':p.k==='guest'?'#3949ab':'#926445'
   ctx.fillRect(x-1,y-1,1,1)
  }
 })
 c.imageSmoothingEnabled=false;c.drawImage(tileMap,0,0,w,h)
 const cam=viewport(m)
 const corners=[[0,0],[cam.w,0],[cam.w,cam.h],[0,cam.h]].map(([a,b])=>{let p=inverse(cam,a,b);return [(p.x-.5)*w/m.w,(p.y-.5)*h/m.h]})
 corners.forEach(([x,y],i)=>{c.beginPath();c.moveTo(x,y);c.lineTo(...corners[(i+1)%4]);c.lineWidth=3;c.strokeStyle=ink;c.stroke();c.lineWidth=1.5;c.strokeStyle=cream;c.stroke()})
 let x=(m.pick.x-.5)*w/m.w,y=(m.pick.y-.5)*h/m.h
 dia(Math.round(x),Math.round(y),8,8,ink,cream);dia(Math.round(x),Math.round(y),5,5,red,cream)
}


export function iconFor(canvas,o,theme=0){
 const c=canvas.getContext('2d')
 canvas.width=86;canvas.height=96
 const img=sprite(o,3,{},theme)
 c.imageSmoothingEnabled=false
 const h=o.decor?.facade||o.decor?.pixel?84:heights[o.k]||24,scale=Math.min(1.32,90/(h+17))
 c.drawImage(img,43-48*scale,48-(108-h/2)*scale,96*scale,142*scale)
}
