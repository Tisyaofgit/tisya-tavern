export const managementStyle=`
.tisya-world-drawer .tisya-world-panel[data-tab=manage]>main{
 --wd-ink:#fff2d4;--wd-gold:#edce89;--wd-muted:#b8cec2;--tisya-control-fill:#0b3028;--tisya-panel-fill:#062720;
 --tisya-ink:#fff2d4;--tisya-accent:#f1cd83;--tisya-muted:#bed2c5;
 padding:0 5% 20px!important;background:linear-gradient(#052820,#00211b)!important;color:var(--wd-ink)!important;
 color-scheme:dark;overflow:auto;text-shadow:none;
}
.tisya-world-panel[data-tab=manage] .tm-hero{position:relative;isolation:isolate;height:clamp(134px,40cqw,240px);margin:0 -5.6% 16px;display:flex;flex-direction:column;gap:8px;align-items:flex-start;justify-content:center;padding:0 6.6%;overflow:hidden}
.tisya-world-panel .tm-hero img,.tisya-world-panel .tm-hero:after{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1}
.tisya-world-panel .tm-hero img{object-position:center 60%;z-index:-2}
.tisya-world-panel .tm-hero:after{content:"";background:linear-gradient(0deg,#04261f,transparent 32%),linear-gradient(90deg,#03241eff 0%,#03241ec9 28%,transparent 73%)}
.tisya-world-panel .tm-hero small{color:#f5d18c;font-size:14px;letter-spacing:.12em}
.tisya-world-panel .tm-hero strong{font:34px/1.25 var(--tisya-title-font,serif);letter-spacing:.08em;max-width:89%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.tisya-world-panel .tm-hero span{font-size:14px;color:#c8dccd}
.tisya-world-panel .tm-hero span:before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#91d9b4;margin:0 7px 2px 0;box-shadow:0 0 8px #86e6b2}
.tisya-world-panel .tm-groups section{margin-bottom:17px;min-width:0}
.tisya-world-panel[data-tab=manage] .tm-groups h3,.tisya-world-panel[data-tab=manage] main h3{font:21px/1.4 var(--tisya-title-font,serif);letter-spacing:.07em;color:#f4d18b;margin:0 0 9px}
.tisya-world-panel .tm-groups h3{display:flex;align-items:center;gap:10px}
.tisya-world-panel .tm-groups h3:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,#a7935866,transparent)}
.tisya-world-panel .tm-rows,.tisya-world-panel .switches{border:1px solid #657c5f83;border-radius:17px 4px;overflow:hidden;background:linear-gradient(105deg,#103a2f85,#0a30288a)}
.tisya-world-drawer .tisya-world-panel .tm-rows button.tw-manage-link{display:grid;grid-template-columns:38px minmax(0,1fr) auto 8px;align-items:center;position:relative;text-align:left;min-height:68px;width:100%;padding:10px 15px;gap:9px;color:#fff3d5;background:transparent;box-shadow:none;border:0;border-radius:0;line-height:1.45}
.tisya-world-panel .tw-manage-link+.tw-manage-link:before{content:"";position:absolute;top:0;left:60px;right:15px;height:1px;background:#7c906954}
.tisya-world-panel .tw-manage-link span{display:grid;gap:3px}
.tisya-world-panel .tw-manage-link b{font-weight:500;font-size:17px;letter-spacing:.06em}
.tisya-world-panel .tw-manage-link small{font-size:13px;color:#bdd2c6}
.tisya-world-panel .tw-manage-link em{color:#edcb85;font-size:14px;line-height:1.5;font-family:inherit;font-style:normal;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:8em}
.tisya-world-panel .tw-manage-link img:first-child{width:30px;height:30px}
.tisya-world-panel .tw-manage-link img:last-child{width:8px;height:13px}
.tisya-world-panel .tm-rows button.tw-manage-link:is(:hover,:focus-visible){background-color:#204536}
@container(min-width:740px){
 .tisya-world-panel .tm-groups{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:17px;margin-top:25px}
 .tisya-world-drawer .tisya-world-panel .tm-rows button.tw-manage-link{grid-template-columns:35px 1fr 16px;min-height:117px;gap:5px;padding:12px}
 .tisya-world-panel .tw-manage-link em{grid-column:2}
}
@container(max-width:360px){.tisya-world-drawer .tisya-world-panel .tm-rows button.tw-manage-link{padding:9px;gap:5px;grid-template-columns:31px minmax(0,1fr) auto 7px}.tisya-world-panel .tw-manage-link em{max-width:5em;font-size:13px}}
.tisya-world-panel[data-tab=manage] main :is(.tisya-world-card,.tisya-media-card,.tisya-media-atlas,.tisya-media-source-fold,.tisya-media-upload,.tisya-world-bindings-host){
 background:#092d25;color:#f6eccc;border:1px solid #6f88637d;border-radius:15px 4px;box-shadow:none;clip-path:none;padding:14px;margin:12px 0;
}
/* Identity mounts on the host itself. Let main scroll the hero, form and sticky actions together. */
.tisya-world-panel[data-tool=identity]>main>.tisya-world-embedded-config.tisya-matrix-identity{
 display:flow-root;height:auto;max-height:none;overflow:visible
}
.tisya-world-panel[data-tab=manage] main .tisya-world-embedded-config :is(.tisya-identity-content,.tisya-matrix-settings,.tisya-settings-body){
 height:auto;max-height:none;overflow:visible;background:transparent;color:var(--wd-ink);padding:0;min-width:0
}
.tisya-world-panel[data-tab=manage] main .tisya-world-embedded-config .tisya-settings-actions{position:sticky;bottom:0;background:#06271ff7;padding:10px 0;z-index:4}
.tisya-world-panel[data-tab=manage] main .tisya-world-embedded-config :is(h2,legend,summary,h3){color:var(--wd-gold)!important;text-shadow:none}
.tisya-world-panel[data-tab=manage] main .tisya-world-embedded-config :is(label,p,small){color:var(--wd-ink);line-height:1.7;overflow-wrap:anywhere}
.tisya-world-panel[data-tab=manage]:where(:not([data-tool=identity])) main .tisya-world-embedded-config :is(button,textarea,select,option,input:not([type=checkbox],[type=radio],[type=range])),.tisya-world-panel[data-tab=manage] .tisya-world-bindings-host :is(input,button,textarea,select){
 background:#103c30!important;color:#fff0d2!important;border:1px solid #a0a47188!important;box-shadow:none;border-radius:9px 3px;min-height:42px;max-width:100%;min-width:0;white-space:normal;text-shadow:none;font-size:15px
}
.tisya-world-panel[data-tab=manage] main summary{cursor:pointer;min-height:36px;line-height:1.6;padding:6px 0}
/* World identity. Keep the same DOM and draft while moving between narrow and wide drawers. */
.tisya-world-drawer .tisya-world-panel[data-tool=identity]>main{scroll-padding-bottom:calc(5rem + 12dvh);padding-bottom:0!important}
.tisya-world-panel[data-tool=identity] .tm-hero{height:clamp(137px,38cqw,216px);margin-bottom:0;gap:4px;padding-bottom:10px;background:#052e27}
.tisya-world-panel[data-tool=identity] .tm-hero img{width:68%;left:32%;object-position:50% 24%}
.tisya-world-panel[data-tool=identity] .tm-hero:before,.tisya-world-panel[data-tool=identity] .tm-hero:after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none}
.tisya-world-panel[data-tool=identity] .tm-hero:before{background:linear-gradient(0deg,#052b24,transparent 30%),linear-gradient(90deg,#052e27 32%,#052e27bc 41%,transparent 61%)}
.tisya-world-panel[data-tool=identity] .tm-hero:after{background:var(--tisya-identity-sky) center/100% 100% no-repeat}
.tisya-world-panel[data-tool=identity] .tm-hero small:before{content:"";display:inline-block;width:6px;height:6px;transform:rotate(45deg);border:1px solid #ecc673;background:#d7b16555;margin:0 8px 2px 1px}
.tisya-world-panel[data-tool=identity] .tm-hero small,.tisya-world-panel[data-tool=identity] .tm-hero span{font-size:13px;letter-spacing:.1em}
.tisya-world-panel[data-tool=identity] .tm-hero strong{font-size:clamp(27px,8cqw,40px);max-width:53%;margin:2px 0 5px}
.tisya-world-panel[data-tool=identity] .tm-hero span:before{content:"";pointer-events:none;position:absolute;inset:0;width:auto;height:auto;margin:0;z-index:-1;border-radius:0;box-shadow:none;background:var(--tisya-identity-dial) no-repeat -125px 36%/240px;opacity:.19;mask-image:linear-gradient(90deg,#000,transparent 55%)}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);align-items:start;margin-top:-9px;position:relative}
.tisya-world-panel[data-tool=identity] :is(.tisya-identity-profile-column,.tisya-identity-binding-column){display:contents}
.tisya-world-panel[data-tool=identity] [data-reference-books]{order:3}
.tisya-world-panel[data-tool=identity] #tisya-story-resources{order:4;margin:0!important;padding:7px 15px!important}
.tisya-world-panel[data-tool=identity] .tisya-identity-content :is(.tisya-identity-basics,[data-reference-books],[data-database-identity],#tisya-story-resources,[data-contractor-wish]){
 position:relative;isolation:isolate;padding:7px 15px;border:1px solid #b5bd8169;border-radius:17px 4px;min-width:0;
 background:radial-gradient(ellipse at top left,#194a3a,#0b3229 58%,#092f27);box-shadow:0 2px 7px #001a1655
}
.tisya-world-panel[data-tool=identity] :is(.tisya-identity-basics,[data-reference-books],[data-database-identity],#tisya-story-resources):before{
 content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:var(--tisya-identity-dial) right -104px top -147px/240px no-repeat;opacity:.12;mask-image:linear-gradient(175deg,#000 13%,transparent 55%)
}
.tisya-world-panel[data-tool=identity] .tisya-identity-basics:before{background-position:right -90px top -165px}
.tisya-world-panel[data-tool=identity] .tisya-identity-heading,.tisya-world-panel[data-tool=identity] main .tisya-identity-content :is(h2,h3){
 display:flex;align-items:center;gap:9px;min-width:0;margin:0;min-height:44px;letter-spacing:.075em;font:500 19px/1.45 var(--tisya-title-font,serif)
}
.tisya-world-panel[data-tool=identity] .tisya-identity-heading h2{flex:1}
.tisya-world-panel[data-tool=identity] .tisya-identity-content :is(h2,h3):after{content:"";flex:1;min-width:8px;height:8px;background:linear-gradient(90deg,#dfbb74 8px,#d0aa6499 9px,transparent);clip-path:polygon(0 50%,4px 0,8px 43%,100% 43%,100% 57%,8px 57%,4px 100%)}
.tisya-world-panel[data-tool=identity] .tisya-identity-heading h2{--mark:var(--tisya-identity-person)}
.tisya-world-panel[data-tool=identity] [data-database-identity]>h3{--mark:var(--tisya-identity-bindings)}
.tisya-world-panel[data-tool=identity] [data-reference-books]>h3{--mark:var(--tisya-identity-resources)}
.tisya-world-panel[data-tool=identity] #tisya-story-resources>h3{--mark:var(--tisya-identity-paint)}
.tisya-world-panel[data-tool=identity] [data-identity-tools]>summary{--mark:var(--tisya-identity-tools)}
.tisya-world-panel[data-tool=identity] [data-identity-advanced]>summary{--mark:var(--tisya-identity-helper)}
.tisya-world-panel[data-tool=identity] [data-identity-scopes]>summary{--mark:var(--tisya-identity-scope)}
.tisya-world-panel[data-tool=identity] [data-contractor-wish]>summary{--mark:var(--tisya-identity-wish)}
.tisya-world-panel[data-tool=identity] :is(.tisya-identity-heading,[data-database-identity],[data-reference-books],#tisya-story-resources)>:is(h2,h3):before,
.tisya-world-panel[data-tool=identity] :is([data-identity-tools],[data-identity-advanced],[data-identity-scopes],[data-contractor-wish])>summary:before{
 content:"";width:var(--mark-size,23px);height:var(--mark-size,23px);flex:none;background:var(--mark) center/contain no-repeat;filter:drop-shadow(0 0 4px #f8ca6250)
}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content details{min-width:0}
.tisya-world-panel[data-tool=identity] :is(.tisya-identity-basics,[data-database-identity],[data-reference-books],#tisya-story-resources)>details{border-top:1px solid #8fb19740}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content summary{display:flex;align-items:center;list-style:none;min-height:45px;gap:9px;line-height:1.5;font-size:15px;--mark-size:19px}
.tisya-world-panel[data-tool=identity] summary::-webkit-details-marker{display:none}
.tisya-world-panel[data-tool=identity] summary:after{content:"";width:8px;height:8px;border:solid #edce89;border-width:0 1.45px 1.45px 0;transform:rotate(-45deg);margin-left:auto;margin-right:5px;flex:none}
.tisya-world-panel[data-tool=identity] details[open]>summary:after{transform:rotate(45deg)}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content summary small{font-size:14px;color:#bfdac6;letter-spacing:normal;margin-left:auto;line-height:1.4;text-align:right}
.tisya-world-panel[data-tool=identity] summary:has(small):after{margin-left:4px}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content [data-contractor-wish]{
 padding:0 15px!important;background:#10362c;
 border-color:#d0ae686e
}
.tisya-world-panel[data-tool=identity] [data-contractor-wish]:before{content:"";position:absolute;inset:0 0 auto;height:61px;border-radius:inherit;z-index:-1;background:linear-gradient(90deg,#12392ef9,#184735a1 38%,#0727224f 65%,#082720d9 87%),var(--tisya-identity-harbor) 64% 56%/cover}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content [data-contractor-wish]>summary{--mark-size:26px;min-height:61px;font-size:19px;letter-spacing:.075em}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content [data-contractor-wish]>summary small{color:#ffe4ab}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content :is(p,fieldset){min-width:0;font-size:14px;margin:7px 0 10px;line-height:1.7;color:#c2d7c8}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content p:empty{display:none}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content fieldset{border:1px solid #b5bd8159;border-radius:10px 3px;padding:8px 12px;max-width:100%}
.tisya-world-panel[data-tool=identity] .tisya-identity-content :is(legend,pre){white-space:normal;max-width:100%;overflow-wrap:anywhere}
.tisya-world-panel[data-tool=identity] .tisya-identity-content [data-contractor-wish] fieldset summary{font-size:14px;min-height:38px}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content label{min-width:0;font-size:15px;margin:8px 0 10px!important;gap:7px!important;grid-template-columns:minmax(0,1fr);color:#deebd8}
.tisya-world-panel[data-tool=identity] main :is(.tisya-identity-basics,[data-reference-books],#tisya-story-resources)>label:not(:has(input[type=checkbox])){grid-template-columns:auto minmax(0,1fr);align-items:center;gap:10px!important}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content label:has(input[type=checkbox]){display:flex!important;align-items:center;min-height:42px;cursor:pointer;gap:9px!important;margin:2px 0!important}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content input[type=checkbox]{order:-1;flex:none;width:19px;height:19px;margin:0;accent-color:#edce89}
.tisya-world-panel[data-tool=identity] main .tisya-world-embedded-config :is(button,textarea,select,option,input:not([type=checkbox],[type=radio],[type=range])){
 font:inherit;line-height:1.5;min-width:0;max-width:100%;padding:7px 11px;min-height:42px;box-shadow:none;text-shadow:none;background:#062620!important;color:#fff4d8!important;border:1px solid #c0c68d55!important;border-radius:8px 3px;box-sizing:border-box
}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content :is(select,input:not([type=checkbox]),textarea){display:block;margin:0;width:100%;font-size:16px}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content .tisya-select{width:100%;position:relative}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content .tisya-select>select{opacity:0;position:absolute;inset:0;height:100%;z-index:1;cursor:pointer}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content .tisya-select-value{
 display:block;padding:8px 30px 8px 11px;min-height:42px;background:#062620;border:1px solid #c0c68d55;border-radius:8px 3px;
 color:#fff4d8;white-space:normal;overflow-wrap:anywhere;font-size:16px;line-height:1.5;pointer-events:none
}
.tisya-world-panel[data-tool=identity] .tisya-select:after{content:"";position:absolute;width:13px;height:12px;right:10px;top:calc(50% - 6px);background:var(--tisya-identity-down) center/contain no-repeat}
.tisya-world-panel[data-tool=identity] .tisya-select.tisya-state-disabled{opacity:.6}
.tisya-world-panel[data-tool=identity] main :is(.tisya-select:focus-within,summary:focus-visible,input:focus-visible,button:focus-visible,textarea:focus-visible){outline:2px solid #edd08d;outline-offset:2px}
.tisya-world-panel[data-tool=identity] main .tisya-identity-content button{display:inline-flex;align-items:center;justify-content:center;margin:3px 4px 3px 0;font-size:14px;width:auto;white-space:normal;overflow-wrap:anywhere}
.tisya-world-panel[data-tool=identity] main .tisya-identity-heading button[data-identity-create]{margin:0;background:#163b2e!important;color:#edce89!important;border-color:#ddba7159!important;min-height:39px;padding:5px 9px;flex:none}
.tisya-world-panel[data-tool=identity] main .tisya-world-embedded-config .tisya-settings-actions{background:#01241e;margin:10px 0 0;padding:9px 0;gap:0 12px;box-shadow:0 -5px 15px #0219146b}
.tisya-world-panel[data-tool=identity] .tisya-settings-actions .tisya-identity-status:not(:empty){margin-bottom:6px}
.tisya-world-panel[data-tool=identity] main .tisya-world-embedded-config .tisya-settings-actions button{min-height:44px;justify-content:center;padding:7px;background:#01241e!important}
.tisya-world-panel[data-tool=identity] main .tisya-world-embedded-config .tisya-settings-actions button:last-child{color:#1b342b!important;background:linear-gradient(110deg,#eed595,#dbb771)!important;border-color:#eed69a!important;font-weight:600;letter-spacing:.18em}
.tisya-world-panel[data-tool=identity] main .tisya-settings-actions button:disabled{opacity:.62;filter:none!important;cursor:default}
.tisya-world-panel[data-tool=identity] main .tisya-world-embedded-config .menu_button{font-family:inherit!important;font-size:15px!important;line-height:1.5!important;background-image:none;white-space:normal}
.tisya-world-panel[data-tool=identity] main .tisya-identity-heading button[data-identity-create]{font-size:14px!important}
@container(max-width:350px){
 .tisya-world-panel[data-tool=identity] main .tisya-identity-content :is(.tisya-identity-basics,[data-reference-books],[data-database-identity],#tisya-story-resources,[data-contractor-wish]){padding-inline:11px!important}
 .tisya-world-panel[data-tool=identity] main .tisya-identity-content :is(h2,h3){font-size:17px}
 .tisya-world-panel[data-tool=identity] main .tisya-identity-content :is(label,.tisya-select-value,summary small){font-size:14px}
 .tisya-world-panel[data-tool=identity] main .tisya-identity-content summary{gap:6px}
}
@container(min-width:680px){
 .tisya-world-panel[data-tool=identity] main .tisya-identity-content{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
 .tisya-world-panel[data-tool=identity] :is(.tisya-identity-profile-column,.tisya-identity-binding-column){display:grid;grid-template-columns:minmax(0,1fr);gap:15px}
 .tisya-world-panel[data-tool=identity] .tm-hero{padding-left:11%}
 .tisya-world-panel[data-tool=identity] .tm-hero span:before{background-position:-82px 36%}
 .tisya-world-panel[data-tool=identity] main .tisya-world-embedded-config .tisya-settings-actions{grid-template-columns:repeat(2,180px);justify-content:end}
}
.tisya-world-panel[data-tab=manage] .tisya-world-preview{background-size:cover;background-position:center 35%;display:grid;place-items:center;min-height:144px}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas{background:transparent;border:none;padding:0}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:9px;align-items:center}
.tisya-world-panel[data-tab=manage] .tisya-media-atlas-tools details[open]{grid-column:1/-1}
.tisya-world-panel[data-tab=manage] :is(.tisya-media-tabs,.tisya-media-head){display:flex;gap:10px;align-items:center;justify-content:space-between;border-bottom:1px solid #70846966;padding-block:7px}
.tisya-world-panel[data-tab=manage] .tisya-media-head span{margin-right:auto;color:#c2d0b8;font-size:14px}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas .tisya-media-tabs button{flex:1;border:none!important;background:none!important;padding:0;color:#d2dfcf!important}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas .tisya-media-tabs button[aria-pressed=true]{border-bottom:2px solid #efc974!important;color:#efc974!important}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas-list{display:grid;grid-template-columns:minmax(0,1fr);gap:16px 13px}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas-list[data-view=grid]{grid-template-columns:repeat(2,minmax(0,1fr))}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas-list .tisya-media-card:not([open]){margin:0;background:transparent;padding:0;border:none;min-width:0}
.tisya-world-panel[data-tab=manage] main .tisya-media-atlas-list>:not(details),.tisya-world-panel .tisya-media-card[open]{grid-column:1/-1}
.tisya-world-panel .tisya-media-card[open] .tisya-media-thumb{display:none}
.tisya-world-panel .tisya-media-card summary{display:block;list-style:none;min-width:0}
.tisya-world-panel .tisya-media-card summary :is(b,small){display:block;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-weight:400}
.tisya-world-panel .tisya-media-card summary small{font-size:13px;color:#b2caba!important}
.tisya-world-panel .tisya-media-atlas-list[data-view=list] .tisya-media-card summary{display:flex;gap:12px;align-items:center}
.tisya-world-panel .tisya-media-atlas-list[data-view=list] .tisya-media-thumb{width:60px}
.tisya-world-panel .tisya-media-thumb{display:grid;place-items:center;width:100%;aspect-ratio:1.32;border-radius:13px 3px;border:1px solid #836e3f;color:#efcd84;font-size:36px;background:radial-gradient(circle,#24453a,#092319);overflow:hidden;margin-bottom:6px}
.tisya-world-panel .tisya-media-thumb img{width:100%;height:100%;min-height:0;object-fit:cover}
.tisya-world-panel .tisya-media-card video{width:100%;max-height:44dvh}
@container(min-width:740px){.tisya-world-panel[data-tab=manage] main .tisya-media-atlas-list[data-view=grid]{grid-template-columns:repeat(4,minmax(0,1fr))}}
.tisya-music-player{--gold:#f1cd83;--ink:#fff3d5;--muted:#b7ccbd;--line:#6b815f66;--pad:4px;--bright:#ffdd98;background:#03261f;color:#fff3d5;container-type:inline-size;line-height:1.48;position:relative;font:16px/1.5 var(--tisya-global-font,serif);text-shadow:none}
.tisya-world-panel[data-tab=manage] main .tw-sound{margin:12px auto 24px;max-width:760px;min-width:0;padding:15px;border:1px solid #bcac715c;border-radius:18px 4px;background:linear-gradient(125deg,#123d32,#06241f 75%);container-type:inline-size}
.tw-sound .tw-sound-form{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.tw-sound-form label{display:grid;gap:5px;color:#f5dfab;min-width:0;font-size:15px}
.tw-sound .tw-sound-form label[hidden]{display:none!important}
.tw-sound-form :is(select,input){box-sizing:border-box;width:100%;min-width:0;min-height:44px;text-overflow:ellipsis}
.tw-sound .tw-sound-line,.tisya-music-player .tm-follow{display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #74947852;padding:10px 0;overflow-wrap:anywhere}
.tw-sound .tw-sound-line:first-child{border:0;padding:0}
.tw-sound .tw-sound-line button{flex:none;min-height:44px}
.tw-sound small,.tw-sound p,.tisya-music-player .tm-follow{font-size:14px;line-height:1.65;color:#bfd7c6}
.tw-sound small{display:block}
.tw-sound .tw-sound-form button:first-of-type{background:#e5c683!important;color:#12382d!important;font-weight:600}
.tw-sound .tw-sound-form button:disabled{opacity:.55}
@container(min-width:480px){.tw-sound .tw-sound-form{grid-template-columns:repeat(2,minmax(0,1fr))}}
.tisya-music-player .tm-follow{padding:5px 13px;min-height:40px}
.tisya-music-player .tm-world .track>button:first-child{width:100%}
.tisya-music-player[hidden]{display:none!important}
.tisya-music-player *{box-sizing:border-box}
.tisya-music-player.tisya-music-top{width:100%;flex:none;background:#092f27;z-index:5;box-shadow:0 2px 8px #001d1a55}
.tisya-music-player.tisya-music-player button{border:none;cursor:pointer;box-shadow:none;padding:0;margin:0;background:transparent;border-radius:0;color:var(--ink);font:inherit;min-height:44px;text-shadow:none}
.tisya-music-player.tisya-music-player dialog{background:#082d25;color:var(--ink);border:1px solid #b39757;border-radius:18px 4px;width:min(410px,94vw);margin:auto;max-height:80dvh;line-height:1.6;overflow:auto;box-shadow:0 15px 80px #001612a6}
.tisya-music-player dialog::backdrop{background:#00110ec2}
.tisya-music-player dialog a{font-size:14px;color:#f5db9f}
.tisya-music-player .tm-notice:not(:empty){position:absolute;top:45%;left:6%;right:6%;z-index:9;pointer-events:none;background:#f3d9a2;color:#133327;border-radius:9px 2px;padding:10px;text-align:center;font-size:14px}
.tisya-music-player .tm-sources{display:flex;flex-wrap:wrap;gap:5px 12px}
.tisya-music-player .tm-sources button.selected{color:#ffd586;text-decoration:underline}
.tisya-music-player .tm-mix{margin:16px 0;color:var(--gold)}
.tisya-music-player:not(.tisya-music-top){padding-block:1px 15px}
.tisya-music-player .tm-mix .fader{margin:8px 0}
.tisya-music-player .queue{padding-block:12px}

.tisya-music-player.tisya-music-player .ic{fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round;flex:none;color:var(--gold)}
.tisya-music-player.tisya-music-player button{display:inline-flex;align-items:center;justify-content:center;gap:6px}
.tisya-music-player.tisya-music-player button:focus-visible,.tisya-music-player.tisya-music-player a:focus-visible,.tisya-music-player.tisya-music-player input:focus-visible,.tisya-music-player.tisya-music-player summary:focus-visible,.tisya-music-player.tisya-music-player select:focus-visible,.tisya-music-player.tisya-music-player textarea:focus-visible{outline:1.5px solid var(--gold);outline-offset:-1px}
.tisya-music-player.tisya-music-player small{font-size:13px;color:var(--muted);font-weight:400}
.tisya-music-player.tisya-music-player input,.tisya-music-player.tisya-music-player select,.tisya-music-player.tisya-music-player textarea{min-width:0;accent-color:var(--gold);font:inherit;border:1px solid #b2be9144;border-radius:6px;background:#06271f;color:var(--ink);padding:10px 11px;max-width:100%}
.tisya-music-player.tisya-music-player textarea{width:100%;height:112px;resize:vertical;line-height:1.8;margin-top:9px;font-size:15px}
.tisya-music-player.tisya-music-player input::placeholder,.tisya-music-player.tisya-music-player textarea::placeholder{color:#a6bcae}
.tisya-music-player.tisya-music-player .ico{width:42px;min-height:44px}
.tisya-music-player.tisya-music-player .gold,.tisya-music-player.tisya-music-player .hint,.tisya-music-player.tisya-music-player .full,.tisya-music-player.tisya-music-player .soft,.tisya-music-player.tisya-music-player .web{color:var(--gold)}
.tisya-music-player.tisya-music-player .primary,.tisya-music-player.tisya-music-player .soft,.tisya-music-player.tisya-music-player .full,.tisya-music-player.tisya-music-player .picker{border-radius:12px 3px;border:1px solid #b79855a6;padding:0 14px;font-size:15px}
.tisya-music-player.tisya-music-player .primary{background:linear-gradient(110deg,#f5db9f,#e0b871);color:#14382d;font-weight:600;border:none;min-height:46px}
.tisya-music-player.tisya-music-player .primary:hover{color:#072017;background:#ffe3a9}
.tisya-music-player.tisya-music-player .primary .ic{color:inherit}
.tisya-music-player.tisya-music-player .full{width:100%;margin-top:16px}
.tisya-music-player.tisya-music-player .wide{width:calc(100% - 2 * var(--pad));margin:0 var(--pad) 20px}
.tisya-music-player.tisya-music-player .hint{text-align:center;color:var(--muted);font-size:13px;margin:10px auto 24px;padding:0 16px}
.tisya-music-player.tisya-music-player .actions{display:grid;grid-template-columns:1fr 1.35fr;gap:12px;margin-block:16px}
.tisya-music-player.tisya-music-player .field,.tisya-music-player.tisya-music-player summary{display:flex;align-items:center;gap:12px;min-height:57px;padding:6px 15px;justify-content:space-between;width:100%;font-size:15px}
.tisya-music-player.tisya-music-player .field+.field,.tisya-music-player.tisya-music-player .opt+.opt{border-top:1px solid var(--line)}
.tisya-music-player.tisya-music-player .field>span,.tisya-music-player.tisya-music-player summary span{flex:1;text-align:left;color:var(--ink);font-size:16px}
.tisya-music-player.tisya-music-player button.field{color:var(--gold)}
.tisya-music-player.tisya-music-player .field input,.tisya-music-player.tisya-music-player .field select{background:transparent;color:var(--gold);width:55%;text-align:right;text-align-last:right;border-color:transparent;padding-inline:2px;font-size:15px}
.tisya-music-player.tisya-music-player .field input{border-radius:0;border-bottom-color:#a39a6044}
.tisya-music-player.tisya-music-player option{background:#0a342b}
.tisya-music-player.tisya-music-player summary{cursor:pointer;list-style:none}
.tisya-music-player.tisya-music-player summary::-webkit-details-marker{display:none}
.tisya-music-player.tisya-music-player details[open] summary .ic:last-of-type{transform:rotate(180deg)}
.tisya-music-player.tisya-music-player summary small{color:var(--gold)}
.tisya-music-player.tisya-music-player .wish{background:linear-gradient(110deg,#33422c88,#20382d80);border-color:#bea26980}
.tisya-music-player.tisya-music-player .inner{border-top:1px solid var(--line);padding:16px;font-size:15px}
.tisya-music-player.tisya-music-player .inner h3{font-size:16px;color:var(--gold);margin:12px 0 6px}
.tisya-music-player.tisya-music-player .opt{display:flex;align-items:center;gap:10px;padding:10px 0;min-height:48px;font-size:14px}
.tisya-music-player.tisya-music-player .opt input{margin:0;flex:none;width:17px;height:17px}
.tisya-music-player.tisya-music-player .land{height:clamp(155px,45cqw,220px);background:linear-gradient(0deg,#03261f,transparent 30%),linear-gradient(90deg,#04241E 0%,#04241ef2 30%,#04241ea6 49%,transparent 74%),var(--im) right 25%/68% auto no-repeat;display:flex;flex-direction:column;align-items:start;justify-content:center;padding:8px 6.5% 0;gap:9px}
.tisya-music-player.tisya-music-player .land small,.tisya-music-player.tisya-music-player .scene small{letter-spacing:.17em;color:var(--gold)}
.tisya-music-player.tisya-music-player .land strong{max-width:78%;font:36px/1.2 var(--tisya-title-font,serif);letter-spacing:.08em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 2px 10px #06251d}
.tisya-music-player.tisya-music-player .land span{font-size:14px;color:#d7e3d2}
.tisya-music-player.tisya-music-player .land+section{margin-top:10px}
.tisya-music-player.tisya-music-player .switch{min-height:44px;width:48px;justify-content:center;position:relative;color:var(--gold)}
.tisya-music-player.tisya-music-player .switch:before{content:'';display:block;width:42px;height:22px;border-radius:25px;background:#071f1b;border:1px solid #688479}
.tisya-music-player.tisya-music-player .switch i{position:absolute;left:6px;width:16px;height:16px;border-radius:50%;background:#94a99a;transition:transform .16s}
.tisya-music-player.tisya-music-player .switch[aria-checked=true]:before{background:#e5bf77;border-color:#ffe1a6}
.tisya-music-player.tisya-music-player .switch[aria-checked=true] i{transform:translateX(20px);background:#103a2e}
.tisya-music-player.tisya-music-player .switches .field{min-height:48px;padding:2px 13px}
.tisya-music-player.tisya-music-player .switches{margin-top:15px;margin-bottom:0}
.tisya-music-player.tisya-music-player .stage{position:relative;isolation:isolate;padding:0 var(--pad);text-align:center;overflow:hidden}
.tisya-music-player.tisya-music-player .stage:before{content:'';position:absolute;inset:0;z-index:-1;background:var(--cover) center 66%/cover;opacity:.3;mask-image:linear-gradient(transparent,#000 28%,#0005 66%,transparent 90%);filter:blur(5px)}
.tisya-music-player.tisya-music-player .recordspace{height:clamp(155px,47cqw,216px);display:grid;place-items:center;margin:0 0 2px}
.tisya-music-player.tisya-music-player .sleeve{width:65%;height:80%;position:relative;display:block;filter:drop-shadow(0 7px 11px #00120fac)}
.tisya-music-player.tisya-music-player .album,.tisya-music-player.tisya-music-player .record{display:block;position:absolute;top:0;aspect-ratio:1;height:100%}
.tisya-music-player.tisya-music-player .album{left:0;background:var(--cover) center/cover;border-radius:3px;box-shadow:inset 0 0 0 1px #ffd3847a,6px 0 7px #0008}
.tisya-music-player.tisya-music-player .album:before{content:'';position:absolute;inset:6px;border:1px solid #efd59660}
.tisya-music-player.tisya-music-player .record{right:0;border-radius:50%;background:repeating-radial-gradient(circle,transparent 0 2px,#b7ab8240 2.4px 2.75px),conic-gradient(#111916,#354a40 12%,#0c1511 21%,#1b241f 33%,#776a44 36%,#23251c 39%,#101916 50%,#4a5749 62%,#101916 71%,#776a44 86%,#101916);border:1px solid #a38b52;animation:tisya-record-spin 14s linear infinite paused}
.tisya-music-player.tisya-music-player .record:after{content:'';position:absolute;inset:32%;border-radius:50%;background:radial-gradient(#09261d 10%,#d1a858 11%,#e8c47e 60%,#856335 62% 64%,#e7ce8e 65%);box-shadow:0 0 0 4px #101914}
.tisya-music-player.tisya-music-player .playing .record{animation-play-state:running}
@keyframes tisya-record-spin{to{transform:rotate(1turn)}}
.tisya-music-player.tisya-music-player .songname{font:26px/1.2 var(--tisya-title-font,serif);letter-spacing:.065em;text-shadow:1px 2px 8px #00110d}
.tisya-music-player.tisya-music-player .artist,.tisya-music-player.tisya-music-player .subline,.tisya-music-player.tisya-music-player .songname,.tisya-music-player.tisya-music-player .track span,.tisya-music-player.tisya-music-player .mini span,.tisya-music-player.tisya-music-player .asset span,.tisya-music-player.tisya-music-player .hit span,.tisya-music-player.tisya-music-player .asset small,.tisya-music-player.tisya-music-player .track small{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;min-width:0}
.tisya-music-player.tisya-music-player .artist{color:#c5d2bb;font-size:13px;margin:6px 0 2px;letter-spacing:.1em}
.tisya-music-player.tisya-music-player .seekrow,.tisya-music-player.tisya-music-player .fader{display:flex;align-items:center;gap:12px;justify-content:space-between}
.tisya-music-player.tisya-music-player .seekrow small,.tisya-music-player.tisya-music-player .track small:last-child,.tisya-music-player.tisya-music-player output{font:12px/1.35 system-ui;color:#d5d9c5;font-variant-numeric:tabular-nums}
.tisya-music-player.tisya-music-player input[type=range]{appearance:none;display:block;cursor:pointer;flex:1;margin:0;padding:0;border:0;height:33px;background:linear-gradient(to right,var(--gold) var(--value,0%),#82958266 var(--value,0%)) center/100% 3px no-repeat}
.tisya-music-player.tisya-music-player input[type=range]::-webkit-slider-thumb{appearance:none;background:#ffe1a4;box-shadow:0 0 6px #dab9756b;border-radius:100%;width:11px;height:11px}
.tisya-music-player.tisya-music-player .deck,.tisya-music-player.tisya-music-player .links,.tisya-music-player.tisya-music-player .tools,.tisya-music-player.tisya-music-player .inventory,.tisya-music-player.tisya-music-player .caption,.tisya-music-player.tisya-music-player .mini,.tisya-music-player.tisya-music-player .tabs,.tisya-music-player.tisya-music-player .hit,.tisya-music-player.tisya-music-player .composer,.tisya-music-player.tisya-music-player .speaker,.tisya-music-player.tisya-music-player .track{display:flex;align-items:center;justify-content:space-between}
.tisya-music-player.tisya-music-player .deck{padding:0 3%;margin:2px 0 7px}
.tisya-music-player.tisya-music-player .deck button:nth-child(2) svg,.tisya-music-player.tisya-music-player .deck button:nth-child(4) svg{width:25px;height:25px}
.tisya-music-player.tisya-music-player .central{border-radius:50%;width:52px;height:52px;background:#f1d08b;box-shadow:0 0 0 3px #08271f,0 0 0 4px #c5a66b66}
.tisya-music-player.tisya-music-player .central .ic{color:#0c3329}
.tisya-music-player.tisya-music-player .central:active{background:#fff3c3}
.tisya-music-player.tisya-music-player .loved svg{fill:currentColor}
.tisya-music-player.tisya-music-player .links{justify-content:space-around;font-size:14px;color:#e8dabc}
.tisya-music-player.tisya-music-player .links svg,.tisya-music-player.tisya-music-player .web svg,.tisya-music-player.tisya-music-player .inventory svg{width:18px;height:18px}
.tisya-music-player.tisya-music-player .tabs{flex-wrap:wrap;gap:0 clamp(10px,4cqw,23px);border-bottom:1px solid var(--line);justify-content:start;min-height:44px}
.tisya-music-player.tisya-music-player .tabs button{position:relative;color:#c1d2c1;font-size:16px;letter-spacing:.06em}
.tisya-music-player.tisya-music-player .tabs .selected{color:var(--gold);font-weight:600}
.tisya-music-player.tisya-music-player .tabs .selected:after{position:absolute;content:'';height:2px;bottom:-1px;left:0;right:0;background:var(--gold)}
.tisya-music-player.tisya-music-player .tabs button.web{margin-left:auto;font-size:14px;color:var(--gold);letter-spacing:0}
.tisya-music-player.tisya-music-player .queue{margin-top:3px!important}
.tisya-music-player.tisya-music-player .track{border-bottom:1px solid #daca8a21;gap:5px;min-height:65px}
.tisya-music-player.tisya-music-player .track>button:first-child,.tisya-music-player.tisya-music-player .mini .summary{display:flex;text-align:left;gap:12px;flex:1;min-width:0;justify-content:start;padding-block:8px}
.tisya-music-player.tisya-music-player .track img,.tisya-music-player.tisya-music-player .mini img,.tisya-music-player.tisya-music-player .speaker img{width:44px;height:44px;object-fit:cover;border-radius:7px 2px;border:1px solid #fdd79152}
.tisya-music-player.tisya-music-player .track span,.tisya-music-player.tisya-music-player .mini span{flex:1;line-height:1.45}
.tisya-music-player.tisya-music-player .track span small:last-child,.tisya-music-player.tisya-music-player .mini small,.tisya-music-player.tisya-music-player .asset small,.tisya-music-player.tisya-music-player .hit small{display:block;font:13px/1.4 var(--tisya-global-font,serif);color:var(--muted);margin-top:4px}
.tisya-music-player.tisya-music-player .track .ico{width:27px}
.tisya-music-player.tisya-music-player .track.active span{color:var(--gold)}
.tisya-music-player.tisya-music-player .track .ic{width:15px;height:15px;opacity:.85}
.tisya-music-player.tisya-music-player .bars{display:flex;height:20px;align-items:center;gap:3px}
.tisya-music-player.tisya-music-player .bars b{width:2px;height:40%;background:var(--gold);animation:tisya-player-beats .65s ease-in-out infinite alternate paused}
.tisya-music-player.tisya-music-player .bars b:nth-child(2){height:85%;animation-delay:-.31s}
.tisya-music-player.tisya-music-player .bars b:nth-child(3){height:65%;animation-delay:-.56s}
.tisya-music-player.tisya-music-player .bars b:last-child{animation-delay:-.23s}
.tisya-music-player.tisya-music-player .playing .bars b{animation-play-state:running}
@keyframes tisya-player-beats{0%{transform:scaleY(.55)}100%{transform:scaleY(1.35)}}
.tisya-music-player.tisya-music-player .lyrics{position:relative;width:100%;height:100%;overflow:auto;scrollbar-width:none;mask-image:linear-gradient(transparent,#000 21% 79%,transparent);padding-block:75px;scroll-behavior:smooth}
.tisya-music-player.tisya-music-player .verse{display:block;width:100%;padding:7px 4px;min-height:36px;text-align:center;color:#c4d3c7;font-size:15px;transition:color .2s}
.tisya-music-player.tisya-music-player .verse.now{color:#ffe09c;text-shadow:0 1px 8px #ffdc733d;font-size:17px}
.tisya-music-player.tisya-music-player .fader{min-height:52px}
.tisya-music-player.tisya-music-player .fader output{width:30px;text-align:right}
.tisya-music-player.tisya-music-player .mini{padding:3px 4% 2px 5%;height:70px}
.tisya-music-player.tisya-music-player .mini .summary{gap:10px}
.tisya-music-player.tisya-music-player .mini .ico{width:36px}
.tisya-music-player.tisya-music-player .mini .ico:last-child{margin-left:3px}
.tisya-music-player.tisya-music-player .mini .ico:nth-of-type(3){border-radius:50%;min-height:32px;width:32px;background:#f2d699}
.tisya-music-player.tisya-music-player .mini .ico:nth-of-type(3) .ic{width:19px;height:19px;color:#0c3329}
.tisya-music-player.tisya-music-player .mini small{color:#dfc78f}
.tisya-music-player.tisya-music-player input.smallseek{position:absolute;height:14px;bottom:-7px;left:0;right:0;width:100%;background-size:100% 2px}
.tisya-music-player.tisya-music-player input.smallseek::-webkit-slider-thumb{width:6px;height:6px}
.tisya-music-player.tisya-music-player .expanded{border-top:1px solid var(--line);padding:0 5% 4px}
.tisya-music-player.tisya-music-player .expanded .lyrics{height:clamp(113px,21vh,183px);padding-block:75px}
.tisya-music-player.tisya-music-player .blank{padding:26px 10px;grid-column:1/-1;text-align:center;color:var(--muted)}
.tisya-music-player.tisya-music-player dialog{padding:16px 18px 22px;background:#082c24;max-height:89dvh;scrollbar-width:thin}
.tisya-music-player.tisya-music-player dialog button{width:auto;border:0;border-radius:0;display:inline-flex;margin:0;background:none;color:inherit}
.tisya-music-player.tisya-music-player dialog .field{padding-inline:0}
.tisya-music-player.tisya-music-player .caption{margin-bottom:13px}
.tisya-music-player.tisya-music-player .caption .ico{width:32px}
.tisya-music-player.tisya-music-player dialog h2{font-size:23px;margin:0}
.tisya-music-player.tisya-music-player dialog h2:after{display:none}
.tisya-music-player.tisya-music-player dialog p{font-size:15px;margin:4px 0 12px}
.tisya-music-player.tisya-music-player dialog video,.tisya-music-player.tisya-music-player .preview{max-width:100%;max-height:28dvh;margin:auto}
.tisya-music-player.tisya-music-player .preview.small{width:95px;border-radius:8px}
.tisya-music-player.tisya-music-player dialog .tools{margin-block:16px 10px}
.tisya-music-player.tisya-music-player .picker{display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;cursor:pointer;margin:14px 0;position:relative}
.tisya-music-player.tisya-music-player .picker input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}
.tisya-music-player.tisya-music-player #hits{margin-top:12px;font-size:14px}
.tisya-music-player.tisya-music-player .hit{border-bottom:1px solid var(--line);min-height:58px;width:100%;text-align:left}
.tisya-music-player.tisya-music-player .fx{height:230px;background-size:cover;background-position:center 40%;mask-image:linear-gradient(#000 70%,transparent)}

.tisya-music-player.tisya-music-player .sleeve{width:min(72%,246px)}
.tisya-music-player.tisya-music-player .stage{padding:0}
.tisya-music-player.tisya-music-player .mini .summary{flex:1}
.tisya-music-player.tisya-music-player .songname{font-family:var(--tisya-title-font,serif)}
.tisya-music-player.tisya-music-player .links{font-size:14px}
.tisya-music-player.tisya-music-player .field,.tisya-music-player .switches{margin:0}
.tisya-music-player.tisya-music-player .switches{margin:14px 0 0}
.tisya-music-player.tisya-music-player .tm-mix summary{display:block;color:#efcc89}
.tisya-music-player.tisya-music-player .mini{height:64px}
.tisya-music-player.tisya-music-player .mini .ico:nth-of-type(3){min-height:32px}
.tisya-music-player.tisya-music-player .seek{min-height:0;box-shadow:none}
.tisya-music-player.tisya-music-player .seekrow{gap:9px}
.tisya-music-player.tisya-music-player .tools{gap:9px}
.tisya-music-player.tisya-music-player .tools input{flex:1}
.tisya-music-player.tisya-music-player .tools button{padding:0 10px}
.tisya-music-player.tisya-music-player dialog button{margin:0}
.tisya-music-player.tisya-music-player dialog button.full{margin-block:10px}
.tisya-music-player.tisya-music-player dialog label{display:grid;color:var(--ink)}
.tisya-music-player .tm-result{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 6px}
.tisya-music-player .tm-result .hit{display:flex;align-items:center;justify-content:space-between;gap:8px}
.tisya-music-player .tm-result .hit span{min-width:0;overflow-wrap:anywhere}
.tisya-music-player .tm-result .hit small{display:block;color:#becebf}
.tisya-music-player .tm-result a{grid-column:1/-1;justify-self:start;font-size:12px}
.tisya-music-player .hits>div{border-top:1px solid var(--line);padding:6px 0}
.tisya-music-player .recordspace{grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr)}
@container(min-width:665px){.tisya-music-player .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:27px}.tisya-music-player .recordspace{height:224px}.tisya-music-player .mini,.tisya-music-player .expanded{padding-inline:10%}}
@container(max-width:365px){.tisya-music-player .tabs{gap:12px}.tisya-music-player.tisya-music-player .mini .ico{width:30px}.tisya-music-player.tisya-music-player .mini{padding:2px 10px}.tisya-music-player .mini .summary{gap:7px}.tisya-music-player.tisya-music-player .sleeve{width:74%}}
@media(prefers-reduced-motion:reduce){.tisya-music-player *{animation:none!important;scroll-behavior:auto!important}}
`;
