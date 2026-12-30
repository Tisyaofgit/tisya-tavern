// Data block for the product's unified safety report, in this trial only.
// Read the existing authorized snapshot. Never call preview or open storage.
import {auditAtlas} from './audit.mjs'
import {verifyOrigins} from './origins.mjs'

export function atlasDiagnostic(snapshot,options,api){
 const report=auditAtlas(snapshot,options)
 if(report.code==='ATLAS_AUDIT_UNAVAILABLE')return {status:'unavailable',report}
 let origins
 try{origins=verifyOrigins(snapshot.state,api).checked}
 catch{return {status:'error',report:{...report,code:'ATLAS_ORIGIN_INVALID'}}}
 return {status:report.different?'error':report.checked?'available':'empty',report:{...report,origins}}
}

export function diagnosticReader({safeDataInspection,obtain,current,options,api}){
 const unavailable=()=>({atlas:{status:'unavailable',report:null}})
 return async()=>{
  if(!current())return unavailable()
  const snapshot=await obtain()
  if(!current())return unavailable()
  const atlas=atlasDiagnostic(snapshot,options,api)
  return current()?{...safeDataInspection({}),atlas}:unavailable()
 }
}
