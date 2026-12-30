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
    const counts={restored:0,joined:0,reused:0,failed:0,stale:0,reads:0,shared:0,frames:0,draws:0,merged:0};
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
                row.running=true;
                const current=()=>renders.get(key)===row&&!row.next&&task.live();
                const finish=()=>{
                    if(renders.get(key)!==row)return;
                    row.running=false;
                    if(row.next)requestFrame();else renders.delete(key);
                };
                try{
                    if(!current()){finish();continue;}
                    counts.draws++;
                    const result=task.draw(current);
                    if(result?.then)Promise.resolve(result).catch(error=>{if(current())onError(error);}).finally(finish);
                    else finish();
                }catch(error){finish();onError(error);}
            }
        });
    }
    function render(key,draw){
        let row=renders.get(key);
        if(!row){row={};renders.set(key,row);}
        if(row.next)counts.merged++;
        const task=row.next={draw,live:capture()};
        if(!row.running)requestFrame();
        return ()=>{
            if(row.next!==task)return;
            row.next=null;
            if(!row.running&&renders.get(key)===row)renders.delete(key);
        };
    }
    function clear(){
        visit++;
        ready.clear();renders.clear();failures.clear();
        if(frame){cancel(frame.id);frame=null;}
    }
    function report(){
        const pending=[...ready.values()].filter(row=>!row.done).length;
        return {...counts,pending,queued:renders.size,visits:visit,blocked:failures.size};
    }
    return Object.freeze({register,restore,reader,render,clear,report});
}
