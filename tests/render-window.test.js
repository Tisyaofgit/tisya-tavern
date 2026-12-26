import test from 'node:test';import assert from 'node:assert/strict';import {Window} from 'happy-dom';import {pathToFileURL} from 'node:url';
const {mountMessageAppearance}=await import(process.env.TISYA_TEST_SOURCE?pathToFileURL(process.env.TISYA_TEST_SOURCE+'/message-ui.js').href:'../message-ui.js');
function setup({total=12,limit=2,noObserver=false,getPending=()=>false}={}){
 const w=new Window({settings:{disableIframePageLoading:true}}),d=w.document;let callback,scope='A',count=limit;const observed=new Set();
 w.IntersectionObserver=noObserver?undefined:class{constructor(fn){callback=fn;}observe(n){observed.add(n);}unobserve(n){observed.delete(n);}disconnect(){observed.clear();}};
 d.body.innerHTML='<div id="chat">'+Array.from({length:total},(_,i)=>`<div class="mes" mesid="${i}"><div class="mes_text">原生内容 ${i}</div></div>`).join('')+'</div>';
 const messages=Array.from({length:total},(_,i)=>({mes:'plain '+i,name:'甲',is_user:true})),nodes=[...d.querySelectorAll('.mes')],jobs=[],errors=[];
 const ui=mountMessageAppearance(d,{getPending,getMessage:n=>messages[Number(n.getAttribute('mesid'))],getMessageCount:()=>messages.length,getInitialRenderCount:()=>count,getScope:()=>scope,getCacheKey:m=>scope+m.mes,getMotion:()=>false,formatBody:x=>x,prepareMessage:m=>new Promise(resolve=>jobs.push({m,resolve})),onError:e=>errors.push(e.message)});
 return {w,d,ui,nodes,jobs,messages,errors,observed,near:n=>callback?.([{target:n,isIntersecting:true}]),setScope:v=>scope=v,setLimit:v=>count=v,async close(){ui.dispose();for(const j of jobs)j.resolve(null);await w.happyDOM.abort();}};
}
test('zero startup geometry prepares the tail and automatically prepares old history when it approaches the viewport',async()=>{const f=setup();try{f.nodes.forEach(n=>f.ui.sync(n));assert.deepEqual(f.jobs.map(j=>j.m.mes),['plain 10','plain 11']);assert.equal(f.ui.report().deferred,10);assert.equal(f.nodes[0].querySelector('.mes_text').textContent,'原生内容 0');f.near(f.nodes[0]);assert.deepEqual(f.jobs.map(j=>j.m.mes),['plain 10','plain 11','plain 0']);}finally{await f.close();}});
test('old history is prepared by visibility without a click, wheel or other reading demand',async()=>{const f=setup();try{f.nodes.forEach(n=>f.ui.sync(n));f.near(f.nodes[0]);assert.deepEqual(f.jobs.map(j=>j.m.mes),['plain 10','plain 11','plain 0']);f.near(f.nodes[1]);assert.equal(f.jobs.length,4);assert.equal(f.messages.length,12);assert.equal(f.ui.report().deferred,8);}finally{await f.close();}});
test('scope switch keeps automatic history display and pending work cannot prepare the other chat',async()=>{const f=setup();try{f.nodes.forEach(n=>f.ui.sync(n));f.near(f.nodes[0]);f.setScope('B');f.messages.splice(0,12,...Array.from({length:12},(_,i)=>({mes:'B '+i,is_user:true})));f.nodes.forEach(n=>f.ui.sync(n));assert.equal(f.jobs.length,5);for(const j of f.jobs.slice(0,3))j.resolve(null);await new Promise(r=>setTimeout(r,20));assert.equal(f.ui.size(),0);assert.equal(f.ui.report().historyDemand,true);assert.deepEqual(f.jobs.slice(3).map(j=>j.m.mes),['B 10','B 11']);}finally{await f.close();}});
test('all history remains available while old rows wait for viewport samples, with removal and disposal cancelling late mounts',async()=>{
 const f=setup()
 try{
  f.nodes.forEach(n=>f.ui.sync(n))
  f.setLimit(0)
  f.nodes.forEach(n=>f.ui.sync(n))
  assert.equal(f.jobs.length,2)
  assert(f.nodes.slice(0,10).every(n=>f.observed.has(n)))
  for(const n of f.nodes.slice(0,10))f.near(n)
  assert.equal(f.jobs.length,12)
  assert.equal(new Set(f.jobs.map(j=>j.m)).size,12)
  assert.equal(f.messages.length,12)
  f.nodes[0].remove()
  for(const j of f.jobs)j.resolve(null)
  await new Promise(r=>setTimeout(r,20))
  assert.equal(f.ui.size(),11)
  assert.equal(f.nodes[0].querySelector('.tisya-message-visual'),null)
  assert(f.nodes.slice(1).every(n=>n.querySelector('.tisya-message-visual').dataset.prosePreview==='user'))
  assert.deepEqual(f.messages.map(m=>m.mes),Array.from({length:12},(_,i)=>'plain '+i))
  f.ui.dispose()
  assert.equal(f.d.querySelectorAll('.tisya-message-visual').length,0)
  assert.deepEqual(f.errors,[])
 }finally{await f.close()}
})
test('switching to all history without an observer does not strand deferred rows',async()=>{
 const f=setup({noObserver:true})
 try{
  f.nodes.forEach(n=>f.ui.sync(n))
  assert.equal(f.jobs.length,2)
  f.setLimit(0)
  f.nodes.forEach(n=>f.ui.sync(n))
  assert.equal(f.jobs.length,12)
  assert.equal(f.d.querySelectorAll('.tisya-history-deferred').length,0)
 }finally{await f.close()}
})
test('absence of IntersectionObserver still keeps the startup count bounded',async()=>{const f=setup({noObserver:true});try{f.nodes.forEach(n=>f.ui.sync(n));assert.equal(f.jobs.length,2);}finally{await f.close();}});
test('without observation, clicking one old message prepares only that message and cleans markers on dispose',async()=>{const f=setup({noObserver:true});try{f.nodes.forEach(n=>f.ui.sync(n));f.nodes[0].click();assert.equal(f.jobs.length,3);assert.equal(f.nodes[1].classList.contains('tisya-history-deferred'),true);f.ui.dispose();assert.equal(f.d.querySelectorAll('.tisya-history-deferred,.tisya-presentation-pending').length,0);}finally{await f.close();}});
test('without observation, old history is prepared from the final scroll position without a separate reading gesture',async()=>{const f=setup({noObserver:true});try{const chat=f.d.querySelector('#chat');chat.getBoundingClientRect=()=>({top:0,bottom:400,height:400});f.nodes.forEach(n=>{n.getBoundingClientRect=()=>({top:-5000,bottom:-4900,height:100});f.ui.sync(n);});f.nodes[0].getBoundingClientRect=()=>({top:10,bottom:110,height:100});chat.dispatchEvent(new f.w.Event('scroll'));await new Promise(r=>setTimeout(r,25));assert.equal(f.jobs.length,3);f.nodes[0].getBoundingClientRect=()=>({top:-5000,bottom:-4900,height:100});chat.dispatchEvent(new f.w.Event('scroll'));f.nodes[1].getBoundingClientRect=()=>({top:10,bottom:110,height:100});chat.dispatchEvent(new f.w.Event('scroll'));await new Promise(r=>setTimeout(r,25));assert.equal(f.jobs.length,4);}finally{await f.close();}});
test('deferred history leaves native hidden text and buttons hidden',async()=>{const {readFile}=await import('node:fs/promises'),f=setup();try{const style=f.d.createElement('style');style.textContent='#chat .mes_text{visibility:hidden}#chat .mes_buttons{display:none}\n'+await readFile(new URL('../shell.css',import.meta.url),'utf8');f.d.head.append(style);f.d.body.classList.add('tisya-active');const buttons=f.d.createElement('div');buttons.className='mes_buttons';f.nodes[0].append(buttons);f.ui.sync(f.nodes[0]);assert.equal(f.w.getComputedStyle(buttons).display,'none');assert.equal(f.w.getComputedStyle(f.nodes[0].querySelector('.mes_text')).visibility,'hidden');}finally{await f.close();}});

test('live tail waits for an observer sample rather than forcing layout mid-commit',async()=>{
 const f=setup({getPending:()=>true});
 try{
  const tail=f.nodes.at(-1);
  let reads=0;tail.getBoundingClientRect=()=>{reads++;return {height:1};};
  f.ui.sync(tail);f.ui.sync(tail);
  assert.equal(reads,0);assert.equal(f.jobs.length,0);assert.ok(f.observed.has(tail));
  f.near(tail);assert.equal(f.jobs.length,1);assert.equal(reads,0);
 }finally{await f.close();}
});
