import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfiguration,CONFIG_KEY} from '../engine/config.mjs';
import {createStore,defaultWorld,emptyConfig,preferenceSettings,validateConfig,worldKey} from '../config/core.js';
import {languageView,setDefaultLanguage,validateDefaultLanguage} from '../config/language.js';
import {preferenceTextKey,effectivePreferences,validatePreferences} from '../engine/preferences.mjs';

function legacyFixture(){
 const mode=defaultWorld().modes.narrative,legacy=preferenceSettings(mode);
 legacy.narrative={...legacy.narrative,'缇斯亚叙事人称':'第二','缇斯亚叙事推进速度':'慢写','缇斯亚叙事篇幅区间':{下限:1800,上限:4200,单位:'字'},'缇斯亚叙事行动选项':{下限:3,上限:7},'缇斯亚叙事内容偏好':'保留已登记的自定义创作要求'};
 legacy.用户口癖保留=true;legacy.heartDirections=['剧情吐槽'];return legacy;
}

test('legacy global preferences migrate once into current choices, parameters and canonical prose',async()=>{
 const legacy=legacyFixture(),ctx={extensionSettings:{'缇斯亚配置':{...emptyConfig(),schema:3,游玩偏好:legacy}},chatCompletionSettings:{},chatMetadata:{},characterId:0,chatId:'story'};let writes=0;
 const config=createConfiguration({getContext:()=>ctx,persist:async()=>{writes++;return true;}}),first=await config.migrateLegacy(),read=config.read();
 assert.equal(first.migrated,true);assert.equal(read.playDefaults.choices.N02,'N02-C');assert.equal(read.playDefaults.choices.P02,'P02-B');assert.deepEqual(read.playDefaults.choices['N10-Plus'],['N10-Plus1']);assert.equal(read.playDefaults.parameters.min_length,1800);assert.equal(read.playDefaults.parameters.max_length,4200);assert.equal(read.playDefaults.parameters.actions_min,3);assert.equal(read.playDefaults.parameters.actions_max,7);
 const prose=read.playDefaults.textOverrides[preferenceTextKey('TECH',['custom:legacy_preferences'])];assert.match(prose.text,/保留已登记的自定义创作要求/);assert.match(prose.text,/剧情吐槽/);assert.equal(ctx.extensionSettings['缇斯亚配置']?.游玩偏好,undefined);assert.equal(ctx.extensionSettings['缇斯亚配置']?.schema,2);assert.doesNotThrow(()=>validateConfig(ctx.extensionSettings['缇斯亚配置']));assert.equal(writes,2);
 const revision=read.revision;assert.deepEqual(await config.migrateLegacy(),{migrated:false});assert.equal(config.read().revision,revision);assert.equal(writes,2);assert(ctx.extensionSettings[CONFIG_KEY]);
});

test('an already retired schema 3 configuration reloads and the next save normalizes it without reinitialization',async()=>{
 const raw={...emptyConfig(),schema:3},ctx={extensionSettings:{'缇斯亚配置':raw},chatCompletionSettings:{},chatMetadata:{},characters:[{avatar:'synthetic.png',name:'Synthetic'}],characterId:0,chatId:'story'};let writes=0;
 assert.doesNotThrow(()=>validateConfig(raw));const store=createStore({getContext:()=>ctx,persist:async()=>{writes++;return true;}}),view=store.read();
 assert.equal(view.data.schema,3);assert.equal(view.data.worlds[view.key].mode,'narrative');await store.save(view.data,view.revision,view.key);
 assert.equal(ctx.extensionSettings['缇斯亚配置'].schema,2);assert.equal(ctx.extensionSettings['缇斯亚配置'].worlds[view.key].mode,'narrative');assert.equal(writes,1);assert.throws(()=>validateConfig({schema:3}),/配置版本或结构损坏/);
});

test('migration conflicts and unknown fields fail closed without deleting the legacy owner',async()=>{
 const legacy=legacyFixture(),ctx={extensionSettings:{'缇斯亚配置':{schema:3,游玩偏好:legacy},[CONFIG_KEY]:{format:1,revision:0,tags:{reply:'reply',task:'task',anchor:'anchor',title:'title',body:'body',extra:'extra',cells:'cells',vars:'vars',archive:'archive',actions:'actions'},aliases:[],prompts:{},generation:{},stories:{},playDefaults:{choices:{N02:'N02-A'}}}},chatCompletionSettings:{},chatMetadata:{},characterId:0,chatId:'story'};
 const config=createConfiguration({getContext:()=>ctx,persist:async()=>true}),before=config.read();await config.migrateLegacy();assert.equal(config.read().playDefaults.choices.N02,'N02-A');
 const conflict=legacyFixture(),ctx2={extensionSettings:{'缇斯亚配置':{schema:3,游玩偏好:conflict}},chatCompletionSettings:{},chatMetadata:{},characterId:0,chatId:'story'},second=createConfiguration({getContext:()=>ctx2,persist:async()=>true}),draft=second.read();draft.playDefaults={textOverrides:{[preferenceTextKey('TECH',['custom:legacy_preferences'])]:{id:'legacy_preferences',group:'TECH',selection:JSON.stringify(['custom:legacy_preferences']),name:'现行',text:'人工保留',kind:'custom',enabled:true}}};await second.save(draft);
 await assert.rejects(()=>second.migrateLegacy(),/冲突/);assert(ctx2.extensionSettings['缇斯亚配置']);
 const unknown=legacyFixture();unknown.narrative['未登记旧字段']='x';ctx2.extensionSettings['缇斯亚配置'].游玩偏好=unknown;await assert.rejects(()=>second.migrateLegacy(),/尚无现行映射/);assert(ctx2.extensionSettings['缇斯亚配置']);
});


test('a legally retired narrative subtree passes send-time validation without resetting preferences',()=>{
 const raw=emptyConfig(),ctx={extensionSettings:{'缇斯亚配置':raw},chatCompletionSettings:{},chatMetadata:{},characters:[{avatar:'synthetic.png',name:'Synthetic'}],characterId:0,chatId:'story'},key=worldKey(ctx),mode=defaultWorld().modes.narrative;
 delete mode.narrative;delete mode.summary;delete mode.actions;mode.角色对白={启用:false,来源:'角色与环境',语言:''};raw.worlds[key]=defaultWorld();raw.worlds[key].modes.narrative=mode;
 assert.doesNotThrow(()=>validateConfig(raw));assert.doesNotThrow(()=>validateDefaultLanguage(mode));assert.equal(languageView(mode).defaultLanguage,'');
 const store=createStore({getContext:()=>ctx,persist:async()=>true}),view=store.read();assert.equal(view.world.modes.narrative.narrative,undefined);assert.equal(view.world.modes.narrative.角色对白.启用,false);
 setDefaultLanguage(view.world.modes.narrative,'日本語');assert.equal(view.world.modes.narrative.narrative.缇斯亚叙事语言,'指定单语');assert.deepEqual(view.world.modes.narrative.narrative.缇斯亚叙事语言配置,['日本語']);assert.equal(view.world.modes.narrative.角色对白.启用,false);
 const damaged=structuredClone(raw);damaged.worlds[key].modes.narrative.narrative=null;assert.throws(()=>validateConfig(damaged),/叙事偏好配置损坏/);
 const incomplete=structuredClone(raw);incomplete.worlds[key].modes.narrative.narrative={'缇斯亚叙事语言':'指定单语'};assert.throws(()=>validateConfig(incomplete),/请填写默认语言/);
 const badSwitch=structuredClone(raw);badSwitch.worlds[key].modes.narrative.summary='yes';assert.throws(()=>validateConfig(badSwitch),/模式输出开关损坏/);
});


test('single-choice singleton arrays normalize once and ambiguous arrays still fail closed',async()=>{
 const ctx={extensionSettings:{},chatCompletionSettings:{},chatMetadata:{},characterId:0,chatId:'singleton-array'};let writes=0;
 const config=createConfiguration({getContext:()=>ctx,persist:async()=>{writes++;return true;}}),view=config.read();view.playDefaults={choices:{'S08-Disc':['S08-Disc-A']}};view.story.play={choices:{N02:['N02-C']}};
 const stored={...view,stories:{[view.contextKey]:view.story}};delete stored.story;delete stored.contextKey;ctx.extensionSettings[CONFIG_KEY]=stored;
 const first=await config.migrateLegacy();assert.deepEqual(first,{migrated:false,changed:true,normalizedSingleChoices:2});assert.equal(config.read().playDefaults.choices['S08-Disc'],'S08-Disc-A');assert.equal(config.read().story.play.choices.N02,'N02-C');assert.equal(writes,1);
 assert.deepEqual(await config.migrateLegacy(),{migrated:false});assert.equal(writes,1);
 const compileView=effectivePreferences({playDefaults:{choices:{'S08-Disc':['S08-Disc-A']}},story:{play:{}}});assert.equal(compileView.choices['S08-Disc'],'S08-Disc-A');assert.doesNotThrow(()=>validatePreferences(compileView));
 for(const selection of [[],['S08-Disc-A','S08-Disc-B']])assert.throws(()=>validatePreferences(effectivePreferences({playDefaults:{choices:{'S08-Disc':selection}},story:{play:{}}})),e=>e.code==='PREFERENCE_SELECTION');
});
