import {mountWorldExtra,readWorldExtra} from './world-extra.js';
import {journeyMailFields} from './journey-mail/fields.mjs';
import {theaterText} from './theater-view.js';
import {DEFAULT_EXTRA_PLACEMENT} from './engine/worldline-config.mjs';

// Each public field owns one subtree for the lifetime of this mounted floor.
export function mountFloorExtensions(document,{dock,rack,source,display,formatBody,phoneContextKey,onError,placement=()=>DEFAULT_EXTRA_PLACEMENT}){
 const rows=journeyMailFields(display?.extraPanels??readWorldExtra(source)).filter(row=>row.tag&&!row.nativeHosted&&(row.tag!=='theater'||row.ruleName||theaterText(document,row)));
 const make=(tag,cls)=>{const el=document.createElement(tag);el.className=cls;return el;};
 const region=make('section','tisya-scroll-region tisya-world-extension'),landing=make('div','tisya-scroll-crest'),panel=make('div','tisya-extension-fields'),floor=make('div','tisya-extension-fields');
 panel.id='tisya-floor-extension-fields';region.append(landing,panel);dock.before(floor);
 const fields=new Map();let registered=false,expanded=false;
 function toggle(value){expanded=value;rack.setExpanded('extensions',value,{animate:true});refreshVisibility();}
 function refreshVisibility(){for(const {slot,child} of fields.values())child.refresh(false,slot.parentElement===floor||expanded);}
 function refresh(){
  const prefs=placement()??DEFAULT_EXTRA_PLACEMENT;
  for(const row of rows){
   const target=Object.hasOwn(prefs,row.tag)?prefs[row.tag]:(row.tag==='phone'?'ball':null);
   let entry=fields.get(row.id);
   if(!target){if(entry){entry.child.dispose();entry.slot.remove();fields.delete(row.id);}continue;}
   const dest=target==='floor'?floor:panel;
   if(!entry){
    const slot=make('div','tisya-extension-field');slot.dataset.field=row.tag;dest.append(slot);
    const child=mountWorldExtra(document,slot,{source,structured:true,display:{extraPanels:[row]},formatBody,phoneContextKey,lazy:true,onError});
    entry={slot,child};fields.set(row.id,entry);
   }else if(entry.slot.parentElement!==dest){
    if(dest.moveBefore&&entry.slot.isConnected)dest.moveBefore(entry.slot,null);
    else {const saved=entry.child.capture();dest.append(entry.slot);entry.child.restore(saved);}
   }
  }
  if(!registered&&panel.childElementCount){
   dock.after(region);
   rack.register({id:'extensions',title:'世界扩展',cover:new URL('./assets/control-orb.svg',import.meta.url).href,region,panel,landing,onToggle:toggle});registered=true;
  }
  if(registered){rack.setAvailable('extensions',!!panel.childElementCount);rack.setExpanded('extensions',expanded&&!!panel.childElementCount);}
  else region.hidden=true;
  floor.hidden=!floor.childElementCount;
  refreshVisibility();
 }
 return {refresh,capture:()=>({expanded,fields:[...fields].map(([id,{child}])=>[id,child.capture()])}),
  restore(saved){if(!saved)return;expanded=saved.expanded===true;refresh();for(const [id,state] of saved.fields??[])fields.get(id)?.child.restore(state);},
  dispose(){for(const {child} of fields.values())child.dispose();fields.clear();floor.remove();region.remove();},floor,get region(){return registered?region:null;}};
}
