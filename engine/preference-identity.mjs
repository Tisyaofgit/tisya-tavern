import catalog from './preference-options.json' with {type:'json'};

export const PREFERENCE_GROUPS=catalog.groups;
export const USER_PREFERENCE_GROUP={id:'USER',label:'用户偏好',section:'用户偏好',slot:'tisya_contractor_wish',multiple:false,options:[]};
export const preferenceGroup=id=>id==='USER'?USER_PREFERENCE_GROUP:PREFERENCE_GROUPS.find(group=>group.id===id);
export function preferenceTextKey(group,selection,encoded=false){return group+':'+(encoded?selection:JSON.stringify(selection??null));}

// Early UI revisions could leave a one-item array on a single-choice group.
// Normalize only that unambiguous shape; empty and multi-item arrays remain
// invalid instead of silently turning a former multi-choice into a guess.
export function normalizeSinglePreferenceChoiceArrays(value){
 if(!value||typeof value!=='object')return {value,changed:0};
 let next=value,changed=0;
 for(const group of PREFERENCE_GROUPS){
  const current=value.choices?.[group.id];
  if(group.multiple||!Array.isArray(current)||current.length!==1||typeof current[0]!=='string')continue;
  if(next===value)next={...value,choices:{...value.choices}};
  next.choices[group.id]=current[0];changed++;
 }
 return {value:next,changed};
}
