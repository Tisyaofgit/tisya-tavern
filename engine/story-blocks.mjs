import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export const BLOCK_ALIASES=Object.freeze({正文:'body',对白:'dialogue',心声:'heart',翻译:'translation',任务:'task',状态:'status',CG:'cg',行动:'actions'});
const headerPattern=/^(\d+)[ \t\u3000]*【([^】]+)】(.*)$/u,paragraphPattern=/^(\d+)(?:[ \t\u3000]+(.*))?$/u;
function fenceAfter(line,fence){
 const mark=/^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
 if(!mark)return fence;
 if(!fence)return mark[1][0]!=='`'||!mark[2].includes('`')?mark[1]:null;
 return mark[1][0]===fence[0]&&mark[1].length>=fence.length&&!mark[2].trim()?null:fence;
}
export function hasStoryBlockHeaders(text){
 if(typeof text!=='string'||!/^\d+[ \t\u3000]*【[^】\r\n]+】/mu.test(text))return false;
 if(!/```|~~~/.test(text))return true;
 let fence=null;
 for(const line of text.split(/\r\n|\n|\r/)){
  if(!fence&&headerPattern.test(line))return true;
  fence=fenceAfter(fence?line:paragraphPattern.exec(line)?.[2]??line,fence);
 }
 return false;
}
function resolveBlock(name,registry){
 const id=BLOCK_ALIASES[name]??name,value=registry?.get(id);check(value,'STORY_BLOCK_UNKNOWN','未登记区块：'+name);return {id,...value};
}
function parseHeader(body,registry,effectIds){
 const [head,...suffixes]=body.split('@');
 const [name,...parts]=head.split('/'),block=resolveBlock(name.trim(),registry);
 const [role,...mood]=(parts.shift()??'').split('#');
 const title=parts.join('/').trim(),emotion=mood.join('#').trim(),effects=suffixes.map(x=>x.trim()).filter(Boolean);
 for(const effect of effects)check(effectIds.has(effect),'STORY_BLOCK_EFFECT','未登记动效／动画：'+effect);
 return {blockId:block.id,label:name,slot:block.slot,role:role.trim(),title,emotion,effects};
}
// Cache the layout only. Appearance, roles, permissions, registered effects
// and assets are resolved against the current world at each mount.
export function storyBlockLayout(input,{tolerant=false}={}){
 const text=String(input??''),blocks=[];let current=null,fence=null,index=0;
 function push(){
  if(current&&(current.header||text.slice(current.from,current.to).trim()))blocks.push(current);
 }
 // Offsets keep an index compact even for long, multiline paragraphs.
 for(const match of text.matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)){
  const line=match[0].replace(/[\r\n]+$/,''),end=match.index+line.length;
  const header=fence?null:headerPattern.exec(line),paragraph=fence?null:paragraphPattern.exec(line);
  if(header||paragraph){
   push();
   const first=header?header[3].trimStart():paragraph[2]??'';
   current={number:Number((header??paragraph)[1]),header:!!header,...(header?{heading:header[2]}:{}),start:index,end:index,from:end-first.length,to:end};
   fence=fenceAfter(first,fence);
  }else{
   if(current){current.end=index;current.to=end;}
   else if(line.trim())check(tolerant,'STORY_BLOCK_PREFIX','区块前存在未识别内容');
   fence=fenceAfter(line,fence);
  }
  index++;
  if(end===text.length)break;
 }
 push();const paragraphIds=new Set();for(let i=0;i<blocks.length;i++){const id='P'+blocks[i].number;check(!paragraphIds.has(id),'STORY_BLOCK_PARAGRAPH','段号必须唯一');paragraphIds.add(id);blocks[i].paragraph_id=id;}return {format:'tisya.story-layout/1',length:text.length,blocks};
}
export function parseStoryBlocks(input,options){
 return readBlocks(input,options,false);
}
// Only public display may read an unregistered heading as prose. Keep the
// strict parser, cached offsets and input untouched, even on a cached reopen.
export function displayStoryBlocks(input,options){
 return readBlocks(input,{...options,tolerant:true},true);
}
function readBlocks(input,{registry,effectIds=new Set(),tolerant=false,layout=null}={},display){
 const text=String(input??'');
 const saved=tolerant&&layout?.format==='tisya.story-layout/1'&&layout.length===text.length?layout:storyBlockLayout(text,{tolerant});
 const blocks=saved.blocks.map(({heading,from,to,...block})=>{
  let header;
  if(block.header){
   try{header=parseHeader(heading,registry,effectIds);}
   catch(error){
    if(!display||!['STORY_BLOCK_UNKNOWN','STORY_BLOCK_EFFECT'].includes(error.code))throw error;
    // 'from' skips the closing bracket and any space before inline prose.
    // Restore both verbatim, without restoring the outer paragraph number.
    from=text.lastIndexOf('】',from-1)-heading.length-1;
    block.header=false;
    block.literalHeader=error.code;
   }
  }
  return {...block,...(header??{blockId:'body',slot:'body',role:'',title:'',emotion:'',effects:[]}),
   text:text.slice(from,to).replace(/\r\n?/g,'\n').trim()};
 });
 return {format:'tisya.story-blocks/1',blocks,paragraphs:blocks.map(row=>({id:row.paragraph_id,number:row.number,blockId:row.blockId,text:row.text})),streaming:tolerant};
}
export function storyBlockText(parsed){return parsed.blocks.map(row=>{
 if(!row.header)return String(row.number)+' '+(row.text??'');
 const role=row.role+(row.emotion?'#'+row.emotion:''),target=role||row.title?'/'+role+(row.title?'/'+row.title:''):'';
 return String(row.number)+'【'+(row.label??row.blockId)+target+row.effects.map(x=>'@'+x).join('')+'】'+(row.text??'');
}).join('\n');}
