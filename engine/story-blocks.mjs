import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export const BLOCK_ALIASES=Object.freeze({正文:'body',对白:'dialogue',心声:'heart',任务:'task',状态:'status',CG:'cg',行动:'actions'});
const headerPattern=/^(\d+)【([^】]+)】(.*)$/u,paragraphPattern=/^(\d+)(?:[ \t]+(.*))?$/u;
function resolveBlock(name,registry){
 const id=BLOCK_ALIASES[name]??name,value=registry?.get(id);check(value,'STORY_BLOCK_UNKNOWN','未登记区块：'+name);return {id,...value};
}
function parseHeader(body,registry,effectIds){
 const parts=body.split('@').map((x,index)=>index===0?x:x.trim()),head=parts.shift(),separator=head.indexOf('：'),name=(separator<0?head:head.slice(0,separator)).trim(),target=separator<0?'':head.slice(separator+1).trim(),block=resolveBlock(name,registry),hash=target.indexOf('#'),address=hash<0?target:target.slice(0,hash),emotion=hash<0?'':target.slice(hash+1).trim(),slash=address.indexOf('/'),role=(slash<0?address:address.slice(0,slash)).trim(),title=slash<0?'':address.slice(slash+1).trim(),effects=parts.filter(Boolean);
 for(const effect of effects)check(effectIds.has(effect),'STORY_BLOCK_EFFECT','未登记动效／动画：'+effect);
 return {blockId:block.id,label:name,slot:block.slot,role,title,emotion,effects};
}
export function parseStoryBlocks(input,{registry,effectIds=new Set(),tolerant=false}={}){
 const lines=String(input??'').split(/\r?\n/),blocks=[];let current=null;
 const push=()=>{if(current){current.text=current.lines.join('\n').trim();delete current.lines;if(current.text||current.header)blocks.push(current);}};
 for(let index=0;index<lines.length;index++){
  const line=lines[index],header=headerPattern.exec(line),paragraph=paragraphPattern.exec(line);
  if(header){push();const parsed=parseHeader(header[2],registry,effectIds);current={number:Number(header[1]),header:true,...parsed,start:index,lines:[header[3].trimStart()],end:index};continue;}
  if(paragraph){push();current={number:Number(paragraph[1]),header:false,blockId:'body',slot:'body',role:'',title:'',emotion:'',effects:[],start:index,lines:[paragraph[2]??''],end:index};continue;}
  if(current){current.lines.push(line);current.end=index;continue;}
  if(line.trim()){check(tolerant,'STORY_BLOCK_PREFIX','区块前存在未识别内容');continue;}
 }
 push();const paragraphIds=new Set();for(let i=0;i<blocks.length;i++){const id='P'+blocks[i].number;check(!paragraphIds.has(id),'STORY_BLOCK_PARAGRAPH','段号必须唯一');paragraphIds.add(id);blocks[i].paragraph_id=id;}return {format:'tisya.story-blocks/1',blocks,paragraphs:blocks.map(row=>({id:row.paragraph_id,number:row.number,blockId:row.blockId,text:row.text})),streaming:tolerant};
}
export function storyBlockText(parsed){return parsed.blocks.map(row=>String(row.number)+(row.header?'【'+(row.label??row.blockId)+(row.role||row.title?'：'+row.role+(row.title?'/'+row.title:''):'')+(row.emotion?'#'+row.emotion:'')+row.effects.map(x=>'@'+x).join('')+'】':' ')+(row.text??'')).join('\n');}
