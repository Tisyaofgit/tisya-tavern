import catalog from './preference-options.json' with {type:'json'};

export const PREFERENCE_GROUPS=catalog.groups;
export const USER_PREFERENCE_GROUP={id:'USER',label:'用户偏好',section:'用户偏好',slot:'tisya_contractor_wish',multiple:false,options:[]};
export const preferenceGroup=id=>id==='USER'?USER_PREFERENCE_GROUP:PREFERENCE_GROUPS.find(group=>group.id===id);
export function preferenceTextKey(group,selection,encoded=false){return group+':'+(encoded?selection:JSON.stringify(selection??null));}
