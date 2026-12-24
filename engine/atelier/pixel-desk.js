import {W,H,facade,sections,templates,stroke,describeHouse} from './facade.mjs'
import {composite} from './house.js'


export function pixelDesk(initial,apply){
 let f=facade(initial),part=4,ink=4,tool='pen',zoom=1,solo=false,drag=null
 const modal=document.createElement('dialog')
 modal.className='pixel-desk'
 const option=rows=>rows.map((v,i)=>'<option value="'+i+'">'+v+'</option>').join('')
 modal.innerHTML=`
 <header><b>建筑画室</b><button id="pxQuit">取消</button><button id="pxSave">采用到此格</button></header>
 <div class="pd-columns"><section>
 <div class="pd-toolbar"><select id="pxPart" aria-label="当前部件">${option(sections.map(r=>r[0]))}</select>
 <select id="pxType" aria-label="部件样式"></select><button id="pxSolo">看单层</button></div>
 <div class="pd-scroll"><canvas id="pxArt" width="${W}" height="${H}" aria-label="建筑绘制区"></canvas></div>
 <div class="pd-toolbar"><button id="pxZoom">放大</button><button id="pxUndo">撤回</button><button id="pxRedo">重做</button><button id="pxClear">还原本层</button></div>
 <small>${W} × ${H}　只改当前层。放大后用「移动」拖画布。</small>
 </section><section>
 <div class="pd-tools"><button data-px="pen">铅笔</button><button data-px="erase">橡皮</button><button data-px="pick">取色</button><button data-px="move">移动</button></div>
 <div id="pxPalette"></div>
 <div class="pd-toolbar"><input type="color" id="pxInk" aria-label="色卡颜色"><input id="pxLabel" aria-label="色名" size="6" maxlength="12"><button id="pxPaint">本层换色</button></div>
 <small id="pxHelp"></small>
 <div class="pd-toolbar"><select id="pxPreset" aria-label="整栋模板">${option(templates)}</select><button id="pxLoad">套用模板</button></div>
 <label>外观叙事<textarea id="pxNote" maxlength="120" rows="3" placeholder="钟面停在退潮那刻，檐下的燕子却每天都换方向。"></textarea></label>
 <button id="pxDescribe">按部件和色名拟写</button>
 <label class="pd-share"><input type="checkbox" id="pxShare">允许随公开地图发送这段描述</label>
 <small>仍受地图开关与物件可见性限制。自绘像素和色卡留在本档。</small>
 <div class="pd-toolbar"><button id="pxSheet">导出八层图集</button><button id="pxPNG">导出整栋 PNG</button></div>
 <p id="pxNotice" role="status"></p></section></div>`
 document.body.append(modal)
 const $=id=>modal.querySelector('#px'+id),canvas=$('Art'),scroller=canvas.parentNode
 const past=[],future=[]
 function remember(){
  past.push(structuredClone(f));if(past.length>24)past.shift()
  future.length=0
 }
 function draw(){
  composite(canvas,f,solo?part:-1)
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
  $('Ink').value=f.colors[ink];$('Label').value=f.labels[ink]
  $('Help').textContent=(sections[ink]?.[0]||'画笔 '+(ink-7))+' · '+f.colors[ink]+'。改色会同步更新用到这格的笔触。'
 }
 function refresh(){
  $('Part').value=part;$('Type').innerHTML=option(sections[part].slice(1));$('Type').value=f.parts[part]
  $('Share').checked=f.share;$('Note').value=f.note
  palette();draw()
 }
 const update=fn=>{remember();fn();refresh()}
 $('Part').onchange=()=>{ink=part=+$('Part').value;refresh()}
 $('Type').onchange=()=>update(()=>{f.parts[part]=+$('Type').value})
 $('Ink').onchange=()=>update(()=>{f.colors[ink]=$('Ink').value})
 $('Label').onchange=()=>update(()=>{f.labels[ink]=$('Label').value})
 $('Paint').onclick=()=>update(()=>{f.colors[part]=f.colors[ink];f.labels[part]=f.labels[ink];ink=part})
 $('Load').onclick=()=>update(()=>{f=facade({},+$('Preset').value)})
 $('Clear').onclick=()=>update(()=>{f.pixels[part]={}})
 $('Describe').onclick=()=>update(()=>{f.note=describeHouse(f)})
 $('Note').onchange=()=>{remember();f.note=$('Note').value;draw()}
 $('Share').onchange=()=>{remember();f.share=$('Share').checked;draw()}
 $('Solo').onclick=()=>{solo=!solo;$('Solo').textContent=solo?'看整栋':'看单层';draw()}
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
   remember();stroke(f.pixels[part],p,p,tool==='erase'?-1:ink);draw()
  }
 }
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  if(tool==='move'){
   scroller.scrollLeft=drag.x-e.clientX;scroller.scrollTop=drag.y-e.clientY;return
  }
  const p=cell(e)
  if(p[0]===drag.p[0]&&p[1]===drag.p[1])return
  stroke(f.pixels[part],drag.p,p,tool==='erase'?-1:ink);drag.p=p;draw()
 }
 canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
 function download(sheet){
  const link=document.createElement('a'),c=document.createElement('canvas'),layer=document.createElement('canvas')
  if(sheet){
   c.width=W*4;c.height=H*2
   sections.forEach((_,i)=>c.getContext('2d').drawImage(composite(layer,f,i),W*(i%4),H*Math.floor(i/4)))
  }else composite(c,f)
  link.href=c.toDataURL();link.download=sheet?'tisya-parts-72x88.png':'tisya-building.png';link.click()
 }
 $('PNG').onclick=()=>download(false);$('Sheet').onclick=()=>download(true)
 $('Quit').onclick=modal.oncancel=()=>modal.remove()
 $('Save').onclick=()=>{
  f.note=$('Note').value;f.labels[ink]=$('Label').value
  const clean=facade(f)
  if(clean.note!==f.note||clean.labels.some((v,i)=>v!==f.labels[i])){$('Notice').textContent='色名和叙事请用单行，不含尖括号。';return}
  apply(clean);modal.remove()
 }
 setTool('pen');refresh();modal.showModal()
}
