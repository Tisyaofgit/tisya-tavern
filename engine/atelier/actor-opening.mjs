import {looks,styleWord,propose,setField} from './design.mjs'
import {tables} from './fields.mjs'

const labels=new Map(tables[0].fields)
const title=k=>k.startsWith('look:')?looks[k.slice(5)][0]:labels.get(k)
const visualKeys=['species','build','cheeks','hat','accessory','face','trim']

// An opening is a draft for one actor. No map generator, balance reset,
// public flags, account binding or side effect on the input team.
export function openingDraft(team,index,spec,{source='',seed='',groups={},profile}){
 const prior=team[index]
 let next,skipped=[],unknown=[]
 if(profile){
  next=structuredClone(prior)
  for(const [key,value] of Object.entries(profile)){
   if(!labels.has(key)||typeof value!=='string')continue
   if(prior.locked.includes(key)){skipped.push(key);continue}
   setField(next,key,value)
  }
 }else{
  const {identity=false,look=false,nature=false}=groups
  const result=propose(spec,team,source,{identity,look,nature},seed,index)
  next=result.team[index];skipped=result.skipped;unknown=result.unknown
 }
 const changes=[]
 function note(label,before,after){
  if(before!==after)changes.push({label,before:before||'未填',after:after||'未填'})
 }
 for(const [key,label] of labels)note(label,prior.values[key],next.values[key])
 for(const key of visualKeys)note(looks[key][0],styleWord(prior.look,key),styleWord(next.look,key))
 return {next,changes,skipped:skipped.map(title).filter(Boolean),unknown}
}
