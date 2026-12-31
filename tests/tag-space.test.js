import test from 'node:test';
import assert from 'node:assert/strict';
import {compileTagProjection} from '../engine/tag-system.mjs';
import {builtinSpace as space,createTagSpace} from '../engine/tag-space.mjs';

test('the vocabulary resolves each namespace separately, preferring exact IDs over labels and aliases',()=>{
 assert.equal(space.resolveTag('都市'),'genre.modern_urban');
 assert.equal(space.resolveTag(' 现代都市 '),'genre.modern_urban');
 assert.equal(space.resolveAxis('行动四极'),'axis.action');
 assert.equal(space.resolvePole('外放'),'pole.expressive');
 assert.equal(space.resolvePole('行动四极'),null);
 assert.equal(space.resolveTag('青梅竹马'),null);
 assert.equal(space.resolveTag('relation.childhood'),'relation.childhood');
 assert.equal(space.resolveAxis('未登记'),null);
 assert.equal(space.poleLabels.length,16);
 assert.ok(Object.isFrozen(space.poleLabels));
 const tags=[{id:'a',label:'同名',aliases:['别名','b']},{id:'b',label:'同名',aliases:['别名']}];
 const custom=createTagSpace({tags});
 assert.equal(custom.resolveTag('同名'),null);
 assert.equal(custom.resolveTag('别名'),null);
 assert.equal(custom.resolveTag('b'),'b');
 assert.equal(custom.strength('a',{同名:2}),null);
 assert.equal(custom.strength('b',['b']),1);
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
 assert.equal(space.strength('青梅竹马',{}),null);
 for(const bad of [undefined,null,0,false,'都市',new Map(),['青梅竹马'],['未登记'],[null],{'未登记':0}])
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
 const local=createTagSpace({poles,axes});
 assert.equal(local.resolvePole('同名'),null);
 assert.equal(local.coordinates({a:0,b:50}).同名,null);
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
  {id:'sun',label:'晴',aliases:['fog']},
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
