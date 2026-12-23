import {fail,stableId} from './common.mjs';

export const smsMediaRules='sms 保留日常文字。确有需要时可在行首用「〔语音｜8秒〕原话」「〔转账｜金额和币种〕附言」「〔表情〕描述」。时长无据省略，转账只展示已有记录，不发起结算。标记不作联络资料。角色拍一拍时单独写「〔拍一拍〕」，由会话确定双方身份和时间，不作联络资料。';
export const devices={auto:'跟随世界',phone:'手机',letter:'信笺',crystal:'传讯水晶',pad:'终端'};
export function chooseDevice(choice,world=''){
 if(choice&&choice!=='auto'&&Object.hasOwn(devices,choice))return choice;
 if(/科幻|星际|未来|赛博|机甲|太空|星舰|银河|cyberpunk|sci-fi/i.test(world))return 'pad';
 if(/西幻|魔法|魔幻|奇幻|剑与魔|精灵|fantasy/i.test(world))return 'crystal';
 if(/古代|古风|古典|古言|三国|汉末|大唐|朝代|武侠|修仙|仙侠|江湖|古装|[汉唐宋元明清]朝/.test(world))return 'letter';
 return 'phone';
}
export const blankMedia=()=>({device:'auto',frame:'gem',preset:'auto',background:null,threads:{},images:[],stickers:[]});
const label=(v,max)=>typeof v==='string'&&v.length<=max&&!!v.trim()&&!/[\u0000-\u001f\u007f\u2028\u2029<>〔〕{}\[\]]/u.test(v)&&!/(?:https?:|blob:|data:|file:|[/\\])/i.test(v);
const uuid=v=>typeof v==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
const check=(ok,msg)=>{if(!ok)fail('PHONE_MEDIA_INVALID',msg||'图库配置无效，请重新打开后检查。')};
const fields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
export const mediaThread=(key,contact)=>stableId([key,contact]);
export function checkMedia(p){
 check(fields(p,Object.keys(blankMedia()))&&Object.hasOwn(devices,p.device)&&['gem','plain'].includes(p.frame)&&['auto','world','mist','night','paper','forest'].includes(p.preset));
 check(Array.isArray(p.images)&&Array.isArray(p.stickers)&&p.threads&&typeof p.threads==='object'&&!Array.isArray(p.threads));
 const ids=new Set(),names=new Set();
 for(const img of p.images){
  check(fields(img,['id','name'])&&uuid(img.id)&&!ids.has(img.id)&&typeof img.name==='string'&&img.name.length<=90);
  ids.add(img.id);
 }
 const image=id=>['port','city','book','stars','dawn','tower'].includes(id)||ids.has(id)||typeof id==='string'&&/^album:[a-f\d-]{36}$/i.test(id);
 function background(b){
  check(b===null||fields(b,['id','fit','overlay'])&&image(b.id)&&['cover','contain'].includes(b.fit)&&Number.isInteger(b.overlay)&&b.overlay>=0&&b.overlay<=80);
 }
 background(p.background);
 for(const [key,row] of Object.entries(p.threads)){
  check(uuid(key)&&fields(row,['avatar','background'])&&(!row.avatar||image(row.avatar)));
  background(row.background);
 }
 for(const s of p.stickers){
  check(fields(s,['id','name','description','owner','shared'])&&ids.has(s.id)&&(s.owner===null||uuid(s.owner))&&typeof s.shared==='boolean');
  check(label(s.name,24)&&label(s.description,80),'请填写表情名与描述，去掉换行、路径和标记。');
  check(!names.has(s.name.trim()),'请为每个表情取不同的名字。');names.add(s.name.trim());
 }
 return p;
}
export function allowedStickers(profile,contact){
 return (profile?.stickers??[]).filter(s=>s.owner===null||s.shared===true||s.owner===contact);
}
export function stickerRoster(profile,contact){
 if(!profile)return '';
 const list=allowedStickers(checkMedia(profile),contact);
 return list.length?'表情包：'+list.map(s=>s.name+'（'+s.description+'）').join('，'):'';
}
export function smsParts(text){
 const out=[];
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim(),voice=line.match(/^〔语音(?:[｜|](\d{1,4})秒)?〕\s*(.+)$/u),
   money=line.match(/^〔转账[｜|]([^〕]{1,50})〕(.*)$/u),sticker=line.match(/^〔表情〕\s*(.+)$/u);
  if(voice)out.push({type:'voice',text:voice[2],seconds:Number(voice[1])||null});
  else if(money)out.push({type:'transfer',amount:money[1],text:money[2]});
  else if(sticker)out.push({type:'sticker',text:sticker[1]});
  else if(line==='〔拍一拍〕')out.push({type:'pat',text:''});
  else if(out.at(-1)?.type==='text')out.at(-1).text+='\n'+raw;
  else if(line)out.push({type:'text',text:raw});
 }
 return out;
}
