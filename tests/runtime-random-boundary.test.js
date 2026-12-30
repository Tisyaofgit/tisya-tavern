import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import {materials} from '../engine/materials.mjs';

function runtime(formulas={x:'DICE(100)',y:'GET("T#r.x")+2'}){
 const e=new Runtime();
 e.registerTable('T',['x','y','base','sides'].map(key=>({key,type:'NUMBER'})));
 e.newRecord('T',{x:123456,y:234567,base:5,sides:100},'r');
 e.record('T','r').formulas=formulas;
 return e;
}
const pending={code:'FORMULA_DRAW_REQUIRED'};
const settle=(e,id='a')=>e.transaction(id,{cell:'x'},()=>e.settleFormula('T#r.x'));

test('unsettled reads, recalc and material projections hide stale results without allocating a generator',()=>{
 for(const order of [['x','y'],['y','x']]){
  const e=runtime();
  for(const key of order)assert.throws(()=>e.get('T#r.'+key),pending);
  assert.throws(()=>e.expression('DICE(100)'),pending);
  assert.throws(()=>e.settleFormula('T#r.x'),{code:'FORMULA_TRANSACTION_REQUIRED'});
  for(const strict of [true,false]){
   const errors=e.recalculate(strict);
   for(const key of order){
    assert.equal(errors['T/r/'+key].code,pending.code);
    assert.equal(e.record('T','r').states[key],'unknown');
    assert.equal(e.record('T','r').values[key],null);
   }
  }
  const packet=materials(e);
  assert.match(packet.tisya_material_task_material,/x=\?；y=\?/);
  assert.doesNotMatch(JSON.stringify(packet),/123456|234567/);
  assert.equal(e.data.runtime.rng_state,undefined);
  assert.equal(e.data.runtime.revision,0);
  assert.deepEqual(e.data.runtime.receipts,{});
  assert.equal(e.randomReport().drawn,0);
  assert.ok(e.randomReport().pending>0);
  assert.equal(settle(e).result,50);
 }
});

test('a field draws once per operation, then uses its receipt across retries, reads and restart',()=>{
 const e=runtime();
 const first=e.transaction('a',{cell:'x'},()=>[e.settleFormula('T#r.x'),e.settleFormula('T#r.x')]);
 assert.deepEqual(first.result,[50,50]);
 assert.equal(first.formula_draws.length,1);
 assert.equal(e.randomReport().drawn,1);
 const state=structuredClone(e.data.runtime.rng_state);
 const reopened=new Runtime(JSON.parse(JSON.stringify(e.data)));
 const replay=settle(reopened);
 assert.deepEqual(replay,{status:'REPLAY',receipt:first});
 assert.deepEqual(reopened.randomReport(),{drawn:0,reused:0,pending:0,failed:0});
 assert.throws(()=>reopened.transaction('a',{cell:'y'},()=>{}),{code:'OPERATION_CONFLICT'});
 assert.equal(reopened.get('T#r.y'),52);
 assert.equal(reopened.get('T#r.x'),50);
 assert.deepEqual(reopened.recalculate(),{});
 assert.match(materials(reopened).tisya_material_task_material,/x=50；y=52/);
 assert.deepEqual(reopened.data.runtime.rng_state,state);
 assert.equal(reopened.data.runtime.revision,1);
 assert.ok(reopened.randomReport().reused>0);
 assert.equal(settle(reopened,'b').result,98);
 assert.equal(reopened.get('T#r.y'),100);
});

test('replay uses the accepted dice with current operands, never changed formulas, sides, fields or fabricated metadata',()=>{
 const formula='dice(GET("T#r.sides"))+GET("T#r.base")';
 const e=runtime({x:formula});
 const record=e.record('T','r');
 record.metadata.x={gauge_max:999};
 assert.equal(settle(e).result,55);
 assert.equal(record.metadata.x.gauge_max,999);
 assert.doesNotMatch(JSON.stringify(record.metadata),/GET|T#r/);
 const state=structuredClone(e.data.runtime.rng_state);
 const edit=e.transaction('set',{},()=>e.set('T#r.base',8));
 assert.equal(edit.status,'COMMITTED');
 assert.equal(e.get('T#r.x'),58);
 assert.equal(edit.formula_draws,undefined);
 for(const tamper of [
  (r)=>{r.formulas.x=formula+'+2';},
  (r)=>{r.values.sides=101;},
  (r)=>{r.metadata.x.formula_draw.draws[0].value=10;},
  (r)=>{r.metadata.x.formula_draw.operation='set';},
  (r,data)=>{delete data.runtime.receipts.a;},
  (r,data)=>{data.runtime.receipts.a.status='FAILED';},
  (r,data)=>{data.runtime.receipts.a.formula_draws=[];}
 ]){
  const changed=new Runtime(e.data);
  tamper(changed.record('T','r'),changed.data);
  assert.throws(()=>changed.get('T#r.x'),pending);
  assert.deepEqual(changed.data.runtime.rng_state,state);
 }
 record.formulas.y=formula;
 record.metadata.y=structuredClone(record.metadata.x);
 assert.throws(()=>e.get('T#r.y'),pending);
 assert.deepEqual(e.data.runtime.rng_state,state);
});

test('failed, caught and rolled back draws consume no dice and cannot leak provisional evidence',()=>{
 const e=runtime({x:'DICE(100)/0'});
 const failed=e.transaction('broken',{},()=>{try{e.settleFormula('T#r.x');}catch{return 1;}});
 assert.equal(failed.status,'FAILED');
 assert.equal(failed.error.code,'FORMULA_DIV_ZERO');
 assert.equal(e.data.runtime.rng_state,undefined);
 assert.equal(e.record('T','r').metadata.x,undefined);
 assert.equal(e.data.runtime.receipts.broken,undefined);
 assert.deepEqual(e.randomReport(),{drawn:0,reused:0,pending:0,failed:1});
 e.record('T','r').formulas.x='DICE(100)';
 assert.equal(settle(e).result,50);
 const before=structuredClone(e.data);
 const rollback=e.transaction('b',{cell:'x'},()=>{e.settleFormula('T#r.x');throw Error('stop');});
 assert.equal(rollback.status,'FAILED');
 assert.deepEqual(e.data.tables,before.tables);
 assert.deepEqual(e.data.runtime.rng_state,before.runtime.rng_state);
 assert.deepEqual(e.data.runtime.receipts,before.runtime.receipts);
 assert.equal(e.get('T#r.x'),50);
 assert.equal(settle(e,'b').result,98);
 assert.equal(e.randomReport().drawn,2);
 assert.equal(e.randomReport().failed,2);
});

test('an explicit target does not authorize its dependencies and IFERROR cannot assert a missing observation',()=>{
 const e=runtime({x:'DICE(100)',y:'IFERROR(GET("T#r.x"),10)+DICE(100)'});
 assert.throws(()=>e.get('T#r.y'),pending);
 assert.throws(()=>e.expression('IFERROR(DICE(100),3)'),pending);
 assert.equal(e.expression('IFERROR(2/0,3)'),3);
 assert.equal(e.expression('IF(FALSE,DICE(100),7)'),7);
 assert.equal(e.expression('"DICE(100)"'),'DICE(100)');
 assert.equal(e.transaction('bad',{},()=>e.settleFormula('T#r.y')).status,'FAILED');
 assert.equal(e.data.runtime.rng_state,undefined);
 const both=e.transaction('both',{},()=>[e.settleFormula('T#r.x'),e.settleFormula('T#r.y')]);
 assert.deepEqual(both.result,[50,148]);
 assert.equal(both.formula_draws.length,2);
 assert.equal(new Runtime(e.data).get('T#r.y'),148);
});

test('existing action and standalone roll semantics remain, unrelated commits skip unresolved cells',()=>{
 const e=runtime(),control=new Runtime();
 const a=e.transaction('action',{},()=>[e.roll(100),e.expression('DICE(100)')]);
 assert.deepEqual(a.result,[control.roll(100),control.roll(100)]);
 assert.equal(a.formula_draws,undefined);
 assert.equal(e.randomReport().drawn,2);
 assert.equal(e.record('T','r').states.y,'unknown');
 assert.deepEqual(e.transaction('action',{},()=>assert.fail()),{status:'REPLAY',receipt:a});
 assert.deepEqual(e.data.runtime.rng_state,control.data.runtime.rng_state);
 assert.equal(e.roll(100),control.roll(100));
 const snapshot=e.randomReport();
 snapshot.drawn=42;
 assert.equal(e.randomReport().drawn,2);
 assert.ok(Object.values(e.randomReport()).every(Number.isSafeInteger));
});

test('multiple dice replay independently and a later invalidating edit rolls the entire settlement back',()=>{
 const e=runtime({x:'DICE(100)+DICE(GET("T#r.sides"))'});
 const failed=e.transaction('a',{cell:'x'},()=>{
  e.settleFormula('T#r.x');
  e.set('T#r.sides',6);
 });
 assert.equal(failed.status,'FAILED');
 assert.equal(failed.error.code,'FORMULA_DRAW_INVALIDATED');
 assert.equal(e.data.runtime.rng_state,undefined);
 assert.equal(e.get('T#r.sides'),100);
 assert.equal(settle(e).result,148);
 assert.equal(e.randomReport().drawn,2);
 const reopened=new Runtime(e.data);
 assert.equal(reopened.get('T#r.x'),148);
 assert.equal(reopened.randomReport().reused,2);
 assert.deepEqual(reopened.data.runtime.rng_state,e.data.runtime.rng_state);
});

test('the other IF branch cannot borrow a roll with identical sides',()=>{
 const e=runtime({x:'IF(GET("T#r.base")>0,DICE(100),DICE(100))'});
 assert.equal(settle(e).result,50);
 const state=structuredClone(e.data.runtime.rng_state);
 assert.equal(e.transaction('switch',{},()=>e.set('T#r.base',0)).status,'COMMITTED');
 assert.equal(e.record('T','r').states.x,'unknown');
 assert.throws(()=>e.get('T#r.x'),pending);
 assert.deepEqual(e.data.runtime.rng_state,state);
 assert.equal(settle(e,'b').result,98);
 assert.equal(new Runtime(e.data).get('T#r.x'),98);
});
