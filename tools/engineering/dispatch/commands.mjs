// Synthetic lighthouse stock, using the product's synchronous in-memory transaction.
// No persistence, UI or pure-tool registration. Only the host owns the action.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {provide} from '../base/base.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from './dispatcher.mjs'

const {Runtime}=await import(pathToFileURL(resolve(process.argv[2],'engine/runtime.mjs')))
const runtime=new Runtime()
runtime.registerTable('LAMP',[{key:'oil',type:'INTEGER'}])
runtime.newRecord('LAMP',{oil:3},'tower')
const stock='LAMP#tower.oil'
const workspace=createWorkspace({signal:new AbortController().signal,
 allowed:()=>false,load:()=>assert.fail('No display reads needed')})
let permitted=true,calls=0,debits=0
const d=createDispatcher({workspace,owners:['RULE'],slots:[],
 allow:(owner,id,p)=>permitted&&owner==='RULE'&&p==='spend-oil'})
const spend=provide({
 id:'rule.oil.spend',owner:'RULE',version:1,kind:'command',scope:'story',
 inputs:['intentRef','quantity'],returns:['receipt'],permissions:['spend-oil'],
 reads:['oil'],writes:['oil'],receipt:'oil-spent',onDisable:'release',checks:['intent-replay']
},({input:{intentRef,quantity},guard})=>{
 assert.ok(Number.isSafeInteger(quantity)&&quantity>0)
 guard()
 calls++
 const tx=runtime.transaction(intentRef,{action:'spend-oil',quantity},()=>{
  const remaining=runtime.get(stock)-quantity
  assert.ok(remaining>=0)
  runtime.set(stock,remaining)
  debits++
  return {remaining}
 })
 const original=tx.status==='REPLAY'?tx.receipt:tx
 assert.equal(original.status,'COMMITTED')
 return {receipt:{status:tx.status,revision:original.revision,remaining:original.result.remaining}}
})
await d.preview([spend]).apply()
const useOil=async(intentRef,quantity=1)=>(await d.call(spend.spec.id,{intentRef,quantity})).receipt
const [first,second]=await Promise.all([useOil('night-a'),useOil('night-b')])
assert.deepEqual(first,{status:'COMMITTED',revision:1,remaining:2})
assert.deepEqual(second,{status:'COMMITTED',revision:2,remaining:1})
// Even an exact repeat enters Runtime. It returns the older receipt, not current stock.
assert.deepEqual(await useOil('night-a'),{...first,status:'REPLAY'})
await assert.rejects(useOil('night-a',2),{code:'OPERATION_CONFLICT'})
permitted=false
await assert.rejects(useOil('night-b'),{code:'BASE_DENIED'})
await assert.rejects(useOil('night-c'),{code:'BASE_DENIED'})
assert.equal(calls,4)
assert.equal(debits,2)
assert.equal(runtime.get(stock),1)
assert.equal(runtime.data.runtime.revision,2)
assert.equal(Object.keys(runtime.data.runtime.receipts).length,2)
assert.equal(workspace.report().loads,0)
await d.dispose()
workspace.dispose()
console.log(JSON.stringify({calls,debits,replayed:1,conflicts:1,denied:2,receipts:2}))
