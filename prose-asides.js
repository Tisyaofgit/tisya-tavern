const attr='data-tisya-aside';

export function makeProseAside(document,kind,tag='span'){
 const wrapper=document.createElement(tag);wrapper.setAttribute(attr,kind);wrapper.setAttribute('role','note');wrapper.setAttribute('aria-label',kind==='thought'?'心声':'翻译');
 const label=document.createElement('span');label.className='tisya-aside-label';label.setAttribute('aria-hidden','true');label.textContent=kind==='thought'?'心声':'译';
 const body=document.createElement(tag);body.className='tisya-aside-content';wrapper.append(label,body);
 return {wrapper,body};
}

export const ASIDE_CSS=`
[data-tisya-prose-root] [data-tisya-aside]{--aside-gold:var(--tisya-gold,#dfc48c);box-sizing:border-box;position:relative;display:block;isolation:isolate;text-indent:0;white-space:normal;max-width:100%;overflow-wrap:anywhere;text-align:start;font-style:normal;font-weight:400;letter-spacing:.035em}
[data-tisya-aside] .tisya-aside-content{position:relative;display:block;min-width:0;white-space:pre-wrap;z-index:1;line-height:1.85}
[data-tisya-aside] .tisya-aside-paragraph{display:block;margin:0 0 .65em;white-space:pre-wrap}
[data-tisya-aside] .tisya-aside-paragraph:last-child{margin-bottom:0}
[data-tisya-aside] .tisya-aside-label{user-select:none;color:var(--aside-gold);font-style:normal;line-height:1}
[data-tisya-prose-root] [data-tisya-aside=translation]{display:grid;grid-template-columns:1.6em minmax(0,1fr);gap:.65em;align-items:start;margin:.25em 0 .9em 1.05em;padding:.2em 0 .15em 1.25em;font-size:.88em;color:var(--tisya-ink,#e9e4d0)}
[data-tisya-aside=translation]::before{content:'';position:absolute;left:0;top:-.75em;width:.85em;height:1.9em;border-left:1px solid var(--aside-gold);border-bottom:1px solid var(--aside-gold);opacity:.65}
[data-tisya-aside=translation]::after{content:'';position:absolute;left:-.23em;top:-1.2em;width:.42em;height:.42em;box-sizing:border-box;border:1px solid var(--aside-gold);transform:rotate(45deg);background:#09291f}
[data-tisya-aside=translation]>.tisya-aside-label{display:grid;place-items:center;width:1.6em;height:1.7em;margin-top:.08em;border:1px solid #bca57077;border-radius:.3em .08em .3em .08em;font-size:.9em;background:#21453530}
[data-tisya-aside=translation]>.tisya-aside-content::after{content:'';display:inline-block;width:2.2em;height:1px;margin:0 0 .3em .5em;background:linear-gradient(90deg,#d8bd7c80,transparent)}
[data-tisya-prose-root] [data-tisya-aside=thought]{margin:1.5em 0 1.65em;padding:1em .7em 1.3em 3.4em;min-height:7.8em;overflow:clip;color:var(--tisya-ink,#eee6cf);background:radial-gradient(ellipse at 83% 85%,#a4c69c15,transparent 30%),radial-gradient(ellipse at 76% 53%,#4484761c,transparent 58%)}
[data-tisya-aside=thought]::before{content:'';position:absolute;z-index:-1;pointer-events:none;inset:44% .35em .25em 2.8em;border-bottom:1px solid #c7b77877;border-radius:0 0 58% 40%;box-shadow:0 8px 12px -12px #e2dba5}
[data-tisya-aside=thought]::after{content:'';position:absolute;z-index:-1;pointer-events:none;right:.65em;bottom:.7em;width:38%;height:55%;border-bottom:1px solid #d4c18b55;border-radius:0 0 95% 10%;background:radial-gradient(ellipse at 75% 85%,#e4dda018,transparent 40%)}
[data-tisya-aside=thought]>.tisya-aside-label{position:absolute;left:.25em;top:1.25em;box-sizing:border-box;width:1.85em;min-height:4.25em;padding:.72em .3em;writing-mode:vertical-rl;letter-spacing:.48em;border:1px solid #c8b37599;border-radius:.6em .6em .55em .55em;background:linear-gradient(135deg,#1a493c88,#08291e77);font-size:.84em;text-align:center;box-shadow:inset 0 0 10px #c7b87508}
[data-tisya-aside=thought]>.tisya-aside-label::before{content:'';position:absolute;left:.35em;top:-1.25em;width:.95em;height:.95em;border-radius:50%;box-shadow:-.18em .12em 0 -.03em #dfc58f;transform:rotate(-26deg)}
[data-tisya-aside=thought]>.tisya-aside-label::after{content:'◇';position:absolute;left:calc(50% - .2em);bottom:-2.15em;width:.4em;height:1.9em;padding-top:1.35em;box-sizing:border-box;border-top:1px solid #bca67588;background:linear-gradient(#bca67588,#bca67588) center top/1px 1.4em no-repeat;writing-mode:horizontal-tb;font-size:.65em;line-height:1;letter-spacing:0}
`;
