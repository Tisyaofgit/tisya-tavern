// Explicit, per-Runtime registration. Trusted host bindings supply the current
// operator, observations and permissions. Model output is never an action list.
import {Runtime} from './runtime.mjs'
import {clone,digest,fail} from './common.mjs'
import {decide,validKey,validTag} from './condition-engine.mjs'
import {registerCalculations} from './factor-registry.mjs'

const spec='X_ITEM_SPECS',shop='X_SHOP_OFFERS',rules='X_PRODUCTION_RULES',lots='X_PRODUCTION_LOTS',lab='X_PRODUCTION_LAB'
const guard=(ok,code)=>{if(!ok)fail(code,'生产条件未满足')}
const positive=n=>Number.isSafeInteger(n)&&n>0
const text=s=>typeof s==='string'&&s.trim().length>0
const count=q=>q.reduce((n,b)=>n+b.units,0)
const field=(table,id,key)=>[table,id,key,[]]
const json=(e,t,keys)=>e.registerTable(t,keys.map(key=>({key,type:'JSON',read_only:true})))
const lotTags=ids=>Object.fromEntries(ids.map(t=>[t,1]))
const take=(q,n,tag)=>{
 guard(positive(n)&&n<=count(q),'PRODUCTION_STOCK')
 const used=[]
 while(n){
  const lot=q[0]
  guard(positive(lot.units)&&(!tag||decide({tag,min:1},{tag:lot.tags}).value===true),'PRODUCTION_TAG')
  const units=Math.min(n,lot.units)
  used.push({...lot,units});n-=units;lot.units-=units
  if(!lot.units)q.shift()
 }
 return used
}
export function compileProduction(source,registry){
 const cfg=clone(source),{items,currency,merchant,calculations}=cfg
 const math=registerCalculations(calculations,registry),version=digest(cfg)
 guard(text(currency)&&text(merchant)&&items&&Object.keys(items).length,'PRODUCTION_CONFIG')
 const names=new Set(),origins=[],recipes=[],known=t=>validTag(t)&&registry.tags.has(t)
 for(const [id,item] of Object.entries(items)){
  const {name,tags,origin,recipe}=item
  guard(validKey(id)&&text(name)&&!names.has(name)&&!Object.hasOwn(Object.prototype,name)&&!/[\/\n]/.test(name),'PRODUCTION_NAME')
  names.add(name)
  guard(Array.isArray(tags)&&tags.length&&tags.every(known)&&new Set(tags).size===tags.length,'PRODUCTION_TAG')
  guard(!!origin!==!!recipe,'PRODUCTION_CONFIG')
  if(origin){
   const {place,batch,period,cap,base,grade,price}=origin
   guard(text(place)&&[batch,period,cap,base].every(positive)&&cap<=100000&&Number.isFinite(grade)&&math.has(price),'PRODUCTION_ORIGIN')
   origins.push(id)
  }else{
   const {inputs,minutes,stamina,quality,minimum}=recipe
   guard(positive(minutes)&&Number.isSafeInteger(stamina)&&stamina>=0&&math.has(quality)&&
    (minimum===undefined||Number.isFinite(minimum))&&Array.isArray(inputs)&&inputs.length&&
    new Set(inputs.map(x=>x.item)).size===inputs.length,'PRODUCTION_RECIPE')
   for(const x of inputs)guard(Object.hasOwn(items,x.item)&&known(x.tag)&&items[x.item].tags.includes(x.tag)&&positive(x.units),'PRODUCTION_INPUT')
   recipes.push(id)
  }
 }
 const ready=new Set(origins)
 for(let added=true;added;){
  added=false
  for(const id of recipes)if(!ready.has(id)&&items[id].recipe.inputs.every(x=>ready.has(x.item))){ready.add(id);added=true}
 }
 guard(ready.size===Object.keys(items).length,'PRODUCTION_CYCLE')
 function install(e,{actor,bag,stamina,observe,allow}){
  guard(text(actor)&&text(bag)&&text(stamina)&&typeof observe==='function'&&typeof allow==='function'&&!e.operators.PRODUCTION_BUY&&!e.inTransaction,'PRODUCTION_BIND')
  const binding=digest({scope:e.data.runtime.scope,actor,bag,stamina,version})
  const now=()=>e.clock().ordinal(),row=(t,k)=>e.record(t,k).values
  const get=(t,k,f)=>clone(e.get(field(t,k,f))),put=(t,k,f,x)=>e.set(field(t,k,f),x)
  const loc=(k,f)=>get(lots,k,f),save=(k,f,x)=>put(lots,k,f,x)
  const stock=k=>get(shop,k,'stock')
  const check=()=>guard(row(rules,'active').binding===binding&&digest({scope:e.data.runtime.scope,actor,bag,stamina,version})===binding,'PRODUCTION_SCOPE')
  const ensure=(op,k)=>{check();guard(allow(op,k)===true,'PRODUCTION_PERMISSION')}
  const rule=k=>{guard(Object.hasOwn(items,k),'PRODUCTION_ITEM');return items[k]}
  const replenish=(k,to)=>{
   const {origin:o,tags}=items[k],s=loc(k,'source')
   if(to<s.next)return
   const queue=loc(k,'shelf'),have=stock(k),steps=1+Math.floor((to-s.next)/o.period)
   guard(have===count(queue)&&have<=o.cap,'PRODUCTION_LEDGER')
   let space=o.cap-have
   for(let i=0;i<steps&&space>0;i++){
    const units=Math.min(space,o.batch)
    queue.push({id:k+'-'+(s.turn+i+1),item:k,place:o.place,at:s.next+i*o.period,units,grade:o.grade,tags:lotTags(tags)})
    space-=units;s.made+=units
   }
   s.turn+=steps;s.next+=steps*o.period
   guard(Number.isSafeInteger(s.next),'PRODUCTION_CLOCK')
   save(k,'source',s)
   if(have!==count(queue)){save(k,'shelf',queue);put(shop,k,'stock',count(queue))}
  }
  if(!e.data.schema[rules]){
   const initialized=e.transaction('production:init:'+binding,{version,binding},()=>{
    for(const t of [lots,lab])guard(!e.data.schema[t],'PRODUCTION_COLLISION')
    e.registerTable(rules,[{key:"binding",type:"TEXT",read_only:true},{key:"definition",type:"JSON",read_only:true}]);json(e,lots,['source','shelf','owned']);json(e,lab,['state'])
    e.newRecord(rules,{binding,definition:clone(cfg)},'active')
    const existing=new Set(Object.values(e.rows(spec)).map(r=>r.values.name))
    for(const [id,{name,recipe:r,origin:o}] of Object.entries(items)){
     guard(!existing.has(name)&&!(e.get(bag)[name]??0),'PRODUCTION_COLLISION')
     const fields=r?{recipe:Object.fromEntries(r.inputs.map(x=>[items[x.item].name,x.units])),stamina_cost:r.stamina}:{}
     e.newRecord(spec,{name,currency,...fields},id)
     e.newRecord(lots,{source:{next:now(),made:0,turn:0},shelf:[],owned:[]},id)
     if(o){
      e.newRecord(shop,{item_ref:id,merchant_ref:merchant,currency_ref:currency,buy_price:o.base,stock:0,condition:true},id)
      replenish(id,now())
     }else e.newRecord(lab,{state:{serial:0,samples:[],approved:false}},id)
    }
    return {origins:origins.length,recipes:recipes.length}
   })
   guard(initialized.status==='COMMITTED',initialized.error?.code??'PRODUCTION_INIT')
  }
  check()
  guard(digest(row(rules,'active').definition)===version,'PRODUCTION_DEFINITION')
  const original={...e.operators}
  const permitted=(id,c)=>{
   const v=row(shop,id)
   guard(v.condition==null||v.condition===true||(typeof v.condition==="string"&&v.condition.trim()&&e.expression(v.condition,c)===true),'PRODUCTION_CLOSED')
  }
  // Raw actions may not bypass lot tracking or substitute a client price.
  for(const op of ['BUY','SELL','CRAFT','USE'])e.operators[op]=c=>{
   if(c.offer)permitted(e.find(shop,c.offer),c)
   const t=c.definition_table??spec,id=e.find(t,String(c.item))
   guard(!names.has(row(t,id).name)&&!(t===spec&&Object.hasOwn(items,id)),'PRODUCTION_MANAGED')
   return original[op](c)
  }
  const sync=k=>{
   const name=items[k].name
   guard(row(spec,k).name===name&&(e.get(bag)[name]??0)===count(loc(k,'owned')),'PRODUCTION_LEDGER')
  }
  function quote(k){
   const {origin:o}=rule(k);guard(o,'PRODUCTION_ORIGIN')
   ensure('quote',k);permitted(k,{actor,item:k,offer:k,action:'BUY'})
   const offer=row(shop,k),remaining=stock(k)
   guard(offer.item_ref===k&&offer.currency_ref===currency&&offer.merchant_ref===merchant&&remaining===count(loc(k,'shelf')),'PRODUCTION_LEDGER')
   const {attributes={},tags={}}=observe('quote',k)
   const calc=math.calculate(o.price,{...attributes,base:o.base,stock:remaining},tags)
   guard(positive(calc.value),'PRODUCTION_PRICE')
   return {...calc,stock:remaining,stamp:digest({binding,k,remaining,attributes,tags,value:calc.value,revision:e.data.runtime.revision})}
  }
  const buy=({item:k,quantity:n,stamp})=>{
   const q=quote(k);ensure('buy',k);sync(k)
   guard(stamp===q.stamp,'PRODUCTION_STALE')
   guard(positive(n)&&n<=q.stock&&Number.isSafeInteger(n*q.value),'PRODUCTION_STOCK')
   const shelf=loc(k,'shelf'),used=take(shelf,n)
   put(shop,k,'buy_price',q.value)
   const trade=original.BUY({action:'BUY',offer:k,item:k,quantity:n,actor,bag_target:bag})
   save(k,'shelf',shelf);save(k,'owned',[...loc(k,'owned'),...used]);sync(k)
   return {trade,trace:q.trace,batches:used.map(x=>x.id)}
  }
  const make=({item:k,trial=false})=>{
   const {recipe:r,tags:labels}=rule(k);guard(r&&typeof trial==='boolean','PRODUCTION_RECIPE')
   const state=get(lab,k,'state'),novel=r.minimum!==undefined
   guard(trial?novel&&!state.approved:!novel||state.approved,'PRODUCTION_LOCK')
   ensure(trial?'trial':'make',k);sync(k)
   const inputs=[],measured={}
   for(const [i,x]of r.inputs.entries()){
    sync(x.item)
    const owned=loc(x.item,'owned'),used=take(owned,x.units,x.tag)
    inputs.push(...used);save(x.item,'owned',owned)
    measured['grade_'+i]=used.reduce((n,b)=>n+b.grade*b.units,0)/x.units
    measured['units_'+i]=x.units
   }
   const {attributes={},tags={}}=observe('make',k)
   const calc=math.calculate(r.quality,{...attributes,...measured},tags)
   const lot={id:k+'-'+(++state.serial),item:k,units:1,grade:calc.value,tags:lotTags(labels),inputs:inputs.map(x=>({id:x.id,units:x.units})),at:now()}
   const result=original.CRAFT({action:'CRAFT',item:k,actor,bag_target:bag,stamina_target:stamina})
   guard(row(spec,k).stamina_cost===r.stamina&&digest(row(spec,k).recipe)===digest(Object.fromEntries(r.inputs.map(x=>[items[x.item].name,x.units]))),'PRODUCTION_LEDGER')
   for(const x of r.inputs)sync(x.item)
   const passed=!novel||lot.grade>=r.minimum
   if(trial||!passed){
    e.bagChange(bag,items[k].name,-1)
    state.samples.push({...lot,passed,trial})
   }else save(k,'owned',[...loc(k,'owned'),lot])
   sync(k);put(lab,k,'state',state);e.tick(r.minutes)
   return {result,lot,passed,trial,trace:calc.trace}
  }
  const approve=({item:k,sample})=>{
   ensure('approve',k);guard(rule(k).recipe?.minimum!==undefined,'PRODUCTION_RECIPE')
   const s=get(lab,k,'state')
   guard(!s.approved&&s.samples.some(x=>x.id===sample&&x.trial&&x.passed),'PRODUCTION_SAMPLE')
   s.approved=true;s.sample=sample;put(lab,k,'state',s)
   return {approved:true}
  }
  // Within the caller's order transaction, retain provenance for the receiver.
  function deliver(k,units,tag){
   guard(e.inTransaction&&rule(k).recipe&&known(tag),'PRODUCTION_DELIVERY')
   ensure('deliver',k);sync(k)
   const owned=loc(k,'owned'),used=take(owned,units,tag)
   e.bagChange(bag,items[k].name,-units);save(k,'owned',owned);sync(k)
   return used
  }
  e.clockListeners.push((from,to)=>{check();for(const id of origins)replenish(id,to);return []})
  Object.assign(e.operators,{PRODUCTION_BUY:buy,PRODUCTION_MAKE:make,PRODUCTION_APPROVE:approve})
  // Inside the enclosing object transaction, stage only the selected units.
  // Existing lots stay in order, and the finished lot leaves this ledger once.
  function makeMeasured(k,owner,withdraw){
   guard(e.inTransaction&&owner===actor&&typeof withdraw==='function','PRODUCTION_BIND')
   const {recipe:r,name}=rule(k)
   guard(r&&r.minimum===undefined,'PRODUCTION_RECIPE')
   const ids=new Set()
   for(const x of r.inputs){
    sync(x.item)
    const def=rule(x.item),source=withdraw(x.item,x.units,x.tag)
    guard(text(source?.ref)&&!ids.has(source.ref)&&source.item===x.item&&source.units===x.units&&
     Number.isFinite(source.grade)&&source.tags?.includes(x.tag),'PRODUCTION_INPUT')
    ids.add(source.ref)
    const batch={id:source.ref,item:x.item,units:x.units,grade:source.grade,tags:lotTags(def.tags)}
    save(x.item,'owned',[batch,...loc(x.item,'owned')])
    e.bagChange(bag,def.name,x.units)
   }
   const result=make({item:k}),owned=loc(k,'owned')
   guard(result.passed&&owned.pop()?.id===result.lot.id,'PRODUCTION_LEDGER')
   save(k,'owned',owned);e.bagChange(bag,name,-1);sync(k)
   return {...result,name,tags:[...rule(k).tags]}
  }
  // A confirmed in-story loss consumes only the opened prefix of the recipe.
  // An exception still rolls the complete operation back through Runtime.
  function loseMeasured(k,owner,opened,withdraw){
   guard(e.inTransaction&&owner===actor&&typeof withdraw==='function','PRODUCTION_BIND')
   const {recipe:r}=rule(k)
   guard(r&&r.minimum===undefined&&positive(opened)&&opened<=r.inputs.length,'PRODUCTION_RECIPE')
   ensure('spill',k)
   guard(row(spec,k).stamina_cost===r.stamina&&digest(row(spec,k).recipe)===digest(Object.fromEntries(r.inputs.map(x=>[items[x.item].name,x.units]))),'PRODUCTION_LEDGER')
   guard(e.get(stamina)>=r.stamina,'INSUFFICIENT_STAMINA')
   const ids=new Set()
   for(const x of r.inputs.slice(0,opened)){
    const source=withdraw(x.item,x.units,x.tag)
    guard(text(source?.ref)&&!ids.has(source.ref)&&source.item===x.item&&source.units===x.units&&source.tags?.includes(x.tag),'PRODUCTION_INPUT')
    ids.add(source.ref)
   }
   e.delta(stamina,-r.stamina);e.tick(Math.ceil(r.minutes*opened/r.inputs.length))
  }
  return Object.freeze({quote,deliver,makeMeasured,loseMeasured})
 }
 // An opt-in entry for a Matrix working copy. Persist e.data through the
 // caller's existing CAS. Rebuild observational bindings on every reopen.
 function open(state,bindings){
  const e=new Runtime(state)
  const api=install(e,bindings(e))
  return {e,api,readData:productionDataReader(e)}
 }
 return Object.freeze({install,open,summary:()=>({...math.summary(),origins:origins.length,recipes:recipes.length})})
}

export function productionDiagnostics(data){
 try{
  const t=data?.tables
  if(!t?.[rules]?.active)return {stage:'empty',code:'PRODUCTION_EMPTY'}
  const d=t[rules].active.values.definition
  const counts=Object.values(t[lab]).map(r=>r.values.state)
  return {stage:'available',code:'PRODUCTION_READY',attributes:Object.keys(d.calculations.attributes).length,
   factors:Object.keys(d.calculations.factors).length,formulas:Object.keys(d.calculations.formulas).length,
   items:Object.keys(t[lots]).length,recipes:counts.length,samples:counts.reduce((n,s)=>n+s.samples.length,0),
   adopted:counts.filter(s=>s.approved===true).length}
 }catch{return {stage:'error',code:'PRODUCTION_DIAGNOSTIC'}}
}

// Pass this reader to collectInspectionReport. The optional base reader is
// the host's existing sanitized readData, never the raw Matrix snapshot.
export function productionDataReader(e,readData){
 return async()=>{
  const production=productionDiagnostics(e.data)
  return {...(readData?await readData():{}),production}
 }
}
