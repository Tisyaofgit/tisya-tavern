import {clone,fail} from './common.mjs';
import {APPEARANCE_OWNERS,withAppearanceOverrides} from '../appearance-settings.js';
import {SOUNDS} from '../touch-audio.js';

const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const text=(value,label,max=160)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail('WORKSHOP_TEXT',label+'必须是非空文本且不超过 '+max+' 字');return value;};
const identifier=value=>/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i.test(value??'')&&value.length<=160;
const PALETTES=new Set(['ink','muted','accent','panel','control','tooltip','border','orb','shadow','surface']);
const EFFECTS=new Set(['水纹','涟漪','斜雨','落雪','萤火']);
function css(value,label){
 if(value===undefined)return '';
 const source=text(value,label,60000);
 if(/@|url\s*\(|expression\s*\(|javascript\s*:|behavior\s*:|position\s*:\s*fixed|z-index\s*:|!important/iu.test(source))fail('WORKSHOP_THEME_CSS',label+'包含越权样式');
 for(const selector of source.split('}').slice(0,-1).map(part=>part.split('{')[0]).filter(part=>part!==undefined))if(!selector.includes('.tisya-'))fail('WORKSHOP_THEME_CSS',label+'只能作用于 tisya 组件');
 return source;
}
function palette(value,label){
 if(value===undefined)return {};
 if(!plain(value))fail('WORKSHOP_THEME_PALETTE',label+'必须是对象');
 for(const [key,color]of Object.entries(value)){
  if(!PALETTES.has(key))fail('WORKSHOP_THEME_PALETTE','未知主题令牌：'+key);
  text(color,label+'.'+key,240);if(/url\s*\(|var\s*\(|javascript\s*:/iu.test(color))fail('WORKSHOP_THEME_PALETTE',label+'.'+key+'包含无效引用');
  if(key==='surface'&&!/^#[0-9a-f]{6}$/iu.test(color))fail('WORKSHOP_THEME_PALETTE','surface 必须是六位 hex 颜色');
 }
 return clone(value);
}
function appearance(value,label){
 if(value===undefined)return {};
 if(!plain(value))fail('WORKSHOP_THEME_APPEARANCE',label+'必须是 owner 差量对象');
 const out={};for(const [owner,values]of Object.entries(value)){if(!APPEARANCE_OWNERS[owner])fail('WORKSHOP_TARGET','外观区块不存在');withAppearanceOverrides({},owner,values);out[owner]=clone(values);}return out;
}
function variant(value,label){
 if(!exact(value,['palette','css','appearance']))fail('WORKSHOP_THEME_PACK',label+'字段无效');
 return {palette:palette(value.palette,label+'.palette'),css:css(value.css,label+'.css'),appearance:appearance(value.appearance,label+'.appearance')};
}
export function validateThemeFamily(value){
 if(!exact(value,['family','label','day','night']))fail('WORKSHOP_THEME_PACK','主题包字段无效');
 if(!identifier(value.family))fail('WORKSHOP_THEME_FAMILY','主题族 ID 无效');text(value.label,'主题名称',120);
 if(!value.day&&!value.night)fail('WORKSHOP_THEME_PACK','主题至少需要一个日间或夜间变体');
 return {family:value.family,label:value.label,day:value.day?variant(value.day,'日间'):null,night:value.night?variant(value.night,'夜间'):null};
}
export function validateFontAsset(value,license){
 if(!exact(value,['name','url','format']))fail('WORKSHOP_FONT','字体资源字段无效');text(value.name,'字体名称',120);text(value.url,'字体地址',2048);text(license,'字体许可',20000);
 const url=new URL(value.url);if(url.protocol!=='https:')fail('WORKSHOP_FONT_URL','字体只接受 HTTPS 来源');
 if(!['ttf','otf','woff','woff2'].includes(value.format))fail('WORKSHOP_FONT_FORMAT','字体格式无效');
 return {name:value.name,url:value.url,format:value.format,license};
}
export function validateEffectPreset(value){
 if(!exact(value,['label','background','click']))fail('WORKSHOP_EFFECT','效果预设字段无效');text(value.label,'效果名称',120);
 const out={label:value.label};
 if(value.background!==undefined){
  const row=value.background;if(!exact(row,['mode','values']))fail('WORKSHOP_EFFECT','背景效果字段无效');if(!['自选组合','自动轮换','关闭'].includes(row.mode))fail('WORKSHOP_EFFECT','背景播放方式无效');
  if(!plain(row.values))fail('WORKSHOP_EFFECT','背景组合必须是对象');const values={};for(const [key,enabled]of Object.entries(row.values)){if(!EFFECTS.has(key)||typeof enabled!=='boolean')fail('WORKSHOP_EFFECT','背景效果项无效');values[key]=enabled;}out.background={mode:row.mode,values};
 }
 if(value.click!==undefined){
  const row=value.click;if(!exact(row,['ripple','sound','type','volume']))fail('WORKSHOP_EFFECT','点击效果字段无效');
  for(const key of ['ripple','sound'])if(row[key]!==undefined&&typeof row[key]!=='boolean')fail('WORKSHOP_EFFECT','点击开关无效');
  if(row.type!==undefined&&!Object.hasOwn(SOUNDS,row.type))fail('WORKSHOP_EFFECT','音效类型无效');if(row.volume!==undefined&&(!Number.isFinite(row.volume)||row.volume<0||row.volume>100))fail('WORKSHOP_EFFECT','音量无效');
  out.click=clone(row);
 }
 if(!out.background&&!out.click)fail('WORKSHOP_EFFECT','效果预设不能为空');return out;
}
