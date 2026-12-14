import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {Window} from 'happy-dom';
import {mountMessageVisual,mountMessageAppearance,mountChatEffects} from '../message-ui.js';import {mountPet,petBounds} from '../pet.js';import {composition} from '../visual-core.js';import {visualAssets,phoneResources,journeyArt,motionManifest} from '../visual-assets.js';import {fixture} from './fixtures/journey-r4.cjs';
const format=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
function setup(){const w=new Window({url:'http://localhost',settings:{disableCSSFileLoading:true,disableJavaScriptFileLoading:true}}),d=w.document;d.body.innerHTML='<div id="sheld"><div id="chat"><div class="mes" mesid="0"><div class="mes_block"><div class="mes_text">native source</div><button class="mes_edit">edit</button></div></div></div><form id="send_form"></form></div>';
 w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});w.IntersectionObserver=class{observe(){}disconnect(){}};const dims=new Map(Object.entries(phoneResources).map(([k,r])=>[visualAssets[k],[r.width,r.height]]));for(const r of Object.values(motionManifest))dims.set(visualAssets[r.file],[r.cellWidth*r.columns,r.cellHeight*r.rows]);
 w.Image=class{set src(s){this.url=s;const r=dims.get(s)??[1,1];this.naturalWidth=this.width=r[0];this.naturalHeight=this.height=r[1];}decode(){return Promise.resolve();}};
 const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>{o[k]=v;return true;}});w.HTMLCanvasElement.prototype.getContext=()=>ctx;
 Object.defineProperty(w,'innerWidth',{value:360,writable:true});Object.defineProperty(w,'innerHeight',{value:760,writable:true});const r=(x,y,width,height)=>({x,y,left:x,top:y,width,height,right:x+width,bottom:y+height});d.querySelector('#chat').getBoundingClientRect=()=>r(0,24,w.innerWidth,600);d.querySelector('#send_form').getBoundingClientRect=()=>r(0,624,w.innerWidth,110);d.querySelector('#sheld').getBoundingClientRect=()=>r(0,24,w.innerWidth,712);return {w,d,node:d.querySelector('.mes')};}
const flush=async()=>{for(let i=0;i<90;i++)await Promise.resolve();};
test('phone app routing hands off once, restores standing geometry, and disposed icons cannot act',async()=>{
 const {w,d}=setup(),opened=[],pet=mountPet(d,{onOpenApp:name=>{opened.push(name);return name==='手记';}});pet.setMode('expanded');await flush();const root=d.querySelector('#tisya-pet').shadowRoot;
 root.querySelector('.app[aria-label="手记"]').click();await flush();assert.deepEqual(opened,['手记']);assert.equal(pet.report().mode,'standing');assert.equal(root.querySelector('.app-page'),null);
 pet.setMode('expanded');await flush();root.querySelector('.app[aria-label="世界"]').click();assert.equal(root.querySelector('.app-page').getAttribute('aria-label'),'世界');const old=root.querySelector('.app[aria-label="手记"]');pet.dispose();old.click();assert.deepEqual(opened,['手记','世界']);await w.happyDOM.abort();
});
test('all approved art references resolve locally, including cropped frame pieces',async()=>{for(const url of Object.values(visualAssets))assert.ok((await readFile(new URL(url))).length);for(const row of Object.values(journeyArt.pieces))for(const p of row.crops)assert.ok(visualAssets[p.key]);});
test('message skin contains public body, original ornaments and six journey tabs without private task text',async()=>{const {w,d,node}=setup(),source=fixture(),chosen=[];const view=mountMessageVisual(d,node,{source,name:'月潮',formatBody:format,onChooseAction:t=>chosen.push(t)}),root=view.host.shadowRoot;
 assert.match(root.querySelector('.story').textContent,/./);assert.equal(root.querySelectorAll('.tisya-pendant-pearl').length,1);assert.equal(root.querySelectorAll('.visual-creature').length,0);assert.equal(root.querySelectorAll('.tisya-journey-reader-nav button').length,6);assert.equal(root.querySelectorAll('.action').length,4);assert.equal(root.querySelector('#tisya-task-content').hidden,true);assert.equal(root.querySelector('#next-content').hidden,true);assert.ok(!root.textContent.includes('<task'));
 root.querySelector('.action').click();assert.equal(chosen[0],'察看门锁');const pearl=root.querySelector('#journey-toggle');assert.equal(pearl.getAttribute('aria-expanded'),'true');assert.equal(root.querySelector('.journey-region').hidden,false);root.querySelector('[data-jr-tab="more"]').click();root.querySelector('.tisya-journey-reader-theme-choice').click();assert.equal(root.querySelector('.journey-reader').dataset.theme,'day');pearl.click();assert.equal(root.querySelector('.journey-region').hidden,true);view.dispose();assert.equal(node.querySelector('.tisya-message-visual'),null);await w.happyDOM.abort();});
test('malformed envelopes never render task or audit data as body',async()=>{const {w,d,node}=setup();const view=mountMessageVisual(d,node,{source:'<reply><task>PRIVATE_CANARY</task>',formatBody:format,onChooseAction(){}});assert.ok(!view.host.shadowRoot.textContent.includes('PRIVATE_CANARY'));assert.equal(view.host.shadowRoot.querySelectorAll('.action').length,0);view.dispose();await w.happyDOM.abort();});
test('native message node/listeners survive projection, edit and teardown; stale buttons become inert',async()=>{const {w,d,node}=setup(),native=node.querySelector('.mes_text'),message={mes:fixture(),name:'月潮'},source=message.mes,chosen=[];let taps=0;native.addEventListener('click',()=>taps++);const ui=mountMessageAppearance(d,{getMessage:()=>message,formatBody:format,onChooseAction:(n,s,t)=>chosen.push([s,t]),getMotion:()=>false});ui.sync(node);const old=node.querySelector('.tisya-message-visual'),action=old.shadowRoot.querySelector('.action');assert.equal(native.classList.contains('tisya-source-concealed'),true);ui.sync(node);assert.equal(node.querySelector('.tisya-message-visual'),old);
 message.mes='普通的下一条正文';ui.sync(node,{pending:true});assert.equal(node.querySelector('.tisya-message-visual'),old);ui.sync(node);action.click();assert.equal(chosen.length,0);assert.equal(message.mes,'普通的下一条正文');node.classList.add('editing');ui.sync(node);assert.equal(ui.size(),0);assert.equal(native.classList.contains('tisya-source-concealed'),false);assert.equal(node.querySelector('.mes_text'),native);native.click();assert.equal(taps,1);node.classList.remove('editing');message.mes=source;ui.sync(node);ui.dispose();assert.equal(native.classList.contains('tisya-source-concealed'),false);assert.equal(node.querySelector('.mes_text'),native);await w.happyDOM.abort();});
test('native interactive cards retain their owned content',async()=>{const {w,d,node}=setup(),native=node.querySelector('.mes_text');native.innerHTML='<iframe title="card"></iframe>';const ui=mountMessageAppearance(d,{getMessage:()=>({mes:'A native card'}),formatBody:format,onChooseAction(){}});ui.sync(node);assert.equal(ui.size(),0);assert.equal(native.classList.contains('tisya-source-concealed'),false);ui.dispose();await w.happyDOM.abort();});
test('ordinary AI messages keep the shared skin regardless of character or preset',async()=>{
 const {w,d,node}=setup(),message={name:'任意角色卡',mes:'这是万象枢机写卡预设的配合用户说明。'};
 const ui=mountMessageAppearance(d,{getMessage:()=>message,formatBody:format,onChooseAction(){},getMotion:()=>false});ui.sync(node);
 const root=node.querySelector('.tisya-message-visual').shadowRoot;assert.match(root.querySelector('.story').textContent,/万象枢机/);assert.equal(root.querySelectorAll('.tisya-pendant-pearl').length,1);assert.equal(root.querySelectorAll('.action').length,0);
 assert.equal(message.mes,'这是万象枢机写卡预设的配合用户说明。');ui.dispose();await w.happyDOM.abort();
});
test('User prose marks render without AI ornaments or role/data changes and restore during editing',async()=>{
 const {w,d,node}=setup(),native=node.querySelector('.mes_text'),source='〔标题〕来信〔/标题〕\n〔信笺:便笺〕第一行\n\n第二行〔/信笺〕',message={mes:source,is_user:true,name:'User'},calls=[];
 const ui=mountMessageAppearance(d,{getMessage:()=>message,formatBody:(text,msg)=>{calls.push(msg.is_user);return text;},onChooseAction(){throw Error('Unexpected action');},getMotion:()=>false});ui.sync(node);
 let host=node.querySelector('.tisya-message-visual'),root=host.shadowRoot;assert.equal(host.dataset.prosePreview,'user');assert.equal(root.querySelectorAll('[data-tisya-mark]').length,2);assert.equal(root.querySelector('.tisya-pendant-dock'),null);assert.equal(root.querySelector('.tisya-action-region'),null);assert.deepEqual(calls,[true]);assert.equal(message.mes,source);assert.equal(message.is_user,true);
 node.classList.add('editing');ui.sync(node);assert.equal(native.classList.contains('tisya-source-concealed'),false);assert.equal(ui.size(),0);node.classList.remove('editing');ui.sync(node);assert.equal(ui.size(),1);
 message.is_user=false;ui.sync(node);assert.equal(node.querySelector('.tisya-message-visual').shadowRoot.querySelectorAll('.tisya-pendant-pearl').length,1);
 message.is_user=true;message.mes=fixture();ui.sync(node);assert.equal(ui.size(),0);assert.equal(native.classList.contains('tisya-source-concealed'),false);
 ui.dispose();await w.happyDOM.abort();
});
test('detached messages release presentations',async()=>{const {w,d,node}=setup();const ui=mountMessageAppearance(d,{getMessage:()=>({mes:fixture()}),formatBody:format,onChooseAction(){},getMotion:()=>false});ui.sync(node);node.remove();await flush();assert.equal(ui.size(),0);ui.dispose();await w.happyDOM.abort();});
test('phone uses original composition, application placeholders, close and restore without duplicating instances',async()=>{const {w,d}=setup(),errors=[],pet=mountPet(d,{onError:e=>errors.push(e.message)});await flush();assert.equal(pet.report().ready,true);assert.equal(pet.report().mode,'standing');const root=d.querySelector('#tisya-pet').shadowRoot;root.querySelector('[data-action="open"]').click();await flush();assert.equal(pet.report().mode,'folded');root.querySelector('[data-action="expand"]').click();await flush();assert.equal(pet.report().mode,'expanded');assert.deepEqual(pet.report().geometry,composition('expanded',360));assert.equal(root.querySelectorAll('.app').length,12);root.querySelector('.app[aria-label="世界"]').click();await flush();assert.match(root.querySelector('.app-page').textContent,/后续版本接入/);root.querySelector('[data-action="home"]').click();assert.equal(root.querySelector('.app-page'),null);root.querySelector('[data-action="close"]').click();await flush();assert.equal(pet.report().mode,'standing');root.querySelector('.hide').click();assert.equal(d.querySelector('#tisya-pet').hidden,true);pet.setVisible(true);assert.equal(d.querySelector('#tisya-pet').hidden,false);assert.equal(d.querySelectorAll('#tisya-pet').length,1);pet.dispose();assert.equal(d.querySelector('#tisya-pet'),null);assert.deepEqual(errors,[]);await w.happyDOM.abort();});
test('small viewport and keyboard clamp the phone viewport without scaling artwork or changing composer',async()=>{const {w,d}=setup(),form=d.querySelector('#send_form'),pet=mountPet(d);w.innerWidth=320;pet.setMode('expanded');await flush();const report=pet.report(),host=d.querySelector('#tisya-pet');assert.equal(report.geometry.width,composition('expanded',360).width);assert.ok(parseFloat(host.style.left)>=4);assert.ok(parseFloat(host.style.left)+parseFloat(host.style.width)<=316);assert.equal(d.querySelector('#send_form'),form);w.innerHeight=300;w.dispatchEvent(new w.Event('resize'));assert.ok(parseFloat(host.style.height)<=272);assert.equal(pet.report().mode,'expanded');assert.equal(host.shadowRoot.querySelector('.viewport').style.transform,'');pet.dispose();await w.happyDOM.abort();});
test('pet retains original tools and opens tisya-world-configured living apps on a second page through one host route',async()=>{
 const {w,d}=setup(),opened=[],pet=mountPet(d,{onOpenApp:name=>{opened.push(name);return true;},getLifeDesktop:()=>({title:'世界手机',theme:{accent:'#123456'},apps:[{id:'wallet',name:'钱庄'},{id:'weibo',name:'街谈'},{id:'food',name:'送餐',enabled:false}]})});
 pet.setMode('expanded');await flush();const root=d.querySelector('#tisya-pet').shadowRoot;
 assert.ok(root.querySelector('.app[aria-label="世界"]'));assert.equal(root.querySelector('[data-life-app]'),null);
 root.querySelector('[aria-label="生活应用页"]').click();await flush();
 assert.equal(root.querySelectorAll('[data-life-app]').length,2);assert.equal(root.querySelector('[data-life-app="food"]'),null);
 assert.equal(root.querySelector('[data-life-app="wallet"]').getAttribute('aria-label'),'钱庄');
 root.querySelector('[data-life-app="wallet"]').click();assert.deepEqual(opened,['life:wallet']);assert.equal(pet.report().mode,'standing');
 pet.setMode('expanded');root.querySelector('[aria-label="缇斯亚工具页"]').click();root.querySelector('.app[aria-label="通信"]').click();assert.deepEqual(opened,['life:wallet','通信']);
 pet.dispose();await w.happyDOM.abort();
});
test('empty world app list stays empty and offers explicit profile selection, never demo apps',async()=>{
 const {w,d}=setup(),opened=[],pet=mountPet(d,{onOpenApp:name=>{opened.push(name);return true;},getLifeDesktop:()=>({apps:[],emptyLabel:'选择当前世界与角色'})});pet.setMode('expanded');await flush();const root=d.querySelector('#tisya-pet').shadowRoot;
 root.querySelector('[aria-label="生活应用页"]').click();assert.equal(root.querySelectorAll('[data-life-app]').length,0);assert.match(root.querySelector('.app-page').textContent,/选择当前世界与角色/);root.querySelector('.app-page').click();assert.deepEqual(opened,['life:setup']);pet.dispose();await w.happyDOM.abort();
});
test('drag clamps position and consumes the following click instead of opening phone',async()=>{const {w,d}=setup(),pet=mountPet(d);await flush();const root=d.querySelector('#tisya-pet').shadowRoot,b=root.querySelector('[data-action="open"]');const p=(type,x,y)=>b.dispatchEvent(new w.PointerEvent(type,{bubbles:true,pointerId:1,button:0,clientX:x,clientY:y}));p('pointerdown',200,200);p('pointermove',-500,-500);p('pointerup',-500,-500);b.click();assert.equal(pet.report().mode,'standing');assert.equal(pet.report().position.x,petBounds(d).x);pet.dispose();await w.happyDOM.abort();});
test('failed pet reaction is visible and retry creates a usable controller instead of reviving a stopped one',async()=>{
 const {w,d}=setup(),errors=[],pet=mountPet(d,{onError:e=>errors.push(e.code)});await flush();const root=d.querySelector('#tisya-pet').shadowRoot,old=root.querySelector('.tisha-character-reaction');old.querySelector('img').dispatchEvent(new w.Event('error'));
 assert.equal(pet.report().failed,true);assert.equal(pet.report().reaction.state,'failed');assert.equal(root.querySelector('.status').hidden,false);assert.match(root.querySelector('.status').textContent,/重试/);root.querySelector('.status').click();await flush();assert.equal(pet.report().failed,false);assert.equal(pet.report().ready,true);assert.equal(pet.report().reaction.state,'active');assert.notEqual(root.querySelector('.tisha-character-reaction'),old);assert.equal(root.querySelectorAll('.tisha-character-reaction').length,1);assert.deepEqual(errors,['TISHA_REACTION_ASSET_FAILED']);pet.dispose();await w.happyDOM.abort();
});
test('missing Canvas rendering is reported once and retry after recovery paints again',async()=>{
 const {w,d}=setup(),errors=[],original=w.HTMLCanvasElement.prototype.getContext;w.HTMLCanvasElement.prototype.getContext=()=>null;const pet=mountPet(d,{onError:e=>errors.push(e.message)});await flush();const root=d.querySelector('#tisya-pet').shadowRoot;
 assert.equal(pet.report().failed,true);assert.equal(root.querySelector('.status').hidden,false);assert.deepEqual(errors,['TISYA_CHARACTER_CANVAS_UNAVAILABLE']);w.HTMLCanvasElement.prototype.getContext=original;root.querySelector('.status').click();await flush();assert.equal(pet.report().failed,false);assert.equal(root.querySelector('canvas').hidden,false);pet.dispose();await w.happyDOM.abort();
});
test('background remains pointer transparent and disposes without altering chat geometry',async()=>{const {w,d}=setup(),chat=d.querySelector('#chat'),before=chat.style.cssText;const effects=mountChatEffects(d,{getMotion:()=>false});await flush();assert.equal(d.querySelector('#tisya-chat-effects').getAttribute('aria-hidden'),'true');assert.equal(chat.style.cssText,before);effects.dispose();assert.equal(d.querySelector('#tisya-chat-effects'),null);assert.equal(chat.style.cssText,before);await w.happyDOM.abort();});


test('message observer settles after projection instead of rewriting unchanged class attributes',async()=>{
 const {w,d,node}=setup();const ui=mountMessageAppearance(d,{getMessage:()=>({mes:fixture()}),formatBody:format,onChooseAction(){},getMotion:()=>false});ui.sync(node);await w.happyDOM.whenAsyncComplete();const old=node.querySelector('.tisya-message-visual');let changes=0;const observer=new w.MutationObserver(records=>{changes+=records.length;});observer.observe(node,{attributes:true,subtree:true});for(let i=0;i<4;i++)ui.sync(node);await w.happyDOM.whenAsyncComplete();assert.equal(changes,0);assert.equal(node.querySelector('.tisya-message-visual'),old);observer.disconnect();ui.dispose();await w.happyDOM.abort();
});

test('structured public body uses native display rendering without exposing private blocks',async()=>{const {w,d,node}=setup();let input;const message={mes:fixture(),name:'卡'},ui=mountMessageAppearance(d,{getMessage:()=>message,formatBody:format,formatNativeBody:s=>{input=s;return '<div class="tisya-card-beauty" style="color:red"><button>正文开场白</button></div>';},getMotion:()=>false});ui.sync(node);const root=node.querySelector('.tisya-message-visual').shadowRoot;assert.ok(root.querySelector('.tisya-native-body .tisya-card-beauty'));assert.match(root.querySelector('.story').textContent,/正文开场白/);assert.doesNotMatch(input,/<task>|<memory>|<archive>|<vars>|<status>/);assert.ok(node.querySelector('.mes_text').classList.contains('tisya-source-concealed'));ui.dispose();await w.happyDOM.abort();});

test('ancillary parse failure cannot uncover raw protocol or suppress valid public body',async()=>{
 const {w,d,node}=setup();const source=fixture().replace(/<actions([^>]*)>/,(_,attrs)=>'<actions'+attrs.replaceAll('"','\\"')+'>');
 node.querySelector('.mes_text').textContent=source;
 const ui=mountMessageAppearance(d,{getMessage:()=>({mes:source}),formatBody:format,getNativeDisplay(){throw Error('invalid ancillary record');},getMotion:()=>false});ui.sync(node);
 assert.equal(node.querySelector('.mes_text').classList.contains('tisya-source-concealed'),true);
 const root=node.querySelector('.tisya-message-visual').shadowRoot;assert.ok(root.querySelector('.story').textContent.length);assert.equal(root.querySelectorAll('.action').length,4);assert.doesNotMatch(root.querySelector('.story').textContent,/<memory|<task|<actions/);
 ui.dispose();await w.happyDOM.abort();
});

test('card portraits share both slots, update in place, and missing or failed images never use built-in covers',async()=>{
 const {w,d,node}=setup(),message={name:'角色',mes:fixture()},errors=[];let cover='/card-a.png';
 const ui=mountMessageAppearance(d,{getMessage:()=>message,getCover:()=>cover,formatBody:format,onChooseAction(){},getMotion:()=>false,onError:e=>errors.push(e.message)});
 ui.sync(node);const host=node.querySelector('.tisya-message-visual'),root=host.shadowRoot,title=root.querySelector('#cover'),pearl=root.querySelector('#journey-toggle');
 const body=root.querySelector('.story'),journey=root.querySelector('#journey-toggle img').src;
 assert.equal(title.getAttribute('src'),cover);assert.equal(title.hidden,false);assert.equal(pearl.querySelector('img').getAttribute('src'),cover);
 pearl.click();const folded=pearl.getAttribute('aria-expanded');cover='/card-b.png';ui.sync(node);
 assert.equal(node.querySelector('.tisya-message-visual'),host);assert.equal(root.querySelector('.story'),body);assert.equal(pearl.getAttribute('aria-expanded'),folded);
 assert.equal(title.getAttribute('src'),cover);assert.equal(title.hidden,false);assert.equal(pearl.querySelector('img').getAttribute('src'),cover);
 pearl.querySelector('img').dispatchEvent(new w.Event('error'));assert.equal(pearl.querySelector('img').hidden,true);assert.match(errors[0],/角色卡图片加载失败/);
 cover=null;ui.sync(node);assert.equal(title.hasAttribute('src'),false);assert.equal(title.hidden,true);assert.equal(pearl.querySelector('img'),null);
 assert.equal(pearl.querySelector('img'),null);assert.equal(message.mes,fixture());
 ui.dispose();await w.happyDOM.abort();
});

test('ordinary user prose inherits shared paragraphs and dialogue without adding assistant UI or touching source',async()=>{
 const {w,d,node}=setup(),native=node.querySelector('.mes_text');node.setAttribute('is_user','true');
 const message={mes:'我推开门。\n\n“有人在吗？”',name:'User',is_user:true},original=message.mes;let clicks=0;native.addEventListener('click',()=>clicks++);
 const ui=mountMessageAppearance(d,{getMessage:()=>message,formatBody:t=>t.split(/\n\n/).map(p=>'<p>'+p+'</p>').join(''),getMotion:()=>false,onChooseAction(){throw Error('user is not assistant');}});ui.sync(node);
 const root=node.querySelector('.tisya-message-visual').shadowRoot;assert.equal(root.querySelectorAll('[data-tisya-prose=paragraph]').length,2);assert(root.querySelector('[data-tisya-prose=dialogue]'));assert.equal(root.querySelectorAll('.tisya-pendant-pearl,.tisya-task-region,.action').length,0);assert.equal(message.mes,original);
 node.classList.add('editing');ui.sync(node);assert.equal(ui.size(),0);assert.equal(native.classList.contains('tisya-source-concealed'),false);native.click();assert.equal(clicks,1);
 node.classList.remove('editing');ui.sync(node);assert.equal(ui.size(),1);ui.dispose();assert.equal(native.classList.contains('tisya-source-concealed'),false);assert.equal(message.mes,original);await w.happyDOM.abort();
});
test('user interactive native cards keep their node and listeners',async()=>{
 const {w,d,node}=setup(),native=node.querySelector('.mes_text');native.innerHTML='<button>原卡按钮</button>';const button=native.firstChild;let clicks=0;button.onclick=()=>clicks++;
 const ui=mountMessageAppearance(d,{getMessage:()=>({mes:'原卡',is_user:true}),formatBody:t=>t,getMotion:()=>false});ui.sync(node);assert.equal(ui.size(),0);assert.equal(native.firstChild,button);button.click();assert.equal(clicks,1);ui.dispose();await w.happyDOM.abort();
});

test('numbered public blocks take the worldline host path before legacy paragraphs and preserve Pn',async()=>{
 const {w,d,node}=setup(),{createWorldlineWorkspace}=await import('../engine/worldline-workspace.mjs'),workspace=createWorldlineWorkspace();w.Tisya={worldlineWorkspace:workspace,effects:{names:[]}};const view=mountMessageVisual(d,node,{source:'6【对白/角色A#平静】\n“先别动。”\n7 普通正文继续。',name:'合成',formatBody:format,onChooseAction(){},getMotion:()=>false}),root=view.host.shadowRoot;assert.equal(root.querySelectorAll('.tisya-story-block').length,2);assert.equal(root.querySelector('.tisya-story-block').dataset.paragraph,'P6');assert.equal(root.querySelectorAll('.reading-paragraph').length,0);assert.match(root.querySelector('.story').textContent,/先别动/);view.dispose();delete w.Tisya;await w.happyDOM.abort();
});

test('two visible replies reuse the frame without sharing content, handlers or title nodes',async()=>{
 const {w,d,node}=setup(),second=d.createElement('div');d.body.append(second);
 const source=n=>'<reply><task/><anchor phase="before"/><title>题目'+n+'|晨|门口|水边</title><body>1 雨声'+n+'。</body><anchor phase="after"/><extra><cells/><vars/></extra><archive/><proposals/><actions/></reply>';
 const show=(n,target)=>mountMessageVisual(d,target,{source:source(n),name:'合成',formatBody:format,onChooseAction(){},getMotion:()=>false});
 const first=show(1,node),next=show(2,second),a=first.host.shadowRoot,b=next.host.shadowRoot;
 assert.equal(a.querySelector('h1').textContent,'题目1');assert.equal(b.querySelector('h1').textContent,'题目2');
 if(a.adoptedStyleSheets?.length)assert.equal(a.adoptedStyleSheets[0],b.adoptedStyleSheets[0]);
 else assert.equal(a.querySelector('style[data-tisya-frame]').textContent,b.querySelector('style[data-tisya-frame]').textContent);
 assert.notEqual(a.querySelector('h1'),b.querySelector('h1'));
 first.dispose();assert.match(b.querySelector('.story').textContent,/雨声2/);next.dispose();await w.happyDOM.abort();
});
