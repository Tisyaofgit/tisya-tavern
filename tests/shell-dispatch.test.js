import test from 'node:test'
import assert from 'node:assert/strict'
import {setup,waitForShell,unexpectedErrors} from './shell-fixture.js'

test('APP_READY, first chat and repeated signals restore packages once for the same opening',async()=>{
 const f=await setup({mediaStorage:true})
 try{
  const report=f.w.Tisya.matrix.dispatchReport
  assert.equal(report().restored,1)
  await f.handlers.chat()
  await f.w.__testLastChatTask
  assert.equal(report().restored,1)
  f.ctx.chatMetadata=structuredClone(f.ctx.chatMetadata)
  await f.handlers.chat()
  await f.w.__testLastChatTask
  assert.equal(report().restored,2)
  assert.equal(report().failed,0)
  assert.deepEqual(unexpectedErrors(f.errors),[])
 }finally{await f.w.happyDOM.abort()}
})

test('a repeated single-row host edit produces one draw and keeps unrelated controls intact',async()=>{
 const f=await setup({realMessages:true})
 try{
  const d=f.w.document,report=f.w.Tisya.matrix.dispatchReport
  await waitForShell(()=>!report().queued,'pending display settled')
  const box=d.createElement('textarea')
  d.body.append(box)
  box.value='keep caret'
  box.focus()
  box.setSelectionRange(1,3)
  const controls=d.querySelector('#chat .tisya-actions')
  assert.ok(controls)
  const before=report()
  for(let i=0;i<32;i++)f.handlers.updated(0)
  await waitForShell(()=>report().draws>before.draws&&!report().queued,'message redraw')
  assert.equal(report().draws-before.draws,1)
  assert.equal(d.querySelector('#chat .tisya-actions'),controls)
  assert.equal(d.activeElement,box)
  assert.deepEqual([box.selectionStart,box.selectionEnd],[1,3])
 }finally{await f.w.happyDOM.abort()}
})
