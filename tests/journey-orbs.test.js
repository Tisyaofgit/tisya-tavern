import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountUserJourneyPanel,mountRelationsJourneyPanel,mountTimelineJourneyPanel,mountOffstageJourneyPanel} from '../engine/journey-panels.mjs';
import {createJourneyOrbRegistry,mountJourneyOrbs} from '../engine/journey-orbs.mjs';
import {readPreferenceAudit,mountPreferenceAudit} from '../engine/preference-audit.mjs';
import {mountLiveJourney} from '../message-ui.js';
import {inspectMessage} from '../reader.js';
import {richFixture} from './fixtures/journey-r4.cjs';

const values=v=>({values:v,states:Object.fromEntries(Object.keys(v).map(k=>[k,'known']))});
const schema={
 T_CHAR_DOSSIER:{label:'人物档案',fields:[{key:'name',type:'TEXT'},{key:'life_stage',type:'TEXT'},{key:'private_note',type:'TEXT',lock_level:'D'}]},
 T_SYS_ENTITIES:{label:'稳定实体',fields:[{key:'name',type:'TEXT'},{key:'kind',type:'TEXT'},{key:'origin_record_ref',type:'REF'}]},
 T_STATIC_ITEMS_SKILLS:{label:'物品',fields:[{key:'name',type:'TEXT'}]},
 T_DYN_RELATIONS_PACTS:{label:'关系',fields:[{key:'subject_ref',type:'REF'},{key:'target_ref',type:'REF'},{key:'relation_stage',type:'TEXT'}]},
 T_DYN_RELATION_AXES:{label:'关系轴',fields:[{key:'relation_ref',type:'REF'},{key:'axis_family',type:'TEXT'},{key:'value',type:'NUMBER'},{key:'minimum',type:'NUMBER'},{key:'maximum',type:'NUMBER'}]},
 T_DYN_HOLDINGS_INVENTORY:{label:'持有',fields:[{key:'owner_ref',type:'REF'},{key:'item_ref',type:'REF'},{key:'instance_name',type:'TEXT'},{key:'quantity',type:'NUMBER'},{key:'storage_tier',type:'TEXT'}]},
 T_DYN_CURRENCY_BALANCES:{label:'货币',fields:[{key:'owner_ref',type:'REF'},{key:'currency_ref',type:'REF'},{key:'balance',type:'NUMBER'}]},
 T_DYN_ENTITY_GAUGES:{label:'槽位',fields:[{key:'entity_id',type:'REF'},{key:'field_key',type:'TEXT'},{key:'name',type:'TEXT'},{key:'value',type:'NUMBER'},{key:'minimum',type:'NUMBER'},{key:'maximum',type:'NUMBER'},{key:'change_reason',type:'TEXT'}]},
 T_DYN_EVENTS:{label:'事件',sheet:'历史与记忆',fields:[{key:'title',type:'TEXT'},{key:'spine_digest',type:'LONG_TEXT'},{key:'time_original_text',type:'LONG_TEXT'}]},
 T_DYN_EVENT_PARTICIPANTS:{label:'参与者',fields:[{key:'event_ref',type:'REF'},{key:'entity_ref',type:'REF'},{key:'role',type:'TEXT'}]}
};
function fixture(){
 const tables={};
 const put=(table,id,row)=>{tables[table]??={};tables[table][id]=values(row);};
 put('T_SYS_ENTITIES','user',{kind:'character',name:'主控',origin_record_ref:'u'});put('T_SYS_ENTITIES','npc',{kind:'character',name:'来客',origin_record_ref:'n'});
 put('M_FIELD_REFERENCES','u',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'user',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'user'});
 put('M_FIELD_REFERENCES','n',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'npc',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'npc'});
 put('T_CHAR_DOSSIER','user',{name:'主控',life_stage:'青年',private_note:'不可见'});put('T_CHAR_DOSSIER','npc',{name:'来客',life_stage:'少年'});
 put('T_STATIC_ITEMS_SKILLS','item',{name:'纸鹤',balance:12});
 put('T_DYN_RELATIONS_PACTS','rel',{subject_ref:'user',target_ref:'npc',relation_stage:'熟识'});
 put('T_DYN_RELATION_AXES','positive',{relation_ref:'rel',axis_family:'好感正面',value:42,minimum:0,maximum:100});put('T_DYN_RELATION_AXES','negative',{relation_ref:'rel',axis_family:'好感负面',value:7,minimum:0,maximum:100});
 put('T_DYN_HOLDINGS_INVENTORY','holding',{owner_ref:['user'],item_ref:'item',instance_name:'纸鹤',quantity:2,storage_tier:'TIER_2_CARRIED'});
 put('T_DYN_CURRENCY_BALANCES','balance',{owner_ref:'user',currency_ref:'item',balance:12,frozen_deposit:3});
 put('T_DYN_ENTITY_GAUGES','gauge',{entity_id:'user',field_key:'instincts.食',name:'食',value:30,minimum:0,maximum:100,change_reason:'合成时窗'});
 put('T_DYN_EVENTS','event',{title:'合成相遇',spine_digest:'港口相见',time_original_text:'第三日'});put('T_DYN_EVENT_PARTICIPANTS','participant',{event_ref:'event',entity_ref:'npc',role:'来客'});
 put('T_PREF_SCOPES','active',{name:'明确偏好',enabled:true,owner_type:'user',confirmation_state:'用户明确'});
 put('T_PREF_SCOPES','pack',{name:'四极标签包',enabled:true,owner_type:'extension_pack',confirmation_state:'用户明确',tag_config_json:JSON.stringify({manifest:{name:'四极包'},poles:[{id:'p'}],axes:[{id:'a'}],corpora:[],techniques:[],chains:[],tags:[]})});
 put('T_PROP_PREFERENCES','proposal',{name:'待审偏好',proposal_status:'pending'});
 return {state:{runtime:{scope:{}},schema,tables},revision:1,contextKey:'synthetic'};
}
const avatar=()=>({url:'blob:avatar'});

test('journey panels show real inventory, positive and negative relation axes, timeline and offstage slots',()=>{
 const bundle=fixture(),document=new Window().document,root=document.createElement('div');mountUserJourneyPanel(document,root,{bundle,mediaAtlas:{avatar}});assert.match(root.textContent,/纸鹤/);assert.match(root.textContent,/2/);assert.doesNotMatch(root.textContent,/不可见/);const field=root.querySelector('.jo-field');assert(field);assert.match(field.dataset.tip,/当前有效值/);field.click();assert.equal(field.getAttribute('aria-expanded'),'true');assert.doesNotMatch(root.textContent,/jo-field|jo-field-grid/);mountRelationsJourneyPanel(document,root,{bundle,mediaAtlas:{avatar}});assert.match(root.textContent,/主控 → 来客/);assert.match(root.textContent,/冻结 3/);assert.match(root.textContent,/好感正面/);assert.match(root.textContent,/好感负面/);assert.match(root.textContent,/\+42/);assert.match(root.textContent,/−7/);mountTimelineJourneyPanel(document,root,{bundle});assert.match(root.textContent,/合成相遇/);assert.match(root.textContent,/港口相见/);mountOffstageJourneyPanel(document,root,{bundle});assert.match(root.textContent,/instincts.食/);assert.match(root.textContent,/30 \/ 100/);
});

test('extensible orbs mount real panel callbacks and dispose stale instances',async()=>{
 const bundle=fixture(),document=new Window().document,root=document.createElement('div'),registry=createJourneyOrbRegistry();registry.register('relations',{title:'关系',mount:context=>mountRelationsJourneyPanel(document,context.root,{bundle,mediaAtlas:{avatar}})});registry.register('timeline',{title:'时间线',mount:context=>mountTimelineJourneyPanel(document,context.root,{bundle})});const rack=mountJourneyOrbs(document,root,{registry});await rack.open('relations');assert.match(root.textContent,/好感正面/);await rack.open('timeline');assert.match(root.textContent,/合成相遇/);assert.doesNotMatch(root.textContent,/好感正面/);rack.dispose();assert.equal(root.querySelector('.journey-orbs'),null);
});

test('preference audit reports real pending proposals and four-axis pack counts',async()=>{
 const bundle=fixture(),service={readDatabase:async()=>bundle,readGlobalPreferences:async()=>({state:{tables:{T_PREF_SCOPES:{duplicate:bundle.state.tables.T_PREF_SCOPES.pack}}}})},audit=await readPreferenceAudit(service);assert.equal(audit.active.length,1);assert.equal(audit.pending.length,1);assert.equal(audit.tags.packs,1);assert.equal(audit.tags.poles,1);assert.equal(audit.tags.axes,1);const document=new Window().document,root=document.createElement('div');mountPreferenceAudit(document,root,{service});await new Promise(resolve=>setImmediate(resolve));assert.match(root.textContent,/1 条待审提案/);assert.match(root.textContent,/四极轴 1/);
});


test('production live journey mounts world first, real panels and character cover without legacy pendant markup',async()=>{
 const source=richFixture(),document=new Window().document,root=document.createElement('div'),context={bundle:fixture(),protagonist:{database:true,entityId:'user'},mediaAtlas:{avatar},onOpen:()=>{}},flush=()=>new Promise(resolve=>setImmediate(resolve));let reads=0,version=0;
 const view=mountLiveJourney(document,root,inspectMessage(source),{source,name:'合成角色',cover:'blob:cover',getDisplay:()=>({显示角色心理:false}),getPlayerName:()=>'主控',saveDisplayPreference:async()=>{},onError:error=>{throw error;},getJourneyStatus:async()=>({empty:false,sections:[{id:'world',title:'世界状态',layout:'list',fields:[{key:'time',label:'时间',value:'第三日'}]}]}),getJourneyContext:async()=>{reads++;return context;},getJourneyVersion:()=>version,effectRuntime:null});
 await flush();await flush();assert.match(root.textContent,/世界状态/);assert.match(root.textContent,/第三日/);assert.equal(root.querySelectorAll('.jo-orb').length,8);assert.equal(root.querySelector('.jo-cover').getAttribute('src'),'blob:cover');assert.equal(root.querySelector('.moon-pendant'),null);assert.doesNotMatch(root.querySelector('.jo-panel').textContent,/jo-field|jo-field-grid|row_uuid|record_id/);view.refresh();assert.equal(reads,1);version++;view.refresh();await flush();await flush();assert.equal(reads,2);
 root.querySelector('[data-orb="relations"]').click();await flush();await flush();assert.match(root.textContent,/主控 → 来客/);assert.match(root.textContent,/\+42/);view.setCover('blob:updated');assert.equal(root.querySelector('.jo-cover').getAttribute('src'),'blob:updated');assert.equal(view.capture().active,'relations');view.dispose();assert.equal(root.querySelector('.journey-orbs'),null);
});
