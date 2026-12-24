import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {extendTagCatalog} from '../engine/tag-catalog.mjs'
import {extendPhoneFormCatalog} from '../engine/phone-form-contract.mjs'
import {worldlineFormSchemas} from '../engine/worldline-schema.mjs'
import {sample} from '../engine/atelier/genesis-panel.js'
import {genesisForms,readGenesisSheet} from '../engine/genesis-forms.mjs'
import {
 registerSheet,newDraft,cell,sheet,review,revise,confirmCore,archive,stageChanges,applyChanges,
 toPerson,summary,selectedRows,partEnabled,setPartEnabled,selectForm,formCount
} from '../engine/atelier/genesis.mjs'

const directory='X_PHONE_DIRECTORY',social='X_SOCIAL_ACCOUNTS'
const schema=Object.fromEntries([...extendTagCatalog(extendPhoneFormCatalog(catalog)).tables,...worldlineFormSchemas(sample)].map(t=>[t.id,t]))
const tables=new Proxy({},{get(_,key){assert.doesNotMatch(key,/^X_/)}})
const {forms}=genesisForms({schema,tables},[sample])
const choose=(d,key,value)=>{revise(d,key,value);review(d,key,'pass')}
function author(){
 const d=registerSheet(newDraft(),forms)
 for(const k of ['plan','tags','unique','anchor'])revise(d,k,'钉在门上的花')
 confirmCore(d)
 choose(d,'name','花匠')
 choose(d,'diction','问好时先问花')
 return d
}
const read=(d,input)=>readGenesisSheet(input,forms,selectedRows(d)).result

test('phone forms are opt-in projections, preserving the original numbering without internal fields',()=>{
 const d=author()
 assert.equal(selectedRows(d).some(x=>x.phone),false)
 assert.equal(formCount(d,directory),0)
 assert.throws(()=>read(d,'【网络账号／1】\n11：花'))
 selectForm(d,directory,1)
 selectForm(d,social,2)
 assert.equal(formCount(d,social),2)
 for(const [id,numbers] of [[directory,[7,8]],[social,[11,12,14,18,19,20,21,22]]]){
  assert.deepEqual(selectedRows(d).filter(x=>x.table===id&&x.record===1).map(x=>x.row),numbers)
 }
 for(const line of ['【网络账号／1】\n10：内部业务编号','【网络账号／1】\n17：关注关系','【网络账号／3】\n11：第三个','【手机 · 人物联络档案／1】\n3：索引']){
  assert.throws(()=>read(d,line))
 }
 for(const n of [9,-1,1.5,'2'])assert.throws(()=>selectForm(d,social,n))
 assert.throws(()=>selectForm(d,directory,2))
 assert.throws(()=>selectForm(d,'X_SOCIAL_OUTBOX',1))
 assert.throws(()=>selectForm(registerSheet(newDraft('W03'),forms),directory,1))
 assert.equal(formCount(d,social),2)
})

test('two accounts on the same platform, private contacts and dated counts are edition data only',()=>{
 const d=author(),library=[]
 selectForm(d,directory,1);selectForm(d,social,2)
 const changes=stageChanges(d,read(d,`【手机 · 人物联络档案／1】
7：00-XX
8：CANARY_ADDRESS
【网络账号／1】
11：花匠
12：@garden
18：繁花
19：公开
20：123
21：开业当天
22：00123
【网络账号／2】
11：一片草叶
12：@grass
18：繁花
20：0
22：00007`))
 applyChanges(d,changes)
 for(const x of changes)review(d,x.key,'pass')
 const v=archive(d,library,true)
 const phone=v.records.filter(x=>x.editionOnly)
 assert.equal(phone.length,3)
 assert.equal(phone[0].private,true)
 assert.equal(phone[0].values.phone_number,'00-XX')
 assert.equal(phone[0].values.address,'CANARY_ADDRESS')
 assert.deepEqual(phone.slice(1).map(x=>[x.group,x.private,x.values.follower_count,x.values.platform_uid]),[[1,false,123,'00123'],[2,true,0,'00007']])
 assert.equal(phone[1].values.measured_at,'开业当天')
 assert.doesNotMatch(JSON.stringify(toPerson(v,0)),/CANARY_ADDRESS|@grass|00-XX/)
 selectForm(d,directory,0);selectForm(d,social,1)
 const trimmed=archive(d,library,true)
 assert.doesNotMatch(JSON.stringify(trimmed),/CANARY_ADDRESS|@grass|00-XX/)
 assert.equal(v.records.filter(x=>x.editionOnly).length,3)
 selectForm(d,directory,1);selectForm(d,social,2)
 assert.equal(cell(d,social+'.2.handle').value,'@grass')
 assert.equal(cell(d,directory+'.address').status,'pass')
 const redone=registerSheet(structuredClone(trimmed.draft),forms)
 selectForm(redone,social,2)
 assert.equal(cell(redone,social+'.2.handle').value,'')
})

test('private form values cannot reappear through stale patches, hidden sections or disabled packs',()=>{
 const d=author()
 selectForm(d,social,2)
 const changes=stageChanges(d,read(d,'【网络账号／2】\n11：CANARY_ACCOUNT'))
 selectForm(d,social,1)
 assert.throws(()=>applyChanges(d,changes),/STALE/)
 for(const v of ['-1','0.5','1e3','9007199254740992']){
  revise(d,social+'.follower_count',v)
  assert.throws(()=>review(d,social+'.follower_count','pass'))
 }
 revise(d,social+'.visibility','未知')
 assert.throws(()=>review(d,social+'.visibility','pass'))
 selectForm(d,social,0)
 choose(d,'gender','男')
 setPartEnabled(d,'P02',false)
 assert.equal(partEnabled(d,'P02'),false)
 assert.equal(selectedRows(d).find(x=>x.key==='name').part,'P02')
 assert.equal(selectedRows(d).some(x=>x.key==='gender'),false)
 assert.equal(stageChanges(d,{true_name:'CANARY_NAME'}).length,0)
 assert.equal(summary(d).pending,0)
 const v=archive(d,[],true)
 assert.equal(v.values.gender,undefined)
 assert.equal(v.draft.cells.gender,undefined)
 setPartEnabled(d,'P02',true)
 assert.equal(cell(d,'gender').status,'pass')
})

test('live label extensions are deduplicated and registered media, links and YAML retain independent scopes',()=>{
 const d=author(),pack=forms.find(t=>t.pack)
 const all=sheet(d)
 assert.equal(all.length,new Set(all.map(x=>x.key)).size)
 assert.equal(all.filter(x=>x.owner==='tags').length,4)
 assert.equal(all.find(x=>x.key==='character_tag_ids').table,'T_CHAR_DOSSIER')
 selectForm(d,'T_CHAR_SECRETS',2);selectForm(d,'portrait',1);selectForm(d,pack.id,1,'P03')
 setPartEnabled(d,'P03',false);setPartEnabled(d,'P10',false)
 assert.ok(selectedRows(d).some(x=>x.key==='portrait'))
 assert.deepEqual({...read(d,'【人物秘密金库／2】\n4：钟\n【值夜／1】\n3：晚班\n4：0')},{r0_1_name:'钟',[pack.id+'.shift']:'晚班',[pack.id+'.rounds']:'0'})
 assert.throws(()=>read(d,'【值夜／1】\n2：内部归属'))
 assert.throws(()=>archive(d,[],true),/审定/)
 choose(d,pack.id+'.shift','晚班')
 registerSheet(d,forms.filter(f=>!f.pack))
 assert.throws(()=>archive(d,[],true),/停用/)
 selectForm(d,pack.id,0)
 assert.equal(archive(d,[],true).records.some(x=>x.tableId===pack.id),false)
})
