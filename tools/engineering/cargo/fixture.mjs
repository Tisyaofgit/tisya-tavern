import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {product} from '../rebirth/product.mjs'

const {Runtime}=await product('engine/runtime.mjs')
const {initializeState}=await product('engine/materials.mjs')
const catalog=JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))
const H='T_DYN_HOLDINGS_INVENTORY', E='T_SYS_ENTITIES'
const scope={world_ref:'river',session_ref:'pier',branch_ref:'main',owner_ref:'editor'}
const e=new Runtime(initializeState(catalog,scope))
const add=(t,id,values)=>e.newRecord(t,values,id)

add('T_STATIC_WORLDS','river',{name:'渡口'})
for(const [id,label] of [['kg','千克'],['g','克']])
  add('M_UNITS',id,{scope_world_id:'river',label,dimension:'mass'})
add('M_UNIT_RATIOS','kg-g',{scope_world_id:'river',conversion_mode:'LINEAR_FACTOR',
  from_unit:'kg',to_unit:'g',numerator:1000,value_state:'known'})
for(const id of ['quay','market','inn'])add('T_STATIC_PLACES',id,{name:id})
for(const id of ['merchant','porter','receiver'])add(E,id,{name:id,kind:'character'})
for(const [id,name,weight] of [['herb','草药'],['case','药箱',200],['pouch','布包',50],['blade','旧剑',350]])
  add('T_STATIC_ITEMS_SKILLS',id,{name,...(weight?{weight,weight_unit:'g'}:{})})

function put(id,item,container,owner,quantity=1,unit=null,capacity=null) {
  const recordId='hold-'+id
  add(E,id,{kind:'item',name:id,...(capacity?{capacity,capacity_unit:'g'}:{})})
  const link=(field,actor)=>[add('M_LIST_VALUES',recordId+'-'+field,{
    owner_table:H,owner_row_uuid:recordId,owner_field:field,sequence:1,value_state:'known',
    item_type:'reference',target_table:E,target_row_uuid:actor
  })]
  add(H,recordId,{item_ref:item,item_instance_ref:id,instance_name:id,quantity,
    owner_ref:link('owner_ref',owner),...(unit?{unit}:{}),
    ...(container?{container_ref:container}:{holder_ref:link('holder_ref','merchant'),location_ref:'quay'})})
}
put('crate','case',null,'merchant',1,null,1800)
put('bag','pouch','crate','merchant',1,null,1400)
put('root','herb','bag','merchant',1.2,'kg')
put('sword','blade','crate','receiver')
put('reserve','herb',null,'merchant',100,'g')
put('small','case',null,'receiver',1,null,200)

export function sample(){
  return {
    state:structuredClone(e.data), owner:'chat-one',revision:1,contextKey:'current',tick:50,
    kinds:new Map([['herb','lot'],['case','box'],['pouch','box'],['blade','piece']]),
    units:['g','kg'], ratios:['kg-g'], base:'g',
    current:()=>true, authorize:()=>true
  }
}
export const split={type:'split',id:'root',cuts:[{quantity:250,unit:'g'},{quantity:0.35,unit:'kg'}]}
export const theft={type:'move',id:'crate',reason:'偷窃',to:{holder:'porter',location:'market'}}
export const handover={type:'move',id:'crate',reason:'寄存',to:{holder:'receiver',location:'inn'}}
