import {painter} from './isle.mjs'
import {puppet,dollRig} from './sprite.mjs'
import {drawLayer} from './house.js'
import {drawInk} from './pixel-core.mjs'
import {actorSpec,costume,building,flatSpec} from './pixel-spec.mjs'

function person(canvas,f,i,look){
 const {r,dot,line}=painter(canvas),[cut,boots,dress,shape,face,fringe,accessory,hat,hand]=f.parts
 const color=f.colors[i],ink='#201d34',brass='#ffcf65',light='#fff6d7'
 const {dy,hand:grip,eye:gap,cheek}=dollRig({...look,shape:[0,1,0,2,3][shape]})
 if(i===10){
  const back=f.parts[10]
  if(back===1){
   r(9,27,36,20,ink);r(10,28,34,17,color)
   for(const x of [7,37]){
    r(x,32,12,13,ink);r(x+1,33,10,10,color);r(x,34,12,2,brass)
    r(x+4,35,3,3,ink);r(x+5,36,1,1,light)
   }
   r(38,22,6,9,ink);r(39,23,4,8,light);r(39,24,4,1,brass)
   r(8,24,10,6,ink);r(9,25,9,4,color);r(12,25,2,4,brass)
  }else if(back===2){
   for(let n=-2;n<=2;n++)line(5+n,52,47+n,10,Math.abs(n)===2?ink:n===1?light:color)
   line(34,14,49,29,ink);line(34,13,49,28,brass)
   line(43,14,49,8,ink);dot(49,8,2,2,brass)
  }else if(back===3){
   for(let x=0;x<3;x++){const u=43+x*4;line(u,14+x,37+x,43,brass);r(u-1,13+x,3,6,color);r(u,13+x,1,4,light)}
   for(let x=0;x<10;x++)line(39+x,25,33+x,45,x%9?color:ink)
   r(38,26,12,2,brass)
  }else if(back===4){
   for(let side of [-1,1])for(let d=0;d<4;d++){
    const x=28+side*(25-d*2),y=16+4*d
    for(let n=0;n<6;n++)line(x,y+n,28+side*7,31+d*3+n,n===5?ink:n===0?light:color)
   }
  }
  return
 }
 if(i===9){
  const fringe=f.parts[9]
  if(fringe===4){
   for(let d=0;d<6;d++)line(31+d,15,17+d,23+dy,d===5?ink:d===3?light:color)
  }else if(fringe){
   for(const side of [-1,1])for(let j=0;j<(fringe===1?11:18);j++){
    const x=28+side*(cheek+Math.floor(j/6)+Math.round(fringe===3?Math.sin(j/2)*2:0)),y=19+dy+j
    r(x-2,y,5,1,ink);r(x-1,y,3,1,color)
    if(j>3&&j<7)r(x-1,y,1,1,light)
   }
  }
  return
 }
 if(i===7&&f.lens){
  canvas.getContext('2d').save();canvas.getContext('2d').translate(gap-6,dy+1)
  dot(34,25,5,5,ink);dot(34,25,4,4,brass);dot(34,25,3,3,'#5695aa')
  line(32,25,34,23,light);line(38,25,40,24,brass)
  for(let j=0;j<10;j+=2)r(39,27+j,1,1,brass)
  canvas.getContext('2d').restore()
  return
 }
 if(i===6&&f.charm){
  line(22,33,28,39,brass);line(28,39,34,33,brass)
  dot(28,40,3,3,ink);dot(28,40,2,2,'#36dbc2');r(27,39,2,1,light);return
 }
 if(i===8){
  const ctx=canvas.getContext('2d')
  ctx.save();ctx.translate(grip-38,Math.round(dy/2))
  if(hand===1){
   for(const [dx,dy,k] of [[-1,0,ink],[2,0,ink],[0,0,color],[1,0,light]])line(39+dx,40+dy,51+dx,19+dy,k)
   line(37,44,40,38,'#793f2a');line(36,36,44,40,ink);line(36,35,44,39,brass);dot(37,44,1,1,brass)
  }else if(hand===2){
   for(let x=0;x<3;x++)line(39+x,50,44+x,16,x===1?color:ink)
   dot(45,15,5,5,ink);dot(45,15,4,4,brass);dot(45,15,3,3,color);r(44,13,2,2,light)
  }else if(hand===3){
   line(38,41,45,16,ink);line(45,15,48,14,brass)
   for(let j=0;j<20;j++)r(45-Math.floor(j/2),19+j,3+Math.floor(j/3),1,j%6===0?ink:color)
  }
  ctx.restore()
  return
 }
 if([false,boots===2,dress===6,shape===2,face===4,fringe===3][i])return
 const args={...look,cut,dress,face,fringe,accessory,hat,hair:f.colors[i===5?5:0],coat:f.colors[i===1?1:i===7?7:2],
  trim:i===6?f.colors[6]:i===7&&[2,3,5].includes(hat)?f.colors[7]:look.trim||'#f2c778',skin:f.colors[3],eye:f.colors[4]}
 if(i===7&&hat===3)args.hair=color
 puppet(r,28,51,{...args,boots,shape:[0,1,0,2,3][shape]},i)
}
function flat(canvas,f,i,base,tile){
 const g=canvas.getContext('2d'),{width:w,height:h}=canvas
 if(!i&&f.parts[0]===0&&base){
  g.drawImage(base,0,0,w,h)
  if(f.colors[0]!=='#f2d4ae'){
   g.save();g.globalCompositeOperation='source-atop';g.globalAlpha=.53;g.fillStyle=f.colors[0];g.fillRect(0,0,w,h);g.restore()
  }
 }
 if(i===1&&f.parts[1]){
  const mask=base&&!tile?base.getContext('2d').getImageData(0,0,w,h).data:null
  g.fillStyle=f.colors[1]
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(f.parts[1]===1?(x+y)%9===0:y%8===0&&x%8===0){
   if(mask&&!mask[(y*w+x)*4+3])continue
   g.fillRect(x,y,1,1)
  }
 }
}
export function paintPart(canvas,spec,f,i){
 const {w,h,kind}=spec
 if(canvas.width!==w)canvas.width=w
 if(canvas.height!==h)canvas.height=h
 const g=canvas.getContext('2d');g.clearRect(0,0,w,h)
 if(kind==='building')drawLayer(canvas,f,i)
 else{
  if(!f.custom[i]){
   if(kind==='actor')person(canvas,f,i,spec.look||{})
   else flat(canvas,f,i,spec.base,kind==='tile')
  }
  drawInk(canvas,f,i)
 }
 if(kind==='tile'){
  for(let y=0;y<h;y++){
   const space=2*Math.floor(Math.abs(y+.5-h/2))
   g.clearRect(0,y,space,1);g.clearRect(w-space,y,space,1)
  }
 }
}
export function composite(canvas,f,only=-1,spec=building){
 const {w,h}=spec
 if(canvas.width!==w)canvas.width=w
 if(canvas.height!==h)canvas.height=h
 const g=canvas.getContext('2d'),layer=document.createElement('canvas')
 g.clearRect(0,0,w,h);g.imageSmoothingEnabled=false
 const order=spec.order||spec.sections.map((_,i)=>i)
 order.forEach(i=>{
  if(only!==-1&&i!==only)return
  paintPart(layer,spec,f,i);g.drawImage(layer,0,0)
 })
 return canvas
}
export function figure(p,ids=[],book){
 return composite(document.createElement('canvas'),costume(p,ids,book),-1,actorSpec(p.look))
}

const actorCache=new WeakMap()
export function pixelFigure(p,ids,book){
 if(!p?.look||(!p.pixel&&!ids.length&&!p.look.species&&!p.look.build&&!p.look.cheeks))return
 const before=actorCache.get(p),key=JSON.stringify([p.look,ids])
 if(before&&before.f===p.pixel&&before.book===book&&before.key===key)return before
 const image=figure(p,ids,book)
 const frame=document.createElement('canvas')
 frame.width=96;frame.height=142;frame.getContext('2d').drawImage(image,20,57)
 const next={image,frame,key,book,f:p.pixel}
 actorCache.set(p,next)
 return next
}
export function showFigure(canvas,image){
 canvas.width=image.width;canvas.height=image.height;canvas.getContext('2d').drawImage(image,0,0)
}

export function iconSpec(id){
 const spec=flatSpec(false,id)
 spec.kind='icon';spec.title='随身物品画室';spec.w=spec.h=32
 const base=spec.base=document.createElement('canvas')
 base.width=base.height=32
 const {r,dot,line,poly}=painter(base)
 const brown='#8f4334',ink='#282439',gold='#e8a541',light='#ffeaac',teal='#25798a'
 switch(id){
  case 'life:bread':
   dot(16,18,13,8,ink);dot(16,17,12,7,brown);dot(16,15,11,5,gold)
   for(let j=9;j<=20;j+=5){line(j,12,j+3,16,brown);line(j+1,12,j+4,16,light)}
   break
  case 'life:tea':
   dot(23,17,6,5,light);dot(23,17,4,3,ink);dot(15,20,9,6,light);r(6,13,18,8,light)
   dot(15,13,9,4,ink);dot(15,13,8,3,'#648450');line(16,10,20,6,'#87c48e');break
  case 'actor:harbor_sword':
   for(const [x,k] of [[-1,ink],[0,light],[1,'#a7dbe8'],[2,teal],[3,ink]])line(10+x,20,25+x,4,k)
   line(5,15,16,26,gold);line(6,15,17,26,brown);line(4,27,10,21,brown);dot(5,26,2,2,gold);break
  case 'actor:harbor_coat':
   poly([[2,27],[9,6],[23,6],[30,27]],'#a14549');line(9,6,22,6,gold)
   line(16,12,12,26,brown);line(16,12,19,26,brown);dot(16,12,2,2,light);break
  case 'actor:pack':
   r(5,7,22,20,ink);r(6,8,20,18,brown);r(9,5,14,5,ink);r(10,6,12,4,gold);r(6,15,20,2,light);r(15,14,3,5,gold);break
  case 'actor:cap':
   dot(16,15,11,9,ink);dot(16,15,10,8,teal);r(5,16,22,4,gold);r(3,20,21,3,ink);r(3,20,19,1,light);break
  case 'actor:lens':case 'actor:charm':
   dot(15,15,10,10,gold);dot(15,15,8,8,teal);line(9,15,15,9,light);line(10,16,16,10,light);line(23,21,28,27,gold);break
  default:
   poly([[3,19],[10,7],[22,9],[29,21],[21,26],[8,25]],'#607495')
   poly([[3,19],[10,7],[16,14]],'#bee2e4');poly([[16,14],[22,9],[29,21],[18,22]],'#87a6ba')
 }
 return spec
}
