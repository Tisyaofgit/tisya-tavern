import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';
import {baseline} from '../engine/config.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {initializeState} from '../engine/materials.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};

const args=process.argv.slice(2),option=(name,fallback='')=>{const index=args.indexOf(name);return index<0?fallback:args[index+1];},sha=value=>createHash('sha256').update(value).digest('hex'),clone=structuredClone;
async function assemble(label){
 const ctx={chatId:'synthetic-empty-opening',characterId:0,extensionSettings:{},chatMetadata:{},chat:[{is_user:true,mes:'游戏开始'}],saveChat:async()=>true,saveSettingsDebounced(){},registerMacro(){}},source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)},expand=value=>String(value??'').replaceAll('{{user}}','合成主控').replaceAll('{{char}}','合成角色');
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage:indexedStorage(new IDBFactory()),persistSettings:async()=>true,persistMetadata:async()=>true,expand,request:async()=>{throw Error('空白开局装配不得调用辅助 API');}});host.register();await host.import({state:initializeState(catalog,{session_ref:ctx.chatId,branch_ref:'main'})});await host.before('normal');
 const enabled=new Set(source.order.filter(row=>row.enabled).map(row=>row.identifier)),messages=source.prompts.filter(row=>!row.marker&&enabled.has(row.identifier)&&expand(row.content).trim()).map(row=>({role:row.role,content:expand(row.content),identifier:row.identifier})),payload={messages};await host.payloadReady(payload);
 const slots=payload.messages.map((message,index)=>({index,identifier:message.identifier??'host:'+(index+1),role:message.role,chars:message.content.length,sha256:sha(message.content)})),order=new Map(source.order.map(row=>[row.identifier,row.name??'']));
 return {format:'tisya.opening-context/1',label,messages:payload.messages,slots:slots.map(row=>({...row,slot:order.get(row.identifier)||row.identifier})),source_sha256:sha(JSON.stringify(source)),catalog_sha256:sha(JSON.stringify(catalog))};
}
function report(main,candidate){
 const groups=input=>{const map=new Map();for(const message of input.messages){const id=message.identifier??'host:'+(input.messages.indexOf(message)+1);if(!map.has(id))map.set(id,[]);map.get(id).push(message);}return map;},left=groups(main),right=groups(candidate),ids=[...new Set([...left.keys(),...right.keys()])],rows=ids.map(identifier=>{const a=(left.get(identifier)??[]).map(row=>row.content).join('\n\n'),b=(right.get(identifier)??[]).map(row=>row.content).join('\n\n'),status=!left.has(identifier)?'added':!right.has(identifier)?'removed':a===b?'unchanged':'changed';return {identifier,slot:candidate.slots.find(row=>row.identifier===identifier)?.slot??main.slots.find(row=>row.identifier===identifier)?.slot??identifier,status,before_chars:a.length,after_chars:b.length,before_sha256:sha(a),after_sha256:sha(b),before:a,after:b};}),summary=Object.fromEntries(['unchanged','changed','added','removed'].map(status=>[status,rows.filter(row=>row.status===status).length]));
 const block=value=>'```text\n'+value.replaceAll('```','` ` `')+'\n```',lines=['# main 与当前候选空白开局实际上下文对比','','来源：两版本分别通过正式 `createMatrixHost` 装配；合成空白角色与输入“游戏开始”；未调用外部模型。','',`main：${main.source_sha256}`,`候选：${candidate.source_sha256}`,'',`消息数：${main.messages.length} → ${candidate.messages.length}；字符数：${main.messages.reduce((n,row)=>n+row.content.length,0)} → ${candidate.messages.reduce((n,row)=>n+row.content.length,0)}。`,'',`保留 ${summary.unchanged} · 修改 ${summary.changed} · 新增 ${summary.added} · 删除 ${summary.removed}`,'','## 逐 identifier／slot','','| identifier | slot | 状态 | main 字符 | 候选字符 |','|---|---|---:|---:|---:|',...rows.map(row=>`| ${row.identifier} | ${row.slot} | ${row.status} | ${row.before_chars} | ${row.after_chars} |`)];
 for(const row of rows.filter(row=>row.status!=='unchanged')){lines.push('','## '+row.identifier,'',`slot：${row.slot}；状态：${row.status}。`,'','### 修改前（main）','',block(row.before),'','### 修改后（当前候选）','',block(row.after));}
 return {format:'tisya.opening-context-comparison/1',summary,rows:rows.map(({before,after,...row})=>row),markdown:lines.join('\n')+'\n'};
}
const mode=option('--compare')? 'compare':'assemble';
if(mode==='assemble'){
 const output=option('--output'),label=option('--label','candidate'),result=await assemble(label);fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({output,label,messages:result.messages.length,chars:result.messages.reduce((n,row)=>n+row.content.length,0)}));
}else{
 const main=JSON.parse(fs.readFileSync(option('--compare')),'utf8'),candidate=JSON.parse(fs.readFileSync(option('--candidate')),'utf8'),result=report(main,candidate),output=option('--output');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output+'.md',result.markdown);fs.writeFileSync(output+'.json',JSON.stringify({...result,markdown:undefined},null,2)+'\n');console.log(JSON.stringify({output,summary:result.summary}));
}
