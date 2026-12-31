import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import catalog from '../engine/catalog.json' with {type:'json'};
import {genesisPanel} from '../engine/atelier/genesis-panel.js';
import {blueprintBookPages} from '../engine/atelier/genesis-books.js';
import {modules} from '../engine/atelier/genesis-catalog.mjs';
import {registerSheet,newDraft,confirmCore,selectForm,revise,review,archive,problem,sheet} from '../engine/atelier/genesis.mjs';
import {genesisForms,addGenesisBookForms} from '../engine/genesis-forms.mjs';
import {builtinCreationBook,creationBook,creationPages,createCreationBooks} from '../engine/creation-book.mjs';
import {compileWorldbooks} from '../engine/worldbook-runtime.mjs';
import {planTableWrite} from '../engine/worldbook-tables.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';

const secret='SECRET_AUTHOR_CANARY',tableId='DLC_LIGHTHOUSE';
const source=b=>({name:'sample',entries:Object.values(b.entries)});
const example=builtinCreationBook(),pages=creationPages(JSON.stringify(example));
const program=compileWorldbooks([source(example)]),tables=[...program.tables.values()];
const state={schema:Object.fromEntries(catalog.tables.map(t=>[t.id,t]))};
const current=()=>true;
function setup(){
 const calls=[],stored=new Map(),writes=[];
 const settings={contextKey:'story',revision:1,story:{referenceBooks:['Other']}};
 const native={
  listBooks:async()=>[...stored.keys()],
  writeBook:async(name,data,guard)=>{guard();stored.set(name,structuredClone(data));calls.push('write')},
  readBook:async name=>stored.get(name)
 };
 const config={read:()=>structuredClone(settings),save:async value=>{Object.assign(settings,value);settings.revision++;calls.push('save')}};
 const db={
  preview:async(name,data)=>{compileWorldbooks([source(data)]);calls.push(['preview',name])},
  open:async()=>{calls.push('open');return {tables}},
  read:async(id,options)=>{calls.push(['read',id,options]);return {contextKey:'story',revision:7,stamp:'current',tables,rows:[]}},
  commit:async r=>{planTableWrite(program,r.changes);writes.push(r)}
 };
 const service=createCreationBooks({config,native,tables:db,addForms:addGenesisBookForms});
 return {service,calls,stored,native,settings,config,db,writes};
}

test('built-in lamp book exports only program records and imports without native or draft metadata',()=>{
 assert.equal(program.counts.tables,1);
 assert.equal(program.counts.entries,2);
 assert.deepEqual(creationBook(pages).book,example);
 const native=structuredClone(example);
 native.entries[0].comment=secret;native.private=secret;
 native.entries[1].disable=true;native.entries[2].extensions={private:secret};
 const rows=creationPages(JSON.stringify(native));
 rows[0].discussion=secret;
 const copy=creationBook(rows).book;
 assert.doesNotMatch(JSON.stringify(copy),/CANARY/);
 assert.equal(copy.entries[1].disable,true);
 assert.equal(copy.entries[2].content,native.entries[2].content);
 assert.throws(()=>creationPages(JSON.stringify({entries:{0:{content:secret}}})),{code:'GENESIS_BOOK_FORMAT'});
 native.entries[0].key=['outside'];
 assert.throws(()=>creationPages(JSON.stringify(native)),{code:'GENESIS_BOOK_FORMAT'});
 assert.throws(()=>creationBook([...pages,pages[0]]),{code:'BOOK_DUPLICATE'});
});

test('all 68 manuscript outlines compile from headings alone with no private or program columns',()=>{
 const ids=new Set();
 for(const mod of modules){
  const {book}=creationBook(blueprintBookPages(mod.id));
  const [table]=compileWorldbooks([source(book)]).tables.values();
  assert.deepEqual(table.fields.map(f=>f.label),mod.labels);
  assert.deepEqual(table.fields.map(f=>f.key),mod.labels.map((_,i)=>mod.id+'_'+i));
  assert.ok(table.fields.every(f=>f.type==='LONG_TEXT'));
  ids.add(table.id);
 }
 assert.equal(ids.size,68);
 assert.throws(()=>blueprintBookPages({id:'P01',labels:[secret]}));
});

test('one-click install validates before writing, verifies native data, replaces only the selected reference on upgrade',async()=>{
 const f=setup(),{name}=await f.service.install(pages,'',current);
 assert.deepEqual(f.calls,[['preview',name],'write','save','open']);
 assert.deepEqual(f.settings.story.referenceBooks,['Other',name]);
 const next=structuredClone(pages);
 next[0].content=next[0].content.replace('1.0.0','1.0.1');
 const result=await f.service.install(next,name,current);
 assert.deepEqual(f.settings.story.referenceBooks,['Other',result.name]);
 assert.deepEqual(f.stored.get(name),example);
 assert.equal(f.stored.size,2);
 assert.deepEqual(f.calls[4],['preview',name]);
 await assert.rejects(f.service.install(next,'',current),{code:'GENESIS_BOOK_FORMAT'});
});

test('preflight, native name collision, mismatched readback or stale chat never silently selects a book',async()=>{
 for(const reason of ['preview','collision','readback','switch','after-write','change']){
  const f=setup();
  if(reason==='preview')f.db.preview=async()=>{throw Error('preview')};
  if(reason==='collision')f.stored.set(creationBook(pages).name,{user:secret});
  if(reason==='readback')f.native.readBook=async()=>({entries:{}});
  if(reason==='switch')f.native.listBooks=async()=>{f.settings.contextKey='other';return []};
  if(reason==='after-write')f.native.readBook=async()=>{f.settings.contextKey='other';return example};
  if(reason==='change')f.db.preview=async()=>{f.settings.revision++};
  await assert.rejects(f.service.install(pages,'',current));
  assert.deepEqual(f.settings.story.referenceBooks,['Other']);
  if(!['after-write','readback'].includes(reason))assert.equal(f.calls.includes('write'),false);
  if(reason==='collision')assert.equal([...f.stored.values()][0].user,secret);
 }
});

test('configuration retry reuses an exactly matching native book after failed selection',async()=>{
 const f=setup(),save=f.config.save;
 f.config.save=async()=>{throw Error('save')};
 await assert.rejects(f.service.install(pages,'',current),{code:'GENESIS_BOOK_WRITE'});
 f.config.save=save;
 await f.service.install(pages,'',current);
 assert.equal(f.calls.filter(x=>x==='write').length,1);
 assert.equal(f.settings.story.referenceBooks.length,2);
});

function manuscript(forms,id='R01'){
 const d=registerSheet(newDraft(id),forms);
 for(const k of ['plan','tags','unique','anchor'])revise(d,k,secret+k);
 confirmCore(d);
 return d;
}

test('active DLC fields follow selection, bounds and review, with exact row read and a single typed Matrix commit',async()=>{
 const {forms}=genesisForms(state,[],{},tables);
 const d=manuscript(forms);
 selectForm(d,tableId,1);
 const id=tableId+'.hours',row=sheet(d).find(r=>r.key===id);
 assert.ok(problem(id,'-1',row));
 assert.throws(()=>archive(d,[],true),/可燃时数/);
 revise(d,id,'0');review(d,id,'pass');
 const edition=archive(d,[],true),index=edition.records.findIndex(r=>r.tableId===tableId);
 const f=setup();
 assert.equal(await f.service.write(edition,index,'lamp',current,()=>false),'cancelled');
 assert.equal(f.writes.length,0);
 assert.equal(await f.service.write(edition,index,'lamp',current,current),'written');
 const [write]=f.writes;
 assert.equal(write.expectedRevision,7);
 assert.equal(write.stamp,'current');
 assert.deepEqual(write.changes,[{tableId,recordId:'lamp',values:{hours:0},create:true}]);
 assert.deepEqual(f.calls[0],['read',tableId,{recordId:'lamp'}]);
 assert.doesNotMatch(JSON.stringify(write),/CANARY/);
 f.db.read=async()=>({tables,rows:[{recordId:'lamp',values:{hours:0}}]});
 assert.equal(await f.service.write(edition,index,'lamp',current,current),'same');
 assert.equal(f.writes.length,1);
 f.db.read=async()=>({tables,rows:[{recordId:'lamp',values:{hours:4}}]});
 assert.equal(await f.service.write(edition,index,'lamp',current,text=>{assert.match(text,/4 → 0/);return true}),'written');
 assert.equal(f.writes.at(-1).changes[0].create,false);
 const altered=structuredClone(tables);
 altered[0].fields[0].label='Different meaning';
 f.db.read=async()=>({tables:altered,rows:[]});
 await assert.rejects(f.service.write(edition,index,'lamp',current,current),{code:'GENESIS_BOOK_STALE'});
 f.db.read=async()=>({tables,rows:[]});
 edition.draft.cells[id].status='draft';
 await assert.rejects(f.service.write(edition,index,'lamp',current,current),{code:'GENESIS_BOOK_STALE'});
 const detached=registerSheet(d,genesisForms(state).forms);
 assert.equal(sheet(detached).some(r=>r.table===tableId),false);
 assert.throws(()=>archive(detached,[],true),/停用/);
 assert.equal(d.cells[id].value,'0');
});

test('atelier authors, installs and immediately attaches a registered table without shipping its private draft',async t=>{
 const win=new Window(),root=win.document.body;
 globalThis.window=win;globalThis.confirm=()=>true;
 t.after(()=>{win.close();delete globalThis.window;delete globalThis.confirm});
 const f=setup(),base=genesisForms(state),d=manuscript(base.forms);
 const book={drafts:{R01:d},active:'R01',library:[]},messages=[];
 const panel=genesisPanel({root,get:()=>({genesis:book}),options:{genesis:async()=>base,current,creationBooks:f.service,changed(){}},toast:m=>messages.push(m)});
 await panel.open();
 const find=s=>root.querySelector(s),press=id=>{const el=find('[data-g="'+id+'"]');assert.ok(el,id);el.click()};
 press('blueprint');press('tab:program');
 assert.equal(find('[data-program-outline] [selected]').value,'R01');
 find('[data-program-outline]').value='R01';
 press('programOutline');
 assert.match(find('[data-program-content]').value,/@table DLC_GENESIS_R01/);
 assert.doesNotMatch(find('[data-program-content]').value,/CANARY/);
 press('programNew');
 find('[data-program-table]').value='DLC_PORT';find('[data-program-label]').value='港务';
 press('programTable');
 assert.match(find('[data-program-content]').value,/@table DLC_PORT/);
 find('[data-program-table]').value='DLC_PORT';find('[data-program-column]').value='水位';
 find('[data-program-key]').value='water';find('[data-program-type]').value='NUMBER';
 press('programField');
 assert.equal(compileWorldbooks([source(creationBook(book.program).book)]).counts.fields,1);
 press('programSample');press('programCheck');press('programInstall');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.stored.size,1,JSON.stringify(messages));
 assert.equal(panel.report().books.installs,1);
 assert.doesNotMatch(JSON.stringify([...f.stored.values()]),/CANARY/);
 press('tab:file');press('extra:'+tableId);
 assert.ok(find('[data-edit="v:'+tableId+'.hours"]'));
 panel.dispose();
});

test('diagnostic counts never include book entries, manuscript or names',()=>{
 for(const stage of ['empty','available','error','timeout','collecting','unavailable']){
  const books={stage,code:secret,imports:2,exports:1,installs:3,writes:1,entries:4,tables:2,raw:secret};
  const input={workshop:{stage,flow:{genesis:{stage,books}}}};
  const report=safeRuntimeInspection(input).genesisBooks;
  assert.equal(report.stage,stage);
  assert.equal(report.entries,4);
  assert.equal(report.writes,1);
  assert.doesNotMatch(JSON.stringify(report),/CANARY/);
 }
});
