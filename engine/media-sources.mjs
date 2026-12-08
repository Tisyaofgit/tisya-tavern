import {fail,digest} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const safeSegment=value=>/^[a-zA-Z0-9_.-]+$/u.test(value);
export const MEDIA_SOURCE_LIMITS=Object.freeze({files:512,depth:8,bytes:256*1024*1024});
const image=/\.(?:png|jpe?g|webp|gif|avif)$/iu,audio=/\.(?:mp3|ogg|wav|m4a|webm|aac|flac)$/iu;
export function mediaKindFromPath(path){if(image.test(path))return 'image';if(audio.test(path))return 'audio';return null;}

export function parseGitSource(input){
 const raw=String(input??'').trim();check(raw.length<=2048,'MEDIA_GIT_URL','Git 地址过长');let url;
 try{url=new URL(raw);}catch{fail('MEDIA_GIT_URL','Git 地址无效');}
 check(url.protocol==='https:','MEDIA_GIT_PROTOCOL','Git 仓库仅支持 HTTPS');
 check(!url.username&&!url.password,'MEDIA_GIT_CREDENTIAL','凭据不得写入 Git 地址');
 check(url.hostname==='github.com','MEDIA_SOURCE_PROVIDER','当前仅支持 github.com；其他提供器需另行登记');
 const parts=url.pathname.replace(/^\/+|\/+$/gu,'').split('/').filter(Boolean);
 check(parts.length>=2,'MEDIA_GIT_URL','地址须包含仓库所有者和仓库名');
 const owner=parts[0],repository=parts[1].replace(/\.git$/iu,'');check(safeSegment(owner)&&safeSegment(repository)&&repository,'MEDIA_GIT_URL','仓库所有者或名称无效');
 let requested_ref='HEAD',path='';
 if(parts.length>2){check(parts[2]==='tree'&&parts.length>=4,'MEDIA_GIT_URL','目录地址须使用 /tree/分支/路径');requested_ref=parts[3];path=parts.slice(4).join('/');}
 check(requested_ref.length<=200&&path.length<=1024&&!path.split('/').some(x=>x==='..'||x==='.'),'MEDIA_GIT_PATH','分支或目录路径无效');
 return {type:'git',provider:'github',owner,repository,repository_url:'https://github.com/'+owner+'/'+repository,requested_ref,path,source_id:'git-'+digest([owner,repository,requested_ref,path]).slice(0,24)};
}
export function gitAssetUrl(source,assetPath,commit=source.resolved_commit){
 check(source?.type==='git'&&safeSegment(source.owner)&&safeSegment(source.repository),'MEDIA_GIT_SOURCE','Git 来源未校验');
 check(typeof commit==='string'&&/^[a-f0-9]{40}$/u.test(commit),'MEDIA_GIT_COMMIT','素材读取必须固定到完整提交');
 const path=String(assetPath??'');check(path&&!path.startsWith('/')&&!path.split('/').some(x=>x==='..'||x==='.'),'MEDIA_GIT_PATH','素材路径无效');
 const rel=path.split('/').map(x=>encodeURIComponent(x)).join('/');return 'https://raw.githubusercontent.com/'+source.owner+'/'+source.repository+'/'+commit+'/'+rel;
}

async function api(fetcher,source,path){
 const url='https://api.github.com/repos/'+source.owner+'/'+source.repository+path,res=await fetcher(url,{headers:{accept:'application/vnd.github+json'}});
 if(!res.ok)fail('MEDIA_GIT_HTTP','Git 目录读取失败：HTTP '+res.status,{status:res.status});return res.json();
}
export async function resolveGitCommit(source,{fetch:fetcher=globalThis.fetch}={}){
 check(typeof fetcher==='function','MEDIA_GIT_UNAVAILABLE','当前宿主没有网络读取能力');const value=await api(fetcher,source,'/commits/'+encodeURIComponent(source.requested_ref));
 check(/^[a-f0-9]{40}$/u.test(value?.sha),'MEDIA_GIT_COMMIT','仓库没有返回完整提交哈希');return value.sha;
}
export async function listGitAssets(input,{fetch:fetcher=globalThis.fetch,resolveCommit=true}={}){
 const source=parseGitSource(input),commit=resolveCommit?await resolveGitCommit(source,{fetch:fetcher}):source.resolved_commit;
 check(commit,'MEDIA_GIT_COMMIT','请先解析素材版本');const resolved={...source,resolved_commit:commit},assets=[],visited=new Set();
 async function walk(path,depth){
  check(depth<=MEDIA_SOURCE_LIMITS.depth,'MEDIA_GIT_DEPTH','仓库目录嵌套过深');check(!visited.has(path),'MEDIA_GIT_CYCLE','仓库目录重复引用');visited.add(path);
  const rows=await api(fetcher,source,'/contents/'+path.split('/').filter(Boolean).map(encodeURIComponent).join('/')+'?ref='+commit);check(Array.isArray(rows)||rows&&typeof rows==='object','MEDIA_GIT_CONTENTS','仓库目录响应无效');
  for(const row of Array.isArray(rows)?rows:[rows]){
   check(typeof row?.path==='string'&&typeof row?.type==='string','MEDIA_GIT_CONTENTS','仓库条目缺少路径或类型');
   if(row.type==='dir')await walk(row.path,depth+1);else if(row.type==='file'){
    const kind=mediaKindFromPath(row.path);if(!kind)continue;check(assets.length<MEDIA_SOURCE_LIMITS.files,'MEDIA_GIT_FILE_LIMIT','目录媒体文件超出 512 项上限');
    const bytes=Number(row.size??0);check(Number.isSafeInteger(bytes)&&bytes>=0&&bytes<=MEDIA_SOURCE_LIMITS.bytes,'MEDIA_GIT_SIZE','媒体文件为空或超过大小上限');
    assets.push({id:source.source_id+':'+row.path,kind,path:row.path,bytes,source:resolved,url:gitAssetUrl(resolved,row.path,commit),checksum:row.sha??null});
   }
  }
 }
 await walk(source.path,0);return {source:resolved,assets,truncated:false};
}

export function validateDownloadedAsset({asset,bytes,mime,checksum}){
 check(asset&&typeof asset.id==='string'&&asset.id,'MEDIA_ASSET_ID','资产缺少稳定 ID');
 check(bytes instanceof ArrayBuffer||ArrayBuffer.isView(bytes),'MEDIA_DOWNLOAD_BYTES','下载内容不是字节数据');
 const data=bytes instanceof ArrayBuffer?new Uint8Array(bytes):new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 check(data.byteLength>0&&data.byteLength<=MEDIA_SOURCE_LIMITS.bytes,'MEDIA_DOWNLOAD_SIZE','下载内容为空或超过大小上限');
 if(asset.bytes)check(data.byteLength===asset.bytes,'MEDIA_DOWNLOAD_SIZE','下载字节数与目录记录不一致');
 if(mime)check(/^(?:image|audio)\//iu.test(mime),'MEDIA_DOWNLOAD_MIME','下载内容不是获准的图片或音频');
 if(checksum)check(checksum===checksum.toLowerCase(),'MEDIA_DOWNLOAD_CHECKSUM','校验和格式无效');
 return {bytes:data.byteLength,mime:mime??null,checksum:checksum??null};
}
