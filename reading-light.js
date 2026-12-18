// Independent ambient sky and short, clipped reading effects. No document-wide gesture handlers.
const tau = 2 * Math.PI
function layer(document,w,h){
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  return c.getContext('2d')
}
function surface(c,w,h){
  const k=Math.min(2,c.ownerDocument.defaultView.devicePixelRatio||1,8192/Math.max(1,w,h),Math.sqrt(4000000/Math.max(1,w*h)))
  c.width=w*k; c.height=h*k
  const g=c.getContext('2d')
  g.scale(k,k)
  return g
}
function light(g,x,y,r,a,color='#fff1ca',rays=false){
  if(a<=0 || r<.1)return
  g.save()
  g.globalAlpha=Math.min(1,a)
  g.translate(x,y)
  const halo=g.createRadialGradient(0,0,0,0,0,r)
  halo.addColorStop(0,'white');halo.addColorStop(.11,color);halo.addColorStop(.28,color+'65');halo.addColorStop(1,color+'00')
  g.fillStyle=halo;g.fillRect(-r,-r,r*2,r*2)
  if(rays){
    g.fillStyle=color
    g.beginPath()
    for(let j=0;j<8;j++){
      const b=j*Math.PI/4, l=j%2?.076*r:j%4?r:r*.68
      g.lineTo(l*Math.cos(b),l*Math.sin(b))
    }
    g.fill()
  }
  g.restore()
}
// A density field with a sunlit rim, a warmer base and broken edges.
let vapour
function cloud(document){
  if(vapour)return vapour
  const w=384,h=144,g=layer(document,w,h),im=g.createImageData(w,h)
  const grid=Float32Array.from({length:65536},()=>Math.random())
  const smooth=x=>x*x*(3-2*x)
  function noise(x,y){
    const a=Math.floor(x),b=Math.floor(y),u=smooth(x-a),t=smooth(y-b)
    const row=j=>grid[(j*256+a)&65535]*(1-u)+grid[(j*256+a+1)&65535]*u
    return row(b)*(1-t)+row(b+1)*t
  }
  const density=new Float32Array(w*h)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const u=x/w,v=y/h,i=y*w+x
    let f=0
    for(let k=1;k<=64;k*=2)f+=(noise((u*5+1)*k,(v*2+1)*k)-.5)*.67/k**.74
    const d=density[i]=Math.max(0,Math.min(1, (.35+f-(u-.5)**2*3.5-(v-.52+.09*Math.sin(u*8))**2*3.6)*3))
    const sun=Math.min(1,.85-v*.8+(d-(density[i-4*w]||0))*.65)
    im.data.set([239+sun*24,183+sun*73,155+sun*93,d*235],4*i)
  }
  g.putImageData(im,0,0); vapour=g.canvas
  return vapour
}
const reduced=win=>win.matchMedia('(prefers-reduced-motion: reduce)').matches
function environment(node){
  const document=node.ownerDocument,win=document.defaultView
  return {document,win,requestAnimationFrame:win.requestAnimationFrame.bind(win),cancelAnimationFrame:win.cancelAnimationFrame.bind(win)}
}
export function sky(canvas,scene,weather=()=>({})){
  const {document,win,requestAnimationFrame,cancelAnimationFrame}=environment(canvas)
  const pref=win.matchMedia('(prefers-reduced-motion: reduce)')
  let w,h,g,raf,last=-100,heldAt=null,delay=0
  const points=Array.from({length:300},()=>[Math.random(),Math.random(),Math.random(),Math.random()*tau])
  function render(now){
    if(heldAt!==null)return
    if(now-last<33){raf=requestAnimationFrame(render);return}
    last=now
    const t=(now-delay)/1000
    g.clearRect(0,0,w,h)
    g.globalCompositeOperation='screen'
    if(scene==='dawn'){
      for(let i=0;i<10;i++){
        const k=i/10, width=w*(.45+k*.56), height=Math.min(h*.36,width*.42)
        const x=((i*.38197+t*(.009+.026*k))%1)*(w+width)-width
        const y=h*(.03+.82*((i*.633)%1)) + Math.sin(t*.54+i)*14
        g.globalAlpha=.21+.34*k
        g.drawImage(cloud(document),x,y,width,height)
      }
      g.globalAlpha=1
    }
    for(const [u,v,s,p] of points.slice(0,scene==='stars'?Math.min(300,w*h/1900):65)){
      const beat=(1+Math.sin(t*(.72+.83*s)+p))/2
      if(scene==='stars'){
        const x=((u+t*.005)%1)*w,y=v*h
        light(g,x,y,(1.7+beat*3+s**14*11),.06+.94*beat**1.8,s>.75?'#ffebc6':'#c7e4ff',s>.875)
      }else if(scene==='water'){
        g.save()
        g.translate(((u+t*.023)%1)*w,h*v+Math.sin(t*1.4+p)*8)
        g.scale(2+s*2,.68)
        light(g,0,0,2+beat*5,beat**3*.69,'#a7fff4')
        g.restore()
      }else light(g,(u*w+12*t)%w,h*(1-(v+t*.016)%1),s*5,beat*.8)
    }
    const options=weather()
    if(options.落雪||options.斜雨)for(const [u,v,s,p] of points.slice(0,55)){
      if(options.落雪)light(g,(u*w+Math.sin(t+p)*16+w)%w,(v*h+t*(18+26*s))%h,2+s*4,.68,'#f4ffff')
      if(options.斜雨){
        const x=(u*w-t*82%w+w)%w,y=(v*h+t*385)%h
        g.strokeStyle='#c9e5ff66';g.beginPath();g.moveTo(x,y);g.lineTo(x-3,y+14);g.stroke()
      }
    }
    if(!pref.matches)raf=requestAnimationFrame(render)
  }
  function resize(){
    cancelAnimationFrame(raf)
    w=canvas.clientWidth;h=canvas.clientHeight;if(w&&h){g=surface(canvas,w,h);last=-100;render(win.performance.now())}
  }
  const ro=win.ResizeObserver?new win.ResizeObserver(resize):null;ro?.observe(canvas)
  resize()
  pref.addEventListener('change',resize)
  const stop=()=>{cancelAnimationFrame(raf);ro?.disconnect();pref.removeEventListener('change',resize)}
  stop.hold=value=>{
    if(value===(heldAt!==null))return
    const now=win.performance.now()
    if(value){heldAt=now;cancelAnimationFrame(raf);return}
    delay+=now-heldAt;heldAt=null
    if(!w||!h)resize()
    else if(!pref.matches)raf=requestAnimationFrame(render)
  }
  return stop
}
const running=new WeakMap()
export function illuminate(block,scene,clientX,clientY){
  const {document,win,requestAnimationFrame,cancelAnimationFrame}=environment(block)
  if(reduced(win))return
  running.get(block)?.()
  const c=document.createElement('canvas')
  c.setAttribute('aria-hidden','true')
  c.style.cssText='position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;pointer-events:none;z-index:2'
  const {left,top,width:w,height:h}=block.getBoundingClientRect()
  const g=surface(c,w,h),x=clientX-left,y=clientY-top
  const dayCloud=scene==='dawn'&&document.documentElement.dataset.tisyaTheme==='day'
  if(scene==='dawn'){
    if(dayCloud)c.style.mixBlendMode='multiply'
    // Feather the mist inside the paragraph, including short translation lines.
    c.style.maskImage='linear-gradient(90deg,transparent,#000 min(16px,12%),#000 calc(100% - min(16px,12%)),transparent),linear-gradient(transparent,#000 min(15px,30%),#000 calc(100% - min(15px,30%)),transparent)'
    c.style.maskComposite='intersect'
  }
  block.append(c)
  const seeds=Array.from({length:39},()=>[Math.random(),Math.random(),Math.random()])
  let raf
  function clear(){cancelAnimationFrame(raf);c.remove();c.width=0;if(running.get(block)===clear)running.delete(block)}
  running.set(block,clear)
  const start=win.performance.now()
  function frame(now){
    const t=(now-start)/(scene==='stars'?940/1.5:1270)
    if(t>=1 || !block.isConnected){clear();return}
    g.clearRect(0,0,w,h)
    const a=Math.min(1,t*12)*(1-t**1.6),e=1-(1-t)**2
    if(scene==='dawn'){
      // Colour only this gesture's vapour. The ambient cloud texture stays untouched.
      const reach=Math.min(148,Math.max(80,w*.34))
      const drift=y<h*.35?1:-1
      for(let i=0;i<12;i++){
        const [b,d,q]=seeds[i],side=i%2?1:-1
        const length=(54+d*90)*(1+e*.37)
        g.save()
        g.translate(x+side*(e*reach*(.34+.81*q)+i*1.5),y+(b-.5)*(15+46*e)+drift*e*13)
        g.rotate(side*(.15-b*.34));g.scale(side,1)
        g.globalAlpha=dayCloud ? .38 : .28
        g.drawImage(cloud(document),-length*.47,-length*.19,length,length*.38)
        g.restore()
      }
      g.save()
      const radius=32+reach*e
      const colour=g.createRadialGradient(x,y,0,x,y,radius)
      colour.addColorStop(0,dayCloud?'#ffcd59':'#fff29f')
      colour.addColorStop(.28,dayCloud?'#ff9f4d':'#ffa14a')
      colour.addColorStop(.59,dayCloud?'#ff7875':'#ff7780')
      colour.addColorStop(.83,dayCloud?'#ef75a4':'#e68eba')
      colour.addColorStop(1,dayCloud?'#bf88e4':'#bf96ff')
      g.globalCompositeOperation='source-in'
      g.globalAlpha=a*(dayCloud ? .61 : .55)
      g.fillStyle=colour
      g.fillRect(0,0,w,h)
      g.restore()
      light(g,x,y,34*(1-t),a,dayCloud?'#ffb747':'#fff0ac',true)
      for(const [b,d,q] of seeds) light(g,x+Math.cos(q*tau)*(12+b*109)*e,y+Math.sin(q*tau)*(6+d*36)*e+drift*e*18,2+d*5,a,dayCloud?'#ffa255':'#ffe4a5',d>.82)
    }else if(scene==='stars'){
      const dx=x>w/2?-1:1,dy=y>h/2?-.3:.3
      const dist=Math.min(355,Math.max(x,w-x)*.96,Math.max(y,h-y)*3.1)
      g.save();g.translate(x,y);g.scale(dx,dy<0?-1:1);g.rotate(Math.atan(.3))
      const head=dist*e,tail= Math.min(head+50,190)*(1-.5*t)
      const streak=g.createLinearGradient(head-tail,0,head,0)
      streak.addColorStop(0,'#5684ff00');streak.addColorStop(.64,'#a8ceff99');streak.addColorStop(1,'#fffbeb')
      g.fillStyle=streak;g.globalAlpha=a;g.shadowBlur=10;g.shadowColor='#8bbdff'
      g.beginPath();g.moveTo(head-tail,0);g.lineTo(head,-2);g.lineTo(head,2);g.fill()
      g.shadowBlur=0;light(g,head,0,24,a,'#cbeaff',true)
      for(const [b,d,q] of seeds)light(g,head-q*tail,(d-.5)*q*(16+22*t),1+3*b,a*(1-q),'#c9dcff')
      g.restore()
    }else{
      for(let j=0;j<3;j++){
        const r=(e-j*.16)*Math.min(w*.5,180)
        if(r<=0)continue
        g.beginPath();g.ellipse(x,y,r,r*.4,0,0,tau)
        g.strokeStyle='#a5f5ea';g.globalAlpha=a*.8;g.lineWidth=1.4;g.stroke()
        for(const [b,d,q] of seeds.slice(0,16))light(g,x+r*Math.cos(b*tau),y+r*.4*Math.sin(b*tau),2+q*6,d*a,'#c4fff1')
      }
    }
    raf=requestAnimationFrame(frame)
  }
  raf=requestAnimationFrame(frame)
  return clear
}

// Short sparkling wake for horizontal drags. Vertical gestures stay native.
export function trace(block,scene){
  const {document,win,requestAnimationFrame,cancelAnimationFrame}=environment(block)
  if(reduced(win))return ()=>{}
  running.get(block)?.()
  const c=document.createElement('canvas'),rect=block.getBoundingClientRect()
  const g=surface(c,rect.width,rect.height)
  c.setAttribute('aria-hidden','true')
  c.style.cssText='position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;pointer-events:none;z-index:2'
  const color={stars:'#cdeaff',dawn:'#ffdfa2',water:'#95fff5'}[scene]
  block.append(c)
  let points=[],raf
  function clear(){cancelAnimationFrame(raf);c.remove();c.width=0;if(running.get(block)===clear)running.delete(block)}
  running.set(block,clear)
  function draw(now){
    points=points.filter(p=>now-p.t<435)
    if(!points.length||!block.isConnected){clear();return}
    g.clearRect(0,0,rect.width,rect.height)
    g.globalCompositeOperation='lighter'
    points.forEach(({x,y,t,phase},i)=>{
      const age=Math.max(0,(now-t)/435),strength=(1-age)**2
      if(i){
        g.beginPath();g.moveTo(points[i-1].x,points[i-1].y);g.lineTo(x,y)
        g.lineWidth=1.6*strength;g.strokeStyle=color;g.globalAlpha=.6*strength;g.stroke()
      }
      g.globalAlpha=1
      light(g,x+Math.cos(phase)*age*12,y-age*(10+Math.sin(phase)*23),4+3*Math.sin(phase),strength,color,scene==='stars')
    })
    raf=requestAnimationFrame(draw)
  }
  const push=(x,y)=>{
    if(!c.isConnected)return
    points.push({x:x-rect.left,y:y-rect.top,t:win.performance.now(),phase:Math.random()*tau})
    if(points.length>38)points.shift()
    if(!raf)raf=requestAnimationFrame(draw)
  }
  push.dispose=clear
  return push
}
