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
import {assertNativeWrites,planTableWrite,tablePage} from '../engine/worldbook-tables.mjs';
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

test('foundation starters export a single editable dependency and never copy records or emit prose',()=>{
 const {service,stored,calls}=setup(),names=new Set();
 const choices=service.presets.map(p=>p.id);
 assert.ok(Object.isFrozen(service.presets));
 for(const id of ['tisya.world','tisya.places','tisya.resources','tisya.rumors',
  'tisya.workshop','tisya.organizations','tisya.facilities','tisya.assets'])assert.ok(choices.includes(id));
 for(const id of choices){
  const draft=service.preset(id),{name,book}=creationBook(draft);
  const prefix='@tisya/1\n@define 基础\n@package my.foundation.'+id.slice(6)+' ';
  assert.equal(draft.length,1);
  assert.ok(draft[0].content.startsWith(prefix));
  assert.deepEqual(JSON.parse(draft[0].content.slice(prefix.length)),{
   version:'1.0.0',dependencies:[{id,range:'>=1.0.0 <2.0.0'}]
  });
  const parsed=compileWorldbooks([source(book)]);
  assert.equal(parsed.counts.entries,0);
  assert.ok(parsed.counts.builtins>=1);
  assert.deepEqual(creationPages(JSON.stringify(book)),draft);
  draft[0].content+=secret;
  assert.doesNotMatch(service.preset(id)[0].content,/CANARY/);
  names.add(name);
 }
 assert.equal(names.size,choices.length);
 for(const id of [null,'tisya.base','foreign','tisya.places\n'+secret])
  assert.throws(()=>service.preset(id),{code:'GENESIS_BOOK_FORMAT'});
 assert.deepEqual(calls,[]);
 assert.equal(stored.size,0);
});

test('new foundation sheets retain manuscript row numbers and integer slots from creation to the live guard',async()=>{
 const f=setup(),id='T_STATIC_FACILITIES';
 const active=compileWorldbooks([source(creationBook(f.service.preset('tisya.workshop')).book)]);
 const snap={contextKey:'synthetic',revision:1,state:{...state,tables:{},runtime:{}}};
 const {tables:views}=tablePage(snap,active,'current');
 const original=genesisForms(state).forms,{forms}=genesisForms(state,[],{},views);
 assert.equal(forms.length,original.length);
 for(const v of views){
  const form=forms.find(x=>x.id===v.id);
  assert.deepEqual(form.fields,original.find(x=>x.id===v.id).fields);
  assert.deepEqual(form.bookBinding.keys,v.fields.map(f=>f.key));
  assert.ok(v.fields.every(f=>form.fields.some(c=>c.key===f.key&&c.type===f.type)));
 }
 const d=manuscript(forms);
 selectForm(d,id,1);
 for(const [field,value] of [['name','熔炉间'],['staff_slots','0']]){
  const key=id+'.'+field;
  revise(d,key,value);review(d,key,'pass');
 }
 const edition=archive(d,[],true),index=edition.records.findIndex(r=>r.tableId===id);
 f.db.read=async(tableId,options)=>tablePage(snap,active,'current',tableId,options);
 f.db.commit=async request=>f.writes.push(request);
 assert.equal(await f.service.write(edition,index,'forge',current,current),'written');
 const expected={tableId:id,recordId:'forge',values:{name:'熔炉间',staff_slots:0},create:true};
 assert.deepEqual(f.writes[0].changes,[expected]);
 const plan=changes=>planTableWrite(active,changes,snap);
 assert.deepEqual(plan([expected]),{schema:[],changes:[expected]});
 const resolved=new Map(views.map(t=>[t.id,t]));
 assertNativeWrites(snap,resolved,[expected]);
 for(const n of [2.5,Number.MAX_SAFE_INTEGER+1,'2.5'])
  assert.throws(()=>plan([{...expected,values:{staff_slots:n}}]),{code:'INTEGER_TYPE'});
 const snapshot={...snap,state:{...snap.state,tables:{[id]:{forge:{
  values:{name:'熔炉间',staff_slots:0},states:{name:'known',staff_slots:'known'},metadata:{staff_slots:{read_only:true}}
 }}}}};
 const [row]=tablePage(snapshot,active,'current',id).rows;
 assert.equal(row.values.staff_slots,0);
 assert.ok(row.readOnly.includes('staff_slots'));
 assert.throws(()=>assertNativeWrites(snapshot,resolved,[{...expected,create:false}]),{code:'BOOK_ACCESS'});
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

test('the atelier can decline draft replacement, then explicitly install a foundation without its author data',async t=>{
 const win=new Window(),root=win.document.body;
 globalThis.window=win;globalThis.confirm=()=>false;
 t.after(()=>{win.close();delete globalThis.window;delete globalThis.confirm});
 const f=setup(),base=genesisForms(state),d=manuscript(base.forms);
 const book={drafts:{R01:d},active:'R01',library:[],program:structuredClone(pages)},messages=[];
 const nativeId='T_DYN_GLOBAL_GAUGES';
 const original=structuredClone(base.forms.find(form=>form.id===nativeId).fields);
 const snapshot={contextKey:'story',revision:7,state:{...state,tables:{[nativeId]:{}},runtime:{}}};
 const mounted=()=>compileWorldbooks([...f.stored.values()].map(source));
 f.db.open=async()=>tablePage(snapshot,mounted(),'test');
 f.db.read=async(id,options)=>tablePage(snapshot,mounted(),'test',id,options);
 f.db.commit=async request=>{planTableWrite(mounted(),request.changes,snapshot);f.writes.push(request)};
 const panel=genesisPanel({root,get:()=>({genesis:book}),options:{genesis:async()=>base,current,creationBooks:f.service,changed(){}},toast:m=>messages.push(m)});
 await panel.open();
 const find=s=>root.querySelector(s),press=id=>{const el=find('[data-g="'+id+'"]');assert.ok(el,id);el.click()};
 press('blueprint');press('tab:program');
 const select=find('[data-program-preset]');
 assert.deepEqual([...select.options].map(o=>o.value),f.service.presets.map(choice=>choice.id));
 assert.match(root.textContent,/图鉴共用原记录/);
 select.value='tisya.resources';
 press('programPreset');
 assert.deepEqual(book.program,pages);
 assert.equal(find('[data-program-preset] [selected]').value,'tisya.resources');
 globalThis.confirm=()=>true;
 find('[data-program-preset]').value='tisya.resources';
 press('programPreset');
 assert.deepEqual(book.program,f.service.preset('tisya.resources'));
 assert.equal(find('[data-program-content]').value,book.program[0].content);
 assert.deepEqual(f.calls,[]);
 press('programInstall');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.stored.size,1,JSON.stringify(messages));
 assert.deepEqual(f.settings.story.referenceBooks,['Other',creationBook(book.program).name]);
 assert.deepEqual([...f.stored.values()],[creationBook(book.program).book]);
 assert.doesNotMatch(JSON.stringify([...f.stored.values()]),/CANARY|lamp|@entry/);
 assert.equal(panel.report().books.installs,1);
 const matches=base.forms.filter(form=>form.id===nativeId);
 assert.equal(matches.length,1);
 assert.equal(matches[0].bookBinding.packageId,'tisya.resources');
 assert.deepEqual(matches[0].fields,original);
 assert.equal(panel.report().books.tables,1);
 selectForm(d,nativeId,1);
 for(const [key,value] of [['scope_ref',secret],['value','0']]){
  revise(d,nativeId+'.'+key,value);review(d,nativeId+'.'+key,'pass');
 }
 const edition=archive(d,book.library,true);
 const index=edition.records.findIndex(row=>row.tableId===nativeId);
 press('tab:library');press('view:'+edition.uid);
 assert.match(root.textContent,/只写入预览列出的已审简表栏位/);
 const input=find('[data-program-record-'+index+']');
 assert.equal(input.hasAttribute('maxlength'),false);
 input.value='tide';
 const prompts=[];
 globalThis.confirm=message=>{prompts.push(message);return true};
 press('programWrite:'+index);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.writes.length,1,JSON.stringify(messages));
 assert.deepEqual(f.writes[0].changes,[{tableId:nativeId,recordId:'tide',values:{value:0},create:true}]);
 assert.doesNotMatch(JSON.stringify([prompts,f.writes,panel.report().books]),/CANARY|scope_ref/);
 const short='a'.repeat(96),long=short+'42';
 const saved=value=>({values:{value},states:{value:'known'},formulas:{}});
 snapshot.state.tables[nativeId]={[short]:saved(7),[long]:saved(18)};
 const editor=find('[data-program-record-'+index+']');
 editor.value=long;
 press('programWrite:'+index);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.writes.length,2,JSON.stringify(messages));
 assert.deepEqual(f.writes.at(-1).changes,[{tableId:nativeId,recordId:long,values:{value:0},create:false}]);
 assert.match(prompts.at(-1),/18 → 0/);
 delete edition.records[index].values.value;
 await assert.rejects(f.service.write(edition,index,'tide',current,current),{code:'GENESIS_BOOK_FORMAT'});
 assert.equal(f.writes.length,2);
 panel.dispose();
});

test('a native manuscript never previews a denied value or partially writes a group after permissions change',async()=>{
 const f=setup(),id='T_DYN_GLOBAL_GAUGES';
 const book=creationBook(f.service.preset('tisya.resources')).book,active=compileWorldbooks([source(book)]);
 const table=structuredClone(state.schema[id]);
 table.fields.find(field=>field.key==='maximum').read_only=true;
 const prior={values:{name:'水位',value:4,maximum:10},states:{name:'known',value:'known',maximum:'known'}};
 const snapshot={contextKey:'story',revision:7,state:{schema:{[id]:table},tables:{[id]:{tide:prior}},runtime:{}}};
 const {tables:views}=tablePage(snapshot,active,'test');
 const {forms}=genesisForms(state,[],{},views),d=manuscript(forms);
 selectForm(d,id,1);
 for(const [column,value] of [['name','潮位'],['value','0'],['maximum','12']]){
  const key=id+'.'+column;revise(d,key,value);review(d,key,'pass');
 }
 const edition=archive(d,[],true),index=edition.records.findIndex(r=>r.tableId===id);
 let mounted=active;
 f.db.read=async(tableId,options)=>tablePage(snapshot,mounted,'test',tableId,options);
 f.db.commit=async request=>f.writes.push(request);
 const submit=confirm=>f.service.write(edition,index,'tide',current,confirm);
 assert.equal(await submit(text=>{
  assert.match(text,/水位.*潮位/);
  assert.doesNotMatch(text,/上限|12/);
  return true;
 }),'written');
 assert.deepEqual(f.writes[0].changes[0].values,{name:'潮位',value:0});
 const never=()=>assert.fail('the entire group must be authorized before any diff is visible');
 mounted=compileWorldbooks([]);
 await assert.rejects(submit(never),{code:'BOOK_ACCESS'});
 mounted=active;
 snapshot.state.tables.M_ACCESS_RULES={deny:{values:{
  owner_table:id,owner_row_uuid:'tide',owner_field:'value',permission:'read',decision:'deny',audience_kind:'public',value_state:'known'
 }}};
 Object.defineProperty(prior.values,'value',{get:()=>assert.fail('denied value read')});
 await assert.rejects(submit(never),{code:'BOOK_ACCESS'});
 assert.equal(f.writes.length,1);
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
