import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {digest} from '../engine/common.mjs';

// Keep the UI and YAML parser outside runtime.js. Each opening gets fresh
// lexical state, timers and DOM owned by its iframe, without evaluating strings.
export async function buildWorkshop(check){
 const root=fileURLToPath(new URL('../',import.meta.url));
 const file=root+'workshop.js';
 const result=await build({absWorkingDir:root,entryPoints:['engine/atelier/entry.js'],bundle:true,
  // The iframe only needs the default pole labels. Derive them at build
  // time without duplicating the full diction, corpora and chains.
  plugins:[{name:'condition-poles',setup(plugin){
   plugin.onResolve({filter:/tag-system\/builtin\.json$/},args=>{
    if(args.importer!==root+'engine/condition-engine.mjs')return;
    return {path:'labels',namespace:'condition-poles'};
   });
   plugin.onLoad({filter:/.*/,namespace:'condition-poles'},async()=>{
    const {poles}=JSON.parse(await readFile(root+'data/tag-system/builtin.json','utf8'));
    return {contents:JSON.stringify({poles:poles.map(({label})=>({label}))}),loader:'json'};
   });
  }}],
  platform:'browser',loader:{'.css':'text'},target:'chrome110',format:'iife',globalName:'workbench',
  legalComments:'inline',charset:'utf8',minifyWhitespace:true,write:false});
 const license=await readFile(root+'node_modules/yaml/LICENSE','utf8');
 const text=`/* yaml\n${license} */
export function openAtelier(window,config){
 const {document}=window;
 let dirty=!!config.converted;
 const options={...config,changed(){dirty=true;config.changed()}};
 const setTimeout=window.setTimeout.bind(window),clearTimeout=window.clearTimeout.bind(window);
 const requestAnimationFrame=window.requestAnimationFrame.bind(window),cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
 const getSelection=window.getSelection.bind(window),confirm=message=>window.confirm(message);
 document.documentElement.lang='zh-Hans';
 document.body.innerHTML='<main id="atlas"></main><div id="classic" hidden><button id="returnWorld">‹ 返回像素地图</button><main id="root"></main></div><div id="toast" class="fixed" role="status" hidden></div>';
 ${result.outputFiles[0].text}
 const app=workbench.controller();
 return {...app,saved(){dirty=false},dirty:()=>dirty||app.editing(),dispose(){app.disposeArt();document.body.replaceChildren()}};
}
`;
 if(check){
  if(text!==await readFile(file,'utf8'))throw Error('workshop.js is stale');
 }else await writeFile(file,text);
 return digest(text);
}
