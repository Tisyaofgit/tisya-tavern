// Reading surfaces follow the selected water palette without frame-by-frame flicker.
export function readingPalette(effects={}){
 const palette=effects.底图色调==='朝霞'?['61,32,41','#ffdfaa','#ffbb90']:
  effects.底图色调==='星空'?['19,26,56','#e6e4ff','#a5c7ff']:['7,37,37','#f3e5b9','#8cdacb'];
 return {'--tisya-prose-color':palette[0],'--tisya-prose-gold':palette[1],'--tisya-prose-glint':palette[2],
  ...waterPalette(effects)};
}
function waterPalette(effects){
 return effects.底图色调==='明潮'
  ? {'--tisya-surface-fill':'rgba(7,29,31,.80)','--tisya-paper-opacity':'.14'}
  : {'--tisya-surface-fill':'rgba(3,23,15,.84)','--tisya-paper-opacity':'.21'};
}
export function setReadingPalette(style,effects){for(const [key,value]of Object.entries(readingPalette(effects)))style.setProperty(key,value);}
