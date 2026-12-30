import assert from 'node:assert/strict'
import {product} from './product.mjs'
const {Runtime} = await product('engine/runtime.mjs')
const {bindEventMemory} = await product('engine/event-memory.mjs')

// Synthetic actor evidence provided by the trusted test host. The native
// chat fixture does not create per-person observation records by itself.
export const impression = '我看见船夫把信揣进怀里。我当时以为他私吞了。'
export const counter = '我看见信角湿了，收进怀里替她挡雨。'
export function witnessBook() {
  const e = new Runtime()
  e.data.runtime.calendar = {hour:5, minute:30}
  e.data.runtime.scope = {world_ref:'river', session_ref:'old', branch_ref:'main'}
  const cases = {
    letter:{action:'record', summary:'CANARY 受托送信', views:[
      {actor:'a', kind:'participant', memory:impression},
      {actor:'b', kind:'witness', memory:counter},
      {actor:'c', kind:'present'}
    ]},
    news:{action:'learn', parent:'letter', summary:'CANARY 传闻',
      views:[{actor:'a', kind:'later', memory:'客栈里有人说他把信送到了。'}]},
    bell:{action:'record', summary:'CANARY 钟楼', views:[
      {actor:'a', kind:'witness', memory:'我听见三声钟响。'}
    ]}
  }
  const gate = {visible:true, allowed:true}
  const book = bindEventMemory(e, {id:'bank',
    authorize:({actor,action}) => {
      if (['register','record','learn'].includes(action)) return actor === 'clerk'
      if (action === 'recall') return gate.allowed
      return action === 'remember' && gate.visible
    },
    capture:({key}) => ({origin:key, ...cases[key]})
  })
  for (const key of [null, ...Object.keys(cases)]) {
    const result = book.execute('item-'+key, e.data.runtime.revision, 'clerk',
      key ? cases[key].action : 'register', key)
    assert.equal(result.status, 'COMMITTED', JSON.stringify(result.error))
  }
  return {gate, e, recall:({from},keys) => book.recall(from,keys)}
}
