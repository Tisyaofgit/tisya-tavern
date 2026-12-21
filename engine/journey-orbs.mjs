import {closeJourneyTooltip} from './journey-tooltip.mjs';
import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export const JOURNEY_ORB_CSS=`
.journey-orbs{--jo-line:var(--tisya-panel-border,#c9ac7052);--jo-gold:var(--tisya-accent,#dcc48c);--jo-ink:var(--tisya-ink,#f0e7cf);--jo-muted:var(--tisya-muted,#aebcaf);display:grid;gap:12px;min-width:0;color:var(--jo-ink)}
.journey-orbs *{box-sizing:border-box}
.tisya-journey-top{position:relative;display:flex;justify-content:center;padding:16px 14px 13px;border:1px solid var(--jo-line);border-radius:20px 5px 20px 5px;overflow:hidden;background:radial-gradient(circle at 50% -20%,#d8c18a18,transparent 58%),var(--tisya-control-fill,#0a241e);box-shadow:inset 0 0 32px #d8c18a08}
.tisya-journey-top::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.32;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='92' height='92' viewBox='0 0 92 92'%3E%3Cg fill='none' stroke='%23d8c18a' stroke-opacity='.23' stroke-width='.7'%3E%3Cpath d='M46 10v12M46 70v12M10 46h12M70 46h12M21 21l8 8M63 63l8 8M71 21l-8 8M29 63l-8 8'/%3E%3Ccircle cx='46' cy='46' r='12'/%3E%3Ccircle cx='46' cy='46' r='2' fill='%23d8c18a' fill-opacity='.3'/%3E%3C/g%3E%3C/svg%3E");background-position:calc(100% - 12px) 8px;background-repeat:no-repeat}
.tisya-journey-heading{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;min-width:0;text-align:center}
.tisya-journey-heading small{display:block;color:var(--jo-muted);font:10px/1.5 system-ui,sans-serif;letter-spacing:.22em;text-transform:uppercase}
.tisya-journey-heading strong{display:block;margin-top:2px;font:400 22px/1.3 var(--tisya-title-font,serif);color:var(--jo-gold);text-shadow:0 0 18px #d8c18a30;letter-spacing:.06em}
.tisya-journey-cover{order:-1;width:88px;height:112px;margin-bottom:7px;object-fit:cover;object-position:top center;border:1px solid var(--jo-line);border-radius:15px 15px 5px 15px;background:var(--tisya-control-fill,#071f1a);box-shadow:0 8px 26px #0007,inset 0 0 12px #d8c18a12}
.tisya-journey-cover-placeholder{display:grid;place-items:center;color:var(--jo-muted);font-size:12px}
.tisya-journey-tabs{position:relative;display:flex;justify-content:flex-start;justify-content:safe center;gap:11px;overflow-x:auto;padding:14px 4px 9px;scrollbar-width:thin;border-bottom:1px solid var(--jo-line)}
.tisya-journey-orb[hidden]{display:none}
.tisya-journey-orb{position:relative;flex:none;display:grid;place-items:center;width:52px;height:52px;padding:0;border:1px solid var(--jo-line);border-radius:50%;background:radial-gradient(circle at 34% 22%,#d8c18a16,transparent 42%),var(--tisya-orb-fill,radial-gradient(circle at 35% 24%,#2d5949,#09251f 72%));color:var(--jo-gold);cursor:pointer;box-shadow:0 0 0 3px #061b16aa,0 5px 15px #0006,inset 0 0 14px #d8c18a0c;transition:border-color .18s,box-shadow .18s,transform .18s}
.tisya-journey-orb::before{content:"";position:absolute;left:50%;bottom:100%;width:1px;height:14px;background:linear-gradient(var(--jo-line),transparent);pointer-events:none}
.tisya-journey-orb::after{content:"";position:absolute;inset:4px;border:1px solid #d8c18a20;border-radius:50%;pointer-events:none}
.tisya-journey-orb:hover{transform:translateY(-2px);border-color:var(--jo-gold);box-shadow:0 0 0 3px #061b16aa,0 7px 20px #0007,0 0 18px #d8c18a18}
.tisya-journey-orb img{width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:top center}
.tisya-journey-orb span{max-width:48px;font:11px/1.2 var(--tisya-global-font,serif);text-align:center;text-shadow:0 0 10px #d8c18a24}
.tisya-journey-orb[aria-current=true]{border-color:var(--jo-gold);box-shadow:0 0 0 3px #061b16aa,0 0 0 5px #d8c18a2e,0 0 22px #d8c18a26,inset 0 0 14px #d8c18a1c}
.tisya-journey-orb:focus-visible{outline:2px solid var(--jo-gold);outline-offset:4px}
.tisya-journey-panel{min-width:0}
.tisya-journey-details{margin:10px 0;padding:0 13px;border:1px solid var(--jo-line);border-radius:16px 5px 16px 5px;background:linear-gradient(135deg,#d8c18a07,transparent 48%),var(--tisya-control-fill,#0b251f);box-shadow:0 8px 22px #0003,inset 0 0 24px #d8c18a04}
.tisya-journey-details>summary{min-height:47px;display:flex;align-items:center;gap:8px;cursor:pointer;color:var(--jo-gold);font:500 15px/1.5 var(--tisya-title-font,serif);letter-spacing:.035em}
.tisya-journey-details>summary::marker{color:var(--jo-gold)}
.tisya-journey-details>p:last-child,.tisya-journey-details>.tisya-journey-open:last-child{margin-bottom:12px}
.tisya-journey-details-body{padding:6px 0 10px}
.tisya-journey-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid #c9ac7026}
.tisya-journey-row:last-child{border-bottom:0}
.tisya-journey-row small{display:block;color:var(--jo-muted)}
.tisya-journey-avatar{width:38px;height:38px;border-radius:12px 12px 4px 12px;object-fit:cover;border:1px solid var(--jo-line)}
.tisya-journey-person{display:flex;align-items:center;gap:9px;min-width:0;margin-top:8px}
.tisya-journey-positive{color:#a8d8af}
.tisya-journey-negative{color:#e4a39a}
.tisya-journey-meter{display:flex;gap:8px;font:12px/1.4 system-ui,sans-serif;white-space:nowrap}
.tisya-journey-field-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(205px,100%),1fr));gap:9px;margin:8px 0 13px}
.tisya-journey-field{position:relative;display:grid;grid-template-columns:minmax(68px,.42fr) minmax(0,1fr);gap:10px;align-items:start;min-width:0;padding:11px 12px;border:1px solid var(--jo-line);border-radius:12px 4px 12px 4px;background:linear-gradient(120deg,#d8c18a08,transparent 65%),var(--tisya-control-fill,#102d25);color:inherit;text-align:left;font:inherit;cursor:help;box-shadow:inset 0 0 16px #0001;transition:border-color .16s,background .16s}
.tisya-journey-field small{display:block;color:var(--jo-muted);font:10px/1.5 system-ui,sans-serif;letter-spacing:.06em}
.tisya-journey-field strong{display:block;min-width:0;font:500 14px/1.6 var(--tisya-global-font,serif);overflow-wrap:anywhere}
.tisya-journey-field:hover,.tisya-journey-field:focus-visible,.tisya-journey-field.tisya-state-tip-open{border-color:var(--jo-gold);outline:none;background:linear-gradient(120deg,#d8c18a12,transparent 70%),var(--tisya-control-fill,#102d25)}
.tisya-journey-condition{border-left:3px solid var(--jo-gold)}
.tisya-journey-item{background:linear-gradient(120deg,#9dbda80d,transparent 68%),var(--tisya-control-fill,#102d25)}
.tisya-journey-item::after{content:"";position:absolute;right:7px;top:7px;width:5px;height:5px;border:1px solid var(--jo-gold);transform:rotate(45deg);opacity:.48;pointer-events:none}
.tisya-journey-currency{border-style:dashed}
.tisya-journey-inventory{margin:12px 0;padding-top:5px;border-top:1px solid var(--jo-line)}
.tisya-journey-inventory>.tisya-journey-section-title{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.tisya-journey-inventory>.tisya-journey-section-title::after{content:"INVENTORY";color:var(--jo-muted);font:9px/1.4 system-ui,sans-serif;letter-spacing:.18em}
.tisya-journey-timeline-item{display:grid;grid-template-columns:minmax(76px,auto) minmax(0,1fr);gap:14px;margin:9px 0;padding:12px;border:1px solid var(--jo-line);border-radius:12px 4px;background:var(--tisya-control-fill,#0d2821)}
.tisya-journey-timeline-item time{color:var(--jo-muted);font-size:12px}
.tisya-journey-empty{color:var(--jo-muted);padding:16px 0}
.tisya-journey-open{min-height:36px;padding:6px 11px;border:1px solid var(--jo-line);border-radius:9px 3px 9px 3px;background:#d8c18a08;color:var(--jo-gold);cursor:pointer;font:12px/1.4 var(--tisya-global-font,serif)}
.tisya-journey-open:hover{background:#d8c18a14}
.tisya-journey-section-title{margin:14px 0 5px;color:var(--jo-gold);font:400 16px/1.5 var(--tisya-title-font,serif);letter-spacing:.06em}
.tisya-journey-tooltip[hidden]{display:none!important}
.tisya-journey-tooltip{position:fixed;z-index:2147483600;width:max-content;max-width:min(430px,calc(100vw - 24px));max-height:min(48dvh,420px);overflow:auto;overscroll-behavior:contain;padding:12px 14px;border:1px solid var(--jo-gold,#d8c18a);border-radius:13px 4px 13px 4px;background:var(--tisya-tooltip-fill,#092a23f8);color:var(--jo-ink,#f0e7cf);box-shadow:0 16px 42px #000b,inset 0 0 20px #d8c18a0b;font:12px/1.75 var(--tisya-global-font,serif);white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto}
.tisya-journey-tooltip[data-side=top]{box-shadow:0 -12px 38px #000a,inset 0 0 20px #d8c18a0b}
@media(max-width:520px){.tisya-journey-top{padding:13px 10px 11px}.tisya-journey-heading strong{font-size:20px}.tisya-journey-cover{width:76px;height:98px}.tisya-journey-tabs{justify-content:flex-start;gap:9px}.tisya-journey-orb{width:47px;height:47px}.tisya-journey-orb span{font-size:10px}.tisya-journey-details{padding:0 10px}.tisya-journey-row{grid-template-columns:minmax(0,1fr)}.tisya-journey-field-grid{grid-template-columns:1fr}.tisya-journey-timeline-item{grid-template-columns:1fr;gap:4px}.tisya-journey-tooltip{max-width:calc(100vw - 24px);max-height:52dvh}}
`;
export function createJourneyOrbRegistry(){
 const rows=new Map();return {register(id,definition){check(/^[a-z][a-z0-9_-]*$/u.test(id),'JOURNEY_ORB_ID','功能球 ID 无效');check(!rows.has(id),'REGISTRY_DUPLICATE','功能球 ID 重复');check(typeof definition.title==='string'&&definition.title&&typeof definition.mount==='function','JOURNEY_ORB_MOUNT','功能球缺少标题或挂载函数');rows.set(id,{...definition});return this;},get:id=>rows.get(id)??null,has:id=>rows.has(id),list:()=>[...rows.values()].map(value=>({...value}))};
}
export function mountJourneyOrbs(document,root,{registry,getCover=()=>'',ariaLabel='旅程功能',onError=()=>{}}={}){
 check(registry&&root,'JOURNEY_ORB_RUNTIME','旅程球缺少注册表或挂载点');const style=document.createElement('style');style.textContent=JOURNEY_ORB_CSS;const shell=document.createElement('section');shell.className='journey-orbs';const top=document.createElement('div');top.className='tisya-journey-top';const heading=document.createElement('div');heading.className='tisya-journey-heading';const tabs=document.createElement('div');tabs.className='tisya-journey-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',ariaLabel);const panel=document.createElement('div');panel.className='tisya-journey-panel';top.append(heading);shell.append(tabs,top,panel);root.append(style,shell);let alive=true,generation=0,active='',controller=null,disposeCurrent=null;
 function setCover(){const cover=getCover()??{};heading.replaceChildren();const text=document.createElement('small');text.textContent=cover.kicker??'当前世界';const strong=document.createElement('strong');strong.textContent=cover.title??'旅程与人物';heading.append(text,strong);const image=document.createElement('img');image.className='tisya-journey-cover';image.src=cover.url??'';image.alt=cover.alt??cover.title??'角色卡图片';if(cover.url)heading.append(image);}
 async function open(id){const definition=registry.get(id);check(definition,'JOURNEY_ORB_MISSING','功能球不存在');const my=++generation;if(definition.canOpen){try{if(!await definition.canOpen())return false;}catch(error){if(my===generation)onError(error);return false;}}if(my!==generation||!alive)return false;controller?.abort();disposeCurrent?.();disposeCurrent=null;controller=new AbortController();closeJourneyTooltip(document);panel.replaceChildren();active=id;for(const orb of tabs.children)orb.setAttribute('aria-current',String(orb.dataset.orb===id));try{const dispose=await definition.mount({document,root:panel,signal:controller.signal,onError});if(my!==generation||!alive){if(typeof dispose==='function')dispose();return false;}disposeCurrent=dispose;return true;}catch(error){if(my===generation)onError(error);return false;}}
 function register({id,title,cover=null,onToggle=()=>{}}){const orb=document.createElement('button');orb.type='button';orb.className='tisya-journey-orb';orb.dataset.orb=id;orb.id='tisya-journey-'+id+'-toggle';orb.setAttribute('aria-label',title);orb.setAttribute('aria-current','false');orb.title=title;if(cover){const image=document.createElement('img');image.src=cover;image.alt='';orb.append(image);}else{const label=document.createElement('span');label.textContent=title;orb.append(label);}orb.onclick=()=>{onToggle(true);return open(id);};tabs.append(orb);return {button:orb};}
 function setExpanded(id,value){const definition=registry.get(id);if(!definition)return;definition.onToggle?.(value);if(value)return open(id);if(active===id){controller?.abort();disposeCurrent?.();disposeCurrent=null;closeJourneyTooltip(document);panel.replaceChildren();active='';for(const orb of tabs.children)orb.setAttribute('aria-current','false');}}
 setCover();return {register,open,setExpanded,refreshCover:setCover,setMotion(){},pause(){},refresh(){if(active){const id=active;active='';return open(id);}return Promise.resolve(true);},capture:()=>({active}),restore(state){if(state?.active)return open(state.active);},dispose(){alive=false;generation++;controller?.abort();disposeCurrent?.();closeJourneyTooltip(document);style.remove();shell.remove();}};
}
