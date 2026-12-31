import {fail,immutableValue,own} from './common.mjs';
import {isThemeToken} from './global-theme.mjs';

// Imported books have a narrower contract than an installed appearance pack.
// No selectors, font sources or executable expressions reach the document.
const invalid=()=>fail('BOOK_SKIN','请按日间或夜间填写已有主题色项，颜色使用六位十六进制值。');
function entries(value){
 if(!value||Object.getPrototypeOf(value)!==Object.prototype||!Object.keys(value).length)invalid();
 return Object.entries(value);
}
export function compileBookSkin(declarations){
 let skin=null;
 for(const {kind,data} of declarations){
  if(kind!=='skin')continue;
  skin??={day:{},night:{}};
  for(const [period,palette] of entries(data)){
   if(!own(skin,period))invalid();
   const colors=skin[period];
   for(const [key,raw] of entries(palette)){
    if(!isThemeToken(key)||typeof raw!=='string'||!/^#[0-9a-f]{6}$/i.test(raw))invalid();
    const color=raw.toLowerCase();
    if(own(colors,key)&&colors[key]!==color)
     fail('BOOK_CONFLICT','已选世界书在同一时段给同一主题色项指定了不同颜色。');
    colors[key]=color;
   }
  }
 }
 return immutableValue(skin,'BOOK_SKIN');
}
