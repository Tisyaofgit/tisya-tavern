import {listGitAssets} from './media-sources.mjs';

export function renderMediaSourceManager(document,body,{mediaAtlas,cache,audio,button,field,input,el,changed=()=>{},onError=()=>{}}){
 const pending=[],remote=[];let remoteSource='',busy=false,alive=true;
 const root=el('section',null,'tisya-media-sources'),status=el('p');status.setAttribute('role','status');body.append(root,status);
 const report=el('p','正在读取缓存…','tisya-cache-report');
 const targets=()=>[['','不绑定具体对象'],...(mediaAtlas?.view().targets??[]).map(row=>[row.entity,row.label+' · '+row.group])];
 const localFile=el('input');localFile.type='file';localFile.accept='audio/*,.mp3,.ogg,.wav,.m4a,.aac,.flac,.webm';localFile.setAttribute('aria-label','本地音频文件');
 const name=input('',()=>{},{});name.setAttribute('aria-label','音频名称');name.placeholder='音频名称';
 const kind=input('音乐',()=>{},{options:['音乐','音效']});kind.setAttribute('aria-label','音轨种类');
 const scope=input('chat',()=>{},{options:['chat','card','global']});scope.setAttribute('aria-label','绑定范围');
 const target=input('',()=>{},{options:[]});target.setAttribute('aria-label','绑定角色');
 function refreshTargets(){
  const selected=target.value,rows=targets();
  target.replaceChildren(...rows.map(([id,label])=>{const option=el('option',label);option.value=id;return option;}));
  target.value=rows.some(([id])=>id===selected)?selected:'';
 }
 refreshTargets();target.onfocus=refreshTargets;
 const git=input('',()=>{});git.setAttribute('aria-label','Git 素材地址');git.placeholder='https://github.com/owner/repo/tree/main/assets';
 const prefetch=el('input');prefetch.type='checkbox';prefetch.checked=true;const prefetchLabel=el('label','保存后下载到本地缓存');prefetchLabel.prepend(prefetch);
 function targetOf(id){
  if(!id)return null;
  const row=mediaAtlas?.view().targets.find(t=>t.entity===id);
  if(!row)throw Error('绑定对象已变化，请重新选择后再添加音频。');
  return row;
 }
 function reportText(value){report.textContent='远程缓存：'+value.files+' 个文件 · '+Math.ceil(value.bytes/1024/1024)+' MiB · 下载中 '+value.pending+' 项';}
 async function refreshReport(){try{reportText(await cache.report());}catch(error){report.textContent=error.message;}}
 function drawPending(){
  root.querySelectorAll('.tisya-media-pending-audio').forEach(n=>n.remove());
  pending.forEach((item,index)=>{const row=el('div',null,'tisya-media-pending-audio');row.append(el('span','［待保存］ '+item.name+' · '+item.trackKind+' · '+(item.file?'本地文件':'Git')));row.append(button('移除',()=>{pending.splice(index,1);drawPending();changed();}));root.append(row);});
 }
 const video=el('input');video.type='file';video.accept='video/webm,video/mp4,video/ogg';
 root.append(field('本地视频',video),button('加入本地视频',()=>{
  const file=video.files?.[0];if(!file)throw Error('请先选择视频');
  pending.push({file,name:file.name,trackKind:'视频',scope:'global'});video.value='';drawPending();changed();
 }),el('h3','本地图片与声音'),el('p','图片沿用上方图鉴表单；音频支持本地文件，原件与远程缓存分开保存。'));
 root.append(field('本地音频',localFile),field('名称',name),field('类型',kind),field('作用域',scope),field('绑定对象',target),button('加入本地音频',()=>{
  const file=localFile.files?.[0];if(!file)throw Error('请选择本地音频');pending.push({file,name:name.value||file.name,trackKind:kind.value,scope:scope.value,target:target.value});localFile.value='';name.value='';drawPending();changed();
 }));
 const remoteList=el('div',null,'tisya-media-git-assets');
 root.append(el('h3','Git 图片与声音'),field('仓库／目录地址',git),button('读取 Git 目录',async()=>{
  remoteSource=git.value;const result=await listGitAssets(remoteSource);remote.splice(0,remote.length,...result.assets);remoteList.replaceChildren();
  for(const asset of remote){const label=el('label'),check=el('input');check.type='checkbox';check.checked=true;check.dataset.gitAsset=asset.id;label.append(check,el('span',asset.kind+' · '+asset.path));remoteList.append(label);}
  status.textContent='已读取 '+remote.length+' 项媒体，版本 '+result.source.resolved_commit+'；未执行仓库内容。';
 }),remoteList,prefetchLabel,button('加入所选 Git 素材',()=>{
  const chosen=[...remoteList.querySelectorAll('input[data-git-asset]')].filter(x=>x.checked).map(x=>x.dataset.gitAsset);for(const asset of remote.filter(x=>chosen.includes(x.id)))pending.push({asset,name:asset.path.split('/').at(-1),trackKind:asset.kind==='audio'?'音乐':'图像',scope:'chat',target:target.value,prefetch:prefetch.checked});drawPending();changed();
 }));
 const player=el('div',null,'tisya-audio-library');root.append(el('h3','当前音频'),player);
 const mixer=el('div',null,'tisya-audio-mixer');
 for(const [channel,label]of [['bgm','音乐音量'],['ambience','环境音量'],['sfx','音效音量']]){
  const control=el('input');control.type='range';control.min='0';control.max='100';control.value=String(Math.round((audio.settings()[{bgm:'bgmVolume',ambience:'ambVolume',sfx:'sfxVolume'}[channel]]??0)*100));control.setAttribute('aria-label',label);control.oninput=()=>audio.setVolume(channel,Number(control.value)/100);mixer.append(field(label,control));
 }
 const seek=el('input');seek.type='range';seek.min='0';seek.max='1000';seek.value='0';seek.setAttribute('aria-label','播放进度');seek.onchange=()=>audio.seek(Number(seek.value)/1000);mixer.append(field('播放进度',seek));
 mixer.append(button('暂停／续播',()=>audio.state().playing?audio.pause():audio.resume()),button('停止全部声音',()=>audio.stop()));root.append(mixer);
 const unsubscribe=audio.subscribe?.(state=>{if(alive){player.dataset.playback=state.status;const position=audio.position?.();if(position?.duration&&document.activeElement!==seek)seek.value=String(Math.round(position.current/position.duration*1000));}});
 function drawAudio(){player.replaceChildren();for(const row of mediaAtlas?.audioCatalog?.()??[]){const line=el('div',null,'tisya-audio-row');line.append(el('span',row.name),button('播放',async()=>{await audio.play(row,{manual:true});}));player.append(line);}}
 const cacheTools=el('details');cacheTools.append(el('summary','缓存与下载管理'),report,button('清理未引用的远程缓存',async()=>{
  if(!document.defaultView.confirm('只清理未被当前媒体目录引用的远程缓存，本地原件不受影响。'))return;const keys=(mediaAtlas.audioCatalog?.()??[]).map(row=>row.cache_key||row.id+'@'+(row.sha256??'unversioned'));await cache.clear({mode:'unused',referencedKeys:keys});await refreshReport();
 }),button('清理全部远程缓存',async()=>{if(!document.defaultView.confirm('将删除全部可重新下载的远程缓存，不会删除用户上传原件。'))return;await cache.clear({mode:'all'});await refreshReport();}));root.append(cacheTools);
 async function prepareSave(){
  let completed=0;
  try{
   for(const item of [...pending]){
    if(item.trackKind==='视频')await mediaAtlas.importAsset({file:item.file,kind:'video',scope:item.scope});
    else if(item.file){const card=item.scope==='card'?mediaAtlas.view().cards[0]:null;await mediaAtlas.importAudio({...item,card,target:targetOf(item.target)});}
    else if(item.asset.kind==='audio')await mediaAtlas.importAudio({url:item.asset.url,name:item.name,trackKind:item.trackKind,scope:item.scope,target:targetOf(item.target),cacheKey:item.asset.source.source_id+':'+item.asset.source.resolved_commit+':'+item.asset.path,licenseSource:'Git 用户录入'});
    else await mediaAtlas.importRemoteImage({url:item.asset.url,target:targetOf(item.target),use:'portrait',variant:item.name,scope:item.scope,cacheKey:item.asset.source.source_id+':'+item.asset.source.resolved_commit+':'+item.asset.path});
    if(item.asset?.kind==='audio'&&item.prefetch)await cache.download({...item.asset,source:item.asset.source});
    pending.splice(pending.indexOf(item),1);completed++;
   }
  }catch(error){throw Error('音频／Git 素材已保存 '+completed+' 项；其余草稿保留。'+error.message,{cause:error});}
  drawPending();drawAudio();await refreshReport();changed();
 }
 refreshReport().catch(onError);drawAudio();
 return {isDirty:()=>pending.length>0,prepareSave,discard(){pending.splice(0);remote.splice(0);remoteList.replaceChildren();drawPending();changed();},dispose(){alive=false;unsubscribe?.();root.remove();status.remove();},refresh:drawAudio};
}
