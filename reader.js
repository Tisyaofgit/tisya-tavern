import {renderPresentation,presentationName} from './extension-presentation.mjs';
import {chapterStyle,chapterNav,chapterRecords,mountChapterDirectory} from './chapter-library.js';
import {mountReadingTouch} from './reading-scene.js';
import {mountAtmosphere} from './atmosphere-scene.js';
import {setReadingPalette} from './reading-palette.js';
import {readerStyles} from './reading-blocks.js';
import {revisionParagraphs} from './revision.js';
import {displayStartReplySource} from './display-start-prefix.js';
import {isMatrixReply,tagRevision} from './engine/tags.mjs';
import {publicFragment,fragmentNotice} from './engine/public-fragment.mjs';
import {inspectMatrix} from './engine/display.mjs';
import {usesV3Reply} from './reply-protocol.js';
import {isOnePassReply,inspectOnePass} from './onepass/reply.mjs';
import {inspectV3Message} from './six/reply.mjs';
import {displayReplySource} from './display-repair.js';
import {createMessageCache} from './message-cache.js';
import {createDisplayCache} from './display-cache.js';
import {replyFormatRevision} from './reply-formats.js';
import {mountActionChoice} from './actions.js';
import {readReplyBlock,readPublicReplyEnvelope} from './reply-formats.js';
import {readReplyDetails,mountHeartBlock,mountAuditBlock,replyControlsCSS} from './reply-details.js';
import {formatProse,proseCSS,proseStyles} from './prose.js';
import {mountBodyContent} from './body-content.js';
import {mountWorldExtra,extraCSS,publicExtensionFields} from './world-extra.js';
import {isReplyMessage,extractXMLBody,countBody,readParagraphs} from './reader-core.js';
import {readJourney} from './reply-records.js';
import {hasStoryBlockHeaders,storyBlockLayout} from './engine/story-blocks.mjs';
import {mountStoryBlockDocument} from './engine/story-block-renderer.mjs';
import {createBlockRegistry} from './engine/worldline-registries.mjs';
import {EFFECT_NAMES} from './engine/effect-runtime.mjs';

const matrixReaderErrors=new Set(['REPLY_ROOT','REPLY_BLOCK','REPLY_DUPLICATE_BLOCK','REPLY_MACHINE_NESTING','BODY_EMPTY']);
export const readerErrorCode=error=>{const values=[error?.code,error?.message],matrix=values.find(code=>matrixReaderErrors.has(code));return matrix?'TISYA_MATRIX_'+matrix:values.find(code=>typeof code==='string'&&code.length<=96&&/^TIS(?:YA|HA)_[A-Z0-9_]+$/.test(code))??'TISYA_READER_INVALID';};
export const journeyEmptyText='本条没有已记录的事件或状态。';
export function journeyCompatibilityText(view){const n=view?.compatibility?.length??0;return n?`已识别 ${n} 条旧权限注记：本条没有对应的变量写入，注记未参与授权；原消息保留。`:'';}
export function readerErrorText(code){
    const safe=readerErrorCode({code});
    if(safe==='TISYA_DISPLAY_START_BOUNDARY')return '空开场标记之后没有唯一、完整且边界明确的回复；本条暂不展示，原消息完整保留。（'+safe+'）';
    if(safe.startsWith('TISYA_MATRIX_')){const reason={TISYA_MATRIX_REPLY_ROOT:'回复外壳不完整',TISYA_MATRIX_REPLY_BLOCK:'回复区块未正确闭合或包含未知区块',TISYA_MATRIX_REPLY_DUPLICATE_BLOCK:'同一回复区块重复出现',TISYA_MATRIX_REPLY_MACHINE_NESTING:'变量或表格区块嵌套位置不符合协议',TISYA_MATRIX_BODY_EMPTY:'正文区块为空'}[safe]??'回复结构未通过读取校验';return `${reason}；原消息仍保留。（${safe}）`;}
    if(safe.startsWith('TISYA_ONEPASS_'))return `单次完整回复的${safe.includes('JSON_')?'表格 JSON':'结构或偏好记录'}未通过校验；原消息保留，未据此报告填表成功。（${safe}）`;
    const row=/^TISYA_V3_REPLY_(BEFORE|AFTER)_LINE_(\d+)_(LABEL|COLUMNS|EMPTY|OUTCOME)$/.exec(safe);
    if(row)return `${row[1]==='BEFORE'?'开头':'结尾'}摘要第 ${row[2]} 行${{LABEL:'标签不在约定格式内',COLUMNS:'字段列数不符',EMPTY:'必填字段为空',OUTCOME:'留白类别不符'}[row[3]]}；正文和原消息保留。（${safe}）`;
    if(safe==='TISYA_NATIVE_MVU_FORMAT')return `原卡变量更新块结构不完整，或混入了显示组件、重复更新。此提示属于阅读校验，不代表原生变量已经写入或写入失败；原消息仍保留。（${safe}）`;
    const block=/^TISYA_READER_(TASK|TITLE|NEXT)_(YAML_\w+|JSON_SYNTAX|FORMAT|OBJECT|MISSING)$/.exec(safe);
    if(block){const name={TASK:'本轮任务',TITLE:'标题',NEXT:'下轮交付'}[block[1]];return `${name}区块${block[2]==='YAML_UNAVAILABLE'?'缺少宿主 YAML 读取组件，请更新并完全重启扩展。':'格式未通过读取校验。'}原消息仍保留。（${safe}）`;}
    if(safe==='TISYA_PIPES_TEXT')return `记录中有必填文本为空或写成了占位符。空的可选解锁行可以省略；已填写的解锁行需要完整三项。原消息仍保留。（${safe}）`;
    if(safe==='TISYA_PERMISSION_SHAPE')return `记录中的权限字段格式不符合协议，该记录暂不展示。原消息仍保留。（${safe}）`;
    if(['TISYA_MEMORY5_ACL_TARGET','TISYA_MEMORY5_ACL_UNRESOLVED','TISYA_MEMORY5_ACL_EXTRA_TARGET'].includes(safe))return `权限记录没有匹配到有效字段，相关字段暂不展示。原消息仍保留。（${safe}）`;
    if(safe==='TISYA_MEMORY5_STATUS_PERMISSION_MISSING')return `原生状态缺少有效的字段权限，相关字段暂不展示。原消息仍保留。（${safe}）`;
    const message=safe==='TISYA_JOURNEY_MEMORY_UNSUPPORTED'?'本条记忆格式不受支持，无法核验公开权限。':safe==='TISHA_OUTPUT_SIZE'?'消息过长，无法打开阅读页。':/^TISHA_OUTPUT_|^TISYA_HANDOFF_|^TISYA_PIPES_|^TISHA_JSON_/.test(safe)?'消息结构不完整或格式不符合协议。':/^TISYA_MEMORY5_|^TISYA_JOURNEY_|^TISYA_PERMISSION_/.test(safe)?'回合记录未通过权限或原文引用校验。':safe==='TISYA_READER_ACTIONS_INVALID'?'行动列表格式不完整。':safe==='TISYA_READER_FORMAT'||/^TISYA_MARK_/.test(safe)?'正文排版失败。':'本条内容未通过阅读校验。';
    return `${message}原消息仍保留。（${safe}）`;
}
const attempt=fn=>{try{return {value:fn()};}catch(error){return {error:readerErrorCode(error)};}};
const candidate=source=>/^\s*(?:<!--[\s\S]*?-->\s*)*<(?:reply|output|think|thinking|world_thinking|character_mode|character_thinking|task|next|status|memory|actions)\b/i.test(source);

// Reply-local, read-only projection. Never return task/audit/raw memory as a
// fallback, including when a structured reply is partial or malformed.
let localCache=null,cacheGeneration=0;
const inspectionCache=createDisplayCache();
const selectedOptions=options=>({showPsychology:options.showPsychology===true,playerName:typeof options.playerName==='string'?options.playerName:null});
// Version parsed projections independently of the disk rows so reader updates
// recompute old successes/errors while retaining the user's fold and tab state.
const projectionKey=selected=>'tisya-matrix-v9-story-layout:'+tagRevision()+':'+replyFormatRevision()+':'+JSON.stringify(selected);
const inspectionKey=(source,selected)=>projectionKey(selected)+':'+source;
export function startReaderCache(window,onError=()=>{}){
 if(!localCache)localCache=createMessageCache(window,{version:'reader-six-w54.1',onError});
 return localCache;
}
export async function clearReaderCache(){cacheGeneration++;await localCache?.clear();inspectionCache.clear();}
export const readerCacheGeneration=()=>cacheGeneration;
export const readerCacheState=()=>localCache?.report()??{state:'idle',error:null};
export const messageCacheReport=()=>inspectionCache.report();
export const reconcileReaderCache=(scope,messages,options)=>localCache?.reconcile(scope,messages,options);
export function inspectMessage(source,options={}){const selected=selectedOptions(options);return typeof source==='string'&&source.length<=2000000?inspectionCache.read(inspectionKey(source,selected),()=>inspectUncached(source,selected)):inspectUncached(source,selected);}
export async function prepareMessageProjection(identity,variant,compute){
 if(!localCache)return {value:await compute(),fromDisk:false};
 return localCache.prepare({...identity,variant},compute);
}
export async function prepareReaderMessage(identity,options={}){
 const generation=cacheGeneration,source=identity.source,base=selectedOptions({}),selected=selectedOptions(options);
 if(!localCache||typeof source!=='string'||source.length>2000000)return {inspection:inspectMessage(source)};
 const load=async options=>{
  const row=await localCache.prepare({...identity,variant:projectionKey(options)},()=>inspectMessage(source,options));
  if(!row.value||typeof row.value.structured!=='boolean'||!row.value.body)throw Error('显示缓存内容无效');
  if(generation===cacheGeneration)inspectionCache.restore([{key:inspectionKey(source,options),value:row.value}]);
  return row;
 };
 const row=await load(base);
 if(selected.playerName!==base.playerName||selected.showPsychology!==base.showPsychology){
  // Plain prose and numbered V3/Matrix inspection take no display options. Alias the
  // projection in memory; never create a second identical copy on disk.
  if(row.value.v3||row.value.structured===false){
   if(generation===cacheGeneration)inspectionCache.restore([{key:inspectionKey(source,selected),value:row.value}]);
  }else await load(selected);
 }
 return {inspection:row.value,viewState:row.view,save:state=>generation===cacheGeneration?localCache.saveView(identity,state):undefined};
}
function inspectUncached(source,options) {
    const partial=publicFragment(source);
    if(partial){
        const {body,paragraphs,fragment}=partial;
        return {structured:false,fragment,body:{value:body,paragraphs:{value:paragraphs},count:attempt(()=>countBody(paragraphs.map(p=>p.raw).join('\n\n'),'字'))},journey:{value:null},actions:{value:[]}};
    }
    const displayStats={};
    try{source=displayStartReplySource(source,displayStats);
        if(isMatrixReply(source)){
            const reading=inspectMatrix(source);
            if(hasStoryBlockHeaders(reading.body?.value)){
                // An invalid layout must never make readable prose disappear.
                try{reading.body.layout=storyBlockLayout(reading.body.value,{tolerant:true});}catch{}
            }
            return {...reading,...displayStats};
        }
    }catch(error){const code=readerErrorCode(error);return {structured:true,body:{error:code},journey:{error:code},actions:{error:code},details:{error:code}};}
    if(isOnePassReply(source))return inspectOnePass(source);
    if(usesV3Reply(source))return inspectV3Message(source);
    if(typeof source!=='string'||source.length>2000000)return {structured:true,body:{error:'TISHA_OUTPUT_SIZE'},journey:{error:'TISHA_OUTPUT_SIZE'},actions:{error:'TISHA_OUTPUT_SIZE'}};
    const structured=isReplyMessage(source)||candidate(source);
    const body=structured?attempt(()=>extractXMLBody(displayReplySource(source))):{value:source};
    if(Object.hasOwn(body,'value')) {
        body.count=attempt(()=>countBody(body.value,'字'));
        body.paragraphs=attempt(()=>readParagraphs(body.value));
    }
    if(!structured)return {structured:false,body,journey:{value:null},actions:{value:[]}};
    const journey=attempt(()=>readJourney(source,options));
    const actions=attempt(()=>{
        const envelope=readPublicReplyEnvelope(source),next=readReplyBlock(envelope,'next');
        if(!Array.isArray(next?.actions)||next.actions.some(row=>!row||typeof row.text!=='string'||!row.text.trim()||typeof row.type!=='string'||typeof row.source!=='string'))throw Object.assign(Error(),{code:'TISYA_READER_ACTIONS_INVALID'});
        return next.actions.map(({text,type})=>({text,type}));
    });
    return {structured,body,journey,actions,details:attempt(()=>readReplyDetails(source))};
}

export function mountMessageReader(document, container, {source,message=null,phoneMessage=message,getPresentation=message=>document.defaultView?.Tisya?.presentation?.forMessage?.(message),formatBody,formatPreparedBody,getNativeDisplay,onChooseAction,getActionMode,setActionMode,initialTab='body',getMotion=()=>true,getExtraPlacement,library,highlight=[],getAppearance=()=>({}),getDisplay=()=>({}),getPlayerName=()=>null,onError=()=>{}}) {
    const data=inspectMessage(source,{showPsychology:getDisplay().显示角色心理===true,playerName:getPlayerName()});
    // One public display pass owns both tabs. Formatting this prepared copy must
    // not apply the card's rules again, including after an async record lookup.
    let display=null,displayError=null;try{if(data.structured)display=getNativeDisplay?.()??null;}catch(error){displayError=error;onError(error);}
    const projectedBody=typeof display?.body==='string'?display.body:null,preparedFormat=formatPreparedBody??formatBody;
    let alive=true,actionChoice=null,extraView=null,extraState=null,bodyView=null,bodyState=null,activeTab=initialTab;const presentationContext=document.defaultView?.Tisya?.phone?.contextKey?.();let presentationOptions=(phoneMessage||source.includes('@record{')||projectedBody?.includes('@record{'))?{pending:true,projections:[],contextKey:presentationContext}:null;const bodyOptions=()=>presentationOptions?{...getAppearance('body'),presentation:{...presentationOptions,proseOnly:filter==='body',onError}}:getAppearance('body');const releasePresentation=value=>{try{Promise.resolve(value?.dispose?.()).catch(onError);}catch(error){onError(error);}};
    const make=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined&&text!==null)el.textContent=String(text);if(className)el.className=className;return el;};
    const note=text=>make('p',text,'tisya-note');
    const failure=(target,label,code)=>{const el=note(`${label}暂不可用。${readerErrorText(code)}`);el.setAttribute('role','status');target.append(el);};
    const tabs=make('div',null,'tisya-reader-tabs');tabs.setAttribute('aria-label','阅读内容');
    const panel=make('div',null,'tisya-reader-panel');panel.id='tisya-reader-panel';panel.setAttribute('role','region');
    const buttons=new Map();
    const chapter=library?.chapter;
    let filter=chapter?.filter??'all',appendix=null,navigation=null,chapterAbort=null,extensions=[];
    const single=chapter?.item;
    const include=(via,id)=>!single||single.via===via&&single.id===id;
    const chapterTabs=single?[]:chapter?[['body','阅读'],['chapters','目录'],['bookmarks','书签'],['journey','回合'],['checks','心声']]:
     [['body','正文'],...(library?[['chapters','目录'],['bookmarks','书签']]:[]),['journey','本回合'],...(onChooseAction?[['actions','行动']]:[]),['checks','心声与核验'],['extra','世界扩展']];
    for(const [key,label]of chapterTabs) {
        const b=make('button',label);b.type='button';b.dataset.readerTab=key;b.setAttribute('aria-controls',panel.id);
        if(chapter){
         tabs.classList.add('tisya-chapter-tabs');
         if(key==='checks'||key==='journey')b.setAttribute('aria-label',b.title=key==='checks'?'心声与核验':'本回合记录');
        }
        b.addEventListener('click',()=>render(key));tabs.append(b);buttons.set(key,b);
    }
    const proseStyle=make('style');proseStyle.textContent=proseStyles(getAppearance('body'))+replyControlsCSS+extraCSS+' .tisya-reader .tisya-action-mode-control{margin:0 0 12px}.tisya-reader .tisya-heart-host{margin:16px 0}.tisya-reader .tisya-heart-line{display:flex;align-items:center;gap:6px}.tisya-reader .emotion{flex:0 0 48px;width:48px;height:48px}.tisya-reader .tisya-heart-bubble{color:inherit;background:#15463c;border:1px solid #a3be9d4b;border-radius:20px}.tisya-reader .tisya-heart-dots{display:flex;justify-content:center;gap:4px}.tisya-reader .tisya-heart-dots i{width:4px;height:4px;border-radius:50%;background:#a3be9d4b}.tisya-reader .tisya-heart-dots .active{background:#dfc88d}.tisya-reader .tisya-audit-ledger{padding:8px}.tisya-reader .tisya-audit-bead{margin:8px 0}.tisya-reader .status-orb{margin-right:6px}';
    proseStyle.textContent+=readerStyles+chapterStyle;
    container.classList.add('tisya-reader');
    const background=make('div',null,'tisya-reader-scene');
    container.replaceChildren(proseStyle,background,...(single?[]:[tabs]),panel);
    const sheet=container.closest('.tisya-sheet');
    const disposeNovel=chapter?.novel&&sheet?mountNovel(sheet,chapter.shelf.preferences,make):null;
    if(single&&sheet)sheet.querySelector('header button').textContent='返回';
    let readerScene,storyDocument,reopenTimer;
    const seenEffects=new Set();
    const touch=mountReadingTouch(document,panel,{getDisplay,getMotion,blocked:()=>activeTab!=='body',onError});
    function updateScene(){
        const visible=activeTab==='body';
        background.hidden=!visible;
        if(visible)setReadingPalette(panel.style,getDisplay());
        if(!chapter?.novel&&visible&&!readerScene&&getDisplay().底图色调&&document.createElement('canvas').getContext('2d')){
            try{readerScene=mountAtmosphere(document,background,{playing:getMotion(),effects:getDisplay(),onError});}catch(error){onError(error);}
        }
        readerScene?.setPlaying(visible&&getMotion());
        if(!visible)touch.stop();
    }
    const field=(target,label,value)=>{if(value===null||value===undefined||value==='')return;const p=make('p');p.append(make('strong',label+'：'),make('span',value));target.append(p);};
    const scene=(target,value)=>{
        if(!value)return;
        if(value.title)target.append(make('h3',value.title));
        const time=[value.time?.start,value.time?.end].filter(Boolean).join(' — ');
        const meta=[time,...(value.places??[]),value.world].filter(Boolean).join(' · ');
        if(meta)target.append(note(meta));
    };
    const valueText=value=>typeof value==='string'?value:JSON.stringify(value);
    function renderBody(){
        if(data.fragment)panel.append(note(fragmentNotice(data.fragment)));
        if(data.body.error){failure(panel,'正文',data.body.error);return;}
        if(displayError)failure(panel,'正文正则',readerErrorCode(displayError));
        if(data.body.count.error)failure(panel,'字数',data.body.count.error);
        else panel.append(note(`${data.body.count.value} 字`));
        const text=make('div',null,'tisya-reader-body');
        try {
            const paragraphs=data.body.paragraphs.value??(highlight.length&&!data.structured?revisionParagraphs(source):null);
            const unmodified=!display?.nativeBody&&(projectedBody===null||projectedBody===paragraphs?.map(p=>p.raw).join('\n\n')&&!display.bodyRuns?.some(run=>run.ruleName));
            if(unmodified&&hasStoryBlockHeaders(data.body.value)){
                const tisya=document.defaultView?.Tisya,worldline=tisya?.worldlineWorkspace,registry=worldline?.registries.blocks??createBlockRegistry(),effectIds=new Set(tisya?.effects?.names??EFFECT_NAMES),options=bodyOptions();
                const mounted=mountStoryBlockDocument(document,text,data.body.value,{layout:data.body.layout,registry,effectIds,seen:seenEffects,effectRuntime:tisya?.effects,format:(value,block)=>formatProse(document,value,display?preparedFormat:formatBody,options,block),visible:false,onError});
                if(mounted){storyDocument=mounted;panel.append(text);mounted.setVisible(getMotion());return;}
            }
            if(projectedBody!==null){bodyView=mountBodyContent(document,text,{display,formatBody:preparedFormat,options:bodyOptions(),onError});if(bodyState)bodyView.restore(bodyState);}
            else if(paragraphs?.length)for(const p of paragraphs){
                const section=make('section',null,'tisya-reader-paragraph'),number=make('span',p.id,'tisya-paragraph-number'),content=make('div');
                number.hidden=true;number.setAttribute('aria-hidden','true');section.dataset.paragraph=p.id;content.innerHTML=formatProse(document,p.raw,formatBody,bodyOptions());section.append(number,content);text.append(section);
            }
            else text.innerHTML=formatProse(document,data.body.value,formatBody,bodyOptions());
            panel.append(text);
        } catch(error) {failure(panel,'正文排版',readerErrorCode(error));onError(error);}
    }
    function renderJourney(){
        if(data.journey.error){failure(panel,'回合记录',data.journey.error);return;}
        const view=data.journey.value;
        panel.append(note('记录对应所选消息这一回合。'));
        for(const row of view?.diagnostics??[])panel.append(note(`${row.section}${row.row?'第 '+row.row+' 条':''}：${readerErrorText(row.code)}`));
        const compatibility=journeyCompatibilityText(view);if(compatibility){const info=make('details',null,'tisya-record-compatibility');info.append(make('summary','旧记录兼容'),note(compatibility));panel.append(info);}
        if(!view||!view.memories.length&&!view.characters.some(c=>c.cognition.length||c.psychology.length)&&!view.player&&!view.changes.length){panel.append(note(journeyEmptyText));return;}
        for(const memory of view.memories){
            const card=make('article',null,'tisya-reader-card');scene(card,memory.scene);
            field(card,'在场',memory.participants.join('、'));if(memory.summary)card.append(make('p',memory.summary));
            if(memory.quote){const details=make('details'),summary=make('summary','原文 · '+memory.quote.reference);details.append(summary,make('blockquote',memory.quote.text));card.append(details);}
            if(memory.results.length){const list=make('ul');memory.results.forEach(result=>list.append(make('li',result)));card.append(list);}
            field(card,'影响',memory.impact);if(memory.tags.length)card.append(note(memory.tags.join(' · ')));panel.append(card);
        }
        for(const character of [...(view.player?[view.player]:[]),...view.characters]){
            if(!character.cognition.length&&!character.psychology.length)continue;
            const card=make('article',null,'tisya-reader-card');card.append(make('h3',character.name));
            for(const record of character.cognition){card.append(make('p',record.content));field(card,record.certainty||'来源',record.source);}
            for(const record of character.psychology){field(card,'内心',record.content);field(card,'依据',record.evidence);}
            panel.append(card);
        }
        if(view.changes.length){panel.append(make('h3','本回合变动'));for(const change of view.changes){
            const card=make('article',null,'tisya-reader-card');card.append(make('h4',`${change.object} · ${change.field}`),note(change.kind==='setting'?'设定变动':'状态变动'));
            if(change.hasOldValue)field(card,'此前',valueText(change.oldValue));
            if(change.deleted)card.append(make('p','已移除'));
            else if(change.hasNewValue)field(card,'此后',valueText(change.newValue));
            field(card,'原因',change.reason);panel.append(card);
        }}
    }
    function renderActions(){
        if(data.actions.error){failure(panel,'行动建议',data.actions.error);return;}
        if(!data.actions.value.length){panel.append(note('本条没有行动建议。'));return;}
        panel.append(note('点选后填入输入框，发送前可以继续修改。'));
        actionChoice=mountActionChoice(document,panel,{rows:data.actions.value,onChoose:onChooseAction,getMode:getActionMode,setMode:setActionMode});
    }
    let drawId=0;
    function rowButton(label,action){
        const button=make('button',label,'tisya-reader-link');
        button.type='button';
        button.onclick=async()=>{try{await action();}catch(e){onError(e);}};
        return button;
    }
    function releaseChapter(){
     storyDocument?.dispose();storyDocument=null;
     chapterAbort?.abort();chapterAbort=null;
     for(const ui of extensions.splice(0))ui?.dispose?.();
     appendix=navigation=null;
    }
    const isActive=id=>alive&&id===drawId;
    function showChapters(){
        if(chapter){
         chapterAbort=new AbortController();
         extensions.push(mountChapterDirectory(panel,{...chapter,filter,onFilter:value=>{filter=value},signal:chapterAbort.signal,onError}));
         return;
        }
        const rows=library.chapters();
        for(const row of rows){
            const button=rowButton('第 '+row.floor+' 层　'+row.title,row.open);
            if(row.active)button.setAttribute('aria-current','page');
            panel.append(button);
        }
        if(!rows.length)panel.append(note('还没有可阅读的楼层。'));
    }
    async function showBookmarks(id){
        panel.append(note('正在读取书签…'));
        try{
            const entries=await library.bookmarks();
            if(!alive||drawId!==id)return;
            panel.replaceChildren();
            if(!entries.length)panel.append(note('长按聊天正文，选择「选段收藏」，可一次收藏多段。'));
            for(const row of entries){
                const card=make('article',null,'tisya-reader-card');
                const label='第 '+row.floor+' 层　'+row.paragraphs.map(p=>'P'+p.id).join(' · ');
                card.append(row.open?rowButton(label+'　回到原文',row.open):note(label+'　原文已变化，保留收藏时的摘录'));
                for(const p of row.paragraphs)card.append(make('p',p.text,'tisya-reader-excerpt'));
                card.append(rowButton('移除书签',async()=>{await row.remove();if(alive&&drawId===id)render('bookmarks');}));
                panel.append(card);
            }
        }catch(e){if(alive&&drawId===id)panel.replaceChildren(note(e.message));}
    }
    function locate(id){
        if(!highlight.length)return;
        const found=[...panel.querySelectorAll('[data-paragraph]')].filter(n=>highlight.includes(Number(n.dataset.paragraph.replace(/^P/,''))));
        for(const n of found)n.classList.add('tisya-reader-located');
        if(found.length)document.defaultView.requestAnimationFrame(()=>{if(alive&&drawId===id)found[0].scrollIntoView?.({block:'center'});});
        else panel.prepend(note('当前排版无法精确定位段落，已打开原楼层。'));
    }
    function addAudience(id){
     if(!isActive(id)||!appendix||!chapter.mountAudience||presentationOptions?.pending)return;
     if(filter!=='body'&&filter!=='all'&&presentationOptions&&!appendix.hasAttribute('data-records')){
      appendix.dataset.records='ready';
      for(const [i,request] of chapterRecords(presentationOptions).entries()){
       if(!include('record',i)||!accepts(request.kind))continue;
       const card=renderPresentation(request,presentationOptions);
       if(card)part(request.kind,presentationName(request.kind)).innerHTML=card;
      }
     }
     if(single)return;
     for(const kind of presentationOptions?.audienceEntries??[]){
      if(!['forum','danmaku'].includes(kind)||!accepts(kind)||appendix.querySelector('[data-chapter-reader="'+kind+'"]'))continue;
      const target=part(kind);
      target.dataset.chapterReader=kind;
      function current(){
       if(!isActive(id)||!target.isConnected)throw Error('本章已关闭。');
       chapter.shelf.guard(chapter.token);
      }
      Promise.resolve().then(()=>{current();return chapter.mountAudience(target,chapter.token,kind,current)}).then(ui=>{
       if(!isActive(id))ui?.dispose?.();else extensions.push(ui);
      },()=>{if(isActive(id))target.textContent='该项内容已变化，请重新打开章节。'});
     }
    }
    function accepts(kind){return filter==='all'||filter==='extras'||filter==='type:'+kind}
    function part(kind,label){
     const section=make('section',null,'tisya-chapter-extension'),target=make('div');
     section.dataset.chapterType=kind;
     section.append(make('h3',label||chapter.shelf.names.get(kind)||kind),target);
     appendix.append(section);return target;
    }
    async function showChapter(id){
     const {shelf,token}=chapter,here=shelf.at(token);
     chapterAbort=new AbortController();
     const signal=chapterAbort.signal;
     try{
      shelf.guard(token);
      const heading=make('div',null,'tisya-chapter-heading');
      panel.append(heading);
      if(filter==='all'||filter==='body'){renderBody();locate(id)}
      appendix=make('div');panel.append(appendix);
      if(filter!=='body'){
       if(data.structured&&!displayError){
        for(const [i,{type,row}] of publicExtensionFields(source,display,document).entries()){
         if(!include('field',i)||!accepts(type))continue;
         if(type==='phone'){
          if(appendix.querySelector('[data-chapter-type=phone]'))continue;
          const target=part('phone');
          target.textContent='正在读取当时的手机记录…';
          Promise.resolve().then(()=>chapter.readPhone?.(token.message)).then(records=>{
           if(!isActive(id))return;
           shelf.guard(token);
           target.replaceChildren();
           if(!records?.length)target.textContent='本章没有可核对的手机记录。';
           for(const record of records??[])target.append(make('b',record.label),make('p',record.text));
          }).catch(()=>{if(isActive(id))target.textContent='无法核对本章手机记录。'});
          continue;
         }
         const target=part(type);
         extensions.push(mountWorldExtra(document,target,{source,structured:true,display:{extraPanels:[row]},
          formatBody:display?preparedFormat:formatBody,onError,historical:true,forumTopic:single?.forumTopic}));
        }
       }
       addAudience(id);
       const extra=await shelf.extras(token);
       if(!isActive(id))return;
       for(const [i,item] of (extra?.items??[]).entries())if(include('bulletin',i)&&accepts(item.kind)){
        part(item.kind,item.label).append(make('p',item.text));
       }
      }
      await shelf.load(signal);
      if(!isActive(id))return;
      shelf.guard(token);
      if(!here){heading.remove();return}
      const rows=shelf.select(filter);
      const focus=filter.startsWith('type:')?shelf.names.get(filter.slice(5)):filter==='body'?'正文':filter==='extras'?'扩展':'';
      heading.append(make('small','第 '+here.ordinal+' 章　·　第 '+here.floor+' 层'+(focus?'　·　'+focus:'')),make('strong',here.title));
      if(here.time||here.place)heading.append(make('small',[here.time,here.place].filter(Boolean).join('　')));
      if(!single&&rows.includes(here)){
       navigation=chapterNav(panel,rows,rows.indexOf(here),row=>shelf.open(row,filter),onError);
       panel.append(navigation);
      }
      if(filter!=='all'&&filter!=='body'&&!appendix.childElementCount&&!presentationOptions?.pending)appendix.append(note('本章暂无可读取的对应内容。'));
     }catch(e){if(isActive(id)){panel.replaceChildren(note('章节已变化或无法读取，请重新打开。'));releaseChapter();onError(e)}}
    }
    function render(key){
        if(!alive)return;if(key==='body'&&activeTab==='body'&&bodyView){bodyView.refresh(bodyOptions());return;}
        releaseChapter();activeTab=key;updateScene();actionChoice?.dispose();actionChoice=null;if(extraView){extraState=extraView.capture();extraView.dispose();extraView=null;}if(bodyView){bodyState=bodyView.capture();bodyView.dispose();bodyView=null;}panel.replaceChildren();
        for(const [id,b]of buttons)b.setAttribute('aria-pressed',String(id===key));
        panel.setAttribute('aria-label',buttons.get(key)?.textContent??single?.label??'阅读');
        const id=++drawId;
        if(key==='chapters')showChapters();
        else if(key==='bookmarks')showBookmarks(id);
        else if(key==='body'){if(chapter)void showChapter(id);else{renderBody();locate(id);}}else if(key==='journey')renderJourney();else if(key==='actions')renderActions();else if(key==='extra'){extraView=mountWorldExtra(document,panel,{positions:getExtraPlacement?.(),source,structured:data.structured,formatBody:display?preparedFormat:formatBody,display,displayError,onError});extraView.restore(extraState);}else {if(data.details?.error)failure(panel,'心声与核验',data.details.error);else if(data.details?.value){const value=data.details.value;if(value.heartDiagnostic)panel.append(note(value.heartDiagnostic));mountHeartBlock(document,panel,value.taskHeart,{label:'开篇心声'});mountAuditBlock(document,panel,value.audit);mountHeartBlock(document,panel,value.nextHeart,{label:'收篇心声'});if(!value.taskHeart.items.length&&!value.nextHeart.items.length)panel.append(note('本条心声为关闭或沉默。'));}else panel.append(note('本条没有心声与核验区块。'));}
        panel.scrollTop=0;
    }
    render(buttons.has(initialTab)?initialTab:'body');
    if(presentationOptions){const raw=phoneMessage?.mes;Promise.resolve().then(()=>phoneMessage?getPresentation(phoneMessage):null).then(value=>{
      if(!alive||phoneMessage&&phoneMessage.mes!==raw){releasePresentation(value);return;}const current=document.defaultView?.Tisya?.phone?.contextKey?.();if(current&&presentationContext&&current!==presentationContext){releasePresentation(value);return;}
      releasePresentation(presentationOptions);presentationOptions=value??{projections:[],contextKey:presentationContext};if(activeTab==='body'){
       if(chapter&&bodyView){bodyView.refresh(bodyOptions());addAudience(drawId);}
       else if(chapter&&filter!=='all'&&filter!=='body')addAudience(drawId);
       else{const scroll=panel.scrollTop;render('body');panel.scrollTop=scroll;}
      }
    },error=>{if(!alive)return;onError(error);presentationOptions={projections:[],contextKey:presentationContext};if(activeTab==='body')render('body');}).catch(onError);}
    const stop=chapter?.subscribe?.(()=>{
     if(!alive)return;
     alive=false;drawId++;touch.stop();readerScene?.setPlaying(false);releaseChapter();bodyView?.dispose();bodyView=null;
     releasePresentation(presentationOptions);presentationOptions=null;
     for(const b of buttons.values())b.disabled=true;
     panel.replaceChildren(note('存档已更新，正在重读本章…'));
     // An automatic chat-book bind can finish after the first paint. Retire
     // old leases immediately and reopen only if the same reply is still live.
     const stale=()=>panel.replaceChildren(note('章节已变化，请重新打开。'));
     if(single||!chapter.reopen)return stale();
     reopenTimer=setTimeout(()=>{
      if(panel.isConnected)Promise.resolve().then(()=>chapter.reopen(activeTab,filter,highlight)).catch(stale);
     },60);
    });
    return {dispose(){alive=false;disposeNovel?.();clearTimeout(reopenTimer);stop?.();releaseChapter();touch.dispose();readerScene?.dispose();releasePresentation(presentationOptions);actionChoice?.dispose();extraView?.dispose();bodyView?.dispose();bodyView=null;bodyState=null;container.replaceChildren();buttons.clear();}};
}

function mountNovel(sheet,preferences,make){
 const header=sheet.querySelector('header'),control=make('div',null,'tisya-reading-type');
 if(!header||!preferences)return;
 sheet.classList.add('tisya-novel');
 const close=header.querySelector(':scope > button'),previous=close?.textContent;
 if(close)close.textContent='返回';
 header.insertBefore(control,close);
 function command(label,title,run){
  const b=make('button',label);b.type='button';b.setAttribute('aria-label',title);
  b.onclick=()=>{run();apply()};control.append(b);return b;
 }
 const down=command('小','减小字号',()=>preferences.size--);
 const up=command('大','增大字号',()=>preferences.size++);
 const paper=command('纸色','切换纸色和夜读',()=>{preferences.paper=!preferences.paper});
 function apply(){
  sheet.style.setProperty('--reading-size',preferences.size+'px');
  down.disabled=preferences.size<=15;up.disabled=preferences.size>=28;
  sheet.classList.toggle('tisya-paper',preferences.paper);
  paper.textContent=preferences.paper?'夜读':'纸色';
 }
 apply();
 return ()=>{
  control.remove();
  if(close)close.textContent=previous;
  sheet.classList.remove('tisya-novel','tisya-paper');
  sheet.style.removeProperty('--reading-size');
 };
}
