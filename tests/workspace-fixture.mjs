import {IDBFactory} from 'fake-indexeddb'
import {indexedStorage} from '../engine/controller.mjs'
import {createMatrixHost} from '../engine/host.mjs'
import {Runtime} from '../engine/runtime.mjs'
export const scope={world_ref:'w',session_ref:'s',branch_ref:'main'}
export async function fixture(setup){
 const storage=indexedStorage(new IDBFactory()),errors=[]
 const ctx={chatId:'test',characterId:0,chatMetadata:{integrity:'ok'},chat:[],extensionSettings:{},saveMetadata:async()=>true,saveChat:async()=>true}
 const create=()=>createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]}),
  storage,persistMetadata:async()=>true,persistSettings:async()=>true,onError:e=>errors.push(e)})
 const host=create(),engine=new Runtime()
 Object.assign(engine.data.runtime.scope,scope)
 engine.registerTable('T',[{key:'left',type:'NUMBER'},{key:'right',type:'NUMBER'},{key:'pick',type:'BOOLEAN'},{key:'note',type:'TEXT'},{key:'timer',type:'OBJECT'},{key:'second',type:'OBJECT'}])
 engine.newRecord('T',{left:10,right:10,pick:true},'a')
 setup?.(engine)
 await host.import({state:engine.data})
 let n=0
 const input=async(values,target=host)=>{
  const {contextKey,revision}=await target.readDatabase()
  return {contextKey,expectedRevision:revision,operationId:'private'+(++n),changes:[{tableId:'T',recordId:'a',values}]}
 }
 const edit=async(values,target=host)=>target.commitDatabase(await input(values,target))
 await edit({note:'initial'})
 return {storage,ctx,owner:ctx.chatMetadata.tisya_engine.chat_uid,create,host,input,edit,errors}
}
