const invalid=code=>{throw Object.assign(Error(code),{code})}
const plain=x=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
// Canonical JSON values. Order of record properties carries no meaning.
// Callers must encode missing/unknown and units explicitly.
export function canonical(x,code,seen=new Set()){
 if(x===null||typeof x==='boolean'||typeof x==='string'||Number.isFinite(x))return x===0?0:x
 if(!(plain(x)||Array.isArray(x))||seen.has(x))invalid(code)
 seen.add(x)
 let result
 if(Array.isArray(x)){
  if(Object.keys(x).length!==x.length)invalid(code)
  result=Array.from(x,v=>canonical(v,code,seen))
 }else{
  result=Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k],code,seen)]))
 }
 seen.delete(x)
 return Object.freeze(result)
}
