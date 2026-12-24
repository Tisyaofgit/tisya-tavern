import {bindMedia,indexMedia,mediaKey,purposes} from '../media-roles.mjs'
import {connection,defaults,inspectModel,prepare,sendLocal} from './local-art.mjs'
import {artPrompt} from './art-prompts.mjs'
import {textures} from './art-textures.js'
import {tokens,finishName} from './tokens.mjs'
import {defs,tiles,kindName} from './atlas.mjs'
import {prng,randomize} from './design.mjs'
import {showFigure} from './pixel-render.js'
import {avatar} from './sprite.mjs'
import sheet from './salon.css'

const groups={actor:'同行人',object:'建筑与物件',floor:'地板',wall:'四壁',sky:'天空',scene:'场景',gear:'装备',item:'自定义对象'}
function config(data,type){
 const prior=data?.[type]
 try{if(prior)return connection(prior.base,prior.model)}catch{}
 return {...defaults,model:type==='text'?defaults.model:''}
}
export function createSalon({get,render,schedule,sync,gear,dressed}){
 const live=()=>options.current?.()!==false
 const art=textures(get,options.media,schedule,live,dressed)
 let active=null
 function open(){
  if(active)return
  const a=get(),dialog=document.createElement('dialog')
  active=dialog
  const valid=()=>live()&&dialog.isConnected&&a===get()&&active===dialog
  const text=config(a.connections,'text'),image=config(a.connections,'image')
  let sample,revision=0,file,url,request,task=false
  dialog.className='salon'
  const field=(type,title)=>`<fieldset><legend>${title}</legend>
   <label>本机地址，包含 /v1<input id="${type}Base" type="url" autocomplete="off"></label>
   <label>模型名<input id="${type}Model" list="${type}List" autocomplete="off" placeholder="填写推理服务中的模型 ID"></label>
   <datalist id="${type}List"></datalist>
   <label>临时密钥（选填，退出清除）<input type="password" autocomplete="new-password" id="${type}Key"></label>
   <button id="${type}Test">读取模型列表</button><small id="${type}Info"></small></fieldset>`
  dialog.innerHTML=`<style>${sheet}</style>
   <header><div><small>造物之旅　/　素材</small><h2>声画工坊</h2></div><button id="leaveArt">返回地图</button></header>
   <nav><button data-pane="desk">素材与立绘</button><button data-pane="paint">英文画室</button><button data-pane="keys">本机连接</button></nav>
   <aside role="status" id="artStatus"></aside>
   <div id="subjects"><div class="twins"><label>对象类别<select id="family"></select></label><label>目标<select id="target"></select><input id="custom" maxlength="60" placeholder="英文编号" hidden></label></div>
    <label>用途<select id="purpose"></select></label></div>
   <section id="desk">
    <div id="actorPreview">
     <canvas id="figure"></canvas><div><label>外貌种子<input id="artSeed" maxlength="48"></label>
     <button id="shuffleLook">生成预览</button><button id="adoptLook" disabled>采用外貌</button>
     <button id="exportLook">导出 PNG</button></div></div>
    <p id="binding"></p><div id="playback"></div>
    <label>本机文件<input id="mediaFile" type="file"></label>
    <div class="actions"><button id="takeArt" class="accent" disabled>绑定文件</button><button id="unbind">解除绑定</button></div>
    <small>本机媒体库按内容去重。地图优先使用透明 PNG。地面用 2∶1 菱形，四壁用方形纹理。语音、音乐和视频仅登记与试听。</small>
    <details><summary id="total"></summary><div id="list"></div></details></section>
   <section id="paint" hidden><label>英文提示词，可手动编辑<textarea id="words" maxlength="6000" rows="7"></textarea></label>
    <div class="actions"><button id="compose">按当前外貌重写</button><button id="copyWords">复制</button></div>
    <p>本机地址也可能转发到远端，图趣会转发。只发送预览中的单条内容。</p>
    <div class="actions"><button id="polish">英文润色</button><button class="accent" id="generateArt">手动生图</button></div>
    <div id="answer" hidden><label>润色候选<textarea id="proposal" rows="5"></textarea></label><button id="acceptWords">采用英文</button></div>
    <div id="generated"></div><button hidden id="takeGenerated" class="accent">采用并绑定</button></section>
   <section id="keys" hidden><p>只连接本机的 OpenAI 兼容服务。图趣会把请求转到远端。检查服务提供方后再发送。此处的 LLM 只供画室使用。</p>
    ${field('text','本地 LLM') +field('image','生图服务')}
    <button class="accent" id="saveLinks">采用连接设置</button>
    <small>只保存地址与模型名到当前工坊。服务需允许酒馆跨域访问，生图需支持 b64_json。不会自动启动应用。</small>
    <fieldset><legend>玑绘模型检查</legend><label>检查本机模型头<input type="file" id="checkpoint" accept=".safetensors,.tflite,.npug"></label>
    <small>文件留在设备上。完整 Anima 请在玑绘「模型库 → 我的模型 → ＋ 导入」转换。已蒸馏的 Harem 1.6 关闭重复合并 Turbo。这里不加载推理权重。</small><p id="result"></p></fieldset></section>
   <section id="confirmArt" hidden><h3>发送前核对</h3><p>即使目标是本机，服务仍可能转发到远端。图趣会转发，可能产生费用。下方为地址和正文，临时密钥不显示。</p><pre id="wire"></pre><div class="actions"><button id="cancelWire">取消</button><button class="accent" id="sendWire">确认发送一次</button></div></section>`
  document.body.append(dialog)
  const $=id=>dialog.querySelector('#'+id),say=s=>{$('artStatus').textContent=s}
  const on=(id,fn)=>$(id).onclick=async()=>{try{if(valid()&&!task)await fn()}catch(e){if(valid())say(e.message)}}
  const select=(id,rows)=>$(id).replaceChildren(...rows.map(([key,name])=>{const o=document.createElement('option');o.value=key;o.textContent=name;return o}))
  const view=name=>{
   for(const k of ['desk','paint','keys','confirmArt'])$(k).hidden=k!==name
   $('subjects').hidden=!['desk','paint'].includes(name)
   for(const el of dialog.querySelectorAll('nav button'))el.setAttribute('aria-selected',String(el.dataset.pane===name))
   dialog.scrollTop=0
  }
  for(const el of dialog.querySelectorAll('nav button'))el.onclick=()=>{if(!task){view(el.dataset.pane);say('')}}
  function discard(){
   if(url)URL.revokeObjectURL(url)
   file=url=null
   $('mediaFile').value='';$('takeArt').disabled=true;$('takeGenerated').hidden=true;$('generated').replaceChildren()
  }
  function close(){
   active=null;request?.abort();discard()
   for(const k of ['image','text'])$(k+'Key').value=''
   dialog.remove()
  }
  $('leaveArt').onclick=close
  dialog.oncancel=close
  const target=()=>$('family').value+':'+($('family').value==='item'?$('custom').value:$('target').value)
  const role=()=>$('purpose').value,kind=()=>purposes[role()][0]
  const key=()=>mediaKey(target(),role())
  const actor=()=>$('family').value==='actor'?a.team[+$('target').value]:null
  const compose=()=>{$('words').value=artPrompt(target(),role(),(sample||actor())?.look);$('answer').hidden=true}
  function display(container,src,type){
   const el=document.createElement(type==='image'?'img':type)
   if(type!=='image')el.controls=true
   el.src=src;$(container).replaceChildren(el)
  }
  function listing(){
   const rows=Object.values(a.media||{})
   $('total').textContent='已登记 '+rows.length+' 项'
   $('list').replaceChildren(...rows.map(r=>{
    const b=document.createElement('button');b.textContent=r.target+' · '+purposes[r.purpose][1]
    b.onclick=()=>{
     const [family,id]=r.target.split(':')
     if(!Object.hasOwn(groups,family))return
     $('family').value=family;fill()
     if(family==='item')$('custom').value=id
     else $('target').value=id
     $('purpose').value=r.purpose;refresh();dialog.scrollTop=0
    };return b
   }))
  }
  function refresh(){
   const rev=++revision,p=actor(),r=a.media?.[key()]
   sample=null;discard();say('');$('adoptLook').disabled=true
   $('actorPreview').hidden=!p
   if(p){const image=dressed(p,+$('target').value)?.image;if(image)showFigure($('figure'),image);else avatar($('figure'),p.look)}
   $('mediaFile').accept=kind()+'/*'
   $('binding').textContent=r?'已绑定 · 本机素材 '+r.locator.slice(-8):'尚未绑定，沿用默认素材'
   $('unbind').disabled=!r;$('playback').replaceChildren()
   if(r&&options.media)options.media.load(r.locator).then(src=>{
    if(!valid()||revision!==rev||file)return
    if(src?.startsWith('blob:'))display('playback',src,r.kind)
    else say('本机缺少这份素材，请重新选择文件')
   }).catch(()=>{if(valid()&&revision===rev)say('读取素材失败')})
   $('generateArt').disabled=kind()!=='image'
   listing();compose()
  }
  function fill(){
   const type=$('family').value,custom=type==='item'
   $('custom').hidden=!custom;$('target').hidden=custom
   const rows=type==='actor'?a.team.map((p,i)=>[i,p.values.name||'同行人 '+(i+1)]):type==='gear'?Object.entries(gear()).map(([k,v])=>[k,v.title]):
    tokens.filter(r=>r.kind===type&&r.key!=='open').map(r=>[r.id,r.id+' · '+(type==='object'?defs[r.key]?.[0]:type==='floor'?tiles[r.key]:type==='scene'?kindName[r.key]:finishName(type,r.id))])
   select('target',rows)
   const available=type==='actor'?['sprite','portrait','avatar']:['gear','item'].includes(type)?['icon']:[type]
   select('purpose',[...available,'voice','effect','bgm','clip'].map(k=>[k,purposes[k][1]+' · '+purposes[k][0]]))
   refresh()
  }
  $('family').onchange=fill
  $('custom').oninput=$('purpose').onchange=$('target').onchange=refresh
  $('custom').value='item_1'
  select('family',Object.entries(groups));fill()
  on('shuffleLook',()=>{
   const p=sample=structuredClone(actor())
   randomize(p,prng($('artSeed').value||String(Date.now())),{look:true},0,+$('target').value)
   avatar($('figure'),p.look);$('adoptLook').disabled=false;compose();say('仅预览，保留锁定字段。留空种子可再随机。')
  })
  on('adoptLook',()=>{
   a.team[+$('target').value]=sample;sync();options.changed();render();refresh();say('已采用，点顶部保存写入当前聊天')
  })
  on('exportLook',()=>{const e=document.createElement('a');e.download='tisya-sprite.png';e.href=$('figure').toDataURL();e.click()})
  on('compose',compose)
  on('copyWords',async()=>{
   try{await window.navigator.clipboard.writeText($('words').value);say('已复制')}
   catch{$('words').focus();$('words').select();say('已选中，长按复制')}
  })
  on('acceptWords',()=>{$('words').value=$('proposal').value;$('answer').hidden=true})
  function preview(blob,generated){
   discard();file=blob;url=URL.createObjectURL(blob)
   display(generated?'generated':'playback',url,kind())
   $('takeArt').disabled=generated;$('takeGenerated').hidden=!generated
  }
  $('mediaFile').onchange=()=>{
   const blob=$('mediaFile').files[0]
   if(!blob)return
   if(!blob.type.startsWith(kind()+'/')||blob.size>(kind()==='image'?20:256)*1048576){refresh();say('文件类型不符或过大');return}
   preview(blob,false)
  }
  function update(){
   art.clear();options.changed();render();view('desk');refresh();say('已更新，点顶部保存写入当前聊天')
  }
  async function bind(){
   if(!file||!options.media)throw Error('本机素材库不可用')
   const r={target:target(),purpose:role(),kind:kind()},rev=revision
   if(r.kind==='image'){
    const img=document.createElement('img');img.src=url;await img.decode()
    if(img.naturalWidth*img.naturalHeight>16777216)throw Error('图片超过 1600 万像素')
   }
   if(!valid()||rev!==revision)return
   const blob=file
   const asset=await options.media.put(blob,r.kind)
   if(valid()&&rev===revision&&file===blob){a.media=bindMedia(a.media,{...r,locator:asset.locator});update()}
  }
  on('takeArt',bind);on('takeGenerated',bind)
  on('unbind',()=>{delete a.media[key()];update()})
  for(const [type,prior] of Object.entries({text,image})){
   $(type+'Base').value=prior.base;$(type+'Model').value=prior.model
   on(type+'Test',()=>review(type,'test'))
  }
  const read=type=>connection($(type+'Base').value,$(type+'Model').value.trim())
  on('saveLinks',()=>{a.connections={text:read('text'),image:read('image')};options.changed();say('已采用。点顶部保存，临时密钥不会写入。')})
  $('checkpoint').onchange=async()=>{
   const f=$('checkpoint').files[0]
   if(!f)return
   try{const message=await inspectModel(f);if(valid()&&f===$('checkpoint').files[0])$('result').textContent=message}
   catch{$('result').textContent='未识别的文件头，请选择完整权重'}
  }
  on('polish',()=>review('text','polish'))
  on('generateArt',()=>review('image','image'))
  function review(type,op){
   const wire=prepare(op,read(type),$('words').value),from=op==='test'?'keys':'paint'
   const rev=revision
   $('wire').textContent=wire.url+'\n'+JSON.stringify(wire.body||{},null,2)
   say('尚未发送');view('confirmArt')
   $('cancelWire').onclick=()=>{request?.abort();view(from);say('已取消')}
   on('sendWire',async()=>{
    if(rev!==revision)return
    task=true;request=new AbortController()
    const timer=setTimeout(()=>request?.abort(),op==='image'?180000:30000)
    say('等待本机服务…')
    try{
     const result=await sendLocal(wire,$(type+'Key').value,request.signal)
     if(!valid()||request.signal.aborted||rev!==revision)return
     if(op==='test'){
      select(type+'List',result.map(k=>[k,k]));$(type+'Info').textContent='读取到 '+result.length+' 个模型 · '+result.join(' / ')
     }else if(op==='polish'){
      $('proposal').value=result;$('answer').hidden=false
     }else preview(result,true)
     say(op==='test'?'已读取列表，推理需另行验证':'候选已返回，尚未采用')
    }catch{if(valid())say(request.signal.aborted?'已取消或超时':'请求失败，请检查服务、模型、跨域和响应格式')}
    finally{clearTimeout(timer);task=false;request=null;if(valid())view(from)}
   })
  }
  view('desk');dialog.showModal()
 }
 return {open,lookup:art.lookup,active:()=>!!active,dispose:()=>active?.querySelector('#leaveArt')?.click()}
}
export function prepareAssets(a){
 if(a.media)a.media=indexMedia(a.media)
 if(a.connections)a.connections={text:config(a.connections,'text'),image:config(a.connections,'image')}
}
