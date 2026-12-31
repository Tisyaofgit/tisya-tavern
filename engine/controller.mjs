import {sha256,sha256Async,fail,digest,digestAsync,stable} from './common.mjs';
import {projectSharedCharacters,changedSharedDossiers,refreshSharedCharacters} from './shared-character-directory.mjs';
import {openDatabase,transact as idbTransact} from './idb-framework.mjs';
/* Host adapter independent of DOM. Event payload numbers are hints, never identities. */
export const NS='tisya_engine';
export const PROMPT_KEY='tisya_engine_materials';
export function makeUid(source=globalThis.crypto){
    if(source?.randomUUID)return source.randomUUID();
    if(!source?.getRandomValues)throw Error('浏览器缺少随机标识能力，请使用现代浏览器。');
    const b=new Uint8Array(16);source.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
    const h=[...b].map(v=>v.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}

export function chatKey(ctx){
    if(!ctx.chatId)return null;
    return JSON.stringify([ctx.groupId?'group':'character',String(ctx.groupId??ctx.characterId??''),String(ctx.chatId)]);
}
export function ensureMessages(ctx,uid=makeUid){
    let changed=false;const used=new Set();
    for(const m of ctx.chat??[]){
        m.extra??={};let id=m.extra[NS]?.uid??m.swipe_info?.find(x=>x?.extra?.[NS]?.uid)?.extra?.[NS]?.uid;
        if(!id||used.has(id)){id=uid();m.extra[NS]={...(m.extra[NS]??{}),uid:id};changed=true;}
        if(m.extra[NS]?.uid!==id){m.extra[NS]={...(m.extra[NS]??{}),uid:id};changed=true;}
        for(const info of m.swipe_info??[]){if(!info)continue;info.extra??={};if(info.extra[NS]?.uid!==id){info.extra[NS]={...(info.extra[NS]??{}),uid:id};changed=true;}}
        used.add(id);
    }
    return changed;
}
export function captureMessages(ctx,{omitLastAssistant=false,excludeFrom=null}={}){
    let chat=ctx.chat??[];
    if(Number.isInteger(excludeFrom))chat=chat.slice(0,excludeFrom);
    if(omitLastAssistant&&chat.length&&!chat.at(-1).is_user&&!chat.at(-1).is_system)chat=chat.slice(0,-1);
    return chat.map(m=>{
        const info=m&&m.extra&&m.extra[NS];
        if(!info||!info.uid)fail('MESSAGE_IDENTITY_MISSING','聊天消息尚未保存稳定身份，请等待聊天载入后重试');
        if(typeof info.uid!=='string')fail('MESSAGE_IDENTITY_INVALID','聊天消息的稳定身份格式无效，原状态已保留');
        // A visible draft may replace an already accepted swipe. Until explicit
        // adoption, replay the accepted source, including after a cold reopen.
        if(!m.is_user&&!m.is_system&&info.pending_sha256&&info.pending_previous)return {...info.pending_previous,uid:info.uid};
        return {uid:info.uid,role:m.is_user?'user':m.is_system?'system':info.pending_sha256?'assistant_pending':'assistant',text:String(m.mes??'')};
    });
}
export function signature(messages){return JSON.stringify(messages);}

// All bindings using the same host settings must wait for the first
// contractor identity to be durable before publishing a discoverable save.
const ownerWrites=new WeakMap();
// Only a verified branch reservation may stage the related definition.
const forkDefinition=Symbol('forkDefinition');
export class Controller{
    // A single, short-lived handoff from initial read-back to CHAT_CHANGED.
    // The private copy is usable only under the exact same storage token.
    #opening;
    #visit=0;
    #openingEvent=null;
    #stats={joined:0,unchanged:0,stale:0};
    openingReport(){return {...this.#stats,pending:!!this.#openingEvent};}
    captureVisit(){
        const initial=this.getContext(),key=chatKey(initial),visit=this.#visit,chat=initial.chat,metadata=initial.chatMetadata,integrity=metadata?.integrity;
        return ()=>{const c=this.getContext();return this.#visit===visit&&chatKey(c)===key&&c.chat===chat&&c.chatMetadata===metadata&&metadata?.integrity===integrity;};
    }
    leaveChat(){
        this.#visit++;
        this.#openingEvent=null;
        this.generating.clear();
    }
    // A change signal may be repeated while the same opening is still in
    // flight. Share its verification, never its result across a new visit.
    async openChat(){
        const c=this.getContext(),key=chatKey(c),previous=this.#openingEvent;
        if(previous&&previous.key===key&&previous.metadata===c.chatMetadata&&previous.chat===c.chat&&previous.integrity===c.chatMetadata?.integrity){
            this.#stats.joined++;return previous.job;
        }
        const visit=++this.#visit;
        for(const k of this.generating.keys())if(k!==key)this.generating.delete(k);
        for(const id of this.materials.keys())if(id!==c.chatMetadata?.[NS]?.chat_uid){
            this.materials.delete(id);this.packets.delete(id);
        }
        const opening={key,metadata:c.chatMetadata,chat:c.chat,integrity:c.chatMetadata?.integrity};
        const current=()=>{
            const live=this.getContext();
            return visit===this.#visit&&chatKey(live)===key&&live.chatMetadata===opening.metadata&&live.chat===opening.chat&&live.chatMetadata?.integrity===opening.integrity;
        };
        this.#openingEvent=opening;
        opening.job=Promise.resolve().then(async()=>{
            if(!current())return;
            c.setExtensionPrompt?.(PROMPT_KEY,'',0,0,false,0);
            if(!this.enabled(c))return;
            const result=await this.run({opening:current});
            if(!current()){this.#stats.stale++;return;}
            if(result)await this.inject();
        });
        try{await opening.job;}finally{if(this.#openingEvent===opening)this.#openingEvent=null;}
    }
    #reopened(response,bundle){
        // The derived projection may still contain the turn report from
        // the original commit. Deliver the snapshot without dispatching it again.
        this.#stats.unchanged++;
        const out={...response,unchanged:true,bundle};
        if(response.result)out.result={...response.result,common_prefix:bundle.journal?.entries?.length??0,
            turns:[],processed:0,rewound:0,replayed_descendants:0};
        return out;
    }
    async #sameOpening(id,before,after){
        // A cached result can report a past debit; a zero-turn projection
        // can repair a baseline. Compare the actual persisted fields instead.
        if(!after||before.format!==after.format||before.local_revision!==after.local_revision||
            before.journal?.entries?.length!==after.journal?.entries?.length)return false;
        const same=key=>before[key]===after[key]||JSON.stringify(before[key])===JSON.stringify(after[key]);
        if(!same('journal')||!same('state'))return false;
        const keys=Object.keys(before);
        if(keys.length!==Object.keys(after).length||keys.some(key=>!Object.hasOwn(after,key)||
            (key!=='journal'&&key!=='state'&&!same(key))))return false;
        if(this.storage.stat){
            const original=this.headOf?.(before);
            if(!original?.token||original.owner!==id||original.revision!==before.local_revision)return false;
            const head=await this.storage.stat(id);
            if(head?.token!==original.token||head.owner!==id||head.revision!==original.revision)fail('SAVE_CONFLICT','重开期间存档已变，请重新读取。');
        }else if(JSON.stringify(await this.storage.get(id))!==JSON.stringify(before))fail('SAVE_CONFLICT','重开期间存档已变，请重新读取。');
        return true;
    }
    #takeOpening(){
        const value=this.#opening;this.#opening=null;
        if(value)clearTimeout(value.timer);
        return value;
    }
    constructor({getContext,storage,request,readForProjection=id=>storage.get(id),headOf=null,restore=null,onUpdate=()=>{},uid=makeUid,chatExists=null,prepareFork=null,verifyFork=null,onForkFailure=null,persistSettings=null,enqueueReply=run=>run()}){
        Object.assign(this,{getContext,storage,request,readForProjection,headOf,restore,onUpdate,uid,chatExists,prepareFork,verifyFork,onForkFailure,persistSettings,enqueueReply});this.owners=new Map();this.materials=new Map();this.packets=new Map();this.generating=new Map();this.bindingTasks=new Map();
    }
    settings(){const c=this.getContext();return c.extensionSettings[NS]??={mode:'macros'};}
    async ensureOwnerRef(ctx){
        const settings=this.settings(),pending=ownerWrites.get(settings);
        if(pending)return pending;
        if(typeof settings.owner_ref==='string'&&settings.owner_ref.trim())return settings.owner_ref;
        const owner='contractor:'+this.uid();
        let confirmed=false;
        settings.owner_ref=owner;
        const current=()=>this.getContext().extensionSettings?.[NS]===settings&&settings.owner_ref===owner;
        const job=Promise.resolve().then(async()=>{
            if(!current())fail('CHAT_CHANGED','存档归属已变化');
            if(this.persistSettings){
                if(await this.persistSettings()!==true)fail('SAVE_OWNER_PERSIST','宿主未确认存档归属，请重试');
                confirmed=true;
            }else ctx.saveSettingsDebounced?.();
            if(!current())fail('CHAT_CHANGED','存档归属已变化');
            return owner;
        }).catch(error=>{
            if(!confirmed&&settings.owner_ref===owner)delete settings.owner_ref;
            throw error;
        }).finally(()=>ownerWrites.delete(settings));
        ownerWrites.set(settings,job);
        return job;
    }
    enabled(ctx=this.getContext()){return Boolean(ctx.chatMetadata?.[NS]?.enabled);}
    // Opening a chat may attach an empty engine, but an existing owner whose
    // saved bundle disappeared is a storage error, never a fresh installation.
    async ensureBound(createState,{assertCurrent=()=>{},initialArchiveLink,verifyOnly=false,onlyNew=false}={}){
        const ctx=this.getContext(),key=chatKey(ctx);
        if(!key)return {status:'no-chat',key:null};
        const metadata=ctx.chatMetadata,chat=ctx.chat;
        if(!metadata||typeof metadata!=='object'||Array.isArray(metadata)||!Array.isArray(chat))fail('HOST_CHAT_STATE','宿主聊天状态尚未就绪');
        const prior=this.bindingTasks.get(key);
        const job=(prior??Promise.resolve()).catch(()=>{}).then(async()=>{
            const owner=metadata[NS],branch=owner&&(owner.owner_chat_key!==key||owner.binding_pending?.kind==='fork');
            try{return await bind.call(this);}
            catch(error){if(branch)this.onForkFailure?.();throw error;}
        }).finally(()=>{if(this.bindingTasks.get(key)===job)this.bindingTasks.delete(key);});
        this.bindingTasks.set(key,job);return job;
        async function bind(){
            let expectedMeta=metadata[NS],ownerRef,sourceHead;
            const parent=metadata.main_chat,integrity=metadata.integrity;
            const sourceRead=id=>this.storage.get(id,{onProjectionHead:head=>{sourceHead=head;}});
            const guard=()=>{assertCurrent();const live=this.getContext();if(chatKey(live)!==key||live.chatMetadata!==metadata||live.chat!==chat||ownerRef&&live.extensionSettings?.[NS]?.owner_ref!==ownerRef)fail('CHAT_CHANGED','自动接入期间已切换聊天，原操作已停止');if(metadata[NS]!==expectedMeta)fail('SAVE_CONFLICT','聊天引擎归属已被另一操作修改');};
            guard();let meta=metadata[NS],bundle,status='existing',targetIsNew=false,verifiedHead=false;
            if(onlyNew&&(meta!==undefined||chat.length))fail('CHAT_CHANGED','初始接入期间已有聊天内容或归属');
            if(meta!=null&&(typeof meta!=='object'||Array.isArray(meta)||typeof meta.chat_uid!=='string'||!meta.chat_uid||typeof meta.owner_chat_key!=='string'))fail('ENGINE_METADATA_INVALID','聊天引擎归属记录损坏，请先恢复原存档');
            // A verify-only caller may prove an existing owner but never
            // bind, fork or enable one, even for a new chat.
            if(verifyOnly&&(!meta||meta.owner_chat_key!==key||meta.enabled!==true||meta.binding_pending))
                fail('GENERATION_FINALIZING','当前会话尚未完成接入，请等待聊天打开后再发送。');
            const original=meta?digest(meta):null;
            if(meta){
                // An existing same-owner chat can prove its authoritative revision
                // from the tiny transactional workspace head. Forks, pending
                // bindings and legacy stores still read the complete bundle.
                const pendingBinding=meta.binding_pending;
                if(meta.owner_chat_key===key&&!pendingBinding&&this.storage.stat){
                    const head=await this.storage.stat(meta.chat_uid);guard();
                    if(head?.format==='tisya.workspace-head/1'&&head.owner===meta.chat_uid&&Number.isSafeInteger(head.revision)&&head.revision>=0&&typeof head.token==='string'&&head.token)verifiedHead=true;
                    else bundle=await this.storage.get(meta.chat_uid);
                }else bundle=await sourceRead(meta.chat_uid);
                guard();if(digest(metadata[NS])!==original)fail('SAVE_CONFLICT','聊天引擎归属已变化，请重新打开聊天');
            }
            const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
            const valid=value=>object(value)&&object(value.state)&&object(value.state.schema)&&object(value.state.tables);
            const pending=meta?.binding_pending;
            if(pending&&(pending.version!==1||!['initial','fork'].includes(pending.kind)))fail('ENGINE_METADATA_INVALID','未完成的自动接入记录无法识别');
            if(pending?.kind==='fork'&&(!pending.source_chat_uid||pending.source_chat_uid===meta.chat_uid||
                (pending.target_chat_key&&pending.target_chat_key!==meta.owner_chat_key)))fail('ENGINE_METADATA_INVALID','分支归属记录不一致，请核对原存档');
            if(meta&&!bundle&&!pending&&!verifiedHead)fail('ENGINE_STATE_MISSING','此聊天已有引擎绑定，但保存的状态无法读取；已停止自动接入，请恢复原存档');
            if(bundle&&!valid(bundle))fail('ENGINE_STATE_INVALID','此聊天保存的引擎状态损坏；已停止自动接入');
            if(verifyOnly)return {status,key,id:meta.chat_uid,enabled:true};
            if(pending?.kind==='fork'&&pending.target_stamp&&bundle){
                // The CAS may have landed just before a lost metadata ack.
                // Confirm our local copy, never reconstruct it from a parent
                // that is now free to continue on another branch.
                const hash=await sha256Async(JSON.stringify(bundle));guard();
                if(hash!==pending.target_stamp)
                    fail('FORK_TARGET_CHANGED','中断后目标存档已被替换，请核对分支');
                if(pending.history_stamp!==sha256(signature(captureMessages(ctx))))
                    fail('FORK_HISTORY_CHANGED','分支中断后目标历史已变化，请核对分支');
                await this.verifyFork?.(bundle,captureMessages(ctx),meta);guard();
                if(metadata.main_chat!==parent||metadata.integrity!==integrity||digest(metadata[NS])!==original)
                    fail('FORK_HISTORY_CHANGED','分支归属在恢复中变化，请重试');
            }
            // The host may rename a newly created file between saveMetadata and
            // its first commit. The provisional UID can still be written by the
            // old task, so reserve a different one for the final file.
            const movedInitial=meta&&meta.owner_chat_key!==key&&pending?.kind==='initial'&&meta.enabled===false&&
                bundle==null&&!pending.source_chat_uid&&!meta.origin_chat_keys?.length&&!meta.archive_book&&!meta.dossier_book&&!meta.history_book;
            if(!meta||movedInitial){
                const state=await createState({session_ref:String(ctx.chatId),branch_ref:'main'});guard();
                if(meta&&digest(metadata[NS])!==original)fail('SAVE_CONFLICT','聊天引擎归属已变化，请重新打开聊天');
                meta={chat_uid:this.uid(),owner_chat_key:key,origin_chat_keys:[],enabled:false,binding_pending:{version:1,kind:'initial'}};
                bundle={state};status='created';targetIsNew=true;
            }else if(meta.owner_chat_key!==key){
                const source=meta,reservedExists=!!bundle;
                // An interrupted fork can reach a new owner before its first
                // commit landed; recover the bundle from the recorded source
                // instead of declaring the state missing.
                if(!bundle&&source.binding_pending?.kind==='fork'){
                    bundle=await sourceRead(source.binding_pending.source_chat_uid);guard();
                    if(bundle&&pending.source_revision!==undefined&&pending.source_revision!==(bundle.local_revision??0))
                        fail('FORK_SOURCE_CHANGED','分支中断后来源存档已变化，请从原存档重新建立分支');
                }
                if(!bundle)fail('ENGINE_STATE_MISSING','分支来源的引擎状态缺失，未建立空白替代');
                // A rename moves the same chat: the old owner key no longer
                // exists, so the saved bundle is still this chat's own state
                // and transfers whole. Only a surviving source is a real copy
                // and pays for a cloned bundle under a fresh identity. When the
                // check is unavailable or fails, stay on the safe fork path.
                let renamed=false;
                if(this.chatExists&&!metadata.main_chat&&!source.binding_pending){guard();try{renamed=(await this.chatExists(source.owner_chat_key))===false;}catch{renamed=false;}guard();}
                if(renamed){
                    meta={...structuredClone(source),owner_chat_key:key,origin_chat_keys:[...new Set([source.owner_chat_key,...(source.origin_chat_keys??[])].filter(k=>k&&k!==key))]};
                    guard();metadata[NS]=meta;expectedMeta=meta;
                    await ctx.saveMetadata();guard();
                }else{
                    // Never let a copy claim another file's reserved owner. Only
                    // an unclaimed reservation with no target may move with it.
                    const resume=source.binding_pending?.kind==='fork'&&!reservedExists&&!source.binding_pending.target_chat_key;
                    const reserved=resume?source.chat_uid:this.uid();
                    meta={...structuredClone(source),chat_uid:reserved,owner_chat_key:key,origin_chat_keys:[...new Set([source.owner_chat_key,...(source.origin_chat_keys??[])].filter(k=>k&&k!==key))],enabled:false,binding_pending:{version:1,kind:'fork',target_chat_key:key,source_revision:bundle.local_revision??0,source_chat_uid:reservedExists?source.chat_uid:source.binding_pending?.source_chat_uid}};
                    status='forked';targetIsNew=true;
                }
            }else if(!bundle&&!verifiedHead){
                targetIsNew=true;
                if(pending.kind==='fork'){
                    bundle=await sourceRead(pending.source_chat_uid);guard();
                    if(!valid(bundle))fail('ENGINE_STATE_MISSING','未完成分支的来源存档不可用');
                    if(pending.source_revision!==undefined&&pending.source_revision!==(bundle.local_revision??0))
                        fail('FORK_SOURCE_CHANGED','分支中断后来源存档已变化，请从原存档重新建立分支');
                    status='forked';
                }
                else{bundle={state:await createState({session_ref:String(ctx.chatId),branch_ref:'main'})};guard();status='created';}
            }
            if(!verifiedHead&&!valid(bundle))fail('ENGINE_STATE_INVALID','初始化返回的引擎状态无效');
            guard();
            if(targetIsNew){
                const sourceState=bundle.state;
                const fork=status==='forked',sourceId=meta.binding_pending?.source_chat_uid;
                // A fork is derived from an exact stored source, not just a
                // revision number. Carry the same proof across interrupted opens.
                const dependency=fork?(sourceHead?.owner===sourceId&&sourceHead.token?
                    {owner:sourceId,token:sourceHead.token}:{owner:sourceId,legacy:digest(bundle)}):undefined;
                const retry=fork&&pending?.kind==='fork'&&pending.source_chat_uid===sourceId?pending:null;
                if(retry?.source_stamp&&retry.source_stamp!==digest(dependency))
                    fail('FORK_SOURCE_CHANGED','分支来源已被替换，请从原存档重新建立分支');
                bundle=structuredClone(bundle);
                ownerRef=await this.ensureOwnerRef(ctx);guard();
                bundle.state.runtime??={};bundle.state.runtime.scope??={};
                if(status==='forked'&&bundle.state.runtime.scope.owner_ref&&bundle.state.runtime.scope.owner_ref!==ownerRef)
                    fail('SAVE_UNAVAILABLE','分支来源不属于当前契约者');
                bundle.state.runtime.scope.owner_ref=ownerRef;
                if(!bundle.journal){
                    ensureMessages(ctx,this.uid);
                    const messages=captureMessages(ctx);
                    bundle.journal={entries:messages.map(m=>({uid:m.uid,signature:null,role:m.role,revision:0,baseline:true,pre_turn_snapshot:{inverse_patch:[]},warnings:[],settlement_status:'BASELINE'})),revision_by_uid:{},scope:structuredClone(bundle.state.runtime.scope),baseline_messages:messages};
                }
                const messagesChanged=ensureMessages(ctx,this.uid);
                const messages=fork?captureMessages(ctx):null;
                const stamp=fork?signature(messages):null;
                const historyStamp=fork?sha256(stamp):null;
                if(retry?.history_stamp&&retry.history_stamp!==historyStamp)
                    fail('FORK_HISTORY_CHANGED','分支中断后目标历史已变化，请重新建立分支');
                const plan=fork&&this.prepareFork?await this.prepareFork(bundle,messages,meta,sourceState):null;
                guard();
                bundle.local_revision??=1;
                const targetHash=fork?await sha256Async(JSON.stringify(bundle)):null;
                guard();
                if(fork){
                    if(retry?.route_stamp&&retry.route_stamp!==plan?.version)
                        fail('FORK_SOURCE_CHANGED','共同历史所用的定义已变化，请重新建立分支');
                    // Do not put definitions, values or transcript text in metadata.
                    if(digest(metadata[NS])!==original||metadata.main_chat!==parent||metadata.integrity!==integrity)
                        fail('FORK_HISTORY_CHANGED','分支归属在准备中变化，请重试');
                    meta={...meta,binding_pending:{...meta.binding_pending,source_stamp:digest(dependency),
                        history_stamp:historyStamp,target_stamp:targetHash,...(plan?.version?{route_stamp:plan.version}:{})}};
                }
                // Archive publication may update its book link as part of
                // commit. Only the identity and pending proof pin the fork.
                const identity=()=>signature([meta.owner_chat_key,meta.chat_uid,meta.origin_chat_keys,meta.enabled,meta.binding_pending]);
                const reservation=fork?identity():null;
                const checkFork=()=>{
                    guard();
                    if(fork&&(metadata.main_chat!==parent||metadata.integrity!==integrity||
                        identity()!==reservation||signature(captureMessages(ctx))!==stamp))
                        fail('FORK_HISTORY_CHANGED','复制期间目标历史已变化，请重新建立分支');
                };
                guard();metadata[NS]=meta;expectedMeta=meta;
                // Persist the pending owner first. A failed write retains this
                // explicit recovery marker; it cannot look like missing old data.
                await ctx.saveMetadata();guard();
                // An empty native transcript has no message identities to save.
                // Its owner is persisted by the metadata writes on both sides of CAS.
                if(ctx.chat.length&&(messagesChanged||status==='created')){await ctx.saveChat();guard();}
                if(dependency?.legacy){
                    const source=await this.storage.get(sourceId);guard();
                    if(!source||digest(source)!==dependency.legacy)fail('FORK_SOURCE_CHANGED','复制期间来源已变化，请重新建立分支');
                }
                checkFork();
                if(this.storage.commit){
                    const options=fork?{absent:true,guard:checkFork,dependency,[forkDefinition]:plan?.linked}:{absent:true};
                    if(!await this.storage.commit(meta.chat_uid,0,bundle,options))
                        fail('SAVE_CONFLICT','接入时存档或来源已变化，请重新打开聊天');
                }else{
                    if(plan?.linked?.value)fail('SAVE_CONFLICT','当前存储无法同时保存分支与配置');
                    const occupied=await this.storage.get(meta.chat_uid);checkFork();
                    if(occupied)fail('SAVE_CONFLICT','聊天自动接入时状态已存在');
                    await this.storage.set(meta.chat_uid,bundle);
                }
                plan?.committed?.();
                checkFork();let savedHead;
                const saved=await this.storage.get(meta.chat_uid,{onProjectionHead:head=>{savedHead=head;}});guard();
                // These are JSON workspaces. Exact bytes prove equality without
                // sorting every field twice. A store may reorder object keys,
                // so keep the full canonical comparison as the fallback.
                const [storedHash,localHash]=await Promise.all([
                    sha256Async(JSON.stringify(saved)),targetHash??sha256Async(JSON.stringify(bundle))
                ]);guard();
                if(storedHash!==localHash){
                    const [savedDigest,bundleDigest]=await Promise.all([digestAsync(saved),digestAsync(bundle)]);guard();
                    if(savedDigest!==bundleDigest)fail('ENGINE_SAVE_UNCONFIRMED','引擎状态写入后未能核对，请重新打开聊天');
                }
                checkFork();
                if(status==='created'&&this.storage.stat&&savedHead?.format==='tisya.workspace-head/1'&&
                   savedHead.owner===meta.chat_uid&&savedHead.revision===saved.local_revision&&
                   savedHead.token&&savedHead.token===this.storage.workspaceToken?.(bundle)){
                    this.#takeOpening();
                    const entry=this.#opening={key,meta,bundle:saved,head:savedHead};
                    entry.timer=setTimeout(()=>{if(this.#opening===entry)this.#opening=null;},6000);
                    entry.timer.unref?.();
                }
            }
            // Only confirmed workspaces may acquire an archive reference. In
            // particular a pending initial owner can still move to another file.
            guard();
            const link=initialArchiveLink?.(ctx,meta);
            if(meta.enabled!==true||meta.binding_pending||link){
                const previousEnabled=meta.enabled,previousPending=meta.binding_pending,previousBook=meta.archive_book;
                meta.enabled=true;delete meta.binding_pending;
                if(link)meta.archive_book=link;
                try{await ctx.saveMetadata();guard();}
                catch(error){
                    if(metadata[NS]===meta){
                        this.#takeOpening();
                        meta.enabled=previousEnabled;
                        if(previousPending)meta.binding_pending=previousPending;
                        if(link&&meta.archive_book===link){
                            if(previousBook===undefined)delete meta.archive_book;
                            else meta.archive_book=previousBook;
                        }
                    }
                    throw error;
                }
            }
            return {status,key,id:meta.chat_uid,enabled:true};
        }
    }
    async identity({readOnly=false}={}){
        const ctx=this.getContext(),key=chatKey(ctx);
        if(readOnly){
            if(!key)return null;
            // Early projections can arrive before the opener has reserved its
            // UID. Never manufacture an owner with no matching stored bundle.
            const opening=this.bindingTasks.get(key);
            if(opening){
                const current=this.captureVisit();
                const bound=await opening;
                if(!current()||ctx.chatMetadata?.[NS]?.chat_uid!==bound.id)fail('CHAT_CHANGED','读取期间会话已切换');
            }
            if(!ctx.chatMetadata?.[NS])return null;
        }
        if(!key)throw Error('请先打开一个聊天。');
        const old=ctx.chatMetadata[NS];
        // Reads, writes and the open handler must join the same owner reservation.
        // In particular, an early read cannot publish an unverified parent clone.
        if(old&&(old.owner_chat_key!==key||old.binding_pending)){
            const current=this.captureVisit();
            const check=()=>{if(!current())fail('CHAT_CHANGED','接入分支期间会话已切换');};
            const result=await this.ensureBound(()=>fail('ENGINE_NOT_BOUND','请先完成聊天接入'),{assertCurrent:check});
            check();return {ctx,key,id:result.id};
        }
        if(!old){
            ctx.chatMetadata[NS]={chat_uid:this.uid(),owner_chat_key:key,origin_chat_keys:[],enabled:false};
            await ctx.saveMetadata();
        }
        return {ctx,key,id:ctx.chatMetadata[NS].chat_uid};
    }
    async attach(bundle){
        if(!bundle?.state?.schema||!bundle.state.tables)throw Error('文件不是引擎状态或完整聊天备份。');
        const current=this.captureVisit(),opening=this.getContext();
        if(!chatKey(opening))throw Error('请先打开一个聊天。');
        const ownerRef=await this.ensureOwnerRef(opening);
        if(!current())fail('CHAT_CHANGED','恢复存档期间会话已切换');
        const {ctx,id}=await this.identity();
        const guard=()=>{if(!current()||ctx.chatMetadata?.[NS]?.chat_uid!==id||this.getContext().extensionSettings?.[NS]?.owner_ref!==ownerRef)fail('CHAT_CHANGED','恢复存档期间会话已切换');};
        guard();
        const old=await this.storage.get(id);guard();
        if(old){await this.storage.set(id+':backup:'+Date.now(),old);guard();}
        const copy=structuredClone(bundle);copy.journal??={entries:[],revision_by_uid:{}};
        copy.state.runtime??={};copy.state.runtime.scope??={};
        // An explicit import creates a local copy. Never let an owner named
        // by the incoming file decide which account can enumerate that copy.
        copy.state.runtime.scope.owner_ref=ownerRef;
        copy.journal.scope={...structuredClone(copy.state.runtime.scope),...(copy.journal.scope??{}),owner_ref:ownerRef};
        // Bind from the current end by default. Existing visible history is a
        // baseline context, not new payable commands. No historical re-settlement.
        ensureMessages(ctx,this.uid);
        const hostIds=new Set(captureMessages(ctx).map(m=>m.uid));
        const detached=Boolean(bundle.journal?.entries?.length&&!bundle.journal.entries.some(e=>hostIds.has(e.uid)));
        if(detached){copy.detached_journals??=[];copy.detached_journals.push(copy.journal);copy.journal={entries:[],revision_by_uid:{},scope:structuredClone(copy.journal.scope),notices:[{code:'IMPORTED_AS_BASELINE',message:'备份来自另一聊天：已保留当前状态和旧日志，新聊天从此状态继续。'}]};}
        if(!bundle.journal||detached){
            // Imported balances already include accepted edits. An edit with
            // no matching anchor must never be applied again at floor zero.
            delete copy.manual_edits;
            if(copy.turn_review){
                copy.turn_review.decisions=[];copy.turn_review.legacy=[];
                delete copy.turn_review.drafts;delete copy.turn_review.backfill;delete copy.turn_review.backfillReceipts;
            }
            delete copy.journey_mail_candidates;
            ensureMessages(ctx,this.uid);
            copy.journal.entries=captureMessages(ctx).map(m=>({uid:m.uid,signature:null,role:m.role,revision:0,baseline:true,pre_turn_snapshot:{inverse_patch:[]},warnings:[],settlement_status:'BASELINE'}));
            copy.journal.baseline_messages=captureMessages(ctx);
        }
        copy.local_revision=(old?.local_revision??0)+1;
        if(this.storage.commit){if(!await this.storage.commit(id,old?.local_revision??0,copy,{proofSource:old,absent:!old}))throw Error('导入时此聊天已被另一窗口更新，请刷新后重试。');}
        else await this.storage.set(id,copy);
        guard();ctx.chatMetadata[NS].enabled=true;
        if(ctx.chat.length){await ctx.saveChat();guard();}
        await ctx.saveMetadata();guard();
        this.onUpdate({status:'已绑定。现有历史作为导入基线，后续回复开始结算。',id});return copy;
    }
    async current(){const owner=await this.identity({readOnly:true});return owner?this.storage.get(owner.id):null;}
    async beginGeneration(){
        const visit=this.#visit,{ctx,key}=await this.identity(),chat=ctx.chat,metadata=ctx.chatMetadata;
        const check=()=>{const live=this.getContext();if(this.#visit!==visit||chatKey(live)!==key||live.chat!==chat||live.chatMetadata!==metadata)fail('CHAT_CHANGED','本次生成所属的故事已切换');};
        check();
        if(ensureMessages(ctx,this.uid))await ctx.saveChat();
        check();
        const generation={messages:captureMessages(ctx)};
        this.generating.set(key,generation);return generation;
    }
    async candidatePending(pending,index){
        const ctx=this.getContext(),m=ctx.chat?.[Number.isInteger(index)?index:ctx.chat.length-1];
        if(!m||m.is_user||m.is_system)return;
        const identitiesChanged=ensureMessages(ctx,this.uid);
        const generation=this.generating.get(chatKey(ctx));
        const previous=generation?.messages?.find(x=>x.uid===m.extra?.[NS]?.uid);
        if(pending&&previous?.role==='assistant'&&previous.text===String(m.mes??'')){if(identitiesChanged)await ctx.saveChat();return;}
        const info=m.swipe_info?.[m.swipe_id??0];m.extra??={};
        const targets=[m.extra];if(info){info.extra??={};targets.push(info.extra);}
        let changed=identitiesChanged;
        for(const extra of targets){
            if(pending){extra[NS]={...(extra[NS]??{}),pending_sha256:sha256(String(m.mes??'')),...(previous?.role==='assistant'?{pending_previous:previous}:{})};changed=true;}
            else if(extra[NS]?.pending_sha256){delete extra[NS].pending_sha256;delete extra[NS].pending_previous;changed=true;}
        }
        if(changed)await ctx.saveChat();
    }
    async run(options={}){
        const owner=await this.identity({readOnly:true});if(!owner||!this.enabled(owner.ctx))return null;
        const {ctx,key,id}=owner;
        // A request may inspect the logical pre-turn state, but only candidate
        // acceptance replaces the saved state. Incidental refreshes during a
        // generation also exclude its unfinished assistant tail.
        if(this.generating.get(key)&&!options.preview)options={...options,preview:true,omitLastAssistant:true};
        const previous=this.owners.get(id)??Promise.resolve();
        // Native loading may append a greeting while save/read/reconcile awaits.
        // Capture stays read-only; retry through ensureMessages + saveChat before
        // using a new identity. Never settle an incomplete identity snapshot.
        const capture=ctx=>{try{return captureMessages(ctx,options);}catch(error){if(error.code!=='MESSAGE_IDENTITY_MISSING')throw error;return null;}};
        const ownsCurrent=()=>{const live=this.getContext();return (!options.opening||options.opening())&&chatKey(live)===key&&live.chatMetadata?.[NS]?.chat_uid===id;};
        const retry=()=>{if(!ownsCurrent())return null;this.onUpdate({status:'检测到请求期间聊天变化，正在按最新内容重算。',pending:true});return {stale:true};};
        // Only one chat's updates are ordered. Different owners remain independent.
        const task=previous.catch(()=>{}).then(async()=>{
            const live=this.getContext();if(!ownsCurrent())return null;
            const changed=ensureMessages(live,this.uid);if(changed)await live.saveChat();
            if(!ownsCurrent())return null;
            let messages=capture(this.getContext());if(!messages)return retry();const stamp=signature(messages);
            // A verified workspace is already the committed response for this
            // exact revision and native evidence. Restore it before touching the
            // large authoritative bundle; dirty evidence falls through to the
            // ordinary reconcile + CAS path below.
            const seed=this.#takeOpening();
            let initial=null;
            if(!options.preview&&seed?.key===key&&seed.meta===live.chatMetadata[NS]&&seed.head.owner===id){
                const current=await this.storage.stat(id);if(!ownsCurrent())return null;
                if(current?.format===seed.head.format&&current.owner===id&&current.revision===seed.head.revision&&current.token===seed.head.token)
                    initial=seed.bundle;
            }
            if(!initial&&!options.preview&&this.restore){
                const restored=await this.restore({id,key,messages});if(!ownsCurrent())return null;
                if(restored){
                    const current=capture(this.getContext());if(!current||signature(current)!==stamp)return retry();
                    const restoredView=options.opening?this.#reopened(restored,restored.bundle):restored;
                    const response={...restoredView,unchanged:true,workspaceRestored:true};this.publish(id,response,stamp);return response;
                }
            }
            let bundle=initial??await this.readForProjection(id);if(!ownsCurrent())return null;
            if(!bundle)throw Error('此聊天尚未绑定引擎，请导入沙盒JSON或绑定空白引擎。');
            // Native loading may append while the authoritative bundle is read.
            // Recheck before reconcile so an unseeded greeting is persisted first
            // and never omitted from the request sent under this captured owner.
            const loaded=capture(this.getContext());if(!loaded||signature(loaded)!==stamp)return retry();
            const response=await this.request('/api/plugin/reconcile',{bundle,messages,scope:bundle.journal?.scope??bundle.state.runtime?.scope},!!initial);
            if(options.opening&&!ownsCurrent())return null;
            const unchanged=options.opening&&!initial&&!options.preview&&await this.#sameOpening(id,bundle,response.bundle);
            if(options.opening&&!ownsCurrent())return null;
            if(ownsCurrent()){
                const current=capture(this.getContext());if(!current||signature(current)!==stamp)return retry();
            }
            if(unchanged){
                const reopened=this.#reopened(response,bundle);
                this.publish(id,reopened,stamp);return reopened;
            }
            // A chat switch does not erase a completed old chat settlement. Keep
            // it under its captured owner; don't project old data into the new UI.
            const expected=bundle.local_revision??0;response.bundle.local_revision=expected+1;
            if(options.preview){response.preview=true;response.bundle.local_revision=expected;}
            else{
                // A full reconcile retains the original settlement contract: the
                // captured old owner still commits expected + 1 even if the UI
                // switches owner while this asynchronous commit is in flight.
                if(this.storage.commit){
                    if(!await this.storage.commit(id,expected,response.bundle,{before:bundle,commonPrefix:response.result?.common_prefix}))throw Error('同一聊天刚被另一窗口更新。较新状态已保留，请刷新此聊天后重试。');
                }else{
                    const current=await this.storage.get(id);if((current?.local_revision??0)!==expected)throw Error('同一聊天状态版本已变化，较新结果已保留。');
                    await this.storage.set(id,response.bundle);
                }
            }
            if(!ownsCurrent())return response;
            const fresh=capture(this.getContext());
            if(!fresh||signature(fresh)!==stamp)return retry();
            this.publish(id,response,stamp);return response;
        });
        this.owners.set(id,task);try{const result=await task;if(result?.stale)return ownsCurrent()?this.run(options):null;return result;}finally{if(this.owners.get(id)===task)this.owners.delete(id);}
    }
    publish(id,response,stamp=null){this.materials.set(id,response.materials??{});this.packets.set(id,response.packet??'');this.onUpdate(response,id,stamp);return response;}
    async beforeGeneration(type,abort){
        const c=this.getContext();if(!this.enabled(c)||type==='quiet'||type==='impersonate')return;
        const key=chatKey(c);await this.beginGeneration();
        try{
            const result=await this.run({preview:true,omitLastAssistant:['swipe','regenerate','continue'].includes(type)});
            if(result?.materials_error)throw Error('正文和结算已保存，但材料配置需要修复：'+result.materials_error.message);
            if(chatKey(this.getContext())!==key)throw Error('同步期间已切换聊天，请在目标聊天重新生成。');
            await this.inject();
        }catch(e){c.setExtensionPrompt?.(PROMPT_KEY,'',0,0,false,0);this.generating.delete(key);abort?.(true);throw e;}
    }
    async inject(){
        const ctx=this.getContext();if(!this.enabled(ctx)){ctx.setExtensionPrompt?.(PROMPT_KEY,'',0,0,false,0);return;}
        if(this.settings().mode==='packet')ctx.setExtensionPrompt(PROMPT_KEY,this.packets.get(ctx.chatMetadata?.[NS]?.chat_uid)??'',1,0,false,0);
        else ctx.setExtensionPrompt(PROMPT_KEY,'',0,0,false,0);
    }
    async event(name,...args){
        const ctx=this.getContext(),key=chatKey(ctx);
        if(name==='CHAT_CHANGED')return this.openChat();
        const visit=this.#visit,metadata=ctx.chatMetadata,chat=ctx.chat;
        const sameVisit=()=>{const live=this.getContext();return visit===this.#visit&&key===chatKey(live)&&metadata===live.chatMetadata&&chat===live.chat;};
        if(name==='GENERATION_STOPPED'){const generating=this.generating.get(key);const saved=generating?this.candidatePending(true):null;this.generating.delete(key);await saved;return;}
        const reconcile=async()=>{
            if(!sameVisit()||this.generating.has(key)||!this.enabled(ctx))return;
            if(name==='MESSAGE_RECEIVED'&&ctx.streamingProcessor&&!ctx.streamingProcessor.isFinished&&!ctx.streamingProcessor.isStopped)return;
            await this.run();if(sameVisit())await this.inject();
        };
        if(name==='GENERATION_ENDED'){
            if(!this.generating.delete(key))return;
            return this.enqueueReply(async()=>{
                if(!sameVisit()||this.generating.has(key))return;
                await this.candidatePending(false);
                return reconcile();
            });
        }
        if(name==='MESSAGE_SWIPED'&&!this.generating.get(key))await this.candidatePending(false,args[0]);
        return reconcile();
    }
    macro(name){const ctx=this.getContext(),id=ctx.chatMetadata?.[NS]?.chat_uid;return this.enabled(ctx)?this.materials.get(id)?.[name]??'':'';}
}

export function indexedStorage(indexedDB){
    const db=openDatabase({indexedDB,name:'tisya-engine-v1',version:1,label:'引擎工作区',schema:database=>{if(!database.objectStoreNames.contains('chats'))database.createObjectStore('chats');}});
    const headKey=key=>'workspace:head:'+key,isBundle=value=>!!value?.state?.schema&&!!value?.state?.tables,proofs=new WeakMap();
    const ownerPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
    const readerVersion=2;
    const directoryKey=owner=>'derived:shared-characters:v1:'+owner;
    const profileToken=value=>value?.profileToken??value?.token;
    const styleLabel=value=>value?.state?.runtime?.scope?.session_ref;
    const textRef=value=>typeof value==='string'&&value.trim()?value:null;
    const accountKey=ownerRef=>textRef(ownerRef)?sha256(ownerRef):null;
    // Save IDs are the existing opaque Matrix owners, never chat titles.
    // This summary lives in the atomic workspace head; no second save copy.
    function saveSummary(value,updatedAt){
        const scope=value?.state?.runtime?.scope;
        return {account:accountKey(scope?.owner_ref),worldRef:textRef(scope?.world_ref),branchRef:textRef(scope?.branch_ref),updatedAt};
    }
    function head(key,value){
        const stamp={format:'tisya.workspace-head/1',owner:key,revision:value.local_revision??0,token:makeUid()};
        if(ownerPattern.test(key)){
            if(typeof styleLabel(value)==='string')stamp.storyLabel=styleLabel(value);
            stamp.save=saveSummary(value,Date.now());
        }
        return stamp;
    }
    const validHead=(key,value)=>value?.format==='tisya.workspace-head/1'&&value.owner===key&&Number.isSafeInteger(value.revision)&&value.revision>=0&&typeof value.token==='string'&&!!value.token;
    // A committed token allows cache adoption. A read proof only protects
    // CAS. Copying the source to a backup key must not replace that proof.
    function committed(value,stamp){
        const prior=proofs.get(value)?.source;
        const source=prior&&prior.owner!==stamp.owner?prior:stamp;
        proofs.set(value,{source,token:stamp.token});
    }
    async function set(key,value){const nextHead=isBundle(value)?head(key,value):null;await idbTransact(await db,'chats','readwrite',store=>{store.put(value,key);if(nextHead)store.put(nextHead,headKey(key));else store.delete(headKey(key));},{label:'引擎工作区'});if(nextHead)committed(value,nextHead);return value;}
    async function commit(key,expected,value,{before,commonPrefix,expectedHead,guard,proofSource=before,absent=false,dependency,[forkDefinition]:linked}={}){
        const source=proofs.get(proofSource)?.source;
        if(source&&source.owner!==key||absent&&(source||expectedHead||expected!==0))return false;
        if(source?.token){
            if(expectedHead&&source.token!==expectedHead.token)return false;
            expectedHead??=source;
        }
        // An explicitly staged definition is a second row in this same
        // transaction, exclusively for a new branch. Never commit it alone.
        const linkedKey=linked?.proof?.owner;
        if(linked&&(!absent||!dependency||!linkedKey||linkedKey===key||linkedKey===dependency.owner||
            linked.value&&(!linked.proof.token||!isBundle(linked.value))))return false;
        const indexedOwner=ownerPattern.test(key);
        const changed=indexedOwner?changedSharedDossiers(before,value,commonPrefix):null;
        const d=await db;
        return new Promise((resolve,reject)=>{
            const tx=d.transaction('chats','readwrite'),s=tx.objectStore('chats'),nextHead=head(key,value),sameRevision=nextHead.revision===expected;
            let committedToken;
            const apply=(revision,current,previousHead)=>{
                if(revision!==expected)return;
                try{guard?.();}catch(error){tx.abort();reject(error);return;}
                if(sameRevision&&!absent){
                    // Equal revisions retain content and cache identity, and repair legacy heads.
                    if(stable(current)!==stable(value))return;
                    if(validHead(key,previousHead)&&previousHead.revision===expected){committedToken=previousHead.token;return;}
                }else{
                    if(linked?.value){
                        s.put(linked.value,linkedKey);
                        s.put(head(linkedKey,linked.value),headKey(linkedKey));
                    }
                    s.put(value,key);
                }
                const writeHead=()=>{s.put(nextHead,headKey(key));committedToken=nextHead.token;};
                if(!indexedOwner||!validHead(key,previousHead)||previousHead.save?.account!==nextHead.save?.account){writeHead();return;}
                if(changed?.size===0){nextHead.profileToken=profileToken(previousHead);writeHead();return;}
                const profile=s.get(directoryKey(key));
                profile.onsuccess=()=>{
                    try{
                        const cached=profile.result;
                        if(cached?.readerVersion===readerVersion&&cached.token===profileToken(previousHead)){
                            const entries=refreshSharedCharacters(key,value,cached.entries,changed);
                            s.put({readerVersion,token:nextHead.token,entries},directoryKey(key));
                        }
                        writeHead();
                    }catch(error){tx.abort();reject(error);}
                };
            };
            const readBundle=previousHead=>{
                const read=s.get(key);
                read.onsuccess=()=>{
                    if(source?.legacy&&(!read.result||digest(read.result)!==source.legacy))return;
                    apply(read.result?.local_revision??0,read.result,previousHead);
                };
            };
            function compare(previousHead){
                if(absent){
                    const exists=s.getKey(key);
                    exists.onsuccess=()=>{if(exists.result===undefined)apply(0,undefined,null);};
                    return;
                }
                // A backup can replace a bundle without changing its revision.
                // Verify the read proof in this same read/write transaction.
                if(expectedHead&&(!validHead(key,previousHead)||!validHead(key,expectedHead)||
                    expectedHead.revision!==expected||expectedHead.token!==previousHead.token))return;
                if(source?.legacy&&validHead(key,previousHead))return;
                if(sameRevision||!validHead(key,previousHead)){readBundle(previousHead);return;}
                // Head and bundle are updated in this same transaction. Check existence
                // without deserializing the old bundle on a revision change.
                const keyRead=s.getKey(key);
                keyRead.onsuccess=()=>{if(keyRead.result!==undefined)apply(previousHead.revision,undefined,previousHead);else if(!expectedHead)readBundle(previousHead);};
            }
            const headRead=s.get(headKey(key));
            headRead.onsuccess=()=>{
                if(!dependency)return compare(headRead.result);
                witness(s,dependency.owner,latest=>{
                    if(stable(dependency)!==stable(latest))return;
                    if(!linked)return compare(headRead.result);
                    witness(s,linkedKey,stamp=>{
                        if(stable(linked.proof)===stable(stamp))compare(headRead.result);
                    });
                });
            };
            tx.oncomplete=()=>{if(committedToken)committed(value,{...nextHead,token:committedToken});resolve(!!committedToken);};tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('状态保存已中断'));
        });
    }
    async function stat(key){const d=await db;return new Promise((resolve,reject)=>{const tx=d.transaction('chats','readonly'),s=tx.objectStore('chats');let value,exists=false;const headRead=s.get(headKey(key)),keyRead=s.getKey(key);headRead.onsuccess=()=>{value=headRead.result;};keyRead.onsuccess=()=>{exists=keyRead.result!==undefined;};tx.oncomplete=()=>resolve(exists?value:null);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('工作区索引读取已中断'));});}
    // Read a bundle and its proof under one snapshot. A later stat() could
    // accept a replacement at the same revision. Unrelated cache reads stay
    // single-key; only legacy saves without a usable head need a content hash.
    // Compare a dependency (e.g. global definitions) in the same IDB
    // snapshot as the story. Only unindexed legacy data needs a full read.
    function witness(store,owner,done){
        const header=store.get(headKey(owner)),key=store.getKey(owner);
        key.onsuccess=()=>{
            if(key.result===undefined)return done({owner,missing:true});
            if(validHead(owner,header.result))return done({owner,token:header.result.token});
            const legacy=store.get(owner);
            legacy.onsuccess=()=>done({owner,legacy:digest(legacy.result)});
        };
    }
    async function get(key,{onProjectionHead,dependencyKey,onDependency}={}){
        const {bundle,stamp,dependency}=await idbTransact(await db,'chats','readonly',(store,finish)=>{
            const read=store.get(key);
            function readHead(){
                const request=store.get(headKey(key));
                request.onsuccess=()=>{
                    const complete=dependency=>finish({bundle:read.result,stamp:request.result,dependency});
                    if(dependencyKey)witness(store,dependencyKey,complete);
                    else complete();
                };
            }
            if(onProjectionHead||dependencyKey)readHead();
            else read.onsuccess=()=>isBundle(read.result)?readHead():finish({bundle:read.result});
        },{label:'引擎工作区'});
        if(isBundle(bundle)){
            const verified=validHead(key,stamp)&&stamp.revision===(bundle.local_revision??0);
            proofs.set(bundle,{source:verified?{...stamp}:{owner:key,legacy:digest(bundle)}});
            if(verified)onProjectionHead?.(stamp);
            if(dependency)onDependency?.(dependency);
        }
        return bundle;
    }
    function saveEntry(owner,stamp,account){
        if(!validHead(owner,stamp)||!account||stamp.save?.account!==account)return null;
        const {revision,token,save}=stamp;
        const name=textRef(stamp.storyLabel)?.trim()??'未命名存档';
        return {owner,name,revision,token,worldRef:textRef(save.worldRef),branchRef:textRef(save.branchRef),
            updatedAt:Number.isSafeInteger(save.updatedAt)?save.updatedAt:null};
    }
    // Before save summaries existed, a workspace could have only a bare
    // head, or no head at all. Recheck the source in the repair transaction;
    // never rewrite its journal, increment its revision or invent a date.
    async function indexOldSave(owner,account){
        return idbTransact(await db,'chats','readwrite',(store,finish)=>{
            const record=store.get(owner),header=store.get(headKey(owner));
            header.onsuccess=()=>{
                const bundle=record.result,previous=header.result;
                if(!isBundle(bundle)||accountKey(bundle.state.runtime?.scope?.owner_ref)!==account)return;
                const revision=bundle.local_revision??0;
                if(!Number.isSafeInteger(revision)||revision<0)return;
                if(previous!==undefined&&(!validHead(owner,previous)||previous.revision!==revision))return;
                const stamp=previous??head(owner,bundle);
                if(!previous?.save){
                    stamp.save=saveSummary(bundle,null);
                    if(typeof styleLabel(bundle)==='string')stamp.storyLabel=styleLabel(bundle);
                    store.put(stamp,headKey(owner));
                }
                const entry=saveEntry(owner,stamp,account);
                if(entry)finish({entry,head:stamp});
            };
        },{label:'存档目录'});
    }
    async function saveSources(ownerRef,except,characters=false){
        const account=accountKey(ownerRef),sources=[],legacy=[];
        if(!account)return sources;
        // Only explicit directory requests enumerate keys. Select real
        // UUID rows, excluding orphan heads, backups, caches and defaults.
        await idbTransact(await db,'chats','readonly',store=>{
            const keys=store.getAllKeys();
            keys.onsuccess=()=>{
                for(const owner of keys.result){
                    if(typeof owner!=='string'||owner===except||!ownerPattern.test(owner))continue;
                    const header=store.get(headKey(owner));
                    header.onsuccess=()=>{
                        if(!header.result?.save){legacy.push(owner);return;}
                        const entry=saveEntry(owner,header.result,account);
                        if(!entry)return;
                        const source={entry,head:header.result};
                        sources.push(source);
                        if(characters){
                            const index=store.get(directoryKey(owner));
                            index.onsuccess=()=>{source.index=index.result;};
                        }
                    };
                }
            };
        },{label:'存档目录'});
        // Only one old full bundle is in memory at a time.
        for(const owner of legacy){
            const source=await indexOldSave(owner,account);
            if(source)sources.push(source);
        }
        return sources;
    }
    async function listSaves(ownerRef){
        const entries=(await saveSources(ownerRef)).map(source=>source.entry);
        return entries.sort((a,b)=>(b.updatedAt??-1)-(a.updatedAt??-1)||a.owner.localeCompare(b.owner));
    }
    async function readSave(ownerRef,owner,token){
        const account=accountKey(ownerRef);
        const unavailable=()=>fail('SAVE_UNAVAILABLE','当前契约者没有可读取的这份存档');
        if(!account||typeof owner!=='string'||!ownerPattern.test(owner)||!textRef(token))unavailable();
        // Authorize before loading the large value and verify the actual
        // scope again. Both reads belong to one snapshot, even across tabs.
        const source=await idbTransact(await db,'chats','readonly',(store,finish)=>{
            const header=store.get(headKey(owner));
            header.onsuccess=()=>{
                const stamp=header.result;
                if(!saveEntry(owner,stamp,account))return;
                if(stamp.token!==token)return finish({conflict:true});
                const record=store.get(owner);
                record.onsuccess=()=>finish({stamp,bundle:record.result});
            };
        },{label:'读取存档'});
        if(source?.conflict)fail('SAVE_CONFLICT','存档已改变，请刷新目录后重新选择');
        const {bundle,stamp}=source??{};
        if(!isBundle(bundle)||bundle.state.runtime?.scope?.owner_ref!==ownerRef||(bundle.local_revision??0)!==stamp.revision)unavailable();
        proofs.set(bundle,{source:stamp});
        return bundle;
    }
    async function listSharedCharacters(except,ownerRef){
        const sources=await saveSources(ownerRef,except,true);
        const entries=[];
        for(const {entry:{owner},head,index}of sources){
            if(validHead(owner,head)&&index?.readerVersion===readerVersion&&index.token===profileToken(head)){
                entries.push(...index.entries.map(entry=>({...entry,owner})));continue;
            }
            const bundle=await readSave(ownerRef,owner,head.token),rows=projectSharedCharacters(owner,bundle);
            const fresh=await get(headKey(owner));
            if(profileToken(fresh)!==profileToken(head))continue;
            if(validHead(owner,fresh))await idbTransact(await db,'chats','readwrite',store=>{
                const current=store.get(headKey(owner));
                current.onsuccess=()=>{if(profileToken(current.result)===profileToken(fresh))store.put({readerVersion,token:profileToken(fresh),entries:rows},directoryKey(owner));};
            },{label:'跨世界角色目录'});
            entries.push(...rows.map(entry=>({...entry,owner})));
        }
        return entries;
    }
    async function listStyleSources(except,ownerRef){
        const sources=await saveSources(ownerRef,except);
        return sources.filter(({head})=>textRef(head.storyLabel))
            .map(({head:{owner,storyLabel:name,token}})=>({owner,name,token}));
    }
    return {get,set,commit,stat,listStyleSources,listSharedCharacters,listSaves,readSave,workspaceToken:value=>proofs.get(value)?.token??null};
}
