import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createExtensionSources,createSource,duplicateSource,emptyPlan,normalizePlan,selectTheater,extensionSourceInspection} from '../engine/extension-sources.mjs';
import {parseSourceBook,serializeSourceBook,addSourceBook,scanSourceBooks,asWorldbook} from '../engine/extension-source-book.mjs';
import {readWorldlineConfig,worldlinePromptMaterial} from '../engine/worldline-config.mjs';
import {parseWorldlinePack} from '../engine/worldline-package.mjs';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
const path=new URL('../examples/extension-sources.yaml',import.meta.url);
const sample=()=>readFileSync(path,'utf8');
function service(){
 const db={contextKey:'chat',revision:1,state:{tables:{T_STATIC_WORLDS:{w:{}},T_SYS_ENTITIES:{u:{}}},runtime:{scope:{branch_ref:'b'}}}};
 let commits=0;
 const open=()=>createExtensionSources({getScope:()=>({worldId:'w',ownerId:'u'}),database:{read:async()=>structuredClone(db),
  commit:async(p,{assertCurrent})=>{
   assertCurrent();assert.equal(p.expectedRevision,db.revision);const tables=db.state.tables;
   for(const c of p.changes){
    const row=(tables[c.tableId]??={})[c.recordId]??={values:{},states:{}};
    for(const [k,v]of Object.entries(c.values)){row.values[k]=structuredClone(v);row.states[k]='known'}
   }
   commits++;db.revision++;return structuredClone(db);
  }}});
 return {db,open,writes:()=>commits};
}
test('one Matrix receipt switches theater direction, keeps alternatives and original, and disables independently',async()=>{
 const {open,db,writes}=service();let api=open(),plans=await api.read();
 assert.equal(plans.theater.sources.length,1);const [original]=plans.theater.sources;
 const a=createSource('theater',0),b=createSource('theater',1);a.direction='方向代号甲';b.direction='方向代号乙';
 plans.theater.sources.push(a,b);plans.theater.enabled=true;selectTheater(plans.theater,a.id);
 await api.save(plans);
 assert.equal(writes(),1);assert.equal(readWorldlineConfig(db).theater.direction,a.direction);
 assert.ok(worldlinePromptMaterial(db).includes(a.direction));assert.ok(!worldlinePromptMaterial(db).includes(b.direction));
 api=open();plans=await api.read();assert.equal(plans.theater.sources.length,3);
 selectTheater(plans.theater,b.id);plans=await api.save(plans);
 assert.equal(readWorldlineConfig(db).theater.direction,b.direction);
 assert.equal(plans.theater.sources.find(s=>s.id===a.id).direction,a.direction);
 assert.equal(plans.theater.sources[0].id,original.id);
 assert.equal(plans.theater.sources.filter(x=>x.enabled).length,1);
 plans.theater.enabled=false;await api.save(plans);assert.equal(readWorldlineConfig(db).theater.enabled,false);
 assert.equal((await open().read()).theater.sources.length,3);
 assert.equal(writes(),3);assert.ok(!JSON.stringify(extensionSourceInspection(db)).includes('方向代号'));
});
test('YAML is a native pack and an inactive worldbook entry. Import is deliberate, idempotent and never grants permissions',async()=>{
 const raw=sample(),pack=parseWorldlinePack(raw),workspace=createWorldlineWorkspace();
 workspace.importPackage(pack);
 const input=parseSourceBook(workspace.packDefinitions()[0]),{open,db}=service(),api=open(),initial=await api.read();
 const draft=addSourceBook(initial,input);assert.equal(initial.forum.templates.length,0);
 assert.equal(draft.forum.templates.length,2);assert.equal(draft.danmaku.templates.length,2);assert.equal(draft.theater.templates.length,2);
 assert.deepEqual(addSourceBook(draft,input),draft);await api.save(draft);
 assert.equal(readWorldlineConfig(db).theater.enabled,false);
 assert.equal((await open().read()).theater.templates.length,2);
 const book=asWorldbook(raw);assert.equal(book.entries[0].disable,true);
 const getContext=()=>({getWorldInfoNames:()=>['book'],loadWorldInfo:async()=>book});
 assert.equal((await scanSourceBooks({getContext})).length,1);
 const s=createSource('forum',0);s.mode='all';s.channels=['replay'];s.name='公开模板';
 draft.forum.sources.push(s);const yaml=serializeSourceBook(draft);
 assert.ok(!yaml.includes('mode: all'));assert.ok(!yaml.includes(s.id));assert.ok(!yaml.includes('replay'));
 const roundTrip=parseSourceBook(yaml);assert.ok(roundTrip.sources.find(x=>x.name===s.name&&x.mode==='public'));
 assert.deepEqual(duplicateSource(s).channels,['scene']);
});
test('reject bad YAML, collisions and unknown or privileged fields before staging; ignore ordinary books',async()=>{
 const y=sample();
 for(const raw of [y.replace('view: forum','view: forum\n      mode: all'),y.replace('view: forum','view: forum\n      enabled: true'),
  y.replace('view: forum','view: forum\n      posts: -1'),y.replace('view: forum','view: forum\n      unknown: true'),
  y.replace('view: forum','view: missing'),'format: [','id: &x [*x]']){
  assert.throws(()=>parseSourceBook(raw),error=>!!error.code);
 }
 const {open}=service(),draft=await open().read(),first=addSourceBook(draft,parseSourceBook(y));
 assert.throws(()=>addSourceBook(first,parseSourceBook(y.replace('路人广场','内容冲突'))),{code:'SOURCE_BOOK_CONFLICT'});
 const getContext=()=>({getWorldInfoNames:()=>['book'],loadWorldInfo:async()=>({entries:{0:{content:'正文'},1:{content:'format: tisya.worldline-pack/1\nid: elsewhere\nversion: 1.0.0'}}})});
 assert.deepEqual(await scanSourceBooks({getContext}),[]);
 assert.throws(()=>normalizePlan('theater',{...emptyPlan(),enabled:true,sources:[createSource('theater'),createSource('theater')]}));
 assert.deepEqual(extensionSourceInspection(null),{status:'unavailable'});
});

test('the distributable worldbook is exactly the reviewed YAML stored in one disabled entry',()=>{
 const book=JSON.parse(readFileSync(new URL('../examples/extension-sources.worldbook.json',import.meta.url),'utf8'));
 assert.deepEqual(book,asWorldbook(sample()));assert.equal(book.entries[0].content,sample());
});
