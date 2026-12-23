import {palette} from './rules.mjs'
const ink='#151931',cream='#fff1c1',wood='#935442',red='#cb5949',gold='#f8b652'
const ctx=canvas=>{let c=canvas.getContext('2d');c.imageSmoothingEnabled=false
 return [(x,y,w,h,b)=>{c.fillStyle=b;c.fillRect(x|0,y|0,w|0,h|0)},c]}
export function doll(box,x,y,o={},frame=0){
 let {hair='#ede2bb',coat='#428897',cut=0,hat=1,skin='#ffd7ad',image}=o
 if(image){box.img(image,x-9,y-21,20,22);return}
 let r=(a,b,w,h,c)=>box(a+x,b+y,w,h,c)
 let m=frame%2
 r(-5,-1,11,2,'#19152877')
 for(let i of [-4,1])r(i,-4,3,4-m,ink)
 y-=m
 r(-6,-16,13,9,ink);r(-4,-18,9,5,ink);r(-5,-17,11,8,hair);r(-3,-18,7,4,hair)
 if(cut===1){r(-7,-13,3,10,ink);r(-6,-14,3,10,hair);r(4,-11,2,6,hair)}
 if(cut===2){r(-8,-16,4,5,ink);r(-7,-17,3,5,hair);r(5,-17,3,5,hair);r(6,-13,2,2,red)}
 r(-5,-7,11,5,ink);r(-4,-7,9,4,coat);r(-3,-8,7,2,red);r(0,-6,1,3,gold);r(-6,-6,2,2,coat);r(5,-6,2,2,coat)
 if(o.dress===1){r(-5,-5,11,3,coat);r(-5,-2,11,1,gold)}if(o.dress===2){r(-3,-7,6,5,'#f6dfb0');r(-2,-6,4,1,wood)}
 r(-3,-13,8,5,skin);r(-2,-8,5,1,skin);r(-2,-12,1,2,ink);r(3,-12,1,2,ink);r(3,-11,1,1,o.eye||'#ac3748');r(-2,-11,1,1,o.eye||'#ac3748');r(-3,-10,2,1,'#e79377')
 r(-3,-14,3,2,hair);r(0,-14,2,1,hair);r(-5,-16,3,1,'#ffffff69')
 if(hat===1){r(-6,-18,12,2,ink);r(-4,-20,8,3,coat);r(-5,-18,10,2,coat);r(-5,-16,11,1,gold);r(4,-19,2,2,cream);r(5,-21,1,2,red)}
 if(hat===2){for(let i of [-5,4]){r(i,-19,2,3,gold);r(i-1,-20,1,2,cream)}}
 if(hat===3){r(-6,-17,3,8,red);r(5,-17,2,7,red);r(-5,-18,10,1,gold);r(-7,-16,2,3,gold)}
}
export function portrait(canvas,o){canvas.width=26;canvas.height=26;let [r,c]=ctx(canvas);r.img=(...args)=>c.drawImage(...args);doll(r,12,24,o)}
function star(r,x,y,b){r(x-1,y,3,1,b);r(x,y-2,1,5,b);r(x,y,1,1,cream)}
export function furniture(r,x,y,k){
 let b=(a,v,w,h,c)=>r(x+a,y+v,w,h,c)
 if(k==='bench'||k==='desk'){b(-8,-6,16,3,wood);b(-9,-6,18,1,gold);b(-7,-3,2,4,ink);b(5,-3,2,4,ink)
 if(k==='desk'){b(-6,-9,5,3,ink);b(-5,-9,4,2,'#88aaaa');b(0,-8,6,2,cream)}}
 if(k==='books'){b(-6,-16,12,16,ink);for(let j=0;j<3;j++){for(let a=0;a<5;a++)b(a*2-5,-15+j*5,1,4,[cream,red,'#669e90',gold][(j+a)%4]);b(-6,-11+j*5,12,1,wood)}}
 if(k==='oven'){b(-5,-9,10,9,ink);b(-4,-4,7,3,red);b(-2,-5,3,4,gold);b(2,-16,2,8,ink);b(-7,-10,14,2,wood)}
 if(k==='bell'){b(-7,-15,2,15,ink);b(-7,-16,14,2,ink);b(0,-14,1,4,wood);b(-3,-11,7,5,gold);b(-4,-7,9,2,'#ee8842');b(-1,-5,3,2,wood);b(-2,-10,2,3,cream)}
 if(k==='light'||k==='lamp'){b(-2,-3,6,3,wood);b(0,-11,2,8,ink);b(-3,-14,8,7,red);b(-2,-13,6,5,gold);b(-1,-12,4,3,cream);if(k==='light')star(b,0,-17,cream)}
 if(k==='song'){b(-6,-5,13,5,wood);b(1,-12,2,8,ink);for(let j=0;j<7;j++)b(-j,-11-j/2,2,3+j,gold);b(-7,-15,2,11,wood)}
}
export function scene(canvas,p,s,rules,hero,art={},frame=0){
 let [r,c]=ctx(canvas);r.img=(...a)=>c.drawImage(...a)
 let [,,,accent,,sky,low,light]=palette(rules)
 let seed=77,rand=n=>((seed=seed*16807%2147483647)%n)
 const fade=(a,b,t)=>'#'+[1,3,5].map(i=>Math.floor(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('')
 for(let j=0;j<74;j+=2)r(0,j,276,2,j<50?fade(sky,low,j/50):fade(low,light,(j-50)/24))
 for(let j=0;j<86;j++){let x=rand(276),y=rand(46);if(j%9)r(x,y,1,1,j%3?cream:'#b8c7f2');else star(r,x,y,j%4===frame%4?cream:'#ecc79aaa')}
 for(let j=0;j<17;j++)r(66-j*2,9+j,2,1,j<6?cream:'#f7c5ab66')
 for(let j=0;j<24;j++){let x=rand(270),y=30+rand(34);r(x-15,y,30,2,'#ffe0aa42');r(x-6,y-2,12,2,'#ffd7b332');r(x-24,y+3,20,1,'#ffefd344')}
 for(let j=-13;j<=13;j++){let u=Math.round(Math.sqrt(169-j*j));r(219-u,22+j,u*2,1,j>7?'#ffce91':cream)}
 r(203,28,27,2,'#f4b597');r(209,31,32,1,'#fed29c');r(199,32,9,1,cream)
 for(let j=0;j<2;j++)for(let x=0;x<276;x+=2){let h=14+Math.sin(x*.078+j)*5+Math.sin(x*.17)*3-j*9;r(x,77-h,2,h+3,j?'#44416a':'#54426690')}
 for(let j=0;j<39;j++){let x=rand(274),y=45+rand(25);r(x,y,9,34,'#313458');r(x+3,y-3,2,4,'#313458');r(x+2,y+3,2,2,j%3?gold:low);r(x+5,y+6,1,1,cream)}
 r(0,78,276,52,'#233859');for(let i=0;i<156;i++)r(rand(276),80+rand(50),2+rand(15),1,['#475577','#806283','#41617a','#132848'][rand(4)])
 for(let i=0;i<3;i++){let x=29+94*i;r(x,92,5,28,ink);r(x+25,92,5,29,ink);r(x-14,116,64,1,'#b8725744')}
 r(0,99,276,13,'#713f43');r(0,102,276,5,'#a55e47');r(0,110,276,4,ink)
 for(let i=0;i<80;i++)r(rand(276),100+rand(12),rand(10),1,'#ebad7255')
 const room=s?s.rooms:[{type:'hall',items:['bench','bell'],level:2},{type:'shop',items:['desk','lamp'],level:1},{type:'tea',items:['oven','books'],level:1}]
 for(const [i,t] of room.entries()){
  const x=6+i*90
  if(!t){r(x+32,86,2,14,ink);r(x+21,80,25,11,'#573442');r(x+22,81,23,8,'#b26f4f');r(x+30,85,7,1,cream);r(x+33,82,1,7,cream);continue}
  let a=rules.sites[t.type],roof=a.roof
  const y=68-(t.level-1)*4
  r(x+2,y-2,80,104-y,ink);r(x+5,y,74,99-y,wood);r(x+7,y,70,99-y,'#bd7652')
  for(let k=0;k<3;k++){
   let u=x+10+22*k;r(u,y+3,18,21,wood);r(u+1,y+4,16,18,'#f19c4e');r(u+3,y+6,12,15,'#ffda82');r(u+8,y+3,2,19,wood);r(u,y+11,18,2,wood);r(u-1,y+21,20,2,ink)
  }
  r(x+4,y,76,4,'#543145aa');r(x+5,96,74,3,'#eea358')
  for(const d of [4,76]){r(x+d,y,4,100-y,ink);r(x+d+1,y,1,100-y,wood);r(x+d-1,y+6,6,7,red);r(x+d,y+7,4,5,gold);r(x+d+1,y+13,2,2,red)}
  if(a.shape==='chimney'){r(x+55,y-27,8,20,ink);r(x+54,y-29,10,4,wood);for(let j=0;j<4;j++)r(x+56+j*2,y-35-j*4-frame%3,4+j,3,'#ffcfaf85')}
  for(let j=0;j<7;j++){let w=29+j*2;r(x+42-w,y-15+j*2,2*w,3,ink);r(x+43-w,y-15+j*2,2*w-2,2,roof);for(let k=0;k<2*w-4;k+=6)r(x+43-w+k,y-15+j*2,1,2,'#ffffff38')}
  r(x,y,84,2,ink);r(x+1,y-1,82,1,gold)
  if(a.shape!=='chimney'){
   for(let j=0;j<12;j++){r(x+42-j,y-26+j,1+2*j,2,ink);r(x+42-j,y-26+j,1,1,accent);r(x+42+j,y-26+j,1,1,accent)}
   r(x+33,y-15,19,13,ink);r(x+35,y-16,15,12,wood);r(x+37,y-15,11,10,gold);r(x+38,y-14,9,8,cream)
   if(a.shape==='clock'){r(x+42,y-14,1,5,ink);r(x+42,y-10,4,1,ink);r(x+42,y-32,1,7,gold);star(r,x+42,y-32,cream)}
   else{r(x+42,y-15,1,11,wood);r(x+37,y-10,11,1,wood)}
  }
  if(art[t.type])r.img(art[t.type],x+2,y-32,80,32)
  t.items.forEach((k,j)=>{if(art[k])r.img(art[k],x+9+j*46,78,20,22);else furniture(r,x+19+j*46,98,k)})
  const visitors=s?s.town.people.map((u,j)=>u.at===i?j:-1).filter(j=>j>=0):[i]
  visitors.forEach((z,j)=>doll(r,x+34+j*17,99,{coat:['#466982','#944e43','#4a8467'][z],hair:['#382538','#ffd488','#a05434'][z],hat:z,cut:2-z},(z+frame)%4===1?1:0))
  for(let j=0;j<t.level;j++)star(r,x+9+6*j,y-6,gold)
 }
 const px=s?.battle?.status==='fighting'?96:80
 doll(r,px,108,hero,frame%4===2?1:0)
 if(s?.battle?.status==='fighting')doll(r,166,108,{hair:wood,hat:2,coat:red})
 for(let j=0;j<4;j++){let x=j*90+2;r(x,87,3,26,ink);r(x-1,84,5,7,gold);r(x,85,3,5,cream);r(x-1,82,5,2,ink)}
 for(let j=0;j<98;j++)r(rand(276),115+rand(13),rand(5)+1,1,j%2?'#ffb05d88':'#8399c8aa')
}
