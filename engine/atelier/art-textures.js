import {token,finishId} from './tokens.mjs'
import {names} from './design.mjs'
import {mediaKey} from '../media-roles.mjs'
function scaled(source,w,h){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d')
 c.imageSmoothingEnabled=false
 c.drawImage(source,0,0,w,h)
 return canvas
}
function frame(image,kind){
 const actor=kind==='sprite'
 if(actor||kind==='object'){
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  canvas.width=96;canvas.height=142
  const f=Math.min((actor?48:84)/image.width,(actor?62:100)/image.height)
  const w=Math.max(1,Math.round(image.width*f)),h=Math.max(1,Math.round(image.height*f))
  g.imageSmoothingEnabled=false;g.drawImage(image,48-Math.floor(w/2),108-h,w,h)
  return canvas
 }
 if(kind==='floor'){
  const tile=scaled(image,64,32),g=tile.getContext('2d')
  g.globalCompositeOperation='destination-in';g.beginPath()
  g.moveTo(32,0);g.lineTo(64,16);g.lineTo(32,32);g.lineTo(0,16);g.closePath();g.fill()
  return tile
 }
 if(kind==='wall')return scaled(image,32,42)
 const ratio=Math.min(1,1280/image.width,900/image.height)
 return scaled(image,Math.ceil(image.width*ratio),Math.ceil(image.height*ratio))
}
export function textures(get,media,schedule,live,dressed){
 const cache=new Map()
 function read(target,kind){
  const ref=get().media?.[mediaKey(target,kind)]
  if(!media||!ref||ref.kind!=='image'||!/^tisya-media:\/\/sha256-[0-9a-f]{64}$/.test(ref.locator))return
  const key=kind+'/'+ref.locator
  if(cache.has(key))return cache.get(key)
  if(cache.size>=160)return
  cache.set(key,null)
  Promise.resolve().then(()=>media.load(ref.locator)).then(async url=>{
   if(!live()||!url?.startsWith('blob:'))return
   const image=document.createElement('img')
   image.src=url;await image.decode()
   if(!live()||!cache.has(key))return
   cache.set(key,frame(image,kind));schedule()
  }).catch(()=>{})
 }
 function lookup(kind,what){
  if(kind==='object'&&what.k==='guest'){
   const i=names.indexOf(what.slot),paper=i>=0&&dressed(get().team[i],i)
   if(paper)return paper.frame
  }
  if(kind==='avatar'){
   const paper=dressed(get().team[what],what)
   if(paper)return paper.image
  }
  if(!get().media)return
  if(kind==='object'){
   const i=what.k==='guest'?names.indexOf(what.slot):-1
   if(i>=0){
    const sprite=read('actor:'+i,'sprite')
    if(sprite)return sprite
   }
   what=what.k
  }
  if(kind==='avatar')return read('actor:'+what,'avatar')
  const id=['wall','sky'].includes(kind)?finishId(kind,what||'默认'):token(kind,what)?.id
  if(id)return read(kind+':'+id,kind)
 }
 return {lookup,clear:()=>cache.clear()}
}
