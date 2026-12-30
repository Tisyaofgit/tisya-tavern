import {product} from '../rebirth/product.mjs'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {api as base, D, E} from '../adoption/planner-fixture.mjs'

const {Runtime} = await product('engine/runtime.mjs')
const {initializeState} = await product('engine/materials.mjs')
const {projectSharedCharacters} = await product('engine/shared-character-directory.mjs')
const {characterDossierId} = await product('engine/character-identity.mjs')
const catalog = JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))
export const api = {...base, projectSharedCharacters, characterDossierId}
const L='M_LIST_VALUES', Q='M_QUANTITIES', T='M_WORLD_TIME', U='M_UNITS', C='M_CALENDAR_RULES'
export const part = (owner_field, extra) => ({
  owner_table:D, owner_row_uuid:'person', owner_field, value_state:'known', ...extra
})
export const tongue = (sequence,text_value) => part('languages',{sequence,item_type:'text',text_value})

function prepare(world, actor) {
  const e = new Runtime(initializeState(catalog,{
    owner_ref:'host',world_ref:world,session_ref:'session-'+world,branch_ref:'main'
  }))
  const add = (table,id,v) => e.newRecord(table,v,id)
  add('T_STATIC_WORLDS',world,{name:world})
  add(U,world+'-unit',{scope_world_id:world,dimension:'length',label:actor?'厘米':'毫米'})
  add(C,world+'-cal',{world_ref:world,mode:'FIXED',year_numbering:'astronomical',
    epoch_year:1,months_per_year:12,days_per_month:30,value_state:'known'})
  add('T_STATIC_PLACES',world+'-port',{name:'渡口'})
  if (actor) {
    add(D,'person',{name:'青洲',voice:'低声',languages:['a','b'],height:'size',birth_time:'birth',
      birth_place_ref:'north-port',life_stage:'成年',true_name:'CANARY',true_name_lock:'L3'})
    for(const c of api.characterOriginChanges({dossierId:'person',entityId:'sailor',originId:'edge'}))
      add(c.tableId,c.recordId,c.values)
    e.set([E,'sailor','name',[]],'青洲','derived')
    add(L,'a',tongue(1,'北岸话'))
    add(L,'b',tongue(2,'手语'))
    add(L,'past',tongue(3,'CANARY-RETIRED'))
    add(Q,'size',part('height',{quantity_mode:'exact',value:172,unit_ref:'north-unit'}))
    add(T,'birth',part('birth_time',{calendar_ref:'north-cal',precision:'day',year:108,month:4,day:3}))
  }
  return e.data
}
const initial = {north:prepare('north',true),south:prepare('south',false)}
export function worlds() {
  const source = {owner:'first',entityId:'sailor',bundle:{state:structuredClone(initial.north),local_revision:1}}
  const target = {owner:'second',state:structuredClone(initial.south),token:'first-look',principal:'editor'}
  const bindings = new Map([['M_UNITS:north-unit',{id:'south-unit',factor:10}],
    ['M_CALENDAR_RULES:north-cal',{id:'south-cal'}],['T_STATIC_PLACES:north-port',{id:'south-port'}]])
  const ctx = {api, source, target, current:()=>true, grant:()=>true,
    resolve:(t,id)=>bindings.get(t+':'+id), fields:['languages','height','birth_time','birth_place_ref']}
  return {ctx,source,target,bindings,old:source.bundle.state.tables,local:target.state.tables}
}
