import {closeJourneyTooltip} from './journey-tooltip.mjs';
import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export const JOURNEY_ORB_CSS=`
.journey-orbs{--jo-line:#93a7df52;--jo-ink:#f6f3ff;--jo-muted:#c0cce6;--jo-gold:#ffdda0;--tisya-control-fill:#1d2b4a;--tisya-panel-border:var(--jo-line);--tisya-accent:var(--jo-gold);--tisya-tooltip-fill:#101a32fb;--jo-type:var(--tisya-global-font,TisyaReading),serif;isolation:isolate;container-type:inline-size;position:relative;min-width:0;border:1px solid #98afdc99;border-radius:14px 5px;background:radial-gradient(ellipse at 88% 60%,#44538755,transparent 68%),linear-gradient(123deg,#182748,#0e1934 65%,#21325a);color:var(--jo-ink);box-shadow:inset 0 0 0 3px #111b3355,0 6px 18px #0003;color-scheme:dark}
.journey-orbs *{box-sizing:border-box}
.tisya-journey-scene{display:grid;gap:4px;padding:6px 4px 10px;text-align:left}
.tisya-journey-scene time{color:var(--jo-muted);font:14px/1.5 var(--jo-type)}
.tisya-journey-scene strong{color:var(--jo-gold);font:500 clamp(18px,5cqi,24px)/1.45 var(--jo-type);letter-spacing:.06em}

.journey-orbs :is(.tisya-journey-orb,.tisya-journey-satellites,.tisya-journey-more)[hidden]{display:none!important}
.journey-orbs::before{content:"";pointer-events:none;position:absolute;z-index:-1;inset:0;border-radius:inherit;background:var(--jo-dial,none) right -9cqi bottom -13cqi/50% auto no-repeat;opacity:.14}
.tisya-journey-top{display:flex;align-items:center;gap:clamp(6px,2cqi,16px);min-width:0;padding:13px 4%;min-height:clamp(86px,19cqi,144px);position:relative;background:linear-gradient(95deg,#101936f5,#10193688 32%,transparent 70%),var(--jo-sky,none) center 47%/cover no-repeat;border-radius:13px 4px 0 0;border-bottom:1px solid #c7d3f17d;box-shadow:inset 0 -8px 15px #13214550}
.tisya-journey-top::before{content:"";flex:none;width:clamp(39px,13cqi,84px);aspect-ratio:1;background:var(--jo-emblem,none) center/contain no-repeat}
.tisya-journey-heading{min-width:0;max-width:min(64%,100% - clamp(39px,13cqi,84px) - 66px);display:grid;gap:3px;text-align:left;text-shadow:0 1px 5px #000,0 0 11px #000}
.tisya-journey-heading :is(strong,small){display:-webkit-box;overflow:hidden;overflow-wrap:anywhere;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.tisya-journey-heading strong{font:500 clamp(20px,5.8cqi,31px)/1.22 var(--tisya-title-font,var(--jo-type));letter-spacing:.1em;color:#fff7e7}
.tisya-journey-heading small{font:clamp(12px,3.4cqi,16px)/1.46 var(--jo-type);color:#f4f6ff}
.journey-orbs .tisya-journey-fold{position:absolute;top:0;right:0;margin:0;padding:4px 10px 9px 14px;min-height:44px;border:none;border-radius:0 4px 0 16px;background:linear-gradient(#0c1737ce 20%,#0e1b3700);font:14px/1.3 var(--jo-type);cursor:pointer;color:#fff6e4;text-shadow:0 1px 3px #010916}
.tisya-journey-fold::after{content:"";display:inline-block;margin-left:6px;width:.43em;height:.43em;transform:rotate(45deg);border-left:1.3px solid;border-top:1.3px solid}
.tisya-journey-tabs,.tisya-journey-satellites{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);position:relative;padding:0 1%;background:linear-gradient(#080f244f,#35467159);border-bottom:1px solid var(--jo-line)}
.journey-orbs .tisya-journey-orb,.journey-orbs .tisya-journey-more{display:flex;position:relative;flex-direction:column;align-items:center;justify-content:flex-end;min-width:0;min-height:clamp(86px,26cqi,112px);gap:6px;margin:0;padding:0 0 11px;cursor:pointer;appearance:none;background:none;border:0;border-radius:0;box-shadow:none;color:#e2e9fc;font:clamp(13px,4.2cqi,18px)/1.25 var(--jo-type);letter-spacing:.04em;touch-action:manipulation}
.tisya-journey-orb:nth-child(2n),.tisya-journey-more{--jo-shift:6px}
.tisya-journey-string{position:absolute;top:0;display:grid;justify-items:center;transform-origin:50% 0;pointer-events:none}
.tisya-journey-string::before{content:"";display:block;width:1px;height:calc(clamp(9px,3.6cqi,18px) + var(--jo-shift,0px));background:linear-gradient(#879fc6,#ffe7ba)}
.tisya-journey-jewel{display:grid;place-items:center;position:relative;isolation:isolate;width:clamp(30px,9.6cqi,42px);aspect-ratio:1;border-radius:50%;color:#e8eeff;border:1px solid #c3ceea9e;background:radial-gradient(ellipse at 30% 12%,#eff1ff63,transparent 34%),radial-gradient(ellipse at 53% 85%,#637bc6,#2b3a65 65%,#1c284d);box-shadow:0 3px 7px #02051594,inset 0 0 4px #dcdcff5c,inset 0 -2px 2px #0b123ab0}
.tisya-journey-jewel::before{content:"";position:absolute;top:-2.5px;width:4px;height:4px;background:#ffedca;transform:rotate(45deg)}
.tisya-journey-jewel :is(svg,img){width:64%;height:64%;object-fit:cover;border-radius:50%}
.tisya-journey-jewel svg{fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.55}
.journey-orbs :is(.tisya-journey-orb[aria-current=true],.tisya-journey-more[data-current=true][aria-expanded=false]){color:var(--jo-gold);text-shadow:0 0 10px #fbd49a55;background:linear-gradient(transparent,#e7af6320)}
.journey-orbs :is([aria-current=true],.tisya-journey-more[data-current=true][aria-expanded=false]) .tisya-journey-jewel{color:#fff1c5;border-color:#ffe7b6;box-shadow:0 0 0 2px #222940,0 0 0 3px #ffd69c96,0 0 15px #ffdc8a88,inset 0 0 8px #ffda88a3;background:radial-gradient(ellipse at 28% 12%,#fff2dbad,transparent 37%),radial-gradient(ellipse at 56% 82%,#9579a6,#3c4673 62%,#343357)}
.tisya-journey-orb[aria-current=true]::after{content:"";position:absolute;bottom:-5px;width:9px;height:10px;clip-path:polygon(50% 0,65% 35%,100% 50%,65% 65%,50% 100%,35% 65%,0 50%,35% 35%);background:#ffe0a3;z-index:1}
.journey-orbs :is(.tisya-journey-orb,.tisya-journey-more,.tisya-journey-fold):focus-visible{outline:2px solid #ffe2a8;outline-offset:-3px}
.tisya-journey-satellites{background:#46578552}
.tisya-journey-satellites .tisya-journey-orb{min-height:76px;font-size:clamp(12px,3.4cqi,16px);padding-bottom:9px}
.tisya-journey-satellites .tisya-journey-string::before{height:10px}
.tisya-journey-satellites .tisya-journey-jewel{width:32px}
@keyframes tisya-journey-arrive{0%{transform:translateY(-13px) rotate(-14deg);opacity:0}30%{transform:translateY(1px) rotate(9deg);opacity:1}56%{transform:rotate(-5deg)}81%{transform:rotate(2deg)}100%{transform:rotate(0)}}
@keyframes tisya-journey-turn{0%{transform:rotate(0)}19%{transform:rotate(14deg)}46%{transform:rotate(-8deg)}74%{transform:rotate(4deg)}100%{transform:rotate(0)}}
@media(prefers-reduced-motion:no-preference){
.tisya-journey-string{animation:tisya-journey-arrive .9s ease-out calc(.18s + var(--jo-i,0)*45ms) both}
.tisya-journey-orb[aria-current=true] .tisya-journey-jewel{animation:tisya-journey-turn .72s ease-out;transform-origin:50% -30%}
.tisya-journey-more[aria-expanded=true] svg{transform:rotate(180deg)}
}
[data-motion=false] .journey-orbs .tisya-journey-string,[data-motion=false] .journey-orbs .tisya-journey-jewel,:host([data-paused=true]) .journey-orbs .tisya-journey-string,:host([data-paused=true]) .journey-orbs .tisya-journey-jewel{animation:none}
@container (max-width:282px){
 .tisya-journey-tabs{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr))}
 .tisya-journey-satellites{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
 .tisya-journey-heading{max-width:calc(100% - 96px)}
 .tisya-journey-top::before{width:30px}
}
.tisya-journey-panel{position:relative;min-width:0;padding:clamp(10px,3.5cqi,21px);font:15px/1.65 var(--jo-type);overflow-wrap:anywhere}
.tisya-journey-panel .tisya-journey-empty{margin:0;text-align:center;font-size:14px}
.tisya-journey-panel .tisya-journey-status{--js-line:var(--jo-line);--js-accent:var(--jo-gold);gap:0}
.tisya-journey-panel .tisya-journey-status .js-section{padding:13px 0;border:none;background:transparent;border-radius:0}
.tisya-journey-panel .js-section+.js-section{border-top:1px solid var(--jo-line)}
.tisya-journey-panel .tisya-journey-status .js-section>h3{font:15px/1.4 var(--jo-type);color:var(--jo-gold);margin-bottom:4px}
.tisya-journey-panel .tisya-journey-status [data-portrait] .js-fields{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center}
.tisya-journey-panel .tisya-journey-status .js-field{padding:0;background:none}
.tisya-journey-panel .tisya-journey-status .js-label{font-size:12px;color:var(--jo-muted)}
.tisya-journey-panel .tisya-journey-status .js-value{font-size:17px}
.tisya-journey-panel .tisya-journey-status .js-section[data-portrait]{padding-left:68px;min-height:78px}
.tisya-journey-portrait{position:absolute;left:2px;top:50%;translate:0 -50%;width:52px;height:52px;border-radius:50%;border:1px solid #c5bda6;background:var(--jo-emblem) center/80% no-repeat #101f40;object-fit:cover;object-position:50% 17%}
.tisya-journey-panel .tisya-extension-fields{display:grid;gap:10px;margin:0}
.tisya-journey-panel .tisya-extension-field .tisya-audience-link{display:flex;align-items:center;gap:12px;margin:0;padding:11px 9px;width:100%;border:0;border-bottom:1px solid var(--jo-line);border-radius:0;min-height:56px;background:transparent;color:var(--jo-gold);font:17px/1.4 var(--jo-type);text-align:left}
.tisya-journey-panel .tisya-audience-link::after{content:"›";margin-left:auto;color:#fce3b1;font-size:24px}
.tisya-journey-panel .tisya-audience-link::before{content:"";width:40px;height:36px;background:var(--jo-emblem) center/contain no-repeat}
.tisya-journey-panel [data-field=forum] .tisya-audience-link::before{background-image:var(--jo-feather)}
.tisya-journey-panel [data-field=danmaku] .tisya-audience-link::before{background-image:var(--jo-comet)}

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
.tisya-journey-positive{color:#9adaff}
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
.tisya-journey-tooltip{position:fixed;z-index:2147483600;width:max-content;max-width:min(430px,calc(100vw - 24px));max-height:min(48dvh,420px);overflow:auto;overscroll-behavior:contain;padding:12px 14px;border:1px solid var(--jo-gold,#d8c18a);border-radius:13px 4px 13px 4px;background:var(--tisya-tooltip-fill,#111d37fc);color:var(--jo-ink,#f0e7cf);box-shadow:0 16px 42px #000b,inset 0 0 20px #d8c18a0b;font:12px/1.75 var(--tisya-global-font,serif);white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:auto}
.tisya-journey-tooltip[data-side=top]{box-shadow:0 -12px 38px #000a,inset 0 0 20px #d8c18a0b}
@container (max-width:520px){.tisya-journey-details{padding:0 10px}.tisya-journey-row{grid-template-columns:minmax(0,1fr)}.tisya-journey-field-grid{grid-template-columns:1fr}.tisya-journey-timeline-item{grid-template-columns:1fr;gap:4px}}
@media(max-width:520px){.tisya-journey-tooltip{max-width:calc(100vw - 24px);max-height:52dvh}}
`;
export function createJourneyOrbRegistry(){
 const rows=new Map();return {register(id,definition){check(/^[a-z][a-z0-9_-]*$/u.test(id),'JOURNEY_ORB_ID','功能球 ID 无效');check(!rows.has(id),'REGISTRY_DUPLICATE','功能球 ID 重复');check(typeof definition.title==='string'&&definition.title&&typeof definition.mount==='function','JOURNEY_ORB_MOUNT','功能球缺少标题或挂载函数');rows.set(id,{...definition});return this;},get:id=>rows.get(id)??null,has:id=>rows.has(id),list:()=>[...rows.values()].map(value=>({...value}))};
}
const glyphs={
 world:'M15 3a9 9 0 1 0 6 13A8 8 0 0 1 15 3ZM18 4v7m-3.5-3.5h7',
 journey:'M12 2l2.3 7.7L22 12l-7.7 2.3L12 22l-2.3-7.7L2 12l7.7-2.3ZM5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
 characters:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21c0-9.5 14-9.5 14 0',
 relations:'M13 9a6 6 0 1 0 0 6M11 15a6 6 0 1 0 0-6',
 extensions:'M3 4h5q4 0 4 3 0-3 4-3h5v14h-5q-3 0-4 2-1-2-4-2H3ZM12 7v13',
 timeline:'M5 3h14M5 21h14M7 3c0 7 4 6 5 9 1-3 5-2 5-9M7 21c0-7 4-6 5-9 1 3 5 2 5 9',
 offstage:'M3 4h18v16h-4Q13 8 12 4 11 8 7 20H3ZM3 14Q11 12 12 4q1 8 9 10',
 memory:'M4 18C4 7 11 4 21 3 20 12 14 19 4 18ZM2 22 16 8m-7 7 6-1',
 mailbox:'M3 5h18v14H3ZM3 6l9 7 9-7',
 more:'m5 10 7 6 7-6M7 6l5 4 5-4'
};
export function mountJourneyOrbs(document,root,{registry,getCover=()=>({}),ariaLabel='旅程功能',onError=()=>{},onFold,art={}}={}){
 check(registry&&root,'JOURNEY_ORB_RUNTIME','旅程球缺少注册表或挂载点');
 const make=(tag,part)=>{
  const node=document.createElement(tag);
  if(part)node.className='tisya-journey-'+part;
  return node;
 };
 const style=make('style'),shell=make('section'),top=make('div','top'),heading=make('div','heading');
 const tabs=make('div','tabs'),second=make('div','satellites'),panel=make('div','panel');
 style.textContent=JOURNEY_ORB_CSS;
 shell.className='journey-orbs';
 for(const [key,url] of Object.entries(art))shell.style.setProperty('--jo-'+key,'url("'+url+'")');
 for(const [group,label] of [[tabs,ariaLabel],[second,'更多旅程功能']]){
  group.setAttribute('role','group');
  group.setAttribute('aria-label',label);
 }
 const buttons=new Map();
 let alive=true,generation=0,active='',controller=null,disposeCurrent=null;
 function jewel(id,title,cover,order){
  const orb=make('button',id==='more'?'more':'orb'),string=make('span','string'),ball=make('span','jewel');
  orb.type='button';orb.setAttribute('aria-label',title);orb.title=title;
  string.setAttribute('aria-hidden','true');string.style.setProperty('--jo-i',String(order));
  if(cover){
   const image=make('img');image.src=cover;image.alt='';ball.append(image);
  }else{
   const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
   svg.setAttribute('viewBox','0 0 24 24');path.setAttribute('d',glyphs[id]??glyphs.journey);
   svg.append(path);ball.append(svg);
  }
  const label=make('span');label.textContent=title;string.append(ball);orb.append(string,label);
  return orb;
 }
 const more=jewel('more','更多',null,5);
 more.hidden=true;
 const secondary=id=>buttons.get(id)?.parentElement===second;
 function expand(value){
  second.hidden=!value;
  more.setAttribute('aria-expanded',String(value));
  more.dataset.current=String(!!secondary(active));
  const label=more.lastElementChild;
  label.textContent=!value&&secondary(active)?({timeline:'时间线',offstage:'场外'}[active]??buttons.get(active).title.slice(0,2)):'更多';
  more.setAttribute('aria-label',!value&&secondary(active)?'更多，当前为'+buttons.get(active).title:'更多');
 }
 expand(false);
 more.onclick=()=>expand(second.hidden);
 second.onkeydown=event=>{if(event.key==='Escape'){event.stopPropagation();expand(false);more.focus();}};
 tabs.append(more);top.append(heading);
 if(onFold){
  const fold=make('button','fold');fold.type='button';fold.textContent='收起';fold.onclick=onFold;top.append(fold);
 }
 shell.append(top,tabs,second,panel);root.append(style,shell);
 function setCover(){
  const cover=getCover()??{},strong=make('strong');
  strong.textContent=cover.title||'旅程手记';strong.title=strong.textContent;heading.replaceChildren(strong);
  if(cover.kicker){const place=make('small');place.textContent=cover.kicker;place.title=place.textContent;heading.append(place);}
 }
 function clear(){
  delete panel.dataset.issue;controller?.abort();disposeCurrent?.();disposeCurrent=null;closeJourneyTooltip(document);panel.replaceChildren();
 }
 function select(id,showMore=secondary(id)){
  active=id;
  for(const [key,orb] of buttons)orb.setAttribute('aria-current',String(key===id));
  expand(showMore);
 }
 async function open(id,{keepMore=false}={}){
  const definition=registry.get(id);check(definition,'JOURNEY_ORB_MISSING','功能球不存在');
  if(!alive||buttons.get(id)?.hidden)return false;
  const my=++generation;
  if(definition.canOpen){
   try{if(!await definition.canOpen())return false;}
   catch(error){if(my===generation)onError(error);return false;}
  }
  if(my!==generation||!alive)return false;
  clear();controller=new AbortController();select(id,keepMore?!second.hidden:secondary(id));
  try{
   const dispose=await definition.mount({document,root:panel,signal:controller.signal,onError});
   if(my!==generation||!alive){if(typeof dispose==='function')dispose();return false;}
   disposeCurrent=typeof dispose==='function'?dispose:null;
   return true;
  }catch(error){
   if(my===generation&&alive){
    panel.dataset.issue='JOURNEY_PANEL_LOAD';
    const note=make('p','empty');note.textContent='旅程暂未读到，点选星坠重试。';panel.replaceChildren(note);
    onError(error);
   }
   return false;
  }
 }
 function register({id,title,cover=null,onToggle=()=>{}}){
  const primary=['world','journey','characters','relations','extensions'].includes(id);
  const orb=jewel(id,title,cover,primary?tabs.childElementCount-1:second.childElementCount);
  orb.dataset.orb=id;orb.id='tisya-journey-'+id+'-toggle';orb.setAttribute('aria-current','false');
  orb.onclick=()=>{onToggle(true);return open(id);};
  if(primary)tabs.insertBefore(orb,more);
  else {second.append(orb);more.hidden=false;}
  buttons.set(id,orb);
  return {button:orb};
 }
 function setExpanded(id,value){
  const definition=registry.get(id);if(!definition)return;
  definition.onToggle?.(value);
  if(value)return open(id);
  if(active===id){generation++;clear();select('');}
 }
 setCover();
 return {register,open,setExpanded,refreshCover:setCover,
  refresh:()=>active?open(active,{keepMore:true}):Promise.resolve(true),
  capture:()=>({active,more:!second.hidden}),
  restore(state){
   if(!state?.active)return;
   const ready=state.active===active?Promise.resolve(true):open(state.active),my=generation;
   return ready.then(ok=>{if(ok&&my===generation&&state.more!==undefined)expand(state.more);return ok;});
  },
  dispose(){alive=false;generation++;clear();style.remove();shell.remove();}
 };
}
