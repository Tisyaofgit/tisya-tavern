import {builtinSpace} from './tag-space.mjs'
import {compileTagProjection} from './tag-system.mjs'

// Project one actor's explicitly shared fields in isolation. No preference,
// user offset, external character, book or account state participates here.
export function workshopTags(person){
 const values={}
 for(const k of ['character_tag_ids','persona_coordinates_json','coordinate_growth_json']){
  const text=person?.values?.[k]
  if(!person?.visible?.includes(k)||typeof text!=='string'||text.length>12000)continue
  try{
   const v=JSON.parse(text)
   if(k==='character_tag_ids'){
    if(Array.isArray(v))values[k]=v.filter(t=>typeof t==='string').slice(0,128)
   }else if(v&&typeof v==='object'&&!Array.isArray(v)){
    values[k]=Object.fromEntries(Object.entries(v).filter(([k,n])=>builtinSpace.resolvePole(k)&&Number.isFinite(n)))
   }
  }catch{/* Unreadable fields do not grant an unlock. */}
 }
 if(!Object.keys(values).length)return {tags:{},poles:{}}
 const projection=compileTagProjection({state:{tables:{T_CHAR_DOSSIER:{hero:{values}}}},activeCharacterIds:['hero'],tier:'coordinate_only'})
 return {tags:Object.fromEntries(projection.hits.filter(h=>h.source.subject==='hero').map(h=>[h.tag.id,1])),
  poles:Object.fromEntries(Object.entries(projection.characters[0]?.coordinates||{}).filter(([,n])=>Number.isFinite(n)))}
}
