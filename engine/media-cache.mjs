import {openMediaDatabase,MEDIA_STORES} from './media-database.mjs';
import {transact} from './idb-framework.mjs';
import {fail,digest} from './common.mjs';
import {validateDownloadedAsset} from './media-sources.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const now=()=>new Date().toISOString();
export function createMediaCache({indexedDB=globalThis.indexedDB,fetch:fetcher=globalThis.fetch,URL:URLApi=globalThis.URL,crypto:cryptoApi=globalThis.crypto,maxBytes=256*1024*1024,onError=()=>{}}={}){
 let db=null,disposed=false;const urls=new Map(),pending=new Map();
 const ready=(async()=>{db=await openMediaDatabase({indexedDB,label:'媒体缓存'});if(disposed){db.close();db=null;}})();
 async function transaction(mode,work){await ready;check(db&&!disposed,'MEDIA_CACHE_CLOSED','媒体缓存已关闭');return transact(db,MEDIA_STORES.remoteAssets,mode,work,{label:'媒体缓存事务'});}
 async function get(key){return transaction('readonly',(store,set)=>{const request=store.get(key);request.onsuccess=()=>set(request.result??null);});}
 async function remove(key){await transaction('readwrite',store=>{store.delete(key);});const url=urls.get(key);if(url){URLApi.revokeObjectURL(url);urls.delete(key);}}
 async function list(){return transaction('readonly',(store,set)=>{const request=store.getAll();request.onsuccess=()=>set(request.result??[]);});}
 function keyOf(asset){const registered=String(asset.cache_key??'').trim();if(registered)return registered;return String(asset.id??'').trim()+'@'+(asset.sha256??asset.checksum??asset.resolved_commit??asset.source?.resolved_commit??'unversioned');}
 async function download(asset,{signal}={}){
  check(!disposed,'MEDIA_CACHE_CLOSED','媒体缓存已关闭');check(asset&&typeof asset.url==='string','MEDIA_DOWNLOAD_URL','下载地址未登记');check(/^https:\/\//iu.test(asset.url),'MEDIA_DOWNLOAD_PROTOCOL','远程缓存仅支持 HTTPS');
  const key=keyOf(asset);check(key[0]!=='@','MEDIA_ASSET_ID','缓存资产缺少稳定 ID');if(pending.has(key))return pending.get(key);
  const task=(async()=>{
   const existing=await get(key);if(existing?.blob&&existing.completed===true)return existing;
   check(typeof fetcher==='function','MEDIA_GIT_UNAVAILABLE','当前宿主没有下载能力');const res=await fetcher(asset.url,{mode:'cors',signal});check(res.ok,'MEDIA_DOWNLOAD_HTTP','素材下载失败：HTTP '+res.status,{status:res.status});
   const buffer=await res.arrayBuffer();check(buffer.byteLength<=maxBytes,'MEDIA_DOWNLOAD_SIZE','资产超过缓存大小上限');
   const hash=await cryptoApi.subtle.digest('SHA-256',buffer),actual=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
   if(asset.sha256)check(actual===asset.sha256,'MEDIA_DOWNLOAD_CHECKSUM','下载内容 SHA-256 不一致');
   validateDownloadedAsset({asset,bytes:buffer,mime:res.headers?.get?.('content-type')??asset.mime,checksum:actual});
   const record={id:key,asset_id:asset.id,source_id:asset.source?.source_id??asset.source_id??'',source:asset.source??null,blob:new Blob([buffer],{type:res.headers?.get?.('content-type')??asset.mime??'application/octet-stream'}),bytes:buffer.byteLength,sha256:actual,completed:true,createdAt:now(),lastUsedAt:now()};
   await transaction('readwrite',store=>{store.put(record);});return record;
  })().catch(error=>{onError(error);throw error;}).finally(()=>pending.delete(key));pending.set(key,task);return task;
 }
 async function load(asset){
  const key=keyOf(asset),cached=await get(key);if(!cached?.blob)return null;const current=await transaction('readwrite',(store,set)=>{store.put({...cached,lastUsedAt:now()});set(true);});void current;
  if(!urls.has(key))urls.set(key,URLApi.createObjectURL(cached.blob));return urls.get(key);
 }
 async function readBytes(asset){const key=keyOf(asset),cached=await get(key);return cached?.blob??null;}
 async function clear({mode='unused',sourceId='',referencedKeys=[]}={}){
  check(['unused','source','all'].includes(mode),'MEDIA_CACHE_CLEAR','缓存清理方式无效');const used=new Set(referencedKeys),rows=await list(),removed=[];
  for(const row of rows){const match=mode==='all'||mode==='source'&&row.source_id===sourceId||mode==='unused'&&!used.has(row.id);if(match){await remove(row.id);removed.push(row.id);}}
  return {removed:removed.length,bytes:rows.filter(row=>removed.includes(row.id)).reduce((sum,row)=>sum+row.bytes,0),mode};
 }
 async function report(){const rows=await list();return {format:'tisya.media-cache-report/1',files:rows.length,bytes:rows.reduce((sum,row)=>sum+row.bytes,0),completed:rows.filter(row=>row.completed===true).length,pending:pending.size,sources:new Set(rows.map(row=>row.source_id).filter(Boolean)).size};}
 return {ready,download,load,readBytes,list,clear,report,cached(asset){return urls.get(keyOf(asset))??'';},dispose(){disposed=true;for(const url of urls.values())URLApi.revokeObjectURL(url);urls.clear();pending.clear();db?.close();db=null;}};
}
