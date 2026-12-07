import {clone,fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export function createWorldlinePanelRuntime({root,workspace,readFields,renderers,resolveAsset=async()=>null,onAction=async()=>({ok:false}),frontendLoader=null}={}){
 check(root&&workspace&&renderers,'WORLDLINE_PANEL_RUNTIME','面板运行时缺少组合根');let destroyed=false,generation=0,current=null,state=null,dataVersion=0;const subscriptions=new Set();
 function notify(reason){for(const row of [...subscriptions]){if(row.version===state.version)continue;row.version=state.version;try{row.listener(clone(state),{reason});}catch{}}}
 async function snapshot(panelId){return workspace.panelSnapshot(panelId,{readFields});}
 async function open(panelId){
  check(!destroyed,'WORLDLINE_PANEL_DISPOSED','面板运行时已释放');const my=++generation;if(current){current.controller.abort();current.dispose?.();current=null;}
  root.replaceChildren();state={...await snapshot(panelId),version:++dataVersion};const panel=workspace.registries.panels.get(panelId),controller=new AbortController(),listeners=new Set();let renderer=renderers.get(panel.renderer);
  if(!renderer&&panel.frontend){check(typeof frontendLoader==='function','WORLDLINE_FRONTEND_PERMISSION','自定义前端需要明确授权加载器');renderer=await frontendLoader(panel);check(renderer?.mount,'WORLDLINE_FRONTEND_MOUNT','自定义前端缺少 mount');}
  check(renderer?.mount,'WORLDLINE_PANEL_RENDERER','面板渲染器未登记');if(my!==generation||destroyed)return {status:'stale'};
  const context={root,signal:controller.signal,declaration:clone(panel),getState:()=>clone(state),subscribe(listener){const row={listener,version:0};listeners.add(row);const unsubscribe=()=>{listeners.delete(row);subscriptions.delete(row.wrapped??row);};const wrapped={listener:(value,meta)=>{if(!controller.signal.aborted)listener(value,meta);},version:state.version};subscriptions.add(wrapped);row.wrapped=wrapped;return unsubscribe;},actions:{resolveAsset:async reference=>{check(!controller.signal.aborted,'WORLDLINE_PANEL_STALE','面板实例已失效');return resolveAsset(reference);},perform:async(action,payload)=>{check(!controller.signal.aborted,'WORLDLINE_PANEL_STALE','面板实例已失效');return onAction(action,payload,clone(state));}}};
  const dispose=await renderer.mount(context);if(my!==generation||destroyed){if(typeof dispose==='function')dispose();controller.abort();return {status:'stale'};}
  current={panelId,controller,dispose:()=>{if(typeof dispose==='function')dispose();for(const row of listeners)row.wrapped&&subscriptions.delete(row.wrapped);listeners.clear();}};return {status:'mounted',panelId,version:state.version};
 }
 async function update(){if(destroyed||!current)return false;const my=generation,next=await snapshot(current.panelId);if(destroyed||!current||my!==generation)return false;state={...next,version:++dataVersion};notify('table-data');return true;}
 function close(){if(destroyed)return;generation++;if(current){current.controller.abort();current.dispose();current=null;}root.replaceChildren();}
 return {open,update,close,report:()=>({mounted:current?.panelId??null,generation,subscriptions:subscriptions.size,destroyed}),async dispose(){if(destroyed)return;close();destroyed=true;subscriptions.clear();}};
}
