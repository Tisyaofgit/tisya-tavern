import {mountPhoneArchive} from './phone-archive-ui.mjs';
import {readPublicReplyEnvelope,readReplyBlock} from '../reply-formats.js';
import {mountReviewFormEditor} from './review-form-ui.mjs';
import {mountReviewWorkbench} from './review-workbench-ui.mjs';
import {mountPreferenceAudit} from './preference-audit.mjs';
import {floatingBounds} from '../floating-bounds.js';
export function mountTurnReview(document,{service,openDesk,onError=()=>{},onForms=()=>{},onPreferences=()=>{},redraw,owner=()=>null,assetBase,active=true}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
 const root=el('aside');root.className='tisya-turn-review';root.dataset.version='pet-review-foot-v2-20261116';root.hidden=true;
 const style=el('style');style.textContent=`
 .tisya-turn-review{--ink:#eee3c8;--muted:#b7c5b2;--gold:#d1bb7d;position:fixed;inset:0;z-index:9999;pointer-events:none;color:var(--ink);font:15px/1.65 var(--tisya-global-font,Georgia),"Noto Serif SC",serif}
 .tisya-turn-review *{box-sizing:border-box}.tisya-turn-review[hidden],.tisya-turn-review [hidden]{display:none!important}
 .tisya-turn-review button{font:inherit;color:inherit;border:1px solid #c4ab6860;border-radius:8px;background:#173d31;min-height:44px;padding:8px 15px;cursor:pointer}
 .tisya-migration-actions{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.tisya-migration-actions button{flex:1 1 auto}.tisya-turn-review .tisya-migration-actions button:first-child{color:#132f25;background:#dec68c;font-weight:600}
 .tisya-turn-review button:disabled{opacity:.45;cursor:default}.tisya-turn-review button:focus-visible,.tisya-turn-review textarea:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
 .tisya-turn-review>.tisya-review-notice{position:fixed;display:flex;align-items:center;justify-content:center;pointer-events:auto;min-height:44px;padding:8px 0;border:0;background:transparent;box-shadow:none;font-size:11px;line-height:1.4;max-width:150px;-webkit-tap-highlight-color:transparent}
 .tisya-review-notice-face{display:flex;align-items:center;justify-content:center;gap:4px;min-height:28px;padding:4px 9px;border:1px solid #d1bb7d80;border-radius:14px;background:linear-gradient(145deg,#254b3feb,#092b24f5);box-shadow:0 2px 8px #0003,inset 0 1px #f2e5aa1c;white-space:nowrap}
 .tisya-review-notice svg{width:13px;height:13px;flex:none}
 .tisya-turn-review>.tisya-review-notice[data-placement=drawer]{width:42px;min-height:64px;padding:7px 5px;border:1px solid #d1bb7d99;border-radius:13px;font-size:11px;background:linear-gradient(145deg,#254b3feb,#092b24f5);box-shadow:0 3px 14px #0004;touch-action:none;user-select:none;cursor:grab}
 .tisya-turn-review>.tisya-review-notice[data-placement=drawer][data-dragging=true]{cursor:grabbing;box-shadow:0 5px 22px #0007}
 .tisya-review-notice[data-placement=drawer][data-side=left]{border-radius:0 13px 13px 0;border-left:0}.tisya-review-notice[data-placement=drawer][data-side=right]{border-radius:13px 0 0 13px;border-right:0}
 .tisya-review-notice[data-placement=drawer]>.tisya-review-notice-face{padding:0;border:0;border-radius:0;background:none;box-shadow:none;flex-direction:column;gap:3px}.tisya-review-notice[data-placement=drawer] svg{width:16px;height:16px}
 .tisya-review-notice[data-pending=true]>.tisya-review-notice-face{border-color:#e3c46b}.tisya-review-count{min-width:18px;padding:0 4px;border-radius:10px;background:#cfb56e;color:#16352b;font:12px/18px system-ui}.tisya-review-notice[data-placement=drawer] .tisya-review-count{min-width:16px;padding:0 3px;font-size:11px;line-height:16px}
 .tisya-turn-review>section{position:fixed;pointer-events:auto;overflow:auto;overscroll-behavior:contain;background:linear-gradient(145deg,#153a2e,#09251e);border:1px solid #c4ab6890;border-radius:14px;padding:20px;box-shadow:0 24px 70px #0006,inset 0 1px #ecd59a18;margin:0}
 .tisya-turn-review header,.tisya-turn-review nav,.tisya-turn-review footer{display:flex;align-items:center;gap:10px;justify-content:space-between}.tisya-turn-review h2{font-size:23px;font-weight:400;margin:0}
 .tisya-turn-review nav{justify-content:flex-start;margin:16px 0}.tisya-turn-review p{color:var(--muted);font-size:13px;margin:10px 0}.tisya-turn-review label{display:block;margin:15px 0;color:var(--ink)}
 .tisya-turn-review input{accent-color:var(--gold);width:17px;height:17px;margin-right:8px}.tisya-turn-review textarea{display:block;width:100%;min-height:125px;resize:vertical;background:#071d18;color:var(--ink);border:1px solid #93a78270;border-radius:7px;padding:12px;font-family:inherit;font-size:14px;line-height:1.8;margin-top:8px}
 .tisya-turn-review input:not([type=checkbox]),.tisya-turn-review select{display:block;width:100%;min-height:40px;height:auto;margin:6px 0;padding:8px;background:#09251e;color:var(--ink);border:1px solid #93a78270;border-radius:6px;font:inherit}.tisya-turn-review nav{flex-wrap:wrap}.tisya-turn-review fieldset{border:1px solid #c4ab6860;border-radius:8px;margin:14px 0;padding:12px}.tisya-turn-review .tisya-field-row{border-bottom:1px solid #c4ab6830;padding:9px 0;display:grid;grid-template-columns:1fr 1fr;gap:5px}.tisya-turn-review .tisya-field-row>input{grid-column:1/-1}.tisya-turn-review .tisya-field-row label{margin:0}.tisya-turn-review pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}.tisya-turn-review small{color:var(--muted)}
 .tisya-turn-review .tisya-review-table-choice{border:1px solid #c4ab6840;border-radius:9px;margin:7px 0;padding:4px 10px}.tisya-review-table-heading{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:44px}.tisya-review-table-heading>span{flex:1;min-width:0}.tisya-review-table-heading small{white-space:nowrap}.tisya-turn-review .tisya-review-field-choice{display:flex;align-items:center;gap:7px;margin:0;padding:8px 0}.tisya-review-field-choice>span{flex:1}.tisya-review-table-choice input[type=checkbox]{flex:none;width:20px;height:20px}.tisya-turn-review .tisya-review-workbench>div>details{margin:14px 0}.tisya-turn-review details>summary{cursor:pointer}.tisya-review-table-choice>div{border-top:1px solid #c4ab6830}
 .tisya-review-form-channel h3{font-size:17px;font-weight:500;margin:16px 0 8px}.tisya-turn-review .tisya-review-record{background:#173f3238;border-radius:12px;min-width:0;padding:12px}.tisya-turn-review .tisya-review-record legend{color:#e1ce94;font-size:14px;padding:0 7px}.tisya-turn-review .tisya-review-value-field{display:grid;gap:5px;margin:0;padding:11px 0;border-bottom:1px solid #d1bb7d26}.tisya-review-value-field:last-child{border-bottom:0}.tisya-review-value-field strong{font-size:14px;font-weight:500}.tisya-review-value-field small{overflow-wrap:anywhere}.tisya-turn-review .tisya-review-value-field input,.tisya-turn-review .tisya-review-value-field select,.tisya-turn-review .tisya-review-value-field textarea{margin:2px 0;min-height:42px}.tisya-turn-review .tisya-review-value-field textarea{min-height:68px}.tisya-review-field-effect{color:#d7cd9f}.tisya-review-raw{margin:18px 0;font-size:12px}.tisya-review-raw summary{cursor:pointer;color:var(--muted)}.tisya-review-field-warning{color:#efbda1!important}
 .tisya-turn-review footer{flex-wrap:wrap;border-top:1px solid #c4ab6840;padding-top:16px;margin-top:15px}.tisya-turn-review header h2{min-width:0}.tisya-turn-review header>button{flex:none}.tisya-turn-review .confirm{background:#d7c18a;color:#173426}.tisya-turn-review .history-entry{padding:12px 0;border-bottom:1px solid #c4ab6840;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
 .tisya-turn-review>section>header{position:sticky;top:-20px;z-index:4;margin:-4px -4px 0;padding:4px 4px 12px;background:#12372bf5;backdrop-filter:blur(12px)}
 .tisya-turn-review .tisya-review-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}.tisya-review-tabs button{font-weight:600}.tisya-review-tabs .tisya-review-nav-secondary{color:var(--muted);background:#102e25;font-weight:400}
 .tisya-review-issues{margin:12px 0 18px;padding:14px;border:1px solid #e7a58b99;border-radius:12px;background:#542d27a8;box-shadow:inset 3px 0 #efb095}.tisya-review-issues>strong{font-size:16px;color:#ffe0cd}.tisya-review-issues p{margin:4px 0 10px;color:#f0c8b8}.tisya-review-issues ol{margin:0;padding-left:0;list-style:none;display:grid;gap:7px}.tisya-review-issues button{width:100%;height:auto;min-height:44px;padding:9px 11px;text-align:left;white-space:normal;line-height:1.55;background:#3b2823;border-color:#e7a58b66}
 .tisya-review-clock-row{display:grid;gap:7px;margin:10px 0;padding:12px;border:1px solid #efad9277;border-radius:10px;background:#673c2b38;color:#ffd5bd;overflow-wrap:anywhere;scroll-margin-block:96px}
 .tisya-review-clock-row span{white-space:pre-wrap;color:inherit}.tisya-review-clock-row small{font-size:14px;line-height:1.5}
 .tisya-review-clock-row button{justify-self:start;min-height:44px}.tisya-review-clock-row.has-review-issue{border-color:#efad92}
 .tisya-review-clock-row.is-omitted{color:var(--muted);border-color:#d1bb7d55;background:transparent}
 .tisya-review-value-field.has-review-issue{margin:4px -8px;padding:11px 8px;border-left:3px solid #efad92;border-radius:5px;background:#673c2b38}.tisya-review-value-field.has-review-issue>strong{color:#ffd5bd}
 .tisya-turn-review footer{position:sticky;bottom:-20px;z-index:4;display:grid;grid-template-columns:1fr 1fr 1.35fr;gap:9px;margin:18px -4px -4px;padding:14px 4px 4px;background:#0c2b22f5;backdrop-filter:blur(12px)}.tisya-turn-review footer button{min-height:48px;padding:10px 12px}.tisya-turn-review footer .confirm{font-weight:700;box-shadow:0 3px 14px #0003}
 .tisya-turn-review .tisya-review-record{margin:8px 0;padding:0 10px}.tisya-turn-review .tisya-review-record>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:42px;color:#e1ce94;font-size:14px;cursor:pointer;tisya-list-style:none}.tisya-turn-review .tisya-review-record>summary::-webkit-details-marker{display:none}.tisya-turn-review .tisya-review-record>summary small{flex:none;color:var(--muted);font-size:11px;font-weight:400}.tisya-turn-review .tisya-review-record[open]>summary{border-bottom:1px solid #d1bb7d26;margin-bottom:4px;padding-bottom:8px}
 .tisya-turn-review .tisya-review-current-badge{flex:none;padding:1px 5px;border:1px solid #d1bb7d66;border-radius:4px;color:#e1ce94;font-size:10px}.tisya-turn-review .tisya-review-previous-value{display:block;color:var(--muted);font-size:11px;line-height:1.45;overflow-wrap:anywhere}.tisya-turn-review .tisya-review-evidence-current{flex:none;color:#c9b97f;font-size:11px}.tisya-turn-review .tisya-review-evidence,.tisya-turn-review .tisya-review-field-help{margin:2px 0 6px}.tisya-turn-review .tisya-review-evidence>summary,.tisya-turn-review .tisya-review-field-help>summary{color:var(--muted);font-size:11px;cursor:pointer}.tisya-turn-review .tisya-review-evidence input{min-height:36px!important;margin:6px 0!important;font-size:12px!important}.tisya-turn-review .tisya-review-value-field textarea{min-height:56px}.tisya-turn-review .tisya-review-value-field strong{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap}
 @media(min-width:760px){.tisya-review-form-editor{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}.tisya-review-form-channel{min-width:0}}
 @media(max-width:600px){.tisya-turn-review>section{padding:14px}.tisya-turn-review>section>header{top:-14px}.tisya-turn-review .tisya-review-tabs{gap:7px;margin:12px 0}.tisya-turn-review .tisya-review-tabs button{padding:9px 6px;font-size:14px;white-space:nowrap}.tisya-turn-review .tisya-review-value-field{gap:4px;padding:10px 0}.tisya-turn-review footer{bottom:-14px;grid-template-columns:1fr 1fr}.tisya-turn-review footer .confirm{grid-column:1/-1;grid-row:1;min-height:52px}.tisya-review-issues{padding:11px}}
 #tisya-turn-review-panel{--pad:clamp(12px,3.8vw,23px);--line:#bfaa694d;--gold:#e9cc87;--ink:#f5eed6;--muted:#b8c9bb;padding:0 var(--pad) var(--pad);border-color:#ad955d88;background:radial-gradient(ellipse at top left,#0c362c70,transparent 55%),#03231e;color:var(--ink);overflow-wrap:anywhere;scroll-padding-top:108px}
 #tisya-turn-review-panel>header{top:0;margin:0;padding:5px 0;display:grid;grid-template-columns:1fr auto 1fr;gap:4px;background:#03231efc;border-bottom:1px solid var(--line)}
 #tisya-turn-review-panel>header::after{content:'✧';position:absolute;bottom:0;left:50%;transform:translate(-50%,50%);color:var(--gold);background:#03231e;padding:0 5px;font:17px/1 serif}
 #tisya-turn-review-panel>header h2{font-size:21px;letter-spacing:.13em}
 #tisya-turn-review-panel>header button{border:none;background:none;padding:3px;color:var(--gold);justify-self:end;min-width:44px}
 #tisya-turn-review-panel>header button:first-child{font-size:30px;line-height:1;justify-self:start;text-align:left;padding-left:6px}
 #tisya-turn-review-panel .tisya-review-tabs{position:sticky;top:55px;z-index:3;background:#03231efa;margin:0 0 15px;gap:0;grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid var(--line)}
 #tisya-turn-review-panel .tisya-review-tabs button{border:0;background:none;color:var(--muted);font-weight:400;font-size:16px;letter-spacing:.08em;border-radius:0;position:relative;min-height:47px;padding:8px 2px}
 #tisya-turn-review-panel .tisya-review-tabs [aria-current]{color:var(--gold);background:linear-gradient(transparent,#d8b55616);box-shadow:inset 0 -2px var(--gold)}
 #tisya-turn-review-panel .tisya-review-tabs [data-count]:not([data-count=""])::after{content:attr(data-count);color:#082a24;background:var(--gold);border-radius:10px;font:12px/18px system-ui;display:inline-block;min-width:18px;margin-left:5px;letter-spacing:0}
 #tisya-turn-review-panel h3{font-size:17px;letter-spacing:.08em;color:var(--gold);font-weight:500;margin:17px 0 9px}
 #tisya-turn-review-panel h4{font-size:18px;margin:4px 0;font-weight:600}
 #tisya-turn-review-panel button:focus-visible,#tisya-turn-review-panel summary:focus-visible{outline:2px solid var(--gold);outline-offset:1px}
 #tisya-turn-review-panel button:disabled{opacity:.48;cursor:default}
 #tisya-turn-review-panel button{white-space:normal;max-width:100%;min-width:0}
 #tisya-turn-review-panel .review-hero{border:1px solid var(--line);border-radius:4px 20px 4px 20px;min-height:120px;background:linear-gradient(120deg,#184b3d,#0d2c25);background-position:center 52%;background-size:cover;padding:18px;display:flex;flex-direction:column;justify-content:center;text-shadow:0 1px 4px #000a}
 #tisya-turn-review-panel .review-hero small{color:#edd390;letter-spacing:.05em}
 #tisya-turn-review-panel .review-hero h2{font-size:24px;line-height:1.45;margin:5px 0;letter-spacing:.06em}
 #tisya-turn-review-panel .review-block{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:#0f382e75}
 #tisya-turn-review-panel .review-block button{width:100%;background:transparent;border:none;color:var(--gold);border-radius:0}
 #tisya-turn-review-panel .review-task,#tisya-turn-review-panel .review-block>div>div{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;text-align:left;gap:10px;padding:14px}
 #tisya-turn-review-panel .review-task+.review-task,#tisya-turn-review-panel .review-block>div>div+div,#tisya-turn-review-panel .review-block>div+button{border-top:1px solid var(--line)}
 #tisya-turn-review-panel .review-task strong{color:var(--ink);font-size:16px;font-weight:500}
 #tisya-turn-review-panel .review-task small{display:block;color:var(--muted);margin-top:3px}
 #tisya-turn-review-panel .review-block>div{color:var(--muted);padding:10px 14px;font-size:14px}
 #tisya-turn-review-panel .review-block>div>div{padding:7px 0;grid-template-columns:1fr 1.4fr}
 #tisya-turn-review-panel .review-block>div strong{font-weight:400;text-align:right;color:var(--ink)}
 #tisya-turn-review-panel .review-actions{display:flex;gap:10px;margin:14px 0 0;flex-wrap:wrap}
 #tisya-turn-review-panel .review-actions button{flex:1;padding:6px 10px}
 #tisya-turn-review-panel .review-overview>p{text-align:center}
 #tisya-turn-review-panel .tisya-phone-archive{margin:12px 0;border-block:1px solid var(--line);overflow-wrap:anywhere}
 #tisya-turn-review-panel .tisya-phone-archive>div{display:grid;gap:8px;padding-bottom:9px}
 #tisya-turn-review-panel .tisya-phone-archive label{display:flex;align-items:center;gap:8px;min-height:38px}
 #tisya-turn-review-panel .tisya-phone-archive input{width:20px;flex:none}
 #tisya-turn-review-panel .tisya-phone-archive .review-paper p{white-space:pre-wrap}
 #tisya-turn-review-panel .history-entry,#tisya-turn-review-panel .tisya-preference-audit details{display:block;padding:2px 0;border-bottom:1px solid var(--line)}
 #tisya-turn-review-panel summary{min-height:44px;cursor:pointer;padding:10px 0}
 #tisya-turn-review-panel .review-paper{--line:#84633740;color:#203a32;background:linear-gradient(120deg,#fcf7e7,#f1e8d3);border-radius:6px 14px 6px 14px;padding:16px;margin:12px 0 16px;border:1px solid #dfc588;box-shadow:0 4px 18px #0002}
 #tisya-turn-review-panel .review-paper p{color:#304a40;white-space:pre-line;font-size:15px;line-height:1.75}
 #tisya-turn-review-panel .review-paper small{color:#796039}
 #tisya-turn-review-panel .review-paper summary{font-size:14px;color:#52685c}
 #tisya-turn-review-panel .review-paper button{color:#284235;background:transparent;border-color:#747b66}
 #tisya-turn-review-panel .review-paper .review-primary{background:#164538;color:#fff4d9}
 #tisya-turn-review-panel .review-paper textarea{min-height:80px;color:#233c31;background:#fffcf2}
 #tisya-turn-review-panel .review-pref-row{padding:12px 0;border-top:1px solid var(--line)}
 #tisya-turn-review-panel .review-pref-row small,#tisya-turn-review-panel .tisya-preference-audit details>small{color:var(--muted);display:block;margin:6px 0}
 #tisya-turn-review-panel .tisya-preference-audit>button{margin:14px 0;width:100%}
 #tisya-turn-review-panel footer{bottom:calc(-1 * var(--pad));padding-bottom:var(--pad)}
 #tisya-turn-review-panel>[role=status]:not(:empty){position:sticky;bottom:0;background:#153d33;color:#ffe1aa;z-index:5;padding:9px;border:1px solid var(--line);border-radius:7px}
 #tisya-turn-review-panel summary{list-style:none}
 #tisya-turn-review-panel summary::-webkit-details-marker{display:none}
 #tisya-turn-review-panel summary::before{content:'›';display:inline-block;min-width:12px;color:var(--gold);line-height:1;transform-origin:35% 50%;margin-right:5px}
 #tisya-turn-review-panel .review-paper summary::before{color:#836224}
 #tisya-turn-review-panel details[open]>summary::before{transform:rotate(90deg)}
 #tisya-turn-review-panel footer{grid-template-columns:1fr 1fr 1.25fr;gap:6px;padding-top:8px}
 #tisya-turn-review-panel footer button{padding:8px 3px;line-height:1.3;font-size:14px}
 #tisya-turn-review-panel footer .confirm{grid-column:auto;grid-row:auto;min-height:44px}
 #tisya-turn-review-panel .review-axes{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0}
 #tisya-turn-review-panel .review-axes>div{border:1px solid var(--line);padding:8px;border-radius:6px;text-align:center;color:var(--muted);font-size:13px}
 #tisya-turn-review-panel .review-axes strong{display:block;color:var(--gold);font-size:15px}
 @media(max-height:440px){#tisya-turn-review-panel>header,#tisya-turn-review-panel .tisya-review-tabs,#tisya-turn-review-panel footer{position:static}}
 `;
 const panel=el('section');panel.hidden=true;panel.id='tisya-turn-review-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','核验归档');panel.tabIndex=-1;
 const toggle=el('button','表单与归档'),header=el('header'),title=el('h2','本轮待确认'),close=el('button','收起');
 const back=el('button','‹');back.setAttribute('aria-label','返回总览');back.onclick=()=>panel.dataset.page==='overview'?show(false,true):go('overview');header.append(back,el('h2','核验归档'),close);const note=el('p'),archiveNote=el('p'),status=el('p');archiveNote.className='tisya-review-field-warning';archiveNote.hidden=true;status.setAttribute('role','status');
 const nav=el('nav'),currentButton=el('button','总览'),historyButton=el('button','归档'),preferenceButton=el('button','偏好');nav.className='tisya-review-tabs';nav.append(currentButton,historyButton,preferenceButton);
 const current=el('div'),history=el('div'),preferences=el('div');current.hidden=true;preferences.hidden=true;const issueBox=el('section');issueBox.className='tisya-review-issues';issueBox.hidden=true;
 const overview=el('div'),hero=el('section'),chapter=el('h2'),location=el('small'),tools=el('div');
 overview.className='review-overview';hero.className='review-hero';tools.className='review-actions';
 if(assetBase)hero.style.backgroundImage='linear-gradient(90deg,#041f1de6,#041f1d30),url("'+assetBase+'harbor.webp")';
 hero.append(location,chapter);
 const todo=el('section'),changes=el('section'),updates=el('div'),all=el('button','查看本轮变化　›');
 todo.className=changes.className='review-block';
 function task(label,page){
  const button=el('button'),info=el('span'),meta=el('small'),action=el('span');
  info.append(el('strong',label),meta);button.type='button';button.className='review-task';button.append(info,action);todo.append(button);
  button.onclick=()=>go(page);return {meta,action,button};
 }
 const memory=task('记忆归档','archive'),pendingPref=task('偏好待确认','preferences');
 memory.button.onclick=()=>{
  go('archive');
  if(!selected?.archivePending)return;
  const proof=current.querySelector('.tisya-review-evidence input:placeholder-shown');
  if(proof){for(let node=proof.parentElement;node&&node!==current;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
   proof.focus();proof.scrollIntoView?.({block:'center'});}
 };
 const countPreferences=n=>{
  pendingPref.meta.textContent=n===null?'暂时无法读取':n?n+' 条尚未生效':'暂无待确认项';
  pendingPref.action.textContent=n?'去看看　›':'查看　›';
  preferenceButton.dataset.count=n||'';
 };
 const audit=mountPreferenceAudit(document,preferences,{service,onOpenPreferences:()=>{show(false);onPreferences();},
  redraw,owner,lazy:true,onCount:countPreferences,changed:()=>refresh(),canReview:()=>!dirty&&!busy});
 all.onclick=()=>go('archive');changes.append(updates,all);
 overview.append(hero,el('h3','本轮待办'),todo,el('h3','状态更新'),changes,tools,el('p','确认归档不会一并采用偏好。'));
 const readTitle=review=>{
  if(!review?.reply)return {};
  try{return readReplyBlock(readPublicReplyEnvelope(review.reply),'title')??{};}catch{return {};}
 };
 function renderOverview(){
  const review=selected,heading=readTitle(review);
  chapter.textContent=heading.text||(review?'本轮核对':'暂无可核验的回复');
  location.textContent=review?['第 '+(review.index+1)+' 层',heading.place].filter(Boolean).join(' · '):'核验归档';
  memory.meta.textContent=dirty?'有尚未保存的修改':review?.error||review?.archiveIssue||(review?reviewState(review):'本轮暂无内容');
  memory.action.textContent=review?.archivePending?'去补正　›':review?.status==='pending'?'去核对　›':'查看　›';
  updates.textContent=review?'正在读取字段…':'暂无状态更新。';
  if(!review)return;
  void visualEditor.settled().then(()=>{
   if(disposed||review!==selected)return;
   updates.replaceChildren();
   const fields=visualEditor.root.querySelectorAll('.tisya-review-value-field[data-channel="cells"]');
   for(const field of [...fields].slice(0,3)){
    const row=el('div'),label=field.querySelector('strong')?.firstChild?.textContent;
    const value=field.querySelector('.tisya-review-field-effect')?.textContent||field.querySelector('input,select,textarea')?.value;
    const prior=field.querySelector('.tisya-review-previous-value')?.textContent;
    row.append(el('span',label),el('strong',((prior?prior+' → ':'')+(value||'未填写')).slice(0,65)));updates.append(row);
   }
   if(!fields.length)updates.textContent='本轮没有可预览的状态字段。';
  }).catch(()=>{if(review===selected)updates.textContent='请到归档页核对字段。';});
 }
 function renderHistory(reviews){
  history.replaceChildren(el('h3','归档记录'));
  for(const review of [...reviews].reverse()){
   const row=el('details'),label=el('summary','第 '+(review.index+1)+' 层 · '+reviewState(review));row.className='history-entry';
   row.append(label);history.append(row);
   row.ontoggle=()=>{
    if(!row.open||row.children.length>1)return;
    const heading=readTitle(review),card=el('div');card.className='review-paper';
    card.append(el('strong',heading.text||'本轮正文'),el('p',String(review.body??'').trim().slice(0,240)||'暂无可预览的正文。'));
    const inspect=el('button','查看详情');inspect.onclick=()=>{
     if(busy||dirty){status.textContent='请先保存当前草稿。';return;}
     select(review);go('archive');
    };card.append(inspect);
    if(review.status==='confirmed'){
     const undo=el('button','回退至此层之前');
     undo.onclick=()=>{
      if(dirty){status.textContent='请先保存当前草稿。';return;}
      if(!win.confirm('确认回退至第 '+(review.index+1)+' 层之前？'))return;
      return run(async()=>{await service.rewindTurnReviews({uid:review.uid,contextKey:snapshot.contextKey,expectedRevision:snapshot.revision});dirty=false;selected=null;});
     };card.append(undo);
    }
    row.append(card);
   };
  }
 }
 const phoneArchive=openDesk&&mountPhoneArchive({el,openDesk,owner,snapshot:()=>snapshot,run,
  canEdit:()=>!dirty&&!busy,active:()=>!disposed&&!panel.hidden&&panel.dataset.page==='archive'});
 function go(page){
  if(page!=='archive')phoneArchive?.reset();
  status.hidden=page==='preferences';
  if(page!=='fields')workbench.close();
  overview.hidden=page!=='overview';current.hidden=page!=='archive';preferences.hidden=page!=='preferences';
  panel.dataset.page=page;panel.scrollTop=0;
  for(const [key,tab]of [['overview',currentButton],['archive',historyButton],['preferences',preferenceButton]]){
   if(key===page)tab.setAttribute('aria-current','page');else tab.removeAttribute('aria-current');
  }
  if(page==='overview')renderOverview();
 }


 const rawDetails=el('details');rawDetails.className='tisya-review-raw';rawDetails.append(el('summary','高级：查看或修正原始表单文本'));current.append(issueBox,rawDetails);const editors={};for(const [key,label]of [['cells','本轮表单'],['archive','记忆归档']]){const group=el('label'),check=el('input');check.type='checkbox';check.checked=true;check.setAttribute('aria-label','保存'+label);const input=el('textarea');input.setAttribute('aria-label',label);group.append(check,document.createTextNode(label),input);rawDetails.append(group);editors[key]={input,check};}
 const footer=el('footer'),confirm=el('button','确认并保存');confirm.className='confirm';footer.append(confirm);current.append(footer);
 current.prepend(title,note,archiveNote);current.insertBefore(history,footer);
 if(phoneArchive)current.insertBefore(phoneArchive.root,history);
 panel.append(header,nav,overview,current,preferences,status);root.append(style,panel,toggle);document.body.append(root);
 let disposed=false,busy=false,dirty=false,snapshot=null,selected=null,epoch=0,prewarmTimer=null,prewarmTicket=0,pet=null,detachPet=null,petAnchor=null,pendingCount=0,noticeLabel='表单与归档';
 const win=document.defaultView,off=[];toggle.type=close.type='button';toggle.className='tisya-review-notice';toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');
 const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.5');icon.setAttribute('aria-hidden','true');const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('d','M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4');icon.append(path);const noticeText=el('span'),count=el('span');count.className='tisya-review-count';count.setAttribute('aria-hidden','true');const noticeFace=el('span');noticeFace.className='tisya-review-notice-face';noticeFace.append(icon,noticeText,count);toggle.replaceChildren(noticeFace);
 const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));
 const positionKey='tisya.turn-review.tisya-drawer-position.v1';let drawerPosition={side:'right',ratio:.5},drag=null,suppressClick=false;
 try{const saved=JSON.parse(win.localStorage?.getItem(positionKey)??'null');if(saved&&['left','right'].includes(saved.side)&&Number.isFinite(saved.ratio))drawerPosition={side:saved.side,ratio:clamp(saved.ratio,0,1)};}catch{}
 function saveDrawerPosition(){try{win.localStorage?.setItem(positionKey,JSON.stringify(drawerPosition));}catch{}}
 function place(){
  if(disposed)return;root.hidden=!active||!snapshot?.enabled;pet?.setNoticeSpace?.(root.hidden?0:50);
  const b=floatingBounds(document),foot=petAnchor?.foot,atFoot=petAnchor?.visible&&foot;
  const placement=atFoot?'foot':'drawer';toggle.dataset.placement=placement;toggle.dataset.side=drawerPosition.side;toggle.dataset.pending=String(pendingCount>0);noticeText.textContent=atFoot?noticeLabel:'核验';count.textContent=String(pendingCount);count.hidden=!!atFoot||!pendingCount;toggle.setAttribute('aria-label',noticeLabel+'，打开表单与归档'+(atFoot?'':'；可拖动调整左右侧与上下位置'));toggle.title=noticeLabel+(atFoot?'':' · 拖动调整位置');toggle.setAttribute('aria-expanded',String(!panel.hidden));toggle.hidden=!panel.hidden||b.height<44;
  const r=toggle.getBoundingClientRect(),width=atFoot?(r.width||100):42,height=r.height||(atFoot?44:64),cx=foot?foot.x+foot.width/2:0;
  const drawerX=drawerPosition.side==='left'?b.x-4:b.x+b.width-width+4,x=atFoot?clamp(cx-width/2,b.x,b.x+b.width-width):drawerX,y=atFoot?clamp(foot.y+4,b.y,b.y+b.height-height):b.y+Math.max(0,b.height-height)*drawerPosition.ratio;
  Object.assign(toggle.style,{left:x+'px',top:y+'px',maxWidth:Math.min(150,b.width)+'px'});
  const panelWidth=Math.min(860,Math.max(1,b.width-12)),panelLeft=drawerPosition.side==='left'?b.x+2:b.x+b.width-panelWidth-6;Object.assign(panel.style,{width:panelWidth+'px',maxHeight:Math.max(0,b.height-12)+'px',left:panelLeft+'px',top:(b.y+6)+'px',visibility:b.height<64?'hidden':'visible'});
 }
 const listen=(node,event,fn)=>{node?.addEventListener(event,fn);off.push(()=>node?.removeEventListener(event,fn));};
 listen(win,'resize',place);listen(win.visualViewport,'resize',place);listen(win.visualViewport,'scroll',place);
 const resize=win.ResizeObserver?new win.ResizeObserver(place):null;for(const node of [document.querySelector('#chat'),document.querySelector('#send_form'),toggle])if(node)resize?.observe(node);
 listen(toggle,'pointerdown',event=>{
  if(toggle.dataset.placement!=='drawer'||panel.hidden===false||event.button!==0)return;
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,top:parseFloat(toggle.style.top)||0,moved:false};toggle.dataset.dragging='false';try{toggle.setPointerCapture?.(event.pointerId);}catch{}
 });
 listen(toggle,'pointermove',event=>{
  if(!drag||drag.id!==event.pointerId)return;if(!drag.moved&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6)return;drag.moved=true;event.preventDefault();toggle.dataset.dragging='true';
  const b=floatingBounds(document),height=toggle.getBoundingClientRect().height||64,available=Math.max(0,b.height-height),y=clamp(drag.top+event.clientY-drag.y,b.y,b.y+available),mid=b.x+b.width/2;
  drawerPosition={side:event.clientX<mid?'left':'right',ratio:available?clamp((y-b.y)/available,0,1):.5};place();
 });
 const finishDrag=(event,cancelled=false)=>{
  if(!drag||drag.id!==event.pointerId)return;const moved=drag.moved;drag=null;toggle.dataset.dragging='false';try{toggle.releasePointerCapture?.(event.pointerId);}catch{}if(moved){saveDrawerPosition();if(!cancelled){suppressClick=true;win.setTimeout(()=>{suppressClick=false;},0);}}
 };
 listen(toggle,'pointerup',event=>finishDrag(event));listen(toggle,'pointercancel',event=>finishDrag(event,true));
 listen(toggle,'keydown',event=>{
  if(toggle.dataset.placement!=='drawer'||!event.altKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();
  if(event.key==='ArrowLeft'||event.key==='ArrowRight')drawerPosition.side=event.key==='ArrowLeft'?'left':'right';else drawerPosition.ratio=clamp(drawerPosition.ratio+(event.key==='ArrowUp'?-.08:.08),0,1);saveDrawerPosition();place();
 });
 function show(value,focus=false){panel.hidden=!value;
  if(value){go('overview');pendingPref.meta.textContent='正在读取…';pendingPref.action.textContent='查看　›';}
  else{phoneArchive?.reset();audit.suspend();history.replaceChildren();}
  place();if(focus)(value?close:toggle).focus({preventScroll:true});}
 const visualEditor=mountReviewFormEditor(document,{service,onError:error=>{status.textContent=error.message;},onChange:(blocks,{routed=false}={})=>{for(const key of ['cells','archive'])editors[key].input.value=blocks[key];if(!routed)dirty=true;presentIssues([]);schedulePrewarm();}});current.insertBefore(visualEditor.root,rawDetails);
 function presentIssues(issues=[]){
  visualEditor.showIssues(issues);issueBox.replaceChildren();issueBox.hidden=!issues.length;if(!issues.length){issueBox.removeAttribute('role');return;}issueBox.setAttribute('role','alert');
  issueBox.append(el('strong','发现 '+issues.length+' 处需要修正'),el('p',issues.every(i=>i.channel==='archive')?'本轮状态可以保存，未修正的记忆归档将标为待补。':'修改后可再次检查；检查通过前不会保存。'));
  const list=el('ol');for(const [index,issue]of issues.entries()){
   const groupError=issue.code==='MATRIX_CREATION'&&/^[a-z]+[／/][0-9０-９]+$/iu.test(issue.heading??'');
   const detail=groupError?'请在「格式转换与迁移」预览新增分组【'+issue.heading+'】的表头。':issue.channel==='archive'?'记忆归档 · '+issue.message:issue.message;
   const item=el('li'),jump=el('button',(index+1)+'. '+(detail??issue.label??'字段需要修正'));jump.type='button';jump.onclick=()=>{
    if(issue.code==='FORM_MIGRATION_REQUIRED'||groupError){
     migrate.open=true;preview.scrollIntoView?.({block:'center'});preview.focus({preventScroll:true});return;
    }
    if(!visualEditor.focusIssue(issue)){rawDetails.open=true;editors[issue.channel??'cells']?.input.focus();}};item.append(jump);list.append(item);
  }issueBox.append(list);
 }
 const editorInput=review=>({uid:review.uid,sourceHash:review.sourceHash,contextKey:snapshot.contextKey,expectedRevision:snapshot.revision,cells:editors.cells.input.value,archive:editors.archive.input.value});
 const reparse=el('button','展开修改后的字段');reparse.type='button';reparse.onclick=()=>{if(selected){visualEditor.load(editorInput(selected),{readonly:selected.status==='confirmed'});schedulePrewarm();}};rawDetails.append(reparse);
 const workbench=mountReviewWorkbench(document,{service,run,getSnapshot:()=>snapshot,onForms});panel.insertBefore(workbench.root,status);current.insertBefore(workbench.requirements,history);const saveDraft=el('button','保存草稿'),check=el('button','检查全部字段');footer.insertBefore(saveDraft,confirm);footer.insertBefore(check,confirm);const reload=el('button','重新读取');reload.className='tisya-review-nav-secondary';tools.append(reload);reload.onclick=()=>{if(busy||dirty&&!win.confirm('放弃未保存的修改并重新读取？'))return;dirty=false;selected=null;workbench.resetRequirements();refresh();};
 const confirmationInput=review=>({...editorInput(review),contextHash:review.contextHash,responses:workbench.responses(),...Object.fromEntries(Object.entries(editors).map(([key,e])=>[key,e.check.checked?e.input.value:'']))});
 function cancelPrewarm(){prewarmTicket++;if(prewarmTimer!==null)win.clearTimeout(prewarmTimer);prewarmTimer=null;}
 function schedulePrewarm(){
  cancelPrewarm();const review=selected,key=snapshot?.contextKey,revision=snapshot?.revision,ticket=prewarmTicket;
  if(disposed||busy||!review||review.status!=='pending'||review.error||typeof service.checkTurnReview!=='function')return;
  prewarmTimer=win.setTimeout(async()=>{prewarmTimer=null;try{
   await visualEditor.settled();if(disposed||busy||ticket!==prewarmTicket||selected!==review||snapshot?.contextKey!==key||snapshot?.revision!==revision)return;
   // Validation is prepared in the background only. The host binds it to the
   // exact form bytes and message evidence; clicking still rechecks and CASes.
   await service.checkTurnReview(confirmationInput(review));
  }catch{}},160);
 }
 listen(workbench.requirements,'input',schedulePrewarm);listen(workbench.requirements,'change',schedulePrewarm);
 const reviewState=review=>review.status==='confirmed'?'已确认':review.archivePending?'归档待补':'待确认';
 const select=review=>{
  resetMigration();selected=review;dirty=false;footer.hidden=review.status==='confirmed';
  const confirmed=review.status==='confirmed',candidate=snapshot.drafts?.[review.uid];
  const draft=!confirmed&&candidate?.hash===review.sourceHash?candidate:null;
  title.textContent=review.archivePending?'状态表单已保存，归档待补':'本轮'+reviewState(review);
  note.textContent='第 '+(review.index+1)+' 层'+(review.previousConfirmed?' · 重骰待确认，仍保留上次存档':'');
  archiveNote.hidden=!review.archivePending;
  archiveNote.textContent=review.archivePending?(review.archiveIssue??'请核对本轮记忆归档后再确认。'):'';
  for(const key of ['cells','archive']){editors[key].input.value=draft?.[key]??review[key]??'';editors[key].check.checked=true;editors[key].input.readOnly=confirmed;}
  visualEditor.load(editorInput(review),{readonly:confirmed});
  workbench.renderRequirements(snapshot,review,draft?.responses??review.decision?.responses);
  status.textContent=review.error??'';presentIssues([]);
  confirm.disabled=busy||confirmed||!!review.error;schedulePrewarm();
 };
 async function refresh(){
  phoneArchive?.reset();cancelPrewarm();const at=++epoch;try{const next=await service.listTurnReviews({deferCatalog:true});if(disposed||at!==epoch)return;if(!next){snapshot=null;selected=null;dirty=false;visualEditor.invalidate();show(false);audit.suspend(true);return;}const before=selected,previous=snapshot;if(snapshot&&snapshot.contextKey!==next.contextKey){dirty=false;selected=null;show(false);audit.suspend(true);status.textContent='';visualEditor.invalidate();}snapshot=next;workbench.refresh(next);
   const reviews=next.reviews,pending=reviews.filter(r=>r.status==='pending');pendingCount=pending.length;confirm.disabled=busy||!reviews.length;noticeLabel=pending.length?(pending.every(r=>r.archivePending)?'归档待补':'待确认')+' · '+pending.length:reviews.length?'本轮已确认 ✓':'表单与归档';place();
   if(dirty&&before){const live=reviews.find(r=>r.uid===before.uid);if(!live||live.sourceHash!==before.sourceHash||live.contextHash!==before.contextHash){status.textContent='正文或前序存档已变化，请重新打开本轮。';confirm.disabled=true;schedulePrewarm();return;}schedulePrewarm();}
   else{const chosen=reviews.find(r=>r.uid===before?.uid&&(r.status==='pending'||panel.dataset.page==='archive'&&!panel.hidden&&before.status==='confirmed'))??pending[0]??reviews.at(-1);if(chosen){const unchanged=before&&JSON.stringify(before)===JSON.stringify(chosen)&&JSON.stringify(previous?.drafts?.[before.uid]??null)===JSON.stringify(next.drafts?.[before.uid]??null);if(unchanged){selected=chosen;confirm.disabled=busy||chosen.status==='confirmed'||!!chosen.error;}else{select(chosen);}}else{selected=null;visualEditor.invalidate();for(const e of Object.values(editors))e.input.value='';title.textContent='本轮暂无待确认内容';note.textContent='';presentIssues([]);archiveNote.hidden=true;confirm.disabled=true;}}
   footer.hidden=!selected||selected.status==='confirmed';
   if(!panel.hidden){
    renderOverview();
    if(!previous||!history.children.length||previous.contextKey!==next.contextKey||previous.revision!==next.revision||previous.reviews.length!==reviews.length||previous.reviews.some((r,i)=>r.uid!==reviews[i].uid||r.sourceHash!==reviews[i].sourceHash||r.status!==reviews[i].status))renderHistory(reviews);
    void audit.refresh(next.contextKey);
   }
   return true;
  }catch(error){if(error.code==='CHAT_CHANGED'){snapshot=null;selected=null;dirty=false;show(false);return;}status.textContent=error.message;onError(error);}
 }
 async function run(fn,{working='正在保存…'}={}){
  if(busy)return;
  cancelPrewarm();const contextKey=snapshot?.contextKey;let failure=null;
  busy=true;confirm.disabled=true;check.disabled=true;status.textContent=working;
  let message;
  try{message=await fn()??'已保存';}catch(error){failure=error;message=error.message;onError(error);}
  finally{busy=false;check.disabled=false;}
  if(await refresh()&&snapshot?.contextKey===contextKey){status.textContent=message?.notice??message;presentIssues(failure?.details?.issues??message?.issues??[]);}
 }
 for(const {input,check:enabled}of Object.values(editors)){input.oninput=()=>{dirty=true;presentIssues([]);visualEditor.rawChanged();schedulePrewarm();};enabled.onchange=()=>{dirty=true;schedulePrewarm();};}
 toggle.onclick=()=>{if(suppressClick){suppressClick=false;return;}show(panel.hidden,true);if(!panel.hidden)void refresh();};
 close.onclick=()=>show(false,true);
 currentButton.onclick=()=>go('overview');historyButton.onclick=()=>go('archive');preferenceButton.onclick=()=>go('preferences');
 const migrate=el('details'),migrationTitle=el('summary','格式转换与迁移'),preview=el('button','预览表单转换'),apply=el('button','确认迁移'),numbers=el('button','仅补编号'),feedback=el('pre'),hint=el('p'),actions=el('div');
 actions.className='tisya-migration-actions';hint.setAttribute('aria-live','polite');
 actions.append(apply,numbers);
 let plan=null;
 function resetMigration(){plan=null;apply.hidden=numbers.hidden=true;hint.textContent=feedback.textContent='';}
 resetMigration();
 preview.onclick=async()=>{
  if(busy||!selected||preview.disabled)return;
  preview.disabled=true;resetMigration();hint.textContent='正在核对本轮与旧存档…';
  try{
   await visualEditor.settled();
   const input=editorInput(selected),result=await service.describeTurnReview({...input,migrationPreview:true});
   if(!selected||JSON.stringify(editorInput(selected))!==JSON.stringify(input)){resetMigration();return;}
   const blocked=result.issues.length,canEdit=selected.status!=='confirmed'&&result.changes.length>0;
   plan={input,result};
   apply.hidden=!canEdit;
   apply.textContent=blocked?'确认迁移已匹配项':'确认迁移';
   numbers.hidden=!result.newNumbers;
   numbers.textContent=(canEdit?'仅补编号':'确认补编号')+'（'+result.newNumbers+'）';
   hint.textContent='待补编号 '+result.newNumbers+' 条 · 可转换 '+result.changes.length+' 项 · 待核对 '+blocked+' 项。'
    +(result.headings?.matched?'可修正 '+result.headings.matched+' 个表头，字段原值保留。':'')
    +(canEdit?'确认迁移会补齐编号，并将转换结果写入本轮草稿。':'')
    +(selected.status==='confirmed'?'已确认楼层只补编号，原文不变。':'')
    +(blocked?'未匹配项保留原文，可在「高级」中核对。':'')
    +(!blocked&&!canEdit&&!result.newNumbers?'无需迁移。':'');
   feedback.textContent=[...result.changes,...result.issues].join('\n');
  }catch(error){resetMigration();hint.textContent=error.message;}finally{preview.disabled=false;}
 };
 const migratePreview=mode=>run(async()=>{
  await visualEditor.settled();
  if(!plan||!selected||JSON.stringify(editorInput(selected))!==JSON.stringify(plan.input))throw Error('请重新预览当前楼层。');
  const {input,result}=plan;
  await service.reviewAction({...input,action:'migrateForms',signature:result.signature,migrationMode:mode,responses:workbench.responses()});
  resetMigration();
  if(mode==='numbers')return '已补齐 '+result.newNumbers+' 条编号，本轮内容未改。';
  dirty=false;
  return result.issues.length?'已转换匹配项，仍有 '+result.issues.length+' 项保留原文待核对。':'迁移已写入草稿，核对后再确认并保存。';
 });
 apply.onclick=()=>migratePreview('matched');numbers.onclick=()=>migratePreview('numbers');
 migrate.append(migrationTitle,preview,hint,actions,feedback);current.insertBefore(migrate,history);
 const fieldsNav=el('button','字段设置');fieldsNav.className='tisya-review-nav-secondary';fieldsNav.onclick=()=>{go('fields');workbench.open();};tools.prepend(fieldsNav);saveDraft.onclick=()=>run(async()=>{if(!selected)return;await visualEditor.settled();const result=await service.reviewAction({action:'draft',uid:selected.uid,hash:selected.sourceHash,cells:editors.cells.input.value,archive:editors.archive.input.value,responses:workbench.responses(),contextKey:snapshot.contextKey,expectedRevision:snapshot.revision});snapshot.revision=result.revision;dirty=false;return '草稿已保存，可稍后继续核对。';});
 check.onclick=()=>{if(!selected)return;const review=selected;return run(async()=>{
  await visualEditor.settled();
  const result=await service.checkTurnReview(confirmationInput(review)),archive=result.archiveIssues??[];
  if(result.status==='invalid')throw Object.assign(Error('本轮表单尚不能保存，共 '+(result.issues.length+archive.length)+' 处需要修正'),{details:{issues:[...result.issues,...archive]}});
  if(archive.length)return {notice:'本轮状态检查通过，记忆归档有 '+archive.length+' 处待核对。',issues:archive};
  return result.archiveIssue?'字段检查通过；记忆归档仍需补正：'+result.archiveIssue:'全部字段检查通过，可以确认保存。';
 },{working:'正在检查全部字段…'});};
 confirm.onclick=()=>{
  if(!selected)return;
  return run(async()=>{
   const review=selected;
   await visualEditor.settled();
   const result=await service.confirmTurn(confirmationInput(review));
   dirty=false;
   if(result?.status==='tisya-archive-pending')return '本轮归档待补：'+result.archiveIssue;
   selected=null;
   return '第 '+(review.index+1)+' 层已确认并保存。';
  });
 };
 panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();show(false,true);}});
 const unsubscribe=service.subscribe(()=>refresh());const ready=refresh();return {root,ready,refresh,attachPet(value){detachPet?.();pet?.setNoticeSpace?.(0);pet=value;petAnchor=null;detachPet=pet?.observeAnchor?.(anchor=>{petAnchor=anchor;place();});place();},setActive(value){active=!!value;if(!active){show(false);audit.suspend(true);}place();},openPreferences(){show(true);go('preferences');return refresh();},openWorkbench(view='fields'){show(true);go('fields');workbench.open(view);void refresh();},dispose(){disposed=true;phoneArchive?.reset();audit.dispose();cancelPrewarm();visualEditor.invalidate();detachPet?.();pet?.setNoticeSpace?.(0);resize?.disconnect();off.splice(0).forEach(fn=>fn());unsubscribe();root.remove();}};
}
