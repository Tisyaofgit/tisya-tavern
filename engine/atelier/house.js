import {W,H,facade,sections} from './facade.mjs'
import {painter} from './isle.mjs'
const edge='#24213a',sun='#fff3cf'
function tone(color,f){
 const b=f<0?edge:sun
 return '#'+[1,3,5].map(i=>{
  const n=parseInt(color.slice(i,i+2),16)
  return Math.round(n+Math.abs(f)*(parseInt(b.slice(i,i+2),16)-n)).toString(16).padStart(2,'0')
 }).join('')
}
export function drawLayer(canvas,f,i){
 const {c,r,dot,dia,line,poly}=painter(canvas)
 c.clearRect(0,0,W,H)
 const main=f.colors[i],variant=f.parts[i],roof=f.parts[4]
 const deep=tone(main,-.57),dim=tone(main,-.28),light=tone(main,.38)
 const band=(x,y,dx,dy,h,t)=>{for(let j=0;j<h;j++)line(x,y-j,x+dx,y+dy-j,t)}
 const rim=(points,t)=>{
  poly(points,t);points.forEach(([x,y],j)=>line(x,y,...points[(j+1)%points.length],edge))
 }
 if(i===0&&variant!==3){
  for(const side of [-1,1]){
   const base=side<0?main:tone(main,-.2)
   for(let j=0;j<=28;j++){
    const x=36+side*j,y=84-Math.floor(j/2)
    r(x,y-29,1,30,edge)
    r(x,y-28,1,27,base)
    r(x,y-3,1,3,j%7?dim:deep)
    if(!j||j===28)r(x,y-28,1,28,edge)
    else if(variant===1||(!variant&&(j<4||j>24))){
     for(let t=4;t<28;t++)if(t%5===0||(j+(Math.floor(t/5)%2)*4)%8===0)r(x,y-t,1,1,dim)
    }else if(variant===2&&(j%14<2||j===27))r(x,y-28,1,26,deep)
   }
   band(36,58,28*side,-14,3,deep)
   line(36,59,36+side*28,45,dim)
  }
  if(!roof)rim([[35,56],[50,25],[65,41],[36,58]],tone(main,-.1))
 }
 if(i===1&&variant!==3){
  if(variant===2){
   dot(22,57,9,9,edge);dot(22,57,7,7,main);r(15,57,15,1,deep);r(22,50,1,15,deep)
  }else for(let j=0;j<20;j++){
   const x=12+j,y=67+Math.floor(j/2)
   r(x,y-16,1,17,edge)
   if(j%19&&!(variant===1&&[9,10].includes(j))){
    r(x,y-15,1,14,main);r(x,y-14,1,5,light)
    if(j%6===4)r(x,y-15,1,14,deep)
    r(x,y-10,1,1,deep);r(x,y-3,1,3,dim)
    if(j%6===2)r(x,y-5,2,3,deep)
   }
   r(x,y,1,2,deep)
  }
 }
 if(i===2&&variant!==3){
  for(let j=-6;j<=6;j++){
   const x=50+j,y=76-Math.floor(j/2),h=19+(!variant?Math.round(Math.sqrt(36-j*j)):1)
   r(x,y-h,1,h+1,edge)
   if(Math.abs(j)===6)continue
   r(x,y-h+1,1,h-1,main);r(x,y-9,1,8,dim)
   if(variant!==2&&Math.abs(j)<5&&j!==0){
    r(x,y-h+3,1,h-13,sun);r(x,y-15,1,1,deep)
   }
   if(variant===1&&!j||variant===2&&j%3===0)r(x,y-h+1,1,h-1,deep)
  }
  r(46,70,2,2,'#f9c253');band(43,81,15,-7,2,'#b08869');line(42,80,57,73,sun)
 }
 if(i===3&&variant!==2){
  const n=variant?3:6
  for(let j=0;j<=24;j++){
   const x=10+j,y=45+Math.floor(j/2),t=variant||j%6<3?main:sun
   line(x,y,x-n,y+n,t);line(x+1,y,x-n+1,y+n,t)
   r(x-n,y+n,1,3,tone(t,-.24));r(x-n,y+n+3,1,1,edge)
  }
 }
 if(i===4&&variant!==3){
  if(!variant){
   rim([[50,25],[67,41],[64,43],[49,29]],deep)
   band(5,44,31,15,3,edge)
   rim([[5,42],[21,11],[52,26],[36,57]],main)
   for(let t=0;t<30;t++){
    const x=6+t,y=42+Math.floor(t/2)
    for(let j=0;j<29;j++){
     const k=x+Math.floor(j/2)
     if(j%5===0)r(k,y-j,1,1,dim)
     else if((t+Math.floor(j/5)*3)%6===0)r(k,y-j,1,1,j%5===1?light:dim)
    }
   }
   band(21,12,30,15,3,deep);line(21,10,51,25,light)
   band(36,58,16,-31,3,edge);band(36,56,16,-31,2,light)
   line(52,26,66,40,dim)
  }else{
   band(6,43,30,15,4,deep);band(36,58,30,-15,4,edge)
   if(variant===1){
    dia(36,39,30,15,main,edge);dia(36,39,25,12,deep,light)
    for(let j=-15;j<=15;j+=5)line(24+j,33-Math.floor(j/2),48+j,45-Math.floor(j/2),dim)
   }else{
    rim([[6,40],[36,9],[36,55]],main);rim([[36,9],[66,40],[36,55]],dim)
    for(let j=4;j<30;j+=5){
     line(36-j,9+j,36,9+Math.floor(j*1.5),light)
     line(36+j,9+j,36,9+Math.floor(j*1.5),deep)
    }
   }
  }
 }
 if(i===5&&variant!==3){
  const y=roof?50:44
  if(!variant){
   dot(50,y-9,3,4,deep);dot(50,y-9,1,2,sun)
   dot(50,y,9,9,edge);dot(50,y,8,8,main);dot(50,y,6,6,sun)
   line(50,y,47,y-2,edge);line(50,y,53,y-4,edge);dot(50,y,1,1,deep)
  }else if(variant===1){
   dot(50,y,10,5,edge);dot(50,y,9,4,main)
   for(let j of [-5,-1,3])line(50+j,y-2,52+j,y+1,light)
  }else{
   for(const [x,k] of [[0,5],[5,1],[3,-4],[-3,-4],[-5,1]])dot(50+x,y+k,3,3,main)
   dot(50,y,3,3,sun)
  }
 }
 if(i===6&&variant!==3){
  const x=roof===2?36:50,y=roof===2?10:roof===1?34:26
  if(variant===1){
   const a=roof===2?23:25,b=roof===2?26:roof===1?36:18
   r(a-4,b-11,9,14,deep);r(a-3,b-11,4,13,main);r(a-5,b-12,11,4,light);r(a-3,b-11,7,1,deep)
  }else{
   const v=Math.max(4,y-13)
   r(x-1,v,2,y-v+2,deep);r(x,v,1,y-v,main)
   if(!variant){
    rim([[x-9,v-3],[x-3,v],[x+2,v-3],[x+5,v-2],[x+9,v],[x+4,v+1],[x-8,v+3],[x-4,v]],main)
    line(x-8,v+5,x+8,v+5,main);line(x+6,v+3,x+8,v+5,main)
   }else poly([[x,v-2],[x+13,v],[x,v+4]],main)
  }
 }
 if(i===7&&variant!==2){
  for(const [x,y] of [[15,76],[39,85],[63,73]]){
   r(x-4,y-6,9,7,edge);r(x-3,y-5,7,5,variant?main:'#bb673e')
   r(x-5,y-6,11,2,variant?dim:'#d18b56')
   if(variant){line(x-3,y-4,x+3,y-1,light);continue}
   dot(x,y-8,5,3,'#315f49')
   for(let j of [-3,0,3]){dot(x+j,y-11+Math.abs(j)/2,2,2,j?main:light);r(x+j,y-11+Math.abs(j)/2,1,1,sun)}
  }
 }
 for(const [k,j] of Object.entries(f.pixels[i])){
  const x=k%W,y=Math.floor(k/W)
  if(j===-1)c.clearRect(x,y,1,1)
  else r(x,y,1,1,f.colors[j])
 }
}
export function composite(canvas,raw,only=-1){
 const f=facade(raw)
 canvas.width=W;canvas.height=H
 const layer=document.createElement('canvas'),g=canvas.getContext('2d')
 layer.width=W;layer.height=H
 sections.forEach((_,i)=>{
  if(only!==-1&&i!==only)return
  drawLayer(layer,f,i);g.drawImage(layer,0,0)
 })
 return canvas
}
