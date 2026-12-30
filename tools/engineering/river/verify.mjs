import assert from 'node:assert/strict'
import {start,advance,answer,choices,stages,evaluate,readAs,count,cross} from './simulation.mjs'
const clone=s=>JSON.parse(JSON.stringify(s))
const observed=({events,effects,blocked,now})=>({events,effects,blocked,now})
function* cartesian(fields=Object.keys(choices),p={}){
  if(!fields.length){yield p;return}
  const [name,...rest]=fields
  for(const v of choices[name])yield* cartesian(rest,{...p,[name]:v})
}
let cases=0,forks=0,views=0,checks=0
const reasons={}
const compare=(a,b)=>assert.deepEqual(observed(a),observed(b))
for(const p of cartesian()){
  const initial=start(p), direct=advance(initial,1980,'skip')
  const invite=p.atMarket&&(p.letter==='early'||p.witness)
  const pause=invite&&p.reply==='ask'
  const signed=invite&&p.reply==='yes'&&p.desk!=='empty'
  const accepted=signed&&p.work==='good'
  const recognized=accepted&&p.signature==='name'
  const d=evaluate(direct)
  if(!p.atMarket){assert.equal(d.reason,'paper');assert.equal(readAs(direct,'man').length,0)}
  assert.deepEqual([d.invitation,d.wait,d.signed,d.accepted,d.recognition],[invite,pause,signed,accepted,recognized])
  assert.equal(direct.now,pause?1050:1980)
  assert.deepEqual(direct.effects.map(e=>e.kind),[signed&&'slot',accepted&&'standing',recognized&&'recognition'].filter(Boolean))
  assert.equal(direct.events.filter(e=>e.id==='request').length,1)
  assert.deepEqual(count(direct,'gift','girl'),{speakers:2,people:p.atMarket?3:2,receipts:p.atMarket?4:3,roots:1})
  const note=p.atMarket&&p.letter!=='lost'&&(!pause||p.letter!=='late')
  assert.equal(count(direct,'gift','artisan').roots,Number(note)+Number(p.atMarket&&p.witness))
  assert.equal(count(direct,'lamp','artisan').roots,Number(recognized))
  assert.equal(d.heard,p.publicCopy&&note)
  assert.equal(readAs(direct,'stranger').length,0)
  assert.strictEqual(advance(direct,1980,'skip'),direct)
  assert.throws(()=>advance(direct,1979,'skip'),/CONFLICT/)
  let sliced=initial
  for(const t of stages) {
    sliced=advance(clone(sliced),t,'step'+t)
    const once=advance(initial,t,'window')
    compare(once,sliced)
    assert.ok(sliced.events.every(e=>e.t<=sliced.now))
    assert.ok(sliced.events.every((e,i,arr)=>!i||e.t>=arr[i-1].t))
    for(const v of ['man','school','boat','clerk']){
      const data=readAs(sliced,v)
      assert.deepEqual(data,readAs(once,v))
      if(v==='school'&&t===730)assert.equal(data.length,0)
      if(v==='clerk'&&t===730)assert.equal(data.length,Number(p.atMarket))
      if(v==='man'&&t<1050)assert.equal(data.length,0)
      if(v==='man'&&t<1980)assert.doesNotMatch(JSON.stringify(data),/验收|洇色|迟到|工簿|交班/)
      if(v==='boat'&&(!p.publicCopy||!evaluate(sliced).heard)&&t<1245)assert.doesNotMatch(JSON.stringify(data),/阿满/)
      views++
    }
  }
  compare(sliced,direct)
  if(pause){
    const before=clone(direct)
    for(const reply of ['yes','no','wait']){
      const alt=answer(direct,reply,'child-'+reply)
      assert.throws(()=>advance(alt,1980,'skip','main'),/STALE_BRANCH/)
      compare(advance(alt,1980,'skip'),advance(start({...p,reply}),1980,'skip'))
      forks++
    }
    assert.deepEqual(before,direct)
  }
  reasons[d.reason]=(reasons[d.reason]||0)+1
  cases++
}
const base=advance(start({reply:'yes'}),1050,'first')
for(const k of ['roster','verify','inspect','echo2']){
  const snap=clone(base)
  assert.throws(()=>advance(base,1980,'second','main',k),/INTERRUPTED/)
  assert.deepEqual(snap,base)
  compare(advance(base,1980,'second'),advance(start({reply:'yes'}),1980,'skip'))
}
assert.deepEqual(readAs(advance(start({letter:'late'}),1050,'a'),'man'),
                 readAs(advance(start({letter:'lost'}),1050,'b'),'man'))
for(const rate of [1,7,59,60,61])for(const target of [1,2,7,20])for(let i=0;i<=60;i++)for(let j=i;j<=60;j++){
  const first=Math.ceil(60*target/rate)
  assert.deepEqual(cross([i,j-i,60-j],rate,target),{numerator:String(60*rate),denominator:60,first:first<=60?String(first):null})
  checks++
}
console.log(JSON.stringify({cases,views,forks,checks,reasons}))
