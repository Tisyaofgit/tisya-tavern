import assert from 'node:assert/strict';
import test from 'node:test';

import {createTagRegistry,validateExtensionPack,coordinateMatch,characterCoordinates,compileTagProjection,buildWorldTagPack,worldTagChanges,tagProjectionInput} from '../engine/tag-system.mjs';
const registry=createTagRegistry();assert.equal(registry.tags.size,421);assert.equal(registry.axes.size,4);
assert.equal(coordinateMatch({center:{内敛:75,迂回:70},radius:{内敛:30,迂回:35},weights:{内敛:1,迂回:1}},{内敛:80,迂回:65}).matched,true);
assert.equal(coordinateMatch({center:{内敛:75},radius:{内敛:10}},{内敛:20}).matched,false);
assert.equal(coordinateMatch({center:{内敛:75},radius:{内敛:30}},{}).matched,false);
const state={tables:{T_CHAR_DOSSIER:{c1:{values:{persona_coordinates_json:JSON.stringify({内敛:80,迂回:70}),coordinate_growth_json:JSON.stringify({内敛:-5})}}},T_DYN_RELATION_AXES:{},T_STATIC_WORLDS:{w1:{values:{name:'测试世界'}}},T_PREF_SCOPES:{p1:{values:{id:'p1',group:'USER',enabled:true,tag_id:'dynamic.cold_control',owner_type:'user',scope_type:'story',strength:3}}}}};
const full=compileTagProjection({state,tier:'full',worldId:'w1'});assert.match(full.text,/\[TAG.SYSTEM]/);assert.ok(full.hits.some(x=>x.tag.id==='dynamic.cold_control'));assert.match(full.text,/corpus\.relationship\.control/);assert.ok(full.resources.length>0);assert.ok(!full.text.includes('[object Object]'));
const brief=compileTagProjection({state,tier:'brief',worldId:'w1'}),coordinate=compileTagProjection({state,tier:'coordinate_only',worldId:'w1'});assert.ok(!brief.text.includes('[/TAG.SYSTEM]\n['));assert.ok(full.text.length>=brief.text.length);assert.match(coordinate.text,/dynamic.cold_control/);
const twice=compileTagProjection({state,globalRows:{gp:{group:'USER',enabled:true,tag_id:'dynamic.cold_control',owner_type:'user',scope_type:'global',strength:2}},tier:'full'});assert.ok(twice.resources.every(r=>r.sources.length>=1));
assert.equal(characterCoordinates(state.tables.T_CHAR_DOSSIER.c1).内敛,75);
const pack=buildWorldTagPack({id:'w1',name:'雾港',genre:'悬疑',description:'潮汐改变道路'});assert.deepEqual(validateExtensionPack(pack),[]);assert.equal(pack.tags[1].status,'candidate');
const changes=worldTagChanges([{tableId:'T_STATIC_WORLDS',recordId:'w1',values:{name:'雾港'}}],{tables:{}});assert.ok(changes[0].values.tag_pack_json);assert.equal(JSON.parse(changes[0].values.tag_pack_json).manifest.name,'雾港配套 Tags');
console.log('tisya-tag-system ok',full.text.length,brief.text.length,coordinate.text.length);

test('saved world pack enters real projection and explicit removal survives save',()=>{const world=buildWorldTagPack({id:'w1',name:'雾港',description:'潮汐改变道路'}),s={tables:{T_STATIC_WORLDS:{w1:{values:{name:'雾港',tag_pack_status:'enabled',tag_pack_json:JSON.stringify(world)}}},T_CHAR_DOSSIER:{},T_DYN_RELATION_AXES:{},T_PREF_SCOPES:{}}};const projected=compileTagProjection({state:s,worldId:'w1'});assert.match(projected.text,/潮汐改变道路/);const removed=worldTagChanges([{tableId:'T_STATIC_WORLDS',recordId:'w1',values:{name:'雾港',tag_pack_json:'',tag_pack_user_edits:'user'}}],{tables:{}});assert.equal(removed[0].values.tag_pack_json,'');});

test('coordinate headings resolve all four poles and one known value cannot establish history',()=>{
 const pair={values:{relation_coordinates_json:'{"共生":75}'}},state={tables:{T_DYN_RELATION_AXES:{p:pair}}};
 const project=()=>compileTagProjection({state,tier:'coordinate_only'});
 assert.deepEqual(project().text.split('\n').slice(2,6),[
  '坐标组 axis.action：内敛 × 外放 × 迂回 × 直觉','坐标组 axis.relation：共生 × 独占 × 戒备 × 通透',
  '坐标组 axis.intimacy：自持 × 靠近 × 暗示 × 直陈','坐标组 axis.conflict：合作 × 对抗 × 冲突自制 × 爆发'
 ]);
 assert.equal(project().hits.length,0);
 const old=registry.tags.get('relation.childhood');
 pair.values.relation_coordinates_json=JSON.stringify(old.trigger.center);
 assert.ok(project().hits.every(x=>!x.tag.id.startsWith('relation.')&&!x.tag.id.startsWith('dark.')));
 pair.values.relation_tag_ids='["relation.childhood"]';
 assert.ok(project().hits.some(x=>x.tag.id==='relation.childhood'));
 assert.equal(coordinateMatch({center:{共生:75,通透:80}},{共生:75}).matched,false);
 assert.equal(coordinateMatch({center:{共生:75,通透:80},min_known_axes:1},{共生:75}).matched,true);
});
test('candidates, disabled preferences and prohibitions do not supply positive tag resources',()=>{
 for(const patch of [{confirmation_state:'pending'},{confirmation_state:'用户确认候选'},{enabled:false},{strength:'禁止'},{strength:0}]){
  const user={values:{tag_id:'dynamic.cold_control',owner_type:'user',enabled:true,...patch}};
  const out=compileTagProjection({state:{tables:{T_PREF_SCOPES:{user}}}});
  assert.equal(out.resources.length,0);
 }
});

const person=(base,growth,tags)=>({values:{persona_coordinates_json:JSON.stringify({自持:base,纵意:100-base}),
 ...(growth===undefined?{}:{coordinate_growth_json:JSON.stringify({自持:growth,纵意:-growth})}),
 ...(tags===undefined?{}:{character_tag_ids:JSON.stringify(tags)})}});
const preference=(tag_id,strength=2,offset=0)=>({values:{tag_id,owner_type:'user',strength,scope_type:'story',
 tag_config_json:JSON.stringify({reading_offset:{自持:offset}})}});
const ids=out=>out.hits.map(hit=>hit.tag.id);

test('former spellings share one canonical hit and offset per subject, with separate owner directions',()=>{
 const prefs={old:preference('style.restrained',1,5),next:preference('persona.restrained',3,7),
  plot:preference('plot.childhood_sweethearts'),alias:preference('幼驯染')};
 const state={tables:{T_PREF_SCOPES:prefs,T_CHAR_DOSSIER:{first:person(20,60,['style.restrained','克制','persona.restrained'])},
  T_DYN_RELATION_AXES:{friends:{values:{relation_tag_ids:['plot.childhood_sweethearts','relation.childhood','青梅竹马']}}}}};
 const before=structuredClone(state);
 const out=compileTagProjection({state,guidance:true});
 const seen=out.hits.map(h=>[h.tag.id,h.source.owner,h.tag.category,h.strength]);
 assert.deepEqual(seen.filter(x=>x[0]==='persona.restrained'),[
  ['persona.restrained','character','persona',3],['persona.restrained','user','style',3]
 ]);
 assert.deepEqual(seen.filter(x=>x[0]==='relation.childhood'),[
  ['relation.childhood','relation','relation',3],['relation.childhood','user','plot',2]
 ]);
 assert.equal(out.characters[0].coordinates.自持,87);
 assert.equal(out.hits.find(h=>h.source.owner==='character').journey.shift,7);
 assert.ok(out.hits.every(h=>h.source.owner==='character'||!h.journey));
 assert.doesNotMatch(out.text,/plot\.childhood_sweethearts|style\.restrained/);
 assert.deepEqual(state,before);
 prefs.ban=preference('极致克制','禁止',20);
 const banned=compileTagProjection({state});
 assert.equal(banned.characters[0].coordinates.自持,80);
 assert.ok(!banned.hits.some(h=>h.source.owner==='user'&&h.tag.id==='persona.restrained'));
});

test('a stale self-restraint pin yields to observed change, preserving distinct routes and deduplicating per actor',()=>{
 const state={tables:{T_CHAR_DOSSIER:{a:person(80,-60,['style.restrained']),b:person(20,0,[]),
  c:person(80,-60,['persona.indulgence','放纵']),d:person(20,60,['persona.indulgence'])}}};
 const before=structuredClone(state);
 for(const tier of ['full','brief','coordinate_only']){
  const out=compileTagProjection({state,tier,guidance:true});
  const hits=out.hits.filter(h=>h.journey);
  assert.equal(hits.length,4);
  const a=hits.find(h=>h.source.subject==='a');
  assert.deepEqual([a.tag.id,a.journey.base,a.journey.current,a.journey.delta],['persona.indulgence',20,80,60]);
  assert.equal(hits.find(h=>h.source.subject==='d').tag.id,'persona.restrained');
  if(tier==='coordinate_only')assert.doesNotMatch(out.text,/旧习惯|寻常事/);
  else{
   assert.equal(out.text.split('旧习惯').length,3);
   assert.equal(out.text.split('寻常事').length,2);
   for(const id of ['a','b','c'])assert.match(out.text,new RegExp('放纵｜character:'+id+'｜叙事'));
  }
 }
 assert.deepEqual(state,before);
});

test('reader offsets cannot activate a trajectory, and absent growth cannot be mistaken for observed stability',()=>{
 const state={tables:{T_CHAR_DOSSIER:{a:person(80,0),b:person(20,undefined),c:person(20,undefined,['放纵'])},
  T_PREF_SCOPES:{p:preference('都市',3,-60)}}};
 const out=compileTagProjection({state,guidance:true});
 const moving=out.hits.filter(h=>h.journey);
 assert.equal(moving.length,1);
 const [a]=moving;
 assert.deepEqual([a.tag.id,a.journey.current,a.journey.shift],['persona.restrained',80,-60]);
 assert.deepEqual(out.hits.filter(h=>h.tag.id==='persona.indulgence').map(h=>h.source.subject),['c']);
 assert.doesNotMatch(out.text,/寻常事|旧习惯/);
});

test('restraint never implies its opposite and both drives may remain independently strong',()=>{
 const single={values:{persona_coordinates_json:{自持:80},coordinate_growth_json:{自持:-60}}};
 const double={values:{persona_coordinates_json:{自持:80,纵意:10},coordinate_growth_json:{自持:0,纵意:70}}};
 const state={tables:{T_CHAR_DOSSIER:{single,double}}};
 const out=compileTagProjection({state});
 assert.ok(!out.hits.some(h=>h.source.subject==='single'&&h.tag.id==='persona.indulgence'));
 assert.deepEqual(out.geometry.map(({id,source})=>[id,source.subject]),[['self.directions','double']]);
 const [{result}]=out.geometry;
 assert.equal(result.vertices['persona.restrained'].current,80);
 assert.equal(result.vertices['persona.indulgence'].current,80);
 assert.equal(result.vertices['persona.indulgence'].delta,70);
 assert.equal(result.opposites[0].overlap,80);
 assert.match(out.text,/character:double.*克制80/);
 assert.match(out.text,/放纵10→80/);
 assert.ok(!out.hits.some(h=>h.source.subject==='double'&&h.journey));
});
test('default facts align two subjects, keep the axes independent and never repeat a measured journey',()=>{
 const actor=(base,growth)=>({values:{persona_coordinates_json:base,coordinate_growth_json:growth}});
 const state={tables:{T_CHAR_DOSSIER:{
  first:actor({自持:20,纵意:80},{自持:60,纵意:-60}),
  second:actor({纵意:80,自持:20},{纵意:0,自持:55}),
  solo:actor({纵意:20},{纵意:60}),one:actor({自持:20},{自持:60})
 }}};
 for(const option of [{},{guidance:false},{guidance:'true'},{guidance:true,tier:'coordinate_only'}]){
  const out=compileTagProjection({state,...option});
  assert.deepEqual(out.text.split('\n').filter(line=>line.startsWith('character:')),[
   'character:first｜20→80、80→20','character:second｜20→75、80',
   'character:one｜克制20→80','character:solo｜放纵20→80'
  ]);
  assert.equal(out.text.split('0–100｜克制、放纵').length,2);
  assert.doesNotMatch(out.text,/旧习惯|寻常事|径直走完|尽兴|阅读|联动|推得|技法|叙事|审美|corpus\.|tech\./);
  assert.deepEqual(out.resources,[]);
 }
 const view=compileTagProjection({state,guidance:true});
 assert.match(view.text,/旧习惯/);
 assert.match(view.text,/corpus\.persona/);
});

test('reader shifts enter the optional view but cannot change the default graph or standalone journey facts',()=>{
 const state={tables:{T_CHAR_DOSSIER:{a:person(20,60),b:{values:{persona_coordinates_json:{自持:20},coordinate_growth_json:{自持:60}}}},
  T_PREF_SCOPES:{p:preference('都市',3,-60)}}};
 const facts=compileTagProjection({state});
 assert.match(facts.text,/character:a｜0–100｜克制20→80、放纵80→20/);
 assert.match(facts.text,/character:b｜克制20→80/);
 assert.doesNotMatch(facts.text,/阅读|径直走完/);
 assert.equal(facts.geometry[0].result.vertices['persona.restrained'].shift,0);
 assert.ok(facts.hits.filter(h=>h.journey).every(h=>h.journey.shift===0));
 const view=compileTagProjection({state,guidance:true});
 assert.match(view.text,/阅读-60/);
 assert.equal(view.geometry[0].result.vertices['persona.restrained'].current,80);
 assert.equal(view.geometry[0].result.vertices['persona.restrained'].shift,-60);
});
test('opposing pins preserve both readings while the shared slot chooses at most one solo direction',()=>{
 const values={persona_coordinates_json:{自持:10,纵意:10},coordinate_growth_json:{自持:70,纵意:70},
  character_tag_ids:['克制','放纵']};
 const view=()=>compileTagProjection({state:{tables:{T_CHAR_DOSSIER:{actor:{values}}}},guidance:true});
 const tied=view();
 assert.equal(tied.hits.filter(h=>h.journey?.active).length,2);
 assert.equal(tied.geometry[0].result.opposites[0].balance,0);
 assert.ok(tied.geometry[0].result.directions.narrative.some(line=>tied.text.includes(line)));
 assert.doesNotMatch(tied.text,/旧习惯|径直走完/);
 values.coordinate_growth_json.纵意=80;
 const stronger=view();
 assert.match(stronger.text,/旧习惯/);
 assert.doesNotMatch(stronger.text,/径直走完/);
});

test('the compact send input and direct preview both discard unknown, forbidden and locked growth before scoring',()=>{
 for(const key of ['persona_coordinates_json','coordinate_growth_json']){
  const actor=person(80,-60);
  actor.states={persona_coordinates_json:'known',coordinate_growth_json:'derived'};
  const state={tables:{T_CHAR_DOSSIER:{actor}},schema:{T_CHAR_DOSSIER:{fields:[{key:'persona_coordinates_json'},{key:'coordinate_growth_json'}]}}};
  assert.ok(ids(compileTagProjection({state})).includes('persona.indulgence'));
  const hidden=()=>{
   const compact=tagProjectionInput(state);
   assert.ok(!Object.hasOwn(compact.tables.T_CHAR_DOSSIER.actor.values,key));
   for(const input of [state,compact])assert.ok(!ids(compileTagProjection({state:input})).includes('persona.indulgence'));
  };
  actor.states[key]='unknown';hidden();actor.states[key]='known';
  const field=state.schema.T_CHAR_DOSSIER.fields.find(f=>f.key===key);
  field.lock_level='D';hidden();delete field.lock_level;
  state.tables.M_ACCESS_RULES={hide:{values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'actor',
   owner_field:key,audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}};
  Object.defineProperty(actor.values,key,{get(){throw Error('private reading touched');}});
  hidden();
 }
});

test('world member lists resolve aliases and old and canonical IDs only once',()=>{
 const source=buildWorldTagPack({id:'harbor',name:'河港',description:'轮渡歇航'});
 source.enabled=true;
 const tag=source.tags[0];
 tag.aliases=['灯塔口'];
 const state={tables:{T_STATIC_WORLDS:{one:{values:{world_tag_ids:['灯塔口',tag.id]}},two:{values:{world_tag_ids:['灯塔口']}}}}};
 const out=compileTagProjection({state,packs:[source]});
 assert.deepEqual(ids(out),[tag.id,tag.id]);
 assert.equal(out.text.split('轮渡歇航').length,2);
});

test('overlays keep old IDs reserved and an unavailable influence cannot revoke an independent biography',()=>{
 const overlay={enabled:true,manifest:{name:'地区',package:'local',namespace:'local',version:'1',schema_version:1,merge_mode:'overlay'},
  tags:[{...registry.tags.get('persona.hedonist'),status:'disabled'},
   {...registry.tags.get('relation.childhood'),label:'竹马',aliases:[]}],axes:[],poles:[],corpora:[],techniques:[],chains:[]};
 const next=createTagRegistry([overlay]);
 assert.equal(next.space.resolveTag('幼驯染'),'relation.childhood');
 assert.equal(next.space.resolveTag('plot.childhood_sweethearts'),'relation.childhood');
 const result=next.space.journey('放纵',{base:{纵意:20},growth:{纵意:60},tags:['及时行乐']});
 assert.equal(result.mix,null);assert.equal(result.current,80);
 assert.equal(result.directions.narrative.length,1);assert.equal(result.directions.aesthetic.length,0);
 assert.throws(()=>createTagRegistry([overlay,{...overlay,tags:[{id:'new.one',label:'幼驯染'}]}]),{code:'TERM_COLLISION'});
});
test('generated world drafts sharing a genre do not claim the same candidate name',()=>{
 const packs=['海港','树林'].map((name,i)=>({...buildWorldTagPack({name,id:'w'+i,genre:'冒险'}),enabled:true}));
 const view=createTagRegistry(packs);
 for(const p of packs)for(const t of p.tags)assert.equal(view.space.resolveTag(t.label),t.id);
});

function bondPack(owners=['character']){
 return {enabled:true,manifest:{package:'bond',name:'双向试验',version:'1',schema_version:1,namespace:'bond'},
  poles:[],axes:[],corpora:[],techniques:[],chains:[],
  dimensions:[{id:'want',label:'接近量',min:0,max:100},{id:'avoid',label:'避开量',min:0,max:100}],
  tags:[{id:'near',label:'靠拢',owners,profile:{want:{target:100,radius:100}}},
   {id:'far',label:'退开',owners,profile:{avoid:{target:100,radius:100}}},
   {id:'tie',label:'进退两难',owners,aliases:['犹疑不定']}],
  graphs:[{id:'bond',label:'双向',owners,vertices:['near','far'],opposites:[['near','far']],
   faces:[{of:['near','far'],min:60,derive:'tie',channel:'narrative',text:'手还扶着门。'}]}]};
}
const bondActor=()=>({values:{persona_coordinates_json:'{"want":20,"avoid":70}',coordinate_growth_json:'{"want":60,"avoid":0}'}});
test('an aligned graph frame shares labels and marks unknown facts without exposing derived concepts or resources',()=>{
 const book=bondPack();
 book.tags[0].resources={corpora:['near.hint']};
 book.corpora.push({id:'near.hint',label:'提示',full:'把门推开',brief:'推门'});
 const actor=bondActor();
 actor.values.character_tag_ids=['near'];
 const second=bondActor();
 second.values.coordinate_growth_json={avoid:-10};
 const state={tables:{T_CHAR_DOSSIER:{one:actor,two:second}}};
 const result=compileTagProjection({state,packs:[book]});
 assert.match(result.text,/0–100｜靠拢、退开\ncharacter:one｜20→80、70\ncharacter:two｜\?、70→60/);
 assert.doesNotMatch(result.text,/双向|推得|进退两难|手还扶着门|把门推开/);
 assert.equal(result.resources.length,0);
 const guided=compileTagProjection({state,packs:[book],guidance:true});
 assert.match(guided.text,/进退两难/);
 assert.match(guided.text,/手还扶着门/);
 assert.match(guided.text,/把门推开/);
});
test('a saved graph projects active subjects at each tier without storing or accepting a derived pin',()=>{
 const book=bondPack(),actor=bondActor();
 actor.values.character_tag_ids=['犹疑不定','tie'];
 const state={tables:{T_STATIC_WORLDS:{world:{values:{tag_pack_json:JSON.stringify(book),tag_pack_status:'enabled'}}},
  T_CHAR_DOSSIER:{actor,absent:bondActor()},
  T_PREF_SCOPES:{fake:preference('进退两难',3,75)}}};
 const initial=structuredClone(state);
 for(const tier of ['brief','full','coordinate_only']){
  const out=compileTagProjection({state,activeCharacterIds:['actor'],tier,guidance:true});
  assert.deepEqual(out.geometry.map(({id,source})=>[id,source]),[['bond',{owner:'character',subject:'actor'}]]);
  const [{result}]=out.geometry;
  assert.equal(result.vertices.tie.current,70);
  assert.equal(result.vertices.tie.derived,true);
  assert.match(out.text,/character:actor.*靠拢20→80/);
  assert.match(out.text,/退开70/);
  assert.doesNotMatch(out.text,/absent/);
  assert.equal(out.text.split('手还扶着门。').length,tier==='coordinate_only'?1:2);
  assert.deepEqual(out.hits,[]);
  assert.deepEqual(out.resources,[]);
  assert.deepEqual(compileTagProjection({state:tagProjectionInput(state),activeCharacterIds:['actor'],tier,guidance:true}),out);
 }
 assert.deepEqual(state,initial);
 delete actor.values.coordinate_growth_json;
 const unobserved=compileTagProjection({state,activeCharacterIds:['actor']});
 assert.deepEqual(unobserved.geometry,[]);
 assert.deepEqual(unobserved.hits,[]);
 assert.doesNotMatch(unobserved.text,/手还扶着门|进退两难/);
});

test('graph scores are computed once for each eligible subject, even with equal record IDs and ordinary trajectories',()=>{
 const book=bondPack(['character','relation']);
 book.tags[0].trajectory={auto:true,min:60,directions:[{channel:'narrative',text:'抬手又停住。'},
  {channel:'narrative',text:'手还扶着门。'}]};
 const registry=createTagRegistry([book]);
 const calls=[],graphs=registry.space.graphs,plan=graphs.get('bond');
 graphs.set('bond',{...plan,score(input){calls.push(input);return plan.score(input);}});
 const space=Object.create(registry.space,{graphs:{value:graphs}});
 const observed=Object.create(registry,{space:{value:space}});
 const state={tables:{T_CHAR_DOSSIER:{same:bondActor(),other:bondActor()},
  T_DYN_RELATION_AXES:{same:{values:{relation_coordinates_json:{want:30,avoid:90},relation_growth_json:{want:60,avoid:0}}}}}};
 const out=compileTagProjection({state,registry:observed,activeCharacterIds:['same'],guidance:true});
 assert.equal(calls.length,2);
 assert.deepEqual(out.geometry.map(({source,result})=>[source.owner,source.subject,result.vertices.tie.current]),
  [['character','same',70],['relation','same',90]]);
 assert.equal(out.text.split('手还扶着门。').length,3);
 assert.equal(out.text.split('抬手又停住。').length,3);
 for(const owner of ['character','relation'])assert.ok(out.text.includes(owner+':same'));
});

test('graphs cannot borrow hidden growth, another subject or an unregistered owner',()=>{
 const actor=bondActor(),book=bondPack();
 const state={tables:{T_CHAR_DOSSIER:{only:actor},T_DYN_RELATION_AXES:{other:{values:{
  relation_coordinates_json:{want:30,avoid:90},relation_growth_json:{want:60,avoid:0}}}}},
  schema:{T_CHAR_DOSSIER:{fields:[{key:'persona_coordinates_json'},{key:'coordinate_growth_json'}]}}};
 const view=()=>compileTagProjection({state,packs:[book]});
 assert.deepEqual(view().geometry.map(x=>x.source.owner),['character']);
 actor.states={persona_coordinates_json:'known',coordinate_growth_json:'unknown'};
 assert.deepEqual(view().geometry,[]);
 actor.states.coordinate_growth_json='known';
 state.tables.M_ACCESS_RULES={hide:{values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'only',
  owner_field:'coordinate_growth_json',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}};
 Object.defineProperty(actor.values,'coordinate_growth_json',{get(){throw Error('denied growth read');}});
 assert.deepEqual(view().geometry,[]);
});

test('graph identifiers stay unique across packs, including overlays',()=>{
 const book=bondPack(),extra={...book,manifest:{...book.manifest,package:'other',merge_mode:'overlay'},tags:[],dimensions:[]};
 assert.throws(()=>createTagRegistry([book,extra]),{code:'TAG_GRAPH'});
 assert.throws(()=>createTagRegistry([{...book,graphs:[...book.graphs,...book.graphs]}]),{code:'TAG_GRAPH'});
 assert.ok(validateExtensionPack({...book,graphs:{}}).length);
 assert.equal(createTagRegistry([book,{...extra,enabled:false}]).space.graphs.has('bond'),true);
});

test('a graph with tag-only vertices never infers a pin from a different subject or a private roster',()=>{
 const book=bondPack();
 for(const tag of book.tags)delete tag.profile;
 const state={tables:{T_CHAR_DOSSIER:{
  one:{values:{character_tag_ids:'{"靠拢":3,"退开":4}'}},
  two:{values:{character_tag_ids:{near:4,tie:4}}},
  private:{values:{character_tag_ids:{near:4,far:4}},states:{character_tag_ids:'unknown'}},
  missing:{values:{}}
 }}};
 const compact=tagProjectionInput(state);
 const run=state=>compileTagProjection({state,packs:[book],guidance:true});
 const out=run(state);
 assert.deepEqual(run(compact),out);
 assert.deepEqual(out.geometry.map(x=>[x.source.subject,x.result.vertices.tie.current]),[['one',75],['two',0]]);
 assert.equal(out.text.split('手还扶着门。').length,2);
 assert.ok(!ids(out).includes('tie'));
 assert.equal(out.geometry[0].result.vertices.near.base,null);
 assert.equal(out.geometry[0].result.vertices.near.delta,null);
 book.tags[0].profile={want:{target:100,radius:100}};
 const partial=run(state);
 assert.equal(partial.geometry.length,2);
 for(const {result} of partial.geometry){
  assert.deepEqual(Object.keys(result.vertices),['far']);
  assert.deepEqual(result.opposites,[]);
 }
 assert.doesNotMatch(partial.text,/手还扶着门。/);
});

test('two graphs share a compact subject line and never repeat a face cue or alter either measurement',()=>{
 const book=bondPack(),[first]=book.graphs;
 book.graphs.push({...first,id:'distance',label:'行动距离',faces:[{of:['near','far'],min:60,channel:'setting',text:'手还扶着门。'}]});
 const state={tables:{T_CHAR_DOSSIER:{one:bondActor()}}};
 const out=compileTagProjection({state,packs:[book],guidance:true});
 assert.equal(out.geometry.length,2);
 assert.equal(out.text.split('手还扶着门。').length,2);
 assert.match(out.text,/character:one.*双向.*行动距离/);
 assert.deepEqual(out.geometry[1].result.directions.setting,['手还扶着门。']);
});
