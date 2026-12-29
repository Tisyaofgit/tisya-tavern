// Baseline 6d0441b, synthetic only. Run node tools/architecture/atlas-check.mjs.
import {updateMatrixAtlasIndex} from '../../tables/matrix-atlas-index.mjs';
import {initializeState} from '../../engine/materials.mjs';
import {Runtime} from '../../engine/runtime.mjs';
import {createMatrixHost} from '../../engine/host.mjs';
import catalog from '../../engine/catalog.json' with {type:'json'};
import assert from 'node:assert/strict';

const tableId='T_CHAR_DOSSIER',recordId='sample',key=tableId+'#'+recordId,row={tableId,recordId};
const add=name=>({...row,values:{name}}),del={...row,remove:true},batch=[del,add('B')];
function report(path,state,status){
  const rebuilt=new Runtime(structuredClone(state));
  delete rebuilt.data.tables.X_ATLAS_META.current;
  updateMatrixAtlasIndex(rebuilt,{changes:[],operationId:'rebuild',revision:2});
  const result={path,status,live:state.tables[tableId][recordId]?.values?.name,
    incremental:Object.hasOwn(state.tables.X_ATLAS_INDEX,key),
    rebuilt:Object.hasOwn(rebuilt.data.tables.X_ATLAS_INDEX,key)};
  assert.equal(status,'COMMITTED');
  console.log(JSON.stringify({...result,code:result.incremental===result.rebuilt?'OK':'ATLAS_INDEX_DIVERGENCE'}));
  assert.equal(result.live,'B');
  assert.equal(result.rebuilt,true);
  if(result.incremental!==result.rebuilt)process.exitCode=1;
}

const e=new Runtime(initializeState(catalog));
e.newRecord(tableId,{name:'A'},recordId);
updateMatrixAtlasIndex(e,{changes:[add('A')],operationId:'a',revision:1});
assert.ok(e.data.tables.X_ATLAS_INDEX[key]);
const tx=e.transaction('b',{changes:batch},()=>{
  e.removeRecord(tableId,recordId);
  e.newRecord(tableId,{name:'B'},recordId);
  updateMatrixAtlasIndex(e,{changes:batch,operationId:'b',revision:2});
  return {changed:2};
});
report('runtime',e.data,tx.status);

// Follows the mock owner/CAS setup in tests/phone-database-host.test.js.
const disk=new Map(),ctx={chatId:'isolated-atlas-test',characterId:1,chat:[],extensionSettings:{},chatMetadata:{},saveChat:async()=>{}};
const storage={get:async id=>structuredClone(disk.get(id)),set:async(id,v)=>disk.set(id,structuredClone(v)),
  commit:async(id,revision,v)=>{if((disk.get(id)?.local_revision??0)!==revision)return false;disk.set(id,structuredClone(v));return true;}};
const options={getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>catalog,storage,persistSettings:async()=>{},persistMetadata:async()=>{},assertIdle:()=>{}};
const host=createMatrixHost(options);
await host.ensureDatabase();
const commit=async(operationId,changes)=>{
 const db=await host.readDatabase();
 return host.commitDatabase({operationId,changes,contextKey:db.contextKey,expectedRevision:db.revision});
};
const first=await commit('a',[add('A')]);
assert.ok(first.state.tables.X_ATLAS_INDEX[key]);
const second=await commit('b',batch);
report('host_mock_cas',(await host.readDatabase()).state,second.receipt.status);
