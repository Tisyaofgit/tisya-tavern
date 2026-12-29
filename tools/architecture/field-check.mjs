// Inspect the existing authorized projection with a synthetic overlapping roster.
// No template, generated text, or fixture value is exported.
import assert from 'node:assert/strict';
import catalog from '../../engine/catalog.json' with {type:'json'};
import {initializeState, inspectMaterials, materials} from '../../engine/materials.mjs';
import {renderBlocks} from '../../engine/material-render.mjs';
import {Runtime} from '../../engine/runtime.mjs';
import {combineDossiers} from '../../engine/dossier-routing.mjs';

const D='T_CHAR_DOSSIER';
const e=new Runtime(initializeState(catalog));
const tables=Object.values(e.data.schema);
const profile=e.data.schema[D].fields;
const ageToken='fixture-age',typeToken='fixture-type';
e.newRecord('T_TYPE_ARCHETYPES',{name:'人类'},typeToken);
e.newRecord(D,{name:'1',gender:'男',age_raw:ageToken,species_archetype_ref:typeToken},'p');
e.newRecord('M_QUANTITIES',{owner_table:D,owner_row_uuid:'p',owner_field:'age_raw',value:5},ageToken);
e.newRecord(D,{name:'1',gender:'女'},'q');
for(const id of ['p','q'])e.newRecord('T_SYS_ENTITIES',{name:'1',kind:'character'},id);

for(const user of ['p','q',null]){
 const scope={narrativeReading:true,playerBinding:user?{database:true,entityId:user,dossierId:user}:null,
  focus_character_refs:['p','q','p']};
 const visited=new Set();
 inspectMaterials(e,scope,({projected,roster,context,references})=>{
  const handler={ref:()=>null,record:(row,parts,content,title)=>{
   if(row.table_id!==D)return;
   assert(!visited.has(row.record_id),'REPEATED_DOSSIER');
   visited.add(row.record_id);
   if(row.record_id!=='p')return;
   const fields=new Map(parts.map(f=>[f.key,f.text]));
   assert.equal(title,'1');
   assert.equal(fields.get('age_raw'),'5');
   assert.equal(fields.get('gender'),'男');
   assert.equal(fields.get('species_archetype_ref'),'人类');
   assert(!content.includes(ageToken)&&!content.includes(typeToken));
  }};
  assert.deepEqual([...roster.watchlist],['p','q']);
  renderBlocks(e,projected,context,references,{narrative:true,roster,review:handler});
 });
 assert.equal(visited.size,2);
 const slots=materials(e,scope);
 combineDossiers(slots,()=>true);
 const text=slots.tisya_material_character_archives;
 assert.equal(text.match(/【Ch\d+】1（完整版）/gu)?.length,2);
 assert.equal(!!slots.tisya_material_player_archive,!!user);
}
console.log(JSON.stringify({code:'OK',tables:tables.length,fields:tables.reduce((n,t)=>n+t.fields.length,0),
 dossierFields:profile.length,cases:3,dossiersPerCase:2}));
