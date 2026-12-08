import {parseStoryBlocks} from './story-blocks.mjs';

export const STORY_BLOCK_CSS=`
.tisya-story-blocks{display:grid;gap:10px;min-width:0}.tisya-story-block{position:relative;min-width:0;padding:2px 0;overflow-wrap:anywhere}.tisya-story-block[data-block=heart]{padding-inline-start:12px;border-inline-start:2px solid var(--tisya-gold,#e5ca88)}.tisya-story-block[data-block=dialogue]{color:var(--tisya-dialogue-color,var(--tisya-gold,#e5ca88))}.tisya-story-block .sb-meta{display:flex;gap:7px;align-items:center;margin-bottom:4px;font:11px/1.5 system-ui,sans-serif;color:var(--tisya-muted,#b7c5ba);opacity:.82}.tisya-story-block .sb-role{font-weight:600}.tisya-story-block .sb-content>:last-child{margin-bottom:0}.tisya-story-block .sb-media{margin:8px 0}.tisya-story-block .sb-media img{display:block;width:100%;max-height:70vh;object-fit:contain}.tisya-story-block .sb-media[data-use=expression]{max-width:min(360px,80%)}
`;
export function mountStoryBlockDocument(document,root,text,{registry,effectIds,effectRuntime=null,format=value=>value,visible=true,seen=new Set(),resolveBlock=null,playAudio=null,onError=()=>{}}={}){
 let parsed;try{parsed=parseStoryBlocks(text,{registry,effectIds,tolerant:true});}catch(error){onError(error);return null;}
 const style=document.createElement('style');style.textContent=STORY_BLOCK_CSS;const host=document.createElement('div');host.className='tisya-story-blocks';root.replaceChildren(style,host);
 for(const block of parsed.blocks){
  const section=document.createElement('section');section.className='tisya-story-block';section.dataset.block=block.blockId;section.dataset.paragraph=block.paragraph_id;if(block.emotion)section.dataset.emotion=block.emotion;
  if(block.header&&(block.role||block.title||block.emotion)){const meta=document.createElement('div');meta.className='sb-meta';if(block.role||block.title){const role=document.createElement('span');role.className='sb-role';role.textContent=block.role+(block.title?'／'+block.title:'');meta.append(role);}if(block.emotion){const emotion=document.createElement('span');emotion.textContent='#'+block.emotion;meta.append(emotion);}section.append(meta);}
  const content=document.createElement('div');content.className='sb-content';content.innerHTML=format(block.text,block);section.append(content);host.append(section);
  if(visible&&effectRuntime)for(const effect of block.effects){const key=block.paragraph_id+':'+block.blockId+':'+effect;if(seen.has(key))continue;seen.add(key);effectRuntime.play(effect,{node:section,scope:block.blockId==='cg'?'fullscreen':'message',key,text:block.title||block.role});}
  if(resolveBlock)void Promise.resolve(resolveBlock(block)).then(result=>{if(!result||!section.isConnected)return;for(const media of result.images??[]){const key=block.paragraph_id+':media:'+media.use+':'+media.id;if(seen.has(key))continue;seen.add(key);const figure=document.createElement('figure');figure.className='sb-media';figure.dataset.use=media.use;const image=document.createElement('img');image.src=media.url;image.alt=media.name??media.use;figure.append(image);section.append(figure);}if(visible)for(const media of result.audio??[]){const key='audio:'+media.use+':'+media.id;if(seen.has(key))continue;seen.add(key);void Promise.resolve(playAudio?.(media)).catch(onError);}}).catch(onError);
 }
 return {parsed,host,dispose(){host.remove();style.remove();}};
}
