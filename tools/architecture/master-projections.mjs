// L14 has named reading groups, explicit request inputs and registry-only
// coordinates. None of these sources proves a live Matrix binding or write.
import {readFileSync} from 'node:fs';

const tags=new Set(['档案','资料','补注','上下文']);
const read=name=>readFileSync(new URL('../../masters/'+name,import.meta.url),'utf8');
const address=(group,key)=>JSON.stringify([group,key]);

// Read the archived compiler as text only. Restrict literal v('key') lookups
// to their own exact table branch. Do not count generic rest(row) handling.
function requestInputs(){
 const lines=read('reference/compiler.txt').split('\n');
 const start=lines.indexOf('def project_rows(book,docs,units,rows):');
 const end=lines.indexOf('def owner_field(obj,f):',start+1);
 const helper=lines.indexOf('            def v(k):return take(row,k)',start+1);
 const stop=lines.indexOf('            if rest(row):txt+=tokens(row,rest(row),labels)',helper+1);
 if(start<0||helper<=start||stop<=helper||end<=stop)throw Error('MASTER_PROJECTION_SCOPE');
 const guard=/^        elif t in \[(.+)\]:$/.exec(lines[helper-1]);
 if(!guard)throw Error('MASTER_PROJECTION_SCOPE');
 const allowed=new Set(guard[1].split(','));
 const found=new Set();
 for(let i=helper+1;i<stop;i++){
  const branch=/^            (?:if|elif) t=='([^']+)':(.*)$/.exec(lines[i]);
  if(!branch||!allowed.has("'"+branch[1]+"'"))continue;
  const [,group,expression]=branch;
  if(group==='档案.范围'&&!expression){
   const keys=/^                req,pron,who,cast,start=\[v\(k\) for k in \[('[^']+'(?:,'[^']+')*)\]\]$/.exec(lines[i+1]);
   if(keys)for(const name of keys[1].split(','))found.add(address(group,name.slice(1,-1)));
  }else if(expression.startsWith('txt=')){
   for(const [,key] of expression.matchAll(/\bv\('([^']+)'\)/g))found.add(address(group,key));
  }
 }
 return found;
}

export function projectionEvidence(fields){
 try{
  const {reading:{cards}}=JSON.parse(read('reading.json'));
  const inputs=requestInputs(),named=new Set(),seen=new Set(),rows=[];
  for(const [group,lines] of Object.entries(cards)){
   for(const [,keys] of lines)for(const key of keys)named.add(address(group,key));
  }
  for(const field of fields){
   const {tag,table,key}=field;
   if(!tags.has(tag))continue;
   const group=tag+'.'+table,id=address(group,key);
   if(seen.has(id)||field.code!==group+'.'+key||field.label!==key||
      field.row!==''||field.gate!=='核准')throw Error('MASTER_PROJECTION_FIELD');
   seen.add(id);
   // Prefer the reusable reading definition when both resources cite a key.
   if(named.has(id))rows.push({tag,table,key,kind:'projection',source:'masters/reading.json',via:'reading.cards'});
   else if(inputs.has(id))rows.push({tag,table,key,kind:'request',source:'masters/reference/compiler.txt',via:'project_rows'});
   else rows.push({tag,table,key,kind:'template',source:'masters/forms.json',via:'fields'});
  }
  return rows;
 }catch(error){
  const codes=['MASTER_PROJECTION_SCOPE','MASTER_PROJECTION_FIELD'];
  throw Error(codes.includes(error?.message)?error.message:'MASTER_PROJECTION_PROBE');
 }
}
