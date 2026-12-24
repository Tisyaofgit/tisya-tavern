import {stroke,layerText} from './pixel-core.mjs'
import {building} from './pixel-spec.mjs'
import {composite} from './pixel-render.js'
import {paletteTools,libraryTools,partShelf,wheel} from './pixel-tools.js'

export function pixelDesk(initial,apply,spec=building,library={},gear=[]){
 const {w:W,h:H,sections,templates=[],create}=spec
 const book={...library,parts:[...(library?.parts||[])],bindings:{...library?.bindings}}
 let f=create(initial),part=spec.start,ink=part,tool='pen',zoom=1,solo=false,drag=null
 const modal=document.createElement('dialog')
 modal.className='pixel-desk'
 const option=rows=>rows.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')
 modal.innerHTML=`
 <header><b>${spec.title}</b><canvas id="pxMini" aria-label="当前合成预览"></canvas><button id="pxQuit">取消</button><button id="pxSave">采用改动</button></header>
 <div class="pd-columns"><section>
 <div class="pd-toolbar"><select id="pxPart" aria-label="当前部件">${option(sections.map(r=>r[0]))}</select>
 <select id="pxType" aria-label="部件样式"></select><button id="pxSolo">看单层</button></div>
 <div class="pd-scroll"><canvas id="pxArt" width="${W}" height="${H}" aria-label="像素绘制区"></canvas></div>
 <div class="pd-toolbar"><button id="pxZoom">放大</button><button id="pxUndo">撤回</button><button id="pxRedo">重做</button><button id="pxClear">还原本层</button></div>
 <small>${W} × ${H}　只改当前层。放大后用「移动」拖画布。</small>
 </section><section>
 <div class="pd-tools"><button data-px="pen">铅笔</button><button data-px="erase">橡皮</button><button data-px="pick">取色</button><button data-px="move">移动</button></div>
 <div id="pxPalette"></div>
 <div class="pd-toolbar"><input type="color" id="pxInk" aria-label="色卡颜色"><input id="pxLabel" aria-label="色名" size="6" maxlength="12"><button id="pxPaint">本层换色</button></div>
 <small id="pxHelp"></small>
 ${paletteTools}
 ${libraryTools}
 <div class="pd-toolbar" ${templates.length?"":"hidden"}><select id="pxPreset" aria-label="整栋模板">${option(templates)}</select><button id="pxLoad">套用模板</button></div>
 <label>外观叙事<textarea id="pxNote" maxlength="120" rows="3" placeholder="自定义或按部件和色名拟写"></textarea></label>
 <button id="pxDescribe">按部件和色名拟写</button>
 <label class="pd-share" ${spec.kind==="icon"?"hidden":""}><input type="checkbox" id="pxShare">${spec.kind==='actor'?'在工坊的角色资料预览中公开描述':'允许随公开地图发送这段描述'}</label>
 <small>${spec.kind==='actor'?'编辑未穿装备的外观。装备覆盖在采用后显示。':spec.kind==='icon'?'物品描述只在本地物品栏显示。':'仍受地图开关与物件可见性限制。'}像素与色卡留在本档。</small>
 <div class="pd-toolbar"><button id="pxSheet">导出分层图集</button><button id="pxPNG">导出 PNG</button></div>
 <p id="pxNotice" role="status"></p></section></div>`
 document.body.append(modal)
 const $=id=>modal.querySelector('#px'+id),canvas=$('Art'),scroller=canvas.parentNode
 const past=[],future=[]
 modal.style.setProperty('--pixel-aspect',W/H)
 modal.classList.toggle('pd-wide',W>H)
 const redrawWheel=wheel($,remember,v=>{f.colors[ink]=v;$('Ink').value=v;draw()},refresh)

 function remember(){
  past.push(structuredClone(f));if(past.length>24)past.shift()
  future.length=0
 }
 function draw(){
  composite(canvas,f,solo?part:-1,spec)
  const mini=$('Mini')
  if(solo)composite(mini,f,-1,spec)
  else {mini.width=W;mini.height=H;mini.getContext('2d').drawImage(canvas,0,0)}
  $('Undo').disabled=!past.length;$('Redo').disabled=!future.length
 }
 function setTool(name){
  tool=name
  for(const el of modal.querySelectorAll('[data-px]'))el.setAttribute('aria-pressed',String(el.dataset.px===name))
  canvas.style.cursor=tool==='move'?'grab':tool==='pick'?'copy':'crosshair'
 }
 function palette(){
  $('Palette').replaceChildren(...f.colors.map((color,i)=>{
   const b=document.createElement('button')
   b.style.background=color;b.title=(sections[i]?.[0]||'画笔')+' · '+f.labels[i]
   b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(i===ink))
   b.onclick=()=>{ink=i;setTool('pen');palette()}
   return b
  }))
  redrawWheel(f.colors[ink]);$('Ink').value=f.colors[ink];$('Label').value=f.labels[ink]
  $('Help').textContent=(sections[ink]?.[0]||'画笔 '+(ink-7))+' · '+f.colors[ink]+'。改色会同步更新用到这格的笔触。'
 }
 function refresh(){
  $('Part').value=part;$('Type').innerHTML=option(sections[part].slice(1));$('Type').value=f.parts[part]
  $('Share').checked=f.share;$('Note').value=f.note
  if(f.custom[part]){
   const label=document.createElement('option');label.textContent='自定义 · '+f.custom[part].name;label.value='-1'
   $('Type').append(label);$('Type').value='-1'
  }
  palette();draw();refreshParts()
 }
 const update=fn=>{remember();fn();refresh()}
 const base=create(initial)
 const refreshParts=partShelf($,spec,()=>({f,i:part}),book,update,gear,()=>update(()=>{
  for(const k of ['parts','pixels','labels','colors'])f[k][part]=structuredClone(base[k][part])
  if(base.custom[part])f.custom[part]=structuredClone(base.custom[part])
  else delete f.custom[part]
 }))
 $('Part').onchange=()=>{ink=part=+$('Part').value;refresh()}
 $('Type').onchange=()=>update(()=>{if(+$('Type').value>=0){f.parts[part]=+$('Type').value;delete f.custom[part]}})
 $('Ink').onchange=()=>update(()=>{f.colors[ink]=$('Ink').value})
 $('Label').onchange=()=>update(()=>{f.labels[ink]=$('Label').value})
 $('Paint').onclick=()=>update(()=>{f.colors[part]=f.colors[ink];f.labels[part]=f.labels[ink];ink=part})
 $('Load').onclick=()=>update(()=>{f=create({},+$('Preset').value)})
 $('Clear').onclick=()=>update(()=>{f.pixels[part]={}})
 $('Describe').onclick=()=>update(()=>{f.note=layerText(f,spec)})
 $('Note').onchange=()=>{remember();f.note=$('Note').value;draw()}
 $('Share').onchange=()=>{remember();f.share=$('Share').checked;draw()}
 $('Solo').onclick=()=>{solo=!solo;$('Solo').textContent=solo?'看合成':'看单层';draw()}
 $('Zoom').onclick=()=>{
  zoom=zoom===1?2:zoom===2?4:1
  $('Zoom').textContent=zoom===4?'复原':zoom===2?'放大 ×4':'放大 ×2'
  canvas.style.width=zoom===1?'':scroller.clientWidth*zoom+'px'
  scroller.scrollTop=(scroller.scrollHeight-scroller.clientHeight)/2
  scroller.scrollLeft=(scroller.scrollWidth-scroller.clientWidth)/2
 }
 for(const [name,a,b] of [['Undo',past,future],['Redo',future,past]])$(name).onclick=()=>{
  if(!a.length)return
  b.push(f);f=a.pop();refresh()
 }
 for(const el of modal.querySelectorAll('[data-px]'))el.onclick=()=>setTool(el.dataset.px)
 function cell(e){
  const r=canvas.getBoundingClientRect()
  return [Math.floor((e.clientX-r.left)*W/r.width),Math.floor((e.clientY-r.top)*H/r.height)]
 }
 canvas.onpointerdown=e=>{
  if(drag||e.button!==0)return
  const p=cell(e)
  if(tool==='pick'){
   const [r,g,b,a]=canvas.getContext('2d').getImageData(...p,1,1).data
   if(!a)return
   const value='#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('')
   ink=f.colors.indexOf(value)
   if(ink===-1){remember();ink=15;f.colors[ink]=value;f.labels[ink]='取色'}
   setTool('pen');palette();draw();return
  }
  canvas.setPointerCapture(e.pointerId)
  drag={p,id:e.pointerId,x:scroller.scrollLeft+e.clientX,y:scroller.scrollTop+e.clientY}
  if(tool!=='move'){
   remember();stroke(f.pixels[part],p,p,tool==='erase'?-1:ink,W,H);draw()
  }
 }
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(tool==='move'){
   scroller.scrollLeft=drag.x-e.clientX;scroller.scrollTop=drag.y-e.clientY;return
  }
  const p=cell(e)
  if(p[0]===drag.p[0]&&p[1]===drag.p[1])return
  stroke(f.pixels[part],drag.p,p,tool==='erase'?-1:ink,W,H);drag.p=p;draw()
 }
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
 function download(sheet){
  const link=document.createElement('a'),c=document.createElement('canvas'),layer=document.createElement('canvas')
  if(sheet){
   c.width=W*4;c.height=H*Math.ceil(sections.length/4)
   sections.forEach((_,i)=>c.getContext('2d').drawImage(composite(layer,f,i,spec),W*(i%4),H*Math.floor(i/4)))
  }else composite(c,f,-1,spec)
  link.href=c.toDataURL();link.download='tisya-'+spec.kind+(sheet?'-layers':'')+'.png';link.click()
 }
 $('PNG').onclick=()=>download(false);$('Sheet').onclick=()=>download(true)
 $('Quit').onclick=modal.oncancel=()=>modal.remove()
 $('Save').onclick=()=>{
  f.note=$('Note').value;f.labels[ink]=$('Label').value
  const clean=create(f)
  if(clean.note!==f.note||clean.labels.some((v,i)=>v!==f.labels[i])){$('Notice').textContent='色名和叙事请用单行，不含尖括号。';return}
  if(options.current?.()===false)return modal.remove()
  try{apply(clean,book);modal.remove()}catch(e){$('Notice').textContent=e.message}
 }
 setTool('pen');refresh();modal.showModal()
}
