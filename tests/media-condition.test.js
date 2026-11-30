import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeMediaCondition} from '../tables/media-condition.mjs';

const cells=[{key:'age',type:'INTEGER',choices:[]},{key:'relation',type:'ENUM',choices:['陌生','熟识','亲密','伴侣']},{key:'note',type:'TEXT',choices:[]}];
const condition=row=>({name:'时期',active:{combine:'all',rows:[row]},expiry:{combine:'all',rows:[]},policy:{chance:100}});

test('numeric age remains a native comparison and ordered relationship stages expand without lexical comparison',()=>{
 assert.equal(normalizeMediaCondition(condition({cell:'age',comparator:'lt',kind:'number',value:18}),cells).active.rows[0].comparator,'lt');
 const result=normalizeMediaCondition(condition({cell:'relation',comparator:'lt',kind:'text',value:'亲密'}),cells);assert.equal(result.active.combine,'any');assert.deepEqual(result.active.rows.map(row=>[row.comparator,row.value]),[['eq','陌生'],['eq','熟识']]);
 assert.deepEqual(normalizeMediaCondition(condition({cell:'relation',comparator:'ge',kind:'text',value:'亲密'}),cells).active.rows.map(row=>row.value),['亲密','伴侣']);
});

test('unordered custom text and unsafe mixed ordered groups fail closed',()=>{
 assert.throws(()=>normalizeMediaCondition(condition({cell:'note',comparator:'lt',kind:'text',value:'x'}),cells),/有序|枚举/);
 const input=condition({cell:'relation',comparator:'lt',kind:'text',value:'亲密'});input.active.rows.push({cell:'age',comparator:'lt',kind:'number',value:18});assert.throws(()=>normalizeMediaCondition(input,cells),/独占一个条件组/);
});
