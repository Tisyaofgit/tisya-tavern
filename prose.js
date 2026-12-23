import {dialogueBlocks} from './prose-dialogue.js';
import {DIALOGUE_CSS} from './prose-dialogue-style.js';
import {protectCode} from './markdown-code.js';
import {decorateBody,bodyCSS,formatMarks,MARK_CSS} from './typography-core.js';
import {projectPresentationMarks,projectArchiveLinks,PRESENTATION_CSS,ARCHIVE_LINK_CSS} from './extension-presentation.mjs';
import {makeProseAside,ASIDE_CSS} from './prose-asides.js';
import {BOUND_MEDIA_CSS} from './rendering-resources.js';

export const proseStyles=(options={})=>bodyCSS(options).replace('#dfc98e','#ffedbf').replace('#a9c8bf','#e8f0ea')+MARK_CSS+PRESENTATION_CSS+ARCHIVE_LINK_CSS+ASIDE_CSS+DIALOGUE_CSS+BOUND_MEDIA_CSS+
 '.tisya-synthesis-read{font:inherit;appearance:none;color:inherit;border:1px solid currentColor;border-radius:1em;line-height:1;min-width:2.1em;min-height:2.1em;background:transparent;margin-inline-start:auto;cursor:pointer;opacity:.82;padding:.25em}.tisya-synthesis-read::before{content:"▶";font-size:.79em}.tisya-synthesis-read[data-speaking]::before{content:"■"}.tisya-synthesis-read[data-speaking=ready]::before{content:"▶"}.tisya-synthesis-read[data-speaking=waiting]::before{content:"…"}';
export const proseCSS=proseStyles();

function projectNumberedBlock(root,block,options){
 if(!block?.header||options.标记美化===false)return;
 const document=root.ownerDocument;
 if(block.blockId==='translation'){
  const {wrapper,body}=makeProseAside(document,'translation','div');
  body.append(...root.childNodes);root.replaceChildren(wrapper);
  // Keep rich text and its paragraph identity intact. Only the display copy is framed.
  const walker=document.createTreeWalker(body,4);
  const nodes=[];
  while(walker.nextNode())if(walker.currentNode.data.trim())nodes.push(walker.currentNode);
  if(nodes.length){
   const first=nodes[0],last=nodes.at(-1);
   first.data=first.data.trimStart().replace(/^——\s*/u,'');
   const close=({'“':'”','「':'」','"':'"'})[first.data[0]];
   if(close&&last.data.trimEnd().endsWith(close)){
    first.data=first.data.slice(1);last.data=last.data.trimEnd().slice(0,-1);
   }
   first.data='——「'+first.data;last.data=last.data.trimEnd()+'」';
  }
  return;
 }
 const kind=block.blockId==='heart'?'thought':block.blockId;
 if(kind==='dialogue'&&(!block.role||options.角色对白框===false))return;
 if(kind==='thought'&&(options.署名心声===false||options.标记内心===false))return;
 if(kind!=='dialogue'&&kind!=='thought')return;
 const entry=dialogueBlocks.registry.entries().find(row=>row.id==='tisya.content.'+kind),template=document.createElement('template');
 template.innerHTML=entry.render({name:block.role,mood:block.emotion,text:''},{characters:options.dialogueCharacters});
 const frame=template.content.firstElementChild,body=frame.querySelector(kind==='dialogue'?'.tisya-dialogue-text':'.tisya-thought-label + span');
 frame.querySelector('.tisya-thought-kind')?.remove();
 if(!block.emotion)frame.querySelector('.tisya-'+kind+'-mood')?.remove();
 if(kind==='dialogue'&&(block.emotion||block.title)){
  const heading=frame.querySelector('.tisya-dialogue-heading'),caption=document.createElement('span');
  caption.className='tisya-reading-caption';
  const mood=heading.querySelector('.tisya-dialogue-mood');
  if(mood)caption.append(mood);
  if(block.title){
   const action=document.createElement('span');
   action.className='tisya-reading-action';action.textContent=block.title;caption.append(action);
  }
  heading.append(caption);
 }
 body.replaceChildren(...root.childNodes);root.replaceChildren(frame);
 if(block.role)root.dataset.storyFramed='';
}

// Only receives the public body selected by inspectMessage. Host sanitization
// remains mandatory. Build marks before Markdown splits their text boundaries.
export function formatProse(document,source,hostFormat,options={},storyBlock=null){
 const template=document.createElement('template');
 let prepared=source;
 if(source.includes('〔')){
  const literals=protectCode(source);template.innerHTML=literals.prepared;
  const draft=document.createElement('div');draft.append(template.content);
  const authoredNodes=new Set(draft.querySelectorAll('*'));
  formatMarks(draft,options);
  if(options.presentation)projectPresentationMarks(draft,{...options.presentation,authoredNodes});
  // An unregistered reference retains its literal label. Only explicitly bound
  // historical projections above may become a card or a native media control.
  for(const button of draft.querySelectorAll('[data-tisya-reference]'))button.replaceWith(document.createTextNode(button.textContent));
  prepared=literals.restore(draft.innerHTML);
 }
 template.innerHTML=hostFormat(prepared);
 const root=document.createElement('div');root.setAttribute('data-tisya-prose-root','');root.append(template.content);
 // The host wraps ordinary quoted dialogue in bare <q> elements. Unwrap only
 // those safe wrappers so original dialogue/punctuation rules can reach text.
 for(const q of root.querySelectorAll('q')){
  let safe=q.attributes.length===0;
  for(let n=q.parentElement;safe&&n&&n!==root;n=n.parentElement)if(n.attributes.length||!['P','DIV','SECTION','EM','STRONG','B','I','U','S','Q','SPAN'].includes(n.tagName))safe=false;
  if(safe)q.replaceWith(...q.childNodes);
 }
 decorateBody(root,options);
 if(options.presentation?.archiveLinks)projectArchiveLinks(root,options.presentation);
 projectNumberedBlock(root,storyBlock,options);
 if(options.synthesis===true)for(const node of root.querySelectorAll('.tisya-dialogue-heading,.tisya-presentation-transcript[data-speaker]')){
  if(node.querySelector('.tisya-synthesis-read')||node.closest('pre,code,.tisya-inline-thought'))continue;
  const button=document.createElement('button');
  button.type='button';button.className='tisya-synthesis-read';
  button.setAttribute('aria-label','朗读或停止');button.title='朗读或停止';
  node.append(button);
 }
 return root.outerHTML;
}
