// Internal proposal on one pinned Matrix snapshot. The trade coordinator
// authorizes the action and proves the order's held or refundable amount.
import {product} from '../rebirth/product.mjs'
import {workspaceFacts} from '../cargo/inventory.mjs'

const {assetBalanceTarget}=await product('engine/asset-accounts.mjs')
const B='T_DYN_CURRENCY_BALANCES', E='T_SYS_ENTITIES', I='T_STATIC_ITEMS_SKILLS'
function check(ok,code='TRADE_ACCOUNT'){
  if(!ok)throw Object.assign(Error(code),{code})
}
function money(value){
  check(Number.isSafeInteger(value)&&value>=0,'TRADE_AMOUNT')
  return value
}

export function freezeFunds({balance,frozen_deposit},amount,tender){
  check(money(amount)>0&&money(tender)>=amount&&tender<=balance,'TRADE_TENDER')
  return {balance:balance-amount,frozen_deposit:money(frozen_deposit+amount)}
}

export function funds({state,buyer,seller,currency,buyerAccount,sellerAccount},action,view=workspaceFacts(state)){
  const {type,amount,tender}=action??{}
  check(['reserve','pay','release','refund'].includes(type)&&money(amount)>0,'TRADE_AMOUNT')
  const keys=type==='reserve'?['type','amount','tender']:['type','amount']
  check(Object.getPrototypeOf(action)===Object.prototype &&
    Object.keys(action).length===keys.length && keys.every(k=>Object.hasOwn(action,k)),'TRADE_ACTION')
  check(buyer!==seller && buyerAccount!==sellerAccount)
  check(view.state===state)
  const {record,read}=view
  check(record(I,currency))

  function account(owner,accountId){
    const row=record(B,accountId), entity=record(E,owner)
    check(row && entity?.states.kind==='known' && !Object.hasOwn(entity.formulas??{},'kind') &&
      read(E,owner,'kind')==='character')
    function cell(key){
      const field=state.schema[B].fields.find(f=>f.key===key)
      check(field&&!field.formula&&!field.read_only&&row.states[key]==='known'&&
        !Object.hasOwn(row.formulas??{},key))
      return read(B,accountId,key)
    }
    check(cell('owner_ref')===owner && cell('currency_ref')===currency)
    const balance=money(cell('balance')), frozen=money(cell('frozen_deposit'))
    // Keep unrelated or invisible accounts outside the native selector.
    const engine={data:state,rows:()=>({[accountId]:row})}
    const [tableId,recordId]=assetBalanceTarget(engine,{owner,currency,accountId})
    return {balance,frozen,patch:values=>({tableId,recordId,values})}
  }
  const from=account(buyer,buyerAccount)
  // A release touches the buyer alone. A missing till cannot keep that
  // buyer locked after an authorized cancellation or expiry.
  const to=type==='release'?null:account(seller,sellerAccount)
  if(type==='reserve'){
    const values=freezeFunds({balance:from.balance,frozen_deposit:from.frozen},amount,tender)
    return {changes:[from.patch(values)],change:tender-amount}
  }
  if(type==='refund'){
    check(amount<=to.balance,'TRADE_REFUND')
    return {changes:[from.patch({balance:money(from.balance+amount)}),
      to.patch({balance:to.balance-amount})],change:0}
  }
  check(amount<=from.frozen,'TRADE_DEPOSIT')
  const frozen_deposit=from.frozen-amount
  const changes=type==='pay'
    ? [from.patch({frozen_deposit}),to.patch({balance:money(to.balance+amount)})]
    : [from.patch({balance:money(from.balance+amount),frozen_deposit})]
  return {changes,change:0}
}
