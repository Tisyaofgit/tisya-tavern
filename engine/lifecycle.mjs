// Finish candidate ownership before unrelated communication persistence yields.
// The native swipe promise may resolve before its async end listeners do.
export async function finishMatrixGeneration({host,revision,communication,onError}){
    const accepted=host.accepted();
    if(!accepted)revision.stopped();
    const delegated=revision.ended(accepted?'matrix':false);
    const settlement=delegated?host.defer():host.event(accepted?'GENERATION_ENDED':'GENERATION_STOPPED');
    communication.ended(accepted);
    await Promise.all([settlement,communication.finishNative(accepted).catch(onError)]);
}

// Per-workspace, disposable compiled definitions. Preparation must be read-only.
// Publish a complete candidate only if the owner and the old generation still
// match. No callbacks or awaits between the last check and publication.
export function createDefinitionSlot(current){
    let active=null, generation=0, closed=false;
    function check(expected){
        if(closed||current()!==true||expected!==generation)
            throw Object.assign(Error('Definition view changed'),{code:'DEFINITION_STALE'});
    }
    function capture(){
        check(generation);
        const version=generation;
        return {generation:version,active,check:()=>check(version)};
    }
    async function replace(expected,prepare){
        check(expected);
        const candidate=await prepare(active);
        if(!candidate)throw Object.assign(Error('Empty definition'),{code:'DEFINITION_EMPTY'});
        check(expected);
        active=candidate;
        return ++generation;
    }
    function close(){closed=true;active=null;}
    return Object.freeze({capture,replace,close});
}

// BASE owns the visit, not its data. Store only completion of the registered
// restorers, never a Matrix snapshot. A fresh visit cannot join a former job.
export function createWorkspaceDispatcher({capture,onError=()=>{},
    schedule=fn=>typeof requestAnimationFrame==='function'?requestAnimationFrame(fn):setTimeout(fn,0),
    cancel=id=>typeof cancelAnimationFrame==='function'?cancelAnimationFrame(id):clearTimeout(id)}){
    const loaders=new Map(),ready=new Map(),renders=new Map(),failures=new Set();
    let frame=null,visit=0;
    const counts={writes:0,contextReads:0,contextShared:0,contexts:0,contextJoined:0,contextChecks:0,restored:0,joined:0,reused:0,failed:0,stale:0,reads:0,shared:0,frames:0,draws:0,merged:0};
    const settlements=new Map();
    for(const kind of ['reply','review']){
        settlements.set(kind,new Map());
        counts[kind+'Runs']=counts[kind+'Joined']=counts[kind+'Failed']=0;
    }
    function register(name,load){
        if(loaders.has(name)||typeof load!=='function')throw Object.assign(Error('Invalid workspace registration'),{code:'WORKSPACE_REGISTRATION'});
        loaders.set(name,load);
    }
    function restore(name,{force=false}={}){
        const load=loaders.get(name);
        if(!load)throw Object.assign(Error('Unknown workspace job'),{code:'WORKSPACE_REGISTRATION'});
        const old=ready.get(name);
        if(old?.current()&&(!force||!old.done)){
            if(old.done)counts.reused++;else counts.joined++;
            return old.job;
        }
        const live=capture(),ticket={done:false};
        const current=()=>ready.get(name)===ticket&&live();
        ticket.current=current;
        ready.set(name,ticket);
        ticket.job=Promise.resolve().then(async()=>{
            if(current())await load(current);
            if(!current()){counts.stale++;return false;}
            failures.delete(name);counts.restored++;
            ticket.done=true;
            return true;
        }).catch(error=>{
            if(!current()){counts.stale++;return false;}
            ready.delete(name);
            failures.add(name);counts.failed++;
            throw error;
        });
        return ticket.job;
    }
    // A loader lends a verified snapshot for synchronous selectors. Join
    // only requests made in the same microtask and never retain their values.
    function reader(load){
        let batch=null;
        return function select(project){
            if(!batch?.current()){
                const live=capture(),stamp=visit;
                const group=batch={selectors:[],current:()=>stamp===visit&&live()};
                group.job=Promise.resolve().then(()=>{
                    if(batch===group)batch=null;
                    if(!group.current())return null;
                    counts.reads++;
                    return load(snapshot=>!group.current()?null:group.selectors.map(fn=>{
                        try{return {value:fn(snapshot)};}
                        catch(error){return {error};}
                    }));
                });
            }else counts.shared++;
            const group=batch,position=group.selectors.push(project)-1;
            return group.job.then(results=>{
                if(!group.current())throw Object.assign(Error('Workspace changed'),{code:'CHAT_CHANGED'});
                if(results==null)return null;
                const entry=results[position];
                if(Object.hasOwn(entry,'error'))throw entry.error;
                return entry.value;
            });
        };
    }
    // Only drawing can be superseded. A running draw does not race its
    // replacement. The latest invalidation runs once after the old one exits.
    function requestFrame(){
        if(frame)return;
        const ticket=frame={};
        ticket.id=schedule(()=>{
            if(ticket!==frame)return;
            frame=null;
            counts.frames++;
            for(const [key,row] of [...renders]){
                if(row.running||!row.next)continue;
                const task=row.next;
                row.next=null;
                row.running=true;row.drawing=task;
                const current=()=>renders.get(key)===row&&!row.next&&task.live();
                const finish=()=>{
                    if(renders.get(key)!==row)return;
                    row.running=false;row.drawing=null;
                    if(row.next)requestFrame();else renders.delete(key);
                };
                try{
                    if(!current()){finish();continue;}
                    counts.draws++;
                    const result=task.draw(current,task.delta);
                    if(result?.then)Promise.resolve(result).catch(error=>{if(current())onError(error);}).finally(finish);
                    else finish();
                }catch(error){finish();onError(error);}
            }
        });
    }
    function render(key,draw,delta=null){
        let row=renders.get(key);
        if(!row){row={};renders.set(key,row);}
        if(row.next)counts.merged++;
        // A replacement must cover the changes of a superseded async draw.
        const prior=row.next??row.drawing;
        const task=row.next={draw,live:capture(),delta:prior?mergeWorkspaceChanges(prior.delta,delta):delta};
        if(!row.running)requestFrame();
        return ()=>{
            if(row.next!==task)return;
            row.next=null;
            if(!row.running&&renders.get(key)===row)renders.delete(key);
        };
    }
    // Writes carry their own ownership guards. Keep the queue across a visit
    // change so a later read cannot overtake an already-started transaction.
    let barrier=Promise.resolve(),writing=0,candidate=null;
    function enqueue(operation){
        writing++;counts.writes++;
        const job=barrier.then(operation);
        const finish=()=>{writing--;};
        barrier=job.then(finish,finish);
        return job;
    }
    // Native completion and duplicate clicks can arrive during the same
    // write. Share the entire operation, including follow-up work outside
    // the write lock. Never memoize the payload, receipt or failure.
    function settle(kind,key,run){
        const jobs=settlements.get(kind);
        if(!jobs)throw Object.assign(Error('Unknown settlement'),{code:'WORKSPACE_REGISTRATION'});
        const old=jobs.get(key);
        if(old?.current()){counts[kind+'Joined']++;return old.job;}
        const row={current:capture()};
        let start;
        row.job=new Promise(resolve=>{start=resolve;})
            .catch(error=>{counts[kind+'Failed']++;throw error;})
            .finally(()=>{if(jobs.get(key)===row)jobs.delete(key);});
        jobs.set(key,row);
        counts[kind+'Runs']++;
        // Claim the native generation synchronously, before a stop event.
        start((async()=>run())());
        return row.job;
    }
    // Only the next read-only projection may be retained. A send takes it
    // once, never waits for speculative work or accepts a late completion.
    function cancelPreparation(){
        if(candidate)clearTimeout(candidate.timer);
        candidate=null;
    }
    function preassemble(delay,build,failed){
        cancelPreparation();
        const row=candidate={},live=capture();
        const current=()=>candidate===row&&live();
        row.timer=setTimeout(async()=>{
            if(!current())return;
            try{
                const value=await build(current);
                if(current())row.value=value;
            }catch(error){if(current()){candidate=null;failed(error);}}
        },delay);
        row.timer.unref?.();
        row.current=current;
    }
    function takePreparation(){
        const value=candidate?.current()?candidate.value:null;
        cancelPreparation();
        return value;
    }
    // Pure source reads may be shared for this generation. Scans and
    // deliveries join only concurrent callbacks and always recheck on retry.
    function openContext(owns){
        const live=capture(),stamp=visit,requests=new WeakMap(),tasks=new Map();
        const current=()=>stamp===visit&&live()&&owns();
        function check(){
            if(!current())throw Object.assign(Error('发送所属工作区已变化'),{code:'PREPARATION_STALE'});
        }
        function share(key,compute,retain){
            check();
            if(tasks.has(key)){counts.contextShared++;return tasks.get(key);}
            counts.contextReads++;
            const job=Promise.resolve().then(()=>{check();return compute();})
                .then(result=>{check();return result;})
                .catch(error=>{tasks.delete(key);throw error;})
                .finally(()=>{if(!retain)tasks.delete(key);});
            tasks.set(key,job);
            return job;
        }
        function dispatch(payload,send){
            check();
            const pending=requests.get(payload);
            if(pending){counts.contextJoined++;return pending;}
            counts.contextChecks++;
            const job=Promise.resolve().then(()=>{check();return send();})
                .finally(()=>requests.delete(payload));
            requests.set(payload,job);
            return job;
        }
        counts.contexts++;
        return Object.freeze({current,dispatch,join:(key,fn)=>share(key,fn,false),once:(key,fn)=>share(key,fn,true)});
    }
    function clear(){
        visit++;cancelPreparation();
        for(const jobs of settlements.values())jobs.clear();
        ready.clear();renders.clear();failures.clear();
        if(frame){cancel(frame.id);frame=null;}
    }
    function report(){
        const pending=[...ready.values()].filter(row=>!row.done).length;
        return {...counts,writing,pending,queued:renders.size,visits:visit,blocked:failures.size};
    }
    return Object.freeze({register,restore,reader,render,openContext,enqueue,settle,barrier:()=>barrier,writing:()=>writing,
        preassemble,takePreparation,cancelPreparation,clear,report});
}

// Only coordinates travel between consumers. Unknown history, missing CAS
// proof, a gap or a replacement at the same revision requires a fresh view.
export function mergeWorkspaceChanges(first,last){
    if(!first?.complete||!last?.complete||first.revision!==last.baseRevision)return null;
    const union=(a,b,field)=>{
        const rows=new Map();
        for(const item of [...a,...b]){
            const key=JSON.stringify([item.tableId,item.recordId,field?item.field:null]);
            if(!field||!rows.get(key)?.relation)rows.set(key,item);
        }
        return Object.freeze([...rows.values()]);
    };
    return Object.freeze({complete:true,baseRevision:first.baseRevision,revision:last.revision,
        fields:union(first.fields,last.fields,true),records:union(first.records,last.records,false)});
}

// A bounded, disposable chain lets independent projections catch up without
// consuming one another's changes. No record values, prompts or patches.
export function createWorkspaceChanges(){
    const chain=[],marks=new WeakMap();
    let weight=0,history=null,epoch=0;
    const counts={commits:0,partial:0,fields:0,relations:0,records:0,incremental:0,rebuilt:0,pruned:0};
    function reset(){
        chain.length=weight=0;history=null;epoch++;
    }
    function identity(evidence){
        if(history!==evidence){reset();history=evidence;}
        return epoch;
    }
    function mark(snapshot,head,evidence){
        if(head?.token&&head.revision===snapshot.revision&&evidence!=null)
            marks.set(snapshot,{token:head.token,revision:head.revision,epoch:identity(evidence)});
    }
    function append(raw,prior,token,evidence){
        counts.commits++;
        const last=chain.at(-1);
        if(!raw?.complete||!prior?.token||!token||token===prior.token||evidence==null){
            counts.partial++;reset();return null;
        }
        if(last&&last.token!==prior.token)reset();
        identity(evidence);
        const delta=Object.freeze({...raw,baseRevision:prior.revision,revision:prior.revision+1});
        const size=delta.fields.length+delta.records.length;
        counts.fields+=delta.fields.length;
        counts.records+=delta.records.length;
        for(const row of delta.fields)if(row.relation)counts.relations++;
        chain.push({delta,size,token,from:prior.token});weight+=size;
        while(chain.length>32||weight>8192){weight-=chain.shift().size;counts.pruned++;}
        return delta;
    }
    function since(previous,snapshot){
        const end=marks.get(snapshot);
        if(previous&&end&&previous.epoch===end.epoch&&end.epoch===epoch){
            if(previous.token===end.token&&previous.revision===end.revision)
                return Object.freeze({complete:true,baseRevision:end.revision,revision:end.revision,
                    fields:Object.freeze([]),records:Object.freeze([])});
            let cursor=previous,merged;
            for(const step of chain){
                if(step.from!==cursor.token||step.delta.baseRevision!==cursor.revision)continue;
                merged=merged?mergeWorkspaceChanges(merged,step.delta):step.delta;
                cursor={token:step.token,revision:step.delta.revision};
                if(cursor.token===end.token&&cursor.revision===end.revision){
                    counts.incremental++;return merged;
                }
            }
        }
        counts.rebuilt++;return null;
    }
    return Object.freeze({reset,mark,append,since,cursor:snapshot=>marks.get(snapshot),report:()=>({...counts,retained:chain.length})});
}

// Window signals are hints, not evidence. Recheck local storage before
// acting. Never put chat keys, revisions or database values on the wire.
export function watchWorkspaceChanges(win,check,onError=()=>{}){
    let channel,closed=false,pending=false,again=false;
    async function wake(){
        if(closed||win.document?.hidden)return;
        if(pending){again=true;return;}
        pending=true;
        try{
            do{again=false;await check();}while(again&&!closed);
        }catch(error){if(!closed)onError(error);}
        finally{pending=false;}
    }
    try{
        if(win.BroadcastChannel){
            channel=new win.BroadcastChannel('tisya.matrix.committed');
            channel.onmessage=event=>{if(event.data===1)void wake();};
        }
    }catch{channel=null;}
    win.addEventListener('focus',wake);
    const back=event=>{if(event.persisted)void wake();};
    win.addEventListener('pageshow',back);
    win.document?.addEventListener('visibilitychange',wake);
    return {
        signal(){if(!closed)try{channel?.postMessage(1);}catch{/* focus rechecks */}},
        dispose(){
            closed=true;
            win.removeEventListener('focus',wake);
            win.removeEventListener('pageshow',back);
            win.document?.removeEventListener('visibilitychange',wake);
            channel?.close();
        }
    };
}
