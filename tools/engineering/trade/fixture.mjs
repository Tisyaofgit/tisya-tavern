import {sample as stock} from '../cargo/fixture.mjs'
import {product} from '../rebirth/product.mjs'
const {Runtime}=await product('engine/runtime.mjs')
export const B='T_DYN_CURRENCY_BALANCES', P='T_DYN_PACTS'
const seed=stock(), e=new Runtime(seed.state,{},true)
e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'渡钱'},'coin')
for(const [id,owner_ref,balance] of [['buyer','receiver',200],['other','porter',200],['till','merchant',0]])
  e.newRecord(B,{owner_ref,currency_ref:'coin',balance,frozen_deposit:0},id)

export function sample(){
  const terms={label:'甲',seller:'merchant',buyer:'receiver',currency:'coin',
    buyerAccount:'buyer',sellerAccount:'till',stock:'root',item:'herb',unit:'g',
    quantity:8,size:100,price:10,until:80}
  const quotes=new Map([
    ['A',terms],
    ['B',{...terms,label:'乙',buyer:'porter',buyerAccount:'other',quantity:5}],
    ['C',{...terms,label:'丙',quantity:4}]
  ])
  const actions=new Map()
  function attest(id,type,extra={},order='A'){
    actions.set(id,{id,order,type,...extra})
  }
  attest('book','reserve',{tender:100})
  attest('rival','reserve',{tender:50},'B')
  attest('last','reserve',{tender:40},'C')
  attest('first','accept',{quantity:3})
  attest('finish','accept',{quantity:5})
  attest('all','accept',{quantity:8})
  attest('rest','accept',{quantity:4},'C')
  attest('decline','reject')
  attest('timeout','expire')
  attest('back','return',{against:'first'})
  return {...seed,state:structuredClone(e.data),quotes,actions,attest,
    quote:id=>quotes.get(id),proof:id=>actions.get(id),present:(_person,place)=>place==='quay'}
}
