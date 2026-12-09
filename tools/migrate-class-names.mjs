import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {migrateClassNames,CLASS_MIGRATION_EXCLUDED} from './class-name-map.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),check=process.argv.includes('--check'),changed=[];
function files(directory){const out=[];for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
 if(['.git','node_modules','vendor','preview','dist','docs'].includes(entry.name))continue;
 const file=path.join(directory,entry.name);
 if(entry.isDirectory())out.push(...files(file));
 else if(/\.(?:js|mjs|css|html)$/u.test(entry.name)&&!CLASS_MIGRATION_EXCLUDED.includes(entry.name))out.push(file);
 }return out;
}
for(const file of files(root)){
 const before=fs.readFileSync(file,'utf8'),after=migrateClassNames(before);
 if(before===after)continue;
 changed.push(path.relative(root,file));if(!check)fs.writeFileSync(file,after);
}
if(check&&changed.length){console.error('Class name migration pending:\n'+changed.join('\n'));process.exitCode=1;}else console.log(JSON.stringify({files:changed.length,changed,check}));
