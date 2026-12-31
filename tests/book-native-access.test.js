import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {commandOptions,createNativeBookAccess} from '../engine/record-commands.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {assertNativeWrites,planTableWrite,tablePage} from '../engine/worldbook-tables.mjs';

const gauge='T_DYN_GLOBAL_GAUGES',place='T_STATIC_PLACES',rumor='T_DYN_RUMORS';
const fields=(...keys)=>keys.map(key=>({key}));
const record=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known'])),formulas:{}});
function fixture(){
    const schema=Object.fromEntries([gauge,place,rumor].map(id=>[id,structuredClone(catalog.tables.find(t=>t.id===id))]));
    const tables={
        [gauge]:{one:record({name:'水位',value:0,minimum:-4,maximum:6})},
        [place]:{one:record({name:'旧码头',openness:'室外'})},
        [rumor]:{one:record({content:'凌晨有船靠岸',confirmation_status:'未证实'})},
        M_ACCESS_RULES:{}
    };
    const snapshot={state:{schema,tables},journal:{scope:{branch_ref:'here'}}};
    function rule(field,permission='read',extras={}){
        tables.M_ACCESS_RULES[Object.keys(tables.M_ACCESS_RULES).length]=record({
            owner_table:gauge,owner_row_uuid:'one',owner_field:field,
            permission,decision:'deny',audience_kind:'public',value_state:'known',...extras
        });
    }
    return {schema,tables,snapshot,rule,open:()=>createNativeBookAccess(snapshot)};
}
const denied=fn=>assert.throws(fn,{code:'BOOK_ACCESS',details:{}});
const trap=(obj,key)=>Object.defineProperty(obj,key,{get(){assert.fail('private or unrelated value read');}});

test('native views use real catalog types, project only requested values, and permit first edits without granting automation',()=>{
    const {snapshot,tables,open}=fixture();
    const row=tables[gauge].one;
    row.states.maximum='unknown';
    trap(row.values,'maximum');
    trap(row.values,'minimum');
    trap(tables[gauge],'two');
    const access=open();
    assert.deepEqual(access.row(gauge,'one',fields('value','maximum','resource_source')),{values:{value:0},readOnly:[]});
    access.assertWrite(gauge,'one',['value','maximum','resource_source']);
    assert.equal(access.row(gauge,'new',fields('name')),null);
    access.assertWrite(gauge,'new',['name','maximum']);
    assert.equal(Object.hasOwn(tables[gauge],'new'),false);
    assert.deepEqual(access.row(place,'one',fields('openness')),{values:{openness:'室外'},readOnly:[]});
    access.assertWrite(place,'one',['name','openness']);
    assert.deepEqual(commandOptions(snapshot,place,'one'),[]);
    const columns=fields('confirmation_status','content');
    assert.deepEqual(access.row(rumor,'one',columns),{values:tables[rumor].one.values,readOnly:[]});
    access.assertWrite(rumor,'one',['confirmation_status']);
    assert(!commandOptions(snapshot,rumor,'one').some(x=>x.key==='confirmation_status'));
});

test('read denials hide values, write restrictions preserve readable zero and cover empty and new cells',()=>{
    const {tables,rule,open}=fixture();
    rule('minimum');
    rule('maximum','write_candidate',{decision:'allow'});
    rule('value','commit');
    rule('resource_source');
    rule('value','commit',{owner_row_uuid:'new'});
    rule('minimum','read',{owner_row_uuid:'new'});
    trap(tables[gauge].one.values,'minimum');
    const access=open();
    const readOnly=['minimum','maximum','value','resource_source'];
    assert.deepEqual(access.row(gauge,'one',fields(...readOnly)),{values:{maximum:6,value:0},readOnly});
    for(const key of readOnly)denied(()=>access.assertWrite(gauge,'one',['name',key]));
    for(const key of ['value','minimum'])denied(()=>access.assertWrite(gauge,'new',[key]));
    access.assertWrite(gauge,'new',['maximum']);
    access.assertWrite(gauge,'one',['name']);
});

test('locked, private, deleted and foreign rows cannot be enumerated, edited or recreated through a native view',()=>{
    for(const block of [
        f=>f.rule('name'),
        f=>f.rule(''),
        f=>f.tables[gauge].one.values.lock_level='D',
        f=>f.tables[gauge].one.values.scope_branch_id='elsewhere',
        f=>f.tables[gauge].one.values.deleted=true,
        f=>f.tables.X_RECORD_META={m:record({table_id:gauge,record_id:'one',record_status:'废弃'})},
        f=>f.schema[gauge].program_owned=true,
        f=>f.schema[gauge].phone_internal=true,
        f=>f.schema[gauge].prompt_omit=true
    ]){
        const f=fixture();
        block(f);
        trap(f.tables[gauge].one.values,'value');
        const access=f.open();
        assert.equal(access.row(gauge,'one',fields('value')),null);
        denied(()=>access.assertWrite(gauge,'one',['value']));
    }
    const {rule,open}=fixture();
    rule('','commit',{owner_row_uuid:'new'});
    rule('name','read',{owner_row_uuid:'hidden'});
    for(const id of ['new','hidden'])denied(()=>open().assertWrite(gauge,id,['value']));
});

test('derived or unregistered fields cannot be exposed by substituting a book description',()=>{
    const {schema,tables,open}=fixture();
    const row=tables[gauge].one;
    row.formulas.value='2+2';
    row.states.minimum='derived';
    schema[gauge].fields.find(f=>f.key==='maximum').program_owned=true;
    row.metadata={name:{read_only:true}};
    for(const key of ['value','minimum','maximum'])trap(row.values,key);
    const access=open(),keys=['value','minimum','maximum','unit','gauge_id','row_uuid','unexpected','name'];
    const fake=keys.map(key=>({key,type:'TEXT',read_only:false}));
    assert.deepEqual(access.row(gauge,'one',fake),{values:{name:'水位'},readOnly:keys});
    for(const key of keys)denied(()=>access.assertWrite(gauge,'one',[key]));
    denied(()=>access.assertWrite(rumor,'new',['origin_ref']));
    denied(()=>access.assertWrite(place,'one',['legacy_f0343']));
    for(const id of ['__proto__','constructor'])denied(()=>access.assertWrite(gauge,id,['name']));
});

test('a conditional commit grant cannot override a denial, and republishing a snapshot rebuilds the guard',()=>{
    const {rule,open}=fixture();
    rule('value','commit',{decision:'allow'});
    open().assertWrite(gauge,'one',['value']);
    rule('value','commit',{condition_ref:'pending',decision:'allow'});
    const access=open();
    assert.deepEqual(access.row(gauge,'one',fields('value')),{values:{value:0},readOnly:['value']});
    denied(()=>access.assertWrite(gauge,'one',['value']));
});

test('a known value remains visible when the sheet cannot be changed, but a lock or formula also suppresses it',()=>{
    const {schema,tables,open}=fixture();
    schema[gauge].editable=false;
    const access=open();
    assert.deepEqual(access.row(gauge,'one',fields('value')),{values:{value:0},readOnly:['value']});
    denied(()=>access.assertWrite(gauge,'one',['value']));
    denied(()=>access.assertWrite(gauge,'new',['value']));
    delete schema[gauge].editable;
    trap(tables[gauge].one.values,'value');
    const field=schema[gauge].fields.find(f=>f.key==='value');
    for(const key of ['lock_level','formula','derivation_ref','alias_of','prompt_omit']){
        field[key]='protected';
        const locked=open();
        assert.deepEqual(locked.row(gauge,'one',fields('value')),{values:{},readOnly:['value']});
        denied(()=>locked.assertWrite(gauge,'new',['value']));
        delete field[key];
    }
});

test('existing colon IDs and optional blank text survive the native page, guarded write and next edit',()=>{
    const {snapshot}=fixture(),engine=new Runtime(snapshot.state);
    snapshot.state=engine.data;
    const id='port:west:07',key='visual_atmosphere';
    engine.newRecord(place,{name:'西渡口'},id);
    const selected=engine.data.schema[place].fields.filter(f=>f.key===key);
    const tables=new Map([[place,{id:place,native:true,fields:selected}]]);
    const page=()=>tablePage(snapshot,{tables},'stamp',place,{recordId:id}).rows[0];
    assert.deepEqual(page(),{recordId:id,values:{},readOnly:[]});
    for(const value of ['', '   ',null,'一块灰白色的潮渍']){
        const change={tableId:place,recordId:id,values:{[key]:value}};
        const batch=planTableWrite({tables},[change],snapshot);
        assert.deepEqual(batch.schema,[]);
        assertNativeWrites(snapshot,tables,batch.changes);
        engine.set([place,id,key,[]],batch.changes[0].values[key]);
        assert.deepEqual(page(),{recordId:id,values:value===null?{}:{[key]:value},readOnly:[]});
    }
    assert.equal(engine.rows(place)[id].values.name,'西渡口');
    assert.equal(engine.rows(place)[id].values.place_id,id);
});

test('native paging counts only readable records and never reads cells beyond the window',()=>{
    const {tables,snapshot,schema,rule}=fixture();
    const active=new Map([[gauge,{id:gauge,native:true,fields:schema[gauge].fields.filter(f=>['name','value'].includes(f.key))}]]);
    tables[gauge].two=record({name:'未选',value:12});
    tables[gauge].three=record({name:'不公开',value:9});
    trap(tables[gauge].two.values,'value');
    rule('','read',{owner_row_uuid:'three'});
    const page=tablePage(snapshot,{tables:active},'v',gauge,{limit:1});
    assert.equal(page.total,2);
    assert.deepEqual(page.rows.map(row=>row.recordId),['one']);
    const direct=key=>tablePage(snapshot,{tables:active},'v',gauge,{recordId:key});
    assert.equal(direct('three').total,0);
    assert.equal(direct('missing:record').total,0);
    assert.deepEqual(direct('one').rows,page.rows);
    delete tables[gauge].two;
    assert.equal(tablePage(snapshot,{tables:active},'v',gauge,{query:'不公开'}).total,0);
});
