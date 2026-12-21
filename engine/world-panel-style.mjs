export const worldPanelStyle=`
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
:root[data-tisya-theme=day] .tisya-world-drawer .tisya-world-panel>main:not(:has(>.tw-ext-index)){background:var(--tisya-panel-fill,#fffdf7);color:var(--wd-ink)}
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
.tisya-world-panel .tw-dock{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid #a99158;padding:2.55cqw 0 max(env(safe-area-inset-bottom),6.9cqw)}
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
`;
