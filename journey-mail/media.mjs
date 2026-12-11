import {selectBoundMedia} from '../media-contract.js';

export function mailArtwork(media,contextKey,{senderId,itemRef}){
 if(!contextKey||media?.contextKey!==contextKey||!(senderId||itemRef))return '';
 const matches=media.targets.filter(t=>itemRef?
  t.table==='T_STATIC_ITEMS_SKILLS'&&t.origin_record_id===itemRef:t.entity===senderId);
 if(matches.length!==1)return '';
 const {entity,life_stage:lifeStage,age}=matches[0];
 if(!entity)return '';
 for(const use of itemRef?['portrait','avatar']:['avatar','portrait']){
  const row=selectBoundMedia(media,{entity,lifeStage,age,use});
  if(row)return row.url||media.resolve?.(row.asset_locator)||'';
 }
 return '';
}
