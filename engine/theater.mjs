import {stageRule,flavorPlan,normalizeFlavors,columnCounts,columnPlan,normalizeColumns,projectSource} from './extension-topics.mjs';
import {fail} from './common.mjs';

export const THEATER_CAST=Object.freeze({
 interaction:'当前场上互动角色', player_interaction:'主控和互动角色',
 followed:'关注角色', player_followed:'主控和关注角色'
});
export const THEATER_TIMELINES=Object.freeze({
 past:'前史互动描补', current:'当前事件的另一位参与者视角', offstage:'场外某角色现在在干什么'
});
export const DEFAULT_THEATER=Object.freeze({
 enabled:false,length:300,direction:'轻松诙谐，丰富人设，日常塑造',cast:'interaction',timeline:'past'
});

export function normalizeTheater(input=DEFAULT_THEATER){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(key=>!Object.hasOwn(DEFAULT_THEATER,key)&&!['count','columns','sourceName','flavors'].includes(key)))fail('WORLDLINE_THEATER','小剧场设置包含未登记字段');
 const value={...DEFAULT_THEATER,...input};
 if(typeof value.enabled!=='boolean'||!Number.isInteger(value.length)||value.length<50||value.length>1500)fail('WORLDLINE_THEATER','小剧场字数须为 50 到 1500 的整数');
 if(typeof value.direction!=='string'||!value.direction.trim()||value.direction.length>300)fail('WORLDLINE_THEATER','请填写 1 到 300 字的内容方向');
 if(!Object.hasOwn(THEATER_CAST,value.cast)||!Object.hasOwn(THEATER_TIMELINES,value.timeline))fail('WORLDLINE_THEATER','请选择已登记的角色范围与时间线');
 if('count' in value&&(!Number.isSafeInteger(value.count)||value.count<0))fail('WORLDLINE_THEATER','每轮幕数须为非负整数');
 if('sourceName' in value&&(typeof value.sourceName!=='string'||value.sourceName.length>40))fail('WORLDLINE_THEATER','小剧场来源名无效');
 if('flavors' in value)value.flavors=normalizeFlavors(value.flavors);
 if('columns' in value)value.columns=normalizeColumns(value.columns);
 columnCounts(value);
 return {...value,direction:value.direction.trim()};
}

const timelineInstructions={
 past:'补写符合已知前史的互动空白。',
 current:'从另一位在场参与者的视角回看本事件，遵守该角色的知情范围。',
 offstage:'写一位候选离场角色在同一时刻的日常。'
};
const literal=value=>JSON.stringify(value).replace(/</gu,'\\u003c').replace(/>/gu,'\\u003e');

export function theaterPrompt(settings,roster,config,excluded=new Set(),extraTag='extra',deliver,macro={}){
 if(!settings?.enabled)return '';
 const {total}=columnCounts(settings);
 if(!total)return '';
 const people=[...(roster?.people?.values()??[])].filter(person=>!excluded.has(person.id)&&!excluded.has(person.dossier));
 const player=people.find(person=>person.level==='主控')??people.find(person=>person.id===config.user_ref||person.dossier===config.user_ref);
 const followed=settings.cast==='followed'||settings.cast==='player_followed';
 const eligible=people.filter(person=>person!==player&&(followed?
  config.focus_character_refs.some(ref=>ref===person.id||ref===person.dossier):
  person.level==='在场焦点'||person.level==='在场次要'&&person.id===config.interaction_target_ref));
 const onstage=person=>['在场焦点','在场次要'].includes(person.level);
 const subject=eligible.filter(person=>settings.timeline==='offstage'?person.level==='离场索引':settings.timeline==='current'?onstage(person):true);
 const allowed=settings.cast.startsWith('player_')&&player&&settings.timeline!=='offstage'?[player,...subject]:subject;
 // A cast index can lag behind the current scene. Never suppress an enabled
 // theater or misidentify the player as the other participant on an empty match.
 const cast=subject.length?'候选角色 '+literal(allowed.map(person=>person.name)):'涉及角色：'+THEATER_CAST[settings.cast];
 const names={...macro.names};
 if(!settings.cast.startsWith('player_')||settings.timeline==='offstage'||player&&excluded.has(player.id))names.actor='';
 if(names.other&&!subject.some(p=>p.name===names.other))names.other='';
 const projected=projectSource({...settings,name:settings.sourceName||''},names);
 const columns=columnPlan(projected,names,macro.seed??[]);
 const flavors=flavorPlan(projected,names,macro.seed,macro.nightKey);
 const format=total>1?'小剧场：本轮在 <'+extraTag+'> 内按序写 '+total+' 个 <theater title="小标题">纯叙事文本</theater>，各自独立。每个小标题用 1 至 6 个字，每幕约 '+settings.length+' 字。':'小剧场：本轮在 <'+extraTag+'> 内必写一个 <theater title="小标题">纯叙事文本</theater>。小标题用 1 至 6 个字，正文约 '+settings.length+' 字。';
 if(deliver)deliver(format);
 return [
  (deliver?'小剧场：':format+'\n')+'优先写人物反差与萌点；内容方向 '+literal(projected.direction)+'。'+timelineInstructions[settings.timeline],
  ...(columns?['各幕依次按栏目写 '+literal(columns)+'。空项沿用内容方向。栏目只定写法，不增加角色或知情。']:[]),
  ...(flavors?[stageRule+'逐幕口味 '+literal(flavors)]:[]),
  cast+'。遵守主控权限；小剧场独立于正文，不推进主时间线或提交状态。'
 ].join('\n');
}
