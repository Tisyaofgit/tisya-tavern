import {mountWorldExtra,publicExtensionFields} from './world-extra.js';
import {extraLocation,DEFAULT_EXTRA_PLACEMENT} from './engine/worldline-config.mjs';

// Each public field owns one subtree for the lifetime of this mounted floor.
export function mountFloorExtensions(document,{dock,floorHost,rack,source,display,formatBody,phoneContextKey,onError,setExtensions,packagePanels,phoneMessage,openAudience,getAudience=()=>[],placement=()=>DEFAULT_EXTRA_PLACEMENT}){
 const rows=publicExtensionFields(source,display,document).map(({row,type})=>({...row,tag:type}));
 const make=(tag,cls)=>{const el=document.createElement(tag);el.className=cls;return el;};
 const region=make('section','tisya-scroll-region tisya-world-extension'),landing=make('div','tisya-scroll-crest'),panel=make('div','tisya-extension-fields'),floor=make('div','tisya-extension-fields');
 panel.id='tisya-floor-extension-fields';region.append(landing,panel);if(floorHost)floorHost.append(floor);else dock.before(floor);
 const fields=new Map();
 function shortcut(slot,tag){
  const button=make('button','tisya-audience-link');
  button.type='button';button.textContent=tag==='phone'?'打开手机查看消息':tag==='forum'?'论坛互动':'弹幕回看';
  button.onclick=()=>Promise.resolve().then(()=>tag==='phone'?document.defaultView.Tisya.phone.desk():openAudience(tag)).catch(onError);
  slot.append(button);
  return {capture:()=>null,restore(){},dispose(){button.onclick=null;},refresh(){}};
 }
let registered=false,expanded=false;
 function toggle(value){expanded=value;rack.setExpanded('extensions',value,{animate:true});refreshVisibility();}
 function refreshVisibility(){for(const {slot,child} of fields.values())child.refresh(false,slot.parentElement===floor||expanded);}
 // A contributed panel is live only while shown. Never mount its frontend
 // for a folded journey or duplicate a default-open panel on historical floors.
 function contributed(slot,id){
  let stop;
  const dispose=()=>{stop?.();stop=null;};
  return {capture:()=>null,restore(){},dispose,refresh(paused,visible){
   if(!visible)dispose();
   else if(!stop)stop=packagePanels.mount(slot,id);
  }};
 }
 function refresh(){
  const prefs=placement()??DEFAULT_EXTRA_PLACEMENT;
  const packages=(packagePanels?.list()??[]).map(({id,name})=>({id:'panel:'+id,tag:id,title:name,contributed:true}));
  const current=packages.length&&packagePanels.current(phoneMessage);
  const wanted=new Set();
  const links=openAudience?['forum','danmaku'].filter(tag=>getAudience().includes(tag))
   .map(tag=>({id:'audience:'+tag,tag,audience:true})):[];
  // A shortcut only. Never copy private handset fields into public extensions.
  if(setExtensions&&document.defaultView?.Tisya?.phone?.desk&&/<handset[\s/>]/iu.test(source)&&!rows.some(r=>r.tag==='phone'))
   links.push({id:'shortcut:phone',tag:'phone',audience:true});
  for(const row of [...links,...rows,...packages]){
   // Outside the live journey, only explicitly placed fields have a host.
   if(!row.audience&&!setExtensions&&!Object.hasOwn(prefs,row.tag)&&row.tag!=='phone')continue;
   const where=extraLocation(prefs,row.tag);
   // The mailbox has its own permanent entry, including on floors without mail.
   if(setExtensions&&row.mail&&where==='ball')continue;
   if(row.contributed&&where==='floor'&&!current)continue;
   const target=where;
   let entry=fields.get(row.id);
   if(!target)continue;
   wanted.add(row.id);
   const dest=target==='floor'?floor:panel;
   if(!entry){
    const slot=make('div','tisya-extension-field');slot.dataset.field=row.tag;dest.append(slot);
    if(row.contributed){const title=make('h3','tisya-extension-title');title.textContent=row.title;slot.append(title);}
    const body=row.contributed?make('div','worldline-panel-root'):slot;
    if(row.contributed)slot.append(body);
    const child=row.audience?shortcut(slot,row.tag):row.contributed?contributed(body,row.tag):mountWorldExtra(document,slot,{source,structured:true,display:{extraPanels:[row]},formatBody,phoneContextKey,lazy:true,onError});
    entry={slot,child};fields.set(row.id,entry);
   }else if(entry.slot.parentElement!==dest){
    if(dest.moveBefore&&entry.slot.isConnected&&dest.isConnected)dest.moveBefore(entry.slot,null);
    else {const saved=entry.child.capture();dest.append(entry.slot);entry.child.restore(saved);}
   }
  }
  for(const [id,entry] of fields)if(!wanted.has(id)){
   entry.child.dispose();entry.slot.remove();fields.delete(id);
  }
  if(setExtensions){
   setExtensions(panel,value=>{expanded=value;refreshVisibility();});
  }else if(!registered&&panel.childElementCount){
   dock.after(region);
   rack.register({id:'extensions',title:'世界扩展',cover:new URL('./assets/control-orb.svg',import.meta.url).href,region,panel,landing,onToggle:toggle});registered=true;
  }
  if(registered){rack.setAvailable('extensions',!!panel.childElementCount);rack.setExpanded('extensions',expanded&&!!panel.childElementCount);}
  else region.hidden=true;
  floor.hidden=!floor.childElementCount;
  refreshVisibility();
 }
 return {refresh,tags:rows.map(row=>row.tag),capture:()=>({expanded,fields:[...fields].map(([id,{child}])=>[id,child.capture()])}),
  restore(saved){if(!saved)return;expanded=!setExtensions&&saved.expanded===true;refresh();for(const [id,state] of saved.fields??[])fields.get(id)?.child.restore(state);},
  dispose(){for(const {child} of fields.values())child.dispose();fields.clear();floor.remove();region.remove();},floor,get region(){return registered?region:null;}};
}
