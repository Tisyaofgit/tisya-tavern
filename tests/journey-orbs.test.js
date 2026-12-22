import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountUserJourneyPanel,mountCharactersJourneyPanel,mountRelationsJourneyPanel,mountTimelineJourneyPanel,mountOffstageJourneyPanel} from '../engine/journey-panels.mjs';
import {projectJourneyInventory} from '../engine/journey-projection.mjs';
import {createJourneyOrbRegistry,mountJourneyOrbs} from '../engine/journey-orbs.mjs';
import {readPreferenceAudit,mountPreferenceAudit} from '../engine/preference-audit.mjs';
import {mountLiveJourney} from '../message-ui.js';
import {inspectMessage} from '../reader.js';
import {richFixture} from './fixtures/journey-r4.cjs';

const values=v=>({values:v,states:Object.fromEntries(Object.keys(v).map(k=>[k,'known']))});
const schema={
 T_CHAR_DOSSIER:{label:'人物档案',fields:[{key:'name',type:'TEXT'},{key:'life_stage',type:'TEXT'},{key:'private_note',type:'TEXT',lock_level:'D'}]},
 T_SYS_ENTITIES:{label:'稳定实体',fields:[{key:'name',type:'TEXT'},{key:'kind',type:'TEXT'},{key:'origin_record_ref',type:'REF'}]},
 T_STATIC_ITEMS_SKILLS:{label:'物品',fields:[{key:'name',type:'TEXT'},{key:'description',label:'描述',type:'TEXT'}]},
 T_STATIC_PLACES:{label:'地点',fields:[{key:'name',type:'TEXT'}]},
 M_UNITS:{label:'单位',fields:[{key:'label',type:'TEXT'}]},
 M_WORLD_TIME:{label:'时间',fields:[{key:'original_text',type:'LONG_TEXT'}]},
 M_QUANTITIES:{label:'数量',fields:[{key:'value',type:'NUMBER'}]},
 M_CONDITIONS:{label:'条件',fields:[{key:'narrative',type:'LONG_TEXT'}]},
 T_DYN_CONDITIONS:{label:'持续状态',fields:[{key:'entity_ref',type:'REF'},{key:'name',type:'TEXT'},{key:'validity',type:'ENUM'},{key:'remaining_value',type:'NUMBER'},{key:'remaining_unit',type:'REF'},{key:'observable_effect',type:'LONG_TEXT'}]},
 T_DYN_RELATIONS_PACTS:{label:'关系',fields:[{key:'subject_ref',type:'REF'},{key:'target_ref',type:'REF'},{key:'relation_stage',type:'TEXT'}]},
 T_DYN_RELATION_AXES:{label:'关系轴',fields:[{key:'relation_ref',type:'REF'},{key:'axis_family',type:'TEXT'},{key:'value',type:'NUMBER'},{key:'minimum',type:'NUMBER'},{key:'maximum',type:'NUMBER'}]},
 T_DYN_HOLDINGS_INVENTORY:{label:'持有',fields:[{key:'owner_ref',type:'REF'},{key:'item_ref',type:'REF'},{key:'instance_name',type:'TEXT'},{key:'quantity',type:'NUMBER'},{key:'unit',type:'REF'},{key:'storage_tier',type:'TEXT'},{key:'location_ref',type:'REF'},{key:'container_ref',type:'REF'},{key:'physical_condition',type:'CHILD_REF'},{key:'durability',type:'NUMBER'},{key:'charges',type:'INTEGER'},{key:'expiry_remaining',type:'NUMBER'},{key:'expiry_unit',type:'REF'}]},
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
 put('T_STATIC_ITEMS_SKILLS','item',{name:'纸鹤',description:'折叠纸鹤',balance:12});put('T_STATIC_ITEMS_SKILLS','npc-item',{name:'月灯',description:'铜制提灯'});put('T_STATIC_PLACES','camp',{name:'营地'});put('M_UNITS','count',{label:'只'});put('M_UNITS','hour',{label:'小时'});put('M_UNITS','day',{label:'天'});put('M_WORLD_TIME','start',{original_text:'第三日黄昏'});put('M_CONDITIONS','worn',{narrative:'边缘磨损'});
 put('T_DYN_CONDITIONS','fatigue',{entity_ref:'user',name:'疲劳',validity:'有效',remaining_value:2,remaining_unit:'hour',observable_effect:'反应迟缓',start_time:'start'});
 put('T_DYN_RELATIONS_PACTS','rel',{subject_ref:'user',target_ref:'npc',relation_stage:'熟识'});
 put('T_DYN_RELATION_AXES','positive',{relation_ref:'rel',axis_family:'好感正面',value:42,minimum:0,maximum:100});put('T_DYN_RELATION_AXES','negative',{relation_ref:'rel',axis_family:'好感负面',value:7,minimum:0,maximum:100});
 put('T_DYN_HOLDINGS_INVENTORY','holding',{owner_ref:['user'],item_ref:'item',instance_name:'纸鹤',quantity:2,unit:'count',storage_tier:'TIER_2_CARRIED',location_ref:'camp',container_ref:'user',physical_condition:'worn',durability:8,charges:1,expiry_remaining:3,expiry_unit:'day'});
 put('T_DYN_HOLDINGS_INVENTORY','holding-npc',{owner_ref:['npc'],item_ref:'npc-item',instance_name:'月灯',quantity:1,unit:'count',storage_tier:'TIER_2_CARRIED',location_ref:'camp',container_ref:'npc',physical_condition:'worn',durability:5});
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
 const bundle=fixture(),document=new Window().document,root=document.createElement('div');mountUserJourneyPanel(document,root,{bundle,mediaAtlas:{avatar}});assert.match(root.textContent,/纸鹤 × 2 只/);assert.match(root.textContent,/疲劳中/);assert.doesNotMatch(root.textContent,/不可见/);const field=root.querySelector('.tisya-journey-field');assert(field);assert.match(field.dataset.tip,/当前有效值/);field.click();assert.equal(field.getAttribute('aria-expanded'),'true');const condition=[...root.querySelectorAll('.tisya-journey-field')].find(node=>node.textContent.includes('疲劳中')),item=[...root.querySelectorAll('.tisya-journey-field')].find(node=>node.textContent.includes('纸鹤 × 2 只')),currency=[...root.querySelectorAll('.tisya-journey-field')].find(node=>node.textContent.includes('资产'));assert.match(condition.dataset.tip,/持续时间：2 小时/);assert.match(condition.dataset.tip,/生效点：第三日黄昏/);assert.match(condition.dataset.tip,/状态详情：反应迟缓/);assert.match(item.dataset.tip,/存放：随身携带/);assert.match(item.dataset.tip,/位置：营地/);assert.match(item.dataset.tip,/容器：主控/);assert.match(item.dataset.tip,/物理状态：边缘磨损/);assert.match(item.dataset.tip,/当前耐久：8/);assert.match(item.dataset.tip,/剩余保质期：3 天/);assert.match(currency.dataset.tip,/冻结：3/);assert.doesNotMatch(root.textContent,/jo-field|tisya-journey-field-grid/);mountRelationsJourneyPanel(document,root,{bundle,mediaAtlas:{avatar}});assert.match(root.textContent,/主控 → 来客/);assert.match(root.textContent,/好感正面/);assert.match(root.textContent,/好感负面/);assert.match(root.textContent,/\+42/);assert.match(root.textContent,/−7/);mountTimelineJourneyPanel(document,root,{bundle});assert.match(root.textContent,/合成相遇/);assert.match(root.textContent,/港口相见/);mountOffstageJourneyPanel(document,root,{bundle});assert.doesNotMatch(root.textContent,/instincts.食/);assert.match(root.textContent,/30 \/ 100/);
});

test('extensible orbs mount real panel callbacks and dispose stale instances',async()=>{
 const bundle=fixture(),document=new Window().document,root=document.createElement('div'),registry=createJourneyOrbRegistry();registry.register('relations',{title:'关系',mount:context=>mountRelationsJourneyPanel(document,context.root,{bundle,mediaAtlas:{avatar}})});registry.register('timeline',{title:'时间线',mount:context=>mountTimelineJourneyPanel(document,context.root,{bundle})});const rack=mountJourneyOrbs(document,root,{registry});assert.equal(root.querySelector('.tisya-journey-cover'),null);assert.equal(root.querySelector('.tisya-journey-tabs').previousElementSibling.className,'tisya-journey-top');await rack.open('relations');assert.match(root.textContent,/好感正面/);registry.register('blocked',{title:'阻断',canOpen:()=>false,mount:()=>{throw Error('不得挂载');}});assert.equal(await rack.open('blocked'),false);assert.match(root.textContent,/好感正面/);await rack.open('timeline');assert.match(root.textContent,/合成相遇/);assert.doesNotMatch(root.textContent,/好感正面/);rack.dispose();assert.equal(root.querySelector('.journey-orbs'),null);
});

test('preference audit reports real pending proposals and four-axis pack counts',async()=>{
 const bundle=fixture(),service={readDatabase:async()=>bundle,readGlobalPreferences:async()=>({state:{tables:{T_PREF_SCOPES:{duplicate:bundle.state.tables.T_PREF_SCOPES.pack}}}})},audit=await readPreferenceAudit(service);assert.equal(audit.active.length,1);assert.equal(audit.pending.length,1);assert.equal(audit.tags.packs,1);assert.equal(audit.tags.poles,1);assert.equal(audit.tags.axes,1);const document=new Window().document,root=document.createElement('div');mountPreferenceAudit(document,root,{service});await new Promise(resolve=>setImmediate(resolve));assert.match(root.textContent,/1 条待审提案/);assert.match(root.textContent,/四极轴 1/);
});


test('production live journey mounts world first, real panels and public scene without legacy pendant markup',async()=>{
 const source=richFixture(),document=new Window().document,root=document.createElement('div'),context={bundle:fixture(),protagonist:{database:true,entityId:'user'},mediaAtlas:{avatar},onOpen:()=>{}},flush=()=>new Promise(resolve=>setImmediate(resolve));let reads=0,version=0;
 const view=mountLiveJourney(document,root,inspectMessage(source),{source,name:'合成角色',scene:{world:'镜海',place:'白鹭渡口'},getDisplay:()=>({显示角色心理:false}),getPlayerName:()=>'主控',saveDisplayPreference:async()=>{},onError:error=>{throw error;},getJourneyStatus:async()=>({empty:false,sections:[{id:'world',title:'世界状态',layout:'list',fields:[{key:'time',label:'时间',value:'第三日'}]}]}),getJourneyContext:async()=>{reads++;return context;},getJourneyVersion:()=>version,effectRuntime:null});
 await flush();await flush();assert.match(root.textContent,/世界状态/);assert.match(root.textContent,/第三日/);assert.equal(root.querySelectorAll('.tisya-journey-orb').length,9);assert.equal(root.querySelector('.tisya-journey-heading').textContent,'镜海白鹭渡口');assert.doesNotMatch(root.textContent,/合成角色/);assert.equal(root.querySelector('.moon-pendant'),null);assert.doesNotMatch(root.querySelector('.tisya-journey-panel').textContent,/jo-field|tisya-journey-field-grid|row_uuid|record_id/);view.refresh();assert.equal(reads,0);version++;view.refresh();await flush();await flush();assert.equal(reads,0);
 root.querySelector('[data-orb="relations"]').click();await flush();await flush();assert.equal(reads,1);assert.match(root.textContent,/主控 → 来客/);assert.match(root.textContent,/\+42/);assert.equal(root.querySelector('.tisya-journey-heading strong').textContent,'镜海');assert.equal(view.capture().active,'relations');view.dispose();assert.equal(root.querySelector('.journey-orbs'),null);
});


test('character dossiers expose their own backpack and complete visible item fields',()=>{
 const bundle=fixture(),document=new Window().document,root=document.createElement('div'),details=projectJourneyInventory(bundle,'user').items[0].details;
 assert(details.some(([label,value])=>label==='描述'&&value==='折叠纸鹤'));
 mountCharactersJourneyPanel(document,root,{bundle,mediaAtlas:{avatar}});
 const inventories=root.querySelectorAll('.tisya-journey-inventory');assert.equal(inventories.length,2);
 const npcItem=[...root.querySelectorAll('.tisya-journey-item')].find(node=>node.textContent.includes('月灯'));assert(npcItem);
 assert.match(npcItem.dataset.tip,/数量：1 只/);assert.match(npcItem.dataset.tip,/容器：未登记对象|容器：来客/);assert.match(npcItem.dataset.tip,/描述：铜制提灯/);
 npcItem.click();const tooltip=document.querySelector('.tisya-journey-tooltip');assert.equal(tooltip.hidden,false);assert.match(tooltip.textContent,/铜制提灯/);assert.match(tooltip.textContent,/当前耐久：5/);
});

test('each character dossier keeps its own pending tasks and timed daily activities',()=>{
 const bundle=fixture(),{state}=bundle;
 const table=(id,fields)=>{state.schema[id]={id,label:id,fields:fields.map(key=>({key,type:'TEXT'}))};};
 table('T_DYN_TASKS',['name','responsible_ref','status','category']);
 table('T_DYN_ACTIVITIES_LIFELINES',['name','task_ref','status','expected_end']);
 state.tables.T_DYN_TASKS={
  first:values({name:'为主控收信',responsible_ref:'user',status:'发布',category:'个人'}),
  second:values({name:'来客吃饭',responsible_ref:'npc',status:'进行',category:'日常'})
 };
 state.tables.T_DYN_ACTIVITIES_LIFELINES={meal:{...values({name:'吃饭',task_ref:'second',status:'进行',expected_end:'start'}),metadata:{offstage_run:{minutes:20,worked:7}}}};
 const document=new Window().document,root=document.createElement('div');
 mountCharactersJourneyPanel(document,root,{bundle,mediaAtlas:{avatar}});
 const [user,npc]=[...root.children];
 assert.match(user.textContent,/待办[\s\S]*为主控收信[\s\S]*日常/);
 assert.doesNotMatch(user.textContent,/来客吃饭/);
 assert.match(npc.textContent,/日常[\s\S]*来客吃饭[\s\S]*耗时 20 分钟[\s\S]*尚余 13 分钟/);
 assert.doesNotMatch(npc.textContent,/为主控收信/);
});

test('旅程常驻信箱与扩展内容随开关刷新，不再挂设置球',async()=>{
 const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 let version=1,letter='ball',mounts=0,disposals=0;
 const view=mountLiveJourney(d,root,{},{
  getJourneyContext:async()=>({}),getJourneyVersion:()=>version,getExtraPlacement:()=>({letter}),
  mountMail(host,page){mounts++;host.append('收件匣 '+page);return {dispose(){disposals++;}};}
 });
 await flush();assert.equal(root.querySelector('[data-orb=more]'),null);
 const button=root.querySelector('[data-orb=mailbox]');assert.equal(button.textContent,'信箱');
 button.click();await flush();assert.match(root.textContent,/收件匣 list/);
 version++;view.refresh();assert.equal(mounts,1);
 letter='off-ball';view.refresh();await flush();assert(button.hidden);assert.equal(disposals,1);
 assert.equal(view.openMail('bag'),false);
 letter='ball';view.refresh();await view.openMail('bag');assert.match(root.textContent,/收件匣 bag/);
 const panel=d.createElement('div');panel.append(d.createElement('p'));let shown=false;
 view.setExtensions(panel,value=>{shown=value;});root.querySelector('[data-orb=extensions]').click();await flush();
 assert.equal(shown,true);assert(root.contains(panel));assert.equal(disposals,2);
 panel.replaceChildren();view.setExtensions(panel,()=>{});await flush();assert.equal(shown,false);
 assert.equal(view.capture().active,'extensions');assert.match(root.textContent,/本层暂无/);view.dispose();await w.happyDOM.abort();
});

test('restoring the same world tab reads status once and late completions cannot replace the next view',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const wait=()=>new Promise(resolve=>setImmediate(resolve));let reads=0,version=0,release,other=0;
 const view=mountLiveJourney(d,root,{},{
  getJourneyContext:async()=>{other++;return {bundle:fixture(),mediaAtlas:{avatar}};},getJourneyVersion:()=>version,
  getJourneyStatus:()=>++reads===1?new Promise(resolve=>{release=resolve;}):Promise.resolve({empty:true}),
 });
 view.restore(view.capture());await wait();assert.equal(reads,1);assert.equal(other,0);
 version++;view.refresh();await wait();assert.equal(reads,2);
 release({empty:false,sections:[{id:'old',title:'STALE',fields:[]}]});await wait();
 assert.equal(root.querySelectorAll('.tisya-journey-status').length,1);assert.doesNotMatch(root.textContent,/STALE/);
 view.dispose();await w.happyDOM.abort();
});

test('星坠首排常驻、展开和收起更多、跨页回跳、空扩展刷新，署名不代替世界',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 let calls=0,folds=0,version=0;
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 const view=mountLiveJourney(d,root,{},{
  name:'PRIVATE_SPEAKER',scene:{place:'北门'},getJourneyVersion:()=>version,onFold:()=>folds++,
  getJourneyStatus:async()=>{calls++;return {worldName:version?'':'歌亚',empty:true};},
  getJourneyContext:async()=>({bundle:fixture(),mediaAtlas:{avatar}})
 });
 await flush();
 const find=key=>root.querySelector('[data-orb="'+key+'"]');
 const toggle=root.querySelector('.tisya-journey-more'),second=root.querySelector('.tisya-journey-satellites');
 assert.deepEqual(Array.from(root.querySelectorAll('.tisya-journey-tabs button'),b=>b.title),['此刻','主控','角色','关系','扩展','更多']);
 assert.equal(root.querySelector('.tisya-journey-heading').textContent,'歌亚北门');
 assert.equal(second.hidden,true);
 toggle.click();assert.equal(second.hidden,false);assert.equal(toggle.getAttribute('aria-expanded'),'true');
 find('timeline').click();await flush();assert.equal(view.capture().active,'timeline');
 assert.equal(root.querySelectorAll('[aria-current=true]').length,1);
 toggle.click();assert(second.hidden);const state=view.capture();
 find('world').click();await flush();assert.equal(calls,2);
 await view.restore(state);assert(second.hidden);assert.equal(view.capture().active,'timeline');
 find('extensions').click();await flush();assert.match(root.textContent,/本层暂无/);
 const panel=d.createElement('div');let showing=false;panel.append(d.createElement('p'));
 view.setExtensions(panel,v=>{showing=v});await flush();assert(showing&&root.contains(panel));
 find('world').click();await flush();assert.equal(showing,false);version++;view.refresh();await flush();
 assert.equal(root.querySelector('.tisya-journey-heading').textContent,'旅程手记北门');
 assert.doesNotMatch(root.textContent,/PRIVATE_SPEAKER/);
 root.querySelector('.tisya-journey-fold').click();assert.equal(folds,1);
 view.dispose();await w.happyDOM.abort();
});

test('世界名只读同一活动世界的可见值，禁止回填别的世界',async()=>{
 const {journeyWorldName}=await import('../engine/journey-status.mjs');
 const {state}=fixture();
 state.schema={...state.schema,T_STATIC_WORLDS:{fields:[{key:'name',type:'TEXT'}]}};
 state.tables.T_STATIC_WORLDS={w:values({name:'北海',row_uuid:'w'})};
 assert.equal(journeyWorldName({state}),'');
 state.runtime.scope.world_ref='w';assert.equal(journeyWorldName({state}),'北海');
 state.tables.M_ACCESS_RULES={a:values({owner_table:'T_STATIC_WORLDS',owner_row_uuid:'w',owner_field:'name',audience_kind:'public',decision:'deny'})};
 assert.equal(journeyWorldName({state}),'');
 delete state.tables.M_ACCESS_RULES;state.tables.T_STATIC_WORLDS.w.states.name='unknown';
 assert.equal(journeyWorldName({state}),'');
});
test('旅程球诊断只交数量、状态和固定错误码，切换后撤下首错',async()=>{
 const {inspectJourneyFrame}=await import('../native-render-diagnostic.js');
 const w=new Window(),d=w.document,host=d.createElement('div');d.body.append(host);
 assert.equal(inspectJourneyFrame(host).status,'unavailable');
 const root=host.attachShadow({mode:'open'});assert.equal(inspectJourneyFrame(host).status,'empty');
 const registry=createJourneyOrbRegistry(),rack=mountJourneyOrbs(d,root,{registry,getCover:()=>({title:'SECRET_NAME'})});
 for(const id of ['world','extensions']){
  registry.register(id,{title:id,mount(){if(id==='world')throw Error('SECRET_ERROR');}});
  rack.register({id,title:id});
 }
 assert.equal(await rack.open('world'),false);
 const before=root.innerHTML,report=inspectJourneyFrame(host);
 assert.equal(report.code,'JOURNEY_PANEL_LOAD');assert.equal(root.innerHTML,before);
 assert.doesNotMatch(JSON.stringify(report),/SECRET/);
 await rack.open('extensions');assert.equal(inspectJourneyFrame(host).status,'available');
 rack.dispose();await w.happyDOM.abort();
});

test('未设状态字段时回看楼层时地，展开更多后刷新与还原保持展开',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 let version=0;
 const view=mountLiveJourney(d,root,{title:{value:{text:'北门',time:'08:58',world:'歌亚',place:'港口'}}},{
  getJourneyVersion:()=>version,getJourneyStatus:async()=>({empty:true,worldName:'另一处'}),getJourneyContext:async()=>({bundle:fixture()})
 });
 await flush();
 assert.equal(root.querySelector('.tisya-journey-heading').textContent,'歌亚港口');
 assert.match(root.querySelector('.tisya-journey-scene').textContent,/08:58北门/);
 root.querySelector('.tisya-journey-more').click();
 version++;view.refresh();await flush();assert.equal(view.capture().more,true);
 assert.doesNotMatch(root.textContent,/另一处/);
 view.dispose();await w.happyDOM.abort();
});

test('状态页仅为已显示的人物解析头像，不影响自定义字段、零值和进度',async()=>{
 const {mountJourneyStatus,DEFAULT_JOURNEY_PROFILE}=await import('../engine/journey-status.mjs');
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const seen=[],ui=mountJourneyStatus(d,root,{avatar:label=>{seen.push(label);return {url:'blob:visible'};}});
 const view={profile:{id:DEFAULT_JOURNEY_PROFILE.id},empty:false,sections:[{id:'identity',title:'人物',layout:'hero',fields:[{id:'name',field:'name',value:'卡斯特'},{id:'x',label:'进度',type:'progress',value:0,min:0,max:20}]}]};
 ui.update(view);assert.equal(root.querySelector('img').src,'blob:visible');assert.equal(root.querySelector('progress').value,0);
 ui.update({...view,profile:{id:'custom'}});assert.equal(root.querySelector('img'),null);assert.deepEqual(seen,['卡斯特']);
 ui.dispose();await w.happyDOM.abort();
});
