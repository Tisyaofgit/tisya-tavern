import {bank,recipe,importRecipe} from './voice-recipe.mjs';
import {codes,problem,safeCode,credential} from './synthesis-net.mjs';
import {voiceAssignments} from './local-voice.mjs';
import {normalizeProfile,voiceTargets,profileId,isActor} from './synthesis-profiles.mjs';

export const picturePrompt=(dna,scene)=>[dna,scene].map(x=>x.trim()).filter(Boolean).join(', ');
export function mountSynthesis(container,reader,atlas,focus=''){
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
 '.tisya-synthesis-panel label.tisya-synthesis-pick{display:flex;align-items:center;font-size:.94em;gap:12px;min-height:44px}',
 '.tisya-synthesis-panel .tisya-synthesis-pick input[type=checkbox]{width:22px;min-height:22px;flex:none;accent-color:#46887b}',
 '.tisya-synthesis-panel details{margin:5px 0;padding:2px 6px;border-top:1px solid #b6a27d55}',
 '.tisya-synthesis-panel button{min-height:40px;padding:8px 10px;border:1px solid #ad965e89;border-radius:8px;color:inherit;background:#bf9f5219;cursor:pointer}',
 '.tisya-synthesis-panel [hidden]{display:none!important}.tisya-synthesis-panel button[aria-pressed=true]{background:#347367;color:white}',
 '.tisya-synthesis-panel img,.tisya-synthesis-panel audio{width:100%;max-height:42vh;object-fit:contain}',
 '.tisya-synthesis-panel .tisya-synthesis-row{display:flex;gap:7px;flex-wrap:wrap;align-items:center}',
 '.tisya-synthesis-panel .tisya-synthesis-studio{padding:12px;border:1px solid #c9aa7961;border-radius:12px;background:linear-gradient(145deg,#203c4b,#112434);color:#f4eadb;gap:10px}',
 '.tisya-synthesis-panel .tisya-synthesis-studio strong{color:#efce91;letter-spacing:.08em}.tisya-synthesis-studio input[type=range]{accent-color:#efce91;padding:0;min-height:28px}',
 '.tisya-synthesis-panel label.tisya-synthesis-file{position:relative;display:grid;place-content:center;border-radius:8px;border:1px solid #83bdc4aa;color:#b6dedf;min-height:44px;margin:0;padding:5px;cursor:pointer}.tisya-synthesis-file input[type=file]{position:absolute;inset:0;opacity:0;cursor:pointer;height:100%}.tisya-synthesis-file:focus-within{outline:2px solid #efce91}',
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
  const mode=list('朗读方式',[['off','关闭'],['offline','缇斯亚离线 · 角色声音工坊'],['local','设备本机音色'],['multi','MultiTTS · 转发服务'],['latent','Latent Audio · 云端']],p.mode);
  const port=input('本机端口',5,String(p.port)),speed=input('语速 0–100',3,String(p.speed)),pitch=input('音调 0–100',3,String(p.pitch)),volume=input('音量 0–100',3,String(p.volume));
  for(const n of [port,speed,pitch,volume])n.inputMode='numeric';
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
   const search=input('搜索发音人',80);search.placeholder='名字、代号或引擎';
   const slot=el('div'),batch=el('details'),draft=el('div');
   const label=v=>[v.group,v.label].filter(Boolean).join(' · ');
   let pool=[];
   function filter(){
    draft.replaceChildren();
    const q=search.value.trim().toLowerCase();
    pool=voices.filter(v=>!q||(label(v)+' '+v.id).toLowerCase().includes(q));
    const options=list('可用发音人',[['','请选择音色（'+pool.length+'）'],...pool.map(v=>[v.id,label(v)])]);
    options.value=voice.value;options.onchange=()=>{voice.value=options.value;};
    slot.replaceChildren(field(options));
   }
   search.oninput=filter;filter();
   if(host!==catalog){host.replaceChildren(slot);return;}
   const one=button('随机挑一个',()=>{
    if(!pool.length)throw problem('MEDIA_EMPTY');
    voice.value=voiceAssignments([target],pool)[0].voice.id;
    slot.querySelector('select').value=voice.value;note('已选好，可以试听。保存后才绑定。');
   });
   const distribute=button('预览分配',()=>{
    if(!pool.length)throw problem('MEDIA_EMPTY');
    const rest=targets.filter(t=>t!==target&&isActor(t)&&atlas.profile(t).version===null);
    if(!rest.length){draft.replaceChildren(el('small','没有其他未设置的角色。'));return;}
    const rows=voiceAssignments(rest.slice(0,100),pool);
    const preview=el('div'),checks=rows.map(({target:t,voice:v})=>{
     const l=el('label'),box=el('input');box.type='checkbox';box.checked=true;
     l.className='tisya-synthesis-pick';l.append(box,el('span',t.label+'（'+t.group+'） → '+label(v)));preview.append(l);
     return box;
    });
    const bind=button('保存勾选的配音',()=>{
     const base=settings();
     const selection=rows.flatMap(({target:t,voice:v},i)=>checks[i].checked?[{target:t,version:null,data:{
      ...atlas.profile(t).profile,mode:base.mode,port:base.port,speed:base.speed,pitch:base.pitch,
      volume:base.volume,pause:base.pause,voice:v.id}}]:[]);
     if(!selection.length)throw problem('MEDIA_EMPTY');
     return task((_,valid)=>reader.saveBatch(selection,valid),()=>{
      draft.replaceChildren(el('small','已保存 '+selection.length+' 个角色的音色。当前角色请单独保存。'));
     });
    });
    draft.replaceChildren(el('small',rows.length+' 位候选。取消勾选可跳过，已有绑定不会改动。'),preview,bind);
   });
   batch.append(el('summary','声音池 · 多角色分配'),el('small','从搜索结果里随机选，一轮用完再重复。仅列出其他未设置的角色，每次最多 100 位。沿用当前语速、音调、音量和停顿，不复制外观和读音表。'),distribute,draft);
   host.replaceChildren(field(search),slot,one,batch);
   if(!voices.length)note('没有可用发音人，请先下载音源并检查服务。');
   else note('读到 '+voices.length+' 个发音人。请选择后试听。');
  }
  const readVoices=button('读取音色',()=>mode.value==='local'?choices(reader.voices()):
    task(signal=>reader.net.voices(port.value,signal),choices,10000));
  multi.append(field(port),el('small','在同一台手机上打开 MultiTTS 的「转发服务」，看到服务已启动后点「读取音色」。默认端口 8774。只连接本机 127.0.0.1，请选择已下载的离线音源。若连接失败，请检查端口和浏览器的本地网络权限。'));
  const pause=list('句间停顿',[['0','随音源'],['150','短 · 0.15 秒'],['300','中 · 0.3 秒'],['500','长 · 0.5 秒'],['800','留白 · 0.8 秒']],String(p.pause));
  const dict=input('读音替换',1200,p.dictionary,'area');dict.placeholder='每行一组，例如：行长=杭长';
  const tune=el('details'),gap=field(pause);
  port.oninput=()=>{cancel();catalog.replaceChildren();voice.value='';};
  local.append(multi,readVoices,catalog,tune);
  const resume=button('取回语音',()=>task(signal=>reader.net.speak({mode:'latent'},'',{job:voiceJob.value,key:key('voice'),signal}),blob=>{
   clearResult();result.replaceChildren();const audio=el('audio');audio.controls=true;audio.src=url=win.URL.createObjectURL(blob);ret.replaceChildren(audio);note('已取回。');
  }));
  cloud.append(field(voiceKey),row(unlock,test('voice')),cloudCatalog,field(tone),el('small','使用已发布的音色代号。只在点击后发送选中的一条，每次先确认文本。'),row(field(voiceJob),resume),ret);
  const booth=el('article'),bodyStatus=el('small','正在检查本机基础包…');
  booth.className='tisya-synthesis-studio';
  const init=p.mix??{a:bank[0],b:bank[1],mix:0,speed:1};
  const options=bank.map(id=>[id,(id[1]==='m'?'男声 ':'女声 ')+id.slice(3)]);
  const lead=list('主音色',options,init.a),second=list('副音色',options,init.b);
  function slider(label,value,min,max,display){
   const range=el('input');range.type='range';range.min=min;range.max=max;range.value=value;
   range.setAttribute('aria-label',label);
   const caption=el('label'),amount=el('span');caption.append(amount,range);
   range.oninput=()=>{
    amount.textContent=label+'　'+display(+range.value);
    const end=100*(+range.value-min)/(max-min);
    range.style.background='linear-gradient(to right,#efce91 '+end+'%,#527380 '+end+'%) center / 100% 4px no-repeat';
   };range.oninput();
   return {caption,read:()=>+range.value,set:v=>{range.value=v;range.oninput();}};
  }
  const blend=slider('副音色占比',Math.round(init.mix*100),0,100,x=>x+'%');
  const pace=slider('离线语速',Math.round(init.speed*100),80,125,x=>(x/100).toFixed(2)+' ×');
  const loud=slider('离线音量',+volume.value,0,100,x=>x+'%');
  const mix=()=>({a:lead.value,b:second.value,mix:blend.read()/100,speed:pace.read()/100});
  const offline=reader.offline;
  function picker(title,accept,work,finish){
   const node=el('label',title),pick=el('input');pick.type='file';pick.accept=accept;
   pick.setAttribute('aria-label',title);node.className='tisya-synthesis-file';node.append(pick);
   pick.onchange=()=>{
    const file=pick.files?.[0];pick.value='';
    if(!file||!active()||mode.value!=='offline'||!node.isConnected)return;
    reader.stop(root);void task((signal,current)=>work(file,signal,current),finish);
   };
   return node;
  }
  let scan=0;
  const refresh=async()=>{
   const id=++scan;
   try{
    const present=await offline?.installed();
    if(booth.isConnected&&active()&&scan===id){
     bodyStatus.textContent=present?'本机已安装 · 13 个基础音色':'首次使用请选择解压后的 Tisya-ZH-1.1.bin，约 128 MiB。';
     uninstall.hidden=!present;
    }
   }catch{if(booth.isConnected&&active())bodyStatus.textContent='无法读取设备媒体库。';}
  };
  const load=picker('导入基础包','.bin',async(file,signal)=>offline.install(file,signal),()=>{
   void refresh();note('基础包已校验并保存到本机。现在可以试听。');
  });
  const uninstall=button('移除基础包',()=>{
   if(!win.confirm('此设备所有聊天共用这一份离线基础包。移除后保留各角色配方，需要重新导入才能朗读。'))return;
   reader.stop();sampleBlob=null;downloadSample.hidden=true;
   return task(signal=>offline.remove(signal),()=>{void refresh();note('已移除基础包，角色配方保留。');});
  });uninstall.hidden=true;
  const read=picker('读入配方','.json',file=>importRecipe(file),v=>{
   lead.value=v.a;second.value=v.b;blend.set(Math.round(v.mix*100));pace.set(Math.round(v.speed*100));
   note('已载入「'+v.name+'」的配方，试听后保存到「'+target.label+'」。');
  });
  const write=button('导出配方',()=>{
   const data=recipe(target.label,mix());
   const a=el('a'),uri=win.URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
   a.download=data.name.replace(/[\\/:*?"<>|]/gu,'_')+'.voice.json';a.href=uri;root.append(a);
   try{a.click();}finally{a.remove();setTimeout(()=>win.URL.revokeObjectURL(uri),15000);}
  });
  booth.append(el('strong','离线试音室　·　中文'),bodyStatus,row(load,uninstall),row(field(lead),field(second)),
   blend.caption,pace.caption,loud.caption,row(read,write),
   el('small','只在本设备合成。配方保存主副音色、混合比例和语速。支持短中文对白，生僻字和外语请填读音替换。'));
  const calibrate=el('div');
  calibrate.append(field(speed),field(pitch),field(volume));
  tune.replaceChildren(el('summary','语速、音调与读音'),calibrate,gap,field(dict),
   el('small','只在本机朗读时替换，原文保留。长词优先，每处替换一次。'));
  local.prepend(booth);

  function switchMode(reset){
   if(reset){cancel();downloadSample.hidden=true;sampleBlob=null;voice.value='';catalog.replaceChildren();cloudCatalog.replaceChildren();voiceJob.value='';}
   const kind=mode.value;mode.dataset.current=kind;extra.open=kind==='latent';extra.hidden=kind==='local'||kind==='offline';voiceOptions.hidden=kind==='off';local.hidden=!['local','multi','offline'].includes(kind);
   cloud.hidden=kind!=='latent';multi.hidden=gap.hidden=kind!=='multi';voice.readOnly=kind==='local';
   booth.hidden=kind!=='offline';
   calibrate.hidden=readVoices.hidden=catalog.hidden=kind==='offline';
   gap.hidden=kind==='local';
   tune.firstChild.textContent=kind==='offline'?'停顿与读音替换':'语速、音调与读音';
   if(kind==='offline')void refresh();
   if(kind==='local')choices(reader.voices());
  }
  mode.onchange=()=>{if(pending){mode.value=mode.dataset.current;note('请先停止等待。');return;}switchMode(true);};
  const dna=input('固定外观 · DNA',1200,p.dna,'area'),scene=input('本次画面',800,'','area'),seed=input('种子',16,p.seed);
  seed.placeholder='留空随机';seed.inputMode='numeric';
  dna.placeholder='发型、瞳色、脸部特征、标志物、线条与配色';
  scene.placeholder='这次的动作、表情、镜头、背景和光线';
  const size=list('画幅',[['portrait','竖幅'],['square','方形'],['landscape','横幅']],p.resolution);
  const settings=()=>normalizeProfile({mode:mode.value,mix:mix(),port:port.value,voice:voice.value,speed:speed.value,pitch:pitch.value,volume:mode.value==='offline'?loud.read():volume.value,pause:pause.value,dictionary:dict.value,
   tone:tone.value,dna:dna.value,seed:seed.value,resolution:size.value});
  let sampleBlob=null;
  const downloadSample=button('保存最近试音 WAV',()=>{
   if(!sampleBlob||mode.value!=='offline')return;
   const a=el('a'),href=win.URL.createObjectURL(sampleBlob);
   a.download='Tisya-AI-Voice.wav';a.href=href;root.append(a);
   try{a.click();}finally{a.remove();setTimeout(()=>win.URL.revokeObjectURL(href),15000);}
  });
  downloadSample.hidden=true;
  const tryVoice=button('试听 / 停止',n=>{
   const data=settings();if(!data.voice)throw problem('MEDIA_EMPTY');
   if(data.mode==='latent')key('voice');
   const start=Date.now(),offline=data.mode==='offline';
   if(offline){
    const playing=n.getAttribute('aria-pressed')==='true';
    if(!playing){downloadSample.hidden=true;sampleBlob=null;}
    note(playing?'正在停止或继续播放…':'正在本机合成，首次加载需稍候。再点一次可停止。');
   }
   return reader.play({profile:data,text:sample.value,button:n,notify:note,onJob:id=>{voiceJob.value=id;},onClip:blob=>{
    if(!active()||!n.isConnected||mode.value!=='offline')return;
    sampleBlob=blob;downloadSample.hidden=false;
    note('本机试音已就绪 · '+((Date.now()-start)/1000).toFixed(1)+' 秒');
   }}).then(()=>{if(offline&&active()&&n.isConnected&&status.textContent==='正在停止或继续播放…')note(n.hasAttribute('aria-pressed')?'正在播放。':'已停止。');});
  });
  const extra=el('details');extra.append(el('summary','手填音色代号'),field(voice));
  voiceOptions.append(cloud,local,extra,field(sample),tryVoice,downloadSample);
  const guide=el('small','选朗读方式，导入离线包或读取音色，试听后保存。对白和手机语音条都用这套设置。');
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
  editor.replaceChildren(field(currentTarget),el('small','当前聊天独立保存。切换对象前请先保存。密钥不入档。'),guide,field(mode),voiceOptions,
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
   if(focus&&!openId){
    const match=targets.filter(t=>!t.card&&('T_SYS_ENTITIES#'+t.entity===focus||t.table+'#'+t.origin_record_id===focus));
    if(match.length!==1){note('这个档案的身份已变化，请返回图鉴重新选择。');return;}
    render(match[0]);return;
   }
   render(targets.find(t=>profileId(t)===openId)??targets[0]);
  });
 }
 root.ontoggle=()=>{if(root.open)void load();else clear();};
 if(focus)root.open=true;
 return {dispose(){live=false;clear();root.remove();}};
}
