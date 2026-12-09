import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {migrateClassNames} from '../tools/class-name-map.mjs';

const source=`const FORMAT='tisya.social-preview.v1';\nconst PHONE='tisya.phone-life/1';\nconst node=document.createElement('div');node.className='world-title drawer-toggle drawer-content drawer-icon';`;
const assertMigration=output=>{
 assert.match(output,/tisya\.social-preview\.v1/);assert.match(output,/tisya\.phone-life\/1/);
 assert.match(output,/tisya-world-title/);assert.doesNotMatch(output,/tisya\.tisya-/);
 assert.match(output,/drawer-toggle drawer-content drawer-icon/);
};

test('JavaScript class migration preserves protocol namespaces',()=>assertMigration(migrateClassNames(source)));

test('phone build class migration uses the same protocol namespace guard',()=>{
 const code="import importlib.util;spec=importlib.util.spec_from_file_location('build_phone','tools/build-phone.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);print(m.migrate_class_names("+JSON.stringify(JSON.stringify(source))+'))';
 assertMigration(execFileSync('python3',['-c',code],{cwd:process.cwd(),encoding:'utf8'}));
});
