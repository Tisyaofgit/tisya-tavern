// Split only public, unformatted extra text. The receipt, rather than a label
// supplied by a model, grants the authority to associate any parcel.
const letter=/^【信件[：:]\s*([^|｜【】\n]+?)\s*[|｜]\s*([^|｜【】\n]+?)\s*】\s*(.*)$/u;
const parcel=/^【礼物[：:]\s*([^|｜【】\n]+?)\s*[|｜]\s*([^@＠【】\n]+?)\s*[@＠]\s*([^@＠【】\n]+?)\s*】\s*$/u;
const field=/^(?:【(拆礼物描述|物品描述|物品引用)】\s*[：:]?|(拆礼物描述|物品描述|物品引用)\s*[：:])\s*(.*)$/u;
// A complete plain letter occasionally arrives with a redundant theater wrapper.
// Never extract a quoted letter from prose, custom markup or a hosted card.
function wrappedLetter(row,afterPlay){
 if(row.tag!=='theater'||row.ruleName||row.nativeHosted)return null;
 const match=/^<theater\s+title=(["'])([^"'<>\n]+)\1\s*>([^<>]+)<\/theater>$/iu.exec(row.html?.trim());
 if(!match)return null;
 const label=letter.exec('【'+match[2]+'】'),body=match[3].trim(),head=letter.exec(body.split(/\r?\n/,1)[0]);
 if(!head||body.split('【信件').length!==2)return null;
 if(label){
  if(label[1]!==head[1]||label[2]!==head[2])return null;
 }else if(!afterPlay||/[：:|｜]/u.test(match[2])||!/^【信件[^】]+】[ \t]*\r?\n/u.test(body))return null;
 const rows=split({...row,tag:null,label:null,html:body});
 return rows.length===1&&rows[0].tag==='letter'?rows:null;
}
function split(row,afterPlay=false){
 const wrapped=wrappedLetter(row,afterPlay);if(wrapped)return wrapped;
 if(row.tag||row.ruleName||row.nativeHosted||!row.html?.includes('【信件'))return [row];
 const out=[],plain=[];let mail=null,gift=null,key=null,n=0;
 const flushText=()=>{
  if(plain.some(line=>line.trim()))out.push({...row,id:row.id+'-text-'+out.length,html:plain.join('\n')});
  plain.length=0;
 };
 const finish=()=>{
  if(!mail)return;
  mail.text=mail.lines.join('\n').trim();delete mail.lines;
  if(gift&&gift.openingText&&gift.description&&gift.itemRef)mail.parcel=gift;
  if(mail.text)out.push({id:row.id+'-letter-'+(++n),tag:'letter',label:'来信',html:'',mail});
  mail=null;gift=null;key=null;
 };
 for(const raw of row.html.split(/\r?\n/)){
  const line=raw.trim(),head=letter.exec(line);
  if(head){
   finish();flushText();
   mail={format:'fields',from:head[1],to:head[2],lines:head[3]?[head[3]]:[]};continue;
  }
  if(!mail){plain.push(raw);continue;}
  const box=parcel.exec(line);
  if(box){gift={name:box[1],trigger:box[2],effect:box[3]};key=null;continue;}
  if(gift){
   const f=field.exec(line);
   if(f){key=({'拆礼物描述':'openingText','物品描述':'description','物品引用':'itemRef'})[f[1]||f[2]];gift[key]=f[3].trim();continue;}
  }
  if(/^【[^】\n]+】/u.test(line)){finish();plain.push(raw);continue;}
  if(gift){if(key&&line)gift[key]+='\n'+line;}else mail.lines.push(raw);
 }
 finish();flushText();return out.length?out:[row];
}
export function journeyMailFields(rows){
 let play=false;
 return rows.flatMap(row=>{
  const parts=split(row,play);
  if(parts.some(part=>part.tag==='theater'&&!part.ruleName&&!part.nativeHosted))play=true;
  return parts;
 });
}
