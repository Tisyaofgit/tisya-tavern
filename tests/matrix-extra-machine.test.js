import test from 'node:test';
import assert from 'node:assert/strict';
import {envelope,parseReply,acceptReply} from '../engine/reply.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {runReplyDisplay} from '../reply-protocol.js';
import {configureTags,isMatrixReply} from '../engine/tags.mjs';
import {baseline} from '../engine/config.mjs';

const marker='<StatusPlaceHolderImpl/>';
const operations=[{op:'replace',path:'/count',value:0},{op:'replace',path:'/enabled',value:false},{op:'add',path:'/note',value:'literal </vars> <cells/> <StatusPlaceHolderImpl/> & </JSONPatch>'}];
const update='<UpdateVariable><Analysis>PRIVATE_UPDATE_NOTE</Analysis><JSONPatch>'+JSON.stringify(operations)+'</JSONPatch></UpdateVariable>';
const source=extra=>'<reply><task/><anchor phase="before"/><title>登记|午后|驿站|验证</title><body>1 登记人核对了物品。</body><anchor phase="after"/><extra>'+extra+'</extra><archive/><actions>观察|查看登记册。|核对。</actions></reply>';
const rule={id:'native',name:'原卡状态栏',enabled:true,placements:['char'],timing:'display',findRegex:'<StatusPlaceHolderImpl\\s*/>',replaceString:'<section>原卡状态面板</section>',trimStrings:[],substitution:'none'};
const render=raw=>runReplyDisplay({source:raw,groups:[{id:'native',entries:[rule]}]});

test('extra groups machine children without exposing them or changing the saved source',()=>{
 const raw=source(marker+'<cells/><vars>'+update+'</vars>'),before=raw;
 const e=envelope(raw),p=parseReply(raw,'grouped'),display=render(raw);
 assert.equal(e.blocks.vars,update);assert.equal(p.native_vars,update);assert.equal(p.cells_format,'form');assert.equal(p.reply_raw,raw);
 assert.equal(display.rules[0].matches,1);assert.match(display.extra,/原卡状态面板/);assert.doesNotMatch(display.extra,/PRIVATE_UPDATE_NOTE|JSONPatch|UpdateVariable|cells|literal/);assert.equal(raw,before);
});
test('the reported marker-before-update layout recovers its original native panel once',()=>{
 const raw=source('').replace('<archive/>','<cells/><vars><combat_driver>无</combat_driver>'+marker+update+'</vars><archive/>');
 const original=parseReply(raw,'reported').native_vars,display=render(raw);
 assert.equal(display.rules[0].matches,1);assert.match(display.extra,/原卡状态面板/);assert.equal(display.extraPanels.filter(p=>p.ruleName==='原卡状态栏').length,1);
 assert.doesNotMatch(display.extra,/PRIVATE_UPDATE_NOTE|UpdateVariable|JSONPatch|literal/);assert.equal(parseReply(raw,'reported').native_vars,original);
});
test('grouped cells settle once through the existing form writer and display never settles again',()=>{
 const e=new Runtime();e.registerTable('PEOPLE',[{key:'name',label:'姓名',type:'TEXT',required:true},{key:'count',label:'数量',type:'NUMBER'},{key:'enabled',label:'启用',type:'BOOLEAN'}],'人物');
 const raw=source(marker+'<cells>【人物／1】\n1 姓名：阿青 | P1\n2 数量：0 | P1\n3 启用：否 | P1</cells><vars>'+update+'</vars>');
 const result=acceptReply(e,raw,'one-write');assert.equal(result.result.operations[0].status,'COMMITTED');
 assert.deepEqual(Object.values(e.rows('PEOPLE')).map(r=>({name:r.values.name,count:r.values.count,enabled:r.values.enabled})),[{name:'阿青',count:0,enabled:false}]);
 const saved=structuredClone(e.data);render(raw);render(raw);assert.equal(acceptReply(e,raw,'one-write').status,'REPLAY');assert.deepEqual(e.data,saved);
});
test('duplicate placements and hidden machine nesting fail instead of merging or rendering commands',()=>{
 for(const raw of [source('<cells/><cells/><vars/>'),source('<cells/><vars/>').replace('<archive/>','<vars/><archive/>'),source('<panel><vars>'+update+'</vars></panel>'),source('<cells/><vars>'+update+update+marker+'</vars>')])assert.throws(()=>render(raw));
});
test('custom protocol names apply to machine children inside extra without changing native JSON literals',()=>{
 configureTags({reply:'scene.',extra:'attachments',cells:'ledger.',vars:'updates'});
 try{const raw=source(marker+'<cells/><vars>'+update+'</vars>').replace('<reply>','<scene.>').replace('</reply>','</scene.>').replace('<extra>','<attachments>').replace('</extra>','</attachments>').replace('<cells/>','<ledger./>').replace('<vars>','<updates>').replace(/<\/vars>(?=<\/attachments>)/,'</updates>');
  assert.equal(envelope(raw).blocks.vars,update);assert.equal(render(raw).rules[0].matches,1);
 }finally{configureTags();}
});
test('the shipped Matrix skeleton nests the unique cells and vars blocks inside extra',()=>{
 const registry=baseline.prompts.find(p=>p.identifier==='tisya_registry').content;
 const start=registry.indexOf('\n<extra>'),end=registry.indexOf('\n</extra>',start),cells=registry.indexOf('\n<cells>',start),vars=registry.indexOf('\n<vars>',start);
 assert(start>=0&&cells>start&&vars>cells&&end>vars);assert.doesNotMatch(baseline.prompts.find(p=>p.identifier==='tisya_task_start').content,/otherwise emit `<extra\/>`/);
 assert.doesNotMatch(registry,/空机器区块在原位置使用对应自闭合标签/);assert(!registry.includes('format="form"'));
 assert.doesNotMatch(registry,/无变化输出<cells\/>|否则输出<vars\/>|无新增输出<archive\/>/);const guide=baseline.prompts.find(p=>p.identifier==='tisya_creative_guide').content;assert.doesNotMatch(guide,/无提案|format="form"/);
});

test('grouped raw JSON owns its quoted closing tags and retains all original payload bytes',()=>{
 const literals=['literal </extra>','literal </vars>','literal <not-tag>','literal <cells/> <vars/> <StatusPlaceHolderImpl/>','literal <UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>','literal <![CDATA[</extra>]]> & &quot;','literal &quot; </vars> </extra> <cells/>'];
 for(const value of literals){
  const payload=JSON.stringify({protocol:'mvu-json-patch',operations:[{op:'replace',path:'/note',value}],zero:0,enabled:false,empty:''}),raw=source(marker+'<cells/><vars>'+payload+'</vars>');
  const parsed=parseReply(raw,'quoted'),display=render(raw);
  assert.equal(parsed.native_vars,payload);assert.equal(parsed.reply_raw,raw);assert.equal(display.rules[0].matches,1);assert.doesNotMatch(display.extra,/literal|mvu-json-patch|operations/);
 }
});

test('mixed-case grouped machine wrappers are private and remain available to the existing form writer',()=>{
 for(const [cells,vars]of [['CELLS','VARS'],['Cells','Vars']]){
  const payload=JSON.stringify({note:'PRIVATE_GROUPED_JSON',zero:0,enabled:false});
  const raw=source(marker+'<'+cells+'>【人物／1】\n1 姓名：阿青 | P1\n2 数量：0 | P1\n3 启用：否 | P1</'+cells.toLowerCase()+'><'+vars+'>'+payload+'</'+vars.toLowerCase()+'>');
  const p=parseReply(raw,'case');assert.equal(p.native_vars,payload);assert.equal(p.cells_format,'form');assert.match(p.cells_raw,/姓名：阿青/);
  const display=render(raw);assert.equal(display.rules[0].matches,1);assert.doesNotMatch(display.extra,/PRIVATE_GROUPED_JSON|姓名|CELLS|Cells|VARS|Vars/);
  const e=new Runtime();e.registerTable('PEOPLE',[{key:'name',label:'姓名',type:'TEXT',required:true},{key:'count',label:'数量',type:'NUMBER'},{key:'enabled',label:'启用',type:'BOOLEAN'}],'人物');
  assert.equal(acceptReply(e,raw,'case').result.operations[0].status,'COMMITTED');assert.deepEqual(Object.values(e.rows('PEOPLE')).map(r=>({name:r.values.name,count:r.values.count,enabled:r.values.enabled})),[{name:'阿青',count:0,enabled:false}]);
 }
});

test('historical explicit form attributes remain readable without restoring them in new output',()=>{
 const raw=source('<cells format="form">【人物／1】\n1 姓名：阿青 | P1</cells><vars/>'),e=new Runtime();e.registerTable('PEOPLE',[{key:'name',label:'姓名',type:'TEXT',required:true}],'人物');
 const parsed=parseReply(raw,'historical-explicit-form');assert.equal(parsed.cells_format,'form');assert.equal(parsed.reply_raw,raw);assert.equal(acceptReply(e,raw,'historical-explicit-form').result.operations[0].status,'COMMITTED');
 const wrapped=source('<cells format="form"><cells/></cells><vars/>'),normalized=envelope(wrapped);assert.equal(normalized.emptyWrappers,1);assert.equal(parseReply(wrapped,'historical-empty-form').reply_raw,wrapped);
});

test('strictly empty repeated machine wrappers normalize with source integrity and a fixed diagnostic count',()=>{
 const raw=source('<cells>\n<cells/>\n</cells><vars>\n<vars/>\n</vars>').replace('<archive/>','<archive><archive/></archive><proposals><proposals/></proposals>');
 const e=envelope(raw),p=parseReply(raw,'empty-wrappers');assert.equal(e.emptyWrappers,4);assert.equal(p.reply_raw,raw);assert.equal(p.cells_raw,'');assert.equal(p.native_vars,'');assert.equal(p.archive_raw,'');assert.equal(p.proposals_raw,'');assert.equal(p.cells_format,'form');assert.equal(p.archive_format,'form');assert.equal(p.proposals_format,'form');
 const warning=p.warnings.find(w=>w.code==='REPLY_EMPTY_WRAPPER_NORMALIZED');assert.equal(warning?.count,4);assert.doesNotMatch(JSON.stringify(warning),/登记|阿青|reply_raw/);assert.match(render(raw).body,/登记人核对了物品/);
 const runtime=new Runtime();runtime.registerTable('PEOPLE',[{key:'name',label:'姓名',type:'TEXT'}],'人物');const accepted=acceptReply(runtime,raw,'empty-wrappers');assert.equal(accepted.status,'COMMITTED');assert.equal(accepted.result.warnings.find(w=>w.code==='REPLY_EMPTY_WRAPPER_NORMALIZED')?.count,4);assert.equal(Object.keys(runtime.rows('PEOPLE')).length,0);
 const literal=source('<cells/><vars/>').replace('登记人核对了物品。','字面示例：<cells><cells/></cells>');assert.equal(envelope(literal).emptyWrappers,0);assert.match(parseReply(literal,'literal-empty-example').body_raw,/字面示例：<cells><cells\/><\/cells>/);
 assert.throws(()=>envelope(source('<cells><cells>hidden</cells></cells><vars/>')),{code:'REPLY_MACHINE_NESTING'});
});

test('machine nesting and duplicate case variants fail before cells can be accepted',()=>{
 const nesting=[
  source('<cells/><vars><cells>hidden form</cells>'+update+'</vars>'),
  source('<cells><vars>'+update+'</vars></cells><vars/>'),
  source('<cells/><vars><vars>'+update+'</vars></vars>'),
  source('<panel><VARS>'+update+'</VARS></panel>'),
  source('').replace('<archive/>','<cells><vars/></cells><vars/><archive/>'),
 ];
 for(const raw of nesting)assert.throws(()=>envelope(raw),{code:'REPLY_MACHINE_NESTING'});
 for(const raw of [source('<CELLS/><cells/><vars/>'),source('<cells/><vars/><VARS/>'),source('<cells/><VARS/>').replace('<archive/>','<vars/><archive/>')])assert.throws(()=>envelope(raw),{code:'REPLY_DUPLICATE_BLOCK'});
});

test('custom aliases keep Unicode attachments and quoted JSON separate at known slot boundaries',()=>{
 configureTags({reply:'scene.',extra:'attachments',cells:'ledger.',vars:'updates'});
 try{
  const payload=JSON.stringify({note:'PRIVATE_ALIAS_JSON </attachments> </UPDATES> <LEDGER./>',zero:0,enabled:false});
  const raw='<scene.><anchor phase="before"/><body>1 登记员核对记录。</body><anchor phase="after"/><attachments><状态栏>公开状态</状态栏>'+marker+'<LEDGER. /><UPDATES>'+payload+'</updates></attachments></scene.>';
  const p=parseReply(raw,'alias');assert.equal(p.native_vars,payload);assert.equal(p.cells_format,'form');assert.equal(p.reply_raw,raw);
  const display=render(raw);assert.match(display.extra,/公开状态/);assert.equal(display.rules[0].matches,1);assert.doesNotMatch(display.extra,/PRIVATE_ALIAS_JSON|zero|enabled|UPDATES|LEDGER/);
  const legacy='<scene.><anchor phase="before"/><body>1 登记员核对记录。</body><anchor phase="after"/><attachments><状态栏>公开状态</状态栏>'+marker+'</attachments><LEDGER./><UPDATES>'+payload+'</updates></scene.>';
  assert.equal(parseReply(legacy,'legacy-alias').native_vars,payload);assert.match(render(legacy).extra,/公开状态/);
  assert.throws(()=>envelope(raw.replace('</updates>','</vars>')),{code:'REPLY_BLOCK'});
 }finally{configureTags();}
});

test('aliases may use another canonical machine name without swapping normalized outer slots',()=>{
 configureTags({reply:'scene.',extra:'attachments',cells:'ledger.',vars:'cells'});
 try{
  const payload=JSON.stringify({note:'PRIVATE_COLLISION </extra> <vars/>'});
  const raw='<scene.><anchor phase="before"/><body>1 登记员核对记录。</body><anchor phase="after"/><attachments>'+marker+'<ledger. /><cells>'+payload+'</cells></attachments></scene.>';
  const p=parseReply(raw,'alias-collision');assert.equal(p.native_vars,payload);assert.equal(p.cells_format,'form');assert.equal(p.cells_raw,'');assert.doesNotMatch(render(raw).extra,/PRIVATE_COLLISION|vars/);
 }finally{configureTags();}
});

test('a sparse grouped cells alias selects Matrix without exposing the whole source as prose',()=>{
 configureTags({reply:'scene',extra:'attachments',cells:'ledger',vars:'updates'});
 try{
  const raw='<scene><body>1 中性正文。</body><attachments><ledger/><updates>{"note":"PRIVATE_SPARSE_ALIAS"}</updates></attachments></scene>';
  assert.equal(isMatrixReply(raw),true);const display=render(raw);assert.match(display.body,/中性正文/);assert.doesNotMatch(display.body+display.extra,/PRIVATE_SPARSE_ALIAS|updates|ledger/);
  const quoted='<scene><body>1 中性正文。</body><attachments/><updates>{"note":"literal <ledger/>"}</updates></scene>';
  assert.equal(isMatrixReply(quoted),false);
 }finally{configureTags();}
});

test('repeated native update blocks fail even when their display marker is already outside vars',()=>{
 for(const raw of [source(marker+'<cells/><vars>'+update+update+'</vars>'),source(marker).replace('<archive/>','<cells/><vars>'+update+update+'</vars><archive/>')])assert.throws(()=>render(raw),{code:'TISYA_NATIVE_MVU_FORMAT'});
 const value='<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>',single='<UpdateVariable><JSONPatch>'+JSON.stringify([{op:'replace',path:'/note',value}])+'</JSONPatch></UpdateVariable>';
 assert.equal(parseReply(source(marker+'<cells/><vars>'+single+'</vars>'),'quoted-update').native_vars,single);
 const opaque='<StateChange><set path="note">unknown native format</set></StateChange>';
 const raw=source(marker+'<cells/><vars><![CDATA['+opaque+']]></vars>');assert.equal(parseReply(raw,'opaque').native_vars,'<![CDATA['+opaque+']]>');assert.doesNotMatch(render(raw).extra,/StateChange|unknown native/);
 const fields='<StateChange><cells>native field</cells><vars>native nested field</vars></StateChange>',nested=source(marker+'<cells/><vars>'+fields+'</vars>');
 assert.equal(parseReply(nested,'opaque-fields').native_vars,fields);assert.equal(parseReply(nested,'opaque-fields').cells_raw,'');assert.doesNotMatch(render(nested).extra,/native field|native nested field/);
});

test('a missing extra end immediately after the complete machine pair is projected once',()=>{
 const raw=source('<theater title="小记">庭前落雨。</theater>'+marker+'<cells>【地点底档／1】\n3：庭院</cells><vars>'+update+'</vars>').replace('</extra><archive/>','<archive/>');
 const p=parseReply(raw,'missing-close'),display=render(raw);
 assert.equal(p.reply_raw,raw);assert.equal(p.native_vars,update);
 assert.equal(p.cells_raw,'【地点底档／1】\n3：庭院');
 assert.deepEqual(p.warnings.filter(w=>w.code==='REPLY_EXTRA_BOUNDARY_NORMALIZED').map(w=>w.count),[1]);
 assert.equal(display.rules[0].matches,1);
 assert.doesNotMatch(display.extra,/PRIVATE_UPDATE_NOTE|JSONPatch|地点底档/);
 assert.match(envelope(raw).blocks.extra,/庭前落雨/);
 for(const gap of ['<cells/>','<vars/>','<vars/><cells/>','<cells/><vars/>额外文本','<cells/><vars><JSONPatch>']){
  assert.throws(()=>envelope(source(gap).replace('</extra><archive/>','<archive/>')));
 }
});

test('only an intact native update adjacent to the extra close can end an unclosed vars',()=>{
 const raw=source('<cells/><vars>'+marker+update),p=parseReply(raw,'native-close');
 assert.equal(p.reply_raw,raw);assert(p.native_vars.includes(update));
 assert.equal(p.warnings.filter(w=>w.code==='REPLY_VARS_BOUNDARY_NORMALIZED').length,1);
 assert.equal(render(raw).rules[0].matches,1);
 assert.doesNotMatch(render(raw).extra,/PRIVATE_UPDATE_NOTE|JSONPatch/);
 for(const bad of ['[]',update+'未闭合',update+update,update.slice(0,-17)])assert.throws(()=>envelope(source('<cells/><vars>'+bad)));
});

test('a single native track after the root survives grouped review and never becomes story or machine material',async()=>{
 const {reviewBlocks}=await import('../engine/turn-review.mjs');
 for(const track of ['PRIVATE_ID-1','曲名PRIVATE_ID.mp3'])for(const status of ['',marker]){
  const tail='\n<audio>'+track+'</audio>\n'+status;
  const raw=source('<theater title="幕间">一盏灯。</theater><cells/><vars>'+update+'</vars>')+tail;
  const p=parseReply(raw,'track'),view=render(raw);
  assert.equal(p.reply_raw,raw);assert.equal(p.native_vars,update);
  assert.equal(p.warnings.filter(w=>w.code==='REPLY_NATIVE_AUDIO_TAIL').length,1);
  assert.doesNotMatch(JSON.stringify(p.warnings)+view.body+view.extra,/PRIVATE_ID/);
  assert.equal(view.extraPanels.filter(r=>r.tag==='theater').length,1);
  if(status)assert.match(view.extra,/原卡状态面板/);
  const edited=reviewBlocks(raw,{cells:'修改'});assert.equal(edited.cells,'修改');assert.ok(edited.reply.endsWith(tail));
  assert.equal(reviewBlocks(source('').replace('<archive/>','')+tail,{archive:'补充'}).archive,'补充');
 }
});
test('native track suffix keeps root boundaries and rejects active markup, URLs, duplicates and unknown tails',()=>{
 const raw=source('<cells/><vars/>'),tag='<audio>track</audio>';
 for(const tail of ['other',tag+tag,'<audio src="x"/>','<audio>https://test.invalid</audio>','<audio><cells/></audio>',tag+raw,tag+'extra',tag+marker+marker,'<audio></audio>','<audio>'+('a'.repeat(129))+'</audio>'])assert.throws(()=>envelope(raw+tail));
 configureTags({reply:'scene.'});
 try{assert.equal(parseReply(raw.replaceAll('reply','scene.')+tag,'id').body_raw,envelope(raw).blocks.body);}finally{configureTags();}
});

test('short Chinese action type is literal inside a pipe row only',()=>{
 const action='观察|<常规>查看登记册。|核对。';
 const s=source('').replace('观察|查看登记册。|核对。',action);
 assert.equal(parseReply(s,'m').actions,action);
 assert.throws(()=>parseReply(s.replace('1 登记人','1 |<常规>登记人|'),'m'));
 assert.throws(()=>parseReply(s.replace('<常规>','<常规 任意>'),'m'));
});

test('a misplaced reply block cannot silently settle as an empty archive or swallow a letter',()=>{
 const delivery='【信件：甲|乙】\n新信已到。';
 for(const misplaced of ['<archive>【e】\n20：已经发生 | P1</archive>','<actions>一句</actions>','<proposals/>','<ARCHIVE/>','<Actions/>',update]){
  const malformed=source(delivery+'<cells/><vars/>'+misplaced).replace('</extra><archive/>','</extra>');
  assert.throws(()=>envelope(malformed),{code:'REPLY_MACHINE_NESTING'});
 }
 const legal=source(delivery+'<panel><archive>卡内标记</archive></panel><cells/><vars>'+update+'</vars>');
 assert.equal(envelope(legal).blocks.vars,update);
 assert.match(envelope(legal).blocks.extra,/新信已到/);
 configureTags({archive:'records'});
 try{
  assert.throws(()=>envelope(source('<cells/><vars/><Records>误放</Records>').replace('<archive/>','<records/>')),{code:'REPLY_MACHINE_NESTING'});
 }finally{configureTags();}
});

test('the handset stays private in the original extra and is never repeated as a reader panel',()=>{
 const packet='<handset><sms>CANARY私聊</sms><memo>CANARY纪要</memo><item n="1">附页</item></handset>';
 const raw=source('<forum>公开前</forum>'+packet+'<theater>公开后</theater>');
 const view=render(raw);
 assert.deepEqual(view.extraPanels.map(p=>p.tag),['forum','theater']);
 assert.doesNotMatch(JSON.stringify(view),/CANARY|handset|附页/);
 assert.ok(envelope(raw).blocks.extra.includes(packet));
});
