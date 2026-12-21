import {mailArtwork} from './media.mjs';
import {paintJourneyItem} from './item-icons.mjs';

const papers={vellum:'西幻羊皮纸',letter:'东方信笺',signal:'近未来面板'};
import {DEFAULT_JOURNEY_MAIL_PREFS as prefDefaults} from '../engine/journey-mail-store.mjs';
let nextView=0;
function stamp(mail){
  return String(mail.stamp || (Number.isFinite(mail.day) ? '第 '+mail.day+' 日' : ''));
}
function envelope(state,mail,box){
  const incoming=box==='inbox';
  const other=mail.whoName||state.contacts.find(p=>p.id===mail.who)?.name;
  const hiddenSender=!!(mail.anonymousSender||mail.anonymous||mail.senderName==='匿名');
  const hiddenRecipient=!!(mail.anonymousRecipient||mail.recipientName==='匿名');
  const sender=hiddenSender?'匿名':mail.senderName||(incoming?other:state.traveler.name)||'未署名';
  const recipient=hiddenRecipient?'匿名':mail.recipientName||(incoming&&!mail.observer?state.traveler.name:incoming?null:other)||'未署名';
  return {sender,recipient,hiddenSender,hiddenRecipient,route:sender+' 寄给 '+recipient};
}
export function mountJourneyMailbox(document,container,{service,mediaAtlas,fonts,openWorkshop,onError,assetBase,initialView='list'}){
  const win=document.defaultView;
  const root=document.createElement('tisya-journey-mailbox');
  function artwork(key,placeholder,alt,scope){
    let src;
    try{src=mailArtwork(mediaAtlas?.view(),scope,key);}catch(error){onError?.(error);}
    if(!src)return placeholder;
    const img=el('img',{src,alt,class:'tisya-journey-mail-art',decoding:'async'});
    img.addEventListener('error',()=>img.replaceWith(placeholder),{once:true});
    return img;
  }
  function senderBadge(s,m,route,incoming){
    const badge=el('span',{class:'tisya-journey-mail-monogram','aria-hidden':'true'});
    const initial=document.createTextNode(route.sender.slice(0,1));
    const senderId=m.senderId||(incoming?m.who:s.traveler.id);
    badge.append(route.hiddenSender?initial:artwork({senderId},initial,'',s.contextKey));
    return badge;
  }
  const viewId='tisya-mail-'+(++nextView);
  const style=document.createElement('link');
  style.rel='stylesheet';
  if(assetBase)style.href=new URL('mail.css',assetBase).href;
  if(initialView==='settings')root.className='tisya-mail-config';
  else if(assetBase)container.append(style);
  container.append(root);
  const modelDraft = (who,reply) => ({who,reply,clientId:win.crypto.randomUUID(),title:'',body:'',anonymous:false});
  const el = (tag, attrs = {}, ...children) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") n.className = v;
      else if (v !== undefined && v !== null) n.setAttribute(k, v);
    }
    n.append(...children.filter(child=>child!==null && child!==undefined));
    return n;
  };
  const button = (label, action, cls = "") =>
    el("button", {type: "button", "data-mail": action, class: cls}, label);
  let settingsTail=Promise.resolve();
  const writes={pending:0,queued:0,saved:0,failed:0,error:null};
  class Mailbox {
    constructor(){
      this.box='inbox';
      this.view=['eggs','atlas','bag'].includes(initialView)?initialView:'list';

      this.draft=null;
      this.fonts=fonts;
      this.notice='';
      this.busy=false;
      this.disposed=false;
      this.epoch=0;
    }
    async refresh(){
      const token=++this.epoch;
      const state=await service.read();
      if(mediaAtlas)try{await mediaAtlas.request();}catch(error){onError?.(error);}
      if(this.disposed || token!==this.epoch)return;
      this.state=state;
      this.draw();
    }
    async commit(action,payload){
      const latest=await service.command(action,payload);
      if(this.disposed)return false;
      if(latest){
        this.epoch++;this.state=latest;this.draw();
      }else await this.refresh();
      return !this.disposed;
    }
    error(error){
      if(this.disposed)return;
      if(['MAIL_CONTEXT_CHANGED','CHAT_CHANGED','MAIL_UNBOUND'].includes(error?.code)){
        this.state=null;this.draft=null;this.epoch++;
      }
      this.notice=error?.message || '信箱暂时无法读取，请重试。';
      if(this.state)this.draw();
      else root.replaceChildren(el('p',{role:'status'},this.notice));
      onError?.(error);
    }
    draw() {
      if(this.disposed || writes.pending || root.querySelector("dialog[open]"))return;
      this.measure?.disconnect();
      const s = this.state;
      root.dataset.paper = s.paper;
      root.dataset.view = this.view;
      const live=el("p",{class:"tisya-journey-mail-notice",role:"status"},this.notice||(s.canWrite===false?"绑定当前世界与主控角色后即可寄信和收取随信物。":""));
      if(initialView==='settings'){
        if(!this.notice)live.textContent=s.canWrite===false?'设置自动保存到当前聊天。绑定世界和主控后可收寄信件、领取礼物。':writes.saved?'收信设置已保存。':'收信设置会自动保存。';
        const settings=this.settings(s);
        settings.firstChild.append(live);
        root.replaceChildren(settings);
        return;
      }
      if(!this.notice&&s.prefs?.enabled===false)live.textContent='信箱已关闭。旧信仍可查看，在世界的扩展页重新开启收寄。';
      const mast = el("div", {class: "tisya-journey-mail-mast"},
        el("div", {class: "tisya-journey-mail-mast-title"}, el("span",{class:"tisya-journey-mail-device","aria-hidden":"true"},"✉"), el("h3",{}, "旅途信箱")));
      const tabs = el("div",{class:"tisya-journey-mail-nav","aria-label":"信箱文件夹"});
      const inbox = button("收件匣 " + s.inbox.length, "inbox"), out = button("已寄 " + s.outbox.length, "outbox");
      inbox.setAttribute("aria-pressed", this.box==="inbox" && ["list","detail"].includes(this.view));
      out.setAttribute("aria-pressed", this.box==="outbox" && ["list","detail"].includes(this.view));
      tabs.append(inbox, out, button(this.draft ? "续写草稿" : "写信", "compose","tisya-journey-mail-compose"));
      const body = el("div", {class:"tisya-journey-mail-sheet"});
      const row = s[this.box].find(m=>m.id===this.selected);
      if (this.view==="compose" && this.draft) this.compose(body,s);
      else if (["eggs","play"].includes(this.view)) this.eggs(body);
      else if (this.view==="atlas") this.atlas(body,s);
      else if (this.view==="bag") this.bag(body,s);
      else if (["detail","archived"].includes(this.view) && row) this.detail(body,s,row);
      else this.list(body,s);
      const shelves=el("nav",{class:"tisya-journey-mail-shelves","aria-label":"旅人收藏"},button("角色背包","bag"),button("图鉴 · 往来书信","atlas"),button("彩蛋图鉴","eggs"));
      shelves.children[0].setAttribute("aria-pressed",this.view==="bag");
      shelves.children[1].setAttribute("aria-pressed",["atlas","archived"].includes(this.view));
      shelves.children[2].setAttribute("aria-pressed",["eggs","play"].includes(this.view));
      if(s.canWrite===false||s.prefs?.enabled===false)tabs.querySelector('[data-mail="compose"]').disabled=true;

      root.replaceChildren(mast,tabs,body,shelves,live);
      if(this.unseal && this.view==="detail"){
        this.unseal=false;
        const cover=el("div",{class:"tisya-journey-mail-unseal","aria-hidden":"true"},
          ...["body","page","flap","seal"].map(part=>el("i",{class:"tisya-journey-mail-envelope-"+part})));
        body.prepend(cover);
        const remove=()=>cover.remove();
        cover.addEventListener("animationend",e=>{if(e.target===cover)remove();});
        setTimeout(remove,850);
      }
    }
    settings(s) {
      const p={...prefDefaults,...s.prefs}, area=el("section",{class:"tisya-journey-mail-settings","aria-label":"收信设置"});
      const select=(key,label,options)=>el("label",{class:"tisya-journey-mail-setting"},label,el("select",{"data-mail-pref":key},
        ...options.map(([value,text])=>el("option",{value,selected:p[key]===value?"":null},text))));
      const group=(name,...fields)=>el("section",{class:"tisya-mail-config-group"},el("h3",{},name),...fields);
      const toggle=el("label",{class:"tisya-config-toggle"},"开启旅途信箱",
        el("input",{type:"checkbox","data-mail-pref":"enabled",checked:p.enabled?"":null}));
      const header=el("div",{class:"tisya-config-header"},toggle,
        el("small",{},p.enabled?"关闭后暂停收寄，保留旧信和礼物。":"已暂停收寄。旧信、礼物和设置仍保留。"));
      const delivery=group("收信规则",select("mode","信箱模式",[["journey","旅程通讯"],["pen","纯笔友信箱"]]),
        select("range","角色收信范围",[["all","所有人"],["followed","关注对象"],["met","互动过的对象"]]),
        select("speed","信件回复速度",[["fast","较快 · 1 段旅程"],["normal","平常 · 3 段旅程"],["slow","慢信 · 6 段旅程"]]));
      const participants=group("往来与署名");
      area.append(header,delivery,participants);
      const roles=[...new Map([...s.contacts,s.traveler].filter(c=>c?.id).map(c=>[c.id,c])).values()];
      for(const [key,label,automatic,anonymous,sign] of [
        ["senderId","寄件人","自动选择","anonymousSender","寄件人匿名"],
        ["recipientId","收件人","当前主控","anonymousRecipient","收件人匿名"]
      ]){
        participants.append(el("div",{class:"tisya-mail-config-person"},select(key,label,[["",automatic],...roles.map(c=>[c.id,c.name])]),
          el("label",{class:"tisya-journey-mail-anon"},el("input",{type:"checkbox","data-mail-pref":anonymous,checked:p[anonymous]?"":null}),sign)));
      }
      const rates=group("投递概率");
      for(const [key,label] of [["letterChance","每轮来信或回信"],["giftChance","来信附带礼物"]]){
        rates.append(el("label",{class:"tisya-journey-mail-setting"},label,
          el("span",{class:"tisya-mail-config-rate"},el("input",{type:"number",min:0,max:100,step:1,required:"",inputmode:"numeric","aria-label":label+"概率（%）","data-mail-pref":key,value:p[key]}),"%")));
      }
      area.append(rates);
      const types=el("fieldset",{},el("legend",{},"信件类型"));
      for(const [key,label] of [["personal","私人来信"],["notice","事务通知"],["work","工作委托"]]){
        const on=p.mode==="pen"?key==="personal":p[key];
        types.append(el("label",{},el("input",{type:"checkbox","data-mail-pref":key,checked:on?"":null,disabled:p.mode==="pen"?"":null}),label));
      }
      area.append(types,el("small",{},p.mode==="pen"?"只收寄私人书信，来信和回信遵循所选范围。":"角色范围用于私人来信。启用通知或工作委托后，机构也可寄函。"));
      const paper=group("信纸与字迹",el("label",{class:"tisya-journey-mail-setting"}, "信纸", el("select",{"aria-label":"切换信纸","data-mail-field":"paper"},
        ...Object.entries(papers).map(([key,name])=>el("option",{value:key,selected:s.paper===key?"":null},name)))));
      area.append(paper);
      if(this.fonts){
        const library=this.fonts.list().rows;
        const selectFont=(field,value,label,base)=>el("label",{class:"tisya-journey-mail-setting"},label,el("select",{"data-pen":field},
          el("option",{value:"",selected:!library.some(r=>r.id===value)?"":null},base),
          ...library.map(r=>el("option",{value:r.id,selected:r.id===value?"":null},r.name))));
        const chars=roles;
        if(!chars.some(c=>c.id===this.penAuthor))this.penAuthor=chars[0]?.id;
        const pen=el("fieldset",{class:"tisya-journey-mail-pen-settings"},el("legend",{},"书信字迹"),
          selectFont("default",s.fonts?.defaultId,"信箱默认字体","随信纸变化"),
          chars.length?el("label",{class:"tisya-journey-mail-setting"},"写信人",el("select",{"data-pen":"author"},...chars.map(c=>el("option",{value:c.id,selected:this.penAuthor===c.id?"":null},c.name)))):null,
          this.penAuthor && selectFont("personal",s.fonts?.byRole?.[this.penAuthor],"角色专属字体","沿用信箱默认字体"),
          openWorkshop && button("打开主题工坊字体库","workshop","tisya-journey-mail-back"));
        paper.append(pen);
      }
      return area;
    }
    list(body,s) {
      const incoming = this.box==="inbox";
      const rows=s[this.box];
      if (!rows.length) {body.append(el("p",{class:"tisya-journey-mail-empty"},incoming?"信匣里还没有来信。":"寄出的信会收在这里。"));return;}
      for(const m of rows) {
        const route=envelope(s,m,this.box);
        const b=button("", "open", "tisya-journey-mail-row"); b.dataset.id=m.id;
        b.append(senderBadge(s,m,route,incoming),
          el("span",{class:"tisya-journey-mail-row-copy"},
            el("span",{class:"tisya-journey-mail-who"},route.route),
            el("strong",{},m.title),el("small",{},stamp(m)+(m.gift && !s.inventory[m.id]?" · 附信筒":""))),
          el("span",{class:"tisya-journey-mail-unread"},incoming && !m.read?"未读":""));
        body.append(b);
      }
    }
    eggs(body){
      const plays=this.state.plays;
      const play=this.view==="play"&&plays.find(p=>p.id===this.playId);
      if(play){
        body.append(button("返回彩蛋图鉴","eggs","tisya-journey-mail-back"),el("small",{class:"tisya-journey-mail-play-floor"},"第 "+play.floor+" 回 · 小剧场"),el("h4",{},play.title));
        const story=el("article",{class:"tisya-journey-mail-play-story","aria-label":play.title});
        for(const para of play.text.split(/\n\s*\n/))story.append(el("p",{},para));
        body.append(story);return;
      }
      body.append(el("h4",{},"彩蛋图鉴 · 历史小剧场"));
      for(const play of plays){
        const btn=button("","play","tisya-journey-mail-index-card");btn.dataset.playId=play.id;
        btn.append(el("strong",{},play.title),el("small",{},"第 "+play.floor+" 回"));body.append(btn);
      }
      if(!plays.length)body.append(el("p",{class:"tisya-journey-mail-empty"},"当前旅程还没有小剧场。"));
    }
    applyHandwriting(folio,s,author,anonymous){
      if(!this.fonts||anonymous)return;
      const rows=this.fonts.list().rows;
      const row=[s.fonts?.byRole?.[author],s.fonts?.defaultId].map(id=>rows.find(r=>r.id===id)).find(Boolean);
      if(!row)return;
      this.fonts.load(row).then(face=>{
        if(folio.isConnected)folio.style.setProperty("--tisya-journey-mail-pen",face.family);
      }).catch(()=>{if(folio.isConnected)folio.title="字迹暂未载入，当前使用信纸默认字体";});
    }
    atlas(body,s) {
      body.append(el("h4",{},"往来书信"));
      const entries=[...s.inbox.map(mail=>({mail,box:"inbox"})),...s.outbox.map(mail=>({mail,box:"outbox"}))];
      entries.sort((a,b)=>b.mail.day-a.mail.day);
      for(const {mail,box} of entries){
        const route=envelope(s,mail,box), row=button("","archive-open","tisya-journey-mail-index-card");
        row.dataset.id=mail.id;row.dataset.box=box;
        row.append(el("strong",{},mail.title),el("small",{},stamp(mail)+" · "+route.route));
        body.append(row);
      }
    }
    bag(body,s) {
      body.append(el("h4",{},s.traveler.name+"的背包"));
      const items=Object.values(s.inventory).filter(g=>g.ownerId===s.traveler.id);
      if(!items.length)body.append(el("p",{class:"tisya-journey-mail-empty"},"背包里还没有随信物。"));
      for(const g of items){
        const m=s.inbox.find(m=>m.id===g.letterId);
        const section=el("section",{class:"tisya-journey-mail-bag-item"},this.itemCard(g));
        if(m){const link=button("查看原信《"+m.title+"》","archive-open","tisya-journey-mail-back");link.dataset.id=m.id;link.dataset.box="inbox";section.append(link);}
        body.append(section);
      }
    }
    itemCard(item) {
      const tip=el("div",{class:"tisya-journey-mail-item-tip",role:"tooltip",id:viewId+"-tip-"+item.letterId,hidden:""},
        el("strong",{},item.name),item.description && el("p",{class:"tisya-journey-mail-item-desc"},item.description),
        el("strong",{class:"tisya-journey-mail-effect-label"},"物品效果"),el("p",{},item.effect||"尚无已知效果。"));
      const art=el("canvas",{width:"64",height:"64","aria-hidden":"true"});
      paintJourneyItem(art,item.icon);
      const slot=button("","item-effect","tisya-journey-mail-item-slot");
      slot.setAttribute("aria-label",item.name+"，查看物品效果");
      slot.setAttribute("aria-expanded","false");slot.setAttribute("aria-controls",tip.id);
      slot.append(artwork({itemRef:item.itemRef},art,item.name,this.state.contextKey),el("span",{class:"tisya-journey-mail-item-qty","aria-hidden":"true"},"×"+item.quantity),
        el("span",{class:"tisya-journey-mail-item-info","aria-hidden":"true"},"i"));
      const card=el("div",{class:"tisya-journey-mail-item-card"},slot,tip,el("strong",{class:"tisya-journey-mail-item-name"},item.name));
      const show=open=>{
        tip.hidden=!open;slot.setAttribute("aria-expanded",String(open));
        if(open)slot.setAttribute("aria-describedby",tip.id);else slot.removeAttribute("aria-describedby");
      };
      slot.addEventListener("click",e=>{e.stopPropagation();show(tip.hidden);});
      slot.addEventListener("blur",()=>show(false));
      card.addEventListener("keydown",e=>{
        if(e.key==="Escape"&&!tip.hidden){e.preventDefault();e.stopPropagation();show(false);}
      });
      return card;
    }
    reward(item,first,openingText) {
      if(!item || root.querySelector("dialog[open]"))return;
      const done=button("合上","dismiss-reward","tisya-journey-mail-reward-done");
      const modal=el("dialog",{class:"tisya-journey-mail-reward","aria-labelledby":viewId+"-reward-title","data-first":String(first)},
        el("header",{class:"tisya-journey-mail-reward-head"},el("h3",{id:viewId+"-reward-title"},first?"获得物品":"随信物")),
        el("p",{class:"tisya-journey-mail-opening"},openingText||"筒盖松开，一件小东西滑进掌心。"),
        this.itemCard(item),el("small",{class:"tisya-journey-mail-reward-receipt"},"已收入角色背包"),done);
      done.addEventListener("click",e=>{e.stopPropagation();modal.close();});
      modal.addEventListener("click",e=>{
        if(e.target!==modal)return;
        const r=modal.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
      });
      modal.addEventListener("close",()=>{
        modal.remove();if(this.disposed)return;this.draw();
        root.querySelector('[data-mail="claim"],[data-mail="inspect-gift"]')?.focus({preventScroll:true});
      },{once:true});
      root.append(modal);modal.showModal();done.focus({preventScroll:true});
    }
    giftTube(body,s,m,archived) {
      const item=s.inventory[m.id];
      if(m.giftPending || (m.observer&&!item)){
        body.append(el("p",{class:"tisya-journey-mail-event-result"},"随信物等待归档"));return;
      }
      if(archived){
        const note=el("div",{class:"tisya-journey-mail-bag-item"},el("small",{},"随信物"));
        if(item)note.append(this.itemCard(item));
        else note.append(button("似乎有什么随信物…… 去原信拆筒","original","tisya-journey-mail-back"));
        body.append(note);return;
      }
      const toggle=button("",m.observer?"inspect-gift":"claim","tisya-journey-mail-tube-button");
      toggle.setAttribute("aria-haspopup","dialog");
      toggle.disabled=!item && s.canWrite===false;
      toggle.append(el("span",{class:"tisya-journey-mail-tube-art","aria-hidden":"true"},el("i",{class:"tisya-journey-mail-tube-cap"}),el("i",{class:"tisya-journey-mail-tube-band"})),
        el("span",{class:"tisya-journey-mail-tube-label"},item?"回看随信物":"似乎有什么随信物……",el("small",{class:"tisya-journey-mail-open-tube"},item?"已收入角色背包":"展开信筒")));
      body.append(el("section",{class:"tisya-journey-mail-gift-tube"},toggle));
    }
    detail(body,s,m) {
      const incoming=this.box==="inbox", route=envelope(s,m,this.box);
      const archived=this.view==="archived";
      body.append(button(archived?"返回书信图鉴":"返回信匣",archived?"atlas":"back","tisya-journey-mail-back"));
      const paper = s.paper;
      const folio = el("article", {class:"tisya-journey-mail-folio", lang:"zh-CN", "aria-label":m.title});
      const postmark=stamp(m);
      const heading = el("div",{class:"tisya-journey-mail-letter-head"},
        el("small",{class:"tisya-journey-mail-postmark"},el("span",{},postmark),el("span",{},route.route)),el("h4",{},m.title),
        el("p",{class:"tisya-journey-mail-address"},paper==="letter"?route.recipient+(incoming?"足下":"亲启"):paper==="signal"?"收件人　"+route.recipient:"亲爱的"+route.recipient+"，"));
      const prose = el("div",{class:"tisya-journey-mail-prose"});
      for (const p of m.text.split(/\n\s*\n/)) prose.append(el("p",{},p));
      const author=route.sender;
      const sign=el("footer",{class:"tisya-journey-mail-sign"},
        paper==="signal"?el("small",{},"发送方　"):el("span",{class:"tisya-journey-mail-sign-lead"},paper==="vellum"?"Yours,":""),
        el("span",{},author+(paper==="letter"?(m.eventType?"　印发":"　谨书"):"")));
      if(paper==="letter") sign.append(el("span",{class:"tisya-journey-mail-chop","aria-hidden":"true"},author.slice(0,4)));
      if(!route.hiddenSender){
        const badge=senderBadge(s,m,route,incoming);
        if(badge.querySelector('img'))sign.prepend(badge);
      }
      folio.append(heading,prose,sign);
      this.applyHandwriting(folio,s,m.senderId||(incoming?m.who:s.traveler.id),route.hiddenSender);
      if(paper==="letter"){
        const rail=el("div",{class:"tisya-journey-mail-scroll",tabindex:"0",role:"region","aria-label":"信笺，从右向左展读"},folio);
        body.append(rail);
        const left=button("向左续读","read-left"), right=button("回看右栏","read-right");
        const controls=el("div",{class:"tisya-journey-mail-columns","aria-label":"信纸翻栏"},left,right);
        body.append(controls);controls.hidden=true;
        const sync=()=>{
          if(!rail.isConnected)return;
          const extra=rail.scrollWidth-rail.clientWidth;
          controls.hidden=extra<=2;left.disabled=-rail.scrollLeft>=extra-2;right.disabled=rail.scrollLeft>=-2;
        };
        rail.addEventListener("scroll",sync,{passive:true});
        this.measure=typeof win.ResizeObserver==="function"?new win.ResizeObserver(sync):null;
        this.measure?.observe(rail);this.measure?.observe(folio);
        document.fonts?.ready.then(sync);win.requestAnimationFrame(sync);
      }else body.append(folio);
      if(m.gift||m.giftPending)this.giftTube(body,s,m,archived);
      if(incoming && ['notice','work'].includes(m.eventType)){
        const work=m.eventType==='work',complete=work?'已接受委托':'已记下通知';
        if(archived||m.observer){
          if(m.eventRecorded)body.append(el("p",{class:"tisya-journey-mail-event-result"},complete));
        }else{
          const action=button(m.eventRecorded?complete:work?'接受委托':'记下通知','event','tisya-journey-mail-primary');
          action.disabled=Boolean(m.eventRecorded)||s.canWrite===false;
          body.append(action);
        }
        return;
      }
      if(archived)return;
      if(s.canWrite!==false && s.prefs?.enabled!==false && incoming && !m.observer && !route.hiddenSender && !m.eventType && m.who && s.contacts.some(person=>person.id===m.who))body.append(button("写一封回信","reply","tisya-journey-mail-primary"));
    }
    compose(body,s) {
      const d=this.draft;
      body.append(button("收起草稿","back","tisya-journey-mail-back"),el("h4",{},d.reply?"回信":"投递一封信"));
      const who=el("select",{"data-mail-field":"who"}, ...s.contacts.map(c=>el("option",{value:c.id,selected:d.who===c.id?"":null},c.name)));
      who.disabled=Boolean(d.reply);
      const subject=el("input",{"data-mail-field":"title",maxlength:"48",placeholder:"信题",value:d.title});
      const text=el("textarea",{"data-mail-field":"body",rows:"6",maxlength:"1500",placeholder:"把想对这个人说的话写在这里。"},d.body);
      const send=button("封缄寄出","send","tisya-journey-mail-primary");send.disabled=!d.who||s.prefs?.enabled===false;
      body.append(el("label",{class:"tisya-journey-mail-field"},"收件人",who),el("label",{class:"tisya-journey-mail-field"},"信题",subject),
        el("label",{class:"tisya-journey-mail-field"},"信文",text),
        el("label",{class:"tisya-journey-mail-anon"},el("input",{type:"checkbox","data-mail-field":"anonymous",checked:d.anonymous?"":null}),"匿名寄出"),
        el("div",{class:"tisya-journey-mail-send"},el("small",{},d.anonymous?"落款为「匿名」":"落款为「"+s.traveler.name+"」"),send));
    }

    async change(e){
      const node=e.target, {pen,mailPref,mailField}=node.dataset;
      if(mailField && ['who','title','body','anonymous'].includes(mailField) && this.draft){
        this.draft[mailField]=mailField==='anonymous'?node.checked:node.value;
        if(mailField==='anonymous' && e.type==='change')this.draw();
        return;
      }
      if(e.type!=='change')return;
      if(pen==='author'){this.penAuthor=node.value;this.draw();return;}
      let changes,author;
      if(pen==='personal' || pen==='default'){
        author=this.penAuthor;
        if(pen==='personal'&&!author)return;
        changes={fonts:pen==='default'?{defaultId:node.value}:{byRole:{[author]:node.value}}};
      }else if(Object.hasOwn(prefDefaults,mailPref)){
        let value=node.type==='checkbox'?node.checked:node.value;
        if(node.type==='number'){
          value=Number(node.value);
          if(!node.value.trim() || !Number.isInteger(value) || value<0 || value>100){
            node.reportValidity();return;
          }
        }
        changes={prefs:{[mailPref]:value}};
      }else if(mailField==='paper' && Object.hasOwn(papers,node.value)){
        changes={paper:node.value};
      }
      if(changes){
        if(writes.pending++)writes.queued++;
        else {writes.error=null;this.notice='';}
        this.epoch++;
        // Capture each edit immediately. Only the scoped service can merge it with
        // the latest persisted settings. Never double-submit send/claim actions.
        settingsTail=settingsTail.then(async()=>{
          if(this.disposed||!this.state)return;
          try{
            if(pen==='personal'){
              const byRole={...this.state.fonts?.byRole,...changes.fonts.byRole};
              if(!byRole[author])delete byRole[author];
              changes.fonts.byRole=byRole;
            }
            if(await this.commit('settings',changes))writes.saved++;
          }catch(error){
            writes.failed++;writes.error='MAIL_SETTINGS_SAVE_FAILED';
            this.error(error);
          }
        }).finally(()=>{
          if(--writes.pending||this.disposed||!this.state)return;
          // Do not replace a second field while its value is still being typed.
          const focused=document.activeElement;
          if(!this.notice&&root.contains(focused)&&focused.type==='number'&&focused.matches('[data-mail-pref]'))return;
          this.draw();
        });
        await settingsTail;
      }
    }
    async act(e){
      const b=e.target.closest('button[data-mail]');
      if(!b || !root.contains(b))return;
      const action=b.dataset.mail;
      this.notice='';
      if(action==='workshop'){await openWorkshop?.();return;}
      if(action==='read-left' || action==='read-right'){
        const rail=root.querySelector('.tisya-journey-mail-scroll');
        rail?.scrollBy({left:(action==='read-left'?-1:1)*Math.max(60,rail.clientWidth-42),behavior:'instant'});
        return;
      }
      if(['eggs','bag','atlas'].includes(action)){this.view=action;}
      else if(action==='play'){this.view='play';this.playId=b.dataset.playId;}
      else if(action==='archive-open'){this.box=b.dataset.box;this.selected=b.dataset.id;this.view='archived';}
      else if(action==='back')this.view='list';
      else if(action==='inbox'||action==='outbox'){this.box=action;this.view='list';}
      else if(action==='open'||action==='original'){
        const id=action==='open'?b.dataset.id:this.selected;
        const mail=this.state[this.box].find(m=>m.id===id);
        if(!mail)return;
        if(this.state.canWrite!==false && this.box==='inbox'&&!mail.observer&&!mail.read && !await this.commit('markRead',{id}))return;
        this.selected=id;this.view='detail';this.unseal=action==='open';
      }else if(action==='compose'||action==='reply'){
        if(this.state.prefs?.enabled===false)return;
        const mail=this.state.inbox.find(m=>m.id===this.selected);
        if(action==='reply' && (!mail || mail.observer || envelope(this.state,mail,'inbox').hiddenSender))return;
        if(!this.draft){
          this.draft=modelDraft(action==='reply'?mail?.who:this.state.contacts[0]?.id,action==='reply'?mail?.id:null);
          if(action==='reply' && mail)this.draft.title='复 · '+mail.title;
        }
        this.view='compose';
      }else if(action==='send'){
        if(!this.draft?.body.trim()){
          root.querySelector('textarea')?.focus();
          root.querySelector('.tisya-journey-mail-notice').textContent='先写下信文，再封缄。';return;
        }
        if(!await this.commit('send',{...this.draft}))return;
        this.draft=null;this.box='outbox';this.view='list';this.notice='信已封缄寄出。';
      }else if(action==='event'){
        const mail=this.state.inbox.find(m=>m.id===this.selected);
        if(this.view!=='detail'||this.box!=='inbox'||this.state.canWrite===false||!mail||mail.observer||mail.eventRecorded||!['notice','work'].includes(mail.eventType))return;
        await this.commit('event',{id:mail.id});return;
      }else if(action==='claim' || action==='inspect-gift'){
        const id=this.selected,mail=this.state.inbox.find(m=>m.id===id);
        if(this.box!=='inbox'||this.view!=='detail'||!mail?.gift||mail.giftPending)return;
        const first=!this.state.inventory[id];
        if(mail.observer && (first||action!=='inspect-gift'))return;
        if(first && !await this.commit('claim',{id}))return;
        this.reward(this.state.inventory[id],first,this.state.inbox.find(m=>m.id===id)?.openingText);return;
      }else return;
      this.draw();
    }
  }
  const view=new Mailbox();
  async function handle(e){
    if(view.disposed||!view.state)return;
    if(initialView==='settings'&&e.type==='change'){
      try{await view.change(e);}catch(error){view.error(error);}
      return;
    }
    if(view.busy||writes.pending)return;
    if(e.type==='click' && !e.target.closest?.('button[data-mail]'))return;
    if(e.type==='input' && !['title','body'].includes(e.target.dataset.mailField))return;
    view.busy=true;
    try {
      if(e.type==='click')await view.act(e);
      else await view.change(e);
    }catch(error){view.error(error);}
    finally{view.busy=false;}
  }
  for(const type of ['click','input','change'])root.addEventListener(type,handle);
  root.append(el('p',{role:'status',class:'tisya-journey-mail-empty'},'正在读取信箱……'));
  const ready=view.refresh().catch(error=>{view.error(error);});
  async function settled(){
    do {await settingsTail;} while(writes.pending);
  }
  return {ready,settled,
    settingsReport:()=>({...writes}),
    requestLeave:()=>({allowed:!writes.pending}),
    async confirmLeave(){await settled();return !writes.error;},
    refresh(){
    if(view.busy||writes.pending||view.view==='compose')return;
    return view.refresh().catch(error=>view.error(error));
  },dispose(){
    view.disposed=true;view.epoch++;
    for(const type of ['click','input','change'])root.removeEventListener(type,handle);
    view.measure?.disconnect();
    const modal=root.querySelector('dialog[open]');modal?.close();root.remove();style.remove();
  }};
}
