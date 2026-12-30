// Two phone projections of one synthetic pair. No Matrix commit, no host.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
if (!process.argv[2]) throw Error('Pass the local product checkout as argv[2]')
const code=name=>import(pathToFileURL(resolve(process.argv[2],'engine',name+'.mjs')).href)
const {phoneProfileFromForms}=await code('phone-form-profile')
const {projectDirectory}=await code('phone-directory')
const {characterOriginValues}=await code('character-identity')
const {projectDatabaseIdentity}=await code('identity')
const {stableId}=await code('common')
const row=values=>({values,states:{}})
const state={tables:{
 T_STATIC_WORLDS:{w:row({name:'world'})},
 T_SYS_ENTITIES:{a:row({kind:'character',origin_record_ref:'fromA'}),b:row({kind:'character',origin_record_ref:'fromB'})},
 T_CHAR_DOSSIER:{A:row({name:'Alice'}),B:row({name:'Bob'})},
 M_FIELD_REFERENCES:{fromA:row(characterOriginValues('a','A')),fromB:row(characterOriginValues('b','B'))},
 X_SOCIAL_CONTACTS:{record:row({owner_ref:'a',personId:'b',world_ref:'w',name:'friend',note:'note'})}
}}
const profile=(dossierId)=>phoneProfileFromForms(state,{entityId:'a',worldId:'w',dossierId}).character
const projected=()=>projectDirectory({state},'test',{world:{worldId:'w'},character:{entityId:'a',dossierId:'A'}},[],'')
const contact=()=>projected().rows.find(r=>r.key===stableId(['person','B']))
assert.equal(profile().name,'Alice')
assert.equal(contact().fields.name,'Bob')
assert.equal(contact().fields.note,'note')
assert.equal(profile().contacts[0].name,'friend')
state.tables.T_CHAR_DOSSIER.A.values.name='Alice2'
state.tables.T_CHAR_DOSSIER.B.values.name='Bob2'
assert.equal(profile().name,'Alice2')
assert.equal(contact().fields.name,'Bob2')
assert.equal(profile().contacts[0].name,'friend')
// The normal story binding gate checks the pair first. The form reader
// assumes it was given a valid pair. This does not assert a host failure.
const bound=dossierId=>projectDatabaseIdentity({state},{database:true,entityId:'a',dossierId})
assert.equal(bound('A').name,'Alice2')
assert.throws(()=>bound('B'),/实体归属不一致/)
const mixed=profile('B')
assert.deepEqual([mixed.id,mixed.name],['a','Bob2'])
console.log({lifeOwnerUsesDossier:true,lifeContactUsesSocial:true,deskContactUsesDossier:true,bindingRejectsMismatch:true,uncheckedExplicitDossier:true})
