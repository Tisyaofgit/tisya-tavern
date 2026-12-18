import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState,materials} from '../engine/materials.mjs';
import {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges} from '../tables/foundation/engine.js';
import {fixture} from './fixtures/turn-review-host.js';
import {parseQuantityNumber,parseQuantityShorthand} from '../tables/foundation/quantity-input.js';
const fresh=()=>new Runtime(initializeState(catalog));
const context=(e,operationId='units')=>prepareMatrixSheets({state:e.data},{operationId,task:'main',mode:'revise'});
function form(e,id,values,n=1){const t=context(e).catalog.templates.find(t=>t.id===id);return '【'+t.label+'／'+n+'】\n'+Object.entries(values).map(([k,v])=>t.fields.find(f=>f.key===k).row+'：'+v+' | P1').join('\n');}
function compile(e,text,operationId){const a=acceptMatrixSheets(context(e,operationId),{state:e.data},{blocks:{cells:text}}),copy=new Runtime(e.data);applyMatrixChanges(copy,a.proposal.matrix.changes);return {a,copy};}
const age=(e,unit='岁',n=1)=>form(e,'T_CHAR_DOSSIER',{name:'旅人'+n,age_raw:'数值：18；单位：'+unit},n);
const reply=cells=>'<reply><body>1 旅人十八岁，在门口等了两小时。</body><cells>'+cells+'</cells><archive/></reply>';
test('common age, time, length and aliases register without a world; preview is read only',()=>{
 const e=fresh(),before=structuredClone(e.data),text=age(e)+'\n'+form(e,'T_DYN_SCENE_SPACE',{name:'等待',turn_elapsed:'2小时'})+'\n'+form(e,'M_UNITS',{label:'尺寸专用',dimension:'length'})+'\n'+form(e,'T_DYN_SCENE_PARTICIPANTS',{distance_to_target:'3米'});
 const {a,copy}=compile(e,text);assert.deepEqual(e.data,before);const units=Object.values(copy.rows('M_UNITS')).map(r=>r.values);for(const name of ['岁','小时','米']){const u=units.find(u=>u.label===name);assert(u);assert.equal(u.scope_world_id,'GLOBAL');assert.equal(u.calendar_ref,undefined);}
 assert.equal(Object.keys(copy.rows('M_UNIT_RATIOS')).length,0);assert.equal(Object.values(copy.rows('M_QUANTITIES'))[0].values.value,18);assert.equal(a.generatedIdentities.filter(c=>c.tableId==='M_UNITS').length,3);
 const next=compile(copy,form(copy,'T_DYN_SCENE_PARTICIPANTS',{distance_to_target:'4公尺'}),'later').copy;assert.equal(Object.values(next.rows('M_UNITS')).filter(r=>r.values.dimension==='length').length,2);
});
test('short quantities support common and explicitly defined custom units in either order',()=>{
 const e=fresh(),cells=form(e,'T_CHAR_DOSSIER',{name:'旅人',age_raw:'18岁'})+'\n'+form(e,'T_DYN_SCENE_SPACE',{name:'等待',turn_elapsed:'3灵息'})+'\n'+form(e,'M_UNITS',{label:'灵息',dimension:'custom',custom_dimension:'灵力计量',narrative:'以一次灵力吐纳计量'});
 const {copy}=compile(e,cells),q=Object.values(copy.rows('M_QUANTITIES')).map(r=>r.values);assert.equal(q[0].value,18);assert.equal(copy.rows('M_UNITS')[q[1].unit_ref].values.label,'灵息');assert.equal(copy.rows('M_UNITS')[q[1].unit_ref].values.scope_world_id,'GLOBAL');assert.equal(Object.keys(copy.rows('M_UNIT_RATIOS')).length,0);
});
test('explicit definitions take priority; unknown bare names give actionable registration error',()=>{
 const e=fresh(),text=age(e,'米')+'\n'+form(e,'M_UNITS',{label:'米',dimension:'custom',custom_dimension:'此世界的筹码'}),{copy}=compile(e,text);assert.equal(Object.values(copy.rows('M_UNITS'))[0].values.dimension,'custom');assert.throws(()=>compile(e,age(e,'灵息')),/自定义单位.*【un】/);assert.equal(Object.keys(e.rows('M_UNITS')).length,0);
});
test('global marker is allowed only on declared global references; ambiguous units stay rejected',()=>{
 const e=fresh();compile(e,form(e,'M_UNITS',{label:'筹码',dimension:'count',scope_world_id:'GLOBAL'}));assert.throws(()=>compile(e,form(e,'M_UNITS',{label:'月',dimension:'time',calendar_ref:'GLOBAL'})),/引用|关联|GLOBAL/);
 for(const id of ['u1','u2'])e.newRecord('M_UNITS',{label:'岁',dimension:'time',scope_world_id:'GLOBAL'},id);assert.throws(()=>compile(e,age(e)),/重名/);
});
test('same scoped aliases reuse definitions and another world does not consume hidden units',()=>{
 const e=fresh();for(const id of ['w1','w2'])e.newRecord('T_STATIC_WORLDS',{name:id},id);e.data.runtime.scope.world_ref='w1';const one=compile(e,age(e,'m')).copy;one.data.runtime.scope.world_ref='w2';const two=compile(one,age(one,'公尺'),'w2').copy;assert.deepEqual(new Set(Object.values(two.rows('M_UNITS')).map(r=>r.values.scope_world_id)),new Set(['w1','w2']));
});
test('main model materials expose unit registration fields and no synthetic units are seeded on read',()=>{
 const e=fresh(),before=structuredClone(e.data),c=context(e);assert.match(c.form,/自定义单位/);assert(c.formSections.some(s=>s.tableId==='M_UNITS'));const text=JSON.stringify(materials(e));assert.match(text,/【un】/);assert.equal(Object.keys(e.rows('M_UNITS')).length,0);assert.deepEqual(e.data.tables.M_UNITS,before.tables.M_UNITS);
});
test('production review saves generated and model-defined units atomically; reload and reroll retain one definition',async()=>{
 const f=await fixture(),e=new Runtime((await f.snapshot()).state),cells=age(e)+'\n'+form(e,'T_DYN_SCENE_SPACE',{name:'等待',turn_elapsed:'2小时'});f.ctx.chat.push({mes:reply(cells)});await f.host.sync();assert.equal(Object.keys((await f.snapshot()).state.tables.M_UNITS).length,0);await f.host.confirmTurn(await f.draft());let state=(await f.snapshot()).state;assert.equal(Object.keys(state.tables.M_UNITS).length,2);assert.equal(Object.values(state.tables.M_UNITS)[0].metadata.label.source_pointer.paragraph_reference,'P1');
 await f.host.sync();assert.equal(Object.keys((await f.snapshot()).state.tables.M_UNITS).length,2);f.ctx.chat[0].mes=reply(age(e,'灵息')+'\n'+form(e,'M_UNITS',{label:'灵息',dimension:'custom',custom_dimension:'生命计数'}));await f.host.sync();await f.host.confirmTurn(await f.draft());state=(await f.snapshot()).state;assert.deepEqual(Object.values(state.tables.M_UNITS).map(r=>r.values.label),['灵息']);
});
test('an explicit world unit overrides its global namesake without changing either definition',()=>{
 const e=fresh();e.newRecord('T_STATIC_WORLDS',{name:'雾城'},'w');e.data.runtime.scope.world_ref='w';e.newRecord('M_UNITS',{label:'岁',dimension:'time',scope_world_id:'GLOBAL'},'global');e.newRecord('M_UNITS',{label:'岁',dimension:'time',scope_world_id:'w',narrative:'按雾城历法记龄'},'local');const {copy}=compile(e,age(e));assert.equal(Object.values(copy.rows('M_QUANTITIES'))[0].values.unit_ref,'local');assert.equal(Object.keys(copy.rows('M_UNITS')).length,2);
});
test('same-batch alias honors an explicitly named world definition, even when it follows the quantity',()=>{
 const e=fresh();e.newRecord('T_STATIC_WORLDS',{name:'雾城'},'w');e.data.runtime.scope.world_ref='w';const {copy}=compile(e,form(e,'T_DYN_SCENE_PARTICIPANTS',{distance_to_target:'3m'})+'\n'+form(e,'M_UNITS',{scope_world_id:'雾城',label:'米',dimension:'length',narrative:'本世界米制'}));assert.equal(Object.keys(copy.rows('M_UNITS')).length,1);assert.equal(Object.values(copy.rows('M_UNITS'))[0].values.narrative,'本世界米制');
});
test('incomplete model registration rejects atomically, original draft can then be corrected',async()=>{
 const f=await fixture(),e=new Runtime((await f.snapshot()).state),bad=age(e,'灵息')+'\n'+form(e,'M_UNITS',{label:'灵息'});f.ctx.chat.push({mes:reply(bad)});await f.host.sync();await assert.rejects(f.host.confirmTurn(await f.draft()),/必填/);assert.equal(Object.keys((await f.snapshot()).state.tables.M_UNITS).length,0);f.ctx.chat[0].mes=reply(age(e,'灵息')+'\n'+form(e,'M_UNITS',{label:'灵息',dimension:'time'}));await f.host.sync();await f.host.confirmTurn(await f.draft());assert.equal(Object.keys((await f.snapshot()).state.tables.M_UNITS).length,1);
});
test('v1 unit forms are rejected before writes',async()=>{const {acceptReply}=await import('../engine/reply.mjs');const e=fresh();assert.throws(()=>acceptReply(e,reply(form(e,'T_DYN_SCENE_SPACE',{name:'等待',turn_elapsed:'3分钟'})),'old',1,'main',{formOwnershipVersion:'tisya.reply-form-ownership/1'}),{code:'REPLY_FORM_VERSION'});assert.equal(Object.keys(e.rows('M_UNITS')).length,0);});
test('every common-unit alias registers through canonical quantity forms without duplicate definitions or conversions',async()=>{
 const {COMMON_UNITS}=await import('../tables/foundation/common-units.js'),e=fresh();e.registerTable('UNIT_MEASURE',[{key:'name',label:'样本名称',type:'TEXT'},{key:'amount',label:'数量',type:'CHILD_REF',ref:'M_QUANTITIES'}],'单位样本');
 const c=context(e),t=c.catalog.templates.find(t=>t.id==='UNIT_MEASURE'),samples=COMMON_UNITS.flatMap(u=>u.aliases.map(alias=>({unit:u,alias}))),nameRow=t.fields.find(f=>f.key==='name').row,amountRow=t.fields.find(f=>f.key==='amount').row;
 const cells=samples.map(({alias},i)=>'【单位样本／'+(i+1)+'】\n'+nameRow+'：样本'+i+'\n'+amountRow+'：数值：'+(i+1)+'；单位：'+alias).join('\n'),before=structuredClone(e.data),accepted=acceptMatrixSheets(c,{state:e.data},{blocks:{cells}}),copy=new Runtime(e.data);applyMatrixChanges(copy,accepted.proposal.matrix.changes);assert.deepEqual(e.data,before);
 assert.equal(Object.keys(copy.rows('M_UNITS')).length,COMMON_UNITS.length);assert.equal(Object.keys(copy.rows('M_UNIT_RATIOS')).length,0);
 for(const row of Object.values(copy.rows('UNIT_MEASURE'))){const i=Number(row.values.name.slice(2)),q=copy.rows('M_QUANTITIES')[row.values.amount].values,u=copy.rows('M_UNITS')[q.unit_ref].values;assert.equal(q.value,i+1);assert.equal(u.label,samples[i].unit.label,samples[i].alias);assert.equal(u.dimension,samples[i].unit.dimension);assert.equal(u.calendar_ref,undefined);assert.equal(u.time_component,undefined);}
});
test('centimeter, minute, month, season and quarter shorthand save distinct exact quantities without fixed durations',()=>{
 const e=fresh(),cases=[['3厘米','厘米'],['4cm','厘米'],['5分钟','分钟'],['6min','分钟'],['7个月','月'],['8月','月'],['9季','季'],['10季度','季度']];e.registerTable('UNIT_MEASURE',[{key:'amount',label:'数量',type:'CHILD_REF',ref:'M_QUANTITIES'}],'单位样本');const c=context(e),t=c.catalog.templates.find(t=>t.id==='UNIT_MEASURE'),cells=cases.map(([value],i)=>'【单位样本／'+(i+1)+'】\n'+t.fields[0].row+'：'+value).join('\n');const {copy}=compile(e,cells);assert.equal(Object.keys(copy.rows('M_UNITS')).length,5);assert.equal(Object.keys(copy.rows('M_UNIT_RATIOS')).length,0);Object.values(copy.rows('M_QUANTITIES')).forEach((r,i)=>{assert.equal(r.values.value,i+3);assert.equal(copy.rows('M_UNITS')[r.values.unit_ref].values.label,cases[i][1]);});
});
test('calendar seasons, unqualified quarters and age-counting labels are not silently equated',async()=>{
 const {commonUnit}=await import('../tables/foundation/common-units.js');assert.equal(commonUnit('季').component,'season');assert.equal(commonUnit('季度').component,undefined);assert.notEqual(commonUnit('周岁').label,commonUnit('虚岁').label);assert.notEqual(commonUnit('元').label,commonUnit('CNY').label);assert.notEqual(commonUnit('oz').dimension,commonUnit('fl oz').dimension);assert.equal(commonUnit('$'),undefined);assert.equal(commonUnit('¥'),undefined);
 const e=fresh();e.newRecord('T_STATIC_WORLDS',{name:'历法世界',calendar_id:'cal'},'w');e.newRecord('M_CALENDAR_RULES',{world_ref:'w',year_numbering:e.data.schema.M_CALENDAR_RULES.fields.find(f=>f.key==='year_numbering').enum[0],mode:'FIXED',value_state:'known'},'cal');e.data.runtime.scope.world_ref='w';const {copy}=compile(e,form(e,'T_DYN_SCENE_SPACE',{name:'一季',turn_elapsed:'1季'})+'\n'+form(e,'T_DYN_SCENE_SPACE',{name:'一季度',turn_elapsed:'1季度'},2));const units=Object.values(copy.rows('M_UNITS')).map(r=>r.values);assert.equal(units.find(u=>u.label==='季').calendar_ref,'cal');assert.equal(units.find(u=>u.label==='季度').calendar_ref,undefined);assert.equal(Object.keys(copy.rows('M_UNIT_RATIOS')).length,0);
});

test('Chinese quantity numbers parse exact integers, decimals, signs and mixed notation without guessing abbreviations',()=>{
 const cases=[['三',3],['半个',0.5],['半個',0.5],['半',0.5],['十二',12],['二十点五',20.5],['负三点五',-3.5],['壹佰零伍',105],['一万二千',12000],['一万三千零二',13002],['零',0],['一亿零三万',100030000],['3点5',3.5],['三点5',3.5]];
 for(const [raw,expected]of cases)assert.equal(parseQuantityNumber(raw),expected,raw);
 for(const raw of ['三三','三万五','一万二千三','一万三千二','一万零三千二','一万二万','一零二','一万二零','十十','三.点.五',''])assert.equal(parseQuantityNumber(raw),null,raw);
 for(const raw of ['10','１００','0.5','三十','约十二','数值：10'])assert.equal(parseQuantityShorthand(raw),null);
 assert.equal(parseQuantityShorthand('三尺').value,3);assert.equal(parseQuantityShorthand('三米').unit,'米');for(const unit of ['寸','步','米'])assert.deepEqual(parseQuantityShorthand('半'+unit),{text:'半'+unit,value:0.5,unit,narrativeOnly:false});assert.equal(parseQuantityShorthand('约三米').narrativeOnly,true);assert.equal(parseQuantityShorthand('三米左右').narrativeOnly,true);assert.equal(parseQuantityShorthand('三万五米'),null);
});

test('Chinese shorthand and explicit quantity properties share exact storage while approximate text remains narrative only',()=>{
 const e=fresh();e.registerTable('UNIT_MEASURE',[{key:'amount',label:'数量',type:'CHILD_REF',ref:'M_QUANTITIES',source_type:'LONG_TEXT'}],'单位样本');
 const cases=[['数值：半个；单位：时辰',0.5,'时辰'],['半个时辰',0.5,'时辰'],['三尺',3,'尺'],['三米',3,'米'],['半寸',0.5,'寸'],['半步',0.5,'步'],['0.5米',0.5,'米'],['3米',3,'米'],['十二米',12,'米'],['二十点五米',20.5,'米'],['负三米',-3,'米'],['数值：三；单位：米',3,'米'],['数值：三 米',3,'米']];
 const c=context(e),t=c.catalog.templates.find(t=>t.id==='UNIT_MEASURE'),cells=cases.map(([value],i)=>'【单位样本／'+(i+1)+'】\n'+t.fields[0].row+'：'+value).join('\n'),{copy}=compile(e,cells),quantities=Object.values(copy.rows('UNIT_MEASURE')).map(row=>copy.rows('M_QUANTITIES')[row.values.amount].values);
 quantities.forEach((q,i)=>{assert.equal(q.quantity_mode,'exact');assert.equal(q.value,cases[i][1]);assert.equal(copy.rows('M_UNITS')[q.unit_ref].values.label,cases[i][2]);});assert.equal(Object.keys(copy.rows('M_UNIT_RATIOS')).length,0);
 const narrative=['约三米','三米多','三米左右','三米（当前阶段）'],text=narrative.map((value,i)=>'【单位样本／'+(i+9)+'】\n'+t.fields[0].row+'：'+value).join('\n'),next=compile(copy,text,'narrative-quantities').copy;
 for(const [i,raw]of narrative.entries()){const q=Object.values(next.rows('M_QUANTITIES')).find(row=>row.values.narrative===raw)?.values;assert(q,raw);assert.equal(q.quantity_mode,'narrative_only');assert.equal(q.value,undefined,i);}
 for(const raw of ['三三米','三万五米','数值：三；米'])assert.throws(()=>compile(fresh(),form(fresh(),'T_DYN_SCENE_PARTICIPANTS',{distance_to_target:raw}),'invalid-'+raw),/明确的名称和值|请填/);
 const actual=compile(fresh(),form(fresh(),'T_DYN_SCENE_PARTICIPANTS',{distance_to_target:'三米'}),'actual-distance').copy;assert.equal(Object.values(actual.rows('M_QUANTITIES'))[0].values.value,3);
});

test('unmeasured sight and hearing areas keep prose and never invent a number or unit',()=>{
 const e=fresh(),table='T_DYN_SCENE_PARTICIPANTS';
 const {copy}=compile(e,form(e,table,{visible_scope:'大堂内侧',audible_scope:'庭院附近'}),'places');
 const areas=Object.values(copy.rows('M_QUANTITIES')).map(r=>r.values);
 assert.deepEqual(areas.map(r=>r.narrative).sort(),['大堂内侧','庭院附近'].sort());
 for(const row of areas){assert.equal(row.quantity_mode,'narrative_only');assert.equal(row.value,undefined);assert.equal(row.unit_ref,undefined);}
 for(const value of ['10','三三米','单位：丈','数值：三'])assert.throws(()=>compile(e,form(e,table,{visible_scope:value}),'invalid'));
});

test('scene distance accepts explicit length after 相距 without guessing a unit or dropping uncertainty',()=>{
 const e=fresh(),read=text=>compile(e,form(e,'T_DYN_SCENE_PARTICIPANTS',{distance_to_target:text}),'spacing').copy;
 const exact=read('相距三尺'),value=Object.values(exact.rows('M_QUANTITIES'))[0].values;
 assert.equal(value.value,3);assert.equal(exact.rows('M_UNITS')[value.unit_ref].values.label,'尺');
 const fuzzy=Object.values(read('相距约三尺').rows('M_QUANTITIES'))[0].values;
 assert.equal(fuzzy.quantity_mode,'narrative_only');assert.equal(fuzzy.narrative,'相距约三尺');
 for(const invalid of ['相距三','相距三年','相距三尺或四尺'])assert.throws(()=>read(invalid));
});
test('scene time basis keeps narrative progression without making it executable',()=>{
 const e=fresh(),scene=turn_time_basis=>form(e,'T_DYN_SCENE_SPACE',{name:'书铺',turn_time_basis});
 const {copy}=compile(e,scene('日常闲聊推进'));
 const rows=Object.values(copy.rows('M_POLICY_RULES')).map(x=>x.values).filter(x=>x.owner_field==='turn_time_basis');
 assert.equal(rows.length,1);assert.equal(rows[0].implementation_kind,'narrative_only');assert.equal(rows[0].narrative,'日常闲聊推进');
 for(const s of ['未知','时间=3','【Ch01】','规则：加速'])assert.throws(()=>compile(e,scene(s)));
});
test('a directed pair can cite its own exact active anchor text without duplicating it',()=>{
 const e=fresh(),table='T_DYN_RELATIONS_PACTS',key='legacy_f0119',title='借阅《史记》';
 const pair=(v,subject_ref='甲',target_ref='乙')=>form(e,table,{subject_ref,target_ref,[key]:v});
 const data=compile(e,[form(e,'T_CHAR_DOSSIER',{name:'甲'}),form(e,'T_CHAR_DOSSIER',{name:'乙'},2),pair(title)].join('\n')).copy;
 const anchors=d=>Object.values(d.rows(table))[0].values[key];
 const next=compile(data,pair('条目：'+title),'again').copy;
 assert.deepEqual(anchors(next),anchors(data));assert.equal(anchors(next).length,1);
 assert.throws(()=>compile(data,pair('条目：'+title,'乙','甲'),'other'));
 assert.throws(()=>compile(data,pair('条目：'+title+'后'),'different'));
 assert.throws(()=>compile(data,pair('条目：'+title+'；条目：'+title),'twice'));
});
test('number plus projected text preserves active children and avoids phantom places',()=>{
 const e=fresh(),table='T_CHAR_DOSSIER',scene='T_DYN_SCENE_SPACE';
 const source=form(e,table,{name:'旅人',aliases:'子墨',age_reference_time:'某年春',current_location_ref:'长街'})+'\n'+form(e,scene,{name:'小聚',turn_elapsed:'0.5小时'});
 const d=compile(e,source).copy;
 const code=t=>'【'+context(d).references.find(r=>r.tableId===t).formCode+'】';
 const fields={name:'旅人',aliases:code('M_LIST_VALUES')+'子墨',age_reference_time:code('M_WORLD_TIME')+'某年春',current_location_ref:code('T_STATIC_PLACES')+'长街'};
 const update=form(d,table,fields)+'\n'+form(d,scene,{name:'小聚',turn_elapsed:code('M_QUANTITIES')+'0.5 小时'});
 const next=compile(d,update,'again').copy;
 for(const t of ['M_LIST_VALUES','M_QUANTITIES','M_WORLD_TIME','T_STATIC_PLACES'])assert.deepEqual(Object.keys(next.rows(t)),Object.keys(d.rows(t)));
 for(const [a,b] of [['长街','短街'],['子墨','另名'],['某年春','某年秋'],['0.5 小时','0.6 小时'],['子墨','子墨；'+fields.aliases]])assert.throws(()=>compile(d,update.replace(a,b),'bad'));
});
