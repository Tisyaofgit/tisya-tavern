import {displayStoryBlocks} from './story-blocks.mjs';

export const STORY_BLOCK_CSS=`
.tisya-story-blocks{display:grid;gap:10px;min-width:0}.tisya-story-block{position:relative;min-width:0;padding:2px 0;overflow-wrap:anywhere}.tisya-story-block[data-block=heart]:not(:has(> .tisya-sb-content > [data-story-framed])){padding-inline-start:12px;border-inline-start:2px solid var(--tisya-gold,#e5ca88)}.tisya-story-block[data-block=dialogue]{color:var(--tisya-dialogue-color,var(--tisya-gold,#e5ca88))}.tisya-story-block .tisya-sb-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:11px/1.5 system-ui,sans-serif;color:var(--tisya-muted,#b7c5ba);opacity:.82}.tisya-story-block .tisya-sb-role{font-weight:600}.tisya-story-block .tisya-sb-content>:last-child{margin-bottom:0}.tisya-story-block .tisya-sb-media{margin:8px 0}.tisya-story-block .tisya-sb-media img{display:block;width:100%;max-height:70vh;object-fit:contain}.tisya-story-block .tisya-sb-media[data-use=expression]{max-width:min(360px,80%)}
.tisya-story-block:has(> .tisya-sb-content > [data-story-framed]) > .tisya-sb-meta:not(:has(.tisya-sb-remark)),
.tisya-story-block:has(> .tisya-sb-content > [data-story-framed]) > .tisya-sb-meta > :is(.tisya-sb-role,.tisya-sb-emotion){display:none}
`;
const mountedStories=new WeakMap();
export function mountStoryBlockDocument(document,root,text,{registry,effectIds,layout=null,effectRuntime=null,format=value=>value,visible=true,seen=new Set(),resolveBlock=null,playAudio=null,onError=()=>{}}={}){
 let parsed;try{parsed=displayStoryBlocks(text,{registry,effectIds,layout});}catch(error){onError(error);return null;}
 mountedStories.get(root)?.dispose();
 const style=document.createElement('style');style.textContent=STORY_BLOCK_CSS;const host=document.createElement('div');host.className='tisya-story-blocks';root.replaceChildren(style,host);
 const sections=[],owners=new Set(),stills=new Set();
 function release(){for(const node of owners)effectRuntime?.cancel?.(node);owners.clear();}
 let disposed=false;
 // Callbacks may throw before returning a promise. Keep failures local and
 // never attach a late result (or its diagnostic) to a replacement document.
 const current=()=>!disposed&&host.parentNode===root;
 function fault(row,kind,code){
  if(!current())return;
  row.section.dataset[kind]='';
  const error=Object.assign(new Error(code),{code});
  try{Promise.resolve(onError(error)).catch(()=>{});}catch{}
 }
 function typeset(row,formatter){
  const {block,section,meta,content}=row;
  try{
   content.innerHTML=formatter(block.text,block);
   if(section.hasAttribute('data-story-format-fault'))section.removeAttribute('data-story-format-fault');
  }catch{
   // block.text is one public paragraph, never the raw reply or exception.
   // Do not reveal the source of a document or a private markup payload.
   content.textContent=/<[!/?a-z]|〔[^〕]*[|｜:：]/iu.test(block.text)?'本段暂时无法排版。':block.text;
   fault(row,'storyFormatFault','STORY_BLOCK_FORMAT');
  }
  if(!meta)return;
  if(content.querySelector('.tisya-reading-action'))meta.remove();
  else if(meta.parentNode!==section)section.prepend(meta);
 }
 function play(row,kind,code,invoke){
  try{
   const result=invoke();
   if(result?.then)Promise.resolve(result).catch(()=>fault(row,kind,code));
  }catch{fault(row,kind,code);}
 }
 function playSection(row){
  const {block,section}=row;
  if(!visible||!current()||!section.isConnected)return;
  if(effectRuntime){
   const prefix=block.paragraph_id+':'+block.blockId+':',effects=[];
   for(const effect of block.effects){const key=prefix+effect;if(seen.has(key))continue;seen.add(key);effects.push(effect);}
   if(effects.length)owners.add(section);
   const options={node:section,scope:block.blockId==='cg'?'fullscreen':'message',key:prefix,text:block.title||block.role};
   if(effects.length>1&&effectRuntime.playSequence)play(row,'storyEffectFault','STORY_BLOCK_EFFECT_PLAY',()=>effectRuntime.playSequence(effects,options));
   else for(const effect of effects)play(row,'storyEffectFault','STORY_BLOCK_EFFECT_PLAY',()=>effectRuntime.play(effect,{...options,key:prefix+effect}));
  }
  for(const media of row.audio){
   const key='audio:'+media.use+':'+media.id;
   if(seen.has(key))continue;
   seen.add(key);
   play(row,'storyAudioFault','STORY_BLOCK_AUDIO',()=>playAudio?.(media));
  }
 }
 function attachMedia(row){
  const {block,section}=row;
  const failed=()=>fault(row,'storyMediaFault','STORY_BLOCK_MEDIA');
  let pending;
  try{pending=resolveBlock(block);}catch{failed();return;}
  Promise.resolve(pending).then(result=>{
   if(!result||!current()||!section.isConnected)return;
   const images=result.images??[],audio=result.audio??[];
   if(Array.isArray(images))for(const media of images){
    if(!media||typeof media.url!=='string'||!media.url){failed();continue;}
    const key=block.paragraph_id+':media:'+media.use+':'+media.id;
    if(stills.has(key))continue;
    stills.add(key);
    const figure=document.createElement('figure');figure.className='tisya-sb-media';figure.dataset.use=media.use;
    const image=document.createElement('img');
    image.onerror=()=>{if(current()&&figure.parentNode===section){figure.remove();failed();}};
    image.src=media.url;image.alt=media.name??media.use;figure.append(image);section.append(figure);
   }else failed();
   if(Array.isArray(audio))for(const media of audio){
    if(media?.id!=null)row.audio.push(media);else failed();
   }else failed();
   if(row.audio.length)playSection(row);
  }).catch(failed);
 }
 for(const block of parsed.blocks){
  const section=document.createElement('section');section.className='tisya-story-block';section.dataset.block=block.blockId;section.dataset.paragraph=block.paragraph_id;
  if(block.header)section.dataset.storyHeader='';
  if(block.literalHeader){
   section.dataset.storyLiteral=block.literalHeader;
   if(/^【[^】\n]+】$/u.test(block.text))section.dataset.storyHeading='';
  }
  if(block.emotion)section.dataset.emotion=block.emotion;
  if(block.header&&(block.role||block.title||block.emotion)){
   const meta=document.createElement('div');meta.className='tisya-sb-meta';
   for(const [value,className] of [[block.role,'tisya-sb-role'],[block.emotion?'#'+block.emotion:'','tisya-sb-emotion'],[block.title,'tisya-sb-remark']]){
    if(!value)continue;
    const label=document.createElement('span');label.className=className;label.textContent=value;meta.append(label);
   }
   section.append(meta);
  }
  const content=document.createElement('div');content.className='tisya-sb-content';
  const row={block,section,content,meta:section.querySelector('.tisya-sb-meta'),audio:[]};
  typeset(row,format);
  section.append(content);
  const previous=host.lastElementChild;
  if(block.blockId==='translation'&&previous?.dataset.block==='dialogue'){
   const pair=document.createElement('div');pair.className='tisya-bilingual';
   host.append(pair);pair.append(previous,section);
  }else host.append(section);
  sections.push(row);playSection(row);
  if(resolveBlock&&block.blockId!=='translation')attachMedia(row);
 }
 const view={parsed,host,
  setVisible(next){if(!current()||next===visible)return;visible=next;if(!visible)release();else for(const row of sections)playSection(row);},
  refreshFormat(format){if(current())for(const row of sections)typeset(row,format);},
  dispose(){if(disposed)return;disposed=true;mountedStories.delete(root);release();host.remove();style.remove();}
 };
 mountedStories.set(root,view);
 return view;
}
