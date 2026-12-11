export const PHYSIOLOGY_GATES=Object.freeze({
 excretion:'physiology.excretion',
 intimacy:'physiology.intimacy',
 refractory:'physiology.refractory',
 cycle:'physiology.cycle',
 breeding:'physiology.breeding'
});

export const PHYSIOLOGY_SETTINGS=Object.freeze([
 [PHYSIOLOGY_GATES.excretion,'排泄需求'],
 [PHYSIOLOGY_GATES.intimacy,'亲密生理'],
 [PHYSIOLOGY_GATES.refractory,'不应期'],
 [PHYSIOLOGY_GATES.cycle,'生理周期'],
 [PHYSIOLOGY_GATES.breeding,'繁育经营']
]);

const reserved=new Set(PHYSIOLOGY_SETTINGS.map(([key])=>key));
export const isPhysiologyGate=key=>reserved.has(key);

export function worldPhysiologyGates(state){
 const row=state?.tables?.T_PREF_WORLDLINE?.['worldline:current'];
 if(!['known','derived'].includes(row?.states?.feature_gates))return {};
 const value=row.values.feature_gates;
 if(value&&typeof value==='object'&&!Array.isArray(value))return value;
 if(typeof value==='string'){
  try{const gates=JSON.parse(value);if(gates&&typeof gates==='object'&&!Array.isArray(gates))return gates;}catch{/* Unknown settings are disabled. */}
 }
 return {};
}

export function physiologyGateEnabled(gates,key){
 return gates?.[key]===true&&(key!==PHYSIOLOGY_GATES.refractory||gates[PHYSIOLOGY_GATES.intimacy]===true);
}

const excretionSlots=new Set([
 'needs.toilet','desires.求安.light.toilet','physiology.bladder','physiology.bowel','physiology.excretion'
]);

export function physiologySlotEnabled(gates,slot){
 if(typeof slot!=='string')return true;
 if(excretionSlots.has(slot)||slot.startsWith('physiology.excretion.'))return physiologyGateEnabled(gates,PHYSIOLOGY_GATES.excretion);
 if(slot==='physiology.intimacy.refractory'||slot==='physiology.refractory'||slot.startsWith('physiology.refractory.'))return physiologyGateEnabled(gates,PHYSIOLOGY_GATES.refractory);
 if(slot.startsWith('physiology.intimacy.'))return physiologyGateEnabled(gates,PHYSIOLOGY_GATES.intimacy);
 if(slot.startsWith('physiology.cycle.'))return physiologyGateEnabled(gates,PHYSIOLOGY_GATES.cycle);
 if(slot.startsWith('physiology.breeding.'))return physiologyGateEnabled(gates,PHYSIOLOGY_GATES.breeding);
 return true;
}
