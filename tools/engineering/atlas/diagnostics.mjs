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

function windowBlock(view){
 try{
  const raw=view.report(),report={}
  for(const k of ['opened','cleared','unavailable','shown','conflicts','commits','late','renderErrors']){
   if(!Number.isSafeInteger(raw[k])||raw[k]<0)throw Error()
   report[k]=raw[k]
  }
  report.active=raw.active===true
  report.closed=raw.closed===true
  return {status:report.renderErrors?'error':report.opened?'available':'empty',report}
 }catch{return {status:'unavailable',report:null}}
}

function termBlock(terms){
 try{
  const raw=terms.report(),report={}
  for(const k of ['entries','terms','duplicates','ambiguous','queries','misses']){
   if(!Number.isSafeInteger(raw?.[k])||raw[k]<0)throw Error()
   report[k]=raw[k]
  }
  return {status:report.entries?'available':'empty',report}
 }catch{return {status:'unavailable',report:null}}
}

function checkBlock(probe,prefix){
 try{
  const raw=probe.report()
  if(!raw)return {status:'unavailable',report:null}
  const {checks,errors}=raw
  if(![checks,errors].every(n=>Number.isSafeInteger(n)&&n>=0)||errors>checks)throw Error()
  const code=prefix+(errors?'_ERROR':checks?'_CHECKED':'_EMPTY')
  return {status:errors?'error':checks?'available':'empty',report:{code,checks,errors}}
 }catch{return {status:'error',report:{code:prefix+'_ERROR'}}}
}

export function diagnosticReader({safeDataInspection,obtain,current,options,api,view,terms,address,names,identities,adoptions,rebirth,parts,custody,cargo,trade,duration}){
 const unavailable=()=>({atlas:{status:'unavailable',report:null}})
 return async()=>{
  if(!current())return unavailable()
  const snapshot=await obtain()
  if(!current())return unavailable()
  const atlas=atlasDiagnostic(snapshot,options,api)
  const data={...safeDataInspection({}),atlas}
  if(view)data.atlasWindow=windowBlock(view)
  if(terms)data.terms=termBlock(terms)
  if(address)data.address=checkBlock(address,'ADDRESS')
  if(names)data.names=checkBlock(names,'WORLD_NAMES')
  if(identities)data.identities=checkBlock(identities,'STABLE_IDENTITY')
  if(adoptions)data.adoptions=checkBlock(adoptions,'PERSON_ADOPTION')
  if(rebirth)data.rebirth=checkBlock(rebirth,'RETURN')
  if(parts)data.parts=checkBlock(parts,'PERSON_PARTS')
  if(custody)data.custody=checkBlock(custody,'CUSTODY')
  if(cargo)data.cargo=checkBlock(cargo,'CARGO')
  if(trade)data.trade=checkBlock(trade,'TRADE')
  if(duration)data.duration=checkBlock(duration,'DURATION')
  return current()?data:unavailable()
 }
}
