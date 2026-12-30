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
