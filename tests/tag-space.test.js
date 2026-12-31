import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTagProjection,createTagRegistry} from '../engine/tag-system.mjs';
import {builtinCatalog,builtinSpace as space,createTagSpace} from '../engine/tag-space.mjs';
import builtin from '../data/tag-system/builtin.json' with {type:'json'};

test('the assembled vocabulary has one owner per spelling, including stable IDs',()=>{
 assert.equal(space.resolveTag('都市'),'genre.modern_urban');
 assert.equal(space.resolveTag(' 现代都市 '),'genre.modern_urban');
 assert.equal(space.resolveAxis('行动四极'),'axis.action');
 assert.equal(space.resolvePole('外放'),'pole.expressive');
 assert.equal(space.resolvePole('行动四极'),null);
 assert.equal(space.resolveTag('青梅竹马'),'relation.childhood');
 assert.equal(space.resolveTag('relation.childhood'),'relation.childhood');
 assert.equal(space.resolveAxis('未登记'),null);
 assert.equal(space.poleLabels.length,16);
 assert.ok(Object.isFrozen(space.poleLabels));
 const tags=[{id:'a',label:'同名',aliases:['别名','b']},{id:'b',label:'同名',aliases:['别名']}];
 assert.throws(()=>createTagSpace({tags}),{code:'TERM_COLLISION'});
});

test('known absence, explicit zero, unknown and invalid strength are distinct',()=>{
 const read=input=>space.strength('genre.modern_urban',input);
 for(const input of [[],{},['genre.modern_au'],{都市:0},{'genre.modern_au':4}])assert.equal(read(input),0);
 assert.equal(read(['现代','现言','都市']),1);
 assert.equal(read({现代都市:4}),4);
 assert.equal(read({都市:2,'genre.modern_urban':0}),0);
 assert.equal(read({'genre.modern_urban':3,都市:1}),3);
 assert.equal(read({都市:1,现言:4}),null);
 assert.equal(space.strength('未登记',[]),null);
 assert.equal(space.strength('青梅竹马',{}),0);
 for(const bad of [undefined,null,0,false,'都市',new Map(),['意难平'],['未登记'],[null],{'未登记':0}])
  assert.equal(read(bad),null);
 for(const bad of [-1,5,0.5,'0',false,null,NaN,Infinity,[],{}])assert.equal(read({都市:bad}),null);
});

test('four independent readings are adjusted before each signed difference, never normalized to a pair total',()=>{
 const base=Object.freeze({'pole.restrained':85,外放:70,直觉:80,迂回:70});
 const growth=Object.freeze({内敛:10,'pole.expressive':8});
 const offset=Object.freeze({外放:-3,迂回:-70});
 assert.deepEqual(space.position('行动四极',base,growth,offset),{
  x:-20,y:80,known:4,quadrant:'沉静敏锐',
  values:{'pole.restrained':95,'pole.expressive':75,'pole.circuitous':0,'pole.intuitive':80}
 });
 const out=space.coordinates(base,growth,offset);
 assert.deepEqual([out.内敛,out.外放,out.迂回,out.直觉],[95,75,0,80]);
 assert.equal(Object.hasOwn(out,'合作'),false);
 assert.deepEqual(space.coordinates({}, {}, {内敛:5}),{内敛:null});
 assert.deepEqual(space.coordinates({外放:0,未登记:3}),{外放:0});
 assert.deepEqual(space.coordinates({}),{});
 const saturated=space.position('axis.action',base,{外放:150,迂回:-99});
 assert.equal(saturated.x,15);
 assert.equal(saturated.y,80);
 assert.equal(saturated.quadrant,'直率坦白');
 assert.equal(space.position('axis.action',base).x,-15);
});

test('missing baselines remain unknown, while zeroes and ties are valid without a quadrant',()=>{
 const only=space.position('axis.action',{内敛:0,迂回:30,直觉:40},{外放:90},{外放:10});
 assert.equal(only.known,3);
 assert.equal(only.values['pole.expressive'],null);
 assert.equal(only.x,null);
 assert.equal(only.y,10);
 assert.equal(only.quadrant,null);
 const tie=space.position('关系四极',{共生:0,独占:0,通透:100,戒备:0});
 assert.deepEqual([tie.known,tie.x,tie.y,tie.quadrant],[4,0,100,null]);
 const bad=space.position('axis.action',{外放:'0',内敛:Infinity,直觉:null,迂回:5},{迂回:'-5'});
 assert.deepEqual([bad.known,bad.x,bad.y,bad.quadrant],[0,null,null,null]);
 assert.equal(space.position('未登记',{}),null);
});

test('extension maps use local axis directions, names and aliases without touching the built-in space',()=>{
 const custom={
  tags:new Map([['weather.fog',{label:'有雾',aliases:['薄雾']}]]),
  axes:new Map([['weather',{label:'气候',aliases:['天候'],x:{negative:'a',positive:'b'},y:{negative:'c',positive:'d'},
   quadrants:{'热×湿':'闷热'}}]]),
  poles:new Map([['a',{label:'冷',aliases:['寒']}],['b',{label:'热'}],['c',{label:'干'}],['d',{label:'湿'}]])
 };
 const local=createTagSpace(custom);
 assert.equal(local.resolvePole('寒'),'a');
 assert.equal(local.resolveAxis('天候'),'weather');
 assert.equal(local.strength('有雾',['薄雾']),1);
 assert.deepEqual(local.position('天候',{寒:90,b:45,干:20,d:50}),{
  x:-45,y:30,known:4,quadrant:'冷×湿',values:{a:90,b:45,c:20,d:50}
 });
 assert.equal(local.position('气候',{a:80,热:99,干:15,d:35}).quadrant,'闷热');
 assert.deepEqual(local.coordinates({a:0,热:80,c:20},{寒:10,湿:20}),{冷:10,热:80,干:20,湿:null});
 assert.equal(space.resolveAxis('weather'),null);
 assert.equal(space.resolveTag('weather.fog'),null);
});

test('a partial or ambiguous axis declaration cannot manufacture a position',()=>{
 const poles=[{id:'a',label:'同名'},{id:'b',label:'同名'},{id:'c',label:'暖'},{id:'d',label:'凉'}];
 const axes=[{id:'valid',poles:['a','b','c','d']},{id:'short',poles:['a','b']},
  {id:'duplicate',poles:['a','a','c','d']},{id:'ambiguous',poles:['同名','b','c','d']}];
 assert.throws(()=>createTagSpace({poles,axes}),{code:'TERM_COLLISION'});
 poles[0].label='东';poles[1].label='西';
 const local=createTagSpace({poles,axes});
 assert.equal(local.resolvePole('同名'),null);
 assert.equal(local.coordinates({a:0,b:50}).东,0);
 assert.equal(local.position('valid',{同名:70,c:20,d:10}).x,null);
 assert.equal(local.position('valid',{a:0,b:50,c:20,d:10}).x,50);
 for(const id of ['short','duplicate','ambiguous'])assert.equal(local.position(id,{}),null);
});

test('single pole reads share the axis baseline and growth semantics',()=>{
 const base={外放:88,'pole.restrained':0},growth={'pole.expressive':5,内敛:10},shift={外放:-1};
 const group=space.position('行动四极',base,growth,shift);
 assert.equal(space.positionForPole('pole.expressive',base,growth,shift),92);
 assert.equal(space.positionForPole('内敛',base,growth,shift),group.values['pole.restrained']);
 assert.equal(space.positionForPole('直觉',base,{直觉:100}),null);
 assert.equal(space.positionForPole('未登记',{未登记:100}),null);
});

test('disabled entries cannot be activated through a saved ID or an alias',()=>{
 const local=createTagSpace({tags:[
  {id:'fog',label:'有雾',aliases:['薄雾'],status:'disabled'},
  {id:'sun',label:'晴'},
  {id:'rain',label:'雨',enabled:false}
 ]});
 for(const key of ['fog','有雾','薄雾','rain','雨']){
  assert.equal(local.resolveTag(key),null);
  assert.equal(local.strength(key,[]),null);
 }
 assert.equal(local.resolveTag('晴'),'sun');
});

test('native coordinates and arbitrary feature profiles share the same registry and sparse rules',()=>{
 assert.equal(space.profiles.size,73);
 const native=space.profile('dynamic.cold_control');
 assert.equal(native.score({}),null);
 assert.equal(native.score({'pole.restrained':75,'pole.circuitous':70}),100);
 const custom=createTagSpace({dimensions:[{id:'tide',min:-100,max:100,label:'潮位'},
  {id:'wind',min:0,max:80,label:'风力'},{id:'cargo',min:0,max:60,label:'载重'}],
  tags:[{id:'ferry',label:'可渡',profile:{潮位:{target:0,radius:10},wind:{max:10},cargo:{max:15}}}]});
 const fit=custom.profile('可渡');
 assert.equal(fit.score({tide:0,wind:5,cargo:15}),100);
 assert.equal(fit.score({tide:0,wind:11,cargo:15}),0);
 assert.equal(fit.score({tide:0,wind:11}),null);
 assert.equal(space.profile('可渡'),null);
});

test('a pack can select by stable pole ID, with no shadowing by a disabled explicit tag',()=>{
 const state={tables:{T_CHAR_DOSSIER:{a:{values:{
  persona_coordinates_json:'{"pole.expressive":75}',character_tag_ids:'["demo.shadow"]'
 }}}}};
 const tag=(id,key)=>({id,label:id,owners:['character'],trigger:{types:['coordinate'],center:{[key]:75}}});
 const pack={manifest:{name:'scene',package:'demo',namespace:'demo',version:'1',schema_version:'1'},
  enabled:true,axes:[],poles:[],corpora:[],techniques:[],chains:[],tags:[
   {...tag('demo.shadow','外放'),enabled:false,slot:'demo.id'},tag('demo.id','pole.expressive'),tag('demo.label','外放')]};
 const ids=compileTagProjection({state,packs:[pack]}).hits.map(h=>h.tag.id);
 assert.deepEqual(ids.filter(id=>id.startsWith('demo.')),['demo.id','demo.label']);
});

test('all original terms resolve to one usable meaning and their materials stay addressable',()=>{
 for(const tag of builtin.tags){
  const direction=space.direction(tag.id);
  assert.equal(direction.id,space.resolveTag(tag.id));
  if(direction.id===tag.id&&!['persona.restrained','dynamic.possessive'].includes(tag.id))assert.equal(direction.summary,tag.summary);
  assert.ok(direction.tendency.length>0);
  for(const channel of ['setting','narrative','aesthetic']){
   const lines=direction[channel];
   assert.ok(Object.isFrozen(lines)&&lines.length&&lines.every(x=>typeof x==='string'&&x.trim()));
   assert.equal(lines.length,new Set(lines).size);
  }
 }
 const idea=space.direction('都市');
 assert.equal(idea,space.direction('genre.modern_urban'));
 assert.ok(Object.isFrozen(idea));
 const corpus=builtin.corpora.find(c=>c.id==='corpus.genre.urban_life').full;
 const style=builtin.techniques.find(t=>t.id==='tech.scene.focus');
 assert.deepEqual(idea.setting,corpus.world_rules);
 assert.deepEqual(idea.narrative,[...corpus.observable_signals,...corpus.consequences]);
 assert.equal(idea.tendency,style.purpose);
 assert.deepEqual(idea.aesthetic,[style.variants.brief]);
 assert.equal(space.direction('青梅竹马'),space.direction('幼驯染'));
});

test('a direction is a frozen snapshot of linked public text without selecting, advancing or emitting it',()=>{
 const secret='DO_NOT_EMIT';
 const pack={enabled:true,manifest:{name:'scene',package:'demo',namespace:'demo',version:'1',schema_version:'1'},
  axes:[],poles:[],corpora:[
   {id:'bank',full:{world_rules:['渡船夜泊'],observable_signals:['水痕','灯芯'],consequences:['潮退']}},
   {id:'shore',brief:'渡船夜泊',full:{observable_signals:['水痕','石阶']}},
   {id:'hidden',enabled:false,brief:secret}],
  techniques:[{id:'private',visibility:'private',purpose:secret,brief:secret},
   {id:'pace',purpose:'写静',variants:{brief:'停一拍',full:secret}}],
  chains:[{id:'dock',stages:[{brief:'收缆'},{brief:secret}]},{id:'old',status:'disabled',stages:[{brief:secret}]}],
  tags:[{id:'still',aliases:['夜'],label:'静夜',summary:'渡口无声',tendency:'让灯光说话',
   resources:{corpora:['bank','shore','bank','hidden'],techniques:['private','pace'],chains:['old','dock']}},
   {id:'off',label:'停用',status:'disabled',summary:secret}]};
 const registry=createTagRegistry([pack]);
 const before=compileTagProjection({registry});
 assert.equal(registry.space.direction('停用'),null);
 const idea=registry.space.direction('夜');
 assert.deepEqual(idea,{id:'still',summary:'渡口无声',tendency:'让灯光说话',
  setting:['渡船夜泊'],narrative:['水痕','灯芯','潮退','石阶','收缆'],aesthetic:['停一拍']});
 assert.deepEqual(compileTagProjection({registry}),before);
 assert.equal(before.hits.length,0);
 assert.equal(space.direction('still'),null);
});

test('missing materials stay absent and a changed author definition requires a fresh space',()=>{
 const tag={label:'逢雨',summary:'雨中相逢',resources:{corpora:['rain','absent']}};
 const rows={tags:new Map([['rain',tag]]),corpora:new Map([['rain',{brief:'桥上'}]])};
 const local=createTagSpace(rows);
 tag.summary='雨中别离';
 tag.resources.corpora.length=0;
 rows.corpora.get('rain').brief='岸上';
 assert.deepEqual(local.direction('逢雨'),{id:'rain',summary:'雨中相逢',tendency:'',
  setting:['桥上'],narrative:[],aesthetic:[]});
 assert.deepEqual(createTagSpace(rows).direction('rain'),{id:'rain',summary:'雨中别离',tendency:'',
  setting:[],narrative:[],aesthetic:[]});
});

test('explicit tags and coordinate summaries cannot re-enable unavailable definitions or resource identifiers',()=>{
 const manifest={name:'local',package:'privacy',namespace:'demo',version:'1',schema_version:'1'};
 const tag={label:'灯',owners:['character'],resources:{corpora:['public','hidden.corpus'],techniques:['hidden.tech'],chains:['hidden.stage']}};
 const registry=createTagRegistry([{manifest,enabled:true,poles:[],axes:[],
  tags:[{...tag,id:'lamp'},{...tag,id:'hidden.tag',label:'PRIVATE_TAG',private:true}],
  corpora:[{id:'public',brief:'可见灯光',full:'可见灯光'},{id:'hidden.corpus',visibility:'private',full:'PRIVATE',brief:'PRIVATE'}],
  techniques:[{id:'hidden.tech',enabled:false,variants:{brief:'PRIVATE',full:'PRIVATE'}}],
  chains:[{id:'hidden.stage',stages:[{visible:false,brief:'PRIVATE',name:'PRIVATE'}]}]}]);
 const state={tables:{T_CHAR_DOSSIER:{a:{values:{character_tag_ids:'["lamp","hidden.tag"]'}}}}};
 for(const tier of ['brief','full','coordinate_only']){
  const p=compileTagProjection({registry,state,tier});
  assert.deepEqual(p.hits.map(h=>h.tag.id),['lamp']);
  assert.deepEqual(p.resources.map(h=>h.id),['public']);
  assert.doesNotMatch(p.text,/hidden\.|PRIVATE/);
  if(tier!=='coordinate_only')assert.match(p.text,/可见灯光/);
 }
 assert.equal(registry.space.resolveTag('hidden.tag'),null);
});

test('historical names are lookup-only and resolve to one selectable idea with owner-specific directions',()=>{
 assert.equal(builtin.tags.length,425);
 assert.equal(builtinCatalog.tags.length,421);
 const seen=new Map();
 for(const row of [...builtinCatalog.tags,...builtinCatalog.axes,...builtinCatalog.poles]){
  for(const name of [row.id,row.label,...row.aliases??[]]){
   const key=name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
   if(seen.has(key))assert.equal(seen.get(key),row.id);
   seen.set(key,row.id);
  }
 }
 assert.equal(space.resolveTag(' Ｃｈｉｌｄｈｏｏｄ  Friends '),'relation.childhood');
 assert.equal(space.resolveTag('plot.childhood_sweethearts'),'relation.childhood');
 assert.equal(space.resolveTag('极致克制'),'persona.restrained');
 assert.equal(space.resolveTag('灵魂互换'),'world.body_swap');
 assert.equal(space.resolveTag('隐忍压抑占有欲'),'dynamic.possessive');
 assert.equal(space.resolveTag('快穿任务'),'world.quick_transmigration');
 assert.match(space.direction('克制','user').summary,/指尖/);
 assert.match(space.direction('克制','character').summary,/冲动/);
 assert.equal(space.positionForPole('冲突自制',{克制:45}),45);
 assert.equal(space.positionForPole('自持',{克制:45}),null);
 for(const name of ['意难平','反客为主','单手扣腕','ＳＨＩＢＡＲＩ']){
  assert.equal(space.resolveTag(name),null);
  assert.equal(space.claimsTag(name),true);
 }
 for(const name of ['克制','  幼驯染','Style.Restrained','冲突自制','意难平']){
  assert.throws(()=>space.checkTerms([{id:'x',label:name}]),{code:'TERM_COLLISION'});
 }
});

test('one score can have different origins, and one past can have different co-occurrences or reading offsets',()=>{
 const subject={base:{纵意:20},growth:{纵意:60},tags:[]};
 const read=inputs=>space.journey('放纵',{...subject,...inputs});
 const late=read({}),early=read({base:{纵意:80},growth:{纵意:0}});
 assert.deepEqual([late.current,early.current,late.delta,early.delta],[80,80,60,0]);
 assert.match(late.directions.narrative[0],/旧习惯/);
 assert.match(early.directions.narrative[0],/寻常事/);
 const role=read({tags:{及时行乐:2,'persona.hedonist':2},offset:{纵意:-15}});
 assert.deepEqual([role.current,role.delta,role.mix,role.shift,role.effective],[80,60,8,-15,73]);
 assert.equal(role.directions.aesthetic.length,1);
 assert.equal(read({tags:['及时行乐','感官至上']}).mix,4);
 assert.equal(read({tags:undefined}).mix,null);
 assert.equal(read({tags:undefined}).effective,null);
 assert.deepEqual(read({tags:undefined}).directions.narrative,late.directions.narrative);
 assert.equal(read({growth:{}}),null);
 assert.equal(read({growth:{纵意:null}}),null);
 assert.equal(read({base:{纵意:101}}),null);
 const lens=read({growth:{纵意:0},offset:{纵意:60}});
 assert.deepEqual([lens.active,lens.current,lens.effective,lens.directions.narrative],[false,20,80,[]]);
 const saturated=read({growth:{纵意:100},offset:{纵意:-15},tags:{及时行乐:4}});
 assert.deepEqual([saturated.delta,saturated.mix,saturated.shift,saturated.effective],[80,0,-15,85]);
 const throwing=Object.defineProperty({},'纵意',{enumerable:true,get(){assert.fail('read untrusted accessor');}});
 assert.equal(read({base:throwing}),null);
 assert.equal(read({tags:throwing}).mix,null);
 assert.ok(Object.isFrozen(role.directions.narrative));
 assert.deepEqual(read({}),late);
});

test('custom dimensions and signed influences can move a direction without generating labels',()=>{
 const base={dimensions:[{id:'heat',label:'温度',min:-50,max:50,unit:'℃'}],
  tags:[{id:'salt',label:'盐',aliases:['盐分']}]};
 const fit={id:'ice',label:'凝结',profile:{heat:{target:-50,radius:100}}};
 const make=trajectory=>createTagSpace({...base,tags:[...base.tags,{...fit,trajectory}]});
 const spec={min:50,influences:[{tag:'盐分',weight:-20}],directions:[
  {channel:'setting',delta:[10,50],mix:[-20,-10],text:'海湾边缘未冻实。'},
  {channel:'aesthetic',effective:[80,100],text:'只写光。'}]};
 const local=make(spec);
 const result=local.journey('凝结',{base:{温度:0},growth:{heat:-35},tags:{盐:3}});
 assert.deepEqual([result.current,result.delta,result.mix,result.effective],[85,35,-15,70]);
 assert.deepEqual(result.directions,{setting:['海湾边缘未冻实。'],narrative:[],aesthetic:[]});
 for(const row of [null,{...spec,auto:1},{min:101},{group:''},{influences:[{tag:'ice',weight:10}]},
  {influences:[{tag:'salt',weight:1},...spec.influences]},{influences:[{tag:'missing',weight:10}]},
  {directions:[{channel:'narrative',text:'{{hidden}}'}]},{directions:[{channel:'other',text:'x'}]},
  {directions:[{channel:'setting',delta:[0,-1],text:'无效'}]}])
  assert.throws(()=>make(row),{code:'TAG_TRAJECTORY'});
});
