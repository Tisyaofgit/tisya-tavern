import {clone,fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export function createWorldlinePanelRuntime({root,workspace,readFields,renderers,resolveAsset=async()=>null,onAction=async()=>({ok:false}),frontendLoader=null}={}){
 check(root&&workspace&&renderers,'WORLDLINE_PANEL_RUNTIME','面板运行时缺少组合根');
 let destroyed=false,generation=0,current=null,dataVersion=0;
 const snapshot=panelId=>workspace.panelSnapshot(panelId,{readFields});
 const alive=view=>current===view&&!destroyed&&!view.controller.signal.aborted;
 function clear(){
  const view=current;current=null;
  root.replaceChildren();
  if(!view)return;
  view.listeners.clear();view.controller.abort();
  return view.dispose?.();
 }
 function contextFor(view,panel){
  const guard=()=>check(alive(view),'WORLDLINE_PANEL_STALE','面板实例已失效');
  const run=async callback=>{guard();const result=await callback();guard();return result;};
  return {root:view.element,signal:view.controller.signal,declaration:clone(panel),
   getState(){guard();return clone(view.state);},
   subscribe(listener){guard();const row={listener};view.listeners.add(row);return ()=>view.listeners.delete(row);},
   actions:{resolveAsset:reference=>run(()=>resolveAsset(reference)),
    perform:(action,payload)=>run(()=>onAction(action,payload,clone(view.state)))}
  };
 }
 async function open(panelId){
  check(!destroyed,'WORLDLINE_PANEL_DISPOSED','面板运行时已释放');
  const number=++generation;
  const prior=clear();
  if(prior)await prior;
  if(number!==generation||destroyed)return {status:'stale'};
  const view={panelId,controller:new AbortController(),listeners:new Set(),update:0,mounted:false};
  current=view;
  try{
   const initial=await snapshot(panelId);
   if(!alive(view))return {status:'stale'};
   view.state={...initial,version:++dataVersion};
   const panel=workspace.registries.panels.get(panelId);
   let renderer=renderers.get(panel.renderer);
   if(!renderer&&panel.frontend){
    check(typeof frontendLoader==='function','WORLDLINE_FRONTEND_PERMISSION','自定义前端需要明确授权加载器');
    renderer=await frontendLoader(panel);
    if(!alive(view))return {status:'stale'};
    check(renderer?.mount,'WORLDLINE_FRONTEND_MOUNT','自定义前端缺少 mount');
   }
   check(renderer?.mount,'WORLDLINE_PANEL_RENDERER','面板渲染器未登记');
   // Detaching the per-view root prevents a pending renderer from repainting its successor.
   view.element=root.ownerDocument.createElement('div');view.element.style.display='contents';root.append(view.element);
   const dispose=await renderer.mount(contextFor(view,panel));
   if(!alive(view)){if(typeof dispose==='function')await dispose();return {status:'stale'};}
   if(typeof dispose==='function')view.dispose=dispose;
   view.mounted=true;
   return {status:'mounted',panelId,version:view.state.version};
  }catch(error){
   if(!alive(view))return {status:'stale'};
   await clear();throw error;
  }
 }
 async function update(){
  const view=current;
  if(!view?.mounted||!alive(view))return false;
  const request=++view.update,next=await snapshot(view.panelId);
  if(!alive(view)||request!==view.update)return false;
  view.state={...next,version:++dataVersion};
  for(const row of [...view.listeners]){
   if(!view.listeners.has(row))continue;
   try{row.listener(clone(view.state),{reason:'table-data'});}catch{}
  }
  return true;
 }
 function close(){if(destroyed)return;generation++;return clear();}
 return {open,update,close,report:()=>({mounted:current?.mounted?current.panelId:null,generation,subscriptions:current?.listeners.size??0,destroyed}),
  async dispose(){if(destroyed)return;destroyed=true;generation++;await clear();}};
}
