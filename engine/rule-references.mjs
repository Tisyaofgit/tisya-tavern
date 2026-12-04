import {fail} from './common.mjs';

// Canonical containers own current definitions. These aliases are accepted only
// as legacy references; definitions, quoted samples and source material stay literal.
export const LEGACY_DIRECTIVE_KEYS=Object.freeze({
 GRAMMAR:'GRAMMAR.DENSITY',LENGTH:'CLIMAX.INK_BASE',PERSON:'POV.PERSON',LENS:'POV.LENS',ACT:'AUTH.ACT',MIND:'AUTH.MIND',STOP:'STOP.GATE',MODE:'TASK.MODE',EPISTEMIC:'EPISTEMIC.FOG',SIDEPLOT:'SIDEPLOT.CUT',INPUT:'INPUT.TRACK',LANG:'LANG.GATE',PACE:'PLOT.PACE',TONE:'PLOT.TONE',INTENSITY:'PLOT.INTENSITY',RATING:'PLOT.RATING',INK:'PLOT.INK',DIALOGUE:'BODY.DIALOGUE',THOUGHT:'BODY.THOUGHT',ENSEMBLE:'ENSEMBLE_AND_HABIT',
 'FOCUS.CLIMAX':'INK.FOCUS_CLIMAX','FOCUS.INTIMACY':'INK.FOCUS_EROTIC','FOCUS.SPARRING':'INK.FOCUS_SPARRING','FOCUS.BREAKDOWN':'INK.FOCUS_BREAKDOWN','FOCUS.ACTION':'INK.FOCUS_COMBAT','FOCUS.DAILY':'INK.FOCUS_DAILY',
 'SCULPT.骨相':'SCULPT.BONE','SCULPT.丰润':'SCULPT.PLUMP','SCULPT.力量':'SCULPT.MUSCLE','SCULPT.战损':'SCULPT.DAMAGE','SCULPT.病弱':'SCULPT.FRAIL','SCULPT.禁欲':'SCULPT.ALOOF','SCULPT.浓颜':'SCULPT.VIVID','SCULPT.阴郁':'SCULPT.BROOD','SCULPT.天真':'SCULPT.NAIVE','SCULPT.纤巧':'SCULPT.PETITE','SCULPT.可爱':'SCULPT.CUTE','SCULPT.疏离':'SCULPT.DISTANT','SCULPT.堕落':'SCULPT.DECADENT','SCULPT.优雅':'SCULPT.ELEGANT','SCULPT.野性':'SCULPT.FERAL','SCULPT.智性':'SCULPT.INTELLECT','SCULPT.神性':'SCULPT.DIVINE','SCULPT.温厚':'SCULPT.WARM','SCULPT.痞气':'SCULPT.ROGUE'
});
const containers={GRAMMAR:'STYLE',LENGTH:'PLOT',PERSON:'NARRATIVE',LENS:'NARRATIVE',ACT:'NARRATIVE',MIND:'NARRATIVE',STOP:'NARRATIVE',MODE:'NARRATIVE',EPISTEMIC:'NARRATIVE',SIDEPLOT:'NARRATIVE',INPUT:'NARRATIVE',LANG:'NARRATIVE',PACE:'PLOT',TONE:'PLOT',INTENSITY:'PLOT',RATING:'PLOT',INK:'PLOT',DIALOGUE:'FORMAT',THOUGHT:'FORMAT',ENSEMBLE:'CHAR'};
const canonical=current=>current.startsWith('SCULPT.')?'STYLE.'+current:current.startsWith('FOCUS.')?'PLOT.'+current:current==='ENSEMBLE'?'CHAR.ENSEMBLE':containers[current]+'.'+current;
const derived=[];for(const [current,legacy]of Object.entries(LEGACY_DIRECTIVE_KEYS)){const target=canonical(current);if(legacy!==target)derived.push([legacy,target]);if(current.startsWith('SCULPT.')&&current!==target)derived.push([current,target]);}
export const RULE_REFERENCE_ALIASES=Object.freeze({...Object.fromEntries(derived),
 'PROSE.DISCIPLINE':'STYLE.DISCIPLINE','DIALOGUE.RATIO':'STYLE.DIALOGUE.RATIO','BODY.NAMED_DIALOGUE':'FORMAT.DIALOGUE','BODY.NAMED_THOUGHT':'FORMAT.THOUGHT','INK.GRANULARITY':'PLOT.INK','INK.ALLOCATION':'PLOT.INK'
});
const keys=Object.keys(RULE_REFERENCE_ALIASES).sort((a,b)=>b.length-a.length);
const reference=new RegExp('@('+keys.map(key=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')(?![\\w.])','g');
const protectedText=/```[\s\S]*?```|<example\b[^>]*>[\s\S]*?<\/example>|<quote\b[^>]*>[\s\S]*?<\/quote>|`[^`\r\n]*`/gi;
const assignment=/^\s*(?::=|::|=)/;
function replace(text,collect){
 return text.replace(reference,(whole,key,offset)=>{
  const tail=text.slice(offset+whole.length);if(assignment.test(tail))return whole;
  collect?.push(key);return '@'+RULE_REFERENCE_ALIASES[key];
 });
}
export function normalizeRuleReferences(text){
 if(typeof text!=='string'||!text.includes('@'))return text;
 let at=0,out='';for(const match of text.matchAll(protectedText)){out+=replace(text.slice(at,match.index),null)+match[0];at=match.index+match[0].length;}return out+replace(text.slice(at),null);
}
export function assertRuleReferencesNormalized(text){
 if(typeof text!=='string'||!text.includes('@'))return;
 let at=0,out='';for(const match of text.matchAll(protectedText)){out+=text.slice(at,match.index);at=match.index+match[0].length;}out+=text.slice(at);
 reference.lastIndex=0;
 let match;
 while((match=reference.exec(out))!==null){
  if(!assignment.test(out.slice(match.index+match[0].length))){
   fail('RULE_REFERENCE_LEGACY','规则引用仍使用旧键：'+match[1],{key:match[1],canonical:RULE_REFERENCE_ALIASES[match[1]]});
  }
 }
}
