// The only personal aliases here are the dossier's own typed list. A
// nickname in prose, an instance label or a third party's name is not one.
import {compileTerms} from '../base/terms.mjs'
import {selectPerson,containsLockedName} from './origins.mjs'

const D='T_CHAR_DOSSIER',L='M_LIST_VALUES'
const known=(row,key)=>['known','derived'].includes(row.states?.[key])?row.values[key]:undefined
function aliases(state,api,audience,id,meta){
 const scope={...state.runtime.scope,audience},row=state.tables[D][id]
 const field=state.schema[D].fields.find(f=>f.key==='aliases')
 const value=known(row,'aliases')
 if(!value||field?.ref!==L||!api.matrixFieldVisible(field,row,scope,D,state,id))return []
 const allowed=new Set()
 for(const key of [value].flat()){
  if(typeof key!=='string'||!Object.hasOwn(state.tables[L]??{},key))continue
  const child=state.tables[L][key]
  if(known(child,'owner_table')!==D||known(child,'owner_row_uuid')!==id||known(child,'owner_field')!=='aliases'||
     known(child,'item_type')!=='text'||!['known','AUTO'].includes(known(child,'value_state'))||
     known(child,'row_uuid')!==key)continue
  const text=known(child,'text_value')
  if(typeof text!=='string'||!text.trim()||audience==='reader'&&containsLockedName(row,text))continue
  if(!api.matrixRecordVisible(state,L,key,scope,meta))continue
  const spec=state.schema[L]?.fields.find(f=>f.key==='text_value')
  if(spec&&api.matrixFieldVisible(spec,child,scope,L,state,key))allowed.add(text)
 }
 return [...allowed]
}

export function personNames({state,api,audience,entities,current}){
 const meta=api.matrixRecordIndex(state),entries=[],approved=new Map()
 const uniqueMetadata=meta.size===Object.keys(state.tables.X_RECORD_META??{}).length
 for(const id of new Set(uniqueMetadata?entities:[])){
  const choice=selectPerson(state,api,audience,id,meta)
  if(!choice)continue
  const {card,destination}=choice
  entries.push({id,label:card.name,aliases:aliases(state,api,audience,destination,meta)})
  approved.set(id,choice)
 }
 const terms=compileTerms({mode:'object',entries,current,normalize:api.normalizeIdentityName})
 return {terms,person:id=>current()?approved.get(id):undefined}
}
