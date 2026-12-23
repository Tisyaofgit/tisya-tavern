// Self-contained. Only the verified WASM segment is executable.
export function kokoroWorker(layout,runtime){
let ort,session,tokens,words,styles,ids;

const text=new TextDecoder();
async function boot(file){
 if(!file||file.byteLength!==layout.bytes)throw Error('请选择随附的中文基础包。');
 const read=async name=>{
  const [start,size,hash]=layout.parts[name];
  const data=new Uint8Array(file,start,size);
  postMessage({kind:"checking-"+name});
  const dig=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  if(Array.from(dig,n=>n.toString(16).padStart(2,'0')).join('')!==hash)throw Error('基础包校验未通过，请重新选择。');
  return data;
 };
 ort=runtime;
 ort.env.wasm.numThreads=1;
 ort.env.wasm.proxy=false;
 ort.env.wasm.wasmPaths={mjs:self.location.href};
 ort.env.wasm.wasmBinary=(await read('wasm')).slice();
 ort.env.logLevel='error';
 const lex=text.decode(await read('lexicon'));
 tokens=new Map(text.decode(await read('tokens')).trimEnd().split(/\r?\n/).map(line=>[line.slice(0,line.lastIndexOf(' ')),Number(line.slice(line.lastIndexOf(' ')+1))]));
 words=new Map();
 for(const row of lex.trim().split(/\r?\n/)){
  const ix=row.indexOf(' ');if(ix<=0)continue;
  const items=row.slice(ix+1).trim().split(/\s+/).map(s=>tokens.get(s));
  if(items.every(n=>n!==undefined))words.set(row.slice(0,ix),items);
 }
 ids=layout.names;
 styles=new Float32Array((await read('voices')).slice().buffer);
 postMessage({kind:'loading'});
 const model=await read('model');postMessage({kind:'init'});
 session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'basic',enableMemPattern:false,enableCpuMemArena:false});
}
function phonemes(line){
 const punc={'，':',','、':',','！':'!','？':'?','。':'.','；':';','：':':','…':'…','—':'—','\n':','};
 const seq=[];
 for(let i=0;i<line.length;){
  let c=line[i];
  if(/\s|["“”‘’「」『』]/u.test(c)){i++;continue;}
  const p=punc[c]??c;
  if(',.!?;:…—'.includes(p)){seq.push(tokens.get(p));i++;continue;}
  let known=false;
  for(let n=Math.min(7,line.length-i);n>0;n--){
   const v=words.get(line.slice(i,i+n));if(v){seq.push(...v);i+=n;known=true;break;}
  }
  if(!known)throw Error('MEDIA_PHONEME');
 }
 if(!seq.length||!seq.some(n=>n>20))throw Error('MEDIA_PHONEME');
 if(seq.length>154)throw Error('MEDIA_LENGTH');
 return seq;
}
async function synth({line,a,b,mix,speed}){
 const seq=phonemes(line),len=seq.length;
 const ix=ids.indexOf(a),iy=ids.indexOf(b);
 if(ix<0||iy<0||!Number.isFinite(mix)||!Number.isFinite(speed)||mix<0||mix>1||speed<.8||speed>1.25)throw Error('音色参数超出范围。');
 const style=new Float32Array(256);
 for(let j=0;j<256;j++)style[j]=styles[(ix*510+len)*256+j]*(1-mix)+styles[(iy*510+len)*256+j]*mix;
 const tensor=(t,v,shape)=>new ort.Tensor(t,v,shape);
 const inputs={tokens:tensor('int64',BigInt64Array.from([0,...seq,0],BigInt),[1,len+2]),style:tensor('float32',style,[1,256]),speed:tensor('float32',Float32Array.of(speed),[1])};
 const result=await session.run(inputs,['audio']);
 const pcm=result.audio.data.slice();
 result.audio.dispose();
 if(pcm.length<240||pcm.length>24000*45||pcm.some(x=>!Number.isFinite(x)))throw Error('音频无效，请缩短台词。');
 return pcm;
}

function split(raw,pause){
 const text=raw.replace(/[0-9]/g,n=>'零一二三四五六七八九'[+n]).replace(/[「」『』“”‘’"'（）()《》【】·]/gu,'').replace(/\s+/gu,'，');
 if(text.length>220)throw Error('MEDIA_LENGTH');
 const parts=[];let cur='';
 for(const clause of text.match(/[^，、。！？!?；;,.：:…—]+[，、。！？!?；;,.：:…—]*/gu)??[]){
  if(cur&&cur.length+clause.length>26){parts.push(cur);cur='';}
  cur+=clause;
  while(cur.length>26){parts.push(cur.slice(0,26));cur=cur.slice(26);}
  if(pause&&/[。！？!?；;.]$/u.test(cur)){parts.push(cur);cur='';}
 }
 if(cur)parts.push(cur);
 if(!parts.length)throw Error('MEDIA_PHONEME');
 if(parts.length>12)throw Error('MEDIA_LENGTH');
 for(const s of parts)phonemes(s);
 return parts;
}
self.onmessage=async({data:d})=>{
 try{
  if(d.kind==='load'){
   await boot(d.file);
   self.postMessage({kind:'ready'});return;
  }
  const clips=[];
  for(const line of split(d.line,d.pause)){
   if(clips.length&&d.pause)clips.push(new Float32Array(24*d.pause));
   clips.push(await synth({...d,line}));
  }
  const pcm=new Float32Array(clips.reduce((n,x)=>n+x.length,0));
  let pos=0;for(const c of clips){pcm.set(c,pos);pos+=c.length;}
  self.postMessage({kind:'sample',pcm},[pcm.buffer]);
 }catch(e){
  const code=['MEDIA_PHONEME','MEDIA_LENGTH'].includes(e.message)?e.message:d.kind==='load'?'MEDIA_ENGINE':'MEDIA_INFER';
  self.postMessage({kind:'error',code});
 }
};
}
