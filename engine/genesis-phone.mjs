import {directorySchema,DIRECTORY_LIMITS} from './phone-directory.mjs'
import {PHONE_FORM_SCHEMAS} from './phone-form-contract.mjs'

// Explicit authoring allowlist. The program-owned phone and the account
// graph are never read, seeded or updated by these edition-only projections.
const accounts='X_SOCIAL_ACCOUNTS'
const accountContract=PHONE_FORM_SCHEMAS.find(t=>t.id===accounts)
const contactFields={
 phone_number:{hint:'虚构联络号，可用代号或掩码。保留前导零。',limit:DIRECTORY_LIMITS.phone_number},
 address:{hint:'虚构住址。可只写街区、住宅称呼和收件限制。',limit:DIRECTORY_LIMITS.address}
}
const socialFields={
 name:{hint:'网络名称，可与本名不同。',limit:100},
 handle:{hint:'平台上的账号标识，如 @昵称。与网名、固定平台用户编号分开。',limit:DIRECTORY_LIMITS.handle},
 bio:{hint:'主页签名或简介。',limit:DIRECTORY_LIMITS.bio},
 platform:{hint:'账号所在平台。同一平台的不同账号分别填写。',limit:80},
 visibility:{type:'ENUM',options:['公开','关注者','私密'],hint:'账号可见范围。未选按私密保管。'}
}
function form({id,label,fields},allowed,maxRecords,isPrivate){
 const cells=[]
 for(const [i,f] of fields.entries()){
  if(!Object.hasOwn(allowed,f.key))continue
  cells.push({row:i+1,key:f.key,label:f.label,type:f.type,required:false,...allowed[f.key]})
 }
 if(cells.length!==Object.keys(allowed).length)throw Error('GENESIS_PHONE_SCHEMA')
 return {id,title:label,owner:'cells',extra:true,phone:true,private:isPrivate,maxRecords,fields:cells}
}
export function genesisPhoneForms(schema){
 const forms=[form(directorySchema,contactFields,1,true)]
 const source=schema[accounts]
 if(!source)return forms
 // Fill in registered contract columns for a base catalog before runtime
 // augmentation. Keep the original positions, including inaccessible gaps.
 const fields=[...source.fields]
 for(const f of accountContract.fields)if(!fields.some(x=>x.key===f.key))fields.push(f)
 const social=form({...source,fields},socialFields,8,false)
 // A dated fictional audience size is not a count of live follower edges.
 social.fields.push(
  {row:fields.length+1,key:'follower_count',label:'粉丝数量',type:'INTEGER',minimum:0,required:false,hint:'此时点的虚构粉丝数，填非负整数。'},
  {row:fields.length+2,key:'measured_at',label:'统计时点',type:'TEXT',limit:100,required:false,hint:'故事内的日期或事件，如首映前一晚。'},
  {row:fields.length+3,key:'platform_uid',label:'平台用户编号',type:'TEXT',limit:100,required:false,hint:'虚构账号的固定 ID / UID，保留前导零。不要填内部记录编号。'}
 )
 forms.push(social)
 return forms
}
