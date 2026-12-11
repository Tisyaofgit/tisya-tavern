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
 const [head,...suffixes]=body.split('@'),colon=head.indexOf('：'),slash=head.indexOf('/');
 const legacy=colon>=0&&(slash<0||colon<slash),separator=legacy?colon:slash;
 const name=(separator<0?head:head.slice(0,separator)).trim(),target=separator<0?'':head.slice(separator+1),block=resolveBlock(name,registry);
 // Old replies used role/remark#emotion. The slash form puts the remark
 // after the optional emotion, and treats the rest of the remark as text.
 const split=(text,delimiter)=>{const at=text.indexOf(delimiter);return at<0?[text,'']:[text.slice(0,at),text.slice(at+1)];};
 const [address,tail]=split(target,legacy?'#':'/');
 const [role,detail]=split(address,legacy?'/':'#');
 const emotion=(legacy?tail:detail).trim(),title=(legacy?detail:tail).trim(),effects=suffixes.map(x=>x.trim()).filter(Boolean);
 for(const effect of effects)check(effectIds.has(effect),'STORY_BLOCK_EFFECT','未登记动效／动画：'+effect);
 return {blockId:block.id,label:name,slot:block.slot,role:role.trim(),title,emotion,effects};
}
export function parseStoryBlocks(input,{registry,effectIds=new Set(),tolerant=false}={}){
 const lines=String(input??'').split(/\r\n|\n|\r/),blocks=[];let current=null,fence=null;
 const push=()=>{if(current){current.text=current.lines.join('\n').trim();delete current.lines;if(current.text||current.header)blocks.push(current);}};
 for(let index=0;index<lines.length;index++){
  const line=lines[index],header=fence?null:headerPattern.exec(line),paragraph=fence?null:paragraphPattern.exec(line);
  if(header){push();const parsed=parseHeader(header[2],registry,effectIds),text=header[3].trimStart();current={number:Number(header[1]),header:true,...parsed,start:index,lines:[text],end:index};fence=fenceAfter(text,fence);continue;}
  if(paragraph){push();const text=paragraph[2]??'';current={number:Number(paragraph[1]),header:false,blockId:'body',slot:'body',role:'',title:'',emotion:'',effects:[],start:index,lines:[text],end:index};fence=fenceAfter(text,fence);continue;}
  if(current){current.lines.push(line);current.end=index;}
  else if(line.trim())check(tolerant,'STORY_BLOCK_PREFIX','区块前存在未识别内容');
  fence=fenceAfter(line,fence);
 }
 push();const paragraphIds=new Set();for(let i=0;i<blocks.length;i++){const id='P'+blocks[i].number;check(!paragraphIds.has(id),'STORY_BLOCK_PARAGRAPH','段号必须唯一');paragraphIds.add(id);blocks[i].paragraph_id=id;}return {format:'tisya.story-blocks/1',blocks,paragraphs:blocks.map(row=>({id:row.paragraph_id,number:row.number,blockId:row.blockId,text:row.text})),streaming:tolerant};
}
export function storyBlockText(parsed){return parsed.blocks.map(row=>{
 if(!row.header)return String(row.number)+' '+(row.text??'');
 const role=row.role+(row.emotion?'#'+row.emotion:''),target=role||row.title?'/'+role+(row.title?'/'+row.title:''):'';
 return String(row.number)+'【'+(row.label??row.blockId)+target+row.effects.map(x=>'@'+x).join('')+'】'+(row.text??'');
}).join('\n');}
