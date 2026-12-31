// Read-only, one trusted host frame per turn. No text, rule or search result
// may supply its own viewer, clearance, confirmation or recipient.
import {compileProfileScore,evidenceValue as truth,validateCondition,validKey} from './condition-engine.mjs'
import {coordinateMatch} from './tag-system.mjs'
import {digest} from './common.mjs'
import {precedence} from './timeline.mjs'

const own=(x,k)=>x!=null&&Object.hasOwn(x,k)
const int=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const text=s=>typeof s==='string'&&!!s.trim()
const list=(a,max)=>Array.isArray(a)&&a.length>0&&a.length<=max
const clean=s=>s.normalize('NFKC').toLowerCase().trim()
const domain=['world_ref','session_ref','branch_ref','target','channel']
const binding=[...domain,'actor','recipient','purpose','now','revision']
const same=(a,b,keys)=>keys.every(k=>own(a,k)&&own(b,k)&&a[k]===b[k])
const validFrame=f=>f&&[...domain,'actor','recipient'].every(k=>own(f,k)&&text(f[k]))&&
 ['self','relay','quote'].includes(f.purpose)&&(f.purpose!=='self'||f.actor===f.recipient)&&int(f.now)&&int(f.revision)
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k))
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid retrieval policy'),{code:'RETRIEVAL_RULE'})}

function words(xs,max=64){
 check(list(xs,max)&&xs.every(x=>text(x)&&x.length<=96))
 return [...new Set(xs.map(clean))]
}
// dimension: {tag, min?, boost?}. Only the host can register the scorer.
// Unknown blocks this candidate even for min:0 or a boost-only rule.
function dimensionBonus(spec,registry){
 check(exact(spec,['tag','min','boost'])&&text(spec.tag)&&(own(spec,'min')||own(spec,'boost'))&&
  (!own(spec,'min')||int(spec.min,100))&&(!own(spec,'boost')||int(spec.boost,100)&&spec.boost>0))
 const {tag,min=0,boost=0}=spec,{dimensions,profiles}=registry
 const read=compileProfileScore(tag,registry),profile=profiles.get(tag)
 return facts=>{
  // A disabled or replaced definition requires a fresh binding.
  if(registry.dimensions!==dimensions||registry.profiles?.get(tag)!==profile)return null
  const score=read(facts)
  return score==null||score<min?null:Math.floor(score*boost/100)
 }
}
function compile(rules,registry){
 check(list(rules,4096))
 const byKey=new Map(),dictionary=new Map()
 for(const r of structuredClone(rules)){
  check(exact(r,['key','scope','from','until','version','level','requires','when','profile','dimension','cues','exclude','threshold','priority','group','parent','rate','cap']))
  check(validKey(r.key)&&!byKey.has(r.key)&&exact(r.scope,domain)&&domain.every(k=>text(r.scope[k])))
  check(int(r.from)&&(!own(r,'until')||int(r.until)&&r.until>r.from)&&int(r.version)&&int(r.level,99))
  check(int(r.priority,100)&&int(r.threshold,100)&&r.threshold>0&&(!own(r,'group')||validKey(r.group)))
  // Permissions are conjunctive. A stylistic tag can never discharge them.
  check(list(r.requires,16))
  for(const c of r.requires){
   validateCondition(c,registry)
   check(own(c,'stat')||own(c,'flag'))
  }
  if(own(r,'when'))validateCondition(r.when,registry)
  if(own(r,'dimension'))r.bonus=dimensionBonus(r.dimension,registry)
  if(own(r,'profile')){
   const p=r.profile
   check(exact(p,['center','radius','min'])&&p.center&&p.radius&&int(p.min,100)&&p.min>=25)
   const axes=Object.keys(p.center)
   check(list(axes,16)&&exact(p.radius,axes)&&axes.every(k=>registry.axes?.includes(k)&&int(p.center[k],100)&&int(p.radius[k],100)&&p.radius[k]>0))
  }
  if(own(r,'parent'))check(validKey(r.parent)&&int(r.rate,99)&&r.rate>0&&int(r.cap,99)&&r.cap>0)
  else check(!own(r,'rate')&&!own(r,'cap'))
  check(list(r.cues,12))
  const ids=new Set()
  for(const cue of r.cues){
   check(exact(cue,['id','terms','points'])&&validKey(cue.id)&&!ids.has(cue.id)&&int(cue.points,100)&&cue.points>0)
   ids.add(cue.id)
   cue.terms=words(cue.terms)
   const sig=JSON.stringify([...cue.terms].sort())
   check(!dictionary.has(cue.id)||dictionary.get(cue.id)===sig)
   dictionary.set(cue.id,sig)
  }
  if(own(r,'exclude'))r.exclude=words(r.exclude,128)
  byKey.set(r.key,r)
 }
 for(const r of byKey.values()){
  const used=new Set(),aliases=new Set()
  let p=r,depth=0
  while(p){
   check(depth++<=4)
   for(const cue of p.cues){
    check(!used.has(cue.id)&&cue.terms.every(t=>!aliases.has(t)))
    used.add(cue.id);cue.terms.forEach(t=>aliases.add(t))
   }
   if(!p.parent)break
   p=byKey.get(p.parent)
   check(p&&same(p.scope,r.scope,domain))
  }
  r.depth=depth
 }
 return [...byKey.values()].sort((a,b)=>a.depth-b.depth||precedence(a,b))
}
function matches(profile,x){
 if(!profile)return true
 if(!own(x,'pole'))return false
 const keys=Object.keys(profile.center)
 if(!keys.every(k=>own(x.pole,k)&&Number.isFinite(x.pole[k])&&x.pole[k]>=0&&x.pole[k]<=100))return false
 const m=coordinateMatch({...profile,min_known_axes:keys.length},x.pole)
 return m.matched&&m.score*100>=profile.min
}
// A family scores once. Overlapping aliases, including those already counted
// by an ancestor, cannot be split or repeated to create independent support.
function rank(r,q,sentences,parent){
 if(r.exclude?.some(t=>q.includes(t)))return
 // Independent assertions in different sentences are not corroboration.
 if(parent)sentences=[parent.sentence]
 let best
 for(const sentence of sentences){
  const hit=rankSentence(r,sentence,parent)
  if(hit&&(!best||hit.score>best.score))best=hit
 }
 return best
}
function rankSentence(r,q,parent){
 const seen=[...(parent?.seen??[])],spans=[...(parent?.spans??[])]
 let points=0,count=0
 for(const cue of r.cues){
  const term=cue.terms.find(t=>{
   const i=q.indexOf(t)
   return i>=0&&!seen.some(v=>v.includes(t)||t.includes(v))&&!spans.some(([a,b])=>i<b&&i+t.length>a)
  })
  if(!term)continue
  seen.push(...cue.terms);spans.push([q.indexOf(term),q.indexOf(term)+term.length])
  points+=cue.points;count++
 }
 if(count<(parent?1:2))return
 const inherited=parent?Math.min(r.cap,Math.floor(parent.score*r.rate/100)):0
 const score=Math.min(100,points+inherited)
 if(score>=r.threshold)return {key:r.key,priority:r.priority,match:score,score,seen,spans,sentence:q,inherited,rule:r}
}
const empty=()=>({text:'',items:[]})

// frame.revision covers evidence, access, tags and time. access() must check
// the source's own visibility and effective version, not just the viewer's
// level. facts() supplies only approved, current, actor-bound inputs. material()
// returns an already redacted projection. Call again at send time, never cache.
export function bindKnowledgeRetrieval({rules,registry={},frame,access,facts,material}){
 const ordered=compile(rules,registry)
 check([frame,access,facts,material].every(x=>typeof x==='function'))
 function select(query,budget){
  if(!text(query)||query.length>8192||!int(budget,1000000)||!budget)return empty()
  const f=Object.freeze({...frame()})
  if(!validFrame(f))return empty()
  const q=clean(query),accepted=new Map(),groups=new Set(),bodies=new Set(),out=empty()
  const sentences=q.split(/[。！？!?；;\r\n]+/u).filter(Boolean)
  if(!sentences.length||sentences.length>64)return empty()
  const scoped=ordered.filter(r=>same(r.scope,f,domain)&&r.from<=f.now&&(!own(r,'until')||f.now<r.until))
  for(let depth=1;depth<=5;depth++){
   const winners=[]
   for(const r of scoped){
    if(r.depth!==depth||r.parent&&!accepted.has(r.parent))continue
    const g={...access(r.key,f)}
    if(!same(g,f,binding)||g.key!==r.key||g.version!==r.version||g.allowed!==true||g.revoked!==false||
      !int(g.clearance,99)||g.clearance<r.level||g[f.purpose]!==true||
      f.recipient!==f.actor&&(g.recipientAllowed!==true||g.relay!==true))continue
    if(!r.requires.every(c=>truth(c,g)===true))continue
    // Do not spread facts: that could invoke a getter for an unrelated or
    // unauthorized reading before either the scope or evidence is checked.
    const x=facts(r.key,f)
    if(!same(x,f,binding)||!own(x,'key')||x.key!==r.key||!own(x,'version')||x.version!==r.version||
      r.when&&truth(r.when,x,registry)!==true||!matches(r.profile,x))continue
    const hit=rank(r,q,sentences,accepted.get(r.parent))
    if(!hit)continue
    if(r.bonus){
     const extra=r.bonus(x)
     if(extra==null)continue
     // Rank only after independent textual support. Descendants borrow
     // the unboosted evidence score, never their ancestor's affinity.
     hit.match=Math.min(100,hit.score+extra)
    }
    winners.push(hit)
   }
   for(const {rule:r,match,score,inherited,seen,spans,sentence}of winners.sort(precedence)){
    if(!budget)break
    if(r.group&&groups.has(r.group))continue
    const body=material(r.key,f)
    if(!text(body)||bodies.has(clean(body)))continue
    const line=(out.text?'\n':'')+body.trim()
    if(line.length>budget)continue
    budget-=line.length
    out.text+=line
    out.items.push({key:r.key,score:match,inherited})
    bodies.add(clean(body))
    if(r.group)groups.add(r.group)
    accepted.set(r.key,{score,seen,spans,sentence})
   }
  }
  return same(f,frame(),binding)?out:empty()
 }
 const run=(query,budget)=>{try{return select(query,budget)}catch{return empty()}}
 // Hold only a comparison digest, never a reusable copy of the projection.
 // A ticket is local, single-use and invalid on any frame or output change.
 run.prepare=(query,budget)=>{
  try{
   const f={...frame()},result=run(query,budget)
   if(!validFrame(f)||!result.items.length||!same(f,frame(),binding))return null
   return ticket(f,digest(result),query,budget)
  }catch{return null}
 }
 function ticket(f,expected,query,budget){
  let used=false
  return Object.freeze({take(){
   if(used)return empty()
   used=true
   try{
    if(!same(f,frame(),binding))return empty()
    const fresh=run(query,budget)
    return same(f,frame(),binding)&&digest(fresh)===expected?fresh:empty()
   }catch{return empty()}
  }})
 }
 return run
}
export const retrievalDataReader=(project,reader)=>async()=>{
 const base=await reader?.()
 try{
  const result=project()
  if(!Array.isArray(result.items)||typeof result.text!=='string')throw Error()
  return {...base,retrieval:{code:'RETRIEVAL_SUMMARY',stage:result.items.length?'available':'empty',selected:result.items.length,units:result.text.length}}
 }catch{return {...base,retrieval:{code:'RETRIEVAL_DIAGNOSTIC',stage:'error'}}}
}

// Scoped discovery and retrieval use the same missing-value semantics.
export {truth as knowledgeConditionValue}
