import {readFileSync} from 'node:fs';
import {Runtime} from '../../engine/runtime.mjs';
import {initializeState} from '../../engine/materials.mjs';
import {createMatrixHost} from '../../engine/host.mjs';
import {prepareMatrixSheets} from '../../tables/foundation/engine.js';
import {baseline} from '../../engine/config.mjs';
const catalog=JSON.parse(readFileSync(new URL('../../engine/catalog.json',import.meta.url)));
export async function fixture(){
 const disk=new Map(),ctx={chatId:'tisya-review-host',characterId:0,chat:[],extensionSettings:{},chatMetadata:{},saveChat:async()=>true,saveSettingsDebounced(){}};
 const storage={get:async id=>structuredClone(disk.get(id)),set:async(id,v)=>disk.set(id,structuredClone(v)),commit:async(id,r,v)=>{if((disk.get(id)?.local_revision??0)!==r)return false;disk.set(id,structuredClone(v));return true;}};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const options={manualReview:true,getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true};
 const host=createMatrixHost(options),e=new Runtime(initializeState(catalog));e.registerTable('ACTOR',[{key:'name',label:'姓名',type:'TEXT'},{key:'hp',label:'体力',type:'NUMBER'}],'当前人物');e.newRecord('ACTOR',{name:'阿青',hp:10},'a');await host.import({state:e.data});
 const forms=prepareMatrixSheets({state:e.data},{operationId:'fixture',task:'main'}),event=forms.catalog.templates.find(t=>t.id==='T_DYN_EVENTS');
 const archive='【'+event.label+'／1】\n'+['title','spine_digest'].map(key=>{const f=event.fields.find(f=>f.key===key);return f.row+' '+f.label+'：'+(key==='title'?'渡口交信':'信已交给船夫')+' | P1';}).join('\n');
 const hpForm=value=>'【Act01】\n3：'+value+' | P1';
 const reply=(cost=3)=>'<reply><body>1 信已交给船夫。</body><cells>'+hpForm(10-cost)+'</cells><archive>'+archive+'</archive></reply>';
 const snapshot=()=>host.export(),hp=async()=>(await snapshot()).state.tables.ACTOR.a.values.hp;
 const draft=async()=>{const v=await host.listTurnReviews();return {...v.reviews.find(r=>r.status==='pending'),contextKey:v.contextKey,expectedRevision:v.revision};};
 const dossier=values=>{const t=forms.catalog.templates.find(t=>t.id==='T_CHAR_DOSSIER');return '【'+t.label+'／1】\n'+Object.entries(values).map(([key,value])=>{const f=t.fields.find(f=>f.key===key);return f.row+'{'+value+'}';}).join('\n');};
 return {host,ctx,options,disk,reply,snapshot,hp,draft,dossier};
}
