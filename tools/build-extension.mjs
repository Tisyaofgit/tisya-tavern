import {buildWorkshop} from './build-workshop.mjs';
const workshopRevision=await buildWorkshop(process.argv.includes('--check'));
import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {digest} from '../engine/common.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const catalog=JSON.parse(await readFile(path.join(root,'engine/catalog.json'),'utf8'));
const worker=await build({absWorkingDir:root,entryPoints:['engine/workspace-thread.mjs'],bundle:true,format:'esm',platform:'browser',target:'chrome110',define:{'globalThis.__TISYA_WORKSPACE_BUILD__':'"__WORKSPACE_REVISION__"'},write:false,charset:'utf8',minifyWhitespace:true});
const workerText=worker.outputFiles[0].text,revision=digest(workerText);
const workerFile=path.join(root,'workspace-worker.js'),workerBundle=workerText.replaceAll('__WORKSPACE_REVISION__',revision);
if(process.argv.includes('--check')){
 if(await readFile(workerFile,'utf8')!==workerBundle)throw Error('workspace-worker.js is stale; run npm run build:extension');
}else await writeFile(workerFile,workerBundle);
const result=await build({absWorkingDir:root,entryPoints:['index.js'],outfile:'runtime.js',bundle:true,format:'esm',platform:'browser',target:'chrome110',external:['/script.js','/scripts/*','/lib.js'],define:{'globalThis.__TISYA_WORKSHOP_BUILD__':JSON.stringify(workshopRevision),'globalThis.__TISYA_WORKSPACE_BUILD__':JSON.stringify(revision),'globalThis.__TISYA_CATALOG_SIGNATURE__':JSON.stringify(digest(catalog))},write:false,metafile:true,legalComments:'inline',charset:'utf8',minifyWhitespace:true});
// Every asset-owning module currently lives at the extension root. Reject a
// future nested import.meta.url instead of silently changing its asset base.
for(const name of Object.keys(result.metafile.inputs)){
 if(path.dirname(name)!=='.'&&(await readFile(path.join(root,name),'utf8')).includes('import.meta.url'))throw Error('Nested module URL needs explicit rebasing: '+name);
}
const bytes=result.outputFiles[0].contents,file=path.join(root,'runtime.js');
if(process.argv.includes('--check')){const current=await readFile(file);if(!current.equals(Buffer.from(bytes)))throw Error('runtime.js is stale; run npm run build:extension');}
else await writeFile(file,bytes);
console.log(JSON.stringify({file:'runtime.js',localModules:Object.keys(result.metafile.inputs).length,bytes:bytes.length,externalImports:result.metafile.outputs['runtime.js'].imports.length,checked:process.argv.includes('--check')}));
