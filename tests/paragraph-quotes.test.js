import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {initializeState,materials} from '../engine/materials.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {acceptReply,parseReply} from '../engine/reply.mjs';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {paragraphQuoteReport,quoteValue} from '../engine/paragraph-quotes.mjs';
import {safeDataInspection} from '../inspection-report.js';
import {prepareMatrixSheets} from '../tables/foundation/engine.js';

const CH='T_CHAR_DOSSIER',EV='T_DYN_EVENTS';
const make=(word='晴天',thought='Ｐ４',dialogue='P2，Ｐ１、P2')=>`<reply><task/><anchor phase="before"/><title>听雨|清晨|廊下|雾城</title>
<body>1 他听见有人说“明天再来”，收好了伞。

2 【对白/阿青#平静/廊下】
明天再来。
记得带灯。

3 【心声/阿青】
雨还不停。

4 【心声/阿青#期待/望天】
但愿明天是${word}。

5 【翻译/阿青】Tomorrow.</body>
<anchor phase="after"/><extra><cells>【ch】
3：阿青
101：${thought}</cells><vars/></extra>
<archive>【e】
20：${word}的约定 ｜ P1
26：${dialogue}</archive><proposals/><actions/></reply>`;
function engine(){return new Runtime(initializeState(catalog,{branch_ref:'main',session_ref:'synthetic'}));}
const first=(e,t)=>Object.entries(e.rows(t))[0];
function view(e,t,label){
 const id=first(e,t)[0],atlas=createMatrixAtlas({state:e.data});
 return atlas.detail(t+'#'+id).sections.find(section=>section.name===label)?.value;
}
test('formal records keep only paragraph addresses, resolve only in author detail and retain prose as one exact paragraph',()=>{
 const e=engine(),raw=make();const r=acceptReply(e,raw,'q1',1,'main',{manualConfirmed:true});
 assert.equal(r.status,'COMMITTED');
 assert.equal(e.data.runtime.archive_queue[0].status,'formal',JSON.stringify(e.data.runtime.archive_queue[0].error));
 const [who,ch]=first(e,CH),[event,row]=first(e,EV);
 assert.equal(ch.values.current_thought,'P4');assert.equal(row.values.exact_dialogues,'P2、P1');
 assert.equal(ch.metadata.current_thought.source_pointer.paragraph_reference,'P4');
 assert.equal(row.metadata.exact_dialogues.source_pointer.quote_paragraphs,'P2、P1');
 const start=paragraphQuoteReport().opened,atlas=createMatrixAtlas({state:e.data});
 assert.doesNotMatch(JSON.stringify(atlas.list()),/记得带灯|但愿明天/);
 assert.equal(atlas.detail(EV+'#'+event,{readQuotes:false}).record.keys.exact_dialogues,'P2、P1');
 const author={...e.data.runtime.scope,audience:'author'},before=structuredClone(e.data);
 assert.doesNotMatch(JSON.stringify(materials(e,{...author,narrativeReading:true})),/记得带灯|但愿明天/);
 assert.equal(paragraphQuoteReport().opened,start);
 assert.match(view(e,CH,'当前心声'),/〔P4〕.*阿青[\s\S]*但愿明天是晴天。/);
 assert.equal(view(e,EV,'关键原话台词'),'〔P2〕 【对白/阿青#平静/廊下】\n明天再来。\n记得带灯。\n\n〔P1〕 他听见有人说“明天再来”，收好了伞。');
 const hidden=createMatrixAtlas({state:e.data},{scope:{...author,audience:'reader'}});
 if(hidden.list().items.some(v=>v.id===CH+'#'+who))assert.doesNotMatch(JSON.stringify(hidden.detail(CH+'#'+who)),/但愿明天/);
 assert.deepEqual(e.data,before);
 const src=e.data.runtime.sources['main/q1@1'];assert.equal(src.reply_raw,raw);
 src.body_raw+='CORRUPT';assert.match(view(e,EV,'关键原话台词'),/来源已变化/);
 assert.equal(paragraphQuoteReport().lastError,'QUOTE_SOURCE');
});
test('same character and same P number in a later reply still move the pointer, previous event keeps its own address',()=>{
 const e=engine();
 acceptReply(e,make(),'q1',1,'main',{manualConfirmed:true});
 const [id]=first(e,CH);
 const sheets=prepareMatrixSheets({state:e.data},{operationId:'reopen',task:'main',mode:'revise'});
 const code=sheets.references.find(r=>r.recordId===id&&r.tableId===CH).formCode;
 const next=make('阴天','〔P4〕','P2').replace('【ch】\n3：阿青','【'+code+'】');
 acceptReply(e,next,'q2',2,'main',{manualConfirmed:true});
 assert.equal(first(e,CH)[1].metadata.current_thought.source_pointer.source_key,'main/q2@2');
 assert.match(view(e,CH,'当前心声'),/阴天/);
 assert.equal(first(e,EV)[1].metadata.exact_dialogues.source_pointer.source_key,'main/q1@1');
 delete e.data.runtime.sources['main/q2@2'];assert.match(view(e,CH,'当前心声'),/来源已变化/);
});
test('invalid, stale, wrong-owner or translated references fail closed while existing unknown and literal values stay readable',()=>{
 const parsed=parseReply(make(),'abc');
 const thought=(raw,name='阿青')=>quoteValue(CH,'current_thought',raw,parsed,name);
 const dialogue=raw=>quoteValue(EV,'exact_dialogues',raw,parsed);
 for(const input of ['P0','P8','P4;P3','P2','P3','P5','P4、','P4..P5'])assert.throws(()=>thought(input),{code:/^QUOTE_/});
 assert.throws(()=>thought('P4','阿白'),{code:'QUOTE_THOUGHT'});
 for(const input of ['P0','P4','P1、P900','P5','P3'])assert.throws(()=>dialogue(input),{code:/^QUOTE_/});
 assert.equal(dialogue('〔Ｐ２〕；[P1]'),'P2、P1');
 assert.equal(dialogue('阿青→阿白：「明天再来。」〔P2〕'),'P2');
 assert.equal(thought('但愿明天是晴天。'),'P4');
 assert.equal(thought('?'),'?');assert.equal(dialogue('旧档文字'),'旧档文字');
 assert.throws(()=>dialogue('阿白：「明天再来。」〔P2〕'),{code:'QUOTE_SPEAKER'});
});
test('diagnostics contain only fixed codes and counters',()=>{
 const data=safeDataInspection({paragraphQuotes:{opened:2,unavailable:1,lastError:'PRIVATE',text:'SECRET'}});
 assert.deepEqual(data.paragraphQuotes,{opened:2,unavailable:1,lastError:null});assert.doesNotMatch(JSON.stringify(data),/PRIVATE|SECRET/);
});
