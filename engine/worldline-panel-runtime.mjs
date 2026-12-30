import {clone,fail} from './common.mjs';
import {worldlinePanelRead} from './worldline-matrix.mjs';
import {worldlineFieldOnlyRenderer} from './worldline-renderers.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
// Only the snapshot's top-level workspace revision is bookkeeping. Field order
// is visible in the built-in renderers. Unknown shapes must still be delivered.
function sameProjection(a,b,depth=0){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||depth>32)return false;
 if(Array.isArray(a)){
  if(!Array.isArray(b)||a.length!==b.length)return false;
 }else if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return false;
 const keys=value=>depth?Object.keys(value):Object.keys(value).filter(k=>k!=='version');
 const left=keys(a),right=keys(b);
 return left.length===right.length&&left.every((k,i)=>k===right[i]&&sameProjection(a[k],b[k],depth+1));
}
export function createWorldlinePanelRuntime({root,workspace,readFields,renderers,resolveAsset=async()=>null,onAction=async()=>({ok:false}),frontendLoader=null}={}){
 check(root&&workspace&&renderers,'WORLDLINE_PANEL_RUNTIME','面板运行时缺少组合根');
 let destroyed=false,generation=0,current=null,dataVersion=0;
 async function snapshot(view,reader=readFields){
  const epoch=view.epoch;
  let guard;
  const state=await workspace.panelSnapshot(view.panelId,{readFields:async target=>{
   const result=await worldlinePanelRead(target,reader);
   guard=result.guard;
   return result.values;
  }});
  return {state,guard,epoch};
 }
 function affected(delta){
  const view=current;
  if(!view)return false;
  if(!view.mounted)return true;
  if(!view.fieldOnly||!view.guard)return true;
  try{return view.guard(delta);}catch{return true;}
 }
 const alive=view=>current===view&&!destroyed&&!view.controller.signal.aborted;
 function clear(){
  const view=current;current=null;
  root.replaceChildren();
  if(!view)return;
  view.reading=false;view.wake?.();
  for(const unsubscribe of view.disposers)unsubscribe();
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
 function publish(view,result,ifChanged){
  // Rebinding to equal data changes the next invalidation even without a draw.
  if(result.epoch===view.epoch)view.guard=result.guard;
  const next=result.state;
  if(ifChanged&&!view.external&&sameProjection(view.state,next))return false;
  view.state={...next,version:++dataVersion};
  for(const row of [...view.listeners]){
   if(!view.listeners.has(row))continue;
   try{row.listener(clone(view.state),{reason:'table-data'});}catch{}
  }
  return true;
 }
 function consume(view){
  const next=view.staged;view.staged=null;
  if(next?.error)throw next.error;
  if(next)publish(view,next.result,next.ifChanged);
 }
 async function open(panelId){
  check(!destroyed,'WORLDLINE_PANEL_DISPOSED','面板运行时已释放');
  generation++;
  const prior=clear();
  const view={panelId,controller:new AbortController(),listeners:new Set(),update:0,mounted:false,epoch:0,disposers:[]};
  current=view;
  try{
   // A hot replacement can change the meaning of the same role or form ID.
   const changed=()=>{view.epoch++;view.guard=null;};
   for(const registry of [workspace.registries.panels,workspace.registries.characters,workspace.registries.forms]){
    if(registry?.subscribe)view.disposers.push(registry.subscribe(changed));
   }
   if(prior)await prior;
   if(!alive(view))return {status:'stale'};
   // Wait for the newest accepted snapshot, not a superseded read that
   // might never finish. Opening errors are delivered by consume().
   if(!view.update)void update().catch(()=>{});
   while(view.reading)await new Promise(resolve=>view.wake=resolve);
   if(!alive(view))return {status:'stale'};
   consume(view);
   if(!view.state){await clear();return {status:'stale'};}
   const panel=workspace.registries.panels.get(panelId);
   let renderer=renderers.get(panel.renderer);
   if(!renderer&&panel.frontend){
    check(typeof frontendLoader==='function','WORLDLINE_FRONTEND_PERMISSION','自定义前端需要明确授权加载器');
    // External renderers may additionally observe resources outside the projection.
    view.external=true;
    renderer=await frontendLoader(panel);
    while(view.reading)await new Promise(resolve=>view.wake=resolve);
    if(!alive(view))return {status:'stale'};
    consume(view);
    check(renderer?.mount,'WORLDLINE_FRONTEND_MOUNT','自定义前端缺少 mount');
   }
   check(renderer?.mount,'WORLDLINE_PANEL_RENDERER','面板渲染器未登记');
   view.fieldOnly=!panel.frontend&&view.disposers.length===3&&worldlineFieldOnlyRenderer(renderer);
   // Keep the element connected for native frontends. Publish a staged
   // update only after mount has had a chance to register its listeners.
   view.element=root.ownerDocument.createElement('div');view.element.style.display='none';root.append(view.element);
   const dispose=await renderer.mount(contextFor(view,panel));
   if(!alive(view)){if(typeof dispose==='function')await dispose();return {status:'stale'};}
   if(typeof dispose==='function')view.dispose=dispose;
   while(view.reading)await new Promise(resolve=>view.wake=resolve);
   if(!alive(view))return {status:'stale'};
   view.mounted=true;
   consume(view);
   if(!alive(view))return {status:'stale'};
   view.element.style.display='contents';
   return {status:'mounted',panelId,version:view.state.version};
  }catch(error){
   if(!alive(view))return {status:'stale'};
   await clear();throw error;
  }
 }
 async function update({readFields:reader,ifChanged=false,current:isCurrent=()=>true}={}){
  const view=current;
  if(!view||!alive(view)||!isCurrent())return false;
  const request=++view.update;
  const valid=()=>alive(view)&&request===view.update&&isCurrent();
  // Pending, failed and superseded reads cannot attest a clean view.
  view.guard=null;
  if(!view.mounted)view.reading=true;
  try{
   const result=await snapshot(view,reader);
   if(!valid())return false;
   if(view.mounted)return publish(view,result,ifChanged);
   view.staged={result,ifChanged};
   return true;
  }catch(error){
   if(!valid())return false;
   if(!view.mounted)view.staged={error};
   throw error;
  }finally{
   if(request===view.update){
    view.reading=false;view.wake?.();view.wake=null;
   }
  }
 }
 function close(){if(destroyed)return;generation++;return clear();}
 return {open,update,affected,close,report:()=>({mounted:current?.mounted?current.panelId:null,opening:current&&!current.mounted?current.panelId:null,generation,subscriptions:current?.listeners.size??0,destroyed}),
  async dispose(){if(destroyed)return;destroyed=true;generation++;await clear();}};
}
