// One in-process subscription per active window. A generation ends on a
// switch, revocation, local owner event or close. No durable data lives here.
import {provide} from '../base/base.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {bindDisplay} from '../dispatch/refresh.mjs'

const fail=code=>{throw Object.assign(Error(code),{code})}
const stale=()=>fail('ATLAS_HISTORY_STALE')
const spec={id:'cast.window.person',owner:'CAST',kind:'query',version:1,scope:'window',
 inputs:[],returns:['person'],permissions:['person-display'],reads:['person'],writes:[],
 checks:['visible-origin'],receipt:'none',onDisable:'release'}

export function createWindows(){
 const live=new Set()
 function changed(owner,except){
  for(const visit of [...live])if(visit.owner===owner&&visit!==except)visit.stop()
 }
 function window(present){
  let visit,closed=false
  const counts={opened:0,cleared:0,unavailable:0,shown:0,conflicts:0,commits:0,late:0,renderErrors:0}
  function draw(card){
   try{present(structuredClone(card))}
   catch{counts.renderErrors++}
  }
  const clear=()=>visit?.stop()
  function current(){
   if(!visit)return false
   if(!visit.valid()){clear();return false}
   return true
  }
  async function show(binding){
   if(closed)stale()
   clear() // mask synchronously, including search and form access
   const controller=new AbortController(),{signal}=controller
   const active=()=>!signal.aborted&&visit===item
   const valid=()=>active()&&binding.current('read')
   const item={owner:binding.owner,signal,valid,card:null,open:null,editor:null,stop(){
    if(!active())return
    live.delete(item)
    visit=null
    item.card=item.open=item.matches=null
    counts.cleared++
    draw(null)
    controller.abort()
    void item.editor?.close().catch(()=>{counts.renderErrors++})
    item.editor=null
   }}
   visit=item
   live.add(item)
   counts.opened++
   if(!valid()){item.stop();return false}
   const workspace=createWorkspace({signal,allowed:key=>key==='person'&&valid(),
    async load(){
     const result=await binding.read(active)
     if(!valid())stale()
     item.open=result.open
     item.matches=result.matches
     const {revision,token,values}=result
     return {revision,token,values}
    }})
   const display=bindDisplay({workspace,owners:['CAST'],allow:valid,assemble(d){
    const unit=provide(spec,async()=>({person:(await d.read(['person'])).values.person}))
    return {units:[],panels:[{unit,present(result){
     if(!active())return
     if(!result||!valid()){counts.unavailable++;item.stop();return}
     item.card=result.person
     counts.shown++
     draw(item.card)
    }}]}
   }})
   try{await display.refresh()}
   catch{if(active()){counts.unavailable++;item.stop()}}
   if(active()&&!valid())item.stop()
   return active()&&!!item.card
  }
  function form(){
   if(!current()||!visit.card||!visit.open)fail('ATLAS_DENIED')
   const item=visit
   const check=()=>{if(visit!==item||!current())stale()}
   item.editor??=item.open({signal:item.signal,active:item.valid,committed(){
    counts.commits++
    if(visit!==item||!item.valid())counts.late++
    changed(item.owner,item)
   }})
   async function save(intentRef,name){
    check()
    let result
    try{result=await item.editor.apply(intentRef,name)}
    catch(error){
     if(visit!==item||!current())stale()
     if(error?.code==='SAVE_CONFLICT')counts.conflicts++
     if(['SAVE_CONFLICT','ATLAS_HISTORY_CHANGED','ATLAS_DENIED'].includes(error?.code))item.stop()
     throw error
    }
    check()
    if(!result.replayed)item.stop()
    return result
   }
   // The first successful save releases this visit. Double-clicks must
   // receive the same outcome even when cleanup runs before their callbacks.
   return Object.freeze({async save(intentRef,name){
    check()
    if(item.saving){
     if(item.saving.intentRef!==intentRef||item.saving.name!==name)fail('ATLAS_FORM_BUSY')
     return structuredClone(await item.saving.result)
    }
    item.saving={intentRef,name,result:save(intentRef,name)}
    try{return await item.saving.result}
    finally{item.saving=null}
   }})
  }
  // Search only what this window has received. No history, raw catalog,
  // hidden keys or reverse links enter the search result.
  const matches=query=>!!(current()&&visit.card&&typeof query==='string'&&query.trim()&&
   (visit.matches?.(query)||Object.values(visit.card).some(value=>value.includes(query))))
  const report=()=>({...counts,active:!!visit,closed})
  return Object.freeze({show,clear,form,matches,report,close(){closed=true;clear()}})
 }
 return Object.freeze({window,changed,report:()=>({windows:live.size})})
}
