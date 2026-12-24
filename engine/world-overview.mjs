// Overview rows are summaries. The existing controls keep ownership of writes.
export function mountWorldOverview({body,el,assetBase,world,latest,report,config,mainName,targetName,opening,themeLabel,
 controls,onConfigure,onRead,onBack,pending=false}){
 const root=el('section',null,'tisya-overview-main'),inside=el('div',null,'tisya-overview-inner');
 const img=(file,cls)=>{const node=el('img',null,cls);node.src=assetBase+file;node.alt='';return node};
 const button=(cls,action)=>{
  const node=el('button',null,'tisya-overview-'+cls);node.type='button';node.onclick=action;
  return node;
 };
 const drawer=el('section',null,'tisya-overview-details');
 const panels=new Map();
 let previous=null,offset=0;
 function back(){
  if(drawer.hidden)return false;
  drawer.hidden=true;root.hidden=false;body.scrollTop=offset;
  previous?.focus({preventScroll:true});return true;
 }
 onBack(back);
 const heading=el('h3'),done=button('done',back);
 done.textContent='完成';
 const bar=el('div',null,'tisya-overview-heading');bar.append(heading,done);drawer.append(bar);drawer.hidden=true;
 function open(key,from){
  offset=body.scrollTop;previous=from;
  for(const [id,pane] of panels)pane.hidden=key!==id;
  root.hidden=true;drawer.hidden=false;heading.textContent=key;
  body.scrollTop=0;done.focus({preventScroll:true});
 }
 const cover=el('div',null,'tisya-overview-cover');
 const link=button('world',()=>open('世界线与存档',link));
 const name=el('strong',world?.name||'本档世界'),state=el('span');
 function identity(world){
 name.textContent=world?.name||'本档世界';
 name.title=name.textContent;
 state.replaceChildren();link.replaceChildren();
 state.append(img('archive.png'),world?.linked?'已关联存档书':world?.kind==='choice'?'待确认所属世界':world?.kind==='character'?'已识别角色书':world?'当前会话':'尚未进入聊天');
 link.append(name,state,el('small',latest?.date||(!world?'进入聊天后查看':world.kind==='choice'?'可在管理中确认身份':'设定随故事逐步补全')));
 }
 if(pending){
  link.disabled=true;
  state.setAttribute('role','status');
  state.textContent='正在核对当前存档…';
  link.append(name,state);
 }else identity(world);
 cover.append(img('sea.webp','tisya-overview-sea'),img('tisya.svg','tisya-overview-mark'),link);
 const feature=button('latest',onRead),meta=el('small');
 meta.append(img('ribbon.svg'),latest?'第 '+latest.ordinal+' 章':'章节',el('i'),latest?'最新':'暂无记录');
 feature.append(img(latest?'harbor.webp':'waves.png','tisya-overview-scene'),meta,
  el('strong',latest?.title||'故事还没开始'),el('span',latest?[latest.place,latest.clock].filter(Boolean).join('　')||'第 '+latest.floor+' 层':'第一条回复会收进这里。'));
 if(latest){const go=el('b','读本章');go.append(img('next.png'));feature.append(go)}
 inside.append(feature);
 function group(title,extra){
  const area=el('section'),line=el('div',null,'tisya-overview-heading');
  line.append(el('h3',title),img('section-rule.png'));
  if(extra){const more=button('more',extra);more.append('配置',img('next.png'));line.append(more)}
  area.append(line);inside.append(area);return area;
 }
 function row(area,icon,title,value,...nodes){
  const b=button('row',()=>open(title,b));
  b.dataset.overview=icon;
  b.append(img(icon+'.svg'),el('span',title),el('small',value),img('next.png'));
  area.append(b);
  const pane=el('div',null,'tisya-overview-editor');pane.hidden=true;
  pane.append(...nodes.filter(Boolean));drawer.append(pane);panels.set(title,pane);
 }
 root.append(cover,inside);body.append(root,drawer);
 let settings;
 function appearance(label,node){
  settings=group('世界设置');
  row(settings,'paint','主题与外观',label,node);
 }
 function populate({world,report,config,mainName,targetName,opening,themeLabel,controls,onConfigure}){
 if(pending){identity(world);link.disabled=false;}
 const people=group('世界与角色',onConfigure);
 row(people,'branch','世界线与存档',opening?.label||(config.worldline_ref?'当前世界线':'随故事建立'),...controls.line);
 row(people,'persona','主控',mainName||'未选择',...controls.identity);
 row(people,'talk','当前互动',targetName||'未选择',...controls.target);
 const count=config.focus_character_refs?.length||0;
 row(people,'fav','关注角色',count?count+' 人':'暂无关注',controls.watch);
 if(!settings)appearance(themeLabel,controls.appearance);
 else inside.insertBefore(people,settings);
 const enabled=controls.bio.querySelectorAll('input:checked').length;
 row(settings,'lotus','生理与繁育',enabled?'已开启 '+enabled+' 项':'未开启',controls.bio);
 row(settings,'box','整合包与资源',report.packages+' 个包 · '+report.resources+' 项资源',...controls.assets);
 }
 if(!pending)populate({world,report,config,mainName,targetName,opening,themeLabel,controls,onConfigure});
 return {populate,appearance,identity,failed(){state.textContent='存档暂不可用';}};
}

export const overviewStyle=`
.tisya-world-drawer .tisya-world-panel:is([data-tab=overview],[data-tab=chapters])>main{--wd-ink:var(--ivory);--wd-gold:var(--gold);--wd-muted:var(--jade);background:var(--base);padding:0;color:var(--ivory);color-scheme:dark;scrollbar-width:thin}
.tisya-world-drawer .tisya-world-panel .tw-dock{padding:7px 0 max(env(safe-area-inset-bottom),8px)}
.tisya-world-drawer .tisya-world-panel .tw-dock-action{height:56px;gap:5px}
.tisya-world-drawer .tisya-world-panel .tw-dock-action .tw-tab-marker{top:-13px}
.tisya-world-drawer .tisya-world-panel .tw-dock-action>.tw-art:last-of-type{height:26px;width:31px}
.tisya-world-drawer .tisya-world-panel :is(.tisya-overview-main,.tisya-overview-details){width:min(100%,450px);min-height:100%;container-type:inline-size;margin:auto;display:flex;flex-direction:column;color:var(--ivory);line-height:1.4}
.tisya-world-drawer .tisya-world-panel :is(.tisya-overview-main,.tisya-overview-details) [hidden],.tisya-world-panel :is(.tisya-overview-main,.tisya-overview-details)[hidden]{display:none!important}
.tisya-overview-main *,.tisya-overview-details *{box-sizing:border-box}
.tisya-world-drawer .tisya-world-panel .tisya-overview-main button,.tisya-world-drawer .tisya-world-panel .tisya-overview-heading button{border:none;padding:0;min-height:44px;color:inherit;background:none;box-shadow:none;border-radius:0;cursor:pointer;font:inherit;text-align:left;white-space:normal;margin:0;text-shadow:none}
.tisya-overview-main img{display:block;object-fit:contain;pointer-events:none}
.tisya-overview-cover{position:relative;height:clamp(124px,37.7cqw,175px);display:flex;align-items:center;padding-inline:6.2cqw;isolation:isolate}
.tisya-overview-cover .tisya-overview-sea{z-index:-2;position:absolute;width:100%;height:100%;inset:0;object-fit:fill}
.tisya-overview-mark{position:absolute;z-index:-1;right:5.2%;width:37%;top:42%;transform:translateY(-50%)}
.tisya-overview-cover:after{content:'';position:absolute;inset:0;z-index:-2;background:radial-gradient(ellipse 10.2cqw 6.1cqw at 76% 13.4%,#fce2a3c9,#bac67965 40%,transparent 100%)}
.tisya-world-panel .tisya-overview-world{transform:translateY(-2.25cqw);display:grid;justify-items:start;gap:5px;width:56%;min-width:0}
.tisya-world-panel .tisya-overview-world strong,.tisya-world-panel .tisya-overview-latest strong,.tisya-world-panel .tisya-overview-heading h3{font-family:var(--tisya-title-font,var(--tisya-global-font,serif));font-weight:400;text-shadow:none}
.tisya-overview-world strong{font-size:clamp(28px,9cqw,42px);letter-spacing:.05em;line-height:1.22;color:#fff4ce}
.tisya-overview-main :is(strong,small,.tisya-overview-latest span){display:block;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tisya-overview-world span{display:flex;gap:7px;align-items:center;font-size:14px;color:var(--gold)}
.tisya-overview-world span img{width:20px;height:18px}
.tisya-overview-world small{font-size:clamp(11px,3.17cqw,14px);color:#c8d8c7;line-height:1.55}
.tisya-overview-inner{margin-inline:5.3cqw;flex:1;display:flex;flex-direction:column;padding:12px 0 13px;justify-content:space-evenly;gap:7px}
.tisya-world-drawer .tisya-world-panel .tisya-overview-main button.tisya-overview-latest{position:relative;display:block;width:100%;overflow:hidden;isolation:isolate;border:1px solid #bdb37d80;border-radius:17px 4px 17px 4px;min-height:clamp(110px,30cqw,132px);padding:10px 15px;box-shadow:inset 0 0 22px #001512ab}
.tisya-overview-latest .tisya-overview-scene{position:absolute;inset:0;height:100%;width:100%;z-index:-2;object-fit:cover}
.tisya-overview-latest:before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#011e17ee,#021f18c0 33%,#041b1715 66%,transparent)}
.tisya-overview-main .tisya-overview-latest small{display:flex;align-items:center;gap:8px;color:var(--gold);font-size:13px;letter-spacing:.05em}
.tisya-overview-latest small img{width:14px;height:17px}
.tisya-overview-latest small i{width:1px;height:11px;background:#e0c180a6}
.tisya-overview-latest strong{font-size:clamp(20px,6.25cqw,28px);line-height:1.32;letter-spacing:.035em;margin:6px 0;text-shadow:0 1px 6px #001911}
.tisya-overview-main .tisya-overview-latest span{font-size:13px;color:#d3e2d2;width:77%}
.tisya-overview-latest b{position:absolute;right:11px;bottom:11px;display:flex;align-items:center;color:#ffe3a6;font-size:13px;font-weight:400;gap:5px;text-shadow:0 1px 4px #000,0 0 9px #000}
.tisya-overview-latest b img,.tisya-overview-heading button img{height:12px;width:8px}
.tisya-overview-heading{display:flex;align-items:center;gap:12px;min-height:44px}
.tisya-world-drawer .tisya-world-panel .tisya-overview-heading h3{font-size:22px;letter-spacing:.06em;white-space:nowrap;color:var(--ivory);padding:0;margin:0;border:0;background:none}
.tisya-overview-heading>img{width:auto;min-width:0;flex:1;height:10px;object-fit:fill}
.tisya-world-drawer .tisya-world-panel .tisya-overview-heading button{display:flex;gap:6px;align-items:center;color:var(--gold);font-size:14px;margin-left:auto}
.tisya-world-drawer .tisya-world-panel .tisya-overview-main button.tisya-overview-row{position:relative;display:grid;grid-template-columns:23px auto minmax(0,1fr) 10px;align-items:center;gap:11px;width:100%;min-height:clamp(45px,11.67cqw,54px);padding-inline:1px 3px;font-size:16px}
.tisya-overview-row+.tisya-overview-row:before{content:'';height:1px;position:absolute;inset:0 1px auto 35px;background:linear-gradient(90deg,#b7b6833d,#cbbb8021)}
.tisya-overview-row small{font-size:14px;color:#c9d9c9;justify-self:end}
.tisya-overview-row img:first-child{width:22px;height:22px}
.tisya-overview-row img:last-child{height:14px;width:10px}
.tisya-world-panel .tisya-overview-main button:is(:focus-visible,:hover){color:var(--gold)}
.tisya-overview-details{padding:12px 20px 32px}
.tisya-overview-editor{padding-top:16px;border-top:1px solid #bda36975}
.tisya-world-drawer .tisya-world-panel .tisya-overview-editor :is(.tisya-world-card,fieldset){padding:0;border:0;box-shadow:none;background:none;color:var(--ivory)}
.tisya-world-drawer .tisya-world-panel .tisya-overview-editor :is(legend,h3,label,p){color:var(--ivory);margin:0 0 10px}
.tisya-overview-editor label{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;flex-wrap:wrap}
.tisya-world-drawer .tisya-world-panel .tisya-overview-editor :is(select,input,button){color:var(--ivory);max-width:100%;background:#104236;min-height:42px;border:1px solid #aa926d77;padding:5px 10px;border-radius:6px}
.tisya-world-drawer .tisya-world-panel .tisya-overview-editor input[type=checkbox]{height:21px;min-height:21px;width:21px;accent-color:#e8c47c}
@container(max-width:355px){.tisya-world-drawer .tisya-world-panel .tisya-overview-main button.tisya-overview-row{font-size:15px;gap:8px}.tisya-overview-row small{font-size:13px}}
@media(max-height:800px){.tisya-overview-cover{height:128px}.tisya-overview-inner{padding-block:9px;gap:3px}.tisya-world-drawer .tisya-world-panel .tisya-overview-main button.tisya-overview-row{min-height:44px}}
`;
