import test from 'node:test';
import assert from 'node:assert/strict';
import {builtinSourceBook,asWorldbook,readSourceFile,scanSourceBooks,sourceBookPicker,parseSourceBook,serializeSourceBook,addSourceBook} from '../engine/extension-source-book.mjs';
import {SOURCE_PACK_YAML as yaml,SOURCE_PACK_ENTRY} from '../engine/extension-source-defaults.mjs';
import {views,emptyPlan,realms,memberKinds,normalizeSource,sourceDetail,audienceField,setAudience,duplicateSource,extensionSourceInspection} from '../engine/extension-sources.mjs';
import {builtinBookDefinitions} from '../engine/builtin-book-data.mjs';
import {createBuiltinBookInstaller,bundledNativeBuiltinBook} from '../engine/builtin-books.mjs';
import {stageWorldlineWorldbooks} from '../engine/worldline-worldbook.mjs';
import {EXTENSION_PREFERENCE_TABLE as table} from '../extension-preferences.mjs';
const fresh=()=>Object.fromEntries(views.map(k=>[k,emptyPlan()]));
const entryOf=book=>Object.values(book.entries).find(e=>e.extensions?.tisyaBuiltin?.entryId===SOURCE_PACK_ENTRY);
test('factory, YAML, a disabled worldbook and the installed reference share 24 distinct, inert profiles',async()=>{
 const pack=builtinSourceBook(),book=asWorldbook(yaml),installed=bundledNativeBuiltinBook('extensions');
 assert.equal(pack.sources.length,24);
 assert.equal(new Set(pack.sources.map(s=>s.id)).size,24);
 assert.equal(entryOf(installed).disable,true);assert.equal(entryOf(installed).content,yaml);
 for(const input of [yaml,JSON.stringify(book),JSON.stringify(installed)])assert.deepEqual(readSourceFile(input),[pack]);
 const draft=addSourceBook(fresh(),pack);
 for(const v of views){
  const plan=draft[v];assert.equal(plan.enabled,false);assert.equal(plan.sources.length,0);
  for(const realm of realms)for(const kind of memberKinds){
   const hits=plan.templates.filter(s=>s.realm===realm&&s.members[0]===kind);
   assert.equal(hits.length,1);const [s]=hits;
   assert.deepEqual(normalizeSource(v,s),s);
   assert.ok(s[audienceField(v)].startsWith(realm+' · '+kind));
   if(v!=='theater'){assert.equal(s.mode,'public');assert.deepEqual(s.levels,[])}
  }
 }
 const all=parseSourceBook(serializeSourceBook(draft));
 assert.deepEqual(all.sources.map(({id,...s})=>s),pack.sources.map(({id,...s})=>s));
 assert.deepEqual(addSourceBook(draft,pack),draft);
});
test('mixed membership survives editing, copying and export without repeated labels or imported grants',()=>{
 for(const v of views){
  const plan=fresh(),s=duplicateSource(builtinSourceBook().sources.find(x=>x.view===v));
  setAudience(s,'高维',memberKinds,'成员补充');
  assert.equal(s[audienceField(v)],'高维 · 玩家、读者、观众、同世界人物｜成员补充');
  setAudience(s,'同世界',['读者','观众']);assert.equal(sourceDetail(s),'成员补充');
  assert.equal(normalizeSource(v,s)[audienceField(v)],'同世界 · 读者、观众｜成员补充');
  if(v!=='theater'){s.mode='all';s.channels=['notice'];plan[v].materials=['CANARY_SOURCE_ID']}
  s.enabled=true;plan[v].sources.push(s);plan[v].enabled=true;
  const raw=serializeSourceBook(plan);
  assert.doesNotMatch(raw,/CANARY_SOURCE_ID|mode:|enabled:|levels:|materials:|channels:|同世界 · 读者/);
  const [row]=parseSourceBook(raw).sources;
  assert.deepEqual(row.members,['读者','观众']);assert.equal(row[audienceField(v)],s[audienceField(v)]);
  if(v!=='theater')assert.equal(row.mode,'public');
  setAudience(row,'',[]);assert.equal(row[audienceField(v)],'成员补充');assert.ok(!('members' in row));
 }
});
test('invalid pairs, empty members, duplicates and misplaced authority fail before import',()=>{
 for(const raw of [yaml.replace('realm: 高维','realm: 无限'),yaml.replace('realm: 高维',''),yaml.replace('members: [玩家]',''),
  ...['[]','[玩家, 玩家]','[神明]','玩家','[1]','[读者]\n      mode: all','[观众]\n      materials: [x]'].map(x=>yaml.replace('members: [玩家]','members: '+x))]){
  assert.throws(()=>readSourceFile(raw),e=>!!e.code);
 }
 const s=builtinSourceBook().sources.find(s=>s.view==='theater');
 setAudience(s,'高维',memberKinds,'甲'.repeat(300));assert.throws(()=>normalizeSource('theater',s),{code:'WORLDLINE_THEATER'});
});
test('both native disabled and helper disabled are readable, active content never enters the picker',async()=>{
 const x=asWorldbook(yaml).entries[0],enabled={...x,disable:false};
 for(const row of [enabled,{...x,enabled:true},{content:yaml},{content:yaml,enabled:true}]){
  assert.throws(()=>readSourceFile(JSON.stringify({entries:[row]})),{code:'SOURCE_BOOK_EMPTY'});
  assert.deepEqual(await scanSourceBooks({getContext:()=>({getWorldInfoNames:()=>['a'],loadWorldInfo:async()=>({entries:{0:row}})})}),[]);
 }
 const reads=[];
 const picker=sourceBookPicker({getContext:()=>({}),getHelper:()=>({
  getWorldbookNames:()=>Array.from({length:140},(_,i)=>'书'+i),
  getWorldbook:async name=>{reads.push(name);return [{content:yaml,enabled:false},enabled]}
 })});
 assert.equal((await picker.listBooks()).length,140);assert.deepEqual(reads,[]);
 const [selected]=await picker.scanBooks(['书135']);
 assert.equal(selected.sources.length,24);assert.deepEqual(reads,['书135']);
 assert.throws(()=>readSourceFile(JSON.stringify({entries:[x,{...x,content:yaml.replace('二周目茶馆','同号异文')}]})),{code:'SOURCE_BOOK_CONFLICT'});
});
test('existing installation gains one inert source pack, retains custom prose, and can read by native fallback',async()=>{
 const old=builtinBookDefinitions();
 const ext=old.find(b=>b.id==='extensions');
 ext.entries=ext.entries.filter(e=>e.id!==SOURCE_PACK_ENTRY);
 const ctx={extensionSettings:{}},store={},writes=[],reads=[];
 const args={getContext:()=>ctx,listBooks:async()=>Object.keys(store),readBook:async key=>{reads.push(key);return structuredClone(store[key])},
  writeBook:async(k,v)=>{writes.push(k);store[k]=structuredClone(v)},persistSettings:async()=>true};
 const earlier=createBuiltinBookInstaller({...args,definitions:old});
 await earlier.update();
 const key=ext.name;store[key].entries[90]={uid:90,comment:'私人笔记',content:'CANARY_CUSTOM',disable:false};
 const before=await earlier.definitions('extensions');
 const nativeBooks=createBuiltinBookInstaller(args);writes.length=0;
 assert.equal((await nativeBooks.update()).status,'ready');
 assert.deepEqual(writes,[key]);assert.equal(store[key].entries[90].content,'CANARY_CUSTOM');
 assert.deepEqual(await nativeBooks.definitions('extensions'),before);
 await nativeBooks.update();assert.deepEqual(writes,[key]);
 const picker=sourceBookPicker({getContext:()=>ctx,getHelper:()=>null,nativeBooks});
 reads.length=0;assert.ok((await picker.listBooks()).includes(key));assert.deepEqual(reads,[]);
 const [book]=await picker.scanBooks([key]);assert.equal(book.sources.length,24);assert.deepEqual(reads,[key]);
 const result=await stageWorldlineWorldbooks({stage:()=>assert.fail('builtins are not workshop imports')},{getContext:()=>({getWorldInfoNames:()=>[key],loadWorldInfo:async()=>store[key]})});
 assert.equal(result.count,0);
});
test('reports profile counts, never story text, member list, or manually entered descriptions',()=>{
 const s=builtinSourceBook().sources[0];setAudience(s,'高维',['读者','玩家'],'CANARY_DETAIL');
 const state={tables:{[table]:{q:{values:{view_id:'forum',source_plan:{...emptyPlan(),sources:[s]}}}}}};
 const info=extensionSourceInspection({state});
 assert.equal(info.profiled,1);assert.equal(info.memberKinds,2);
 assert.doesNotMatch(JSON.stringify(info),/CANARY|高维|玩家|二周目/);
});
