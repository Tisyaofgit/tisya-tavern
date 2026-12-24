import {hexColor,normalizeLayers,readPart} from './pixel-core.mjs'
import {building,facade} from './facade.mjs'
import {looks,colorName,setLook} from './design.mjs'
export {building}
export const actorFields=['cut',null,'dress',null,'face','fringe','accessory','hat','weapon','forelock','back']
const t=k=>looks[k].slice(2)
const actorSections=[
 ['后发',...t('cut'),'无'],['鞋靴','短靴','长靴','无'],['衣装',...t('dress'),'无'],['脸型','软圆脸','小尖脸','无','糯米脸','雀斑脸'],
 ['五官',...t('face'),'无'],['刘海','碎发','短刘海','长刘海','无'],['饰品',...t('accessory')],['头饰',...t('hat')],
 ['手持','无','短剑','木杖','折伞'],
 ['前发','无','鬓边短绺','长侧发','双鬓卷','斜分发束'],['背持','无','远行背囊','背剑','箭筒','折翼']
]
const fields={0:'hair',2:'coat',3:'skin',4:'eye'}
const faceSlots=[0,1,3,4]
export function actorSpec(look={}){
 const spec={look,kind:'actor',order:[10,0,1,2,3,4,5,9,6,7,8],title:'角色画室',w:56,h:56,start:0,sections:actorSections}
 spec.create=(raw={})=>{
  const base=facade()
  base.parts=actorFields.map(k=>k?look[k]||0:0)
  base.parts[3]=faceSlots[look.cheeks]??0
  const ink=[look.hair,look.coat,look.coat,look.skin,look.eye,look.hair,look.trim,[2,3,5].includes(look.hat)?look.trim:look.coat,'#a8cdd7',look.hair,'#a45636']
  for(const [i,color] of ink.entries())if(hexColor(color)){
   base.colors[i]=color;base.labels[i]=colorName(color)
  }
  return normalizeLayers(raw,spec,base)
 }
 return spec
}
// The ordinary appearance form remains authoritative for shared options.
// A pending outfit is never written into the actor's underlying appearance.
export function actorBase(p){
 const spec=actorSpec(p.look),f=spec.create(p.pixel),native=spec.create()
 if(p.pixel){
  if(!f.custom[3]&&p.pixel.original?.cheeks!==p.look.cheeks)f.parts[3]=native.parts[3]
  for(const [k,key] of Object.entries(fields)){
   if(!f.custom[k]&&hexColor(p.look[key])&&p.pixel.original?.[key]!==p.look[key]){
    f.colors[k]=native.colors[k];f.labels[k]=native.labels[k]
   }
  }
  actorFields.forEach((k,i)=>{
   if(looks[k]&&!f.custom[i]&&p.pixel.original?.[k]!==p.look[k])f.parts[i]=native.parts[i]
  })
 }
 return f
}
export function saveActorArt(p,f){
 const source=actorBase(p)
 if(!f.custom[3]&&source.parts[3]!==f.parts[3]&&faceSlots.includes(f.parts[3])&&!p.locked?.includes('look:cheeks'))setLook(p,'cheeks',faceSlots.indexOf(f.parts[3]))
 for(const [i,k] of Object.entries(fields)){
  if(!f.custom[i]&&source.colors[i]!==f.colors[i]&&!p.locked?.includes('look:'+k)&&!p.locked?.includes(looks[k][1]||'habitual_attire'))setLook(p,k,f.colors[i])
 }
 actorFields.forEach((k,i)=>{
  if(looks[k]&&!f.custom[i]&&source.parts[i]!==f.parts[i]&&f.parts[i]<looks[k].length-2&&!p.locked?.includes('look:'+k)&&!p.locked?.includes(looks[k][1]))setLook(p,k,f.parts[i])
 })
 p.pixel={...f,original:{...p.look}}
}
export function flatSpec(tile=false,key=''){
 const spec={kind:tile?'tile':'prop',w:tile?64:72,h:tile?32:88,start:0,title:tile?'地块画室':'物件画室',
  sections:[[tile?'地面':'主体',tile?'原铺面':'原物件','无'],['纹理','无','斜纹','星点'],['装饰','无'],['高光','无']]}
 spec.create=(raw={})=>{
  const base=facade();base.parts=[0,0,0,0]
  return {...normalizeLayers(raw,spec,base),source:key}
 }
 return spec
}
export {loadoutItems as wearableOptions,wornIds} from './loadout.mjs'
export function costume(p,ids,book){
 const f=actorBase(p)
 const override=(layer,variant,color)=>{
  f.pixels[layer]={};delete f.custom[layer];f.parts[layer]=variant
  if(color)f.colors[layer]=color
 }
 for(const id of ids){
  const binding=book?.bindings?.[id]
  const part=binding&&book.parts?.find(r=>r.id===binding)
  if(part){
   try{
    const clean=readPart(part,actorSpec(p.look))
    override(clean.layer,0,clean.primary);f.custom[clean.layer]=clean
    continue
   }catch{}
  }
  if(id==='actor:pack')override(10,1,'#9c5839')
  if(id==='actor:harbor_coat')override(2,3,'#99454a')
  if(id==='actor:harbor_sword')override(8,1,'#aadddf')
  if(id==='actor:cap')override(7,1,'#306a87')
  if(id==='actor:lens'){override(7,0);f.lens=true}
  if(id==='actor:charm'){override(6,0);f.charm=true}
 }
 return f
}
