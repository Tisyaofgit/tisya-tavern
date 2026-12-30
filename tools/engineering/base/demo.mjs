// Two independent synthetic stores. No live host, personal data or production registration.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {compose,provide} from './base.mjs'
import {personQuery} from './fields.mjs'
import {atlasFixture} from './atlas.mjs'
import {panelFixture} from './panel.mjs'
import {personFixture} from './person.mjs'
import {cellFixture} from './cells.mjs'

const root=resolve(process.argv[2])
const atlas=await atlasFixture(root),panel=await panelFixture(root)
const person=await personFixture(root),store=await cellFixture(root,person)
const aliases=new Map([['main',person.entityId],['focus',person.entityId]])
const cast=personQuery({
 resolve:ref=>aliases.get(ref),
 grant:(ref,id)=>aliases.get(ref)===id&&id===person.entityId,
 async load(ids,fields){
  assert.deepEqual(ids,[person.entityId])
  const {revision,values}=await store.read(fields)
  return {revision,rows:[{id:ids[0],values}]}
 }
})
const shared={version:1,scope:'story',kind:'query',inputs:[],writes:[],receipt:'none',onDisable:'release'}
const roster=provide({
 ...shared,id:'world.roster.read',owner:'WORLD',dependsOn:{'cast.person.read':1},
 returns:['revision','items','positions'],permissions:['roster-read'],
 reads:['visible-person-fields'],checks:['shared-person-once']
},({use})=>use['cast.person.read']({people:['main','focus'],fields:['name','age']}))
const title=provide({
 ...shared,id:'read.title.read',owner:'READ',dependsOn:{'cast.person.read':1},
 returns:['name'],permissions:['title-read'],reads:['visible-person-fields'],checks:['title-only']
},async({use})=>{
 const result=await use['cast.person.read']({people:['main'],fields:['name']})
 return {name:result.items[0].name}
})
const summary={returns:['ready','revision','count'],reads:['atlas-summary']}
const mem=provide({
 ...shared,...summary,id:'mem.atlas.read',owner:'MEM',permissions:['atlas-read'],checks:['no-bootstrap']
},()=>atlas.read())
const slot='tisya-world-drawer'
const view=provide({
 ...shared,...summary,id:'world.atlas.open',owner:'WORLD',kind:'view',scope:'window',
 dependsOn:{'mem.atlas.read':1},permissions:['panel-open'],checks:['release-on-disable'],
 entry:{slot,order:1,title:'图鉴摘要'}
},({use,signal})=>panel.mount({read:use['mem.atlas.read'],signal}))
const ctl=new AbortController()
const grants={
 CAST:['read-visible-person-fields','person-name','person-age'],
 READ:['title-read','read-visible-person-fields','person-name'],
 WORLD:['roster-read','read-visible-person-fields','person-name','person-age','panel-open','atlas-read'],
 MEM:['atlas-read']
}
const c=compose({owners:Object.keys(grants),slots:[slot],signal:ctl.signal,
 allow:(owner,id,p)=>grants[owner].includes(p)})
const units=[view,mem,roster,title,cast]
let notices=0
c.subscribe(()=>notices++)
const initial=c.preview(units)
assert.deepEqual(c.menu(slot),[])
await initial.apply()
await c.preview(units).apply()
assert.equal(notices,1)
assert.equal(c.menu(slot).length,1)
const apis=c.describe()
assert.equal(apis.length,5)
assert.deepEqual(c.describe('read.title.read'),[{
 id:'cast.person.read',version:1,inputs:['people','fields'],
 returns:['revision','items','positions'],selects:{name:'person-name'}
}])
assert.deepEqual(Object.keys(c.describe('world.roster.read')[0].selects),['name','age'])
assert.deepEqual(c.describe('unknown'),[])
assert.ok(!JSON.stringify(apis).includes('SYNTHETIC_PRIVATE'))
if(process.argv.includes('--catalog'))console.log(JSON.stringify(apis,null,2))

async function measure(query,expected,cells){
 const before=store.stats()
 const data=await query()
 assert.deepEqual(data,expected)
 const io=Object.fromEntries(Object.entries(store.stats()).map(([k,v])=>[k,v-before[k]]))
 assert.deepEqual(io,{bundles:0,cells,writes:0,heads:1,keys:1,other:0,scans:0})
 return io
}
const one=await measure(()=>c.call('read.title.read'),{name:'青禾'},1)
const result={revision:1,items:[{name:'青禾',age:{value:0,unit:'潮年'}}],positions:[0,0]}
const both=await measure(()=>c.call('world.roster.read'),result,2)
const before=store.stats()
await assert.rejects(c.call('cast.person.read',{people:['main'],fields:['manifest']}),{code:'BASE_SELECT'})
await assert.rejects(c.call('cast.person.read',{people:['unknown'],fields:['name']}),{code:'FIELD_UNAVAILABLE'})
assert.deepEqual(store.stats(),before)

const [old]=c.menu(slot)
const blank=old.open()
assert.deepEqual(await blank.ready,{ready:false,revision:0,count:0})
await blank.close()
assert.equal(atlas.stats().writes,0)
const expected=await atlas.prepare()
assert.deepEqual(expected,{ready:true,revision:2,count:1})
const writes=atlas.stats()
const first=old.open(),second=old.open()
assert.deepEqual(await first.ready,expected)
assert.deepEqual(await second.ready,expected)
await first.close()
assert.equal(panel.stats().subscriptions,1)
const off=c.preview(units,{off:['mem.atlas.read']})
assert.deepEqual(off.impact.stop,['world.atlas.open','mem.atlas.read'])
assert.deepEqual(off.impact.blocked,['world.atlas.open'])
assert.equal(c.menu(slot).length,1)
await off.apply()
assert.equal(c.menu(slot).length,0)
assert.throws(()=>old.open(),{code:'BASE_STALE'})
assert.deepEqual(panel.stats(),{mounts:3,releases:3,subscriptions:0,visible:false})
await measure(()=>c.call('read.title.read'),{name:'青禾'},1)
await c.preview(units).apply()
await c.preview([cast,roster,title]).apply()
assert.equal(c.menu(slot).length,0)
await c.preview(units).apply()
assert.equal(c.menu(slot).length,1)
const last=c.menu(slot)[0].open()
assert.deepEqual(await last.ready,expected)
ctl.abort()
await c.dispose()
assert.equal(c.describe().length,0)
assert.equal(notices,5)
assert.deepEqual(panel.stats(),{mounts:4,releases:4,subscriptions:0,visible:false})
assert.deepEqual(atlas.stats(),writes)
const counters=c.report()
assert.equal(counters.live+counters.observers+counters.cleanupErrors+counters.refreshErrors,0)
assert.equal(counters.opened,counters.closed)
assert.equal(counters.rejected,2)
if(!process.argv.includes('--catalog'))console.log(JSON.stringify({
 services:apis.length,one,both,unique:result.items.length,roles:result.positions.length,
 panel:panel.stats(),atlasReadWrites:atlas.stats().writes-writes.writes,counters}))
