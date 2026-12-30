// Replay the same controlled Matrix commits with BASE readers and dispatch.
// The two panel queries subscribe only to changes to their respective fields.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {provide} from '../base/base.mjs'
import {verifyPersistence} from '../delta/persist.mjs'
import {bindDisplay} from './refresh.mjs'

let display
const log=await verifyPersistence(resolve(process.argv[2]),({workspace,fields,present})=>{
 display=bindDisplay({
  workspace,owners:['SHEETS','RULE'],allow:(owner,id,p)=>p===(owner==='SHEETS'?'show-age':'show-adult'),
  assemble(d){
   return {units:[],panels:fields.map(field=>({
    unit:provide({
     id:'display.'+field+'.read',owner:field==='age'?'SHEETS':'RULE',scope:'window',
     kind:'query',version:1,inputs:[],returns:['revision','values'],reads:[field],writes:[],
     permissions:['show-'+field],receipt:'none',onDisable:'release',checks:['changed-only']
    },()=>d.read([field])),
    present:row=>present(field,row)
   }))}
  }
 })
 return display.refresh
})
assert.deepEqual(display.report(),{rounds:2,displayed:3,unavailable:0,waiting:0})
console.log(JSON.stringify({...log,display:display.report()}))
