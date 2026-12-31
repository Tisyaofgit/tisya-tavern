// A layout is a view of an independent set of readings. Never reconstruct
// a missing score from its neighbours or from a displayed 3-D position.
const valid=ok=>{if(!ok)throw Object.assign(Error('TAG_GRAPH'),{code:'TAG_GRAPH'});};
const own=(o,k)=>Object.getOwnPropertyDescriptor(o,k)?.value;
const record=o=>o!==null&&typeof o==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const freeze=Object.freeze;
const tidy=n=>Math.round(n*1e9)/1e9;
const vector=xs=>freeze(xs.map(tidy));
const signed=n=>n>0?'+'+n:String(n);

export function graphLayout({layout,lines=[]},roots,resolve){
 const anchors=new Map(),paths=[],seen=new Set();
 if(layout!==undefined){
  valid(record(layout)&&Object.keys(layout).length===roots.length);
  let size;
  for(const name of Object.keys(layout)){
   const k=resolve(name),p=own(layout,name);
   valid(roots.includes(k)&&!anchors.has(k)&&Array.isArray(p)&&[2,3].includes(p.length));
   size??=p.length;
   valid(p.length===size);
   const point=Array.from({length:size},(_,i)=>own(p,i));
   valid(point.every(n=>Number.isFinite(n)&&Math.abs(n)<=1)&&point.some(n=>n!==0));
   const sig=JSON.stringify(point);
   valid(!seen.has(sig));
   seen.add(sig);anchors.set(k,freeze(point));
  }
 }
 valid(Array.isArray(lines)&&lines.length<=128);
 for(const line of lines){
  valid(record(line)&&Object.keys(line).every(k=>['from','to','via'].includes(k)));
  const via=line.via??[];
  valid(Array.isArray(via)&&via.length<=32);
  const keys=[line.from,...via,line.to].map(resolve);
  valid(keys.every(k=>roots.includes(k))&&new Set(keys).size===keys.length);
  const sig=JSON.stringify(keys);
  valid(!seen.has(sig));seen.add(sig);paths.push(freeze(keys));
 }
 return points=>{
  const positions=Object.create(null);
  for(const [k,anchor] of anchors){
   const score=points.get(k)?.current;
   if(Number.isFinite(score))positions[k]=vector(anchor.map(n=>n*score/100));
  }
  const routes=[];
  for(const path of paths){
   const from=path[0],to=path.at(-1),scores=path.map(k=>points.get(k)?.current);
   if(!scores.every(Number.isFinite))continue;
   const a=scores[0],b=scores.at(-1),fraction=a+b?b/(a+b):null;
   // Equal spans between authored landmarks. A zero/zero pair has no
   // position on the line. It is not a balanced, fully active midpoint.
   let point=null;
   if(fraction!==null&&anchors.size){
    const x=fraction*(path.length-1),i=Math.min(Math.floor(x),path.length-2);
    const l=anchors.get(path[i]),r=anchors.get(path[i+1]);
    point=vector(l.map((value,j)=>value+(r[j]-value)*(x-i)));
   }
   routes.push(freeze({from,to,path,point,fraction:fraction===null?null:tidy(fraction),
    intensity:tidy((a+b)/2),scores:freeze(scores),shape:freeze(anchors.size?path.map(k=>positions[k]):[])}));
  }
  return {positions:freeze(positions),lines:freeze(routes)};
 };
}

export function graphMotion(ids,names,score,render){
 function trace(input){
  if(!record(input))return null;
  const base=own(input,'base'),history=own(input,'history');
  if(!record(base)||!Array.isArray(history)||history.length<2||history.length>256)return null;
  // Keep one scoring scope per trace. Repeated values still occupy their
  // own time points and count towards the path, including pauses and turns.
  const frames=[],scope=Object.create(null);
  for(let i=0;i<history.length;i++){
   const point=own(history,i);
   if(!record(point)||!Object.keys(point).every(k=>k==='at'||k==='growth'))return null;
   const at=own(point,'at'),growth=own(point,'growth');
   if(!Number.isFinite(at)||i&&at<=frames.at(-1).at||!record(growth))return null;
   // Each row is a cumulative displacement from the same baseline.
   const result=score({base,growth},scope);
   if(!result)return null;
   frames.push(freeze({at,result}));
  }
  const motion=new Map();
  for(const id of ids){
   const readings=frames.map(f=>f.result.vertices[id]?.current);
   if(!readings.every(Number.isFinite))continue;
   let travel=0,turns=0,sign=0,step=0;
   const changes=[];
   for(let i=1;i<readings.length;i++){
    step=tidy(readings[i]-readings[i-1]);
    changes.push(step);
    travel+=Math.abs(step);
    if(!step)continue;
    if(sign&&sign!==Math.sign(step))turns++;
    sign=Math.sign(step);
   }
   motion.set(id,freeze({net:tidy(readings.at(-1)-readings[0]),travel:tidy(travel),step,turns,
    changes:freeze(changes)}));
  }
  return freeze({frames:freeze(frames),last:frames.at(-1).result,motion:freeze(Object.fromEntries(motion))});
 }
 function renderTrace(trace,options={}){
  if(!trace)return '';
  const summary=render(trace.last,options);
  const changes=Object.entries(trace.motion).filter(([k,m])=>
   (!trace.last.vertices[k].derived||['model','view'].includes(options.layer))&&(m.turns||m.step&&m.step!==m.net))
   .sort(([,a],[,b])=>b.turns-a.turns||b.travel-a.travel).slice(0,Math.min(options.limit??6,3))
   .map(([k,m])=>names.get(k)+(m.turns?'折返'+m.turns+'次':'')+'，累计变化'+m.travel+'，最近'+signed(m.step));
  return changes.length?summary+'｜'+changes.join('。'):summary;
 }
 return {trace,renderTrace};
}
