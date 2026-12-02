import {clone} from './common.mjs';
import {preferenceTextKey} from './preferences.mjs';

// Legacy ids are accepted only as migration input. The resulting configuration
// contains current preference ids; no runtime compiler reads the old names.
const single={
 '缇斯亚叙事玩家代写':['N04',{'不代写':'N04-D','仅润色':'N04-C','半托管':'N04-A','全托管':'N04-B'}],
 '缇斯亚叙事重大选择权限':['N06',{'留给玩家':'N06-A','自然停点':'N06-B','写透片段':'N06-C'}],
 '缇斯亚叙事输入转述':['N04',{'不转述':'N04-D','简短承接':'N04-A','完整代演':'N04-B'}],
 '缇斯亚叙事玩家内心代写':['N05',{'不新增':'N05-A','允许微澜':'N05-B','零代写':'N05-C'}],
 '缇斯亚叙事回合停点':['N06',{'待玩家选择时':'N06-A','自然戏剧节拍':'N06-B','片段写透':'N06-C'}],
 '缇斯亚叙事创作模式':['N07',{'互动叙事':'N07-A','大纲扩写':'N07-B','场外交流':'N07-C','考据归档':'N07-D'}],
 '缇斯亚叙事人称':['N02',{'第三':'N02-A','第一':'N02-B','第二':'N02-C','双锚':'N02-D'}],
 '缇斯亚叙事视角主体':['N03',{'对手角色':'N03-A','玩家角色':'N03-B','群像轮换':'N03-C'}],
 '缇斯亚叙事信息视角':['N08',{'限知':'N08-A','戏剧反讽':'N08-B'}],
 '缇斯亚叙事心理呈现':['S08-MindVoice',{'视角人物内心':'S08-MindVoice-A','第一人称心声':'S08-MindVoice-B','表里反差':'S08-MindVoice-C'}],
 '缇斯亚叙事旁线呈现':['N09',{'关闭':'N09-B','转场掠过':'N09-A','独立穿插':'N09-C'}],
 '缇斯亚叙事秘密公开':['N08',{'不揭示未公开秘密':'N08-A','允许戏剧反讽':'N08-B'}],
 '缇斯亚叙事文风':['S05',{'自然小说':'S05-A','冷冽映画':'S05-A','幽微暗流':'S05-B','落地写实':'S05-C','明快轻小说':'S05-D','硬派分镜':'S05-E'}],
 '缇斯亚叙事基调':['P01',{'促狭冷幽默':'P01-A','随世界设定':'P01-B','冷峻写实':'P01-C','明亮温润':'P01-D','紧绷悬疑':'P01-E','苍凉悲剧':'P01-F'}],
 '缇斯亚叙事推进速度':['P02',{'均衡':'P02-A','慢写':'P02-B','快进':'P02-C'}],
 '缇斯亚叙事剧情烈度':['P03',{'适中':'P03-A','平静日常':'P03-B','高压冲突':'P03-C'}],
 '缇斯亚叙事对白比重':['S08-Dial',{'随场景':'S08-Dial-A','密集对白':'S08-Dial-B','言行均衡':'S08-Dial-C','少对白':'S08-Dial-D'}],
 '缇斯亚叙事表达纪律':['S08-Disc',{'克制套话':'S08-Disc-A','极简白描':'S08-Disc-B','浓烈意象':'S08-Disc-C'}],
 '缇斯亚叙事情绪表现':['R04',{'遵循人物':'R04-A','心理暗流':'R04-B','直球坦率':'R04-C'}]
};
const multiple={
 '缇斯亚叙事描写重心':['P08',{'高潮':'P08-A','亲密':'P08-B','言语':'P08-C','心理':'P08-D','动作':'P08-E','日常':'P08-F'}]
};
const booleans={
 '角色主动性':['R01',{true:'R01-A',false:'R01-B'}],
 '角色对白':['S09-Blocks',{true:'S09-Dialogue'}],
 '用户口癖保留':['N10-Plus',{true:'N10-Plus1'}],
 '用户叙事口吻延续':['N10-Plus',{true:'N10-Plus2'}],
 '缇斯亚叙事角色自主':['R01',{true:'R01-A',false:'R01-B'}],
 '缇斯亚叙事防绝望':['P04',{true:'P04-A',false:'P04-B'}],
 '缇斯亚叙事防神化':['R05',{true:'R05-A',false:'R05-B'}],
 '缇斯亚叙事防八股':['S08-Disc',{true:'S08-Disc-A'}],
 '缇斯亚叙事防名词堆砌':['S08-Disc',{true:'S08-Disc-A'}],
 '缇斯亚叙事文风鲜活':['S08-Disc',{true:'S08-Disc-A'}],
 '缇斯亚叙事角色鲜活':['R02',{true:'R02-A'}]
};
const proseKeys=new Set(['缇斯亚叙事战斗规则','缇斯亚叙事关系呈现','缇斯亚叙事内容偏好','缇斯亚叙事状态展示','缇斯亚叙事气氛内容','缇斯亚叙事行内美化','heartDirections']);
const ignored=new Set(['summary','actions','workflowDetail','缇斯亚当前任务','缇斯亚叙事语言配置','缇斯亚叙事步序','缇斯亚MVU兼容','缇斯亚叙事推演详度','缇斯亚叙事人物推演重点','缇斯亚叙事创作摘要详度','缇斯亚叙事作者交流口吻','缇斯亚叙事作者留言']);

export function migrateLegacyPreferenceConfig(legacy,current){
 if(!legacy||typeof legacy!=='object'||Array.isArray(legacy))throw Error('旧版游玩偏好不是有效对象，未删除原数据');
 const next=clone(current),play=next.playDefaults??={};play.choices??={};play.parameters??={};play.textOverrides??={};
 const narrative={...(legacy.narrative&&typeof legacy.narrative==='object'?legacy.narrative:{})};
 for(const key of Object.keys(legacy))if(!['narrative','summary','actions','workflowDetail','heartDirections','角色主动性','角色对白','用户口癖保留','用户叙事口吻延续'].includes(key))narrative[key]??=legacy[key];
 const choose=(group,id)=>{if(id&&!Object.hasOwn(play.choices,group))play.choices[group]=id;};
 const add=(group,id)=>{if(!id)return;const old=Object.hasOwn(play.choices,group)?play.choices[group]:[];if(!Array.isArray(old))return;play.choices[group]=[...new Set([...old,id])];};
 const prose=[];
 for(const [key,value]of Object.entries(narrative)){
  if(value==null||ignored.has(key))continue;
  if(single[key]){const [group,values]=single[key];choose(group,values[value]??(Object.values(values).includes(value)?value:null));continue;}
  if(multiple[key]){const [group,values]=multiple[key];for(const item of Array.isArray(value)?value:[value])add(group,values[item]??(Object.values(values).includes(item)?item:null));continue;}
  if(booleans[key]){const [group,values]=booleans[key],id=values[String(value)];if(['R01','P04','R05','R02'].includes(group))choose(group,id);else if(value===true)add(group,id);continue;}
  if(proseKeys.has(key)&&String(value).trim()){prose.push('【'+key+'】\n'+String(value).trim());continue;}
  if(key==='缇斯亚叙事篇幅区间'){if(Number.isSafeInteger(value?.下限))play.parameters.min_length??=value.下限;if(Number.isSafeInteger(value?.上限))play.parameters.max_length??=value.上限;continue;}
  if(key==='缇斯亚叙事行动选项'){if(Number.isSafeInteger(value?.下限))play.parameters.actions_min??=value.下限;if(Number.isSafeInteger(value?.上限))play.parameters.actions_max??=value.上限;continue;}
  if(key==='缇斯亚叙事语言'){if(String(value).trim())play.parameters.main_language??=String(value).trim();continue;}
  throw Error('旧偏好字段“'+key+'”尚无现行映射，已停止迁移并保留原数据');
 }
 for(const key of ['角色主动性','角色对白','用户口癖保留','用户叙事口吻延续']){
  if(!Object.hasOwn(legacy,key))continue;const [group,values]=booleans[key],id=values[String(legacy[key])];if(group==='R01')choose(group,id);else if(legacy[key]===true)add(group,id);
 }
 if(Array.isArray(legacy.heartDirections)&&legacy.heartDirections.length)prose.push('【heartDirections】\n'+legacy.heartDirections.join('、'));
 else if(typeof legacy.heartDirections==='string'&&legacy.heartDirections.trim())prose.push('【heartDirections】\n'+legacy.heartDirections.trim());
 if(prose.length){
  const selection=['custom:legacy_preferences'],key=preferenceTextKey('TECH',selection),old=play.textOverrides[key];
  if(old&&old.text!==prose.join('\n\n'))throw Error('现行自定义技法原文与旧迁移内容冲突，请人工合并；旧数据仍保留');
  play.textOverrides[key]={id:'legacy_preferences',group:'TECH',selection:JSON.stringify(selection),name:'旧版自定义创作要求',text:prose.join('\n\n'),kind:'custom',enabled:true};add('TECH','custom:legacy_preferences');
 }
 if(!Object.keys(play.textOverrides).length)delete play.textOverrides;
 return next;
}

export function legacyMediaResources(resources=[]){
 const images=[],remaining=[];
 for(const row of resources){
  if(row?.kind==='image'&&typeof row.url==='string'&&/^https?:\/\//i.test(row.url))images.push({id:String(row.id??'').trim(),name:String(row.name??row.id??'').trim(),url:row.url,slot:row.slot??'body'});
  else remaining.push(row);
 }
 return {images,remaining};
}
