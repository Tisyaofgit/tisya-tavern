export const worldPanelStyle=`
.tisya-world-drawer .tisya-world-panel[data-tab=status]>main{padding:0;background:var(--base);isolation:isolate}
.tisya-world-drawer .tisya-world-panel .tw-dock button[data-world-tab=status]{padding-inline:0;white-space:nowrap;font-size:clamp(12px,3.5cqw,15px)}

.tisya-world-drawer .tisya-world-panel[data-tab=atlas]>main{padding:0;background:var(--base);overflow:hidden;display:flex;flex-direction:column}
.tisya-world-panel .tw-atlas{flex:1;min-height:0}
.tisya-world-panel .tw-atlas-notice{padding:24px 20px;color:var(--jade)}
.tisya-world-panel .tw-bar .tw-atlas-action{justify-self:end}
.tisya-world-drawer .tisya-world-panel .tw-bar [hidden],.tisya-world-drawer .tisya-world-panel .tw-dock[hidden]{display:none!important}
/* The review shortcut floats above the drawer in both pet and edge mode.
   Leave the review dialog and its state alone while the panel owns the screen. */
body:has(.tisya-world-drawer>.tisya-world-panel:not([hidden])) .tisya-turn-review>.tisya-review-notice,
.tisya-world-drawer:has(>.tisya-world-panel:not([hidden])) .tisya-world-toggle{visibility:hidden;pointer-events:none}
.tisya-world-drawer .tisya-world-panel{
 --base:#001f19;--line:#655839;--edge:#375347;--gold:#ffd47b;--ivory:#fff5db;--jade:#d3dfc9;
 container-type:inline-size;width:min(960px,96vw);right:2vw;height:94dvh;top:3dvh;max-height:none;
 background:var(--base);clip-path:none;border:1px solid var(--line);color:var(--ivory);color-scheme:dark;
 font:16px/1.5 var(--tisya-global-font,"Noto Serif CJK SC","Songti SC",serif);text-shadow:none
}
:root[data-tisya-theme=day] .tisya-world-drawer .tisya-world-panel:not([data-tab=overview],[data-tab=chapters],[data-tab=atlas],[data-tab=workshop])>main:not(:has(>.tw-ext-index)){background:var(--tisya-panel-fill,#fffdf7);color:var(--wd-ink)}
:root[data-tisya-theme=day] .tisya-world-drawer .tisya-world-panel .tw-detail :is(.tisya-extra-control select,.tisya-extra-control option,.tw-actions button,.tisya-sources-panel option){background:var(--base);color:var(--ivory)}
.tisya-world-panel>main{min-height:0;flex:1;min-width:0;overscroll-behavior:contain;scrollbar-width:thin}
.tisya-world-panel>p{margin:0;padding-inline:16px;color:var(--gold);overflow-wrap:anywhere}
.tisya-world-panel>p:empty{display:none}
.tisya-world-panel:is([data-tab=extras],[data-tab=manage])>main:has(>.tw-ext-index){padding:0;background:var(--base)}
.tisya-world-panel .tw-ext-index{display:flex;flex-direction:column;width:min(100%,435px);margin:auto;container-type:inline-size;min-height:100%;color:var(--ivory);background:var(--base);text-shadow:none}
.tisya-world-panel .tw-ext-index>*{flex-shrink:0}
.tisya-world-panel .tw-cover{align-items:center}
.tisya-world-panel .tw-tap-copy small{font-size:14px;line-height:1.55;color:var(--jade)}
.tisya-world-panel :is(.tw-bar button,.tw-dock button,.tw-tap){
 color:var(--ivory);font:inherit;font-size:16px;min-height:44px;padding:0;margin:0;display:flex;
 align-items:center;justify-content:center;border:0;background:transparent;box-shadow:none;border-radius:0;text-shadow:none
}
.tisya-world-panel :is(.tw-bar button,.tw-dock button,.tw-tap):is(:hover,:focus-visible){background:#174236}
.tisya-world-panel .tw-tap[aria-current]{background:#103a30}
.tisya-world-panel .tw-bar,.tisya-world-panel .tw-dock{padding:0;border:0;margin:0;flex:none;position:relative;z-index:1;background:var(--base);overflow:visible;color:var(--ivory)}
.tisya-world-panel .tw-art{display:block;pointer-events:none;flex:none;object-fit:contain}
.tisya-world-panel .tw-bar{height:max(48px,12cqw);padding:0 4cqw;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;margin-top:env(safe-area-inset-top)}
.tisya-world-panel .tw-bar h2{font-size:clamp(21px,6.4cqw,26px);letter-spacing:.06em}
.tisya-world-panel .tw-bar button{font-size:clamp(15px,4.16cqw,17px);gap:7px;padding-inline:4px}
.tisya-world-panel .tw-back-btn{justify-self:start}
.tisya-world-panel .tw-fold-btn{justify-self:end}
.tisya-world-panel .tw-art.tw-back{width:15px;height:23px}
.tisya-world-panel .tw-art.tw-down{width:16px}
.tisya-world-panel .tw-title-rule{position:absolute;bottom:-5px;width:90%;left:5%;height:11px;object-fit:fill}
.tisya-world-panel .tw-cover{width:100%;height:50.55cqw;position:relative;text-align:left;display:flex;justify-content:flex-start;overflow:hidden;isolation:isolate}
.tisya-world-panel .tw-cover .tw-tisya{position:absolute;right:5.1%;top:41%;width:42%;height:auto;transform:translateY(-50%);object-fit:contain}
.tisya-world-panel .tw-cover .tw-sea{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;z-index:-1}
.tisya-world-panel .tw-world-caption{display:flex;flex-direction:column;align-items:flex-start;padding-left:6.25cqw;gap:1.9cqw;transform:translateY(-3.85cqw)}
.tisya-world-panel .tw-world-caption strong{font-weight:600;font-size:6.7cqw;line-height:1.3;letter-spacing:.03em;max-width:44cqw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tisya-world-panel .tw-world-caption small{font-size:max(12px,3.42cqw);letter-spacing:.02em}
.tisya-world-panel .tw-book-state{display:flex;align-items:center;gap:1.8cqw;font-size:max(13px,4.01cqw);color:var(--gold)}
.tisya-world-panel .tw-book-state .tw-archive{width:7.1cqw}
.tisya-world-panel .tw-section-title{display:flex;align-items:center;gap:3.4cqw;white-space:nowrap;font-size:clamp(18px,4.99cqw,22px);min-height:max(49px,12.9cqw)}
.tisya-world-panel .tw-section-rule{height:12px;object-fit:fill;flex:1;min-width:0;width:0}
.tisya-world-panel .tw-ext-index .tw-section-title{padding-inline:5.65cqw}
.tisya-world-panel .tw-destinations{padding:0 5.45cqw}
.tisya-world-panel .tw-ext-index .tw-tap{justify-content:flex-start;width:100%;gap:3.7cqw;min-height:60px;padding-block:10px;text-align:left}
.tisya-world-panel .tw-tap+.tw-tap{border-top:1px solid var(--line)}
.tisya-world-panel .tw-tap-copy{display:flex;flex:1;flex-direction:column;align-items:flex-start;min-width:0;overflow-wrap:anywhere;gap:2px}
.tisya-world-panel .tw-tap b,.tisya-world-panel .tw-tap-copy b{font-size:17px;letter-spacing:.035em}
.tisya-world-panel .tw-tap-value{margin-left:auto;color:var(--gold);font-size:14px;white-space:nowrap}
.tisya-world-panel .tw-tap>.tw-art:first-child{width:26px}
.tisya-world-panel .tw-art.tw-next{width:12px;height:17px;object-fit:contain;margin-left:auto}
.tisya-world-panel .tw-destinations .tw-tap{min-height:max(62px,17.2cqw);gap:2.1cqw;padding:0}
.tisya-world-panel .tw-destinations .tw-tap b,.tisya-world-panel .tw-utility .tw-tap b{font-size:clamp(17px,4.8cqw,21px)}
.tisya-world-panel .tw-destinations .tw-tap small{font-size:max(13px,3.56cqw)}
.tisya-world-panel .tw-destinations .tw-tap-value{font-size:clamp(14px,3.96cqw,17px);letter-spacing:.04em}
.tisya-world-panel .tw-destinations .tw-art:first-child{width:23cqw;height:16.7cqw;margin-left:-1.45cqw;margin-right:2.55cqw}
.tisya-world-panel .tw-destinations .tw-next{margin-left:1cqw}
.tisya-world-panel .tw-utility{padding:0 5.45cqw;background:#03251d;border-bottom:1px solid var(--line);border-top:1px solid var(--line)}
.tisya-world-panel .tw-utility .tw-tap{min-height:max(53px,14.7cqw);padding-block:0;gap:4cqw}
.tisya-world-panel .tw-utility .tw-tap>.tw-art:first-child{width:7.6cqw;margin-left:1.4cqw}
.tisya-world-panel .tw-ocean{flex:1;min-height:8px;display:flex;align-items:end;overflow:hidden;position:relative}
.tisya-world-panel .tw-waves{position:absolute;bottom:0;width:100%;height:auto;max-height:100%;object-fit:fill}
.tisya-world-panel .tw-dock{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));border-top:1px solid #a99158;padding:2.55cqw 0 max(env(safe-area-inset-bottom),6.9cqw)}
.tisya-world-panel .tw-dock-action{color:#c9c4a1;position:relative;display:flex;flex-direction:column;gap:2px;font-size:max(13px,3.55cqw);letter-spacing:.04em}
.tisya-world-panel .tw-dock-action>.tw-art:last-of-type{height:7.1cqw;max-height:33px;width:9cqw}
.tisya-world-panel .tw-dock-action[aria-current]{color:var(--gold)}
.tisya-world-panel .tw-dock-action[aria-current]>.tw-art:not(.tw-tab-marker){filter:brightness(1.2) saturate(1.6)}
.tisya-world-panel .tw-dock-action:not([aria-current])>.tw-art{filter:saturate(.4) brightness(.88)}
.tisya-world-panel .tw-tab-marker{position:absolute;top:calc(-2.55cqw - 5px);height:11px;width:18px}
@media(max-height:725px){
.tisya-world-panel .tw-cover{height:42cqw}
.tisya-world-panel .tw-world-caption small{font-size:max(11.8px,3.46cqw)}
.tisya-world-panel .tw-world-caption{transform:translateY(-1.5cqw)}
.tisya-world-panel .tw-cover .tw-tisya{width:41%;right:5%;top:42%}
}
@media(max-width:355px){
.tisya-world-panel .tw-destinations .tw-tap small{font-size:12.6px}
.tisya-world-panel .tw-destinations .tw-tap>.tw-art:first-child{margin-right:1.2cqw}
.tisya-world-panel .tw-world-caption small{font-size:11.8px}
}
.tisya-world-panel .tw-cover .tw-sea{z-index:-2}
.tisya-world-panel .tw-cover::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:-1;background:radial-gradient(ellipse 13.5cqw 8.5cqw at 73.9% 10.5cqw,rgba(255,239,176,.83),rgba(225,213,142,.57) 27%,rgba(157,175,111,.21) 61%,transparent 100%)}
.tisya-world-panel .tw-cover .tw-tisya{width:42.5%;top:44%;right:4.9%}
@media(max-height:725px){
.tisya-world-panel .tw-cover .tw-tisya{width:41%;top:46%;right:5%}
.tisya-world-panel .tw-cover::before{background:radial-gradient(ellipse 12.5cqw 6.8cqw at 74.5% 6.6cqw,rgba(255,239,176,.85),rgba(225,213,142,.55) 29%,rgba(157,175,111,.2) 62%,transparent 100%)}
}

.tisya-world-drawer .tisya-world-panel .tw-bar h2,.tisya-world-drawer .tisya-world-panel .tw-section-title{color:var(--ivory);margin:0;text-shadow:none;font-family:var(--tisya-title-font,serif)}
.tisya-world-panel .tw-dock .tw-dock-action{min-height:46px;font-size:clamp(13px,3.55cqw,16px)}
.tisya-world-panel header.tw-bar{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
.tisya-world-panel .tw-bar .tw-back-btn,.tisya-world-panel .tw-bar .tw-fold-btn{white-space:nowrap}
.tisya-world-panel .tw-grid .tw-world-caption{max-width:52%}
.tisya-world-panel .tw-grid .tw-world-caption small{overflow-wrap:anywhere}
.tisya-world-panel .tw-bar{height:clamp(50px,12cqw,60px)}
.tisya-world-panel .tw-dock{padding:10px 0 max(env(safe-area-inset-bottom),12px)}
.tisya-world-panel .tw-tab-marker{top:-15px}
.tisya-world-panel .tw-manage .tw-tap{min-height:74px;padding:8px 0}
.tisya-world-panel .tw-detail{min-width:0;padding:16px 5%;background:var(--base);color:var(--ivory)}
.tisya-world-panel .tw-actions{display:flex;gap:10px;flex-wrap:wrap}
.tisya-world-drawer .tisya-world-panel .tw-detail :is(.tisya-extra-control label,h3,button,select){color:var(--ivory);text-shadow:none}
.tisya-world-panel .tw-detail .tisya-extra-control{min-height:60px;border-bottom:1px solid var(--edge)}
.tisya-world-panel .tw-detail .tisya-extra-control input{accent-color:var(--gold);width:20px;height:20px}
.tisya-world-panel .tw-detail .tisya-extra-control select{background:var(--base);min-height:42px}
.tisya-world-panel .tw-grid{display:grid;grid-template-columns:minmax(0,40%) minmax(0,1fr);overflow:hidden}
.tisya-world-panel .tw-grid>:is(.tw-ext-index,.tw-detail){height:100%;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;margin:0}
.tisya-world-panel .tw-grid .tw-detail{border-left:1px solid var(--line)}
@media(min-width:800px){
 .tisya-world-panel .tw-dock .tw-dock-action{font-size:15px}
 .tisya-world-panel .tw-bar button{font-size:16px}
 .tisya-world-panel .tw-dock{padding-inline:12%}
 .tisya-world-panel[data-tab="extras"][data-detail=""],.tisya-world-panel[data-tab="manage"]:has(.tw-ext-index){width:min(430px,96vw)}
}
@media(max-width:799px){
 .tisya-world-drawer .tisya-world-panel{width:100vw;right:0;top:0;height:100dvh;border:0}
 .tisya-world-panel .tw-grid{display:block}
 .tisya-world-panel .tw-grid>.tw-ext-index{display:none}
 .tisya-world-panel .tw-grid .tw-detail{border:0}
 .tisya-world-panel .tw-dock{padding-bottom:max(env(safe-area-inset-bottom),4cqw)}
 .tisya-world-panel .tw-bar .tw-fold-btn{visibility:visible}
}

/* Extension details share the drawer palette. The paper reader lives outside this scope. */
.tisya-world-panel .tw-detail{
 --tisya-entry-fill:#0b3028;--tisya-entry-rule:#b99a5854;
 padding-block:12px 0;scroll-padding-block:42px 84px;overflow-wrap:anywhere
}
.tisya-world-panel .tw-detail :is(.tisya-mail-config,.tisya-mail-config *, .tisya-position-list *, .tisya-config-header){box-sizing:border-box;min-width:0}
.tisya-world-panel .tw-detail .tisya-config-header{
 display:grid;gap:6px;padding:12px 15px 14px;margin:0 0 12px;background:linear-gradient(115deg,#153c31,#072a23 85%);
 border-block:1px solid var(--tisya-entry-rule);border-radius:4px;line-height:1.5
}
.tisya-world-panel .tw-detail .tisya-config-header :is(.tisya-config-toggle,h3){
 display:flex;align-items:center;gap:10px;color:var(--ivory)!important;font:500 19px/1.5 var(--tisya-title-font,serif);
 letter-spacing:.055em;margin:0;min-height:44px;cursor:pointer
}
.tisya-world-panel .tw-detail .tisya-config-header :is(.tisya-config-toggle,h3)::before,
.tisya-world-panel .tw-detail .tisya-config-history strong::before{
 content:"";background:var(--tisya-entry-art) center/contain no-repeat;flex:none;width:39px;height:39px
}
.tisya-world-panel .tw-detail .tisya-config-header h3{cursor:default}
.tisya-world-panel .tw-detail :is(.tisya-mail-config,.tisya-config-header) :is(small,p){
 display:block;font-size:14px;line-height:1.65;color:#c8d5bf;margin:0
}
.tisya-world-panel .tw-detail .tisya-config-header small+small{padding-top:7px;border-top:1px solid var(--edge)}
.tisya-world-panel .tw-detail .tisya-config-header .tisya-config-read{justify-content:space-between;margin:2px 0 0}
.tisya-world-panel .tw-detail .tisya-config-read button{font-size:15px;background:none!important;color:var(--gold)!important;border:0;padding:4px 0}
.tisya-world-panel .tw-detail .tisya-config-read button:after{content:" ›";padding-left:4px}
.tisya-world-panel .tw-detail :is(.tisya-position-list,.tisya-mail-config,.tisya-sources-panel) input[type=checkbox]{
 appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;
 margin:0 7px 0 0;padding:0;border:1px solid #91a997;border-radius:5px;width:20px;height:20px;min-height:0;
 background:#07211d;box-shadow:none;flex:none;vertical-align:middle;cursor:pointer
}

/* WebKit and the host both decorate native controls, including pseudo-elements. */
.tisya-world-panel .tw-detail :is(input[type=checkbox],select){
 appearance:none!important;-webkit-appearance:none!important;filter:none!important;box-shadow:none!important;opacity:1
}
.tisya-world-panel .tw-detail input[type=checkbox]::before,.tisya-world-panel .tw-detail input[type=checkbox]::after{
 content:none!important;display:none!important
}
.tisya-world-panel .tw-detail input[type=checkbox]:checked{
 border-color:#f4d28b!important;background:#f4d28b url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20'%3E%3Cpath d='M4 10l4 4 8-9' fill='none' stroke='%23153427' stroke-width='2.4'/%3E%3C/svg%3E") center/18px 18px no-repeat!important
}
.tisya-world-panel .tw-detail :is(.tisya-config-header,.tisya-position-list) label input[type=checkbox]{
 order:2;margin:0 0 0 auto;width:46px;height:26px;border-radius:24px;padding:0;
 background:radial-gradient(circle at 12px 50%,#c7cec5 8.5px,transparent 9.5px),#102b25!important
}
.tisya-world-panel .tw-detail :is(.tisya-config-header,.tisya-position-list) label input[type=checkbox]:checked{
 background:radial-gradient(circle at calc(100% - 12px) 50%,#fff3d0 8.5px,transparent 9.5px),#ac7b33!important;border-color:#e7bc70
}
.tisya-world-drawer .tisya-world-panel .tw-detail :is(.tisya-sources-panel,.tisya-mail-config,.tisya-extra-control) select{
 background:#0a2e26 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 14 9'%3E%3Cpath d='M1 1l6 6 6-6' stroke='%23e2c27b' stroke-width='1.6' fill='none'/%3E%3C/svg%3E") right 10px center/12px 8px no-repeat!important;
 color:#fff5db!important;-webkit-text-fill-color:#fff5db!important;padding-right:26px!important;text-overflow:ellipsis
}
.tisya-world-panel .tw-detail :is(select,button,input,summary,textarea):focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.tisya-world-panel .tw-detail :is(input,select,button):disabled{opacity:.55;cursor:default}
.tisya-world-panel .tw-detail .tisya-extra-control{padding:12px 0;gap:14px;min-height:70px;display:grid;grid-template-columns:minmax(0,1fr) auto}
.tisya-world-panel .tw-detail .tisya-extra-control label{justify-content:start;gap:10px;cursor:pointer;color:var(--ivory);margin:0}
.tisya-world-panel .tw-detail .tisya-extra-control :is(img,.tisya-position-initial){
 display:grid;place-items:center;flex:none;width:35px;height:35px;object-fit:contain;color:var(--gold)
}
.tisya-world-panel .tw-detail .tisya-position-initial{border:1px solid var(--line);border-radius:50%;font:18px/1 serif}
.tisya-world-panel .tw-detail .tisya-extra-control select{max-width:none;width:7.15em}
.tisya-world-panel .tw-detail .tisya-mail-config{display:block;padding-bottom:25px;color:var(--ivory);background:transparent}
.tisya-world-panel .tw-detail .tisya-mail-config :is(fieldset,.tisya-mail-config-group){display:grid;gap:8px;padding:0 0 12px;margin:0 0 12px;border:0;border-bottom:1px solid var(--edge)}
.tisya-world-panel .tw-detail .tisya-mail-config :is(h3,legend),.tisya-world-panel .tw-detail .tisya-sources-panel h3{
 display:flex;align-items:center;gap:10px;margin:4px 0 6px;padding:0;color:var(--gold);font:500 18px/1.6 var(--tisya-title-font,serif);letter-spacing:.09em
}
.tisya-world-panel .tw-detail .tisya-mail-config h3:before,.tisya-world-panel .tw-detail .tisya-sources-panel h3:before{
 content:"";width:6px;height:6px;transform:rotate(45deg);border:1px solid currentColor;margin-left:2px
}
.tisya-world-panel .tw-detail .tisya-mail-config label{
 display:flex;justify-content:flex-start;align-items:center;gap:4px;min-height:40px;font:inherit;color:var(--ivory);margin:0
}
.tisya-world-panel .tw-detail .tisya-mail-config .tisya-journey-mail-setting{display:grid;grid-template-columns:minmax(6em,1fr) minmax(0,1.45fr);gap:10px}
.tisya-world-panel .tw-detail .tisya-mail-config-person{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px}
.tisya-world-panel .tw-detail .tisya-mail-config-person .tisya-journey-mail-setting{grid-template-columns:auto minmax(0,1fr)}
.tisya-world-panel .tw-detail .tisya-mail-config-person .tisya-journey-mail-anon{font-size:14px}
.tisya-world-panel .tw-detail [data-panel-tag=phone] .tisya-position-initial{border:0}
.tisya-world-panel .tw-detail [data-panel-tag=phone] .tisya-position-initial:before{content:"";width:15px;height:24px;border:1.5px solid #dfba6b;border-radius:4px;background:linear-gradient(#e7b85e,#e7b85e) center bottom 2px/6px 1px no-repeat}
.tisya-world-panel .tw-detail :is(.tisya-mail-config,.tisya-extra-control) :is(select,input[type=number]){
 box-sizing:border-box;padding:7px 10px;margin:0;min-height:42px;color:var(--ivory);border:1px solid #486b5d;
 border-radius:7px;line-height:1.4;font-family:inherit;font-size:15px;background:#0a2e26;box-shadow:none;text-overflow:ellipsis
}
.tisya-world-panel .tw-detail .tisya-mail-config select{width:100%}
.tisya-world-panel .tw-detail .tisya-mail-config-rate{display:flex;align-items:center;justify-content:end;gap:8px;color:var(--gold)}
.tisya-world-panel .tw-detail .tisya-mail-config-rate input[type=number]{width:5.5em;text-align:center;font:16px/1.3 system-ui}
.tisya-world-panel .tw-detail .tisya-mail-config fieldset:not(.tisya-journey-mail-pen-settings){display:flex;flex-wrap:wrap;gap:0 12px;margin-bottom:5px;border:0;padding:0}
.tisya-world-panel .tw-detail .tisya-mail-config .tisya-journey-mail-pen-settings{margin:0;border:0;padding:0}
.tisya-world-panel .tw-detail .tisya-journey-mail-pen-settings legend{display:none}
.tisya-world-panel .tw-detail .tisya-mail-config small+section{margin-top:18px}
.tisya-world-panel .tw-detail .tisya-config-history strong{display:flex;align-items:center;gap:12px}
.tisya-world-panel .tw-detail .tisya-sources-panel :is(.tisya-config-presets,.tisya-sources-grid){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.tisya-world-panel .tw-detail .tisya-sources-panel .tisya-config-presets button{background:var(--tisya-entry-fill)!important;text-align:left}
.tisya-world-panel .tw-detail .tisya-sources-panel :is(summary,h3){margin-block:8px}
.tisya-world-panel .tw-detail .tisya-sources-panel details{padding-block:2px 10px;border-color:var(--tisya-entry-rule)}
.tisya-world-panel .tw-detail .tisya-sources-panel summary{list-style:none;display:flex;align-items:center;justify-content:space-between;padding:6px 0;letter-spacing:.045em}
.tisya-world-panel .tw-detail .tisya-sources-panel summary::-webkit-details-marker{display:none}
.tisya-world-panel .tw-detail .tisya-sources-panel summary:after{content:"＋";font:20px/1 serif;color:var(--gold)}
.tisya-world-panel .tw-detail .tisya-sources-panel details[open]>summary:after{content:"−"}
.tisya-world-panel .tw-detail .tisya-sources-panel details>b{display:block;margin-top:12px}
.tisya-world-panel .tw-detail .tisya-sources-panel output{border:0;padding:10px 0;font-size:13px}
.tisya-world-panel .tw-detail :is(.tw-actions,.tisya-config-actions){
 display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;position:sticky;bottom:0;z-index:2;
 margin:12px 0 0;gap:6px;background:var(--base);border-top:1px solid var(--tisya-entry-rule);padding:10px 0 14px
}
.tisya-world-panel .tw-detail :is(.tw-actions,.tisya-config-actions) button{
 margin:0!important;padding:6px 9px;min-height:44px;font-size:14px;border-radius:7px
}
.tisya-world-panel .tw-detail :is(.tw-actions,.tisya-config-actions) button:first-child{
 order:2;margin-left:auto!important;background:#f6d688!important;color:#10271c!important;border:1px solid #f6d688
}
.tisya-world-panel .tw-detail :is(.tw-actions,.tisya-config-actions) button:last-child{background:none!important;color:var(--jade)!important;border-color:transparent}
@container(max-width:365px){
 .tisya-world-panel .tw-detail .tisya-extra-control{gap:6px}
 .tisya-world-panel .tw-detail .tisya-extra-control label{gap:5px;font-size:15px}
 .tisya-world-panel .tw-detail .tisya-extra-control :is(img,.tisya-position-initial){width:28px;height:28px}
 .tisya-world-panel .tw-detail .tisya-mail-config-person .tisya-journey-mail-anon{font-size:13px}
 .tisya-world-panel .tw-detail :is(.tw-actions,.tisya-config-actions) button{font-size:13px;padding-inline:6px}
}
`;
