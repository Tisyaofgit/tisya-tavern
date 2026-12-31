import {builtinCatalog} from '../engine/tag-space.mjs';
import terms from '../data/tag-system/terms.json' with {type:'json'};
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
  // Keep the same resolver in the iframe, but omit prose, resources and profiles.
  plugins:[{name:'condition-terms',setup(plugin){
   plugin.onResolve({filter:/tag-space\.mjs$/},args=>{
    if(args.importer!==root+'engine/condition-engine.mjs')return;
    return {path:'labels',namespace:'condition-terms'};
   });
   plugin.onLoad({filter:/.*/,namespace:'condition-terms'},()=>{
    const subset=Object.fromEntries(['poles','tags'].map(k=>[k,builtinCatalog[k].map(({id,label,aliases})=>({id,label,aliases}))]));
    return {resolveDir:root+'engine',loader:'js',contents:`
     import {tagVocabulary,resolveReadings} from './tag-vocabulary.mjs';
     export {resolveReadings};
     export const builtinSpace=tagVocabulary(${JSON.stringify(subset)},${JSON.stringify(terms.unassigned)});
    `};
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
