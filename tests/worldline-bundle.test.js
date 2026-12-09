import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWorldlineBundle,readWorldlineZip,parseWorldlineZip} from '../engine/worldline-bundle.mjs';

const files={
 'manifest.yaml':'id: world.bundle\nversion: 1.0.0\nname: 合成包\n',
 'stages.yaml':'- {id: youth, label: 青年}\n',
 'resources/portraits.yaml':'- {id: hero.default, kind: portrait, file: assets/hero.webp}\n',
 'bindings/main.yaml':'- {role: character.hero, default: true, use: hero.default}\n',
 'panels/hero.yaml':'id: hero\ntarget: {role: character.hero, fields: [name]}\nrenderer: character-dossier\nslot: tisya-world-drawer\n',
 'assets/hero.webp':'binary'
};
function zip(entries){
 const encoder=new TextEncoder(),locals=[],centrals=[];let offset=0;
 for(const [name,value]of Object.entries(entries)){
  const path=encoder.encode(name),data=typeof value==='string'?encoder.encode(value):value,local=Buffer.alloc(30+path.length+data.length);local.writeUInt32LE(0x04034b50,0);local.writeUInt32LE(data.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(path.length,26);local.set(path,30);local.set(data,30+path.length);locals.push(local);
  const central=Buffer.alloc(46+path.length);central.writeUInt32LE(0x02014b50,0);central.writeUInt32LE(data.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(path.length,28);central.writeUInt32LE(offset,42);central.set(path,46);centrals.push(central);offset+=local.length;
 }
 const centralSize=centrals.reduce((sum,row)=>sum+row.length,0),eocd=Buffer.alloc(22);eocd.writeUInt32LE(0x06054b50,0);eocd.writeUInt16LE(centrals.length,8);eocd.writeUInt16LE(centrals.length,10);eocd.writeUInt32LE(centralSize,12);eocd.writeUInt32LE(offset,16);return Buffer.concat([...locals,...centrals,eocd]);
}

test('multi-file YAML bundle merges declarations into one mechanical package',()=>{
 const pack=parseWorldlineBundle(files);assert.equal(pack.id,'world.bundle');assert.equal(pack.stages.length,1);assert.equal(pack.resources[0].id,'world.bundle:hero.default');assert.equal(pack.bindings[0].default,true);assert.equal(pack.panels[0].renderer,'character-dossier');
});

test('ZIP reader expands local YAML and validates referenced binary assets',async()=>{
 const archive=zip(files),read=await readWorldlineZip(archive);assert(new TextDecoder().decode(read['assets/hero.webp']).includes('binary'));const result=await parseWorldlineZip(archive);assert.equal(result.pack.resources.length,1);assert(result.assets['assets/hero.webp']);
 const missing={...files};delete missing['assets/hero.webp'];await assert.rejects(()=>parseWorldlineZip(zip(missing)),{code:'WORLDLINE_BUNDLE_ASSET'});
});

test('unsafe ZIP paths and missing manifest fail closed',async()=>{
 await assert.rejects(()=>readWorldlineZip(zip({'../secret':'x'})),{code:'WORLDLINE_BUNDLE_PATH'});assert.throws(()=>parseWorldlineBundle({'other.yaml':'id: x'}),{code:'WORLDLINE_BUNDLE_MANIFEST'});
});
