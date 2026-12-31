import test from 'node:test';
import assert from 'node:assert/strict';
import {createTagSpace} from '../engine/tag-space.mjs';
import {compileTagGraph} from '../engine/tag-graph.mjs';
import {createDimensions} from '../engine/dimensions.mjs';

function measured(profiles){
 const dimensions=createDimensions(['a','b'].map(id=>({id,label:id,min:0,max:100,aliases:[id.toUpperCase()]})));
 const calls=[],graph=compileTagGraph({id:'trace',label:'轨迹',vertices:Object.keys(profiles)},{
  resolveTag:k=>k,label:k=>k,resolveDimension:dimensions.resolve,clamp:dimensions.clamp,
  profile(id){
   const profile=dimensions.compile(profiles[id]);
   return {ids:profile.ids,score(row){calls.push(id);return profile.score(row);}};
  }
 });
 return {graph,calls};
}

test('256 time points retain every turn with three actual profile evaluations, scoped to one trace',()=>{
 const {graph,calls}=measured({left:{a:{target:100,radius:100}},right:{b:{target:100,radius:100}}});
 const base={A:10,b:20};
 const history=Array.from({length:256},(_,at)=>({at,growth:{a:at%2*10,b:0}}));
 const trip=graph.trace({base,history});
 assert.equal(trip.frames.length,256);
 assert.deepEqual(calls,['left','right','left']);
 assert.deepEqual([trip.motion.left.turns,trip.motion.left.travel,trip.motion.right.travel],[254,2550,0]);
 calls.length=0;
 base.A=30;
 delete history.at(-1).growth.a;
 const next=graph.trace({base,history});
 assert.equal(next.frames[0].result.vertices.left.current,30);
 assert.equal(next.last.vertices.left,undefined);
 assert.equal(next.motion.left,undefined);
 assert.equal(next.last.vertices.right.current,20);
 assert.equal(trip.last.vertices.left.current,20);
 assert.equal(calls.filter(k=>k==='right').length,1);
});

test('equivalent base, current and observer readings reuse only the same profile and complete inputs',()=>{
 const {graph,calls}=measured({rise:{a:{target:100,radius:100}},fall:{a:{target:0,radius:100}},
  both:{a:{target:100,radius:100},b:{target:100,radius:100}}});
 const base={a:80,b:20},growth={a:20,b:0};
 const {vertices}=graph.score({base,growth,offset:{A:-20}});
 assert.deepEqual(calls,['rise','rise','fall','fall','both','both']);
 assert.deepEqual([vertices.rise.current,vertices.rise.effective,vertices.fall.effective],[100,80,20]);
 calls.length=0;
 const trip=graph.trace({base,history:[{at:1,growth},{at:2,growth:{A:20,b:20}},
  {at:3,growth:{a:30,b:0}},{at:4,growth:{a:20}}]});
 assert.deepEqual(trip.frames.map(f=>f.result.vertices.both?.current),[60,70,60,undefined]);
 assert.equal(calls.filter(k=>k==='rise').length,2);
 assert.equal(calls.filter(k=>k==='fall').length,2);
});

test('six directions preserve names, scale and ordered changes in all three representations',t=>{
 const inputs=[
  ['靠近',60,20],['退开',30,40],['信任',30,0],
  ['戒备',80,-40],['克制',65,-10],['放纵',0,100]
 ];
 const dimensions=inputs.map((_,i)=>({id:'x'+i,label:'读数'+i,min:0,max:100}));
 const tags=inputs.map(([label],i)=>({id:'t'+i,label,profile:{[dimensions[i].id]:{target:100,radius:100}}}));
 const space=createTagSpace({dimensions,tags,graphs:[{id:'bond',label:'六向',vertices:tags.map(tag=>tag.id)}]});
 const plan=space.graph('bond');
 const readings=index=>Object.fromEntries(dimensions.map(({id},i)=>[id,inputs[i][index]]));
 const result=plan.score({base:readings(1),growth:readings(2)});
 const changes=inputs.map(([label,from,delta])=>[label,from,from+delta]);
 const brief='0至100｜'+changes.map(([label,a,b])=>label+a+(a===b?'':'到'+b)).join('、');
 const graph=plan.render(result,{limit:6,prose:false});
 const prose='各项取值范围均为0到100。'+changes.map(([label,a,b])=>
  label+(a===b?'保持在'+a:'由'+a+'变为'+b)).join('，')+'。';

 // Decode the strings alone, with no lookup of the six names or their order.
 // In the two short forms a single reading means the value did not change.
 function check(name,text,header,separator,item){
  const [,low,high,body]=text.match(header);
  const decoded=body.split(separator).map(part=>{
   const [,label,first,last]=part.match(item);
   return [label,Number(first),Number(last??first)];
  });
  assert.deepEqual({range:[Number(low),Number(high)],changes:decoded},{range:[0,100],changes},name);
  t.diagnostic(name+' · '+[...text].length+' code points · '+Buffer.byteLength(text,'utf8')+' UTF-8 bytes');
 }
 check('短中文',brief,/^(\d+)至(\d+)｜(.+)$/u,'、',/^(\p{Script=Han}+)(\d+)(?:到(\d+))?$/u);
 check('紧凑图',graph,/^(\d+)–(\d+)｜(.+)$/u,'、',/^(\p{Script=Han}+)(\d+)(?:→(\d+))?$/u);
 check('自然语言',prose,/^各项取值范围均为(\d+)到(\d+)。(.+)。$/u,'，',/^(\p{Script=Han}+?)(?:由|保持在)(\d+)(?:变为(\d+))?$/u);
 t.diagnostic('Only exact text sizes and deterministic decoding were checked. No tokenizer or model was run.');
});

function cube(change={}){
 const names=['东门','西门','南街','北街','钟楼','港区','学校','驿站'];
 const dimensions=names.map((n,i)=>({id:'q'+i,label:n+'客流',min:0,max:100}));
 const tags=names.map((label,i)=>({id:'v'+i,label,profile:{['q'+i]:{target:100,radius:100}}}));
 const vertices=tags.map(t=>t.id);
 const layout=Object.fromEntries(vertices.map((id,i)=>[id,[1,2,4].map(bit=>i&bit?1:-1)]));
 const spec={id:'town',label:'城里的人',vertices,layout,complete:true,
  lines:[{from:'东门',via:['南街'],to:'北街'}],opposites:[['东门','北街']],
  faces:[{of:['crowd','钟楼'],derive:'peak',min:60},
   {of:['东门','北街'],derive:'crowd',min:60,channel:'setting',text:'来往的车在拐角排成两行。'}],...change};
 return createTagSpace({dimensions,tags:[...tags,{id:'peak',label:'拥堵'},{id:'crowd',label:'对流'}],graphs:[spec]});
}
test('the same endpoint preserves eight independent readings, intermediate line points and different routes',()=>{
 const space=cube(),graph=space.graph('城里的人');
 const fields=n=>Object.fromEntries(graph.dimensions.map(k=>[k,n]));
 const base=fields(75),growth=fields(0);
 const path=n=>graph.trace({base,history:[{at:2,growth},{at:3,growth:{...growth,q0:n}},{at:10,growth}]});
 const trip=path(20),still=path(0);
 assert.deepEqual(trip.last,still.last);
 assert.equal(trip.frames.length,3);
 assert.deepEqual(trip.motion.v0,{net:0,travel:40,turns:1,step:-20,changes:[20,-20]});
 assert.equal(still.motion.v0.travel,0);
 assert.match(graph.renderTrace(trip),/东门折返1次，累计变化40，最近-20/);
 assert.doesNotMatch(graph.renderTrace(still),/折返/);
 assert.equal(Object.keys(trip.last.positions).length,8);
 assert.deepEqual(trip.last.positions.v0,[-.75,-.75,-.75]);
 assert.deepEqual(trip.last.lines[0].point,[-1,1,-1]);
 assert.equal(trip.last.lines[0].shape.length,3);
 assert.deepEqual(trip.last.opposites[0],{a:'v0',b:'v3',balance:0,overlap:75});
 const low=graph.score({base:fields(5),growth});
 assert.equal(low.opposites[0].balance,0);assert.equal(low.opposites[0].overlap,5);
 assert.equal(low.vertices.crowd.current,0);assert.equal(trip.last.vertices.peak.current,75);
 assert.equal(graph.score({base:fields(0),growth}).lines[0].point,null);
 assert.equal(space.strength('拥堵',['peak']),null);
 assert.equal(graph.trace({base,history:[{at:1,growth},{at:1,growth}]}),null);
 assert.equal(graph.trace({base,history:[{at:1,growth},{at:3,growth:{}}]}),null);
 assert.equal(graph.score({base,growth,offset:{q0:-75}}).vertices.crowd.current,75);
 assert.equal(graph.score({base:fields(5),growth,offset:fields(80)}).vertices.crowd.current,0);
});
test('reciprocal edges are simultaneous, derived cycles rejected, hidden source never counts as zero',()=>{
 const graph=cube({complete:false,edges:[{from:'v0',to:'v1',weight:50},{from:'v1',to:'v0',weight:-25}]}).graph('town');
 const base={q0:80,q1:40},growth={q0:0,q1:0};
 const result=graph.score({base,growth});
 assert.equal(result.vertices.v1.effective,80);
 assert.equal(result.vertices.v0.effective,70);
 assert.deepEqual(result.edges.map(e=>e.contribution).sort((a,b)=>a-b),[-10,40]);
 const unseen=graph.score({base,growth:{q0:0}});
 assert.equal(unseen.vertices.v0.effective,null);assert.equal(unseen.vertices.v1,undefined);
 assert.equal(unseen.vertices.crowd,undefined);
 for(const patch of [
  {edges:[{from:'v0',to:'v0',weight:1}]},
  {edges:[{from:'v0',to:'v1',weight:1},{from:'东门',to:'西门',weight:1}]},
  {layout:{v0:[0,0]}},{lines:[{from:'v1',via:['v1'],to:'v2'}]},
  {faces:[{of:['peak','v1'],derive:'crowd'},{of:['crowd','v1'],derive:'peak'}]},
  {faces:[{of:['v0','v1'],derive:'v0'}]},{faces:[{of:['v0','v1'],text:'{{secret}}',channel:'setting'}]}
 ])assert.throws(()=>cube(patch),{code:'TAG_GRAPH'});
});

test('town and market share the same names once, independent of layout, suggestions and observer',()=>{
 const graph=cube({complete:false,edges:[{from:'v0',to:'v3',weight:10}]}).graph('town');
 const base={q0:20,q3:75,q4:80},growth={q4:0,q3:0,q0:55};
 const result=graph.score({base,growth,offset:{q3:-30}});
 const market=graph.score({base:{q4:0,q0:10},growth:{q0:0,q4:0}});
 assert.equal(graph.renderFrame([{subject:'港城',result},{subject:'早市',result:market}]),
  '0–100｜东门、北街、钟楼\n港城｜20→75、75、80\n早市｜10、?、0');
 assert.equal(graph.render(result),graph.render(graph.score({base,growth})));
 assert.equal(graph.render(result),'0–100｜东门20→75、北街75、钟楼80');
 const inferred=graph.render(result,{layer:'model'});
 assert.match(inferred,/推得对流/);assert.match(inferred,/联动\+7\.5/);
 assert.doesNotMatch(inferred,/来往|阅读/);
 assert.match(graph.render(result,{layer:'view'}),/阅读-30/);
 assert.match(graph.render(result,{prose:true}),/来往的车/);
 assert.throws(()=>graph.renderFrame([{subject:'港城',result},{subject:'港城',result:market}]),{code:'TAG_GRAPH'});
});

test('four paired tendencies have eight independent readings; a shared concept does not determine a path or a motive',()=>{
 const pairs=[['克制','放纵'],['靠近','退开'],['信任','戒备'],['坦白','隐瞒']];
 const dimensions=pairs.flat().map((label,i)=>({id:'x'+i,label:label+'读数',min:0,max:100}));
 const tags=pairs.flat().map((label,i)=>({id:'v'+i,label,profile:{['x'+i]:{target:100,radius:100}}}));
 const plan=createTagSpace({dimensions,tags:[...tags,{id:'both',label:'双端高'}],graphs:[{
  id:'choice',label:'取舍',vertices:tags.map(t=>t.id),opposites:pairs,complete:true,
  faces:[{of:pairs[0],min:70,derive:'both'}]
 }]}).graph('choice');
 const base={x0:80,x1:80,x2:60,x3:40,x4:50,x5:65,x6:75,x7:25};
 const zero=Object.fromEntries(Object.keys(base).map(k=>[k,0]));
 function observe(scores){
  const first=scores[0];
  const history=scores.map((n,at)=>({at,growth:{...zero,x1:n-first}}));
  const trip=plan.trace({base:{...base,x1:first},history});
  const m=trip.motion.v1;
  const current=tags.map(t=>trip.last.vertices[t.id].current);
  assert.deepEqual(current,Object.values(base));
  assert.equal(trip.last.vertices.both.current,80);
  assert.deepEqual(trip.last.opposites[0],{a:'v0',b:'v1',balance:0,overlap:80});
  assert.deepEqual(trip.last.directions.narrative,[]);
  return [m.net,m.travel,m.turns,m.step];
 }
 assert.deepEqual(observe([20,50,80]),[60,60,0,30]);
 assert.deepEqual(observe([80,80,80]),[0,0,0,0]);
 assert.deepEqual(observe([80,20,80]),[0,120,1,60]);
 const view=plan.score({base,growth:zero,offset:{x1:-50}});
 assert.deepEqual([view.vertices.v1.current,view.vertices.v1.effective,view.vertices.both.current],[80,30,80]);
 const low=plan.score({base:{...base,x0:5,x1:5},growth:zero});
 assert.deepEqual([low.opposites[0].balance,low.opposites[0].overlap,low.vertices.both.current],[0,5,0]);
 const privateRow={...base};delete privateRow.x1;
 assert.equal(plan.score({base:privateRow,growth:zero}),null);
});
