import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import preferenceOptions from '../engine/preference-options.json' with {type:'json'};
import baselineDocument from '../docs/engineering/ui-integration-baseline.json' with {type:'json'};
import preset from '../presets/Tisya.json' with {type:'json'};
import {interfaceSnapshot,validateInterfaceSettings} from '../tables/interface-config.js';

test('the UI baseline retains every current Matrix table, field, alias and preference group',()=>{
 // Preserve the November audit as recorded and pin every later dossier field in order.
 const added=['summary','signature_quote','form_variants','current_form','current_thought',
  'current_location_ref','current_sub_location','archive_links','divine_residence','birthday_note'];
 const expected=baselineDocument.matrix.tables.map(table=>({id:table.id,
  fields:[...table.fields.map(field=>field.key),...(table.id==='T_CHAR_DOSSIER'?added:[])],
  aliases:table.aliases.map(field=>field.key)}));
 const tables=catalog.tables.map(table=>({id:table.id,fields:table.fields.filter(field=>!field.alias_of).map(field=>field.key),aliases:table.fields.filter(field=>field.alias_of).map(field=>field.key)}));
 assert.equal(tables.length,baselineDocument.matrix.table_count);
 assert.equal(tables.reduce((sum,table)=>sum+table.fields.length,0),baselineDocument.matrix.non_alias_field_count+added.length);
 assert.equal(tables.reduce((sum,table)=>sum+table.aliases.length,0),baselineDocument.matrix.alias_field_count);
 assert.deepEqual(tables,expected);
 assert.equal(preferenceOptions.groups.length,baselineDocument.preferences.group_count);
 assert.equal(preset.prompts.length,baselineDocument.preset.prompt_count);
 assert.equal(preset.prompts.filter(prompt=>prompt.enabled!==false).length,baselineDocument.preset.enabled);
});

test('every audited capability family has a four-destination assignment and an existing implementation',()=>{
 assert.equal(baselineDocument.capabilities.rows.length,baselineDocument.capabilities.family_count);
 for(const row of baselineDocument.capabilities.rows){
  assert(['play','resources','output','appearance','data'].includes(row.target),row.id);
  assert(['native-delegated','tisya-shared-service'].includes(row.implementation),row.id);
  assert(row.destination,row.id);
 }
});

test('night mode lives in the existing interface settings snapshot and rejects non-boolean values',()=>{
 const source={联系人分组:{},界面夜间模式:true};
 assert.equal(interfaceSnapshot(source).value.界面夜间模式,true);
 assert.equal(validateInterfaceSettings(source),source);
 assert.throws(()=>validateInterfaceSettings({...source,界面夜间模式:'yes'}),/界面开关无效/);
});
