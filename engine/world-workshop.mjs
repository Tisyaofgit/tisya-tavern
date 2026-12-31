import {worldAtlasData} from './world-atlas-data.mjs';
import {dossierDocument,renderDossier} from './atlas-transfer.mjs';
import {workshopActors,workshopObjectSources} from './workshop-actors.mjs';
import {needsGearReview,equipmentReview} from './atelier/equipment-migration.mjs';
import {workshopSession,workshopCodes} from './workshop-store.mjs';
const css=`
.tisya-world-drawer .tisya-world-panel[data-tab=workshop]>main{padding:0;background:#061e20!important;color:#faf0d4!important}
.tisya-workshop-home{max-width:630px;margin:auto;padding:15px clamp(12px,4cqw,24px) 30px;display:grid;gap:12px}
.tisya-workshop-home small,.tisya-workshop-stage small{font:13px/1.55 system-ui,sans-serif;color:#b8d2c8}
.tisya-workshop-home b{font:500 18px/1.55 var(--tisya-title-font,serif);color:#ffedc5}
.tisya-world-panel main .tisya-workshop-home button{display:flex;align-items:center;width:100%;gap:13px;text-align:left;background:#0e302e;color:#f6ce86;padding:13px 14px;border:1px solid #42605a;border-radius:12px;text-shadow:none;box-shadow:none}
.tisya-world-panel main .tisya-workshop-home button:is(:hover,:focus-visible){border-color:#f8cf83}
.tisya-workshop-home button>span{display:grid;flex:1;gap:3px}
.tisya-workshop-home button>img{width:43px;height:43px;object-fit:contain}
.tisya-world-panel main .tisya-workshop-home .tisya-workshop-hero{min-height:clamp(155px,42cqw,230px);position:relative;isolation:isolate;overflow:hidden;background:#132842;border-color:#97825c;padding:17px}
.tisya-workshop-hero>img:first-child{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2;image-rendering:pixelated}
.tisya-workshop-hero:before{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#071b2cee, #071b2cb8 30%,transparent 66%)}
.tisya-workshop-hero span b{font-size:24px;letter-spacing:.06em}
.tisya-workshop-hero span small{color:#ffdd96;letter-spacing:.15em}
.tisya-workshop-hero em{font:600 14px/1.4 system-ui;background:#ffe0a0;color:#352b28;border-radius:7px;padding:9px 14px;justify-self:start;margin-top:12px}
.tisya-workshop-soon{display:flex;gap:12px;padding:16px 2px;align-items:center;justify-content:space-between;border-top:1px solid #41605a;margin-top:5px}
.tisya-workshop-soon span{display:grid;gap:4px}.tisya-workshop-soon>small{border:1px solid #436762;padding:4px 9px;border-radius:20px;white-space:nowrap}
.tisya-world-panel main:has(.tisya-workshop-stage){overflow:hidden}
.tisya-workshop-stage{display:flex;flex-direction:column;height:100%;min-height:0}
.tisya-workshop-stage>div{display:flex;gap:7px;padding:6px 9px;align-items:center;border-bottom:1px solid #b8af7740}
.tisya-workshop-stage small{flex:1;text-align:center}
.tisya-workshop-stage iframe{border:0;min-height:0;flex:1;width:100%;background:#10182c}
.tisya-world-panel main .tisya-workshop-stage button{min-height:42px;font:15px/1.2 system-ui;background:#174640;color:#fff2d1;box-shadow:none}
.tisya-world-panel main .tisya-workshop-stage button:last-child{background:#ffda92;color:#193433}
`;
export function mountWorkshop(body,{assetBase,service,current,openEdition}){
 const doc=body.ownerDocument,win=doc.defaultView;
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(cls)n.className='tisya-workshop-'+cls;if(text)n.textContent=text;return n};
 const button=(text,run,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=run;return b};
 const style=el('style',css);
 let seq=0,disposed=false,app=null,timer,cancel,writing=false,task=Promise.resolve();
 let stats={stage:'empty',code:'OK',saves:0,changed:0};
 const diagnostic=()=>({...stats,flow:app?.flowReport?.()});
 function reset(){
  ++seq;cancel?.();cancel=null;win.clearTimeout(timer);app?.dispose();app=null;body.replaceChildren(style);body.scrollTop=0;
 }
 const requestLeave=()=>({allowed:!writing&&!app?.locked?.()&&!app?.dirty(),reason:writing?'工坊保存中':'工坊有未保存的修改'});
 async function confirmLeave(){
  if(writing||app?.locked?.())return false;
  if(app?.dirty()&&!win.confirm('离开工坊？未保存的地图、角色和经营进度将丢失。'))return false;
  reset();return true;
 }
 function home(message=''){
  reset();const page=el('section','','home');
  const card=(id,title,hint,icon,hero=false,run=()=>{task=launch(id)})=>{
   const b=button('',run,hero?'hero':'card'),art=el('img'),copy=el('span');
   art.src=assetBase+icon;art.alt='';b.dataset.workshop=id;
   if(hero)copy.append(el('small',hint),el('b',title),el('em','打开地图　›'));
   else copy.append(el('b',title),el('small',hint));
   b.append(art,copy);if(!hero)b.append(el('i','›'));
   page.append(b);
  };
  if(message)page.append(el('p',message));
  card('map','像素街景','造物之旅','atelier-harbor.svg',true);
  card('genesis','创世 · 主控写卡台','讨论、人物档案、逐栏审稿和定稿库','manage/identity.svg');
  if(openEdition)card('dossier','人物归档','选取旧定稿或试演人物，送回本世界图鉴与存档书','manage/identity.svg',false,()=>openEdition('local'));
  card('world','从一句话创世','写下点子，生成城镇和同行人','manage/packages.svg');
  card('init','角色初始化','读取本聊人物或用语料生成，再捏人和填档案','manage/identity.svg');
  card('hero','旅人手札','等级、背包、装备和委托','manage/resources.svg');
  card('town','街区经营','建造、居民、对练和投骰','manage/effects.svg');
  card('rules','世界规则','新开局的历法、物价、成长与 YAML','manage/bindings.svg');
  card('media','声画工坊','像素立绘、通用素材和本机连接','manage/resources.svg');
  const soon=el('div','','soon'),copy=el('span');
  copy.append(el('b','音色设计'),el('small','离线角色音色合成'));
  soon.append(copy,el('small','暂未开放'));page.append(soon,el('small','写卡台定稿可导入本世界图鉴。试演槽位不改动叙事档案。'));
  body.append(page);
 }
 async function launch(entry){
  reset();const id=seq,guard=service?.scope(),live=()=>!disposed&&id===seq&&current()&&guard===service?.scope();
  stats.stage='collecting';stats.code='OK';
  const wrap=el('div','','stage'),bar=el('div'),note=el('small','正在打开…'),frame=el('iframe');
  frame.title='造物之旅';note.role='status';
  const back=button('‹ 工坊',async()=>{if(await confirmLeave()&&!disposed)home()});
  const save=button('保存',()=>{if(!writing&&app)task=store()});save.disabled=true;
  bar.append(back,note,save);wrap.append(bar,frame);body.append(wrap);
  const session=service&&workshopSession({...service,live});
  function fail(error,fallback){
   const code=error?.code==='SAVE_CONFLICT'?'WORKSHOP_CONFLICT':error?.code;
   stats.code=workshopCodes.includes(code)?code:fallback;stats.stage=stats.code==='WORKSHOP_TIMEOUT'?'timeout':'error';
  }
  async function store(){
   if(!live())return;
   if(app.locked?.())return;
   if(app.editing()){note.textContent='先采用草稿或完成开局';return}
   writing=true;save.disabled=back.disabled=true;frame.inert=true;note.textContent='保存中…';
   try{
    const n=await session.save(app.snapshot());
    if(!live())return;
    app.saved();stats.saves++;stats.changed=n;stats.code='OK';stats.stage='available';note.textContent='已存到当前聊天';return true;
   }catch(error){
    if(!live())return;
    fail(error,'WORKSHOP_SAVE');note.textContent=stats.code==='WORKSHOP_CONFLICT'?'存档已变，请重试或重开':'保存失败，修改仍保留';
   }finally{writing=false;save.disabled=back.disabled=false;frame.inert=false}
  }
  try{
   const [module,data]=await Promise.race([
    Promise.all([service.load(),session.load()]),
    new Promise((_,reject)=>{cancel=()=>reject({code:'CHAT_CHANGED'});timer=win.setTimeout(()=>reject({code:'WORKSHOP_TIMEOUT'}),30000)})
   ]);
   if(!live())return;
   win.clearTimeout(timer);cancel=null;
   const open=(input,converted=false)=>{
    if(!live())return
    const winFrame=frame.contentWindow;
    const currentSnapshot=async()=>{
     if(!live())throw Object.assign(Error('聊天已切换'),{code:'CHAT_CHANGED'});
     const snapshot=await service.read();
     if(!live())throw Object.assign(Error('聊天已切换'),{code:'CHAT_CHANGED'});
     return snapshot;
    };
    const actorSheet=async id=>workshopActors((await currentSnapshot()).state,id);
    const objectSources=async(module,term,pick)=>workshopObjectSources(await currentSnapshot(),module,term,pick);
    // The same reader projection as the atlas. Only materialize selected roots,
    // checking visibility again when the author asks to copy them.
    const atlasSources=async selection=>{
     if(!live())throw Error('聊天已切换');
     const snapshot=await service.read();
     if(!live())throw Error('聊天已切换');
     const book=worldAtlasData(snapshot);
     const groups={world:'世界观',rule:'规则',person:'关联人物'};
     const rows=book.rows.filter(r=>r.root&&groups[r.type]);
     if(!selection)return rows.map(r=>({key:r.key,title:r.title,group:groups[r.type]}));
     return selection.map(item=>{
      const r=rows.find(x=>x.key===item.key&&x.title===item.title);
      if(!r)throw Error('图鉴已变化，请重选参考');
      return renderDossier(dossierDocument(book,r.key,false),'md').trim();
     });
    };
    const openWorldEdition=openEdition&&((uid,record)=>{
     if(!live()||writing||app.locked?.())return
     task=(async()=>{
      if(!await store()||!live())return
      try{await openEdition(session.editionTarget(uid,record))}
      catch{if(live())note.textContent='定稿已保存，请从当前世界图鉴载入'}
     })()
    })
    app=module.openAtelier(winFrame,{entry,openWorldEdition,actorSheet,objectSources,atlasSources,genesisAI:service.genesisAI?.(live),genesisBanner:assetBase+'genesis-serpents.webp',readGenesisSheet:service.readGenesisSheet,genesis:service.genesis,creationBooks:service.creationBooks?.(),data:input,converted,media:service.media,player:service.player,tagFacts:service.tagFacts,current:live,roles:service.roles,name:service.name(),save:()=>save.click(),changed:()=>{note.textContent='未保存'}});
    save.disabled=false;stats.stage='available';stats.code='OK';note.textContent=converted?'装备已合并，尚未保存':input?'已读取本档':'新旅程';
   }
   if(!needsGearReview(data?.game)){open(data);return}
   const pane=el('section','','home')
   frame.hidden=true;wrap.append(pane);stats.stage='available'
   note.textContent='旧装备待整理'
   const error=()=>{fail({code:'GEAR_MIGRATION'});note.textContent='无法合并，原档未改动'}
   pane.append(el('b','整理旧档装备'),el('p','把行囊里的武器、衣装并入角色装备，保留装备次数和旧记录。采用后仍需手动保存。'),button('预览合并',()=>{
    if(!live())return
    try{
     const plan=equipmentReview(data.game),choices={}
     pane.replaceChildren(el('b','合并预览 · 仅当前旅程'))
     const accept=button('采用并打开工坊',()=>{
      if(!live())return
      try{
       const game=plan.apply(choices)
       open({...data,game},true);pane.remove();frame.hidden=false
      }catch{error()}
     })
     for(const it of plan.items){
      pane.append(el('p',it.title+' × '+it.n+(it.worn?' · 穿戴中':'')))
      if(!it.conflict)continue
      const pick=el('select')
      pick.setAttribute('aria-label','选择保留穿戴的装备')
      for(const [key,title] of [['','同槽冲突，请选一件穿戴，另一件收入背包'],['keep',it.conflict],['replace',it.title]]){
       const option=el('option',title);option.value=key;pick.append(option)
      }
      accept.disabled=true
      pick.onchange=()=>{choices[it.key]=pick.value;accept.disabled=plan.items.some(x=>x.conflict&&!choices[x.key])}
      pane.append(pick)
     }
     pane.append(accept)
    }catch{error()}
   }))
  }catch(error){
   if(!live())return;
   fail(error,'WORKSHOP_LOAD');home(stats.stage==='timeout'?'打开超时，请重试。':'未能读取工坊。请先进入聊天，确认插件已更新。');
  }
 }
 home();
 return {requestLeave,confirmLeave,diagnostic,settled:()=>task,get ready(){return task},dispose(){disposed=true;reset()}};
}
