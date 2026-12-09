import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshopAssembler,createBuiltinWorkshopRegistry,WORKSHOP_PACK_FORMAT} from '../engine/workshop-pack.mjs';

const theme={family:'rain',label:'雨夜',day:{palette:{surface:'#e8eee8',ink:'#24382e',accent:'#526c5a'},appearance:{body:{装饰程度:'简洁'}},css:'.tisya-journey-panel{border-radius:12px}'},night:{palette:{surface:'#10231d',ink:'#eef0df',accent:'#d5be82'},css:'.tisya-world-panel{border-color:#334433}'}};
const font={name:'合成阅读体',url:'https://assets.example.test/reading.woff2',format:'woff2'};
const effect={label:'雨夜组合',background:{mode:'自选组合',values:{水纹:true,斜雨:true}},click:{ripple:true,sound:false,type:'drop',volume:30}};
function pack(){return {format:WORKSHOP_PACK_FORMAT,manifest:{id:'studio.theme',version:'1.0.0',name:'完整主题合成包',host_range:'*',capabilities:['theme.pack','font.asset','effect.preset'],dependencies:[],publisher:'test'},entries:{theme:structuredClone(theme),font:{...font},license:'OFL-1.1 合成许可',effect:structuredClone(effect)},contributions:[{id:'rain',point:'theme.pack',target:'family',data:{pack_ref:'entry:theme'}},{id:'reading',point:'font.asset',target:'font',data:{font_ref:'entry:font',license_ref:'entry:license'}},{id:'effects',point:'effect.preset',target:'effect',data:{preset_ref:'entry:effect'}}]};}

test('declarative theme, font and effect contributions project through the existing dependency pipeline',async()=>{
 const service=createWorkshopAssembler({hostVersion:'0.2.0'}),result=await service.project([{pack:pack(),enabled:true}]);
 assert.equal(result.draft.themes[0].family,'rain');assert.equal(result.draft.themes[0].pack.day.appearance.body.装饰程度,'简洁');assert.equal(result.draft.fonts[0].url,font.url);assert.equal(result.draft.effects[0].background.values.斜雨,true);assert.equal(result.receipts[0].contributions,3);
 const disabled=await service.project([{pack:pack(),enabled:false}]);assert.deepEqual(disabled.draft.themes,[]);assert.deepEqual(disabled.draft.fonts,[]);assert.deepEqual(disabled.draft.effects,[]);
});

test('nested theme dependencies retain topological order and disabled dependency guards',async()=>{
 const child=pack();child.manifest.id='studio.child';child.manifest.dependencies=[{id:'studio.theme',range:'>=1.0.0 <2.0.0'}];child.entries.effect.label='依赖组合';child.contributions=child.contributions.slice(2);child.manifest.capabilities=['effect.preset'];
 const result=await createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:child,enabled:true},{pack:pack(),enabled:true}]);assert.deepEqual(result.receipts.map(row=>row.packageId),['studio.theme','studio.child']);
 await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:child,enabled:true}]),/缺少依赖/);
 const disabled=pack();await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:child,enabled:true},{pack:disabled,enabled:false}]),/依赖未启用/);
});

test('unsafe CSS, remote font schemes and unsupported effects fail closed',async()=>{
 const css=pack();css.entries.theme.night.css='body{position:fixed}';await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).preflight(css),/越权样式/);
 const host=pack();host.entries.theme.night.css='body{color:red}';await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).preflight(host),/只能作用于 tisya 组件/);
 const fontPack=pack();fontPack.entries.font.url='http://assets.example.test/reading.woff2';await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).preflight(fontPack),/HTTPS/);
 const effectPack=pack();effectPack.entries.effect.background.values.自定义=true;await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).preflight(effectPack),/背景效果项无效/);
});

test('duplicate theme families, font sources and effect labels are explicit conflicts',async()=>{
 const other=pack();other.manifest.id='studio.other';
 await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:pack(),enabled:true},{pack:other,enabled:true}]),/同一主题族/);
 const fonts=pack();fonts.contributions=fonts.contributions.slice(1,2);fonts.manifest.capabilities=['font.asset'];const otherFont=pack();otherFont.manifest.id='studio.fonts';otherFont.contributions=otherFont.contributions.slice(1,2);otherFont.manifest.capabilities=['font.asset'];await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:fonts,enabled:true},{pack:otherFont,enabled:true}]),/同一字体来源/);
 const effects=pack();effects.contributions=effects.contributions.slice(2);effects.manifest.capabilities=['effect.preset'];const otherEffect=pack();otherEffect.manifest.id='studio.effects';otherEffect.contributions=otherEffect.contributions.slice(2);otherEffect.manifest.capabilities=['effect.preset'];await assert.rejects(createWorkshopAssembler({hostVersion:'0.2.0'}).project([{pack:effects,enabled:true},{pack:otherEffect,enabled:true}]),/同名效果/);
});

test('the builtin registry exposes all ten immutable extension descriptors',()=>{
 const registry=createBuiltinWorkshopRegistry();assert.equal(registry.list().length,10);for(const point of ['theme.pack','font.asset','effect.preset'])assert(registry.get(point));
});
