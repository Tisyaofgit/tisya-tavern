import {layout} from './kokoro-layout.mjs';
import {problem} from './synthesis-net.mjs';

export const bank=layout.names;
export const model='kokoro-zh-1.1-k2-int8';
const format='tisya.audition/1';
export function normalizeMix(input){
 const {a,b,mix,speed}=input??{};
 if(!bank.includes(a)||!bank.includes(b)||!Number.isFinite(mix)||mix<0||mix>1||
    !Number.isFinite(speed)||speed<.8||speed>1.25)throw problem('MEDIA_RECIPE');
 return {a,b,mix,speed};
}
export function recipe(name,input){
 const label=String(name??'').trim().slice(0,24);
 if(!label||/[\u0000-\u001f]|lat_(?:sk|tk)_|Bearer\s+/iu.test(label))throw problem('MEDIA_RECIPE');
 return {format,model,name:label,...normalizeMix(input)};
}
export async function importRecipe(file){
 try{
  if(!file?.size||file.size>4096)throw Error();
  const p=JSON.parse(await file.text());
  if(p.format!==format||p.model!==model||typeof p.name!=='string'||p.name.length>24)throw Error();
  return recipe(p.name,p);
 }catch{throw problem('MEDIA_RECIPE');}
}
