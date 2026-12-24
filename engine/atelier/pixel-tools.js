import {wheelPosition,rgbHSV,hsv,packPart,registerPart,removePart,readPart,applyPart} from './pixel-core.mjs'
import {paintPart} from './pixel-render.js'

export const paletteTools=`<details id="pxColorBox" open><summary>色环与明度</summary>
 <div class="pd-wheel"><canvas id="pxWheel" width="140" height="140" aria-label="拖动选色"></canvas>
 <div><output id="pxColor"></output><label>明度<input id="pxLight" type="range" min="0" max="100"></label>
 <small>中心偏灰，边缘鲜艳。拖动后松开生效。</small></div></div></details>`
export const libraryTools=`<details id="pxParts"><summary>部件库 · 登记与导入</summary>
 <p id="pxWhich"></p>
 <label>部件名<input id="pxName" maxlength="24" placeholder="给当前层起名"></label>
 <label>部件描述<input id="pxLore" maxlength="120" placeholder="选填，仅用于本机整理和导出"></label>
 <label id="pxWorn">关联装备<select id="pxWear"></select><small>关联后登记本层会保留原造型，穿上装备才显示新部件。</small></label>
 <div class="pd-toolbar"><button id="pxAdd">登记本层</button><button id="pxJSON">导出部件</button></div>
 <small>导出 JSON 含本层画面、色名及部件描述。PNG 按画布对齐，导入前可先看透明区域。</small>
 <label>从设备导入<input id="pxFile" type="file" accept="image/png,.png,.json"></label>
 <label>已登记部件<select id="pxShelf"></select></label>
 <div id="pxBefore" hidden><canvas id="pxPreview"></canvas><p id="pxText"></p>
 <div class="pd-toolbar"><button id="pxStamp">试装到本层</button><button id="pxRegister">登记候选</button><button id="pxUseLore">追加描述</button><button id="pxDrop">移出部件库</button></div></div>
 <small>登记与移除要在采用后保存。已穿戴的装备将覆盖对应图层，卸下恢复。</small>
 <p role="status" id="pxReport"></p></details>`

export function wheel($,begin,write,refresh){
 const canvas=$('Wheel'),g=canvas.getContext('2d'),light=$('Light')
 let h=0,s=1,v=1,pointer=null,base
 const disc=document.createElement('canvas');disc.width=disc.height=140
 const ctx=disc.getContext('2d')
 for(let y=-69;y<=69;y++)for(let x=-69;x<=69;x++){
  if(x*x+y*y>67*67)continue
  ctx.fillStyle=wheelPosition(x/67,y/67,1);ctx.fillRect(x+70,y+70,1,1)
 }
 function paint(){
  const color=hsv(h,s,v)
  g.clearRect(0,0,140,140);g.filter='brightness('+v+')';g.drawImage(disc,0,0);g.filter='none'
  const rad=h*Math.PI/180
  g.beginPath();g.arc(70+Math.cos(rad)*s*67,70+Math.sin(rad)*s*67,4,0,2*Math.PI)
  g.lineWidth=3;g.strokeStyle='#162337';g.stroke();g.lineWidth=1.4;g.strokeStyle='#fff';g.stroke()
  $('Color').textContent=color;$('Color').style.borderLeft='22px solid '+color
  light.value=Math.round(v*100)
  return color
 }
 function reset(hex){
  if(pointer!==null||base)return
  const next=rgbHSV(hex);h=next[0];s=next[1];v=next[2];paint()
 }
 function move(e){
  if(pointer!==e.pointerId)return
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*140-70,y=(e.clientY-r.top)/r.height*140-70
  h=(Math.atan2(y,x)*180/Math.PI+360)%360;s=Math.min(1,Math.hypot(x,y)/67)
  if(v===0)v=1
  write(paint())
 }
 canvas.onpointerdown=e=>{if(pointer!==null)return;begin();pointer=e.pointerId;canvas.setPointerCapture(pointer);move(e)}
 canvas.onpointermove=move
 canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>{if(pointer===e.pointerId){pointer=null;refresh()}}
 light.oninput=()=>{if(!base){begin();base=true}v=+light.value/100;write(paint())}
 light.onchange=()=>{base=false;refresh()}
 return reset
}

async function png(file,spec){
 const b=await file.slice(0,24).arrayBuffer(),d=new DataView(b)
 if(b.byteLength!==24||d.getUint32(0)!==0x89504e47||d.getUint32(4)!==0x0d0a1a0a)throw Error('请选择 PNG 图片')
 const w=d.getUint32(16),h=d.getUint32(20)
 if(!w||!h||w*h>4194304||Math.max(w,h)>4096)throw Error('PNG 最多 400 万像素，单边最多 4096')
 const image=await window.createImageBitmap(file)
 try{
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  canvas.width=spec.w;canvas.height=spec.h;g.imageSmoothingEnabled=false
  const scale=Math.min(spec.w/image.width,spec.h/image.height)
  const dw=Math.round(image.width*scale),dh=Math.round(image.height*scale)
  g.drawImage(image,Math.floor((spec.w-dw)/2),Math.floor((spec.h-dh)/2),dw,dh)
  return canvas
 }finally{image.close()}
}
export function partShelf($,spec,current,book,update,gear,restore){
 const report=s=>{$('Report').textContent=s}
 let last=-1,serial=0,chosen,stored
 function option(title,id){const o=document.createElement('option');o.textContent=title;o.value=id;return o}
 function list(){
  const {i}=current()
  const choices=book.parts.filter(p=>p.kind===spec.kind&&p.layer===i)
  $('Shelf').replaceChildren(option('本层可用 · '+choices.length,''),...choices.map(p=>option(p.name,p.id)))
  $('Which').textContent=spec.sections[i][0]+' · '+spec.w+' × '+spec.h+' · 本档 '+book.parts.length+'/96'
  $('Worn').hidden=spec.kind!=='actor'
  $('Wear').replaceChildren(option('不绑定装备',''),...gear.filter(g=>g.layer===i||g.layer===null).map(g=>option(g.title,g.id)))
 }
 function reset(){
  serial++;chosen=stored=null;$('Before').hidden=true;$('File').value='';report('');list()
 }
 function refresh(){
  const {f,i}=current()
  if(last===i)return
  last=i;reset();$('Name').value=f.custom[i]?.name||'';$('Lore').value=f.custom[i]?.note||''
 }
 function show(p,id){
  const {i}=current()
  chosen=readPart(p,spec,i);stored=id
  const f=spec.create();applyPart(f,chosen,spec,i)
  paintPart($('Preview'),spec,f,i)
  $('Text').textContent=[p.name,p.label,p.note,...gear.filter(g=>id&&book.bindings[g.id]===id).map(g=>'已关联 '+g.title)].filter(Boolean).join(' · ')
  $('UseLore').hidden=!p.note
  $('Before').hidden=false;$('Drop').hidden=!id
  $('Wear').onchange=()=>{$('Register').textContent=id?$('Wear').value?'关联所选装备':'解除全部关联':'登记候选'}
  $('Wear').onchange()
  $('Register').hidden=!!id&&spec.kind!=='actor'
 }
 const fail=e=>report(e.code==='PIXEL_PART'?e.message+'，请核对图层是否为空':e.message||'导入失败')
 const action=(id,fn)=>$(id).onclick=()=>{try{fn()}catch(e){fail(e)}}
 function capture(){
  const {f,i}=current(),c=document.createElement('canvas')
  paintPart(c,spec,f,i)
  const name=$('Name').value.trim()||spec.sections[i][0]+' '+(book.parts.length+1)
  return packPart(c,spec,i,name,f.colors[i],f.labels[i],$('Lore').value)
 }
 function add(p,painted=false){
  const key=$('Wear').value
  Object.assign(book,registerPart(book,p,spec,key))
  if(key&&painted)restore()
  reset();report(key?'已关联，采用后穿戴可见':'已加入草稿，采用并保存后保留')
 }
 action('Add',()=>add(capture(),true))
 action('JSON',()=>{
  const p=capture(),a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(p)],{type:'application/json'}))
  a.href=url;a.download='tisya-'+p.kind+'-'+p.layer+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 })
 $('Shelf').onchange=()=>{
  const row=book.parts.find(p=>p.id===$('Shelf').value)
  serial++;$('Before').hidden=true;report('')
  if(row)try{show(row,row.id)}catch(e){fail(e)}
 }
 $('File').onchange=async()=>{
  const file=$('File').files[0],n=++serial,{i,f}=current()
  $('Before').hidden=true;$('Shelf').value=''
  if(!file)return
  const live=()=>n===serial&&$('File').isConnected&&i===current().i&&options.current?.()!==false
  try{
   const json=/\.json$/i.test(file.name)
   if(file.size>(json?196608:8388608))throw Error('JSON 最大 192 KiB，PNG 最大 8 MiB')
   const p=json?JSON.parse(await file.text()):packPart(await png(file,spec),spec,i,file.name.slice(0,-4).slice(0,24),f.colors[i],f.labels[i],'')
   if(live()){show(p);report('预览中，尚未修改')}
  }catch(e){if(live())report(e.code==='PIXEL_PART'?'部件为空或不匹配，请核对类别、图层与尺寸':'未能读取，请检查 PNG 或部件 JSON 的格式与大小')}
 }
 action('Stamp',()=>{
  const {f,i}=current(),p=chosen
  update(()=>applyPart(f,p,spec,i))
  $('Name').value=p.name;$('Lore').value=p.note
  report('已试装，原叙事保持不变')
 })
 action('UseLore',()=>{
  const {f}=current(),next=[f.note,chosen.note].filter(Boolean).join('，')
  if(next.length>120)throw Error('请先缩短外观叙事，最多 120 字')
  update(()=>{f.note=next;f.share=false});report('已追加到私有叙事，公开需重新勾选')
 })
 action('Register',()=>{
  if(!stored)return add(chosen)
  const key=$('Wear').value
  if(key)book.bindings[key]=stored
  else for(const [id,val] of Object.entries(book.bindings))if(val===stored)delete book.bindings[id]
  reset();report(key?'已更新装备关联':'已解除该部件的装备关联')
 })
 action('Drop',()=>{Object.assign(book,removePart(book,stored));reset();report('已从草稿移除，已采用的外观副本保留')})
 return refresh
}
