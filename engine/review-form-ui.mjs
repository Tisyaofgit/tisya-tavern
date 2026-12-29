import {decimal} from './common.mjs';
import {editReviewDocument} from './review-form-document.mjs';

export function mountReviewFormEditor(document,{service,onChange,onError}){
 const root=document.createElement('div');root.className='tisya-review-form-editor';
 const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;};
 const titles={cells:'本轮状态更新',archive:'本轮记忆归档'};
 const text=value=>value===undefined?'尚未填写':value===null?'明确无':typeof value==='object'?JSON.stringify(value):String(value);
 let ticket=0,job=Promise.resolve(),models=null,changes={},blocks={},errors=new Map(),visibleIssues=[];
 const clockWarnings=new WeakMap();
 function render(readonly){
  const revision=ticket;
  root.replaceChildren();root.inert=false;
  for(const channel of ['cells','archive']){
   const section=el('section');section.className='tisya-review-form-channel';section.append(el('h3',titles[channel]));
   const model=models[channel];changes[channel]={};
   const update=(next=changes[channel])=>{
    if(revision!==ticket||readonly)return false;
    try{const value=editReviewDocument(model,next);changes[channel]=next;errors.delete(channel);blocks[channel]=value;onChange({...blocks});return true;}
    catch(error){if(next===changes[channel])errors.set(channel,error);onError(error);return false;}
   };
   if(!model.groups.length)section.append(el('p',channel==='cells'?'本轮没有状态更新。':'本轮没有新增记忆。'));
   for(const [groupIndex,group]of model.groups.entries()){
    const card=el('details');card.className='tisya-review-record';card.dataset.heading=group.heading??'';card.open=groupIndex===0||group.rows.some(row=>row.error);
    const summary=el('summary',group.title),count=el('small',group.rows.filter(row=>!row.hidden).length+' 项变化');summary.append(count);card.append(summary);
    const warnings=new Set();
    for(const row of group.rows){
     if(row.hidden)continue;
     if(row.sceneClock){
      const warning=el('div',null,'tisya-review-clock-row'),key='omit:'+row.start;
      warning.dataset.heading=group.heading;warning.dataset.channel=channel;
      clockWarnings.set(warning,row.error);
      const label=row.sceneClock.label,heading=el('strong',label+' · 第 '+row.sceneClock.number+' 行');
      const hint=el('small'),action=el('button');
      const refresh=()=>{
       const omitted=changes[channel][key]===true;
       warning.classList.toggle('is-omitted',omitted);
       hint.textContent=omitted?'这行只留在原消息中，其他字段照常保存。':'此项由时间锚点计算，不能直接填写。';
       action.textContent=omitted?'撤销跳过':'仅保留原文';
       action.setAttribute('aria-label',label+' · '+action.textContent);
      };
      action.type='button';action.disabled=readonly;
      action.onclick=()=>{
       if(readonly||ticket!==revision)return;
       if(update({...changes[channel],[key]:!changes[channel][key]}))refresh();
      };
      refresh();warning.append(heading,el('span',row.raw),hint);
      if(!readonly)warning.append(action);
      card.append(warning);continue;
     }
     if(row.error){if(warnings.has(row.error))continue;warnings.add(row.error);const warning=el('p',row.error);warning.className='tisya-review-field-warning';card.append(warning);continue;}
     const field=el('label'),name=el('strong',(row.recordName?row.recordName+' · ':'')+row.label),control=el(row.options?'select':row.type==='LONG_TEXT'||row.value.length>90?'textarea':'input');
     field.className='tisya-review-value-field';field.dataset.channel=channel;field.dataset.field=row.key;field.dataset.recordId=row.recordId??'';field.dataset.heading=group.heading??'';control.setAttribute('aria-label',titles[channel]+' · '+row.label);control.disabled=readonly;
     if(row.options){for(const value of [...new Set([row.value,...row.options])]){const valid=row.options.includes(value),opt=el('option',valid?value:value+'（待核对）');opt.value=value;opt.disabled=!valid;control.append(opt);}}
     control.value=row.value;control.dataset.field=row.key;
     if(['NUMBER','INTEGER'].includes(row.type))control.inputMode='decimal';
     if(row.previous===undefined&&!row.previousDisplay)name.append(el('small','新值','tisya-review-current-badge'));
     else name.append(el('small',row.previousDisplay??'旧：'+text(row.previous),'tisya-review-previous-value'));
     const effect=el('small');effect.className='tisya-review-field-effect';
     const updateEffect=()=>{
      const value=control.value,m=row.delta&&/^([+\-*/])\s*([+-]?\d+(?:\.\d+)?)$/.exec(value);
      if(m&&typeof row.previous==='number'){const n=Number(m[2]),old=row.previous,next=m[1]==='+'?decimal(old,n):m[1]==='-'?decimal(old,-n):m[1]==='*'?decimal(old,n,'*'):old/n;effect.textContent=Number.isFinite(next)?'本轮后：'+next:'请填写有效数值';}
      else effect.textContent='';effect.hidden=!effect.textContent;
     };updateEffect();
     control.addEventListener('input',()=>{changes[channel][row.start]=control.value;updateEffect();update();});
     field.append(name,control,effect);
     if(channel==='archive'){
      const evidence=el('details');evidence.className='tisya-review-evidence';evidence.append(el('summary',row.evidence?'证据 '+row.evidence:'正文段号（选填）'));
      const proof=el('input');proof.type='text';proof.value=row.evidence??'';proof.placeholder='P29';proof.disabled=readonly;proof.setAttribute('aria-label',titles[channel]+' · 正文段号依据');
      proof.addEventListener('input',()=>{changes[channel]['evidence:'+row.start]=proof.value;update();});
      evidence.append(proof);field.append(evidence);
     }else if(row.evidence)name.append(el('small',row.evidence,'tisya-review-evidence-current'));
     if(row.help){const help=el('details');help.className='tisya-review-field-help';help.append(el('summary','字段说明'),el('small',row.help));field.append(help);}
     card.append(field);
    }
    section.append(card);
   }
   root.append(section);
  }
  showIssues(visibleIssues);
 }
 function load(input,{readonly=false}={}){
  const at=++ticket;errors.clear();blocks={cells:input.cells??'',archive:input.archive??''};root.replaceChildren(el('p','正在整理本轮表单…'));
  job=(async()=>{try{
   if(typeof service.describeTurnReview!=='function')throw Error('本轮字段预览服务尚未接入，请保留草稿。');
   const next=await service.describeTurnReview(input);if(at!==ticket)return;
   if(next.routing&&!readonly){
    blocks={cells:next.cells.text,archive:next.archive.text};
    onChange({...blocks},{routed:true});
   }
   models=next;render(readonly);
  }catch(error){if(at!==ticket)return;errors.set('load',error);root.replaceChildren(el('p','本轮表单未能展开：'+error.message));onError(error);}})();return job;
 }
 function fieldsFor(issue){
  const matches=field=>(!issue.channel||field.dataset.channel===issue.channel)&&(!issue.heading||field.dataset.heading===issue.heading);
  const clocks=[...root.querySelectorAll('.tisya-review-clock-row:not(.is-omitted)')].filter(field=>matches(field)&&clockWarnings.get(field)===issue.message);
  if(clocks.length)return clocks;
  if(!issue.field&&!issue.heading&&!issue.recordId)return [];
  return [...root.querySelectorAll('.tisya-review-value-field')].filter(field=>matches(field)&&(!issue.field||field.dataset.field===issue.field)&&(!issue.recordId||field.dataset.recordId===issue.recordId));
 }
 function showIssues(issues=[]){visibleIssues=issues;for(const field of root.querySelectorAll('.has-review-issue'))field.classList.remove('has-review-issue');for(const issue of issues)for(const field of fieldsFor(issue)){field.classList.add('has-review-issue');const card=field.closest('details.tisya-review-record');if(card)card.open=true;}}
 return {root,load,showIssues,focusIssue(issue){const field=fieldsFor(issue)[0];if(!field)return false;const card=field.closest('details.tisya-review-record');if(card)card.open=true;field.scrollIntoView?.({block:'center',behavior:'smooth'});const control=field.querySelector('input,textarea,select,button');control?.focus({preventScroll:true});return true;},rawChanged(){ticket++;root.inert=true;errors.set('raw',Error('原始文本已修改，请点“展开修改后的字段”核对后保存'));},async settled(){await job;if(errors.size)throw errors.values().next().value;},invalidate(){ticket++;errors.clear();root.replaceChildren();},};
}
