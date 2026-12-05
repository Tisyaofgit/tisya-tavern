import test from 'node:test';
import assert from 'node:assert/strict';
import {baseline,compilePrompts} from '../engine/config.mjs';
import {applyRequestLayers} from '../engine/request-layers.mjs';
import {DEFAULT_TAGS} from '../engine/tags.mjs';

const clone=structuredClone;
function fixture(){
 const config={tags:clone(DEFAULT_TAGS),prompts:{},story:{userName:'阿青',play:{choices:{N02:'N02-C'},parameters:{min_length:2000,max_length:2400}}}};
 const compiled=compilePrompts(baseline,config,{}),ids=['tisya_creative_guide','tisya_pref_narrative','tisya_pref_plot','tisya_pref_style','tisya_pref_portrayal','tisya_pref_lexical_ban','tisya_kb_techniques','tisya_material_style_card'];
 const prompts=ids.map(id=>clone(compiled.prompts.find(row=>row.identifier===id))),order=ids.map(identifier=>({identifier,enabled:true}));
 const source={prompts,prompt_order:[{character_id:100001,order}]};
 const layerPlan=compiled.layerPlan;layerPlan.entries=layerPlan.entries.filter(entry=>ids.includes(entry.identifier));layerPlan.authority.enabled=false;compiled.layerPlan=layerPlan;
 const messages=prompts.map(row=>({role:row.role??'system',content:row.content}));
 return {compiled,messages};
}

test('current config is emitted once inside creative guide while resources stay separate',()=>{
 const {compiled,messages}=fixture(),result=applyRequestLayers(messages,compiled);
 assert.equal(result.audit.configMerge.status,'merged');assert.equal(result.audit.configMerge.count,5);
 assert.equal(result.messages.length,3);assert(result.messages.some(m=>m.content.startsWith('[CREATIVE.GUIDE]')));assert(result.messages.some(m=>m.content.includes('@KB.USE :=')));assert(result.messages.some(m=>m.content.includes('<StyleResources>')));
 const guide=result.messages.find(m=>m.content.startsWith('[CREATIVE.GUIDE]')).content;
 assert.equal(guide.split('[ACTIVE.CONFIG]').length-1,1);assert.equal(guide.split('[/ACTIVE.CONFIG]').length-1,1);assert(guide.includes('阿青的旁白称谓=[你]'));assert(guide.includes('@GUIDE.ORDER :='));
 for(const id of ['tisya_pref_narrative','tisya_pref_plot','tisya_pref_style','tisya_pref_portrayal','tisya_pref_lexical_ban']){
  const original=compiled.prompts.find(row=>row.identifier===id).content;assert.equal(result.messages.filter(m=>m.content===original).length,0,id+' stayed as a separate message');
 }
 assert.deepEqual(applyRequestLayers(result.messages,compiled).messages,result.messages);
});

test('duplicate configuration matches fail closed instead of merging by guess',()=>{
 const {compiled,messages}=fixture();messages.push({role:'system',content:messages.find(m=>m.content.includes('@NARRATIVE :=')).content});
 assert.throws(()=>applyRequestLayers(messages,compiled),error=>error.code==='CONFIG_MERGE_MATCH'||error.code==='REQUEST_LAYER_MATCH');
});
