// Numeric age is a projection of the full dossier. The authored age_raw field
// remains the source; its M_QUANTITIES child owns the exact numeric value.
export function characterAge(state,values){
 const direct=values?.age;if(direct!==''&&direct!==undefined&&direct!==null&&Number.isFinite(Number(direct)))return Number(direct);
 const ref=values?.age_raw;if(typeof ref!=='string'||!ref)return null;
 const row=state?.tables?.M_QUANTITIES?.[ref]?.values,value=row?.value;
 return value!==''&&value!==undefined&&value!==null&&Number.isFinite(Number(value))?Number(value):null;
}
