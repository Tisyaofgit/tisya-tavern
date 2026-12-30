import {provide} from './base.mjs'
import {bindFields} from './fields.mjs'

// Each provider is bound by the host to ONE approved vocabulary, object
// type, purpose and subject. Neither namespace nor owner paths are user input.
export function termQuery({owner,id,terms,grant,load}){
 const query=bindFields({
  resolve:name=>terms.resolve(name).id,grant,load,
  schema:{label:v=>typeof v==='string'&&!!v.trim()}
 })
 return provide({owner,id,version:1,kind:'query',scope:'story',inputs:['terms'],
  returns:['revision','items','positions'],permissions:['term-label'],reads:['registered-terms'],
  writes:[],receipt:'none',checks:['authorized-term'],onDisable:'release'},
 async({input,guard})=>{
  try{return await query({refs:input.terms,fields:['label']},guard)}
  catch(error){
   if(error?.code==='BASE_STALE')throw error
   throw Object.assign(Error('TERM_UNAVAILABLE'),{code:'TERM_UNAVAILABLE'})
  }
 })
}
