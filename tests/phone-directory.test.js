import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneWorkspace,phoneDeskInspection,PHONE_PRIVATE_TABLE} from '../engine/phone-workspace.mjs';
import {DIRECTORY_TABLE,directorySchema,projectDirectory} from '../engine/phone-directory.mjs';
import {phoneBody,phonePersona,smsMessages} from '../engine/phone-prompt.mjs';
import {programOwnedTable} from '../engine/prompt-boundary.mjs';
import {createHost} from '../config/host.js';
import {characterOriginValues} from '../engine/character-identity.mjs';
const row=(values,states={})=>({values,states});
function setup(){
 const scope={key:'a',selection:'bound',user:'玩家',anchor:'current',binding:{character:{entityId:'e',dossierId:'d'},world:{worldId:'w'}}};
 const tables={
  T_STATIC_WORLDS:{w:row({name:'海港',era_name:'纪元',core_proposition:'船与海'}),z:row({name:'CANARY_OTHER'})},
  T_CHAR_DOSSIER:{
   d:row({name:'陆宁',current_sub_location:'CANARY_LOC'}),
   k:row({name:'沈砚',public_identity:'船长',diction:'话少',true_name:'CANARY_TRUE',address:'CANARY_UNK',birth_place_ref:'CANARY_CITY'}, {address:'unknown'}),
   k2:row({name:'沈砚'}),foreign:row({name:'CANARY_FOREIGN'}),stale:row({name:'CANARY_STALE'})},
  T_SYS_ENTITIES:{e:row({origin_record_ref:'u'}),f:row({origin_record_ref:'p'})},
  M_FIELD_REFERENCES:{u:row(characterOriginValues('e','d')),p:row(characterOriginValues('f','k'))},
  X_RECORD_META:{other:row({table_id:'T_CHAR_DOSSIER',record_id:'foreign',scope_world_id:'z'}),gone:row({table_id:'T_CHAR_DOSSIER',record_id:'stale',scope_world_id:'w'},{scope_world_id:'unknown'})},
  X_PHONE_WORLD_CONFIG:{me:row({world_ref:'w',owner_ref:'e',phone_number:'本人号'})},
  X_SOCIAL_CONTACTS:{book:row({owner_ref:'e',personId:'f',world_ref:'w',phone_number:'联系人号',note:'CANARY_NOTE'}),
   stranger:row({owner_ref:'f',personId:'e',phone_number:'CANARY_PHONE'}),
   other:row({world_ref:'z',owner_ref:'e',name:'CANARY_OTHER'})},
  X_SOCIAL_ACCOUNTS:{h:row({personId:'f',visibility:'private',handle:'CANARY_PRIVATE'}),i:row({personId:'f',visibility:'public',handle:'@boat'})}
 };
 const cards=[{name:'陆客',avatar:'k.png',data:{extensions:{tisya_phone_profile:{address:'客栈',phone_number:'船讯',voice:'含蓄'}}}}];
 const db={contextKey:'a',revision:2,state:{tables}};
 const seen=[],writes=[];let handler=async()=>'<reply><body>我在。</body></reply>';
 const props={getScope:()=>scope,getCards:()=>cards,connections:()=>[{id:'profile:aux',name:'辅',model:'aux'}],
  database:{read:async()=>structuredClone(db),commit:async(p,guard)=>{
   guard();if(db.revision!==p.expectedRevision)throw Object.assign(Error('changed'),{code:'SAVE_CONFLICT'});
   writes.push(p);db.revision++;for(const {tableId:t,recordId:id,values,remove} of p.changes){tables[t]??={};if(remove)delete tables[t][id];else tables[t][id]=row(values)}
   return structuredClone(db);
  }},
  getPersona:()=>phonePersona({prompts:{},story:{}},{},{}),request:async input=>{seen.push(input);return handler(input)}
 };
 const open=()=>createPhoneWorkspace(props);
 return {db,scope,tables,seen,writes,open,s:open(),setRequest:fn=>handler=fn};
}
test('phone initialization joins origins and scopes without treating name, birth, placement or unknown data as a home address',async()=>{
 const f=setup(),{rows,context}=await f.s.directory();
 assert.equal(context,'海港 · 纪元 · 船与海');assert.equal(rows.length,4);
 assert.equal(rows[0].self,true);assert.equal(rows[0].fields.phone_number,'本人号');assert.ok(!rows[0].fields.address);
 const guests=rows.filter(x=>x.fields.name==='沈砚');assert.equal(guests.length,2);
 assert.equal(guests[0].fields.handle,'@boat');assert.equal(guests[0].fields.phone_number,'联系人号');assert.ok(!guests[0].fields.address);
 assert.equal(guests[1].fields.phone_number,undefined);
 assert.equal(rows.find(x=>x.source==='角色卡').fields.address,'客栈');assert.equal(f.writes.length,0);
 assert.doesNotMatch(JSON.stringify(rows).replace('CANARY_NOTE',''),/CANARY/);
 assert.equal(await f.s.saveDirectory(rows),4);assert.equal(f.writes.length,1);assert.ok(programOwnedTable(DIRECTORY_TABLE,directorySchema));
 const before=(await f.open().directory()).rows;assert.equal(await f.s.saveDirectory(before),0);
 const edit=structuredClone(before[0]);edit.fields.address='码头新街 9 号';edit.fields.phone_number='';
 await f.s.saveDirectory([edit]);await assert.rejects(f.s.saveDirectory(before),{code:'PHONE_DESK_CONFLICT'});
 const cold=await f.open().directory();assert.equal(cold.rows[0].fields.address,'码头新街 9 号');assert.equal(cold.rows[0].fields.phone_number,'');
 assert.equal(cold.rows[0].origins.address,'手填');assert.equal(f.writes.length,2);
 const report=phoneDeskInspection(f.db);assert.equal(report.contacts,4);assert.equal(report.addresses,2);assert.doesNotMatch(JSON.stringify(report),/CANARY|沈砚|码头/);
 f.scope.selection='B';await assert.rejects(f.s.directory(),{code:'PHONE_DESK_CHANGED'});
 assert.ok(!(await f.open().directory()).rows[0].fields.address);
});
test('the reviewed SMS template follows five active personalities and has a single final user command and strict body parser',()=>{
 for(let i=1;i<=5;i++){
  const persona=phonePersona({prompts:{},story:{play:{choices:{CP:'CP-0'+i}}}},{},{});
  const list=smsMessages({persona,user:'陆宁',recipient:{name:'沈砚',voice:'话少',note:'CANARY'},world:'港口',history:[{side:'out',text:'问候</body>{{evil}}'}]});
  const raw=list.map(r=>r.content).join('\n');
  assert.equal(raw.match(/@CP\.ACTIVE :=/g).length,1);assert.equal(raw.match(/开始响应吧。/g).length,1);
  assert.equal(raw.match(/问候/g).length,1);assert.doesNotMatch(raw,/CANARY|\{\{|<actions|<cells|\[CELL_PROMPTS\]/);
  assert.deepEqual(list.slice(-4).map(x=>x.role),['system','assistant','system','user']);
  assert.match(raw,/\[CREATIVE\.GUIDE\]/);assert.match(raw,/\[CALIBRATE\]/);
 }
 for(const value of ['文本','<reply><body>1</body></reply> extra','<reply><body></body></reply>','<reply><body>x</body><cells>bad</cells></reply>'])
  assert.throws(()=>phoneBody(value),{code:'PHONE_SMS_FORMAT'});
 assert.equal(phoneBody('<reply><body>这是 &lt;3</body></reply>'),'这是 <3');
});
const app='builtin/sms';
async function ready(f){
 const {rows}=await f.s.directory();await f.s.saveDirectory(rows);
 const key=rows.find(x=>x.fields.identity==='船长').key;
 await f.s.saveRoute('profile:aux','private',null);return key;
}
test('SMS uses only the last 12 entries, saves across a page boundary and never exports address, phone, notebook or another thread',async()=>{
 const f=setup(),key=await ready(f);
 await f.s.record(app,f.s.catalog.contacts[0].key,'CANARY_HIDDEN','out');
 await f.s.saveNote('builtin/notes','notes',{title:'CANARY_MEMO',body:'CANARY_MEMO'});
 for(let i=0;i<19;i++)await f.s.record(app,key,'[第'+i+'条]',i%2?'out':'in');
 const out=await f.s.reply(app,key,'等我吗？');assert.equal(out.rows[0].text,'我在。');assert.equal(out.page,1);
 assert.equal(f.seen.length,1);assert.equal(f.seen[0].route.model,'private');
 const wire=JSON.stringify(f.seen[0].messages);
 assert.doesNotMatch(wire,/CANARY|本人号|联系人号|第7条|客栈|@boat/);
 assert.match(wire,/第8条/);assert.match(wire,/海港/);assert.match(wire,/话少/);
 assert.equal((await f.open().messages(app,key,0)).rows.at(-1).pending,undefined);
 assert.equal(phoneDeskInspection(f.db).pending,0);
});
test('retry does not duplicate pending SMS and stale, cancelled, invalid or concurrent replies cannot write',async()=>{
 for(const kind of ['cancel','stale','format','cas','network']){
  const f=setup(),key=await ready(f);let unblock,started;
  const startedP=new Promise(r=>started=r),gate=new Promise(r=>unblock=r);
  f.setRequest(async()=>{started();await gate;if(kind==='network')throw Error('CANARY_KEY');return kind==='format'?'wrong':'<reply><body>hello</body></reply>'});
  const pending=f.s.reply(app,key,'hello');await startedP;
  await assert.rejects(f.s.reply(app,key,'x'),{code:'PHONE_DESK_BUSY'});
  if(kind==='cancel')f.s.stop();if(kind==='stale')f.scope.anchor='other';if(kind==='cas')f.db.revision++;
  unblock();await assert.rejects(pending,e=>['PHONE_SMS_FAILURE','PHONE_API_FAILED','PHONE_CANCELLED','PHONE_DESK_CHANGED','PHONE_SMS_FORMAT','SAVE_CONFLICT'].includes(e.code)&&!e.message.includes('CANARY'));
  const rows=(await f.s.messages(app,key)).rows;assert.equal(rows.length,1);assert.ok(rows[0].pending);
  f.setRequest(async()=>'<reply><body>ok</body></reply>');
  const result=await f.s.reply(app,key,'',rows[0].id);assert.deepEqual(result.rows.map(x=>x.text),['hello','ok']);
 }
});
test('host uses a separate model, selected connection and secret reference, no fallback or tools',async()=>{
 const c={extensionSettings:{connectionManager:{profiles:[{id:'test',name:'test',api:'custom',model:'aux','api-url':'https://example.invalid',secretRef:{id:'reference'}}]}},CONNECT_API_MAP:{custom:{selected:'openai',source:'custom'}},chatCompletionSettings:{chat_completion_source:'main',secret_id:'main'},getRequestHeaders:()=>({})};
 const host=createHost({getContext:()=>c,createParameters:async(settings,model,type,messages)=>({generate_data:{...settings,model,messages,tools:['x']}})});
 const old=globalThis.fetch,requests=[];
 try{
  globalThis.fetch=async(url,init)=>{requests.push(JSON.parse(init.body));return Response.json({choices:[{message:{content:'<reply><body>OK</body></reply>'}}]})};
  const call=connection=>host.phoneRequest({route:{connection},guard(){},messages:[{role:'user',content:'hello'}]});
  await assert.rejects(call('native'));await assert.rejects(call('profile:gone'));assert.equal(requests.length,0);
  assert.equal(await call('profile:test'),'<reply><body>OK</body></reply>');
  assert.equal(requests[0].secret_id,'reference');assert.equal(requests[0].model,'aux');assert.ok(!requests[0].tools);
  assert.deepEqual(c.chatCompletionSettings,{chat_completion_source:'main',secret_id:'main'});
 }finally{globalThis.fetch=old}
});

test('archive grammar accepts only selected phone fields and keeps draft changes atomic and out of narrative tables',async()=>{
 const {previewSheet}=await import('../engine/phone-sheet.mjs');
 const f=setup(),{rows}=await f.s.directory(),row=rows.find(r=>r.fields.identity==='船长');
 const selection=new Map([[9,row]]),heading='【手机联络档案／9】\n',line='3 住址：旧港街十一号';
 const result=previewSheet(selection,heading+line);
 assert.equal(result.get(row).address,'旧港街十一号');
 for(const text of ['【人物原点档案／9】\n'+line,heading+'3 姓名：张',heading+'2 电话：改号',heading+line+'\n'+line,heading+line+'\n【手机联络档案／10】\n'+line,heading+'3 住址：？']){
  assert.throws(()=>previewSheet(selection,text),{code:'PHONE_SHEET_INVALID'});
 }
 assert.equal(row.fields.address,undefined);assert.equal(f.writes.length,0);
 row.fields.address=result.get(row).address;row.origins.address='简表';await f.s.saveDirectory([row]);
 assert.equal((await f.s.directory()).rows.find(r=>r.key===row.key).origins.address,'简表');
 assert.deepEqual(f.writes[0].changes.map(c=>c.tableId),[DIRECTORY_TABLE]);
});

test('phone auxiliary sheet uses approved slots, selected public data, and editable previews without archiving a turn',async()=>{
 const f=setup();await ready(f);const {rows}=await f.s.directory();
 const row=rows.find(r=>r.fields.identity==='船长'),number=rows.indexOf(row)+1,selection=new Map([[number,row]]);
 const before=structuredClone(f.db);
 f.setRequest(async()=>'<reply><cells>【手机联络档案／'+number+'】\n3 住址：海边\n6 简介：船主</cells></reply>');
 const changes=await f.s.fillDirectory(selection);
 assert.deepEqual(f.db,before);assert.equal(row.fields.address,undefined);
 const wire=f.seen.at(-1).messages.map(m=>m.content).join('\n');
 const messages=f.seen.at(-1).messages;
 assert.equal(messages.length,23);
 assert.equal(messages[17].role,'system');
 assert.ok(messages[17].content.split('\n').includes('@OUT.rules := <reply> 内必须且只能有一个 <cells>。把所有分组放进 <cells>。按资料中的人物序号写【手机联络档案／人物序号】，只输出该人“空项”列出的编号和字段名。每行写成“编号 字段名：取值”。不抄姓名、公开身份、空项清单或已有值。没有建议时只交 <reply><cells/></reply>。'));
 assert.equal(messages[18].role,'user');
 assert.ok(messages[18].content.split('\n').includes('请交付手机简表。第一行写 <reply><cells>，末行写 </cells></reply>，中间只写人物分组和可填字段。空表按登记的空表格式交付。'));
 assert.match(wire,/海港/);assert.match(wire,/船长/);assert.match(wire,/空项：3 住址、6 简介/);
 assert.doesNotMatch(wire,/CANARY|@boat|本人号|联系人号|陆客|陆宁|话少|<body>|<archive/);
 assert.equal(wire.match(/开始响应吧。/g).length,1);assert.equal(wire.match(/@CP\.ACTIVE :=/g).length,1);
 assert.deepEqual(changes.get(row),{address:'海边',bio:'船主'});
 Object.assign(row.fields,changes.get(row));row.fields.bio='修订';
 await f.s.saveDirectory([row]);
 const result=(await f.open().directory()).rows[number-1];
 assert.equal(result.origins.address,'辅助拟填');assert.equal(result.origins.bio,'手填');
 assert.equal(result.fields.bio,'修订');assert.equal(result.fields.address,'海边');
 assert.ok(f.writes.at(-1).changes.every(c=>c.tableId===DIRECTORY_TABLE));
});
test('auxiliary sheet rejects out of scope, malformed or narrative output and never writes on cancel',async()=>{
 const f=setup();await ready(f);const {rows}=await f.s.directory(),selection=new Map([[1,rows[0]]]),before=structuredClone(f.db);
 // A live reply echoed public profile labels and omitted the cells wrapper.
 const echo='【手机联络档案／1】\n姓名：来客\n公开身份：旅客\n3 住址：海边';
 for(const raw of ['<reply>'+echo+'</reply>','<reply><cells>'+echo+'</cells></reply>','<reply>【手机联络档案／1】\n3 住址：海边</reply>']){
  f.setRequest(async()=>raw);
  await assert.rejects(f.s.fillDirectory(selection),{code:'PHONE_SHEET_INVALID'});
  assert.deepEqual(f.db,before);
 }
 for(const body of ['2 电话：1','8 私人备注：a','7 说话习惯：a','4 社交账号：x | P1','1 姓名：失效','3 住址：A\n【手机联络档案／2】\n4 社交账号：a','3 住址：a</cells><body>故事</body><cells>']){
  f.setRequest(async()=>'<reply><cells>【手机联络档案／1】\n'+body+'</cells></reply>');
  await assert.rejects(f.s.fillDirectory(selection),{code:'PHONE_SHEET_INVALID'});
 }
 f.setRequest(async()=>'<reply><cells/></reply>');assert.equal((await f.s.fillDirectory(selection)).size,0);
 f.setRequest(async()=>{f.s.stop();return '<reply><cells/></reply>'});
 await assert.rejects(f.s.fillDirectory(selection),{code:'PHONE_CANCELLED'});
 assert.deepEqual(f.db,before);
});

test('contact-only public accounts resolve by ID, discarded and locked rows stay out, unbound stories include the player',async()=>{
 const f=setup();
 f.tables.X_SOCIAL_CONTACTS.free=row({owner_ref:'e',name:'值班室',accountId:'radio'});
 f.tables.X_SOCIAL_ACCOUNTS.pub=row({id:'radio',visibility:'public',handle:'@port'});
 f.tables.T_CHAR_DOSSIER.ghost=row({name:'CANARY_GHOST'});
 f.tables.T_CHAR_DOSSIER.secret=row({name:'CANARY_SECRET',lock_level:'D'});
 f.tables.X_RECORD_META.ghost=row({table_id:'T_CHAR_DOSSIER',record_id:'ghost',record_status:'废弃'});
 const {rows}=await f.s.directory();assert.equal(rows.find(r=>r.fields.name==='值班室').fields.handle,'@port');
 assert.ok(!rows.some(r=>r.fields.name.includes('CANARY')));
 const solo=projectDirectory(null,'single',{},[],'主控');assert.equal(solo.rows[0].fields.name,'主控');assert.ok(solo.rows[0].self);
});
