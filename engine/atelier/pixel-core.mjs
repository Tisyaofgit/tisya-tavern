export function stroke(pixels,from,to,index,W=72,H=88){
 const dx=to[0]-from[0],dy=to[1]-from[1],n=Math.max(1,Math.abs(dx),Math.abs(dy))
 for(let i=0;i<=n;i++){
  const x=Math.round(from[0]+dx*i/n),y=Math.round(from[1]+dy*i/n)
  if(x>=0&&x<W&&y>=0&&y<H)pixels[y*W+x]=index
 }
}

export const hexColor=s=>typeof s==='string'&&/^#[a-fA-F\d]{6}$/.test(s)
export const textOk=(s,max)=>typeof s==='string'&&s.length<=max&&!/[<>\u0000-\u001f\u007f]/.test(s)
export function hsv(h,s,v){
 const f=n=>{
  const k=(n+h/60+6)%6
  return Math.round(v*(1-s*Math.max(0,Math.min(k,4-k,1)))*255).toString(16).padStart(2,'0')
 }
 return '#'+f(5)+f(3)+f(1)
}
export function rgbHSV(hex){
 const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
 const v=Math.max(r,g,b),d=v-Math.min(r,g,b)
 return [!d?0:((v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d)*60+360)%360,v?d/v:0,v]
}
export function recolor(hex,from,to){
 if(from===to)return hex
 const [h,s,v]=rgbHSV(hex),[a,b,c]=rgbHSV(from),[x,y,z]=rgbHSV(to)
 const unit=n=>Math.min(1,Math.max(0,n))
 return hsv(h-a+x,unit(s-b+y),unit(v-c+z))
}
export function wheelPosition(x,y,level){
 return hsv(Math.atan2(y,x)*180/Math.PI,Math.min(1,Math.hypot(x,y)),level)
}
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const requireValid=ok=>{if(!ok)throw Object.assign(Error('部件格式、类型、图层或尺寸不匹配'),{code:'PIXEL_PART'})}
export function readPart(data,spec,layer){
 const {kind,w,h,sections}=spec
 requireValid(plain(data)&&data.format==='tisya.pixel-part/1'&&data.kind===kind&&data.w===w&&data.h===h&&Number.isInteger(data.layer)&&sections[data.layer]&&(layer===undefined||data.layer===layer))
 requireValid(textOk(data.name,24)&&data.name.trim()&&textOk(data.note,120)&&textOk(data.label,12)&&hexColor(data.primary))
 requireValid(plain(data.ink))
 const ink={}
 for(const [k,v] of Object.entries(data.ink)){
  requireValid(/^(0|[1-9][0-9]{0,3})$/.test(k)&&+k<w*h&&hexColor(v))
  ink[k]=v.toLowerCase()
 }
 requireValid(Object.keys(ink).length)
 return {format:data.format,kind,w,h,layer:data.layer,name:data.name.trim(),label:data.label,primary:data.primary.toLowerCase(),note:data.note,ink}
}
export function packPart(canvas,spec,layer,name,primary,label,note){
 const {w,h,kind}=spec,bytes=canvas.getContext('2d').getImageData(0,0,w,h).data,ink={}
 for(let i=0;i<bytes.length;i+=4)if(bytes[i+3]>=128){
  ink[i/4]='#'+[bytes[i],bytes[i+1],bytes[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('')
 }
 return readPart({format:'tisya.pixel-part/1',kind,w,h,layer,name,primary,label,note,ink},spec,layer)
}
export function registerPart(book,part,spec,bind=''){
 const clean=readPart(part,spec)
 const parts=[...(book?.parts||[])]
 if(parts.length>=96)throw Error('本档最多登记 96 个部件，请先移除不再需要的部件')
 const id=crypto.randomUUID()
 parts.push({id,...clean})
 const bindings={...book?.bindings}
 if(bind){
  requireValid(spec.kind==='actor'&&/^actor:[a-zA-Z0-9_-]{1,64}$/.test(bind))
  bindings[bind]=id
 }
 return {...book,parts,bindings}
}
export function removePart(book,id){
 const bindings=Object.fromEntries(Object.entries(book.bindings||{}).filter(([,v])=>v!==id))
 return {...book,parts:book.parts.filter(p=>p.id!==id),bindings}
}
export function applyPart(f,part,spec,layer){
 const p=readPart(part,spec,layer)
 f.custom[layer]=p;f.pixels[layer]={};f.colors[layer]=p.primary;f.labels[layer]=p.label
 // Imported text stays private until the user explicitly adopts its description.
}
export function normalizeLayers(raw,spec,base){
 const {sections,w,h}=spec
 const pick=(v,n,def)=>Number.isInteger(v)&&v>=0&&v<n?v:def
 const colors=base.colors.map((v,i)=>hexColor(raw?.colors?.[i])?raw.colors[i]:v)
 const custom={}
 for(const [i,p] of Object.entries(raw?.custom||{})){
  try{if(String(+i)===i)custom[i]=readPart(p,spec,+i)}catch{}
 }
 return {parts:sections.map((s,i)=>pick(raw?.parts?.[i],s.length-1,base.parts[i]||0)),
  colors,labels:base.labels.map((v,i)=>textOk(raw?.labels?.[i],12)?raw.labels[i]:v),custom,
  pixels:sections.map((_,i)=>Object.fromEntries(Object.entries(raw?.pixels?.[i]||{}).filter(([k,v])=>/^(0|[1-9]\d{0,3})$/.test(k)&&+k<w*h&&Number.isInteger(v)&&v>=-1&&v<colors.length))),
  note:textOk(raw?.note,120)?raw.note:'',share:raw?.share===true}
}
export function drawInk(canvas,f,i){
 const g=canvas.getContext('2d'),w=canvas.width,custom=f.custom?.[i]
 if(custom){
  g.clearRect(0,0,w,canvas.height)
  const paint=new Map()
  for(const [k,v] of Object.entries(custom.ink)){
   if(!paint.has(v))paint.set(v,recolor(v,custom.primary,f.colors[i]))
   g.fillStyle=paint.get(v);g.fillRect(k%w,Math.floor(k/w),1,1)
  }
 }
 for(const [k,j] of Object.entries(f.pixels[i])){
  const x=k%w,y=Math.floor(k/w)
  if(j===-1)g.clearRect(x,y,1,1)
  else {g.fillStyle=f.colors[j];g.fillRect(x,y,1,1)}
 }
}
export function layerText(f,spec){
 return spec.sections.flatMap((s,i)=>{
  const type=f.custom[i]?.name||s[1+f.parts[i]]
  if(type==='无'&&!Object.values(f.pixels[i]).some(v=>v>=0))return []
  return [f.colors[i]&&f.labels[i]+(type==='无'?s[0]:type)]
 }).join('，').slice(0,120)
}
export const sharedNote=f=>f?.share===true&&textOk(f.note,120)?f.note:''
