// Each vertex is an independently scored drive. Signed edges act once on
// the same snapshot. Faces describe co-presence, never a persistent trait.
import {graphLayout,graphMotion} from './tag-motion.mjs';
import {record,resolveReadings} from './tag-vocabulary.mjs';
import {createPlanCache,oncePerKey} from './service-batch.mjs';

const own=(o,k)=>Object.getOwnPropertyDescriptor(o,k)?.value;
const shape=(o,keys)=>record(o)&&Reflect.ownKeys(o).every(k=>
 keys.includes(k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value'));
const check=ok=>{if(!ok)throw Object.assign(Error('TAG_GRAPH'),{code:'TAG_GRAPH'});};
const word=x=>typeof x==='string'&&x.length>0&&x.length<=100&&x===x.trim()&&!/[<>{}\u0000-\u001f]/u.test(x);
const list=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&
 Array.from({length:a.length},(_,i)=>own(a,i)).every(x=>x!==undefined);
const unique=a=>new Set(a).size===a.length;
const tidy=n=>Math.round(n*1e9)/1e9;
const bound=n=>tidy(Math.max(0,Math.min(100,n)));
const channels=['setting','narrative','aesthetic'];
const freeze=Object.freeze;
const signed=n=>n>0?'+'+n:String(n);

// A single trajectory and a whole graph use exactly the same coordinates.
// An observed zero growth is distinct from an unreadable history.
export function profileReader(input,resolve,clamp){
 return readPoint(input,resolve,clamp);
}
function readPoint(input,resolve,clamp,trace){
 if(!record(input))return null;
 const base=own(input,'base'),growth=own(input,'growth'),offset=Object.hasOwn(input,'offset')?own(input,'offset'):{};
 if(!record(base)||!record(growth)||!record(offset))return null;
 const b=trace?.base??resolveReadings(base,resolve),g=resolveReadings(growth,resolve),o=resolveReadings(offset,resolve);
 if(trace)trace.base=b;
 const start=Object.create(null),current=Object.create(null),view=Object.create(null);
 for(const [key,x] of b){
  const d=g.get(key),s=o.has(key)?o.get(key):0;
  if(!Number.isFinite(x)||clamp(key,x)!==x||!Number.isFinite(d)||!Number.isFinite(s))continue;
  const y=clamp(key,x+d),z=y===null?null:clamp(key,y+s);
  if(z===null)continue;
  start[key]=x;current[key]=y;view[key]=z;
 }
 return profile=>{
  // Only a profile's own normalized dimensions can affect its score.
  // Missing observations stay absent even when the baseline is shared.
  const {ids}=profile;
  const same=(left,right)=>ids?.length&&ids.every(id=>left[id]===right[id]);
  const cache=trace&&ids?.length&&oncePerKey(trace.profiles??=new Map(),profile,()=>createPlanCache(32));
  function evaluate(row){
   if(!cache)return profile.score(row);
   const key=ids.length===1?row[ids[0]]:JSON.stringify(ids.map(id=>row[id]));
   return cache.get(key,()=>profile.score(row));
  }
  const a=evaluate(start),b=same(start,current)?a:evaluate(current);
  const c=same(current,view)?b:same(start,view)?a:evaluate(view);
  return [a,b,c].every(Number.isFinite)?{base:tidy(a),current:tidy(b),shown:tidy(c)}:null;
 };
}

export function compileTagGraph(spec,{resolveTag,label,profile,resolveDimension,clamp,strength}){
 check(shape(spec,['id','label','aliases','owners','complete','layout','lines','vertices','edges','faces','opposites']));
 const {id,label:title,owners=['character'],complete=false,vertices,edges=[],faces=[],opposites=[]}=spec;
 check(typeof complete==='boolean'&&word(id)&&word(title)&&list(owners,1,2)&&unique(owners)&&owners.every(o=>['character','relation'].includes(o)));
 check(list(vertices,2,128)&&list(edges,0,512)&&list(faces,0,128)&&list(opposites,0,128));
 function key(name){
  const k=word(name)&&resolveTag(name);
  check(k&&word(label(k))&&!Object.hasOwn(Object.prototype,k));
  return k;
 }
 const roots=vertices.map(key);
 check(unique(roots));
 const layout=graphLayout(spec,roots,key);
 const incoming=new Map(roots.map(k=>[k,new Map()]));
 for(const edge of edges){
  check(shape(edge,['from','to','weight']));
  const a=key(edge.from),b=key(edge.to),w=edge.weight;
  check(a!==b&&incoming.has(a)&&incoming.has(b)&&!incoming.get(b).has(a)&&
   Number.isFinite(w)&&w!==0&&Math.abs(w)<=100);
  incoming.get(b).set(a,w);
 }
 const pairs=[],paired=new Set();
 for(const row of opposites){
  check(list(row,2,2));
  const [a,b]=row.map(key),token=JSON.stringify([a,b].sort());
  check(a!==b&&incoming.has(a)&&incoming.has(b)&&!paired.has(token));
  paired.add(token);pairs.push({a,b});
 }
 const derived=new Set(),pending=[];
 for(const row of faces){
  check(shape(row,['of','min','derive','channel','text'])&&list(row.of,2,32));
  const of=row.of.map(key),min=row.min??1;
  check(unique(of)&&Number.isFinite(min)&&min>0&&min<=100);
  const derive=Object.hasOwn(row,'derive')?key(row.derive):null;
  if(derive){
   check(!derived.has(derive)&&!incoming.has(derive)&&!profile(derive));
   derived.add(derive);
  }
  if(!derive||Object.hasOwn(row,'text')||Object.hasOwn(row,'channel')){
   check(channels.includes(row.channel)&&typeof row.text==='string'&&row.text.trim()&&row.text.length<=1024&&
    !/[\u0000-\u001f]|\{\{|<%/u.test(row.text));
  }
  pending.push({of,min,derive,channel:row.channel,text:row.text?.trim()});
 }
 // Faces may depend on previously derived concepts. Registration order
 // cannot choose a winner or make a cycle converge.
 const ready=new Set(roots),ordered=[];
 while(pending.length){
  const index=pending.findIndex(row=>row.of.every(k=>ready.has(k)));
  check(index>=0);
  const [row]=pending.splice(index,1);
  ordered.push(row);
  if(row.derive)ready.add(row.derive);
 }
 const ids=freeze([...ready]);
 const names=new Map(ids.map(k=>[k,label(k)]));
 const profiles=new Map(roots.map(k=>[k,profile(k)]));
 const dimensions=freeze([...new Set([...profiles.values()].flatMap(p=>p?.ids??[]))]);
 function scorePoint(input,trace){
  const read=readPoint(input,resolveDimension,clamp,trace);
  if(!record(input))return null;
  const raw=new Map(),points=new Map(),objective=new Map(),links=[];
  for(const [k,rule] of profiles){
   if(rule){
    const p=read?.(rule);
    if(p)raw.set(k,p);
   }else{
    // A present-day tag list proves no previous membership.
    const n=strength(k,own(input,'tags'));
    if(Number.isInteger(n)&&n>=0&&n<=4)raw.set(k,{base:null,current:n*25,shown:n*25});
   }
  }
  if(!raw.size||complete&&raw.size!==roots.length)return null;
  for(const [k,p] of raw){
   const combine=at=>{
    let value=p[at];
    if(value===null)return null;
    for(const [from,w] of incoming.get(k)){
     const n=raw.get(from)?.[at];
     if(!Number.isFinite(n))return null;
     value+=n*w/100;
    }
    return bound(value);
   };
   const current=combine('current'),initial=combine('base'),shift=tidy(p.shown-p.current);
   objective.set(k,{base:initial,current});
   points.set(k,freeze({base:p.base,current:p.current,delta:p.base===null?null:tidy(p.current-p.base),
    mix:current===null?null:tidy(current-p.current),shift,effective:current===null?null:bound(current+shift),derived:false}));
  }
  for(const [to,sources] of incoming)if(raw.has(to))for(const [from,weight] of sources){
   if(raw.has(from))links.push(freeze({from,to,weight,contribution:tidy(raw.get(from).current*weight/100)}));
  }
  const selected={setting:new Set(),narrative:new Set(),aesthetic:new Set()};
  for(const {of,min,derive,channel,text} of ordered){
   const join=at=>{
    const values=of.map(k=>objective.get(k)?.[at]);
    if(!values.every(Number.isFinite))return null;
    const weakest=Math.min(...values);
    return weakest>=min?weakest:0;
   };
   const current=join('current');
   if(current===null)continue;
   if(derive){
    const base=join('base');
    objective.set(derive,{base,current});
    points.set(derive,freeze({base,current,delta:base===null?null:tidy(current-base),mix:0,shift:0,effective:current,derived:true}));
   }
   if(current>0&&text)selected[channel].add(text);
  }
  const opposed=[];
  for(const {a,b} of pairs){
   const x=raw.get(a)?.current,y=raw.get(b)?.current;
   if(Number.isFinite(x)&&Number.isFinite(y))opposed.push(freeze({a,b,balance:tidy(y-x),overlap:Math.min(x,y)}));
  }
  const directions=freeze(Object.fromEntries(channels.map(c=>[c,freeze([...selected[c]])])));
  return freeze({...layout(points),edges:freeze(links),vertices:freeze(Object.fromEntries(points)),opposites:freeze(opposed),directions});
 }
 function render(result,{limit=6,prose=false,layer=prose?'view':'facts'}={}){
  check(['facts','model','view'].includes(layer));
  check(Number.isInteger(limit)&&limit>=1&&limit<=256&&typeof prose==='boolean');
  if(!result)return '';
  const rows=ids.filter(k=>{
   const v=result.vertices[k];
   return v&&(!v.derived||layer!=='facts'&&v.current>0);
  });
  // Short views retain strong tensions and movement. Leave an explicit
  // ellipsis so an omitted direction can never be mistaken for zero.
  const priority=k=>{
   const v=result.vertices[k];
   return Math.max(v.current,Math.abs(v.delta??0),layer==='facts'?0:Math.abs(v.mix??0))+(v.derived?100:0);
  };
  const keep=new Set();
  const add=k=>{if(keep.size<limit)keep.add(k);};
  if(rows.length<=limit)rows.forEach(add);
  else{
   // A salient conflict needs both of its components, even in a short view.
   for(const pair of [...result.opposites].sort((a,b)=>b.overlap-a.overlap))
    if(pair.overlap>=60&&keep.size+2<=limit){add(pair.a);add(pair.b);}
   [...rows].sort((a,b)=>priority(b)-priority(a)).forEach(add);
  }
  const values=rows.filter(k=>keep.has(k)).map(k=>{
   const v=result.vertices[k],movement=v.base!==null&&v.delta!==0?v.base+'→':'';
   const changes=layer==='facts'?[]:[v.mix===null?'联动未知':v.mix?'联动'+signed(v.mix):'',layer==='view'&&v.shift?'阅读'+signed(v.shift):''].filter(Boolean);
   return (v.derived?'推得':'')+names.get(k)+movement+v.current+(changes.length?'（'+changes.join('，')+'）':'');
  });
  if(!values.length)return '';
  const line='0–100｜'+values.join('、')+(rows.length>limit?'…':'');
  if(!prose||layer!=='view')return line;
  const cues=[...new Set(channels.flatMap(c=>result.directions[c]))].slice(0,3);
  return [line,...cues].join(' ');
 }
 // The shared declaration is emitted once. Rows are aligned by stable ID,
 // never by the order in which a subject happened to supply its facts.
 function renderFrame(records){
  check(Array.isArray(records)&&records.length<=4096);
  const seen=new Set(),rows=[];
  const clean=name=>name.replace(/[\r\n\u0000-\u001f｜、|]/gu,' ');
  const keys=roots.filter(k=>records.some(r=>r?.result?.vertices[k]));
  if(!keys.length)return '';
  for(const {subject,result} of records){
   if(!result)continue;
   const name=typeof subject==='string'?clean(subject):'';
   check(name.trim()&&!seen.has(name));
   seen.add(name);
   const cells=keys.map(k=>{
    const p=result.vertices[k];
    if(!p)return '?';
    return p.base!==null&&p.delta!==0?p.base+'→'+p.current:String(p.current);
   });
   rows.push(name+'｜'+cells.join('、'));
  }
  return ['0–100｜'+keys.map(k=>clean(names.get(k))).join('、'),...rows].join('\n');
 }
 return freeze({id,label:title,owners:freeze([...owners]),ids,dimensions,derived:freeze([...derived]),
  score:input=>scorePoint(input),render,renderFrame,...graphMotion(ids,names,scorePoint,render)});
}
