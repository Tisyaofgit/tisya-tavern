import {createTagRegistry,preferenceExtensionPacks} from './tag-system.mjs';
import {presentMainProposal} from './proposal-presentation.mjs';
import {mainProposalRows} from './main-proposals.mjs';

// Compare the unabridged evidence, never the shortened card text. A shared
// quote is a reason to review two drafts together, not permission to merge.
function evidenceKey(v){
 const quote=String(v.evidence_quote??'').normalize('NFKC').replace(/[「」“”『』"]/gu,'').replace(/\s+/gu,'');
 // An extra sentence after an existing quote is common. Match only a
 // complete, sufficiently distinctive opening sentence in the same scope.
 const first=quote.match(/^.{16,}?[。!?\n]/u)?.[0]??quote;
 return first&&JSON.stringify([v.scope_type??'story',v.owner_type??'user',v.subject_ref??'',first]);
}
function rejectedProposals(state){
 const rejected=[],branch=state?.runtime?.scope?.branch_ref??'main';
 for(const source of Object.values(state?.runtime?.sources??{})){
  if(source.branch!==branch)continue;
  for(const warning of source.settlement?.proposals?.warnings??[]){
   const messages=[];
   for(const issue of warning.error?.details?.issues??[]){
    const table=state.schema?.[issue.tableId],field=table?.fields?.find(f=>f.key===issue.field);
    if(issue.code!=='ENUM_VALUE'||!field||!issue.tableId.startsWith('T_PROP_'))continue;
    const options=field.enum??field.options;
    if(Array.isArray(options))messages.push(table.label+' · '+field.label+'「'+String(issue.rawValue??'').slice(0,48)+'」不在可选值中。可选 '+options.join('、')+'。');
   }
   rejected.push({title:String(source.title??'').split('|')[0].slice(0,64),messages:messages.length?messages:['提案未通过表单校验，原答已保留。']});
  }
 }
 return rejected.reverse();
}
export async function readPreferenceAudit(service){
 const [story,global]=await Promise.all([service.readDatabase(),service.readGlobalPreferences?.()??Promise.resolve(null)]),active=[],disabled=[],waiting=[];
 for(const [scope,bundle]of[['story',story],['global',global]]){
  if(!bundle?.state)continue;
  for(const [id,row]of Object.entries(bundle.state.tables?.T_PREF_SCOPES??{})){
   const v=row.values;
   if(!v||['extension_pack','projection_setting','workshop_pack','native_plugin'].includes(v.owner_type))continue;
   const list=['pending','用户确认候选'].includes(v.confirmation_state)?waiting:v.enabled===false?disabled:active;
   list.push({id,scope,name:v.name||v.tag_id||'自定义偏好',state:v.confirmation_state,text:v.compiled_directive,
    evidence:v.evidence_quote,tag:v.tag_id,subject:v.subject_ref,kind:v.scope_type,strength:v.strength});
  }
 }
 const rows=mainProposalRows(story?.state,{pendingOnly:true});
 const used=new Set(),counts=new Map();
 for(const record of Object.values(story?.state?.tables?.T_PREF_SCOPES??{})){
  const v=record.values;
  if(v?.enabled===true&&['用户明确','confirmed'].includes(v.confirmation_state))used.add(evidenceKey(v));
 }
 for(const row of rows)if(row.tableId==='T_PROP_PREFERENCES'){
  const key=evidenceKey(row);if(key)counts.set(key,(counts.get(key)??0)+1);
 }
 const runtime=story?.state?.runtime,branch=runtime?.scope?.branch_ref??'main';
 const repeatedEvidence=Object.values(runtime?.sources??{}).filter(r=>r.branch===branch)
  .reduce((n,r)=>n+(r.settlement?.proposals?.repeatedEvidence??0),0);
 const pending=rows.map(row=>{
  const key=row.tableId==='T_PROP_PREFERENCES'&&evidenceKey(row);
  const repeated=key&&used.has(key)?'这句反馈已有启用中的偏好。请核对内容和强度。':
   counts.get(key)>1?'多条待确认偏好引用了同一句反馈。请对照后选择。':'';
  return {...presentMainProposal(row),repeated,
  id:row.recordId,table:row.tableId.replace('T_PROP_','').toLowerCase(),name:row.name,instruction:row.review_instruction,
  redraw:row.proposal_status==='redraw_pending'};
 });
 const packs=[...preferenceExtensionPacks(global?.state??{}),...preferenceExtensionPacks(story?.state??{})],uniquePacks=[...new Map(packs.map(pack=>[pack.manifest?.package??pack.manifest?.name??pack.manifest?.id??pack,pack])).values()],count=key=>uniquePacks.reduce((sum,pack)=>sum+(Array.isArray(pack[key])?pack[key].length:0),0);
 const tags={packs:uniquePacks.length,poles:count('poles'),axes:count('axes'),corpora:count('corpora'),techniques:count('techniques'),chains:count('chains'),tags:count('tags')};
 const version=db=>({contextKey:db?.contextKey,expectedRevision:db?.revision});
 return {active,disabled,pending,waiting,tags,repeatedEvidence,rejected:rejectedProposals(story?.state),story:version(story),global:version(global)};
}

export function mountPreferenceAudit(document,root,{service,onOpenPreferences=()=>{},redraw,lazy=false,
 onCount=()=>{},owner=()=>null,changed=()=>{},canReview=()=>true}={}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn,cls)=>{const n=el('button',text,cls);n.type='button';n.onclick=fn;return n;};
 const summary=el('section',null,'tisya-preference-audit'),status=el('p'),search=el('input'),list=el('div');
 const heading=el('h3'),hint=el('p'),folds=new Set(),drafts=new Map();
 search.type='search';search.placeholder='搜索名称、标签、证据';search.setAttribute('aria-label','搜索偏好');
 status.setAttribute('aria-live','polite');
 summary.append(heading,hint,search,status,list,button('打开世界偏好与四极标签',onOpenPreferences));
 root.append(summary);
 let ticket=0,alive=true,busy=false,lastKey;
 const cardKeys=new WeakMap();
 // Capture the first visible record immediately before replacing the list.
 // Labels can repeat. Preserve the same record even if a preceding row vanishes.
 function keepPosition(){
  const panel=root.closest('#tisya-turn-review-panel');
  if(!panel||panel.hidden||root.hidden||!panel.scrollTop)return;
  const top=panel.scrollTop,bounds=panel.getBoundingClientRect(),active=document.activeElement;
  const focused=list.contains(active)&&active.tagName==='TEXTAREA';
  const first=focused?active.closest('article'):[...list.querySelectorAll('article:not([hidden])')].find(card=>{
   const rect=card.getBoundingClientRect();return rect.bottom>bounds.top&&rect.top<bounds.bottom&&rect.height>0;
  });
  const id=cardKeys.get(first),y=first?.getBoundingClientRect().top;
  const selection=focused&&[active.selectionStart,active.selectionEnd];
  return ()=>{
   const same=id&&[...list.querySelectorAll('article:not([hidden])')].find(card=>cardKeys.get(card)===id);
   const rect=same?.getBoundingClientRect();
   if(rect?.height&&selection){
    const input=same.querySelector('textarea');
    input?.focus({preventScroll:true});input?.setSelectionRange(...selection);
   }
   panel.scrollTop=rect?.height?panel.scrollTop+rect.top-y:top;
  };
 }
 const fold=(key,label)=>{
  const d=el('details');d.append(el('summary',label));d.open=folds.has(key);
  d.ontoggle=()=>{if(list.contains(d))d.open?folds.add(key):folds.delete(key);};return d;
 };
 function filter(){
  const q=search.value.trim().toLowerCase();
  for(const row of list.querySelectorAll('article'))row.hidden=!row.textContent.toLowerCase().includes(q);
  for(const group of list.querySelectorAll('[data-filter-group]')){
   group.hidden=!!q&&!group.querySelector('article:not([hidden])');if(q&&!group.hidden)group.open=true;
  }
 }
 search.oninput=filter;
 function suspend(reset=false){
  ticket++;list.replaceChildren();status.textContent=heading.textContent=hint.textContent='';
  if(reset){drafts.clear();folds.clear();search.value='';lastKey=null;}
 }
 async function refresh(expectedKey){
  const at=++ticket,host=owner(),current=()=>alive&&at===ticket&&host===owner();
  if(lastKey!==expectedKey)suspendView();
  function suspendView(){drafts.clear();folds.clear();list.replaceChildren();search.value='';status.textContent='';lastKey=expectedKey;}
  try{
   if(!service.readDatabase){status.textContent='当前无法读取偏好。';onCount(null);return;}
   const data=await readPreferenceAudit(service);
   if(!current())return;
   if(expectedKey!=null&&data.story.contextKey!==expectedKey){suspend(true);return;}
   const restore=keepPosition();
   const count=data.pending.length+data.waiting.length;
   const keys=new Set(data.pending.map(p=>JSON.stringify([p.tableId,p.id])));
   for(const key of drafts.keys())if(!keys.has(key))drafts.delete(key);
   onCount(count);heading.textContent='待确认 · '+count;
   hint.textContent=count?[data.pending.length?data.pending.length+' 条待审提案':'',data.waiting.length?data.waiting.length+' 条候选':''].filter(Boolean).join(' · ')+'，采用后才会生效。':'';
   list.replaceChildren();
   async function act(fn,message,key){
    if(busy||!current())return;
    if(!canReview()){status.textContent='请先保存归档草稿，再处理偏好。';return;}
    busy=true;status.textContent='正在处理…';
    try{
     await fn();if(!alive||host!==owner()||lastKey!==expectedKey)return;
     drafts.delete(key);await changed();
     if(!alive||host!==owner()||lastKey!==expectedKey)return;
     if(at===ticket)await refresh(expectedKey);
     if(alive&&host===owner()&&lastKey===expectedKey)status.textContent=message;
    }catch(error){if(current())status.textContent=error.message;}
    finally{busy=false;}
   }
   for(const item of data.pending){
    const id={tableId:item.tableId,recordId:item.id,...data.story},key=JSON.stringify([item.tableId,item.id]);
    const card=el('article',null,'review-paper'),actions=el('div',null,'review-actions');
    cardKeys.set(card,key);
    card.append(el('small',[item.kind,item.operation,item.status].filter(Boolean).join(' · ')),el('h4',item.title),
     el('small',[item.scope,item.owner,item.subject,item.strength].filter(Boolean).join(' · ')));
    if(item.repeated)card.append(el('p',item.repeated,'review-hint'));
    if(item.preview)card.append(el('p',item.preview));
    if(item.tags.length)card.append(el('p',item.tags.join(' · ')));
    const source=fold(key+'source','查看依据与来源');
    source.append(el('p',item.evidence||'未提供摘录'),el('small',[item.source,item.event].filter(Boolean).join(' · ')));
    const advanced=fold(key+'advanced','核对提案字段');
    for(const [label,value]of item.advanced)advanced.append(el('p',label+'　'+(typeof value==='object'?JSON.stringify(value):value)));
    const back=fold(key+'back','打回修改'),instruction=el('textarea');
    instruction.value=drafts.get(key)??item.instruction??'';instruction.setAttribute('aria-label','修正指令');
    instruction.oninput=()=>drafts.set(key,instruction.value);
    const review=(action,msg)=>act(()=>service.reviewMainProposal({...id,action,instruction:instruction.value}),msg,key);
    actions.append(button('采用',()=>review('accept','已采用。'),'review-primary'),button('拒绝',()=>review('reject','已拒绝。')));
    back.append(instruction,button('确认打回',()=>review('redraw','已打回，等待重绘。')));
    if(item.redraw&&redraw)actions.append(button('专项重绘',()=>act(()=>redraw(id),'已重绘，请重新确认。',key)));
    card.append(source,advanced,actions,back);list.append(card);
   }
   function preference(row,group,mode){
    const card=el('article',null,mode==='waiting'?'review-paper':'review-pref-row');
    cardKeys.set(card,JSON.stringify(['scope',row.scope,row.id]));
    const global=row.scope==='global',version=data[row.scope],action=global?'commitGlobalPreferences':'commitDatabase';
    const save=(values,msg)=>act(()=>service[action]({...version,operationId:'preference-review:'+crypto.randomUUID(),
     changes:[{tableId:'T_PREF_SCOPES',recordId:row.id,...(values?{values}:{remove:true})}],source:{kind:'preference-editor'}}),msg);
    card.append(el('small',[global?'全局':'本故事',row.subject,row.tag,row.strength].filter(Boolean).join(' · ')),el('h4',row.name));
    if(row.text)card.append(el('p',row.text));
    if(row.evidence)card.append(el('p','原话　'+row.evidence));
    if(mode==='waiting'){
     const actions=el('div',null,'review-actions');
     actions.append(button('确认并启用',()=>save({confirmation_state:'用户明确',enabled:true},'已确认并启用。'),'review-primary'),
      button('移除候选',()=>{if(document.defaultView.confirm('移除这条尚未确认的'+(global?'全局':'本故事')+'候选及其原话？'))return save(null,'已移除候选。');}));
     card.append(actions);
    }
    else card.append(button(mode==='active'?'停用':'启用',()=>save({enabled:mode!=='active'},'已更新偏好。')));
    group.append(card);
   }
   for(const row of data.waiting)preference(row,list,'waiting');
   if(data.repeatedEvidence)list.append(el('p','本分支有 '+data.repeatedEvidence+' 条新增偏好重复引用了上一轮反馈。原答已保留，未再次列入待确认。','review-hint'));
   if(data.rejected.length){
    const rejected=fold('rejected','未收录的提案 · '+data.rejected.length+' 轮');
    rejected.open=true;
    for(const item of data.rejected){
     const card=el('article',null,'review-paper');
     card.append(el('h4',item.title||'提案未收录'),...item.messages.map(text=>el('p',text)));
     rejected.append(card);
    }
    list.append(rejected);
   }else if(!count)list.append(el('p','没有待确认的偏好。'));
   for(const [mode,label]of [['active','已启用'],['disabled','已停用']]){
    const d=fold(mode,label+' · '+data[mode].length);d.dataset.filterGroup='';
    for(const row of data[mode])preference(row,d,mode);
    if(!data[mode].length)d.append(el('p','暂无记录。'));list.append(d);
   }
   const details=fold('trace','四极与记忆召回'),result=el('div');
   const tags=data.tags;
   details.append(el('p','本地词组最多 70 分，四极契合最多 20 分，已确认的标签偏好最多 10 分。缺少依据的项目不加分。'),
    el('small','扩展包 '+tags.packs+' · 四极轴 '+tags.axes+' · 标签 '+tags.tags+' · 语料 '+tags.corpora+' · 技法 '+tags.techniques+' · 执行链 '+tags.chains));
   const legend=el('div',null,'review-axes'),registry=createTagRegistry();
   for(const group of registry.axes.values()){
    const pair=axis=>[axis.negative,axis.positive].map(id=>registry.poles.get(id).label).join(' · ');
    const cell=el('div');cell.append(el('strong',group.label),el('div',pair(group.x)),el('div',pair(group.y)));legend.append(cell);
   }
   details.append(legend);
   if(service.previewRecall){
    const preview=button('用最近一次输入试算',async()=>{
     if(!current()||preview.disabled)return;
     preview.disabled=true;result.textContent='正在核对可见的归档原文…';
     try{
      const trace=await service.previewRecall();if(!current())return;
      if(!trace){result.textContent='当前聊天还没有可用的输入。';return;}
      if(trace.contextKey!==data.story.contextKey||trace.revision!==data.story.expectedRevision){result.textContent='存档已变化，请重新打开。';return;}
      result.textContent=trace.enabled?'当前试算 · '+trace.candidates+' 条候选，选中 '+trace.picked.length+' 段。':'未开启记忆原文召回。';
      for(const r of trace.picked){
       const line=el('section',null,'review-pref-row');
       line.append(el('strong','第 '+r.floor+' 层 · 第 '+r.number+' 段　'+r.score+' 分'),
        el('p',r.kind+' '+r.semantic+'　四极 +'+r.shape+'　偏好 +'+r.preference));
       if(r.style)line.append(el('small',r.style+' · '+r.axes.map(x=>x.label+' '+x.value+'／中心 '+x.center).join('，')));
       if(r.tagLabel)line.append(el('p','采用的标签　'+r.tagLabel));
       result.append(line);
      }
     }catch(e){if(current())result.textContent=e.message;}finally{preview.disabled=false;}
    });
    details.append(preview,result);
   }
   list.append(details);filter();restore?.();
  }catch(error){if(current()){list.replaceChildren();status.textContent=error.message;onCount(null);}}
 }
 if(!lazy)void refresh();
 return {refresh,suspend,dispose(){alive=false;suspend(true);summary.remove();}};
}
