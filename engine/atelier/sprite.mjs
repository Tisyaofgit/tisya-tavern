// All paper dolls use the same 56px registration grid. The feet are at
// (28,51). Only native parts move with the rig, never resample user's pixels.
const ink='#352539',cream='#fff5dd',rose='#f58d83',gold='#ffc365',sides=[-1,1]
function tint(color,toward,f){
 return '#'+[1,3,5].map(k=>Math.round(parseInt(color.slice(k,k+2),16)*(1-f)+parseInt(toward.slice(k,k+2),16)*f).toString(16).padStart(2,'0')).join('')
}
const dark=(c,n=.34)=>tint(c,'#331935',n),light=(c,n=.35)=>tint(c,'#fff3c9',n)
const builds=[
 // head offset, cheek width, sleeve reach, hem, boot spacing
 [0,0,8,46,4],[3,0,7,47,3],[-3,-1,7,43,4],[0,2,11,47,5]
]
export function dollRig(p){
 const [dy,grow,reach,hem,step]=builds[p.build]||builds[0]
 const kind=p.species||0,shape=p.shape??p.cheeks??0
 const cheek=11+grow+([0,-1,1,0][shape]||0)+(kind===4?-1:0)
 const ear=kind===4?6:kind===3?4:2
 return {dy,cheek,ear,reach,hem,step,hand:28+reach+2,eye:shape===1||kind===4?5:6,shape,kind}
}
export function puppet(r,x,y,p,only=-1){
 const {dy,cheek:w,reach,hem,step,eye:gap,shape,kind}=dollRig(p)
 const {cut=0,face=0,accessory=0,hat=0,dress=0,fringe=0,hair:h='#82516b',skin:s='#ffe0c2',eye:e='#6191a8',coat:c='#327a76',trim:t=gold}=p
 const m=dark(h),l=light(h),shade=dark(c),lit=light(c),warm=tint(s,'#ad374a',.27),hi=light(s,.38)
 const box=(u,v,b,d,k)=>r(x+u,y-51+v,b,d,k)
 const bar=(u,v,b,d,k)=>box(u,v+dy,b,d,k)
 function orb(u,v,a,b,k,draw=bar){
  for(let j=-b;j<=b;j++){const q=Math.round(a*Math.sqrt(1-(j/(b+.12))**2));draw(u-q,v+j,2*q+1,1,k)}
 }
 function bead(u,v,a,b,k,draw=bar){orb(u,v,a+1,b+1,ink,draw);orb(u,v,a,b,k,draw)}
 function stroke(u,v,U,V,k,draw=bar){
  const n=Math.max(1,Math.abs(U-u),Math.abs(V-v))
  for(let i=0;i<=n;i++)draw(Math.round(u+(U-u)*i/n),Math.round(v+(V-v)*i/n),1,1,k)
 }
 const half=(z,u,v,b,d,k)=>bar(z===1?u:1-u-b,v,b,d,k)
 const glint=(u,v,k)=>{bar(u-1,v,3,1,k);bar(u,v-1,1,3,k)}
 const side=w+2
 function back(){
  if(kind===1){
   for(const [u,v] of [[10,45],[14,45],[17,43],[19,40],[19,37],[18,35]]){
    bead(u,v,2,2,m,box);orb(u,v,1,1,h,box)
   }
   orb(18,35,2,2,cream,box)
  }
  if(kind===2)bead(-11,44,4,3,cream,box)
  if(kind===3)for(const z of sides)bead(z*10,41,3,4,cream,box)
  if(cut!==6)hairBack()
  if(kind===1||kind===2)ears(kind===2)
 }
 function hairBack(){
  for(const z of sides){
   if(cut===1||cut===3&&z===1){
    const a=cut===3?side+1:side-3
    bead(z*a,31,5,cut===3?10:13,m)
    orb(z*(a+1),28,3,8,h);half(z,a,24,2,4,l)
    if(cut===3){bead(a+1,20,3,3,t);glint(a+1,19,cream)}
    half(z,a+3,37,4,2,m)
   }
   if(cut===2){bead(z*(side-1),15,5,6,m);orb(z*(side-1),14,5,4,h);half(z,side-3,11,4,1,l);half(z,side,18,4,2,t)}
   if(cut===4)for(let j=0;j<4;j++){
    bead(z*(side-1+j%2),20+5*j,4,4,j%2?m:h);half(z,side,18+5*j,2,2,l)
   }
   if(cut===5)for(let j=0;j<5;j++){bead(z*(side-2+(j%2)),27+4*j,3-j%2,2,j===4?t:h);half(z,side-2,26+4*j,2,1,l)}
  }
  bead(0,22,side,12,m);orb(-1,20,side-1,10,h)
  for(const z of sides){
   half(z,w,22,3,8,m);half(z,w,29,2,3,m)
  }
 }
 function ears(bunny){
  for(const z of sides){
    for(let j=0;j<(bunny?15:11);j++){
     const v=(bunny?3:6)+j,u=(bunny?13:side)-Math.floor(j/(bunny?2:3))
     const a=bunny?Math.min(3,j+1,16-j):Math.min(5,1+Math.floor(j/2))
     half(z,u-a,v,2*a+1,1,ink)
     if(j)half(z,u-a+1,v,2*a-1,1,j>2&&j<10?rose:h)
     if(j>=3)half(z,u+a-1,v,1,1,l)
    }
  }
 }
 function boots(){
  for(const z of sides){
   const u=step*z-2,v=hem-2
   box(u-1,v,7,51-v,ink);box(u,v,5,49-v,warm)
   box(u,Math.max(hem,46),5,49-Math.max(hem,46),p.boots?c:cream);box(u,47,5,1,p.boots?lit:t)
   box(u-Number(z<0),48,6,4,ink);box(u,48,5,2,shade);box(u+1,48,2,1,lit)
   if(kind===1||kind===2){box(u,49,5,2,cream);box(u+2,49,1,1,warm)}
  }
 }
 function suit(){
  const start=31+dy,skirt=[1,4,5].includes(dress),cape=dress===3
  for(let v=start;v<=hem;v++){
   const q=(v-start)/(hem-start),a=Math.round(reach-3+q*(cape?8:skirt?5:2))
   box(-a,v,2*a+1,1,ink)
   if(v!==hem)box(1-a,v,2*a-1,1,v===hem-1?shade:c)
   if(skirt&&v>hem-6&&v<hem-1){for(const z of sides)box(z*(a-3),v,1,1,shade);if(v===hem-2)box(1-a,v,2*a-1,1,t)}
  }
  const waist=39+Math.round(dy/2)
  for(const z of sides){
   const u=reach*z
   bead(u,waist-1,dress===4?4:3,4,c,box)
   box(u-2,waist-3,2,2,lit);box(u-2,waist+1,5,2,shade)
   box(u-2,waist+1,5,1,t);box(u-2,waist+2,5,3,ink);box(u-1,waist+5,3,1,ink);box(u-1,waist+2,3,2,s);box(u,waist+4,2,1,warm)
  }
  if(dress===2){
   for(const z of sides){box(z*4-1,start,2,waist-start+2,t);box(z*4-1,waist,2,1,cream)}
   box(-3,waist,7,4,shade);box(-2,waist,5,2,lit);box(0,hem-2,1,2,ink)
  }else if(dress===4){
   for(const z of sides)stroke(z*6,start,-z*2,waist,cream,box)
   box(-6,waist,13,3,t);box(1,waist,3,3,gold)
  }else{
   for(const z of sides){
    for(let i=0;i<3;i++)stroke(z*6,start+1+i,0,start+5+i,dress===5?lit:cream,box)
    if(dress===1||dress===0){box(z*3-1,waist-2,3,4,shade);box(z*3-1,waist-2,3,3,t)}
   }
   if(dress!==5)box(-1,waist-1,3,3,gold)
   if(dress===0||dress===3)box(-1,waist+2,3,3,t)
   if(dress===1)box(-6,waist+1,13,2,t)
   if(dress===5)for(let v=waist;v<hem;v+=3)box(0,v,2,1,gold)
  }
 }
 function head(){
  for(const z of sides){
   bead(z*w,27,2,2,warm);half(z,w,26,2,1,hi)
   if(kind===4)for(let j=0;j<7;j++){
    const u=w+6-j,v=21+Math.floor(j/2)
    half(z,u,v,1,j+2,ink)
    if(j)half(z,u,v+1,1,j,j<4?hi:warm)
   }
   if(kind===3){
    bead(z*(w+3),24,4,2,cream);half(z,w+2,24,4,2,rose)
    bead(z*(w+2),17,5,5,'#dd9355');orb(z*(w+2),17,4,4,gold)
    orb(z*(w+2),18,3,3,'#87465c');orb(z*(w+2),18,2,2,'#ffcb84')
    half(z,w+2,17,2,1,'#87465c');half(z,w,13,3,1,cream)
   }
  }
  const jaw=[[0,1,2,4,7],[1,2,4,6,9],[0,1,2,3,6],[0,1,3,5,8]][shape]||[0,1,2,4,7]
  for(let v=17;v<=34;v++){
   const a=Math.max(2,w-(v<22?Math.floor((23-v)/2):v<30?0:jaw[v-30]))
   bar(-a-1,v,2*a+3,1,ink);bar(-a,v,2*a+1,1,v<23||v===34?warm:s)
   if(v>24&&v<33){bar(-a,v,1,1,warm);bar(a,v,1,1,warm)}
  }
  bar(-w+jaw[4]-1,35,2*(w-jaw[4])+3,1,ink)
 }
 function eyes(){
  for(const z of sides){
   const u=z*gap
   bar(u-2,30,5,1,tint(s,rose,.64));bar(u-1,31,3,1,tint(s,rose,.42))
   bar(u+z,30,1,1,rose);bar(u+z*3,29,1,1,hi)
   if(face===1){
    bar(u-1,26,3,1,ink);bar(u-2,27,5,1,ink);bar(u-2,28,1,1,ink);bar(u+2,28,1,1,ink)
   }else{
    const top=face===2?26:24
    bar(u-2,top+1,5,4-(top-24),ink);bar(u-1,29,3,1,dark(e,.74))
    bar(u-1,top,4,2,ink);bar(u+z*3,top,1,1,ink)
    if(face!==2){
     bar(u-1,26,3,3,dark(e,.45));bar(u-1,27,3,2,e)
     bar(u-1,25,2,2,'#fffefa');bar(u+1,28,1,1,light(e,.8))
    }else bar(u-1,28,3,1,e)
    if(face===3)stroke(u-2,21+z,u+2,21-z,m)
   }
  }
  if(kind===1||kind===2){
   bar(0,30,1,1,'#9d5264');for(const z of sides){bar(z,31,1,1,'#803f53');bar(z*2,30,1,1,'#803f53')}
  }else if(face===1){bar(-1,30,3,2,'#853453');bar(0,31,1,1,rose)}
  else if(face===2)bar(-1,31,3,1,'#9d5264')
  else{bar(-1,31,3,1,'#8a4151');bar(2,30,1,1,'#8a4151');bar(-2,30,1,1,'#8a4151')}
  if(shape===3)for(const z of sides)for(const [u,v] of [[4,30],[6,31],[8,29]])bar(z*u,v,1,1,'#bd7057')
 }
 function bangs(){
  const ridge=[[22,22,21,20,21,22,21,20,18,20,22,24,26],[18,18,17,18,19,20,20,19,18,19,21,24,26],[23,23,23,22,23,22,22,22,21,22,23,24,26]][fringe]||[]
  for(let u=-side;u<=side;u++){
   const j=Math.abs(u),height=10+Math.round(10*(1-Math.sqrt(1-(u/(side+.1))**2)))
   const end=j>=w-1?24+Math.max(0,3-Math.abs(j-w-1))*2:ridge[Math.min(12,Math.abs(u+2))]||20
   bar(u,height,1,end-height+1,m)
   bar(u,height+1,1,end-height-2,h)
   if(j<w-2&&end>20)bar(u,end-1,1,1,dark(h,.18))
   if(j===w+1)bar(u,22,1,4,l)
   if(j===w||j===w+1)bar(u,27,1,2,m)
  }
  bar(-9,16,4,2,l);bar(-6,15,4,1,l);bar(-4,16,1,1,cream);bar(4,16,3,1,l);bar(8,18,2,1,l)
  half(-1,4,19,2,1,light(h,.17))
  if(kind===3){
   for(let j=-2;j<=2;j++){
    const v=16+Math.abs(j)
    orb(j*4,v,3,3,m);orb(j*4,v-1,3,3,h);bar(j*4-1,v-3,2,1,l)
   }
  }
 }
 function jewelry(){
  for(const z of sides){
   const u=z*gap
   if(accessory===1||accessory===5&&z===1){
    const line=dark(t,.58)
    bar(u-3,23,7,1,line);bar(u-3,30,7,1,line)
    bar(u-4,24,1,6,line);bar(u+4,24,1,6,line)
    bar(u-3,24,2,1,cream);bar(u+3,29,1,1,t);bar(-1,25,3,1,line)
   }
   if(accessory===2){bar(z*w,29,1,4,gold);bead(z*w,33,1,1,t);bar(z*w,32,1,1,cream)}
  }
  if(accessory===3){bar(-8,34,17,3,dark(t));bar(-7,34,15,2,t);bar(-6,36,4,7,t);bar(-6,41,4,1,cream)}
  if(accessory===4){
   stroke(6,34+dy,-7,41,ink,box);stroke(7,34+dy,-6,41,gold,box)
   box(-11,40,9,7,ink);box(-10,41,7,5,'#ae5d40');box(-10,41,7,2,'#e39559');box(-7,43,2,2,gold)
  }
 }
 function cap(){
  if(hat===3&&kind===0)ears(false)
  if(hat===1||hat===4){
   const a=hat===1?12:9
   bead(-1,13,a,5,c);orb(-4,12,a-5,3,lit);orb(-1,13,a-3,3,c)
   bar(-a,14,a*2,2,dark(c));bar(-a,15,2*a,1,t)
   const brim=hat===4?14:12
   bar(-brim-1,16,brim*2+1,2,ink);bar(-brim,16,brim*2-1,1,shade)
   bead(6,14,1,1,gold);glint(6,13,cream)
  }
  if(hat===2)for(let z=-2;z<=2;z++){const v=12+z*z;bead(z*5,v,2,2,z%2?t:cream);bar(z*5,v,1,2,gold)}
  if(hat===5){
   for(const z of sides){bead(-7+z*4,14,3,3,t);bar(-8+z*4,12,2,1,light(t))}
   bar(-8,12,3,5,gold);bar(-8,12,2,1,cream)
  }
 }
 const layers=[back,boots,suit,head,eyes,bangs,jewelry,cap]
 if(only<0)for(const draw of layers)draw()
 else layers[only]?.()
}
export function avatar(canvas,p){
 canvas.width=70;canvas.height=62
 const c=canvas.getContext('2d')
 const r=(x,y,w,h,v)=>{c.fillStyle=v;c.fillRect(Math.round(x),Math.round(y),w,h)}
 for(let j=-4;j<=4;j++){let n=22-2*Math.abs(j);r(35-n,52+j,2*n,1,'#07112977')}
 puppet(r,35,52,p)
}
