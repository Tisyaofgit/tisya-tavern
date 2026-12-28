import test from 'node:test';
import assert from 'node:assert/strict';
import {scanWorldlineWorldbooks,stageWorldlineWorldbooks} from '../engine/worldline-worldbook.mjs';

const yaml=`format: tisya.worldline-pack/1
id: world.book
version: 1.0.0
name: 世界书包
characters:
  - {id: hero, label: 主角, binding: user}
resources:
  - {id: portrait, kind: portrait}
bindings:
  - {role: character.hero, default: true, use: portrait}
`;
function helper(entries){return {getWorldbookNames:async()=>['合成世界书'],getWorldbook:async name=>{assert.equal(name,'合成世界书');return entries;}};}

test('worldbook scanner reads disabled machine YAML without treating ordinary prose as a package',async()=>{
 const rows=[{uid:1,comment:'【世界整合包】合成',content:yaml,disable:true},{uid:2,comment:'普通资料',content:'id: not.a.pack\n这段正文不执行。'}],candidates=await scanWorldlineWorldbooks({getContext:()=>({}),getHelper:()=>helper(rows)});assert.equal(candidates.length,1);assert.equal(candidates[0].pack.id,'world.book');assert.equal(candidates[0].uid,'1');assert.equal(candidates[0].pack.characters[0].binding,'user');
});

test('worldbook candidates enter the existing workshop draft once and conflicting copies fail',async()=>{
 const rows=[{uid:1,content:yaml},{uid:2,content:yaml}],calls=[],service={stage:async(pack,scope)=>{calls.push({pack,scope});return {differences:['合成差异']};}};const result=await stageWorldlineWorldbooks(service,{getContext:()=>({}),getHelper:()=>helper(rows),scope:'story'});assert.equal(result.count,1);assert.equal(calls.length,1);assert.equal(calls[0].pack.format,'tisya.workshop-pack/1');assert.equal(calls[0].pack.contributions[0].point,'worldline.pack');assert.equal(calls[0].scope,'story');
 await assert.rejects(
  ()=>scanWorldlineWorldbooks({getContext:()=>({}),getHelper:()=>helper([{uid:1,content:yaml},{uid:2,content:yaml.replace('name: 世界书包','name: 不同内容')}])}),
  {code:'WORLDLINE_WORLDBOOK_DUPLICATE'}
 );
});

test('L07 same-package qualified references cannot point at missing forms or resources',async()=>{
 const scan=body=>scanWorldlineWorldbooks({getContext:()=>({}),getHelper:()=>helper([{uid:0,content:body}])});
 await assert.rejects(scan(yaml.replace('binding: user','binding: user, form: world.book:gone')),{code:'WORLDLINE_FORM_MISSING'});
 await assert.rejects(scan(yaml.replace('use: portrait','use: world.book:lost')),{code:'WORLDLINE_BINDING_RESOURCE'});
 await assert.rejects(scan(yaml.replace('use: portrait','use: resource:lost')),{code:'WORLDLINE_BINDING_RESOURCE'});
});
test('L07 the same world in two different versions never silently stages the last book visited',async()=>{
 const calls=[],service={stage:async v=>{calls.push(v);return {differences:[]}}};
 await assert.rejects(stageWorldlineWorldbooks(service,{getContext:()=>({}),getHelper:()=>helper([{uid:1,content:yaml},{uid:2,content:yaml.replace('1.0.0','2.0.0')}])}),{code:'WORLDLINE_WORLDBOOK_VERSION'});
 assert.equal(calls.length,0);
});

import {manuscriptWorldbook,worldlineAsBook,worldbookTransferReport} from '../engine/worldline-worldbook.mjs';
import {parseWorldlinePack,worldlinePackAsWorkshop} from '../engine/worldline-package.mjs';
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
const source={id:'pages.venue',name:'剧场',version:'2.0.1',characters:[{id:'host',binding:'interaction',form:'tag'}],
 forms:[{id:'tag',label:'场次',fields:[{id:'slot',label:'顺序',type:'integer'}]}],
 openings:Array.from({length:12},(_,i)=>({id:'show.'+i,label:'场次 '+i})),
 bindings:[{default:true,role:'character.host',use:'resource:light'}],resources:[{id:'light',kind:'image'}],
 panels:[{id:'stage',renderer:'character-dossier',slot:'tisya-world-drawer',target:{form:'tag',role:'character.host',fields:['slot']}}],
 entries:{notice:'分两批\n按号入场。\n'}};
const bookRows=(input=source)=>Object.values(worldlineAsBook(input).entries);
const fromBooks=books=>({names:Object.keys(books),getContext:()=>({loadWorldInfo:async name=>({entries:books[name]})})});

test('L07 shuffled native entries preserve all 12 ordered openings, exact package and live targets',async()=>{
 const original=structuredClone(source),rows=bookRows();
 assert.deepEqual(source,original);assert.equal(rows.length,18);
 assert(rows.every(r=>r.disable&&!r.constant&&r.key.length===0));
 const other=bookRows({...source,id:'other.book'});
 const renamed=rows.reverse().map((r,i)=>({...r,uid:200-i,comment:'改名'}));
 const options=fromBooks({a:[...renamed,...other],b:bookRows()});
 const result=await scanWorldlineWorldbooks(options);
 assert.equal(result.length,2);assert.deepEqual(result[0].pack,parseWorldlinePack(source));
 assert.deepEqual(result[0].raw,source);
 const staged=[],service={stage:async(pack,scope)=>{staged.push({pack,enabled:true,scope});return {differences:[]}}};
 await stageWorldlineWorldbooks(service,options);
 assert.equal(staged[0].scope,'story');assert.equal(staged.length,2);
 assert.deepEqual(staged[0].pack,worldlinePackAsWorkshop(source));
 const projected=await createWorkshopAssembler({hostVersion:'0.2.0'}).project(staged);
 const workspace=createWorldlineWorkspace();
 for(const row of projected.draft.worldlinePacks)workspace.importPackage(row.pack);
 assert.equal(workspace.report().packages,2);
 const panel=await workspace.panelSnapshot('pages.venue:stage',{readFields:target=>({slot:workspace.formDefinition(target.package_id,target.form).package_id})});
 assert.deepEqual(panel.fields,{slot:'pages.venue'});
 service.list=()=>staged;
 const replay=await stageWorldlineWorldbooks(service,options);
 assert.equal(staged.length,2);assert(replay.staged.every(r=>r.reused));
 assert.deepEqual((await scanWorldlineWorldbooks({getContext:()=>({}),getHelper:()=>helper(renamed.map(r=>({uid:r.uid,name:r.comment,content:r.content,enabled:false})))}))[0].pack,result[0].pack);
});
test('L07 no repair from a sibling book on missing, mixed, changed, repeated or activated pages',async()=>{
 const rows=bookRows(),tail=rows.at(-1),rest=rows.slice(0,-1),changes=[];
 const run=books=>stageWorldlineWorldbooks({stage:async x=>{changes.push(x);return {differences:[]}}},fromBooks(books));
 await assert.rejects(run({a:rest,b:[tail]}),{code:'WORLDLINE_BOOK_INCOMPLETE'});
 await assert.rejects(run({a:rows,b:rest}),{code:'WORLDLINE_BOOK_INCOMPLETE'});
 await assert.rejects(run({a:[...rest,bookRows({...source,name:'修改版'}).at(-1)]}),{code:'WORLDLINE_BOOK_COLLISION'});
 await assert.rejects(run({a:[...rest,{...tail,content:tail.content+' changed'}]}),{code:'WORLDLINE_BOOK_CHANGED'});
 await assert.rejects(run({a:[...rows,tail]}),{code:'WORLDLINE_BOOK_COLLISION'});
 await assert.rejects(run({a:[...rest,{...tail,disable:false}]}),{code:'WORLDLINE_BOOK_ACTIVE'});
 await assert.rejects(run({a:[...rest,{...tail,content:'broken'}]}),{code:'WORLDLINE_BOOK_PAGE'});
 assert.deepEqual(changes,[]);
});
test('L07 a public field cannot become an executable package or disclose source metadata',async()=>{
 const item={label:'可读',text:yaml,reason:'PRIVATE_SOURCE',person:'PRIVATE_USER'};
 const book=manuscriptWorldbook([item]);
 assert(!JSON.stringify(book).includes('PRIVATE_'));assert.equal(book.entries[0].content,yaml);
 assert.deepEqual(await scanWorldlineWorldbooks(fromBooks({a:book.entries})),[]);
 const pack=parseWorldlinePack(source);pack.resources[0].locator='PRIVATE_LOCATOR';
 assert(!JSON.stringify(worldlineAsBook(pack)).includes('PRIVATE_'));
 const report=worldbookTransferReport();assert(Object.values(report).every(Number.isSafeInteger));report.exported=-1;assert(worldbookTransferReport().exported>0);
 assert.throws(()=>manuscriptWorldbook([]),{code:'WORLDLINE_BOOK_SELECTION'});
});
test('L07 no delayed import into a different visit even with the same chat name',async()=>{
 let c={chatId:'a',chatMetadata:{},loadWorldInfo:async()=>{
  c={...c,chatMetadata:{}};
  return {entries:bookRows()};
 }};
 await assert.rejects(stageWorldlineWorldbooks({stage:assert.fail},{names:['a'],getContext:()=>c}),{code:'WORLDLINE_BOOK_STALE'});
});
