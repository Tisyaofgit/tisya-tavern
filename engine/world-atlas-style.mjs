export const atlasStyle=`:host{--bg:#042620;--dark:#001e19;--ink:#fcf2d8;--gold:#edc987;--dim:#b2c9be;--line:#ab9c633e;--font:var(--tisya-global-font,"Noto Serif CJK SC",serif);--art:var(--tisya-title-font,"Noto Serif CJK SC",serif);--pad:clamp(19px,5.85cqw,34px);color-scheme:dark}
*{box-sizing:border-box;min-width:0;-webkit-tap-highlight-color:transparent;scrollbar-width:thin;scrollbar-color:#8e996765 transparent}
:host{margin:0;background:#041b17;color:var(--ink);font:16px/1.55 var(--font);-webkit-text-size-adjust:100%}
 :host,button,input{font-variant-numeric:tabular-nums}
button,input{color:inherit;font:inherit;border:0;background:none;padding:0}
button,summary{cursor:pointer;min-height:44px;touch-action:manipulation}
button:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
button:active{filter:brightness(1.16)}
img,svg{display:block;pointer-events:none;flex:none}
h1,h2,h3,h4,p,blockquote,figure,dd,dl{margin:0;font-weight:400}
b,strong,em,i{font-weight:400;font-style:normal}
.app{width:min(100%,620px);height:100%;background:var(--bg);margin:auto;box-shadow:0 0 100px #0004}
.frame{height:100%;display:flex;flex-direction:column;isolation:isolate}
main{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;outline:none;overflow-wrap:anywhere}
aside{display:none}
.ico{width:20px;height:20px;fill:none;stroke:currentColor;stroke-linejoin:round;stroke-linecap:round;stroke-width:1.55}
[hidden]{display:none!important}
.pic{--x:0%;--y:0%;position:relative;display:block;overflow:hidden;isolation:isolate;flex:none;background:#0d352e}

.pic img{width:100%;height:100%;object-fit:cover;display:block}
.volume .pic img{width:98%;margin-left:6%;object-position:50% 34%;mask-image:linear-gradient(90deg,transparent,#000 36%)}
.volume .pic.p0 img{object-position:50% 23%}
.none{background:radial-gradient(ellipse at bottom,#c6b57723,transparent 72%),var(--sea) center bottom/100% auto no-repeat,var(--dark);display:grid;place-items:center;color:#d1b473}
.none .ico{width:34%;height:34%;opacity:.8}
.shelf{padding:0 4.9% 28px}
.topline{display:flex;align-items:center;justify-content:space-between;min-height:81px;gap:12px}
.switch{font:24px var(--art);gap:8px}
.switch .ico:last-child{width:15px}
.lookup{font-size:14px;letter-spacing:.02em;gap:9px;color:var(--dim);border:1px solid #a69b624d;border-radius:30px;padding:0 17px;background:#183e33}
.books{display:grid;gap:16px}
.volume{height:clamp(121px,35cqw,172px);border:1px solid #c2ae6d8a;border-radius:20px 4px;overflow:hidden;position:relative;isolation:isolate;background:#092922;text-align:left}
.volume .pic{position:absolute;inset:0 0 0 18%;z-index:-2}
.volume:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#07251f 0%,#07251ff7 20%,#07251fc2 36%,#07251f45 61%,#07251f04 87%),linear-gradient(0deg,#01181142,transparent 65%)}
.vol{display:grid;align-content:center;gap:9px;padding:0 7%}
.vol b{font:clamp(25px,7cqw,33px) var(--art);letter-spacing:.03em;text-shadow:0 1px 6px #001e19}
.vol small{display:flex;align-items:center;gap:12px;font-size:14px;color:var(--gold)}
.vol small:after{content:'';width:37px;height:1px;background:linear-gradient(90deg,#c1a46799,transparent)}
article{padding:0 var(--pad) 36px;margin:0 auto}
.lookupPage,.list{padding-top:14px}
.label{display:grid;text-align:left;gap:3px;flex:1}
.label b{line-height:1.45}
.label small,.sample{color:var(--dim);font-size:14px}
.sample{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.7}
.entry,.rowlink{width:100%;display:flex;align-items:center;gap:16px;padding:19px 0;border-bottom:1px solid var(--line);text-align:left}
.entry .pic,.rowlink .pic{width:clamp(78px,23cqw,110px);aspect-ratio:1;border-radius:13px 2px;box-shadow:0 0 0 1px #e3be784a}
.entry .label b{font:24px/1.4 var(--art)}
.entry .label small{color:var(--gold);font-size:13px;letter-spacing:.04em}
.entry .ico,.rowlink>.ico{color:var(--gold);width:16px}
.type0 .entry{display:grid;position:relative;isolation:isolate;min-height:155px;padding:18px 8%;border:1px solid #bda56991;border-radius:19px 3px;overflow:hidden;background:#0b322a;margin:10px 0 21px}
.type0 .entry .pic:not(.none){position:absolute;right:0;width:66%;height:100%;mask-image:linear-gradient(90deg,transparent 0%,#000 50%);z-index:-1}
.type0 .entry .none{position:absolute;inset:0;width:100%;height:100%;z-index:-1;place-items:center end;padding-right:12px}
.type0 .entry .label{display:flex;flex-direction:column-reverse;gap:12px}
.type0 .entry small{font-size:15px;text-shadow:0 1px 4px #011d17}
.type0 .entry .label b{font-size:29px;text-shadow:0 1px 4px #011d17}
.type0 .entry>.ico{display:none}
.rowlink{gap:14px;padding:15px 0}
.rowlink:last-child{border-bottom:0}
.rowlink .pic{width:57px;border-radius:10px 2px}
.rowlink .label b{font-size:18px}
.field{display:flex;align-items:center;gap:12px;padding:0 16px;border-radius:12px 3px;border:1px solid #c4af6670;background:#0e342c;color:var(--gold);margin:10px 0 16px}
.field input{flex:1;height:49px;color:var(--ink);outline:none}
.field input::placeholder{font-size:14px;color:var(--dim)}
.strip{color:var(--gold);font-size:14px;margin:15px 0 5px}
.hero{display:flex;align-items:flex-end;position:relative;isolation:isolate;min-height:clamp(215px,64cqw,320px);padding:28px var(--pad) 20px;background:#072921}
.hero .pic{position:absolute;inset:0;z-index:-2;--cy:52%}
.hero:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(0deg,var(--bg),#02241edf 15%,#001b1473 34%,transparent 62%),linear-gradient(65deg,#001d1780,transparent 54%)}
.herotext{display:grid;gap:8px;color:#ffefd0;text-shadow:0 2px 6px #001c16}
.herotext small{color:#f9d38a;font-size:14px;letter-spacing:.08em}
h2{font:clamp(32px,9cqw,47px)/1.22 var(--art);letter-spacing:.045em}
.herotext div{font-size:16px;letter-spacing:.06em}
.hero.portrait{min-height:clamp(245px,72cqw,350px);padding-bottom:27px}
.portrait .pic{--cy:62%}
.hero.portrait:after{background:linear-gradient(0deg,var(--bg),#01231bd1 12%,#01231b33 43%,transparent 65%),linear-gradient(56deg,#001b15c9,transparent 62%)}
.relic{align-items:center;min-height:clamp(211px,62cqw,298px);background:#09231f}
.relic .pic{left:24%;--cy:50%;mask-image:linear-gradient(90deg,transparent,#000 42%);opacity:.97}
.relic .herotext h2{font-size:clamp(29px,8.5cqw,41px);max-width:5em}
.relic .herotext div{font-size:14px;color:var(--gold);max-width:8em}
.relic:after{background:linear-gradient(0deg,var(--bg),transparent 22%),linear-gradient(90deg,#02201cd1,#02201ca8 28%,transparent 72%)}
.hero.law{justify-content:center;min-height:clamp(230px,67cqw,320px);text-align:center}
.law .herotext div{color:#f4d397;font-size:14px;letter-spacing:.21em}
.law .pic{--cy:54%}
.law:after{background:linear-gradient(0deg,var(--bg),#032620d4 14%,#0326204a 44%,transparent 76%)}
.standard .pic,.station .pic{--cy:65%}
.hero.memory{padding-bottom:16px}
.hero.evidence{min-height:190px}
.hero.noart{min-height:186px}
.noart .none{justify-items:end}
.noart .none svg{width:25%}
.tabs,.filters{display:flex;gap:11px;align-items:center;justify-content:space-around;background:var(--bg);color:var(--dim);padding:0 var(--pad);font-size:16px}
.tabs{position:sticky;top:0;z-index:3;border-bottom:1px solid var(--line);box-shadow:0 8px 18px -12px #00100d}
.tabs button,.filters button{min-height:52px;position:relative;padding:0 2px;white-space:nowrap}
.tabs button[aria-pressed=true],.filters button[aria-pressed=true]{color:var(--gold)}
.tabs button[aria-pressed=true]:after,.filters button[aria-pressed=true]:after{content:'';position:absolute;bottom:0;left:0;width:100%;height:2px;background:#d5b26b}
.filters{margin-bottom:5px;justify-content:flex-start;gap:18px;padding:0;flex-wrap:wrap;border-bottom:1px solid var(--line)}
.filters button{min-height:42px;font-size:15px}
article p{font-size:17px;line-height:1.96;letter-spacing:.025em;color:#ecead7;white-space:pre-line}
article p+p{margin-top:.75em}
.part{margin:27px 0 14px}
.part h3{position:relative;font:23px/1.5 var(--art);display:flex;align-items:center;gap:9px;color:var(--gold);margin:0 0 12px;letter-spacing:.055em}
h3 .ico{height:17px;width:17px;fill:#bea05533;stroke-width:1.3}
h3:after{content:'';height:1px;flex:1;margin-left:5px;background:linear-gradient(90deg,#c5ac6766,transparent)}
article .lead{margin-top:14px;line-height:1.96;font-size:17px}
.attr{padding:13px 0;border-bottom:1px solid var(--line);display:flex;align-items:baseline;gap:17px;font-size:16px;line-height:1.85}
.attr:last-child{border-bottom:0}
.attr dt{width:4.3em;color:var(--dim);flex:none;font-size:15px;display:flex;align-items:center;gap:8px}
.attr dt .ico{color:var(--gold);width:18px}
.attr dd{flex:1;white-space:pre-line}
blockquote{font:23px/1.75 var(--art);color:#f3daaa;margin:17px 0 28px;padding:6px 0 6px 19px;border-left:2px solid #c3a36099}
.tie,.witness{margin-bottom:24px}
.tie p,.witness p{margin:14px 0}
.timeline{padding:5px 0 8px 18px;margin:28px 0;border-left:1px solid #bc985555}
.timeline button{display:grid;gap:10px;position:relative;width:100%;text-align:left;padding:5px 4px 22px}
.timeline button:before,.thread .part:before{content:'';position:absolute;left:-23px;top:12px;transform:rotate(45deg);background:var(--gold);height:9px;width:9px}
.timeline button b{font:22px/1.45 var(--art);display:flex;justify-content:space-between;align-items:center}
.timeline small,.timeline .ico{color:var(--gold)}
.timeline p{font-size:16px;color:var(--dim)}
.route{width:100%;display:grid;gap:8px;text-align:left;padding:16px 0;border-bottom:1px solid var(--line)}
.routeLine{display:flex;gap:11px;align-items:center;color:var(--gold)}
.routeLine b{flex:1;color:var(--ink);font-size:18px}
.routeLine em{font-size:14px}
.route small{color:var(--dim);font-size:14px;margin-left:31px;line-height:1.7}
.meter,.measure{display:flex;background:linear-gradient(100deg,#19453877,#1d473652);border:1px solid var(--line);border-radius:11px 3px;align-items:center;justify-content:space-around;gap:12px;margin:22px 0;padding:14px 15px;color:var(--gold);font-size:15px}
progress{flex:1;height:6px;appearance:none;background:#011b16;border:none;border-radius:5px;overflow:hidden}
progress::-webkit-progress-bar{background:#011b16}
progress::-webkit-progress-value{background:linear-gradient(90deg,#67b69b,#f2d28c)}
progress::-moz-progress-bar{background:#d5c381}
.transfer{display:grid;gap:12px;border-bottom:1px solid var(--line);padding:23px 0}
.transfer b{display:flex;gap:15px;align-items:center;font:23px var(--art)}
.transfer .ico,.transfer small{color:var(--gold)}
.measure{font-size:14px;text-align:center;gap:0;padding-inline:0}
.measure span{flex:1;border-left:1px solid var(--line);color:var(--dim)}
.measure span:first-child{border:none}
.measure b{display:block;font:22px var(--font);color:var(--ink);margin-top:5px}
.tier,.register{padding:6px 0 12px;border-bottom:1px solid var(--line)}
summary{list-style:none;display:flex;align-items:center;gap:13px;color:#ffefc8;font-size:18px}
summary::-webkit-details-marker{display:none}
summary .ico{margin-left:auto;color:var(--gold)}
details[open] summary .ico{transform:rotate(180deg)}
summary i{width:28px;text-align:center;line-height:28px;color:var(--gold);border-radius:50%;border:1px solid #d4b37088;font:18px/28px Georgia,serif}
details p{padding:11px 0}
.edict{text-align:center;padding:10px 0 23px;border-bottom:1px solid var(--line)}
.edict small{display:flex;align-items:center;justify-content:center;gap:8px;color:#c9dace;font-size:14px}
.edict small .ico{color:var(--gold);width:17px}
.edict p{font:24px/1.75 var(--art);color:#fff0c7;margin-top:13px}
.clauses .attr{display:block;padding:15px 0}
.clauses dt{color:#e2c78f;margin-bottom:5px}
.clauses dd{font-size:17px;line-height:1.9}
.thread{border-left:1px solid #b4a46d69;padding-left:19px;margin:29px 0 0 5px}
.thread .part{position:relative;margin:0 0 22px}
.thread h3 .ico{display:none}
.thread .part:before{left:-24px;top:13px}
.thread h3:after{display:none}
.slip{margin:8px 0 28px;background:linear-gradient(115deg,#f3e9ca,#e2dbba);border-radius:3px 13px 3px 13px;padding:17px 21px 23px;box-shadow:0 5px 17px #02191360;color:#1f3b30}
.slip>div,.slip span{display:flex;align-items:center;justify-content:space-between;gap:8px}
.slip>div{margin-bottom:17px}
.slip b{color:#913d28;font-size:14px;border:1px solid;border-radius:3px;transform:rotate(-5deg);padding:1px 8px}
.slip p{background:repeating-linear-gradient(transparent,transparent 34px,#8a835343 34px,#8a835343 35px);line-height:35px;color:#1a352d}
.registerhead{padding:25px 0 0}
.registerhead small{color:var(--gold)}
.registerhead h2{margin-top:10px;font-size:29px}
.register{margin-top:16px}
.register summary{font:22px var(--art);color:var(--gold)}
.register .attr{display:block}
.register .attr dt{width:auto;color:#c3c7a6;margin:0 0 5px}
.revision .attr{display:block}
.note{font-size:15px;color:var(--dim);margin-top:21px;line-height:1.9}
@container(max-width:359px){
 :host{--pad:17px}.label small{font-size:13px}.tabs,.filters{font-size:15px;gap:10px}.attr{gap:13px}h1{font-size:23px}
 .entry,.rowlink{gap:11px}.lookup{padding:0 13px;font-size:13px}.switch{font-size:21px}
 .hero.relic .pic{left:18%}.type0 .entry{min-height:139px}.hero{padding-bottom:15px}
}
@container(min-width:820px){
 .app{width:min(1120px,100%);display:grid;grid-template-columns:242px minmax(0,1fr)}
 aside{display:flex;flex-direction:column;gap:4px;padding:24px 17px;background:#03211c;border-right:1px solid var(--line);overflow:auto}
 .sideHead{font:30px var(--art);padding:12px 15px 23px}
 aside button{display:flex;align-items:center;justify-content:space-between;text-align:left;padding:0 15px;border-radius:6px}
 aside button small{color:var(--gold)}
 aside .switch{align-self:stretch;font-size:21px;background:#0f3c32}
 aside .lookup{background:none;border:0;justify-content:start;padding:0 15px;margin:7px 0 16px}
 aside [aria-pressed=true]{background:#1c4034;color:var(--gold)}
 .shelf{padding:30px}.topline{display:none}.books{grid-template-columns:repeat(2,minmax(0,1fr));gap:21px}
 .volume{height:clamp(150px,17cqw,183px)}.vol b{font-size:28px}
 .hero{padding:42px max(38px,calc((100% - 672px)/2)) 27px}
 .hero.portrait{min-height:388px}.hero.portrait .pic{left:21%;--cy:64%;mask-image:linear-gradient(90deg,transparent,black 41%)}
 .hero.relic .pic{left:33%;--cy:49%}
 .hero.law .pic{--cy:55%}
 .hero .herotext h2{font-size:41px}
 .detail article,.record article,article.list,article.lookupPage{max-width:750px}
 .tabs{gap:48px;justify-content:center}
 .type0 .entry{min-height:175px}.type0 .entry .pic{max-width:48%}
 article p{font-size:18px}
}
@media (hover:hover){button:hover,.entry:hover,summary:hover{color:#ffe1a7}.rowlink:hover,.entry:not(.type0 .entry):hover,.route:hover{background:#27473755}.volume:hover{border-color:#f5d58d}}
@media (prefers-reduced-motion:no-preference){button .pic{transition:filter .2s}button:hover .pic{filter:brightness(1.1)}}
.volume .pic{background:transparent}
.noart .none{padding-right:var(--pad)}
.noart .herotext{max-width:72%}
.hero.noart .none svg{width:21%;opacity:.47}
blockquote{font-size:22px;text-wrap:balance}
.hero.memory .herotext small{background:linear-gradient(90deg,#031a15b8,transparent);color:#fff2c7;font-family:var(--font);text-shadow:1px 1px 2px #001813,0 0 5px #000}
.transfer .to{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:6px;text-decoration-color:#bca26c82}
.register .attr dt,.revision .attr dt{width:auto}
.record .attr dd{line-height:1.94}
.tabs button{min-width:44px}
.type0 .entry small,.type0 .entry b{max-width:72%;line-height:1.55}
:host{display:block;width:100%;height:100%;container-type:inline-size;overflow:hidden}
.app{container-type:inline-size}
main{height:100%;container-type:inline-size}
.topline .switch,.sideHead,aside .switch{display:flex;overflow:hidden;align-items:center;gap:8px;overflow-wrap:anywhere;font:21px/1.45 var(--art)}
.topline .lookup{flex-shrink:0}
aside .switch{padding:10px 15px}
.lookup{display:flex;align-items:center;gap:6px}
.lookup .ico,.switch .ico{color:var(--gold)}
.pic img{object-position:50% 34%}
.pic.none svg{height:48px;width:42px}
.type0 .entry .pic:not(.none){inset-block:0}
.type0 .entry .pic img{object-position:50% 24%}
.quiet{padding:26px var(--pad);color:var(--dim);line-height:1.94}
.extra{margin:18px 0;display:flex;gap:10px;flex-wrap:wrap}
.extra img{width:calc(50% - 5px);border-radius:10px;max-height:220px;object-fit:contain}
.action,select{min-height:46px;min-width:0;max-width:100%;border:1px solid #b7a97977;border-radius:10px 3px;background:#143d32;color:var(--ink);padding:8px 16px;font:inherit}
.copy{display:grid;gap:14px}
.nextPage{width:100%;margin:20px 0}
.hero.noart{min-height:166px}
.noart .herotext{max-width:82%}
.noart.portrait .pic{left:0;mask-image:none}
.short{text-align:center;padding:34px 0}
@container(min-width:820px){.app{grid-template-columns:213px minmax(0,1fr)}}
`;
