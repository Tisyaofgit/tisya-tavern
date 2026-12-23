// Only the selected transport receives the reviewed text. Never follow redirects,
// auto-submit another job, or put a bearer in a URL, thrown message or record.
export const services={voice:'https://audio.latent.moe',image:'https://latent.moe'};
export const codes={
 MEDIA_PACK:'请导入完整的 Tisya-ZH-1.1.bin 中文基础包。校验未通过，原包保留。',
 MEDIA_NO_PACK:'这台设备尚未导入中文基础包。请前往世界 → 管理 → 资源库 → 声画工坊。',
 MEDIA_RECIPE:'请选择离线试音室导出的 .voice.json 中文音色配方。',
 MEDIA_ENGINE:'无法启动离线引擎，请检查设备内存、浏览器支持和基础包。',
 MEDIA_INFER:'未能合成这段语音，请缩短台词后再试。',MEDIA_LENGTH:'这段对白太长，请分成短句试听。',
 MEDIA_PHONEME:'含不支持的字词，请在读音替换里为它填写常用汉字。',
 MEDIA_DICTIONARY:'每行书写一组 原词=读音，最多 48 组，每项限 48 字，原词不可重复。',MEDIA_EMPTY:'请填写本次内容或选择音色',MEDIA_KEY:'请填写对应站点的密钥，语音和生图使用不同密钥',
 MEDIA_AUTH:'认证失败，请检查密钥',MEDIA_DENIED:'访问被拒绝（403），请核对账号权限和网络',
 MEDIA_STORAGE:'生图站的个人库存已满，请在站内管理作品',MEDIA_LIMIT:'额度或并发受限，请稍后再试',MEDIA_BUSY:'服务暂时没有可用节点',MEDIA_UNKNOWN:'音色、任务或作品不存在',
 MEDIA_INPUT:'请核对文本、参数和音色是否已发布',MEDIA_JOB:'任务未完成，请在站内查看',MEDIA_DATA:'返回内容无效或过大',
 MEDIA_TIMEOUT:'等待超时，已提交的任务可能仍在运行',MEDIA_NETWORK:'连接失败，请检查服务地址、网络和跨域权限',
 MEDIA_CANCEL:'已停止',MEDIA_TARGET:'没有唯一匹配的档案，请在资源库选择人物',MEDIA_CHANGED:'聊天、档案或绑定已变化，请重新打开',
 MEDIA_OFF:'请先在世界 → 管理 → 资源库绑定音色',MEDIA_VOICE:'此设备没有所选的本机音色，请重新选择',
 MEDIA_PLAY:'设备未能播放，尝试停下其他朗读后再点一次',MEDIA_SAVE:'保存失败，请重新打开资源库检查',MEDIA_PORT:'本机端口须在 1024 至 65535 之间'
};
export function problem(code){return Object.assign(Error(codes[code]),{code});}
export const safeCode=(err,fallback='MEDIA_NETWORK')=>Object.hasOwn(codes,err?.code)?err.code:err?.name==='AbortError'?'MEDIA_CANCEL':fallback;
export function credential(kind,input){
 const key=String(input??'').trim();
 if(!new RegExp('^lat_'+(kind==='voice'?'tk':'sk')+'_[a-zA-Z0-9_-]{12,300}$').test(key))throw problem('MEDIA_KEY');
 return key;
}
export function portNo(value){
 if(!/^\d{4,5}$/.test(String(value))||+value<1024||+value>65535)throw problem('MEDIA_PORT');
 return Number(value);
}
const number=(v,max=100)=>{if(!Number.isSafeInteger(v)||v<0||v>max)throw problem('MEDIA_INPUT');return v;};
const smallId=id=>{if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw problem('MEDIA_JOB');return id;};
const text=(value,length)=>{if(typeof value!=='string'||!value.trim()||value.length>length)throw problem('MEDIA_EMPTY');return value.trim();};
async function media(r,kind,loopback=false){
 const limit=kind==='image'?16*1024**2:24*1024**2;
 if(Number(r.headers.get('content-length'))>limit)throw problem('MEDIA_DATA');
 const blob=await r.blob();
 // Some local Android forwarders label their WAV as generic binary.
 // Accept only RIFF/WAVE here, never HTML, JSON, or arbitrary binary.
 if(loopback&&blob.size>=44&&blob.size<=limit&&['','application/octet-stream','binary/octet-stream'].includes(blob.type.split(';')[0])){
  const h=new DataView(await blob.slice(0,12).arrayBuffer());
  if(h.getUint32(0)===0x52494646&&h.getUint32(8)===0x57415645)return blob.slice(0,blob.size,'audio/wav');
 }
 if(!blob.size||blob.size>limit||!(kind==='image'?/^image\/(png|jpeg|webp)$/:/^audio\/(mp3|mpeg|ogg|opus|x-wav|wav|wave|webm|mp4)$/).test(blob.type.split(';')[0]))throw problem('MEDIA_DATA');
 return blob;
}
function wait(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(problem('MEDIA_CANCEL'));
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
  function abort(){clearTimeout(timer);reject(problem('MEDIA_CANCEL'));}
  signal?.addEventListener('abort',abort,{once:true});
 });
}
export function synthesisNet({client=(...args)=>fetch(...args),sleep=wait}={}){
 async function send(url,{key,body,signal}={}){
  if(signal?.aborted)throw problem('MEDIA_CANCEL');
  const headers=key?{Authorization:'Bearer '+key}:{};
  if(body){headers['Content-Type']='application/json';headers['Idempotency-Key']=crypto.randomUUID();}
  const r=await client(url,{method:body?'POST':'GET',headers,signal,body:body&&JSON.stringify(body),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});
  if(r.status===504&&body?.voice)return r;
  if(!r.ok)throw problem(({400:'MEDIA_INPUT',401:'MEDIA_AUTH',402:'MEDIA_LIMIT',507:'MEDIA_STORAGE',403:'MEDIA_DENIED',404:'MEDIA_UNKNOWN',409:'MEDIA_JOB',413:'MEDIA_INPUT',422:'MEDIA_INPUT',429:'MEDIA_LIMIT',503:'MEDIA_BUSY',504:'MEDIA_TIMEOUT'})[r.status]??'MEDIA_NETWORK');
  return r;
 }
 const local=port=>'http://127.0.0.1:'+portNo(port);
 const remote=(kind,path,key,signal,body)=>send(services[kind]+path,{key:credential(kind,key),body,signal});
 async function voices(port,signal){
  const data=await (await send(local(port)+'/voices',{signal})).json();
  const catalog=data?.data?.catalog;
  if(!data?.success||!catalog||typeof catalog!=='object')throw problem('MEDIA_DATA');
  const out=[];
  for(const [group,voices] of Object.entries(catalog)){
   if(!Array.isArray(voices))continue;
   for(const v of voices){
    if(!(typeof v?.id==='string'&&v.id.trim()&&v.id.length<=200||Number.isSafeInteger(v?.id)&&v.id>=0))continue;
    out.push({id:String(v.id),label:String(v.name||v.id).slice(0,70),group:group.slice(0,60)});
    if(out.length>=3000)return out;
   }
  }
  return out;
 }
 async function check(kind,key,signal){
  if(kind==='voice'){
   const data=await (await remote('voice','/v1/voices',key,signal)).json();
   if(!Array.isArray(data?.data))throw problem('MEDIA_DATA');
   const voices=data.data.filter(v=>v?.published===true&&v.status==='active'&&typeof (v.slug||v.id)==='string')
    .map(v=>({id:v.slug||v.id,label:String(v.name||v.slug||v.id).slice(0,70)}));
   return {count:data.data.length,voices};
  }
  const data=await (await remote('image','/api/generate/status',key,signal)).json();
  if(!Number.isInteger(data.workersOnline))throw problem('MEDIA_DATA');
  return data.workersOnline;
 }
 async function speak(p,input,{key,signal,onJob=()=>{},job}={}){
  let response;
  if(p.mode==='multi'){
   // MultiTTS 1.8.3 interprets [[...]] as instructions. Story text has
   // no authority to alter the bound voice's volume, speed, or pauses.
   let line=text(input,1800).replace(/\[\[[\s\S]*?\]\]|<<[^<>\n]+>>/gu,'').trim();
   if(p.pause){
    if(![150,300,500,800].includes(p.pause))throw problem('MEDIA_INPUT');
    line=line.replace(/([。！？!?；;]+)(?=[^。！？!?；;]*[\p{L}\p{N}])/gu,'$1[[PAUSE:'+p.pause+']]');
   }
   if(line.length>3600)throw problem('MEDIA_INPUT');
   if(!line)throw problem('MEDIA_EMPTY');
   const params=new URLSearchParams({text:line,voice:text(p.voice,200),speed:number(p.speed),volume:number(p.volume??100),pitch:number(p.pitch)});
   response=await send(local(p.port)+'/forward?'+params,{signal});
  }else if(p.mode==='latent'){
   if(job)response=await remote('voice','/api/jobs/'+smallId(job)+'/audio',key,signal);
   else response=await remote('voice','/v1/audio/speech',key,signal,{input:text(input,1800),voice:text(p.voice,200),instructions:p.tone?text(p.tone,60):undefined,response_format:'mp3'});
   if(response.status===504){
    const jobId=(await response.json()).job_id;
    if(jobId)onJob(smallId(jobId));throw problem('MEDIA_TIMEOUT');
   }
  }else throw problem('MEDIA_OFF');
  return media(response,'voice',p.mode==='multi');
 }
 async function draw({key,prompt,seed,resolution,job,signal,onJob=()=>{}}){
  if(!job){
   const body={prompt:text(prompt,2000),resolution,steps:4};
   if(!['portrait','landscape','square'].includes(resolution))throw problem('MEDIA_INPUT');
   if(seed!==''&&seed!=null){
    if(!/^\d+$/.test(String(seed)))throw problem('MEDIA_INPUT');
    body.seed=number(Number(seed),Number.MAX_SAFE_INTEGER);
   }
   if(await check('image',key,signal)<1)throw problem('MEDIA_BUSY');
   job=smallId((await (await remote('image','/api/generate',key,signal,body)).json()).id);
  }
  for(let n=0;n<45;n++){
   onJob(smallId(job));
   const state=await (await remote('image','/api/generate/'+job,key,signal)).json();
   if(state.status==='succeeded')return {blob:await media(await remote('image','/api/media/'+smallId(state.artworkId)+'?size=preview',key,signal),'image'),seed:state.seed};
   if(!['queued','leased','running'].includes(state.status))throw problem('MEDIA_JOB');
   await sleep(3000,signal);
  }
  throw problem('MEDIA_TIMEOUT');
 }
 return {voices,speak,check,draw};
}
