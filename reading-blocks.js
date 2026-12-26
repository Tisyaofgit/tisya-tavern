// The scene is shared. Only individual reading blocks carry tinted ink.
const storyLayout=String.raw`
.page>.story-region>.story{border:none!important;background:none!important;box-shadow:none!important;padding:0!important;overflow:visible}
.page>.story-region>.story::before,.page>.story-region>.story::after{content:none!important}
.page>.story-region{padding-inline:clamp(6px,2vw,18px)}
`;
const sharedStyles=String.raw`
.tisya-reader{position:relative;isolation:isolate}
.tisya-reader-scene{position:absolute;inset:-6px;z-index:-1;pointer-events:none;overflow:hidden;border-radius:16px}
.tisya-reader-scene[hidden]{display:none}
.tisya-reader:has(.tisya-reader-scene:not([hidden])) .tisya-reader-panel{padding:clamp(6px,2vw,18px);background:none!important}
:is(.tisya-reader-body,.story){position:relative;--paper-rgb:var(--tisya-prose-color,7,37,37);--foil:var(--tisya-prose-gold,#f3e5b9);--glint:var(--tisya-prose-glint,#8cdacb);--keyline:color-mix(in srgb,var(--foil) 42%,transparent);--inkwash:linear-gradient(106deg,rgba(var(--paper-rgb),.82),rgba(var(--paper-rgb),.61) 78%,rgba(var(--paper-rgb),.45));color:#fff9e9}
:is(.tisya-reader-body,.story) .tisya-story-blocks{gap:clamp(16px,3vw,28px)}
:is(.tisya-reader-body,.story) :is(.reading-paragraph,.tisya-reader-paragraph,.tisya-body-prose,p){position:relative}
:is(.tisya-reader-body,.story) :is(.reading-paragraph,.tisya-reader-paragraph,.tisya-body-prose){margin-bottom:18px}
:is(.tisya-reader-body,.story) :is(.reading-paragraph,.tisya-reader-paragraph,.tisya-body-prose),
:is(.tisya-reader-body,.story)>[data-tisya-prose-root]>p{
 position:relative;padding:1em 1.2em;border:0;border-left:1px solid var(--keyline);
 border-radius:0 14px 14px 0;background:var(--inkwash);text-shadow:0 1px 3px #061624b0;
 box-shadow:inset 0 1px #ffffff0e,0 4px 18px #07142116}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-prose-root]>p:last-child,
:is(.tisya-reader-body,.story) .tisya-story-block :is(.tisya-dialogue-text,.tisya-inline-thought,.tisya-aside-content) p:last-child{margin-block-end:0!important}
:is(.tisya-reader-body,.story){--mist:var(--tisya-prose-color,21,57,61);--silver:#fff4df;--wash:linear-gradient(97deg,rgba(var(--paper-rgb),.8),rgba(var(--paper-rgb),.53) 85%,rgba(var(--paper-rgb),.29))}
:is(.tisya-reader-body,.story) .tisya-dialogue,:is(.tisya-reader-body,.story) .tisya-inline-thought{margin:0;padding:0;background:none;border:none;box-shadow:none;color:inherit;font:inherit}
:is(.tisya-reader-body,.story) .tisya-dialogue .tisya-dialogue-portrait{position:relative;inset:auto;width:auto;height:auto;min-height:0;transform:none;mask-image:none}
:is(.tisya-reader-body,.story) .tisya-dialogue .tisya-dialogue-portrait img{position:relative;inset:auto}
:is(.tisya-reader-body,.story) .tisya-inline-thought::before,:is(.tisya-reader-body,.story) .tisya-inline-thought::after,:is(.tisya-reader-body,.story) .tisya-thought-label::after{content:none}
:is(.tisya-reader-body,.story) .tisya-thought-label{font:inherit}
:is(.tisya-reader-body,.story) .tisya-dialogue-mood{padding:0;border:0}
:is(.tisya-reader-body,.story) .tisya-story-block :is(.tisya-dialogue-text,.tisya-aside-content,.tisya-inline-thought) p{margin:0;text-indent:0;font:inherit;color:inherit}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-aside=translation]{margin:0;padding:0;border:none;background:none;box-shadow:none;color:inherit;font:inherit}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-aside=translation] .tisya-aside-content{margin:0;padding:0;color:inherit;font:inherit}
:is(.tisya-reader-body,.story) .tisya-story-block:is([data-block=dialogue],[data-block=translation]) :is(p,[data-tisya-prose=dialogue]){font:inherit;color:inherit}
:is(.tisya-reader-body,.story) .tisya-story-block{position:relative;min-width:0;overflow-wrap:anywhere;isolation:isolate;text-shadow:0 1px 4px #0009}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-sb-content{position:relative}
:is(.tisya-reader-body,.story) .tisya-dialogue-initial,:is(.tisya-reader-body,.story) .tisya-dialogue-portrait:not(:has(img)){display:none}
:is(.tisya-reader-body,.story) .tisya-sb-media img{max-width:100%;max-height:68vh;object-fit:contain}
:is(.tisya-reader-body,.story) [data-block=body]{
 padding:.82em 1.38em .98em;border-radius:2px 16px 2px 14px;
 background:var(--wash);box-shadow:inset 0 1px #fff2,0 5px 16px #03091616}
:is(.tisya-reader-body,.story) [data-block=body]::before{
 content:'';position:absolute;inset:0 auto 0 0;width:9px;transform:translateX(-50%);
 background:radial-gradient(circle at 50% 1.76em,#fffce5 0 2px,#e8cb86 2px 3px,transparent 3.6px),
 linear-gradient(transparent,var(--foil) 28%,#f7db9c73 72%,transparent) center/1px 100% no-repeat;
 filter:drop-shadow(0 0 5px #ffda75)}
:is(.tisya-reader-body,.story) [data-block=body]::after{
 content:'';position:absolute;inset:auto 0 0 auto;width:min(55%,255px);height:65px;
 background:url("${new URL('./assets/reading/tide.svg',import.meta.url).href}") right bottom/contain no-repeat;opacity:.42;pointer-events:none;z-index:-1}
:is(.tisya-reader-body,.story) [data-block=body] p{text-indent:2em}
:is(.tisya-reader-body,.story) [data-block=body] [data-tisya-prose-root]>p:first-child:has(+ :is(ul,ol)),
:is(.tisya-reader-body,.story) [data-block=body][data-story-heading] [data-tisya-prose-root]>p{
 text-indent:0;text-wrap:balance;color:var(--foil)}
:is(.tisya-reader-body,.story) [data-block=body] [data-tisya-prose-root]>:is(ul,ol){
 padding-inline-start:1.65em;margin-block:.55em 0}
:is(.tisya-reader-body,.story) [data-block=body] [data-tisya-prose-root]>:is(ul,ol):first-child{margin-top:0}
:is(.tisya-reader-body,.story) [data-block=dialogue]{padding:.25em 0 .1em;color:#fff8e1}
:is(.tisya-reader-body,.story) .tisya-dialogue{display:block;position:relative;isolation:isolate;padding:0 6% 1.25em 5%;min-height:142px}
:is(.tisya-reader-body,.story) :is(.tisya-dialogue,.tisya-bilingual)::before{
 content:'';position:absolute;z-index:-2;inset:1.05em -1% 0 -1%;background:url("${new URL('./assets/dialogue/frame-879c88127dda.png',import.meta.url).href}") 100% 50%/104% 136.2% no-repeat;
 filter:drop-shadow(0 7px 10px #0002)}
:is(.tisya-reader-body,.story) :is(.tisya-dialogue,.tisya-bilingual)::after{
 content:'';position:absolute;z-index:-1;inset:1.07em 5% 0 0;
 background:linear-gradient(90deg,transparent,rgba(var(--paper-rgb),.65) 5%,transparent 53%);pointer-events:none}
:is(.tisya-reader-body,.story) .tisya-dialogue-heading{display:grid;grid-template-columns:auto 1fr;align-items:start;gap:0 1.05em;position:relative}
:is(.tisya-reader-body,.story) .tisya-dialogue-heading strong{
 position:relative;isolation:isolate;min-width:5.6em;max-width:8em;padding:.15em 1em .18em 1.15em;color:#fff2d4;
 font-size:1.18em;line-height:1.55;font-weight:500;letter-spacing:.17em;text-align:center}
:is(.tisya-reader-body,.story) .tisya-dialogue-heading strong::before{
 content:'';position:absolute;inset:0;z-index:-1;background:url("${new URL('./assets/dialogue/frame-f8471cac8587.png',import.meta.url).href}") center/106.3% 203.3% no-repeat;filter:drop-shadow(0 2px 5px #11192488)}
:is(.tisya-reader-body,.story) .tisya-reading-caption{display:flex;flex-direction:column;align-items:start;gap:.25em;margin-top:1.94em;color:#d8dae6;font-size:.79em;line-height:1.55}
:is(.tisya-reader-body,.story) .tisya-dialogue-mood,:is(.tisya-reader-body,.story) .tisya-thought-mood{font-size:.9rem;color:var(--glint);letter-spacing:.16em}
:is(.tisya-reader-body,.story) .tisya-dialogue-mood{display:flex;align-items:center;gap:.65em}
:is(.tisya-reader-body,.story) .tisya-dialogue-mood:after{content:'';width:4.4em;height:1px;background:linear-gradient(90deg,currentColor,transparent)}
:is(.tisya-reader-body,.story) .tisya-reading-action{letter-spacing:.075em;color:#e3dfd6}
:is(.tisya-reader-body,.story) .tisya-dialogue-main,:is(.tisya-reader-body,.story) .tisya-dialogue-text{display:block}
:is(.tisya-reader-body,.story) .tisya-dialogue-text{margin:.6em 0 0 .5em;line-height:1.85;font-size:1.04em;letter-spacing:.075em}
:is(.tisya-reader-body,.story) .tisya-dialogue:has(img){display:grid;grid-template-columns:min(25%,130px) 1fr;align-items:center;gap:1em;padding-left:1em}
:is(.tisya-reader-body,.story) .tisya-dialogue-portrait img{display:block;width:100%;height:auto;max-height:220px;object-fit:contain;object-position:50% var(--portrait-focus-y,20%)}
:is(.tisya-reader-body,.story) .tisya-dialogue[data-portrait-frame=framed] img{border:1px solid #e2d4b388;outline:1px solid #f6e9ce55;outline-offset:3px}
:is(.tisya-reader-body,.story) [data-block=heart]{padding:1.18em 1em 1.4em clamp(96px,19%,132px);margin-inline:2%;color:var(--silver);background:linear-gradient(93deg,transparent,rgba(var(--mist),.82) 14%,rgba(var(--paper-rgb),.75) 58%,transparent);border-radius:44% 16% 38% 18%/27% 55% 44% 65%}
:is(.tisya-reader-body,.story) [data-block=heart]::before{content:'心声';display:flex;align-items:flex-end;justify-content:center;color:var(--foil);font-size:.72em;line-height:1.3;letter-spacing:.26em;text-indent:.26em;position:absolute;left:-1%;top:50%;transform:translateY(-50%);width:21%;min-width:95px;height:min(94%,114px);background:url("${new URL('./assets/reading/moon.svg',import.meta.url).href}") top center/100% calc(100% - 1.52em) no-repeat;filter:drop-shadow(0 0 10px #fadaa652)}
:is(.tisya-reader-body,.story) [data-block=heart]::after{
 content:'';position:absolute;inset:0 3% 0 4%;border-block:1px solid #f6e5b7aa;border-radius:48% 39% 45% 49%/58% 41% 57% 44%;
 mask-image:linear-gradient(90deg,transparent 9%,#000 29%,#0005 69%,transparent);transform:rotate(-2deg);pointer-events:none}
:is(.tisya-reader-body,.story) .tisya-inline-thought{display:block;position:relative}
:is(.tisya-reader-body,.story) .tisya-thought-label{display:flex;align-items:center;gap:.83em;margin-bottom:.35em}
:is(.tisya-reader-body,.story) .tisya-thought-name{font-size:1em;letter-spacing:.18em;font-weight:500;color:var(--foil)}
:is(.tisya-reader-body,.story) .tisya-thought-mood{border-left:1px solid #cfbc9a80;padding-left:1em;line-height:1.15}
:is(.tisya-reader-body,.story) .tisya-inline-thought p{font-size:.97em;letter-spacing:.09em;text-shadow:0 1px 4px #121738,0 1px 12px #101837}
:is(.tisya-reader-body,.story) .tisya-bilingual{position:relative;isolation:isolate;min-width:0;margin:.25em 0 .1em}
:is(.tisya-reader-body,.story) .tisya-bilingual [data-block=dialogue]{padding:0}
:is(.tisya-reader-body,.story) .tisya-bilingual .tisya-dialogue{padding-bottom:.38em;min-height:0}
:is(.tisya-reader-body,.story) .tisya-bilingual .tisya-dialogue::before,:is(.tisya-reader-body,.story) .tisya-bilingual .tisya-dialogue::after{content:none}
:is(.tisya-reader-body,.story) [data-block=translation]{position:relative;margin:0 7% 0 calc(5% + .52em);padding:.64em 0 1.24em;
 font-size:.82em;letter-spacing:.07em;line-height:1.8;color:var(--silver)}
:is(.tisya-reader-body,.story) [data-block=translation]::before{
 content:'';position:absolute;top:0;left:.38em;height:1px;width:min(82%,19em);
 background:linear-gradient(90deg,transparent,var(--foil) 7%,var(--foil) 20%,transparent);opacity:.6}
:is(.tisya-reader-body,.story) [data-block=translation]::after{
 content:'';position:absolute;left:.66em;top:-.15em;width:5.7em;height:.36em;
 border-top:1px solid var(--foil);border-radius:50%;opacity:.6;
 mask-image:linear-gradient(90deg,transparent,#000 35%,transparent);transform:rotate(1.2deg)}
:is(.tisya-reader-body,.story) .tisya-aside-content{min-width:0}
@media(max-width:550px){
:is(.tisya-reader-body,.story) [data-block=translation]{margin-left:6%;font-size:.84em}}
@media(max-width:550px){
:is(.tisya-reader-body,.story) [data-block=body]{padding:.76em .94em .9em}
:is(.tisya-reader-body,.story) .tisya-dialogue{padding:0 6% 1.3em;min-height:0}
:is(.tisya-reader-body,.story) .tisya-dialogue-heading{gap:.66em}
:is(.tisya-reader-body,.story) .tisya-dialogue-heading strong{font-size:1.03em;min-width:4.7em;padding-inline:.8em}
:is(.tisya-reader-body,.story) .tisya-reading-caption{font-size:.86rem;margin-top:1.85em}
:is(.tisya-reader-body,.story) .tisya-dialogue-text{margin-left:0;font-size:1.01em}
:is(.tisya-reader-body,.story) .tisya-dialogue:has(img){padding-left:5%;grid-template-columns:21% minmax(0,1fr);gap:.4em}
:is(.tisya-reader-body,.story) .tisya-dialogue:has(img) .tisya-dialogue-main{display:contents}
:is(.tisya-reader-body,.story) .tisya-dialogue:has(img) .tisya-dialogue-text{grid-column:1/-1}
:is(.tisya-reader-body,.story) [data-block=heart]{margin:0;padding:1.15em .8em 1.45em 23%}
:is(.tisya-reader-body,.story) [data-block=heart]:before{min-width:0;width:24%;left:-2%;max-height:86px}
:is(.tisya-reader-body,.story) .tisya-dialogue-text p{text-wrap:balance}
}
[data-tisya-theme=day] :is(.tisya-reader-body,.story){ --ink:#49281e;--silver:#583123;--foil:#934322;--glint:#a0432c; --cast:#fff7e7;--paper-rgb:255,247,226;--line:#b16b385c; --wash:linear-gradient(104deg,#fffaf0ed,#fff2deda 66%,#ffebd3af); --edge:#b16934;--emboss:0 1px #fff9ed,0 0 12px #fff2d1,0 0 24px #ffead1; --lift:inset 0 1px 0 #fffefd,0 4px 17px #98411b20;color:var(--ink);text-shadow:none}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-story-blocks,[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-story-block,[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-inline-thought p,[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-dialogue{color:var(--ink);text-shadow:none}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-block=body]{box-shadow:var(--lift);border-radius:2px 15px 2px 10px}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-block=body]:before{
 background:radial-gradient(circle at 50% 1.76em,#fffde4 0 1.4px,#ba6535 2px 3.3px,transparent 4px),linear-gradient(transparent 1%,#bd5635 33%,#df974d 70%,transparent) center/1px 100% no-repeat;
 filter:drop-shadow(0 1px 4px #fffbdf)}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-block=body]:after{background-image:url("${new URL('./assets/reading/auspice.svg',import.meta.url).href}");opacity:.73}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) :is(.tisya-dialogue,.tisya-bilingual){
 --panel:polygon(0 14px,14px 0,calc(100% - 20px) 0,100% 20px,100% calc(100% - 20px),calc(100% - 20px) 100%,14px 100%,0 calc(100% - 14px))}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) :is(.tisya-dialogue,.tisya-bilingual):before{
 inset:1.05em 0 0;clip-path:var(--panel);filter:none;
 background:linear-gradient(115deg,#b65e2e,#fff0bb 17%,#b87437 41%,#ffebad 66%,#b65424 92%,#ffd98d)}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) :is(.tisya-dialogue,.tisya-bilingual):after{
 inset:calc(1.05em + 1.5px) 1.5px 1.5px;clip-path:var(--panel);
 background:url("${new URL('./assets/reading/auspice.svg',import.meta.url).href}") right bottom/min(47%,225px) auto no-repeat,
 linear-gradient(120deg,#fff4e0,#fffbf1 45%,#ffe4cb);
 outline:1px solid #bd672f52;outline-offset:-5px;opacity:.95}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-dialogue-heading strong{color:#fff6dc;text-shadow:0 1px 2px #763117}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-dialogue-heading strong:before,[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-dialogue-heading strong:after{
 content:'';position:absolute;z-index:-1;inset:0;
 clip-path:polygon(11px 0,calc(100% - 11px) 0,100% 50%,calc(100% - 11px) 100%,11px 100%,0 50%);
 background:linear-gradient(125deg,#a85d22,#ffdf91,#fff8ca,#c7843e);filter:none}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-dialogue-heading strong:after{
 inset:2px;background:linear-gradient(125deg,#96321f,#b95837 48%,#8c321e)}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-reading-action{color:#74442d}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-tisya-aside=translation] .tisya-aside-content{color:#70391e}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-block=heart]{
 background:linear-gradient(93deg,#fff6de24,#fff8e3ed 17%,#fff8e7e6 80%,#ffedce52)}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-block=heart]:before{background-image:url("${new URL('./assets/reading/risingsun.svg',import.meta.url).href}");filter:drop-shadow(0 0 6px #fffada)}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) [data-block=heart]:after{border-color:var(--edge)}
[data-tisya-theme=day] :is(.tisya-reader-body,.story) .tisya-thought-mood{border-color:#b16934aa}
[data-tisya-theme=day] .tisya-reader-actions .action .text::before{background:url("${new URL('./assets/reading/dawn-action.svg',import.meta.url).href}") center/100% 100% no-repeat;border:0;border-image:none;filter:drop-shadow(0 4px 5px #9e461c35)}
[data-tisya-theme=day] .tisya-reader-actions .action:is(.selected,[data-tui-press]) .text::before{filter:saturate(1.55) drop-shadow(0 0 7px #bc421b)}
[data-tisya-theme=day] .tisya-reader-actions .action :is(.text,.number,.tisya-action-type,.tisya-action-possibility,.tisya-action-possibility-label){color:#723419;text-shadow:0 1px 3px #fff8ed,0 0 12px #fff2d1}
[data-tisya-theme=day] .tisya-reader-actions .action .text{color:#482819}
[data-tisya-theme=day] .tisya-reader-actions .action .tisya-action-flare{mask-image:url("${new URL('./assets/reading/dawn-action.svg',import.meta.url).href}")}

`;
// Mirror the document theme at both message shadow boundaries.
export const readingStyles=storyLayout+sharedStyles.replaceAll('[data-tisya-theme=day]',':host([data-tisya-theme=day])');
export const readerStyles=sharedStyles.replaceAll(':is(.tisya-reader-body,.story)', '.tisya-reader .tisya-reader-body');
