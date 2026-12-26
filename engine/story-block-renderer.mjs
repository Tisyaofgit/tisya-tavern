import {displayStoryBlocks} from './story-blocks.mjs';

export const STORY_BLOCK_CSS=`
.tisya-story-blocks{display:grid;gap:10px;min-width:0}.tisya-story-block{position:relative;min-width:0;padding:2px 0;overflow-wrap:anywhere}.tisya-story-block[data-block=heart]:not(:has(> .tisya-sb-content > [data-story-framed])){padding-inline-start:12px;border-inline-start:2px solid var(--tisya-gold,#e5ca88)}.tisya-story-block[data-block=dialogue]{color:var(--tisya-dialogue-color,var(--tisya-gold,#e5ca88))}.tisya-story-block .tisya-sb-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:11px/1.5 system-ui,sans-serif;color:var(--tisya-muted,#b7c5ba);opacity:.82}.tisya-story-block .tisya-sb-role{font-weight:600}.tisya-story-block .tisya-sb-content>:last-child{margin-bottom:0}.tisya-story-block .tisya-sb-media{margin:8px 0}.tisya-story-block .tisya-sb-media img{display:block;width:100%;max-height:70vh;object-fit:contain}.tisya-story-block .tisya-sb-media[data-use=expression]{max-width:min(360px,80%)}
.tisya-story-block:has(> .tisya-sb-content > [data-story-framed]) > .tisya-sb-meta:not(:has(.tisya-sb-remark)),
.tisya-story-block:has(> .tisya-sb-content > [data-story-framed]) > .tisya-sb-meta > :is(.tisya-sb-role,.tisya-sb-emotion){display:none}
`;
export function mountStoryBlockDocument(document,root,text,{registry,effectIds,layout=null,effectRuntime=null,format=value=>value,visible=true,seen=new Set(),resolveBlock=null,playAudio=null,onError=()=>{}}={}){
 let parsed;try{parsed=displayStoryBlocks(text,{registry,effectIds,layout});}catch(error){onError(error);return null;}
 const style=document.createElement('style');style.textContent=STORY_BLOCK_CSS;const host=document.createElement('div');host.className='tisya-story-blocks';root.replaceChildren(style,host);
 const sections=[];
 function typeset({block,section,meta,content},format){
  content.innerHTML=format(block.text,block);
  if(!meta)return;
  if(content.querySelector('[data-story-framed] .tisya-reading-action'))meta.remove();
  else if(!meta.isConnected)section.prepend(meta);
 }
 function playSection(row){
  const {block,section}=row;
  if(!visible||!section.isConnected)return;
  if(effectRuntime){
   const prefix=block.paragraph_id+':'+block.blockId+':',effects=[];
   for(const effect of block.effects){const key=prefix+effect;if(seen.has(key))continue;seen.add(key);effects.push(effect);}
   const options={node:section,scope:block.blockId==='cg'?'fullscreen':'message',key:prefix,text:block.title||block.role};
   try{
    if(effects.length>1&&effectRuntime.playSequence)void effectRuntime.playSequence(effects,options).catch(onError);
    else for(const effect of effects)effectRuntime.play(effect,{...options,key:prefix+effect});
   }catch(error){onError(error);}
  }
  for(const media of row.audio){const key='audio:'+media.use+':'+media.id;if(seen.has(key))continue;seen.add(key);void Promise.resolve(playAudio?.(media)).catch(onError);}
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
  const content=document.createElement('div');content.className='tisya-sb-content';content.innerHTML=format(block.text,block);if(content.querySelector('.tisya-reading-action'))section.querySelector('.tisya-sb-meta')?.remove();
  section.append(content);
  const previous=host.lastElementChild;
  if(block.blockId==='translation'&&previous?.dataset.block==='dialogue'){
   const pair=document.createElement('div');pair.className='tisya-bilingual';
   host.append(pair);pair.append(previous,section);
  }else host.append(section);
  const row={block,section,content,meta:section.querySelector('.tisya-sb-meta'),audio:[]};sections.push(row);playSection(row);
  if(resolveBlock&&block.blockId!=='translation')void Promise.resolve(resolveBlock(block)).then(result=>{if(!result||!section.isConnected)return;for(const media of result.images??[]){const key=block.paragraph_id+':media:'+media.use+':'+media.id;if(seen.has(key))continue;seen.add(key);const figure=document.createElement('figure');figure.className='tisya-sb-media';figure.dataset.use=media.use;const image=document.createElement('img');image.src=media.url;image.alt=media.name??media.use;figure.append(image);section.append(figure);}row.audio=result.audio??[];playSection(row);}).catch(onError);
 }
 return {parsed,host,setVisible(next){if(next===visible)return;visible=next;if(visible)for(const row of sections)playSection(row);},refreshFormat(format){for(const row of sections)typeset(row,format);},dispose(){host.remove();style.remove();}};
}
