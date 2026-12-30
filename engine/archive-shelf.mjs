import {fail} from './common.mjs';
import {normalizeIdentityName} from './object-identity.mjs';
import {createArchiveShelfRecords,findShelfPeople} from './archive-shelf-records.mjs';
import {formatsFor,formatChange,composeRecordView} from './record-formats.mjs';
import {GLOBAL_PREFERENCE_CONTEXT} from './global-preferences.mjs';

// One directory of committed workspaces. Public handles keep only the
// selected reader projection and a short-lived check against the source head.
export function createArchiveShelf({storage,account,active,visit,settled,preferences,timeout=30000}){
 let epoch=0,last={stage:'unavailable'},release;
 const stale=()=>fail('SHELF_STALE','存档有更新，请重新打开。');
 const unavailable=()=>fail('SHELF_UNAVAILABLE','本地存档暂不可用。');
 function invalidate(){release?.();release=null;epoch++;last={stage:'unavailable'};}
 function open(){
  release?.();
  const generation=++epoch,live=visit(),profile=account(),target=active();
  const same=()=>live()&&profile===account()&&target===active();
  const current=()=>epoch===generation&&same();
  const sourceIds=new WeakMap();
  let directory=[],people=new Map(),projection;
  function clear(){
   directory=[];people.clear();
   projection?.dispose();projection=null;
  }
  release=clear;
  let batch=0,serial=0,totals={saves:0,objects:0,forms:0,history:0,previews:0};
  const status=(stage,code)=>{if(current())last={stage,code,...totals};};
  async function run(task){
   if(!current())stale();
   const seq=++serial;
   let timer,ended=false;
   const check=()=>{if(ended||seq!==serial||!current())stale();};
   status('collecting');
   try{
    const expiry=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('timeout'),{code:'SHELF_TIMEOUT'})),timeout);});
    const result=await Promise.race([task(check),expiry]);check();
    status(result?.length===0?'empty':'available');
    return result;
   }catch(e){
    if(epoch===generation&&!same())invalidate();
    if(seq===serial){
     const code=e?.code;
     status(code==='SHELF_TIMEOUT'?'timeout':code==='SHELF_UNAVAILABLE'?'unavailable':'error',
       code==='SAVE_CONFLICT'||code==='SHELF_STALE'?'SHELF_STALE':code==='SHELF_TIMEOUT'||code==='SHELF_UNAVAILABLE'?code:
       /^(COMPOSITION_|FORMAT_)/.test(code)?'SHELF_FORMAT':'SHELF_READ');
    }
    throw e;
   }finally{ended=true;clearTimeout(timer);}
  }
  function list(){
   const version=++batch;clear();
   return run(async check=>{
    await settled();check();
    totals.saves=totals.objects=totals.forms=totals.history=0;
    if(!storage.listSaves||!storage.readSave||!storage.stat)unavailable();
    if(!profile)return [];
    const entries=await storage.listSaves(profile);check();
    totals.saves=entries.length;
    const handles=entries.map(entry=>{
     const {name,revision,updatedAt,owner,token}=entry;
     const isCurrent=owner===target;
     const available=()=>current()&&version===batch;
     async function verify(){
      if(!same())stale();
      const head=await storage.stat(owner);
      if(!same()||head?.owner!==owner||head.revision!==revision||head.token!==token)stale();
     }
     const handle={name,revision,updatedAt,isCurrent,matches:other=>sourceIds.get(other)===owner,async read(){
      return run(async guard=>{
       if(!available())stale();
       const bundle=await storage.readSave(profile,owner,token);guard();
       if(bundle?.state?.runtime?.scope?.owner_ref!==profile||(bundle.local_revision??0)!==revision)stale();
       await verify();guard();
       projection?.dispose();
       const records=projection=createArchiveShelfRecords({state:bundle.state,revision},{current:available});
       const objects=records.list('dossier'),forms=records.list('form'),history=records.history();
       Object.assign(totals,{objects:objects.length,forms:forms.length,history:history.length});
       function action(fn){
        return run(async alive=>{
         if(!available()||records!==projection)stale();
         await verify();alive();
         const result=await fn();alive();
         await verify();alive();
         return result;
        });
       }
       return {objects,forms,history,verify,detail:id=>records.detail(id),
        exportReading:id=>action(()=>records.exportReading(id)),
        exportPerson:(id,mode)=>action(()=>records.exportPerson(id,mode)),
        transfer:id=>action(()=>{
         if(!target||isCurrent)unavailable();
         const doc=records.person(id);if(!doc)unavailable();
         // The atlas rechecks the source at preview, adaptation and commit.
         // It must outlive the picker, but never a visit or account change.
         return {verify,doc};
        }),
        formats:table=>action(async()=>formatsFor(await preferences.read(),profile,table)),
        preview:(id,format)=>action(async()=>{
         const text=await composeRecordView(records.detail(id),format,available);
         totals.previews++;return text;
        }),
        store:(id,format,expectedRevision,remove=false)=>run(async alive=>{
         if(!available()||records!==projection)stale();
         const record=records.detail(id),table=record.tableKey;
         if(!remove)await composeRecordView(record,format,available);
         await verify();alive();
         const result=await preferences.commit({contextKey:GLOBAL_PREFERENCE_CONTEXT,expectedRevision,
          operationId:'format:'+crypto.randomUUID(),changes:[formatChange(profile,table,format,remove)]});
         alive();return formatsFor(result,profile,table);
        })
       };
      });
     }};
     sourceIds.set(handle,owner);return handle;
    });
    directory=entries.map((entry,i)=>({entry,handle:handles[i]}));
    return handles;
   });
  }
  // Never scan the full history at startup or for every keystroke. A search
  // deliberately visits one save at a time, retaining only visible labels.
  function find(query){
   return run(async check=>{
    const needle=normalizeIdentityName(query);
    if(!profile||!directory.length||!needle)return [];
    const results=[];
    for(const {entry:{owner,token},handle} of directory){
     if(!people.has(owner)){
      const bundle=await storage.readSave(profile,owner,token);check();
      people.set(owner,findShelfPeople({state:bundle.state}));
     }
     for(const {title,index} of people.get(owner)){
      if(normalizeIdentityName(title).includes(needle))results.push({title,index,handle});
     }
    }
    const fresh=await storage.listSaves(profile);check();
    const tokens=new Map(fresh.map(entry=>[entry.owner,entry.token]));
    if(directory.length!==tokens.size||directory.some(({entry:e})=>tokens.get(e.owner)!==e.token)){
     people.clear();stale();
    }
    return results;
   });
  }
  return {current,list,find,dispose(){clear();if(epoch===generation){if(last.stage==='collecting')status('unavailable');release=null;epoch++;}}};
 }
 return {open,invalidate,report:()=>({...last})};
}
