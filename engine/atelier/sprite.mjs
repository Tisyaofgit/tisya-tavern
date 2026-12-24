const ink='#252138',white='#fff2dd',rose='#e98277',brass='#ffc761'
function shade(v,d){return '#'+[1,3,5].map(n=>Math.min(255,Math.max(0,parseInt(v.slice(n,n+2),16)+d)).toString(16).padStart(2,'0')).join('')}
export function puppet(r,x,y,p,only=-1){
 let layer=0
 let {cut,face,accessory,hat,dress,hair:h,skin:s,eye,coat:c,trim:t}=p
 const m=shade(h,-31),l=shade(h,32),i=shade(c,-36),u=shade(c,32),a=shade(s,-30)
 const box=(b,d,w,f,k)=>{if(only===-1||only===layer)r(x+b,y+d-44,w,f,k)}
 const oval=(b,d,w,f,k)=>{for(let q=-f;q<=f;q++){let z=Math.floor(w*Math.sqrt(1-q*q/(f+.25)**2));box(b-z,d+q,2*z+1,1,k)}}
 const edge=(b,d,w,f,k)=>{oval(b,d,w+1,f+1,ink);oval(b,d,w,f,k)}
 const line=(b,d,v,n,k)=>{const count=Math.max(Math.abs(v-b),Math.abs(n-d));for(let j=0;j<=count;j++)box(Math.round(b+(v-b)*j/count),Math.round(d+(n-d)*j/count),1,1,k)}
 for(const z of [-1,1]){
 layer=0
  if(cut===1||cut===5&&z===-1||cut===3&&z===1){edge(z*8,23,5,12,m);box(z*9-1,20,2,10,h)}
  if(cut===2){edge(z*10,10,5,5,h);box(z*10-3,7,4,1,l);box(z*10-4,12,7,2,m)}
  if(cut===4)for(let j=0;j<3;j++)edge(z*10,16+j*4,4,4,j%2?h:m)
  if(cut===5)for(let j=0;j<4;j++)edge(z*(10+j%2),21+4*j,3-j%2,2,j%2?h:m)
 layer=1
  box(4*z-2,34,5,10,ink);box(4*z-1,35,3,5,a);box(4*z-1,40,3,2,i);box(4*z-2,42,5,1,t)
 }
 layer=2
 for(let j=0;j<15;j++){
  const w=6+Math.floor(j/4)+(dress===3?4:0)
  box(-w,25+j,w*2+1,1,ink);if(j!==14)box(1-w,25+j,w*2-1,1,j>11?i:c)
 }
 for(const z of [-1,1]){
  edge(8*z,30,dress===4?4:2,5,c);box(z*8-2,32,5,2,t);box(8*z-1,34,3,2,s)
  box(z*5-1,29,1,7,i);box(z*6-1,28,1,4,u)
 }
 if([1,4,5].includes(dress)){
  for(let j=0;j<9;j++){const w=7+Math.floor(j/2);box(-w,32+j,2*w+1,1,ink);box(1-w,32+j,2*w-1,1,j===7?t:j===8?i:c);box(4,32+j,2,1,i)}
  if(dress===4){line(-4,26,3,32,t);line(4,26,-3,32,t);box(-7,32,15,3,t);box(2,31,4,4,brass)}
  else if(dress===5){box(-1,25,2,15,i);for(let j=30;j<39;j+=3)box(1,j,2,1,t)}
  else{box(-7,30,14,3,t);box(-5,33,2,6,u)}
 }else if(dress===2){box(-5,26,3,8,t);box(3,26,3,8,t);box(-4,30,9,6,i);box(-2,32,5,2,c);box(-1,37,2,3,ink)}
 else{line(-6,26,0,31,white);line(0,31,6,26,white);box(-1,30,3,5,t);box(-2,28,5,2,t)}
 layer=6
 if(accessory===3){box(-8,25,17,3,t);box(-6,26,4,9,t);box(-6,33,4,1,white)}
 if(accessory===4){line(6,25,-7,35,ink);line(7,25,-6,35,brass);box(-10,33,9,7,ink);box(-9,34,7,5,'#ac6241');box(-6,35,2,2,brass)}
 layer=0;edge(0,15,12,11,m);oval(0,13,12,9,h);layer=3;edge(0,19,10,7,s);box(-6,23,13,2,s)
 for(let z of [-1,1]){
 layer=3
  box(10*z-1,17,3,5,a);layer=5;box(9*z-1,14,3,6,m)
 layer=4
  box(7*z-1,22,3,1,rose)
  const b=z*5-2
  box(b,17,5,1,ink)
  if(face!==1){box(b,18,4,4,ink);box(b+1,18,2,3,eye);box(b+1,18,1,1,'#ffffff');if(face===2){box(b,17,5,2,s);box(b,19,5,1,ink)}}
  else{box(b,17,5,1,s);box(b,20,5,1,ink);box(b+1,19,3,1,ink)}
  if(face===3)line(b,15+z,b+4,15-z,ink)
 layer=6
  if(accessory===1||accessory===5&&z===1){const a=b-2;box(a,17,1,5,ink);box(a+8,17,1,5,ink);box(a+1,16,7,1,ink);box(a+1,22,7,1,ink);box(a+6,17,1,2,white);box(-1,18,3,1,ink)}
  if(accessory===2){box(z*11,21,1,5,brass);box(z*11-1,25,3,2,t)}
 }
 layer=4
 box(-1,23,3,1,face===1?rose:ink)
 layer=5
 for(let b=-10;b<=10;b++){
  const end=(p.fringe===1?9:p.fringe===2?15:13)+Math.floor(Math.abs(b)*.25)+[1,0,3,0,1][(b+12)%5]-(b>1&&b<6?2:0)
  if(end>=11){box(b,11,1,end-10,h);box(b,end,1,1,m)}
 }
 box(-8,10,5,2,l);box(-2,9,3,2,l);box(7,12,2,1,l)
 layer=7
 if(hat===1||hat===4){edge(0,7,hat===1?12:9,5,c);box(-11,8,22,2,t);box(-14,10,hat===4?29:24,2,ink);box(-13,10,hat===4?27:22,1,u);box(6,6,3,3,brass);box(-8,4,6,1,u)}
 if(hat===3)for(let z of [-1,1])for(let j=0;j<9;j++){box(z*10-j/2,j+1,j+2,1,ink);box(z*10-j/2+1,j+2,j,1,j>4?t:h)}
 if(hat===2)for(let z=-2;z<=2;z++){edge(z*5,7+z*z,2,2,z%2?t:white);box(z*5,7+z*z,1,2,brass)}
 if(hat===5){for(let z of [-1,1])edge(-7+z*4,7,3,3,t);box(-8,5,3,5,brass)}
}
export function avatar(canvas,p){
 canvas.width=70;canvas.height=62
 let c=canvas.getContext('2d')
 const r=(x,y,w,h,v)=>{c.fillStyle=v;c.fillRect(Math.round(x),Math.round(y),w,h)}
 for(let j=-4;j<=4;j++){let n=22-2*Math.abs(j);r(35-n,52+j,2*n,1,'#07112977')}
 puppet(r,35,52,p)
}
