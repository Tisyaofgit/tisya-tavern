function rgba(hex,opacity){const value=/^#([0-9a-f]{6})$/iu.exec(String(hex??''));if(!value)return null;const n=parseInt(value[1],16);return `rgba(${n>>16},${n>>8&255},${n&255},${Math.max(0,Math.min(1,Number(opacity)||0))})`;}
export function normalizeWorldTheme({night=false,background={}}={}){return {night:night===true,background:{color:/^#[0-9a-f]{6}$/iu.test(background.color??'')?background.color:'#03170f',opacity:Number.isFinite(background.opacity)?Math.max(0,Math.min(1,background.opacity)):.84}};}
export function applyWorldTheme(document,input){
 const theme=normalizeWorldTheme(input),root=document.documentElement;root.dataset.tisyaTheme=theme.night?'night':'day';root.style.colorScheme=theme.night?'dark':'light';root.style.setProperty('--tisya-surface-fill',rgba(theme.background.color,theme.background.opacity));root.style.setProperty('--tisya-theme-backdrop',theme.background.color);return theme;
}
