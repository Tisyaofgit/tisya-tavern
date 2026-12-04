import {fail} from './common.mjs';

const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function replaceDirective(text,key,effect,closing){
 if(!key)return text;
 const re=new RegExp('^\\s*@?'+escape(key)+'\\s*(?::=|::|=)[\\s\\S]*?(?=^\\s*@?[^\\s:={]+\\s*(?::=|::|=)|^</|^\\[/|(?![\\s\\S]))','mu');
 if(re.test(text))return text.replace(re,()=>effect?effect+'\n':'');
 if(!effect)return text;
 const at=closing?text.indexOf(closing):-1;
 if(at>=0)return text.slice(0,at)+effect+'\n'+text.slice(at);
 const end=/^<\/[^>]+>|^\[\/[^\]]+\]/m.exec(text);
 return end?text.slice(0,end.index)+effect+'\n'+text.slice(end.index):text+'\n'+effect;
}

function bodyBounds(entries,parameters={}){
 const body=/<body\b([^>]*)>/.exec(entries?.find(row=>row.identifier==='tisya_registry')?.content??'')?.[1];
 if(body==null)return null;
 const read=key=>new RegExp('\\b'+key+'="([^"]+)"').exec(body)?.[1],min=parameters.min_length??read('min'),max=parameters.max_length??read('max');
 if(min==null||max==null)return null;
 if(!Number.isSafeInteger(Number(min))||!Number.isSafeInteger(Number(max))||Number(min)<0||Number(max)<Number(min))fail('OUTPUT_LENGTH','篇幅范围无效');
 return {min,max};
}

// Only newly compiled preference effects call this helper. Authored stock text
// outside those effects remains byte-for-byte unchanged.
export function expandOutputPlaceholders(text,entries=[],fallbackEntries=[],parameters={}){
 if(!/(?:min="MIN"|max="MAX")/.test(text))return text;
 const bounds=bodyBounds(entries,parameters)??bodyBounds(fallbackEntries,parameters);
 if(!bounds)fail('OUTPUT_LENGTH_UNRESOLVED','篇幅偏好引用了尚未确定的 MIN／MAX');
 return text.replaceAll('min="MIN"','min="'+bounds.min+'"').replaceAll('max="MAX"','max="'+bounds.max+'"');
}
