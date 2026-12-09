import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {mapFateDossier,mapFateSubarchive,fateDossierCoverage,projectFateCharacter} from '../engine/fate-atlas.mjs';

const raw={姓名:'合成主控',昵称:'小烛',性别:'男',世界类型行:'万物法典 · 云澜',简介:'合成摘要',台词:'先观察。',形态体貌:{人形:{身型:'修长',外貌:'墨发',体貌:['细鳞'],详述:'常态'},半兽:{身型:'蟒尾',外貌:'墨发',体貌:['蟒尾'],详述:'半兽'}},种族:['蛇兽人'],感官:{仪态:['夜露'],外着:['高领'],声语:['通用语']},居所神眷:['自然之母'],生辰:['冬第47日'],生辰注记:'获救纪念',档案链接:{种族:['RACE_BEAST_SNAKE'],居所神眷:['LOC_BEAST_BARN'],生辰:['EV_RANCH_00']},分卷档案:{persona:{outer_mask:{desc:'冷静外壳'},inner_core:{desc:'偏执内里'},helix:[['独占最近位置','克制表达'],['核心矛盾：外冷内热'],['绝对恐惧：可信者遇险'],['碎裂点：被替换']],likes:['热汤'],dislikes:['铁器'],taboos:'仅允许可信之人触碰',agenda:'巡逻修栏',speech_style:'低冷简短',stimuli:[{trigger:'锁骨被擦过',badge:'防御瓦解',response:'绷紧'}]}},形态:'人形',位置:'镜湖书斋',子位置:'右侧半阴',心声:'再等一秒就好。',待办:'修栏',状态:'轻伤',生效誓约:'修栏',誓约标题:'修栏',誓约副标:'剩余3日','属性.意志':240,'属性.智力':480,'属性.魅力':300,'属性.敏捷':360,'属性.力量':400,'属性.体质':420,'资源.体力':200,'资源值.体力.当前':200,'资源值.体力.上限':200,'资源.魔力':110,'资源值.魔力.当前':110,'资源值.魔力.上限':110,'资源.精力':null,'资源值.精力.当前':null,'资源值.精力.上限':null,'资源.行动点':null,'资源值.行动点.当前':null,'资源值.行动点.上限':null,世界标尺:'云澜'};

test('fate dossier maps all original top-level keys and keeps schema decoding valid',()=>{
 const values=mapFateDossier(raw),engine=new Runtime(initializeState(catalog,{session_ref:'fate-atlas-test',branch_ref:'main'}));
 engine.newRecord('T_CHAR_DOSSIER',values,'dossier-main');
 assert(fateDossierCoverage(raw).every(row=>row.mapped));
 assert.equal(values.summary,'合成摘要');assert.equal(values.signature_quote,'先观察。');assert.equal(values.form_variants.length,2);
 assert.match(values.core_contradiction,/外冷内热/);assert.match(values.mask_fissures,/防御瓦解/);
 const view=projectFateCharacter(engine.data,'dossier-main');assert.equal(view.quote,'先观察。');assert.equal(view.thought,'再等一秒就好。');
 assert.deepEqual(view.archiveLinks,{种族:['蛇兽人'],居所神眷:['荒废兽栏'],生辰:['雪洞相依']});
});

test('subarchive specs preserve labels instead of internal IDs',()=>{
 const detail=mapFateSubarchive({code:'III-E',title:'修栏',badge:'生效中',quote:'约定',specs:[['双方','沈照 ↔ 陆离'],['期限','剩余3日']],lore:'完成动作后核销',refs:[{label:'沈照 · 执行人'}]});
 assert.equal(detail.specs[0].label,'双方');assert.equal(detail.specs[0].value,'沈照 ↔ 陆离');assert.equal(detail.refs[0].label,'沈照 · 执行人');
});
