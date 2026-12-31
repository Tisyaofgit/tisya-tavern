import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {readerAccess} from '../engine/archive-reader.mjs';
import {checkProgram} from '../engine/record-macros.mjs';
import {bindTurnCommands,commandOptions,validateCommand,runRecordCommand} from '../engine/record-commands.mjs';
import {fixture} from './workspace-fixture.mjs';

const task={name:'推进巡查',table:'T_DYN_TASKS',recordId:'task-1',field:'progress_current',op:'add',value:'1'};
const command={name:'加点',table:'T',recordId:'a',field:'left',op:'add',value:'0.1'};
const setup=()=>fixture(e=>{
    const schema=catalog.tables.find(t=>t.id===task.table);
    e.data.schema[task.table]=structuredClone(schema);
    e.newRecord(task.table,{name:'巡查',progress_current:2},task.recordId);
    e.declareField('T',{key:'count',type:'INTEGER',minimum:0,maximum:5});
    e.set(['T','a','count',[]],2);
});
// The private host adapter supplies its authoritative snapshot to the
// command gate. Exercise the real dispatcher, validation, CAS and replay.
function bridge(host,{replay=false,before,after}={}){
    return ({verifySource,...config})=>{
        const work=host.openWork(config);
        return {
            close:work.close,
            async run(req){
                const live=await host.readDatabase();
                before?.(live);
                assert.equal(verifySource(live,{replay}),true);
                after?.();
                return work.run(req);
            }
        };
    };
}
const run=(host,snapshot,changes={},options={})=>runRecordCommand({
    command:{...command,...changes},snapshot,openWork:bridge(host,options),
    current:options.current??(()=>true),intentRef:options.intentRef??'intent-1'
});

test('the real task progress field settles once, strips values and survives a cold retry',async()=>{
    const {host,storage,owner,create}=await setup(),snapshot=await host.readDatabase();
    assert.deepEqual(commandOptions(snapshot,task.table,task.recordId).find(x=>x.key===task.field),
        {key:'progress_current',label:'当前进度',type:'NUMBER',ops:['set','add']});
    assert.deepEqual(await run(host,snapshot,task),{changed:1,replayed:false});
    const stored=await storage.get(owner);
    assert.equal(stored.state.tables.T_DYN_TASKS['task-1'].values.progress_current,3);
    assert.equal(stored.local_revision,snapshot.revision+1);
    const peer=create();
    assert.deepEqual(await run(peer,snapshot,task,{replay:true}),{changed:1,replayed:true});
    assert.deepEqual(await run(peer,await peer.readDatabase(),task,{replay:true}),{changed:1,replayed:true});
    await assert.rejects(run(peer,snapshot,{...task,value:'2'},{replay:true}),{code:'OPERATION_CONFLICT'});
    assert.deepEqual(await storage.get(owner),stored);
    assert.equal(peer.dispatchReport().work.programs,0);
});

test('numeric add, literal text, boolean set and toggle all use the existing transaction',async()=>{
    const {host}=await setup();
    const execute=async(intentRef,changes)=>run(host,await host.readDatabase(),changes,{intentRef});
    await execute('one',{field:'left',op:'set',value:'0.2'});
    await execute('two',{});
    const text='原样保留 {{加点}} 和 @ACT: 不执行';
    await execute('three',{field:'note',op:'set',value:text});
    await execute('four',{field:'pick',op:'set',value:'否'});
    await execute('five',{field:'pick',op:'toggle',value:''});
    assert.deepEqual(await execute('six',{field:'pick',op:'set',value:'true'}),{changed:0,replayed:false});
    const {left,pick,note}= (await host.readDatabase()).state.tables.T.a.values;
    assert.deepEqual({left,pick,note},{left:0.3,pick:true,note:text});
});

test('definitions are data only, require explicit operations and never infer an input from a missing value',()=>{
    const toggle={...command,op:'toggle'};
    delete toggle.value;
    assert.deepEqual(validateCommand(toggle),toggle);
    assert.ok(Object.isFrozen(validateCommand(command)));
    for(const variation of [{script:'run()'},{name:'{{call}}'},{recordId:'__proto__'},{op:'delete'},{value:2},
        {value:undefined},{op:'toggle',value:'yes'},{table:''},{field:'constructor'}]){
        assert.throws(()=>validateCommand({...command,...variation}),{code:'COMMAND_DEFINITION'});
    }
    const accessor={...command};
    Object.defineProperty(accessor,'value',{get(){assert.fail('getter must not run');}});
    assert.throws(()=>validateCommand(accessor),{code:'COMMAND_DEFINITION'});
});

test('invalid operands, fractional integers, sentinel states and range overflow leave the save untouched',async()=>{
    const {host,storage,owner}=await setup(),snapshot=await host.readDatabase(),before=await storage.stat(owner);
    for(const value of ['',' ', '1/2','0x10','NaN','-Infinity','25 kg','1e3','9007199254740993','9007199254740991.1']){
        await assert.rejects(run(host,snapshot,{value}),{code:'COMMAND_VALUE'});
    }
    for(const change of [{field:'count',value:'0.1'},{field:'count',value:'4'},{field:'pick',op:'set',value:'1'},
        {field:'count',op:'set',value:'-1'},{field:'note',op:'set',value:'?'},{field:'note',op:'set',value:'  '}]){
        await assert.rejects(run(host,snapshot,change),{code:'COMMAND_VALUE'});
    }
    await assert.rejects(run(host,snapshot,{field:'note'}),{code:'COMMAND_ACCESS'});
    assert.deepEqual(await storage.stat(owner),before);
    assert.equal(host.dispatchReport().work.programs,0);
});

test('a shared reader mask excludes hidden values, references, locks, formulas and all program tables',async()=>{
    const {host}=await setup(),snapshot=await host.readDatabase();
    const {tables,schema}=snapshot.state,row=tables.T.a;
    const options=()=>commandOptions(snapshot,'T','a',{access:readerAccess(snapshot)}).map(f=>f.key);
    row.formulas.left='2+2';
    row.states.right='derived';
    schema.T.fields.find(f=>f.key==='pick').read_only=true;
    const policies=tables.M_ACCESS_RULES={};
    policies.hidden={values:{owner_table:'T',owner_row_uuid:'a',owner_field:'note',permission:'read',audience_kind:'public',decision:'deny',value_state:'known'}};
    Object.defineProperty(row.values,'note',{get(){assert.fail('private value read');}});
    assert.deepEqual(options(),['count']);
    const count=schema.T.fields.find(f=>f.key==='count');
    for(const key of ['ref','derivation','lock_level','alias_of','program_owned']){
        count[key]='locked';
        assert.deepEqual(options(),[]);
        delete count[key];
    }
    policies.hiddenWrite={values:{...policies.hidden.values,owner_field:'count',permission:'commit'}};
    assert.deepEqual(options(),[]);
    const grant=policies.hiddenWrite.values;
    grant.decision='allow';
    assert.deepEqual(options(),['count']);
    grant.condition_ref='pending';
    assert.deepEqual(options(),[]);
    delete grant.condition_ref;
    grant.permission='write_candidate';
    assert.deepEqual(options(),[]);
    grant.permission='commit';
    grant.scope_branch_id='other';
    assert.deepEqual(options(),[]);
    delete policies.hiddenWrite;
    schema.T.program_owned=true;
    assert.deepEqual(options(),[]);
    delete schema.T.program_owned;
    for(const table of ['T_STATIC_PLACES','T_TYPE_CREATURES','X_SHOP_ORDERS']){
        schema[table]={...schema.T,id:table,partition:'EXT'};
        tables[table]=tables.T;
        assert.deepEqual(commandOptions(snapshot,table,'a'),[]);
    }
    row.values.lock_level='D';
    assert.deepEqual(options(),[]);
});

test('command choices share the same clue disclosure boundary as explicit record macros',()=>{
    const table='T_DYN_CLUES';
    const values={visibility:'全体公开',stage:'未揭示',name:'脚印',shown_content:'鞋上的沙',revealed_content:'藏身处'};
    const fields=Object.keys(values).map(key=>({key,type:'TEXT'}));
    const states=Object.fromEntries(fields.map(f=>[f.key,'known']));
    const row={values,states};
    const snapshot={state:{schema:{[table]:{id:table,fields}},tables:{[table]:{a:row}}}};
    const options=()=>commandOptions(snapshot,table,'a').map(f=>f.key);
    assert.deepEqual(options(),['name','shown_content']);
    values.stage='已兑现';
    assert.deepEqual(options(),['name','shown_content','revealed_content']);
    values.visibility='仅读者可见';
    assert.deepEqual(options(),[]);
});

test('recheck live identity, access, prior value and field contract even when the revision matches',async()=>{
    const {host,storage,owner}=await setup(),snapshot=await host.readDatabase(),initial=await storage.stat(owner);
    for(const before of [
        x=>x.contextKey+='-other',x=>x.revision++,x=>x.state.runtime.scope.subject_ref='other',
        x=>x.state.runtime.scope.audience='author',x=>x.state.runtime.scope.branch_ref='new',
        x=>x.state.tables.T.a.values.left++,x=>x.state.schema.T.fields.find(f=>f.key==='left').minimum=1,
        x=>x.state.tables.T.a.formulas.left='other',x=>x.state.tables.T.a.states.left='unknown',
        x=>x.state.tables.T.a.values.lock_level='D'
    ])await assert.rejects(run(host,snapshot,{}, {before}),e=>['COMMAND_ACCESS','COMMAND_STALE'].includes(e.code));
    await assert.rejects(run(host,snapshot,{}, {replay:true,before:x=>x.state.tables.T.a.values.lock_level='D'}),{code:'COMMAND_ACCESS'});
    await assert.rejects(run(host,snapshot,{}, {current:()=>false}),{code:'COMMAND_STALE'});
    let active=true;
    await assert.rejects(run(host,snapshot,{}, {current:()=>active,after:()=>{active=false;}}),{code:'WORK_STALE'});
    const mutable={...command};
    const after=()=>{mutable.value='10';Object.freeze(mutable);};
    await assert.rejects(runRecordCommand({command:mutable,snapshot,intentRef:'amended',current:()=>true,
        openWork:bridge(host,{after})}),{code:'WORK_STALE'});
    await assert.rejects(runRecordCommand({command,snapshot,intentRef:'unstamped',current:()=>true,openWork:host.openWork}),{code:'COMMAND_STALE'});
    assert.deepEqual(await storage.stat(owner),initial);
    assert.equal(host.dispatchReport().work.programs,0);
});

test('state bindings reuse the authoritative typed command cell and never guess a third value',async()=>{
    const {host}=await setup(),snapshot=await host.readDatabase();
    const t={activate:'启动',deactivate:'结束'};
    const bind=(field,from,to)=>bindTurnCommands(snapshot,[{...command,name:t.activate,field,op:'set',value:from},
        {...command,name:t.deactivate,field,op:'set',value:to}]);
    for(const [field,from,to,value,expected] of [['note','initial','finished','initial',true],
        ['note','1','01','initial',null],['pick','否','是',true,false],['left','10.00','0',10,true]]){
        const {activeState,keys}=bind(field,from,to);
        assert.equal(keys.length,1);
        assert.equal(activeState(t,{[keys[0]]:value}),expected);
        assert.throws(()=>activeState(t,{[keys[0]]:'stale'}),{code:'COMMAND_STALE'});
    }
    for(const [key,a,b] of [['pick','是','TRUE'],['left','10','10.0']]){
        const {activeState}=bind(key,a,b);
        assert.throws(()=>activeState(t,{}),{code:'MACRO_STATE'});
    }
    assert.equal(bind('missing','是','否').activeState(t,{}),null);
});

const dynamic=(name,valueMacro,field='left',op='add')=>({name,valueMacro,table:'T',recordId:'a',field,op});
test('a command references exactly one numeric source and state markers remain fixed',()=>{
    const c=dynamic('增补','计数');
    assert.deepEqual(validateCommand(c),c);
    for(const change of [{value:'1'},{value:''},{op:'toggle'},{valueMacro:1},{valueMacro:'constructor'},
        {valueMacro:''},{valueMacro:'{{计数}}'},{valueMacro:'计数.点数'},{valueMacro:'计数 + 1'}])
        assert.throws(()=>validateCommand({...c,...change}),{code:'COMMAND_DEFINITION'});
    const source={name:'计数',mode:'value',table:'T',subject:'record',recordId:'a',field:'count'};
    const program={commands:[c],templates:[],macros:[source]};
    assert.deepEqual(checkProgram(program).commands,[c]);
    for(const macros of [[],[{...source,mode:'expression',format:'正文'}],[{...source,mode:'form',format:'正文'}],
        [{name:'计数',mode:'value',table:'T_CHAR_DOSSIER',subject:'focus',field:'age'}]])
        assert.throws(()=>checkProgram({...program,macros}),{code:'COMMAND_SOURCE'});
    const clock={id:'units',name:'节拍',source:'macro',ref:'计数',parts:[{label:'上',size:'1'},{label:'下',size:'2'}]};
    const count={name:'节次',mode:'calendar',field:'units',output:'total'};
    const timed={...program,macros:[source,count],calendarFields:[clock],commands:[{...c,valueMacro:'节次'}]};
    assert.equal(checkProgram(timed).commands[0].valueMacro,'节次');
    assert.throws(()=>checkProgram({...timed,macros:[source,{...count,output:'label'}]}),{code:'COMMAND_SOURCE'});
    const start={...c,op:'set'},stop={...command,name:'停止',op:'set',value:'0'};
    const rule={id:'go',name:'开始',when:{all:[{macro:'计数',compare:'gt',value:'0'}]}};
    const trigger={name:'累积',enabled:false,mode:'state',ruleRef:'go',clock:'macro',clockMacro:'计数',
        budget:'5',activate:start.name,deactivate:stop.name};
    assert.throws(()=>checkProgram({...program,commands:[start,stop],rules:[rule],triggers:[trigger]}),{code:'MACRO_STATE'});
});

test('a selected command never coerces a missing, nonnumeric or out of range macro, and reads one pre-effect frame',async()=>{
    const {host}=await setup(),snapshot=await host.readDatabase(),stats={};
    const batch=bindTurnCommands(snapshot,[dynamic('增补','余额'),dynamic('同步','余额','right','set'),
        dynamic('计算','次数','count'),dynamic('未选','不可用')],{stats});
    const live=Object.fromEntries(Object.entries(batch.bindings).map(([k,b])=>[k,snapshot.state.tables.T.a.values[b.field]]));
    const apply=(names,source,repeats)=>batch.apply(names,live,repeats,{},new Map(source));
    for(const bad of [null,undefined,NaN,Infinity,true,'3','',{},[]])
        assert.throws(()=>apply(['增补'],[['余额',bad]]),{code:'COMMAND_SOURCE'});
    for(const bad of [0.5,-3,4,Number.MAX_SAFE_INTEGER+1])
        assert.throws(()=>apply(['计算'],[['次数',bad]]),{code:'COMMAND_VALUE'});
    assert.throws(()=>apply(['计算'],[['次数',1]],new Map([['计算',2]])),{code:'COMMAND_ACCESS'});
    assert.throws(()=>bindTurnCommands(snapshot,[dynamic('写','余额','note','set')]),{code:'COMMAND_SOURCE'});
    const fields=changes=>Object.fromEntries(Object.entries(changes).map(([alias,v])=>[batch.bindings[alias].field,v]));
    assert.deepEqual(fields(apply(['增补','增补','同步','计算'],[['余额',10],['次数',-1]])),{left:20,right:10,count:1});
    assert.deepEqual(fields(apply(['增补'],[['余额',0]])),{left:10});
    assert.deepEqual(await host.readDatabase(),snapshot);
});
