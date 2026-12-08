function channels(hex){const value=/^#([0-9a-f]{6})$/iu.exec(String(hex??''));if(!value)return null;const n=parseInt(value[1],16);return [n>>16,n>>8&255,n&255];}
function rgba(hex,opacity){const rgb=channels(hex);if(!rgb)return null;return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0,Math.min(1,Number(opacity)||0))})`;}
function mix(from,to,amount){const a=channels(from),b=channels(to);return '#'+a.map((value,index)=>Math.round(value+(b[index]-value)*amount).toString(16).padStart(2,'0')).join('');}
export function normalizeWorldTheme({night=false,background={}}={}){return {night:night===true,background:{color:/^#[0-9a-f]{6}$/iu.test(background.color??'')?background.color:'#03170f',opacity:Number.isFinite(background.opacity)?Math.max(0,Math.min(1,background.opacity)):.84}};}
export function applyWorldTheme(document,input){
 const theme=normalizeWorldTheme(input),root=document.documentElement,surface=theme.night?theme.background.color:mix(theme.background.color,'#f7f2e8',.86),palette=theme.night?{
  ink:'#f0e7cf',muted:'#aebcaf',accent:'#dcc48c',panel:'rgba(6,28,24,0.97)',control:'rgba(7,30,26,0.88)',tooltip:'rgba(9,42,35,0.98)',border:'rgba(201,172,112,0.38)',orb:'radial-gradient(circle at 35% 24%,#2d5949,#09251f 72%)',shadow:'0 1px 1px #001b17,0 0 2px #001b1780'
 }:{
  ink:'#23372f',muted:'#5d6c64',accent:'#72551f',panel:'rgba(250,247,238,0.97)',control:'rgba(255,253,247,0.82)',tooltip:'rgba(255,253,247,0.99)',border:'rgba(103,82,45,0.34)',orb:'radial-gradient(circle at 35% 24%,#fffdf7,#ddd3bd 72%)',shadow:'none'
 };
 root.dataset.tisyaTheme=theme.night?'night':'day';root.style.colorScheme=theme.night?'dark':'light';
 const variables={
  '--tisya-surface-fill':rgba(surface,theme.background.opacity),'--tisya-reading-fill':rgba(surface,theme.background.opacity),'--tisya-theme-backdrop':surface,
  '--tisya-ink':palette.ink,'--tisya-muted':palette.muted,'--tisya-accent':palette.accent,'--tisya-gold':palette.accent,
  '--tisya-panel-fill':palette.panel,'--tisya-control-fill':palette.control,'--tisya-tooltip-fill':palette.tooltip,
  '--tisya-panel-border':palette.border,'--tisya-orb-fill':palette.orb,'--tisya-reading-text-shadow':palette.shadow
 };
 for(const [key,value]of Object.entries(variables))root.style.setProperty(key,value);
 root.style.backgroundColor=surface;if(document.body)document.body.style.backgroundColor=surface;
 return theme;
}
