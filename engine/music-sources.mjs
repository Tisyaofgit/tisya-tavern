// Explicit user searches only. Never forward chat content, host headers or account cookies.
const audius='https://api.audius.co/v1/',cloud='https://music.163.com/api/',qq='https://c.y.qq.com/';
const q=encodeURIComponent;
const qqMusic=req_0=>'https://u.y.qq.com/cgi-bin/musicu.fcg?format=json&data='+q(JSON.stringify({comm:{ct:24,cv:0,format:'json',uin:0},req_0}));
function qqText(encoded){
 if(typeof encoded!=='string'||encoded.length>90000)return;
 return new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
}
const clean=value=>String(value??'').trim().slice(0,180);
function key(value){
 const id=String(value??'');
 if(!/^[a-zA-Z0-9_-]{1,64}$/u.test(id))throw Error('曲目标识不正确');
 return id;
}
export function timedLyrics(raw){
 if(typeof raw!=='string'||raw.length>65536)return [];
 const times=[],offset=Number(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
 for(const row of raw.split(/\r?\n/)){
  const text=row.replace(/\[[^\]]+\]/g,'').replace(/<\d+:\d+(\.\d+)?>/g,'').trim();
  if(!text)continue;
  for(const stamp of row.matchAll(/\[(\d{1,4}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)){
   const seconds=Number(stamp[2].replace(':','.'));
   if(seconds<60)times.push({at:Math.max(0,Number(stamp[1])*60+seconds-offset),text});
   if(times.length>1600)return [];
  }
 }
 return times.sort((a,b)=>a.at-b.at);
}
export function lineAt(lines,seconds){
 let lo=0,hi=lines.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(lines[mid].at<=seconds+.015)lo=mid+1;else hi=mid}
 return lo-1;
}
export function musicSources(fetcher=(...args)=>fetch(...args),host=globalThis.location?.protocol==='tauri:'||globalThis.location?.hostname==='tauri.localhost'){
 async function json(url,signal,localRoute=false){
  const control=new AbortController();
  let cancel;
  const cancelled=new Promise((_,reject)=>{cancel=reject});
  const abort=()=>{control.abort();cancel(Error('cancelled'))},timer=setTimeout(abort,24000);
  if(signal?.aborted){clearTimeout(timer);throw Error('请求已取消')}
  signal?.addEventListener('abort',abort,{once:true});
  const options={signal:control.signal,credentials:'omit',referrerPolicy:'no-referrer'};
  try{
   if(url.startsWith('https://lrclib.net/'))options.headers={'Lrclib-Client':'Tisya/1.0 (https://github.com/Tisyaofgit/tisya-tavern)'};
   const res=await Promise.race([cancelled,fetcher(localRoute?'/proxy/'+q(url):url,options)]);
   if(!res.ok)throw Error('服务暂不可用');
   const data=await Promise.race([cancelled,res.json()]);
   if(control.signal.aborted)throw Error('请求已结束');
   return data;
  }catch{
   if(control.signal.aborted)throw Error('请求已取消或超时');
   throw Error(localRoute?'宿主未提供网络转发或平台暂不可用，可到原站查看。':'联网查询失败，请稍后再试。');
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 }
 async function search(source,query,signal){
  const term=clean(query);if(!term)return [];
  if(source==='歌词'){
   const rows=await json('https://lrclib.net/api/search?q='+q(term),signal);
   return rows.filter(r=>timedLyrics(r.syncedLyrics).length).map(r=>({name:clean(r.trackName),artist:clean(r.artistName),duration:r.duration,lrc:r.syncedLyrics}));
  }
  if(source==='网易云'){
   const answer=await json(cloud+'cloudsearch/pc?s='+q(term)+'&type=1&limit=20',signal,true);
   return (answer.result?.songs??[]).map(r=>{
    const id=key(r.id);
    return {id:'netease:'+id,name:clean(r.name),artist:clean((r.ar??r.artists??[]).map(x=>x.name).join('、')),duration:(r.dt||r.duration)/1000,source,url:'https://music.163.com/song?id='+id};
   });
  }
  if(source==='QQ音乐'){
   const answer=await json(qq+'splcloud/fcgi-bin/smartbox_new.fcg?format=json&key='+q(term),signal,true);
   return (answer.data?.song?.itemlist??[]).map(r=>{
    const id=key(r.mid);
    return {id:'qq:'+id,songId:Number(r.id),name:clean(r.name),artist:clean(r.singer),source,url:'https://y.qq.com/n/ryqq/songDetail/'+id};
   });
  }
  if(source==='Open Audio'){
   const data=await json('https://open.audio/api/v2/tracks/?playable=true&page_size=15&q='+q(term),signal,host);
   return (data.results??[]).flatMap(r=>{
    const uuid=/^\/api\/v2\/listen\/([a-f0-9-]{36})\/$/i.exec(r.listen_url)?.[1];
    if(!uuid||r.is_playable!==true||!r.uploads?.length)return [];
    return [{id:'open-audio:'+uuid,source,name:clean(r.title),artist:clean((r.artist_credit??[]).map(c=>c.credit).join('、')),
     duration:Number(r.uploads[0].duration)||0,url:'https://open.audio/api/v2/listen/'+uuid+'/'}];
   });
  }
  const playlist=source==='公开歌单',detail=source==='歌单曲目';
  const url=detail?'playlists/'+key(term)+'/tracks':(playlist?'playlists':'tracks')+'/search?query='+q(term)+'&limit=15';
  const data=(await json(audius+url,signal,host)).data??[];
  return data.filter(r=>!r.is_stream_gated&&r.is_streamable!==false&&!r.is_unlisted&&!r.is_private&&!r.is_delete).map(r=>{
   const id=key(r.id),artist=clean(r.user?.name);
   return playlist?{collection:id,name:clean(r.playlist_name),artist,count:Number(r.track_count)||0}:
    {id:'audius:'+id,name:clean(r.title),artist,duration:r.duration,source:'Audius',permalink:clean(r.permalink),url:audius+'tracks/'+id+'/stream'};
  });
 }
 async function lyrics(track,signal){
  if(track.source==='网易云')return (await json(cloud+'song/lyric?id='+key(track.id.slice(8))+'&lv=-1&kv=-1&tv=-1',signal,true)).lrc?.lyric;
  if(track.source==='QQ音乐'){
   const songMID=key(track.id.slice(3)),songID=Number(track.songId);
   if(!Number.isSafeInteger(songID)||songID<=0)return;
   const data=await json(qqMusic({module:'music.musichallSong.PlayLyricInfo',method:'GetPlayLyricInfo',param:{songID,songMID,trans:0,roma:0,qrc:0,crypt:0,lrc_t:0,interval:0}}),signal,true);
   if(data.req_0?.code===0)return qqText(data.req_0.data?.lyric);
  }
 }
 async function stream(track,signal){
  if(track.source==='网易云'){
   const id=key(track.id.slice(8));
   const d=await json(cloud+'song/enhance/player/url?ids='+q('['+id+']')+'&br=128000',signal,true);
   const item=d.data?.[0];
   if(item?.code===200&&item.url&&!item.freeTrialInfo){
    const u=new URL(item.url);
    if(['http:','https:'].includes(u.protocol)&&u.hostname.endsWith('.music.126.net')&&!u.username&&!u.password&&!u.port){u.protocol='https:';return u.href}
   }
  }else if(track.source==='QQ音乐'){
   const mid=key(track.id.slice(3));
   const request={req_0:{module:'vkey.GetVkeyServer',method:'CgiGetVkey',param:{guid:'0',songmid:[mid],songtype:[0],uin:'0',loginflag:0,platform:'20'}}};
   const d=await json(qqMusic(request.req_0),signal,true);
   const item=d.req_0?.data?.midurlinfo?.[0];
   if(item?.result===0&&/^[A-Za-z0-9_-]+\.(?:mp3|m4a|aac)\?/.test(item.purl))return 'https://isure.stream.qqmusic.qq.com/'+item.purl;
  }else return track.url;
  throw Error('平台未提供公开播放地址，可从原站打开或选择其他曲目。');
 }
 // VKeys is only used for a user-selected QQ preview. An album, a similarly
 // named song, or a third-party media URL cannot replace the selected recording.
 async function playback(track,signal){
  if(track.source!=='QQ音乐'||!track.qqPreview||!Number.isSafeInteger(track.songId)||track.songId<=0){
   return {url:await stream(track,signal)};
  }
  const mid=key(track.id.slice(3)),id=track.songId;
  const details=json(qqMusic({module:'music.pf_song_detail_svr',method:'get_song_detail_yqq',param:{song_mid:mid,song_id:id,song_type:0}}),signal,true)
   .then(d=>d.req_0?.data?.track_info).catch(()=>null);
  const trial=json('https://api.vkeys.cn/v2/music/tencent?id='+id,signal,true)
   .then(d=>d.code===200?d.data:null).catch(()=>null);
  try{return {url:await stream(track,signal)}}catch(error){
   const [info,sample]=await Promise.all([details,trial]);
   if(signal?.aborted||info?.mid!==mid||Number(info?.id)!==id||sample?.mid!==mid||Number(sample?.id)!==id)throw error;
   const file=info.file,at=file?.try_begin,bytes=file?.size_try;
   if(!Number.isSafeInteger(at)||at<0||at>=Number(info.interval)*1000||!Number.isSafeInteger(bytes)||bytes<=0||bytes>4*1024*1024)throw error;
   const u=new URL(sample.url);
   if(!['http:','https:'].includes(u.protocol)||u.port||u.username||u.password||
    !['ws.stream.qqmusic.qq.com','isure.stream.qqmusic.qq.com'].includes(u.hostname)||
    !/^\/RS02[A-Za-z0-9_-]+\.mp3$/i.test(u.pathname)||sample.quality!=='音乐试听')throw error;
   u.protocol='https:';
   return {url:u.href,preview:true,offset:at/1000,bytes};
  }
 }
 // Some desktop WebViews do not apply the host's network settings to <audio>.
 // Only accept the same public CDN origins validated by stream(). Keep no disk copy.
 async function hostAudio(url,signal,{expectedBytes,onChunk}={}){
  const u=new URL(url),limit=16*1024*1024;
  if(u.protocol!=='https:'||u.port||u.username||u.password||
    !(u.hostname.endsWith('.music.126.net')||u.hostname==='isure.stream.qqmusic.qq.com'||(u.hostname==='ws.stream.qqmusic.qq.com'&&expectedBytes&&/^\/RS02[\w-]+\.mp3$/i.test(u.pathname))))throw Error('音源地址不可用');
  const res=await fetcher('/proxy/'+q(u.href),{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Range:'bytes=0-'+(limit-1)}});
  const type=res.headers.get('content-type')?.split(';')[0].trim()||'';
  const size=Number(res.headers.get('content-length')||0);
  const range=res.headers.get('content-range')?.match(/^bytes 0-(\d+)\/(\d+)$/i);
  if(expectedBytes&&Number(range?.[2]||size)!==expectedBytes||!res.ok||!/^audio\/|^application\/octet-stream$/i.test(type)||size>limit||
     (res.status===206&&(!range||Number(range[1])+1!==Number(range[2])||Number(range[2])>limit))){
   await res.body?.cancel();throw Error('音源不可用或超出大小限制');
  }
  const reader=res.body.getReader(),parts=[];let bytes=0;
  try{
   while(true){
    const item=await reader.read();if(item.done)break;
    bytes+=item.value.byteLength;
    if(bytes>limit||signal.aborted)throw Error('音频读取已停止');
    parts.push(item.value);
    if(onChunk&&type==='audio/mpeg')onChunk(item.value);
   }
   if(!bytes||expectedBytes&&bytes!==expectedBytes||range&&bytes!==Number(range[2]))throw Error('音频内容不完整');
   return new Blob(parts,{type});
  }finally{await reader.cancel().catch(()=>{})}
 }
 return {search,lyrics,stream,playback,hostAudio};
}
