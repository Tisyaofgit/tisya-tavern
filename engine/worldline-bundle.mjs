import YAML from 'yaml';
import {fail} from './common.mjs';
import {parseWorldlinePack} from './worldline-package.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const categories=new Set(['openings','stages','characters','forms','resources','bindings','panels','blocks','media_uses','effects']);
const safePath=path=>{check(typeof path==='string'&&path&&!path.startsWith('/')&&!path.includes('\\')&&!path.split('/').some(x=>!x||x==='.'||x==='..'),'WORLDLINE_BUNDLE_PATH','包内路径无效');return path;};
function categoryOf(path){const first=path.split('/')[0];if(categories.has(first))return first;const base=path.split('/').at(-1).replace(/\.ya?ml$/iu,'');return categories.has(base)?base:null;}
export function mergeWorldlineBundle(files){
 check(files&&typeof files==='object'&&!Array.isArray(files),'WORLDLINE_BUNDLE','整合包文件清单无效');const text=name=>{const value=files[name];return typeof value==='string'?value:new TextDecoder().decode(value);};
 const manifestName=['manifest.yaml','manifest.yml','world.yaml','world.yml'].find(name=>Object.hasOwn(files,name));check(manifestName,'WORLDLINE_BUNDLE_MANIFEST','整合包缺少 manifest.yaml');
 const base=YAML.parse(text(manifestName),{maxAliasCount:100});check(base&&typeof base==='object'&&!Array.isArray(base),'WORLDLINE_BUNDLE_MANIFEST','包清单无效');const merged={...base};
 for(const path of Object.keys(files).sort()){
  if(!/\.ya?ml$/iu.test(path)||path===manifestName)continue;safePath(path);const value=YAML.parse(text(path),{maxAliasCount:100}),category=categoryOf(path);
  if(Array.isArray(value)){check(category,'WORLDLINE_BUNDLE_MODULE','无法确定 YAML 模块类型：'+path);merged[category]=[...(merged[category]??[]),...value];continue;}
  check(value&&typeof value==='object','WORLDLINE_BUNDLE_MODULE','YAML 模块须为对象或数组：'+path);
  const keys=Object.keys(value).filter(key=>categories.has(key));
  if(keys.length){for(const key of keys){check(Array.isArray(value[key]),'WORLDLINE_BUNDLE_MODULE','模块集合须为数组：'+path);merged[key]=[...(merged[key]??[]),...value[key]];}continue;}
  check(category,'WORLDLINE_BUNDLE_MODULE','单条 YAML 必须位于已登记目录：'+path);merged[category]=[...(merged[category]??[]),value];
 }
 return merged;
}
export function parseWorldlineBundle(files){return parseWorldlinePack(mergeWorldlineBundle(files));}

// Native entries are a transport for the same manifest and modules as ZIP.
// Width is fixed so lexicographic module order preserves the author's array.
export function splitWorldlineBundle(raw){
 const manifest={...raw},files={};
 const write=value=>YAML.stringify(value,{lineWidth:0,aliasDuplicateObjects:false});
 for(const key of categories){
  const rows=manifest[key];if(!rows?.length)continue;
  delete manifest[key];
  rows.forEach((row,i)=>{files[key+'/'+String(i).padStart(5,'0')+'.yaml']=write([row]);});
 }
 return {'manifest.yaml':write(manifest),...files};
}

const u16=(view,offset)=>view.getUint16(offset,true),u32=(view,offset)=>view.getUint32(offset,true);
async function inflate(bytes){check(typeof DecompressionStream==='function','WORLDLINE_ZIP_DEFLATE','当前宿主不支持 ZIP deflate 解压');const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(stream).arrayBuffer());}
export async function readWorldlineZip(input,{maxFiles=512,maxBytes=512*1024*1024}={}){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--)if(u32(view,i)===0x06054b50){eocd=i;break;}
 check(eocd>=0,'WORLDLINE_ZIP_EOCD','ZIP 目录不完整');const count=u16(view,eocd+10),offset=u32(view,eocd+16);check(count<=maxFiles,'WORLDLINE_ZIP_FILES','ZIP 文件数超限');let cursor=offset,total=0;const files={};
 for(let index=0;index<count;index++){
  check(u32(view,cursor)===0x02014b50,'WORLDLINE_ZIP_CENTRAL','ZIP 中央目录无效');const method=u16(view,cursor+10),compressed=u32(view,cursor+20),size=u32(view,cursor+24),nameLength=u16(view,cursor+28),extraLength=u16(view,cursor+30),commentLength=u16(view,cursor+32),local=u32(view,cursor+42),name=new TextDecoder().decode(bytes.subarray(cursor+46,cursor+46+nameLength));if(name.endsWith('/')){cursor+=46+nameLength+extraLength+commentLength;continue;}safePath(name);cursor+=46+nameLength+extraLength+commentLength;
  check(u32(view,local)===0x04034b50,'WORLDLINE_ZIP_LOCAL','ZIP 本地文件头无效');const localName=u16(view,local+26),localExtra=u16(view,local+28),start=local+30+localName+localExtra,end=start+compressed;check(end<=bytes.length,'WORLDLINE_ZIP_SIZE','ZIP 文件内容越界');total+=size;check(total<=maxBytes,'WORLDLINE_ZIP_SIZE','ZIP 解压大小超限');
  const data=bytes.subarray(start,end),content=method===0?data:method===8?await inflate(data):null;check(content,'WORLDLINE_ZIP_METHOD','ZIP 压缩方式不支持');check(content.byteLength===size,'WORLDLINE_ZIP_SIZE','ZIP 解压字节数不一致');files[name]=content;
 }
 return files;
}
export async function parseWorldlineZip(input){
 const files=await readWorldlineZip(input),texts={},assets={};for(const [path,value]of Object.entries(files)){if(/\.ya?ml$/iu.test(path))texts[path]=new TextDecoder().decode(value);else assets[path]=value;}
 const pack=parseWorldlineBundle(texts);for(const resource of pack.resources)if(resource.file)check(Object.hasOwn(assets,resource.file),'WORLDLINE_BUNDLE_ASSET','资源文件未包含在 ZIP 中：'+resource.file);
 return {pack,assets,files};
}
