import test from 'node:test'
import assert from 'node:assert/strict'
import {product} from '../rebirth/product.mjs'
import {sample} from '../cargo/fixture.mjs'
import {funds} from './funds.mjs'

const {Runtime}=await product('engine/runtime.mjs')
const B='T_DYN_CURRENCY_BALANCES', I='T_STATIC_ITEMS_SKILLS'
const e=new Runtime(sample().state,{},true)
e.newRecord(I,{name:'银币'},'coin')
for(const [id,owner_ref,balance] of [['a','porter',30],['b','merchant',5],['other','porter',999]])
  e.newRecord(B,{owner_ref,currency_ref:'coin',balance,frozen_deposit:3},id)

const ctx=()=>({state:structuredClone(e.data),buyer:'porter',seller:'merchant',
  currency:'coin',buyerAccount:'a',sellerAccount:'b'})
const reserve={type:'reserve',amount:12,tender:20}
const patch=(recordId,values)=>({tableId:B,recordId,values})

test('exact patches conserve funds, keep unrelated holds and do not mutate the input',()=>{
  const x=ctx(), accounts=x.state.tables[B], before=structuredClone(accounts)
  const quote=funds(x,reserve)
  assert.deepEqual(quote,{change:8,changes:[patch('a',{balance:18,frozen_deposit:15})]})
  assert.deepEqual(accounts,before)
  Object.assign(accounts.a.values,quote.changes[0].values)
  assert.deepEqual(funds(x,{type:'release',amount:12}),
    {change:0,changes:[patch('a',{balance:30,frozen_deposit:3})]})
  assert.deepEqual(funds(x,{type:'pay',amount:12}),
    {change:0,changes:[patch('a',{frozen_deposit:3}),patch('b',{balance:17})]})
})

test('refund uses only the current seller balance and leaves both deposits untouched',()=>{
  const x=ctx(), accounts=x.state.tables[B], before=structuredClone(accounts)
  const refund=amount=>funds(x,{type:'refund',amount})
  assert.deepEqual(refund(5),{change:0,changes:[patch('a',{balance:35}),patch('b',{balance:0})]})
  assert.throws(()=>refund(6),{code:'TRADE_REFUND'})
  for(const amount of [0,-1,'1',1.5,Infinity,2**53])
    assert.throws(()=>refund(amount),{code:'TRADE_AMOUNT'})
  assert.deepEqual(accounts,before)
  accounts.a.values.balance=Number.MAX_SAFE_INTEGER
  assert.throws(()=>refund(1),{code:'TRADE_AMOUNT'})
})

test('buyer, seller, currency and both balance IDs must agree in the active branch',()=>{
  const x=ctx()
  for(const args of [{buyer:'merchant'},{sellerAccount:'a'},{buyerAccount:'b'},
    {sellerAccount:null},{buyer:'receiver'},{currency:'herb'},{buyerAccount:''}])
    assert.throws(()=>funds({...x,...args},reserve))
  for(const [table,id] of [[B,'a'],[B,'b'],[I,'coin'],['T_SYS_ENTITIES','porter']]){
    const row=x.state.tables[table][id]
    row.values.scope_branch_id='another'
    assert.throws(()=>funds(x,reserve))
    delete row.values.scope_branch_id
  }
  x.state.tables[B].b.values.currency_ref='herb'
  assert.throws(()=>funds(x,reserve))
})

test('unknown, derived, formula and malformed balances cannot participate',()=>{
  const x=ctx()
  for(const id of ['a','b'])for(const key of ['balance','frozen_deposit','owner_ref','currency_ref']){
    const row=x.state.tables[B][id]
    for(const s of ['unknown','derived']){
      row.states[key]=s
      assert.throws(()=>funds(x,reserve))
    }
    row.states[key]='known'
    row.formulas[key]='1+1'
    assert.throws(()=>funds(x,reserve))
    delete row.formulas[key]
  }
  for(const bad of [0.1,'3',null,-1,Infinity,2**53]){
    x.state.tables[B].a.values.frozen_deposit=bad
    assert.throws(()=>funds(x,reserve))
  }
})

test('reject invalid tender, insufficient deposit, overflow and unknown operations',()=>{
  const x=ctx(), {a,b}=x.state.tables[B]
  for(const fields of [{amount:0},{amount:1.1},{amount:'1'},{type:'mint'},
    {tender:11},{tender:31},{tender:undefined},{tender:12.5},{sellerAccount:'other'}])
    assert.throws(()=>funds(x,{...reserve,...fields}))
  for(const type of ['pay','release'])
    assert.throws(()=>funds(x,{type,amount:4}),{code:'TRADE_DEPOSIT'})
  assert.equal(funds(x,{...reserve,tender:12}).change,0)
  b.values.balance=Number.MAX_SAFE_INTEGER
  assert.throws(()=>funds(x,{type:'pay',amount:1}))
  a.values.balance=Number.MAX_SAFE_INTEGER
  assert.throws(()=>funds(x,{type:'release',amount:1}))
  a.values.frozen_deposit=Number.MAX_SAFE_INTEGER
  assert.throws(()=>funds(x,reserve))
})
