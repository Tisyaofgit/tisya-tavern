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
:is(.tisya-reader-body,.story) :is(.tisya-story-block[data-block=body],.reading-paragraph,.tisya-reader-paragraph,.tisya-body-prose),
:is(.tisya-reader-body,.story)>[data-tisya-prose-root]>p{
 position:relative;padding:1em 1.2em;border:0;border-left:1px solid var(--keyline);
 border-radius:0 14px 14px 0;background:var(--inkwash);text-shadow:0 1px 3px #061624b0;
 box-shadow:inset 0 1px #ffffff0e,0 4px 18px #07142116}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=body]::before{
 content:"";position:absolute;left:-3px;top:1.7em;width:5px;height:5px;background:var(--foil);transform:rotate(45deg);box-shadow:0 0 9px var(--glint)}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-prose-root]>p:last-child,
:is(.tisya-reader-body,.story) .tisya-story-block :is(.tisya-dialogue-text,.tisya-inline-thought,.tisya-aside-content) p:last-child{margin-block-end:0!important}
:is(.tisya-reader-body,.story) .tisya-story-block:is([data-block=heart],[data-block=translation],[data-block=dialogue]){
 position:relative;padding:1.05em 1.25em;isolation:isolate;min-width:0;color:#fff9e9;
 background:var(--inkwash);border:1px solid var(--keyline);border-radius:3px 20px 3px 20px;box-shadow:inset 0 0 22px #ffe7bc09,0 7px 20px #0002}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=dialogue]::before{
 content:"";position:absolute;inset:-1px 15% auto 5%;height:1px;background:linear-gradient(90deg,transparent,var(--foil) 22%,transparent 70%);box-shadow:0 0 10px #fff3}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=dialogue]::after{
 content:"";position:absolute;bottom:-1px;right:8%;width:42%;height:1px;background:linear-gradient(90deg,transparent,var(--glint),transparent)}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue{
 display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:start;position:relative;
 margin:0;padding:0;background:none;box-shadow:none;min-height:0;max-width:100%;width:100%;text-indent:0}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue::before,
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue::after{content:none}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue .tisya-dialogue-portrait{
 position:relative;inset:auto;display:grid;width:clamp(42px,12vw,66px);box-sizing:border-box;aspect-ratio:1;height:auto;align-self:start;overflow:hidden;
 border:1px solid var(--keyline);border-radius:50%;background:#f3e7c812;box-shadow:0 0 0 3px #fff1;mask-image:none;transform:none}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue .tisya-dialogue-portrait:not(:has(img)){display:none}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue-portrait img{width:100%;height:100%;object-fit:contain;object-position:50% var(--portrait-focus-y,30%);mask-image:none}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue .tisya-dialogue-main{display:block;margin:0;padding:0;min-width:0;min-height:0;width:auto}
:is(.tisya-reader-body,.story) .tisya-dialogue-portrait:not(:has(img))+.tisya-dialogue-main{grid-column:1/-1}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue-heading{display:flex;align-items:center;gap:.9em;flex-wrap:wrap;margin:0 0 .7em;color:var(--foil)}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue-heading strong{
 font:500 1.2em/1.55 var(--tisya-title-font,serif);letter-spacing:.1em;color:var(--foil);padding:0;background:none;border:0;overflow-wrap:anywhere}
:is(.tisya-reader-body,.story) .tisya-dialogue-heading .tisya-reading-caption{display:grid;gap:5px;min-width:0;flex:1 1 8em;padding-left:.9em;border-left:1px solid var(--keyline)}
:is(.tisya-reader-body,.story) .tisya-reading-caption .tisya-dialogue-mood,
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-thought-mood{margin:0;padding:0;border:0;font:14px/1.5 system-ui;color:var(--glint)}
.tisya-reading-action{display:block;font:.84em/1.6 var(--tisya-body-font,serif);color:#faf2de;letter-spacing:.045em;white-space:pre-wrap}
.tisya-dialogue-mood+.tisya-reading-action{padding-top:.22em;border-top:1px solid var(--keyline)}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue-text{font:inherit;line-height:1.95;color:#fff0ce;text-shadow:0 1px 3px #0006}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=heart]{
 margin-inline:clamp(8px,3vw,25px) 0;border-width:0 0 0 1px;border-radius:0 28px 28px 0;
 background:radial-gradient(ellipse at 90% 120%,#dbe5fa18,transparent 52%),var(--inkwash);padding-inline-start:1.5em}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=heart]::after{
 content:"";position:absolute;pointer-events:none;right:3%;bottom:4px;width:43%;height:55%;border-radius:50%;
 border-bottom:1px solid var(--keyline);transform:rotate(-13deg);mask-image:linear-gradient(90deg,transparent,#000,transparent)}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-inline-thought{display:block;padding:0;margin:0;background:none;border:0;box-shadow:none;font:inherit;color:#f3f3ff}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-inline-thought::before,
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-inline-thought::after{content:none}
:is(.tisya-reader-body,.story) .tisya-inline-thought .tisya-thought-label{display:flex;align-items:center;gap:.75em;color:var(--foil);margin:0 0 .6em;padding:0;border:0;position:static;font-size:1em}
:is(.tisya-reader-body,.story) .tisya-inline-thought .tisya-thought-label::before{content:"";display:block;width:1.05em;height:1.05em;border-radius:50%;box-shadow:inset .22em -.14em var(--foil);transform:rotate(-28deg)}
:is(.tisya-reader-body,.story) .tisya-thought-label::after{content:"";width:25%;height:1px;background:linear-gradient(90deg,var(--keyline),transparent)}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=translation]{
 padding:.45em 1em;margin-inline-start:1em;border-width:0 0 0 1px;border-radius:0 9px 9px 0;font-size:.92em;line-height:1.8}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=dialogue]+[data-block=translation]{margin-top:-10px}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-aside=translation]{
 display:flex;align-items:baseline;gap:1em;margin:0;padding:0;background:none;border:0;box-shadow:none}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-aside=translation] .tisya-aside-label{
 display:inline-grid;position:static;flex:none;place-items:center;writing-mode:horizontal-tb;width:1.8em;height:1.8em;
 color:var(--foil);font:13px/1.4 serif;letter-spacing:0;background:#fff1;border:1px solid var(--keyline);border-radius:5px;padding:0}
:is(.tisya-reader-body,.story) .tisya-story-block [data-tisya-aside=translation] .tisya-aside-content{font:inherit;letter-spacing:.06em;color:inherit;min-width:0;margin:0;padding:0}
/* Keep the ornaments at the edges and every glyph on a quiet surface. */
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=dialogue]{
 background:radial-gradient(ellipse at 8% 0%,#dddef622,transparent 48%),var(--inkwash)}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue-heading::after{
 content:"";width:23px;height:23px;position:absolute;top:-.38em;right:-.5em;pointer-events:none;
 background:radial-gradient(ellipse 9% 50% at center,var(--foil),transparent),radial-gradient(ellipse 42% 9% at center,var(--foil),transparent);opacity:.76}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue .tisya-dialogue-portrait:has(img){
 border-radius:10px 3px;overflow:hidden;background:#ffffff10}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue[data-portrait-layout=avatar] .tisya-dialogue-heading{margin-inline-start:0;min-height:0}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue:is([data-portrait-layout=figure],[data-portrait-layout=half]) .tisya-dialogue-portrait:has(img){
 aspect-ratio:clamp(.56,var(--portrait-aspect,.75),1);height:auto}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue-portrait:has(img) .tisya-dialogue-initial{display:none}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=heart]::before{
 content:"";position:absolute;right:2%;top:6%;width:65px;height:65px;pointer-events:none;
 background:radial-gradient(circle at 80% 22%,var(--foil) 0 1.1px,transparent 1.6px),
 radial-gradient(circle at 39% 32%,var(--glint) 0 1px,transparent 1.6px),
 radial-gradient(circle at 65% 62%,var(--foil) 0 1px,transparent 1.5px);
 opacity:.7}
:is(.tisya-reader-body,.story) .tisya-story-block .tisya-thought-name{font-weight:500;letter-spacing:.1em}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=translation] .tisya-aside-content::after{content:none}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=translation] [data-tisya-aside=translation]::before,
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=translation] [data-tisya-aside=translation]::after{content:none}
:is(.tisya-reader-body,.story) .tisya-story-block[data-block=translation]::before{
 content:"";position:absolute;top:-7px;left:-4px;width:6px;height:6px;border:1px solid var(--foil);transform:rotate(45deg);background:rgb(var(--paper-rgb))}
:is(.tisya-reader-body,.story) [data-block=translation] .tisya-aside-content p{font-size:inherit;line-height:inherit;text-indent:0}
@media(max-width:540px){
 :is(.tisya-reader-body,.story) .tisya-story-block:is([data-block=dialogue],[data-block=heart],[data-block=body]){padding:.86em .96em}
 :is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue:has(img){grid-template-columns:auto minmax(0,1fr);gap:8px}
 :is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue:has(img) .tisya-dialogue-main{display:contents}
 :is(.tisya-reader-body,.story) .tisya-story-block .tisya-dialogue:has(img) .tisya-dialogue-text{grid-column:1/-1}
}
`;
export const readingStyles=storyLayout+sharedStyles;
export const readerStyles=sharedStyles.replaceAll(':is(.tisya-reader-body,.story)', '.tisya-reader .tisya-reader-body');
