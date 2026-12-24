// Exact integer resources. Adapters hand in a flat account, never a write path.
// No mutation, clocks or random draws here. The owning transaction commits
// the returned balances together with its other state and operation receipt.
const own=(obj,k)=>Object.hasOwn(obj,k)
const requireValue=(ok,code='BALANCE_VALUE')=>{
 if(!ok)throw Object.assign(Error(code==='BALANCE_SHORT'?'余额不足':'数值或容量无效'),{code})
}
const amount=n=>Number.isSafeInteger(n)&&n>=0
export function settleBalances(account,limits,ops){
 const values={...account},delta={},overflow={},shortfall={}
 for(const op of ops){
  const {key,kind,value}=op
  requireValue(typeof key==='string'&&!own(Object.prototype,key)&&own(values,key)&&own(limits,key))
  const before=values[key],cap=limits[key]
  requireValue(amount(before)&&amount(value)&&amount(cap)&&before<=cap)
  if(kind==='cost'){
   requireValue(before>=value,'BALANCE_SHORT')
   values[key]=before-value
  }else if(kind==='drain'){
   values[key]=Math.max(0,before-value)
   if(value>before)shortfall[key]=(shortfall[key]||0)+(value-before)
  }else if(kind==='gain'){
   const accepted=Math.min(value,cap-before)
   values[key]=before+accepted
   if(value>accepted)overflow[key]=(overflow[key]||0)+(value-accepted)
  }else requireValue(false)
  requireValue(amount(overflow[key]??0)&&amount(shortfall[key]??0))
  if(values[key]===account[key])delete delta[key]
  else delta[key]=values[key]-account[key]
 }
 return {values,delta,overflow,shortfall}
}
export function changes(e,kinds=['cost','drain','gain']){
 return kinds.flatMap(kind=>Object.entries(e[kind]??{}).map(([key,value])=>({kind,key,value})))
}
// Multi-party transfers reject insufficient capacity instead of destroying
// overflow. All legs use the same staged balances before any party is updated.
export function transferBalances(parties,legs){
 const staged=new Map()
 function leg(id,key,value,kind){
  requireValue(typeof id==='string'&&own(parties,id)&&!own(Object.prototype,id))
  const {values,limits}=parties[id]
  const result=settleBalances(staged.get(id)??values,limits,[{key,kind,value}])
  requireValue(!own(result.overflow,key),'BALANCE_CAPACITY')
  staged.set(id,result.values)
 }
 for(const {from,to,key,value} of legs){
  requireValue(from!==to)
  leg(from,key,value,'cost')
  leg(to,key,value,'gain')
 }
 return Object.fromEntries(staged)
}

// Flat modifiers precede world percentages. Apply rounding and caps exactly
// once. These are integer game quantities, not currency conversion rates.
export function quantity(base,{add=[],percent=100,min=0,max=Number.MAX_SAFE_INTEGER}={}){
 requireValue(amount(base)&&amount(percent)&&amount(min)&&amount(max)&&min<=max)
 let subtotal=base
 for(const n of add){
  requireValue(Number.isSafeInteger(n)&&Number.isSafeInteger(subtotal+n))
  subtotal+=n
 }
 requireValue(Number.isSafeInteger(subtotal*percent))
 return Math.min(max,Math.max(min,Math.round(subtotal*percent/100)))
}
export function progression(total,pace){
 requireValue(amount(total)&&amount(pace)&&pace>0)
 const rank=1+Math.floor(total/pace)
 requireValue(amount(rank))
 return {rank,progress:total%pace,pace}
}
