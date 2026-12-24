export const rewrite='Rewrite the supplied image prompt in English. Preserve the character identity, camera angle, framing, palette and background. Return only one English image prompt, without headings or commentary.'
export const defaults={base:'http://127.0.0.1:8787/v1',model:'tuqu-text-task'}
export function connection(base,model=''){
 const u=String(base).trim().replace(/\/$/,'')
 if(!/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?(?:\/[a-zA-Z0-9_-]+)*$/.test(u))throw Error('只接受本机地址，例如 http://127.0.0.1:8787/v1')
 if(!/^[\w./:+@-]{0,120}$/.test(model))throw Error('请检查模型名')
 return {base:new URL(u).href.replace(/\/$/,''),model}
}
export const english=s=>/[a-zA-Z]/.test(s)&&/^[\x20-\x7e\s]+$/.test(s)
export function prepare(op,config,prompt=''){
 const {base,model}=connection(config.base,config.model)
 if(op==='test')return {url:base+'/models'}
 if(!model||!prompt.trim()||prompt.length>6000)throw Error('请填写模型名和单条提示词，最多 6000 字符')
 if(op==='polish')return {url:base+'/chat/completions',body:{model,stream:false,messages:[{role:'system',content:rewrite},{role:'user',content:prompt}]}}
 if(op!=='image'||!english(prompt))throw Error('请先整理成英文提示词，使用英文标点')
 return {url:base+'/images/generations',body:{model,prompt,n:1,response_format:'b64_json'}}
}
export async function sendLocal(request,key,signal,transport=fetch){
 const {url,body}=request
 connection(url)
 const headers=body?{'Content-Type':'application/json'}:{}
 if(key)headers.Authorization='Bearer '+key
 const r=await transport(url,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,headers,signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'})
 if(!r.ok)throw Error('本机服务返回 '+r.status)
 const limit=body?.n?29000000:524288
 if(Number(r.headers?.get('content-length'))>limit)throw Error('响应过大')
 const reader=r.body.getReader(),decoder=new TextDecoder()
 let bytes=0,raw=''
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  if((bytes+=value.length)>limit){await reader.cancel();throw Error('响应过大')}
  raw+=decoder.decode(value,{stream:true})
 }
 const result=JSON.parse(raw+decoder.decode())
 if(!body){
  if(!Array.isArray(result?.data))throw Error('未读到兼容的模型列表')
  return result.data.map(row=>row?.id).filter(k=>typeof k==='string'&&k.length<=120).slice(0,80)
 }
 if(body.messages){
  const answer=result?.choices?.[0]?.message?.content?.trim()
  if(!answer||answer.length>6000||!english(answer))throw Error('没有返回可用的英文提示词')
  return answer
 }
 const b64=result?.data?.[0]?.b64_json
 if(!b64)throw Error('需要图片 base64 回包，不会跟随图片链接')
 const bin=atob(b64.replace(/^data:image\/(?:png|jpeg|webp);base64,/,'')),mime=bin.startsWith('\x89PNG\r\n\x1a\n')?'image/png':bin.startsWith('\xff\xd8\xff')?'image/jpeg':/^RIFF....WEBP/s.test(bin)?'image/webp':''
 if(!mime||bin.length>20971520)throw Error('未收到有效的 PNG、JPEG 或 WebP')
 const bytesOut=new Uint8Array(bin.length)
 for(let i=0;i<bin.length;i++)bytesOut[i]=bin.charCodeAt(i)
 return new Blob([bytesOut],{type:mime})
}

// Inspect headers only, never map a multi-GB checkpoint into the webview.
export async function inspectModel(file){
 const prefix=await file.slice(0,16).arrayBuffer()
 if(new TextDecoder().decode(prefix.slice(4,8))==='TFL3')return 'LiteRT 模型，执行需要匹配的本机后端'
 if(/\.npug$/i.test(file.name))return '可能是设备编译图，无法用作 LoRA 训练底模'
 if(prefix.byteLength<8)throw Error('文件头不完整')
 const len=Number(new DataView(prefix).getBigUint64(0,true))
 if(!len||len>8388608||len+8>=file.size)throw Error('无法识别或文件头超过 8 MiB')
 const h=JSON.parse(await file.slice(8,len+8).text())
 const names=Object.keys(h).filter(n=>n!=='__metadata__')
 if(names.some(n=>/lora_(?:up|down|A|B)\./i.test(n)))return 'LoRA 增量包，需要在完整底模上合并'
 const blocks=new Set(names.map(n=>n.match(/(?:^|\.)blocks\.(\d+)\./)?.[1]).filter(Boolean))
 const types=[...new Set(names.map(n=>h[n]?.dtype))].filter(t=>['BF16','F16','F32','I8','U8'].includes(t))
 const match=blocks.size===28&&names.some(n=>h[n]?.shape?.includes(2048))&&types.some(t=>['BF16','F16'].includes(t))
 return (match?'与 28 层、宽 2048 的结构相符':'未确认是完整 Anima')+' · '+types.join('/')+'。仅检查文件头，无法确认版本或 Turbo，请以玑绘检查为准。'
}
