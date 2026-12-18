import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(process.argv[2]),out=resolve(process.argv[3]);
const {build}=createRequire(join(root,'package.json'))('esbuild');
const read=file=>readFileSync(join(here,file),'utf8');
const product=file=>readFileSync(join(root,file),'utf8');
const result=await build({stdin:{contents:read('../demo.js')+'\n'+read('demo.js')+'\n'+read('panel.js'),resolveDir:root},bundle:true,charset:'utf8',platform:'browser',target:'es2021',format:'iife',define:{'import.meta.url':'location.href'},write:false,minify:true});
const base=read('../paper.css').split('.grid{')[0];
const sheet=product('shell.css');
const forum=sheet.split('\n').filter(l=>l.startsWith('#tisya-overlay .tisya-forum-')).join('\n');
const css=[base,forum,read('demo.css'),sheet.slice(sheet.indexOf('/* Audience readers.')),read('panel.css')].join('\n');
const fate=product('assets/fate/index.html');
function art(key){
 const prefix=key+'="data:image/webp;base64,';
 const i=fate.indexOf(prefix);
 if(i<0)throw Error(key);
 const j=i+key.length+2;
 return fate.slice(j,fate.indexOf('"',j));
}
const html=read('index.html').replace('%%css%%',()=>css).replace('%%script%%',()=>result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
 .replace(/@@([a-zA-Z0-9./-]+)@@/g,(_,path)=>{
  if(path.startsWith('fate/'))return art((path==='fate/hero-moon'?'class':'id')+'="'+path.slice(5)+'" src');
  return 'data:image/webp;base64,'+readFileSync(join(root,'assets',path)).toString('base64');
 }).replaceAll('url(assets/media-stage.svg)','url(data:image/svg+xml;base64,'+readFileSync(join(root,'assets/media-stage.svg')).toString('base64')+')');
writeFileSync(out,html);
