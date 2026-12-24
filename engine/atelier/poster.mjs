import {avatar} from './sprite.mjs'
import {toCast,themes,layouts,basic,names} from './design.mjs'
import {draw} from './paint.mjs'
import {current} from './atlas.mjs'
export function poster(a,cast,art){
 const c=document.createElement('canvas'),g=c.getContext('2d')
 const spec=a.plan||basic
 const map=current(a),pal=['#172941','#3b2337','#35212c','#172940','#161931','#462d2c'][spec.theme],gold='#ffd287',mint='#91e4d6'
 c.width=1180;c.height=1160;g.imageSmoothingEnabled=false
 const rect=(x,y,w,h,f)=>{g.fillStyle=f;g.fillRect(x,y,w,h)}
 const text=(x,y,str,size,clr,max=1000,bold=500)=>{g.font=bold+' '+size+'px system-ui,sans-serif';g.fillStyle=clr;g.fillText(str||'',x,y,max)}
 rect(0,0,c.width,c.height,pal)
 text(44,60,'缇 斯 亚   /   旅 程     0 7',19,mint,500,700)
 text(40,126,map.title,53,gold,700,700)
 text(864,120,themes[spec.theme]+'    ·    '+layouts[spec.layout]+'    /    '+map.w+' × '+map.h,22,'#fee5d0',280)
 let v=document.createElement('canvas');draw(v,map,{art,cast:toCast(cast).colors,clean:true})
 g.save();g.beginPath();g.rect(42,166,1096,568);g.clip();g.drawImage(v,42,61,1096,774);g.restore()
 text(42,793,'同 行 人',25,gold,230,700);text(187,793,'◇    '+a.maps.w.title+'   /   '+spec.landmark,20,mint,830)
 for(let [j,p] of cast.entries()){
  const x=42+j*278
  rect(x,827,262,289,'#ffffff10');rect(x,827,262,3,[gold,mint,'#ea9b97','#c3b0fb'][j])
  const card=document.createElement('canvas');avatar(card,p.look);g.drawImage(art?.('avatar',j)||card,x+26,835,210,186)
  g.textAlign='center';text(x+131,1050,p.values.name,29,'#fff5dc',237,700)
  text(x+131,1090,p.visible.includes('public_identity')?p.values.public_identity:'',21,mint,240)
 }
 const b=document.createElement('a');b.href=c.toDataURL();b.download='Tisya-Atelier.png';b.click()
}
