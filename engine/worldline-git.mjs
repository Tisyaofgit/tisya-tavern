import {fail} from './common.mjs';
import {parseGitSource,resolveGitCommit,gitAssetUrl} from './media-sources.mjs';
import {parseWorldlineBundle} from './worldline-bundle.mjs';
import {worldlinePackAsWorkshop} from './worldline-package.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const safeRelative=path=>{check(path&&!path.startsWith('/')&&!path.includes('\\')&&!path.split('/').some(part=>!part||part==='.'||part==='..'),'WORLDLINE_GIT_PATH','Git 包路径无效');return path;};
export async function readWorldlineGitRepository(input,{fetch:fetcher=globalThis.fetch,maxFiles=512,maxYamlBytes=16*1024*1024}={}){
 check(typeof fetcher==='function','WORLDLINE_GIT_UNAVAILABLE','当前宿主没有 Git 读取能力');const parsed=parseGitSource(input),commit=await resolveGitCommit(parsed,{fetch:fetcher}),source={...parsed,resolved_commit:commit},response=await fetcher('https://api.github.com/repos/'+source.owner+'/'+source.repository+'/git/trees/'+commit+'?recursive=1',{headers:{accept:'application/vnd.github+json'}});check(response.ok,'WORLDLINE_GIT_HTTP','Git 包目录读取失败：HTTP '+response.status,{status:response.status});const tree=await response.json();check(tree?.truncated===false&&Array.isArray(tree?.tree),'WORLDLINE_GIT_TREE','Git 包目录过大或响应无效');const prefix=source.path?source.path.replace(/^\/+|\/+$/gu,'')+'/':'',files=new Map();
 for(const row of tree.tree){if(row?.type!=='blob'||typeof row.path!=='string'||!row.path.startsWith(prefix))continue;const relative=safeRelative(row.path.slice(prefix.length));files.set(relative,row.path);check(files.size<=maxFiles,'WORLDLINE_GIT_FILES','Git 包文件数超限');}
 const yamlPaths=[...files.keys()].filter(path=>/\.ya?ml$/iu.test(path)).sort(),texts={};let total=0;for(const relative of yamlPaths){const result=await fetcher(gitAssetUrl(source,files.get(relative),commit));check(result.ok,'WORLDLINE_GIT_HTTP','Git YAML 读取失败：HTTP '+result.status,{status:result.status});const bytes=await result.arrayBuffer();total+=bytes.byteLength;check(bytes.byteLength<=2*1024*1024&&total<=maxYamlBytes,'WORLDLINE_GIT_SIZE','Git YAML 超过大小上限');texts[relative]=new TextDecoder().decode(bytes);}
 const pack=parseWorldlineBundle(texts),assets={};for(const resource of pack.resources)if(resource.file){const full=files.get(resource.file);check(full,'WORLDLINE_GIT_ASSET','Git 包缺少声明资源：'+resource.file);assets[resource.source_id]=gitAssetUrl(source,full,commit);}
 return {pack,assets,source,counts:{files:files.size,yaml:yamlPaths.length,assets:Object.keys(assets).length}};
}
export async function stageWorldlineGit(service,input,{scope='story',fetch:fetcher=globalThis.fetch}={}){
 check(service&&typeof service.stage==='function','WORLDLINE_GIT_SERVICE','Git 导入缺少创意工坊服务');const result=await readWorldlineGitRepository(input,{fetch:fetcher}),staged=await service.stage(worldlinePackAsWorkshop(result.pack,{assets:result.assets}),scope);return {...result,differences:staged.differences};
}
