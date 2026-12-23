import {codes,problem,safeCode,credential} from './synthesis-net.mjs';
import {normalizeProfile,voiceTargets,profileId} from './synthesis-profiles.mjs';

export const picturePrompt=(dna,scene)=>[dna,scene].map(x=>x.trim()).filter(Boolean).join(', ');
export function mountSynthesis(container,reader,atlas){
 const doc=container.ownerDocument,win=doc.defaultView,owner=reader.scope();
 const el=(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n;};
 const root=el('details'),info=el('summary','声画工坊　·　角色朗读与配图'),editor=el('section'),status=el('p');
 root.className='tisya-synthesis-panel';status.setAttribute('role','status');
 const css=el('style',[
 '.tisya-synthesis-panel{border:1px solid #cba77765;padding:12px;margin:10px 0;border-radius:12px;min-width:0;overflow-wrap:anywhere}',
 '.tisya-synthesis-panel p[role=status]:not(:empty){position:sticky;top:0;z-index:1;padding:9px;color:#fff9e5;background:#243d47;border-radius:7px}',
 '.tisya-synthesis-panel summary{cursor:pointer;padding:9px 0;font-weight:600}',
 '.tisya-synthesis-panel :is(section,article,label){display:grid;min-width:0;gap:7px;margin:4px 0}',
 '.tisya-synthesis-panel :is(select,input,textarea){box-sizing:border-box;width:100%;max-width:100%;min-height:40px;border:1px solid #a99a7a70;border-radius:7px;padding:7px;background:#142637;color:#fff9e5;font-size:16px}',
 '.tisya-synthesis-panel button{min-height:40px;padding:8px 10px;border:1px solid #ad965e89;border-radius:8px;color:inherit;background:#bf9f5219;cursor:pointer}',
 '.tisya-synthesis-panel [hidden]{display:none!important}.tisya-synthesis-panel button[aria-pressed=true]{background:#347367;color:white}',
 '.tisya-synthesis-panel img,.tisya-synthesis-panel audio{width:100%;max-height:42vh;object-fit:contain}',
 '.tisya-synthesis-panel .tisya-synthesis-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center}',
 '.tisya-synthesis-panel .tisya-synthesis-row>*{flex:1 1 104px;min-width:0}.tisya-synthesis-panel small{line-height:1.6;opacity:.86}'
 ].join('\n'));
 root.append(css,info,status,editor);container.append(root);
 let live=true,epoch=0,pending=null,url='',rememberImage='',targets=[],selected,version,openId='',loaded=false;
 const active=()=>live&&root.open&&reader.scope()===owner&&root.isConnected;
 const note=s=>{if(active())status.textContent=s;};
 const fail=(e,fallback)=>note(codes[safeCode(e,fallback)]);
 const row=(...nodes)=>{const n=el('div');n.className='tisya-synthesis-row';n.append(...nodes);return n;};
 function button(label,action){
  const n=el('button',label);n.type='button';
  n.onclick=async event=>{if(!active())return;
   try{await action(n,event);}catch(e){fail(e);}
  };return n;
 }
 function input(label,limit,value='',type='text'){
  const n=el(type==='area'?'textarea':'input');if(type!=='area')n.type=type;else n.rows=3;
  n.setAttribute('aria-label',label);n.autocomplete='off';n.maxLength=limit;n.value=value;return n;
 }
 const field=n=>{const l=el('label',n.getAttribute('aria-label'));l.append(n);return l;};
 function list(label,items,initial){
  const n=el('select');n.setAttribute('aria-label',label);
  for(const [key,value]of items){const o=el('option',value);o.value=key;n.append(o);}
  if(initial!==undefined)n.value=initial;return n;
 }
 function clearResult(){
  if(url)win.URL.revokeObjectURL(url);url='';
 }
 function cancel(){
  pending?.abort();pending=null;reader.stop(root);
 }
 function clear(){
  ++epoch;cancel();clearResult();editor.replaceChildren();status.textContent='';loaded=false;rememberImage='';
 }
 async function task(work,finish,ms=150000){
  if(pending){note('已有任务正在处理，可先停止等待。');return;}
  const id=epoch,ctrl=pending=new AbortController();let timeout=false;
  const timer=setTimeout(()=>{timeout=true;ctrl.abort(new DOMException('Timeout','TimeoutError'));},ms);
  const valid=()=>active()&&epoch===id&&pending===ctrl;
  note('正在处理…');
  try{
   const result=await work(ctrl.signal,()=>valid()&&!ctrl.signal.aborted);
   if(valid()&&!ctrl.signal.aborted)finish(result);
  }catch(err){if(valid())fail(err);}
  finally{clearTimeout(timer);if(valid()&&timeout)note(codes.MEDIA_TIMEOUT);if(ctrl===pending)pending=null;}
 }
 function render(target){
  epoch++;cancel();clearResult();selected=target;openId=profileId(target);
  const initial=atlas.profile(target);version=initial.version;
  const p=initial.profile;
  const currentTarget=list('声画对象',targets.map((t,i)=>[String(i),t.group+' · '+t.label+'  #'+(i+1)]),String(targets.indexOf(target)));
  currentTarget.onchange=()=>{if(pending){currentTarget.value=String(targets.indexOf(target));note('请先停止等待。');return;}render(targets[+currentTarget.value]);};
  const mode=list('朗读方式',[['off','关闭'],['local','设备本机音色'],['multi','MultiTTS · 本机服务'],['latent','Latent Audio · 云端']],p.mode);
  const port=input('本机端口',5,String(p.port)),speed=input('语速 0–100',3,String(p.speed)),pitch=input('音调 0–100',3,String(p.pitch));
  for(const n of [port,speed,pitch])n.inputMode='numeric';
  const voice=input('音色代号',200,p.voice),tone=input('演绎要求',60,p.tone),sample=input('试听文字',1800,'雪停了。末班车还有七分钟到站。','area');
  const voiceKey=input('语音密钥',320,'','password'),imageKey=input('生图密钥',320,'','password');
  voiceKey.placeholder=reader.token()?'本次聊天已解锁':'仅本次聊天使用';
  const voiceJob=input('语音任务号',128),imageJob=input('生图任务号',128);
  function key(kind){
   const n=kind==='voice'?voiceKey:imageKey;
   const k=credential(kind,n.value||(kind==='voice'?reader.token():rememberImage));n.value='';
   if(kind==='voice'){reader.remember(k);n.placeholder='本次聊天已解锁';}
   else {rememberImage=k;n.placeholder='本页已解锁';}
   return k;
  }
  const unlock=button('本次启用',()=>{key('voice');note('仅本次聊天使用，切换聊天即清除。');});
  const forget=button('清除临时密钥',()=>{cancel();reader.remember('');rememberImage=voiceKey.value=imageKey.value='';voiceKey.placeholder=imageKey.placeholder='';cloudCatalog.replaceChildren();note('临时密钥已清除。');});
  function test(kind){return button(kind==='voice'?'检测语音':'检测生图',()=>task(signal=>reader.net.check(kind,key(kind),signal),
    n=>{
     if(kind==='image')return note('认证通过 · 在线节点 '+n+' 个');
     choices(n.voices,cloudCatalog);
     note('认证通过 · 自建 '+n.count+' 个，已发布可用 '+n.voices.length+' 个。也可填写站内已发布的音色代号。');
    },18000));}
  const catalog=el('div'),cloudCatalog=el('div'),voiceOptions=el('article'),local=el('article'),cloud=el('article'),multi=el('article'),ret=el('article');
  function choices(voices,host=catalog){
   const options=list('可用发音人',[['','请选择音色'],...voices.map(v=>[v.id,v.label])]);
   options.value=voice.value;options.onchange=()=>{voice.value=options.value;};
   host.replaceChildren(field(options));
   if(!voices.length)note('尚未读到可用本机音色。请等待设备加载或检查本机服务。');
   else note('读到 '+voices.length+' 个发音人。');
  }
  const readVoices=button('读取音色',()=>mode.value==='local'?choices(reader.voices()):
    task(signal=>reader.net.voices(port.value,signal),choices,10000));
  multi.append(field(port),el('small','仅访问本机 127.0.0.1 的 /voices 和 /forward。需要兼容的服务与跨域权限。文本会进入本机服务，请自行确认所选音源是否离线。'));
  local.append(multi,row(field(speed),field(pitch)),readVoices,catalog);
  const resume=button('取回语音',()=>task(signal=>reader.net.speak({mode:'latent'},'',{job:voiceJob.value,key:key('voice'),signal}),blob=>{
   clearResult();result.replaceChildren();const audio=el('audio');audio.controls=true;audio.src=url=win.URL.createObjectURL(blob);ret.replaceChildren(audio);note('已取回。');
  }));
  cloud.append(field(voiceKey),row(unlock,test('voice')),cloudCatalog,field(tone),el('small','使用已发布的音色代号。只在点击后发送选中的一条，每次先确认文本。'),row(field(voiceJob),resume),ret);
  function switchMode(reset){
   if(reset){cancel();voice.value='';catalog.replaceChildren();cloudCatalog.replaceChildren();voiceJob.value='';}
   const kind=mode.value;voiceOptions.hidden=kind==='off';local.hidden=!['local','multi'].includes(kind);
   cloud.hidden=kind!=='latent';multi.hidden=kind!=='multi';voice.readOnly=kind==='local';
   if(kind==='local')choices(reader.voices());
  }
  mode.onchange=()=>switchMode(true);
  const dna=input('固定外观 · DNA',1200,p.dna,'area'),scene=input('本次画面',800,'','area'),seed=input('种子',16,p.seed);
  seed.placeholder='留空随机';seed.inputMode='numeric';
  dna.placeholder='发型、瞳色、脸部特征、标志物、线条与配色';
  scene.placeholder='这次的动作、表情、镜头、背景和光线';
  const size=list('画幅',[['portrait','竖幅'],['square','方形'],['landscape','横幅']],p.resolution);
  const settings=()=>normalizeProfile({mode:mode.value,port:port.value,voice:voice.value,speed:speed.value,pitch:pitch.value,
   tone:tone.value,dna:dna.value,seed:seed.value,resolution:size.value});
  const tryVoice=button('试听 / 停止',n=>{
   const data=settings();if(!data.voice)throw problem('MEDIA_EMPTY');
   if(data.mode==='latent')key('voice');
   return reader.play({profile:data,text:sample.value,button:n,notify:note,onJob:id=>{voiceJob.value=id;}});
  });
  voiceOptions.append(cloud,local,field(voice),field(sample),tryVoice);
  const result=el('div'),art=el('details'),preview=el('p');
  const use=list('存为',[['portrait',target.card||target.group==='人物'?'人物立绘':'对象配图'],['avatar','头像'],['expression','表情']]);
  const variant=input('图片名称或表情',80,'');
  function showPrompt(){preview.textContent=picturePrompt(dna.value,scene.value)||'先写人物特征或场景描述。';}
  dna.oninput=scene.oninput=showPrompt;showPrompt();
  function draw(recover){
   const data=settings(),prompt=picturePrompt(data.dna,scene.value);
   if(!recover&&/lat_(?:sk|tk)_|Bearer\s+/iu.test(prompt))throw problem('MEDIA_INPUT');
   if(!recover&&!prompt)throw problem('MEDIA_EMPTY');
   if(recover&&!imageJob.value.trim())throw problem('MEDIA_JOB');
   const k=key('image');
   if(!recover&&!win.confirm('向 latent.moe 提交以下描述、画幅和种子，消耗一次成功生成额度。\n\n'+prompt))return;
   return task(async(signal,valid)=>{
    const finish=reader.trackImage?.(signal,recover);
    try{
     const response=await reader.net.draw({key:k,prompt,seed:data.seed,resolution:data.resolution,signal,
          job:recover?imageJob.value.trim():undefined,onJob:id=>{if(valid())imageJob.value=id;}});
     finish?.();return response;
    }catch(e){finish?.(e);throw e;}
   },({blob,seed:used})=>{
    clearResult();ret.replaceChildren();const img=el('img');img.alt='本次配图预览';img.src=url=win.URL.createObjectURL(blob);
    if(Number.isSafeInteger(used))seed.value=String(used);
    const link=el('a','下载预览图');link.href=url;link.download='Latent.'+({'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}[blob.type]||'img');
    const save=button(target.card?'确认绑定至本角色卡（跨聊天）':'确认绑定图片',n=>{
     const id=epoch,still=()=>id===epoch&&active()&&selected===target&&atlas.view().contextKey===owner;
     if(!still())throw problem('MEDIA_CHANGED');
     if(!img.naturalWidth||!img.naturalHeight)throw problem('MEDIA_DATA');
     if(use.value==='expression'&&!variant.value.trim())throw problem('MEDIA_INPUT');
     return task((signal,valid)=>atlas.importImage({file:blob,target,scope:target.card?'card':'chat',card:target.card?{id:target.entity}:null,
       use:use.value,variant:variant.value,width:img.naturalWidth,height:img.naturalHeight,licenseSource:'Latent',assertCurrent:()=>{if(!valid()||!still())throw problem('MEDIA_CHANGED');}}),
      ()=>{n.disabled=true;note('已绑定到资源库，重新打开列表即可查看。');});
    });
    result.replaceChildren(img,link,field(use),field(variant),save);note('生成完成。检查图片后再绑定。');
   });
  }
  art.append(el('summary','Latent 生图与取回'),field(imageKey),test('image'),field(scene),el('small','本次发往生图站的文字'),preview,
   row(button('生成预览',()=>draw(false)),button('取回图片',()=>draw(true))),field(imageJob),result);
  const save=button('保存音色与固定外观',()=>task((signal,valid)=>reader.save(target,version,settings(),valid),saved=>{
   version=saved.version;note('已保存，正文和手机共用该绑定。');
  }));
  status.textContent='';
  editor.replaceChildren(field(currentTarget),el('small','当前聊天独立保存。切换对象前请先保存。密钥不入档。'),field(mode),voiceOptions,
   field(dna),row(field(size),field(seed)),el('small','种子和固定描述能减少变化，无法锁定身份。手动填写，不会自动读取档案或发送剧情。'),
   save,art,row(button('停止等待',()=>{cancel();note('已停止等待，已提交的站内任务可能仍在运行。');}),forget));
  switchMode(false);
 }
 async function load(){
  if(loaded||!active())return;
  loaded=true;
  await task(()=>atlas.request(),view=>{
   if(view.contextKey!==owner||!owner)throw problem('MEDIA_CHANGED');
   targets=voiceTargets(view);
   if(!targets.length){note('当前聊天还没有可绑定的对象，请先创建档案或打开角色卡。');return;}
   render(targets.find(t=>profileId(t)===openId)??targets[0]);
  });
 }
 root.ontoggle=()=>{if(root.open)void load();else clear();};
 return {dispose(){live=false;clear();root.remove();}};
}
