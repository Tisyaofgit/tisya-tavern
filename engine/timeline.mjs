// Logical time only. A caller owns the clock unit, transaction and persisted rows.
// The heap is a disposable index, never a second source of truth.
export const phase=Object.freeze({expire:0,refresh:10,prepare:20,act:30,react:40,finish:50})
const integer=Number.isSafeInteger
const order=(a,b)=>a<b?-1:a>b?1:0
export function precedence(a,b){
 return (a.at??0)-(b.at??0)||(a.phase??0)-(b.phase??0)||
  (b.priority??0)-(a.priority??0)||(b.speed??0)-(a.speed??0)||
  (b.match??0)-(a.match??0)||(a.order??0)-(b.order??0)||order(a.key??'',b.key??'')
}
const fail=(code,message)=>{throw Object.assign(Error(message),{code})}
export function timePoint(value){
 if(!integer(value)||value<0)fail('TIME_POINT','时点须为非负安全整数')
 return value
}
export class Timeline{
 constructor(now,{limit=8192,capacity=8192}={}){
  this.now=timePoint(now)
  this.limit=timePoint(limit)
  this.capacity=timePoint(capacity)
  this.processed=0
  this.heap=[]
  this.positions=new Map()
 }
 get size(){return this.heap.length}
 peek(){return this.heap[0]}
 // Replacement and cancellation really remove stale nodes, including on long waits.
 place(i,item){
  this.heap[i]=item
  this.positions.set(item.key,i)
 }
 repair(i,item){
  while(i>0){
   const up=(i-1)>>1
   if(precedence(this.heap[up],item)<=0)break
   this.place(i,this.heap[up]);i=up
  }
  for(let child=i*2+1;child<this.size;child=i*2+1){
   if(child+1<this.size&&precedence(this.heap[child+1],this.heap[child])<0)child++
   if(precedence(item,this.heap[child])<=0)break
   this.place(i,this.heap[child]);i=child
  }
  this.place(i,item)
 }
 cancel(key){
  const i=this.positions.get(key)
  if(i==null)return false
  this.positions.delete(key)
  const last=this.heap.pop()
  if(i<this.size)this.repair(i,last)
  return true
 }
 schedule(item){
  if(!item||typeof item.key!=='string'||!item.key||timePoint(item.at)<this.now||
     !['phase','priority','speed','order'].every(k=>integer(item[k]??0))||
     !Number.isFinite(item.match??0))fail('TIME_EVENT','无效时序事件')
  this.cancel(item.key)
  if(this.size>=this.capacity)fail('TIME_LIMIT','排程数量已达上限')
  this.repair(this.size,Object.freeze({...item}))
 }
 // Re-read the root after each boundary and handler. May cancel other jobs or
 // submit follow-ups. No implicit replay of a job that failed its live gate.
 run(until,dispatch,advance=()=>{}){
  if(timePoint(until)<this.now)fail('TIME_REVERSE','回退须恢复存档')
  let end=until
  for(;;){
   const next=this.peek()
   const at=next&&next.at<=end?next.at:end
   if(at>this.now){
    const from=this.now
    this.now=at
    advance(from,at)
    continue
   }
   if(!next||next.at>end)return end
   if(++this.processed>this.limit)fail('TIME_LIMIT','连锁触发超过本次上限，未提交')
   this.cancel(next.key)
   dispatch(next,n=>{end=timePoint(end+timePoint(n))})
  }
 }
 pending(){return [...this.heap].sort(precedence)}
}
