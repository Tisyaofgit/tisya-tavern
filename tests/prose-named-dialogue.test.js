import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {formatProse} from '../prose.js';
import {dialogueBlocks} from '../prose-dialogue.js';
import {DIALOGUE_CSS} from '../prose-dialogue-style.js';
import {compilePrompts,baseline} from '../engine/config.mjs';
import {DEFAULT_TAGS} from '../engine/tags.mjs';
import {appearanceValues,withAppearanceOverrides} from '../appearance-settings.js';
async function scenario(fn){const w=new Window();try{await fn(w.document);}finally{await w.happyDOM.abort();}}
const render=(d,source,options={})=>{const root=d.createElement('div');root.innerHTML=formatProse(d,source,x=>x,options);return root;};
const source='<p>旁白。【守门人#平静】“欢迎回来。”</p><p>【旅人#迟疑】■我该再问一句吗。■</p><p>■旧心声照常保留。■</p>';
test('production prose projects named dialogue and thought with approved structure and preserves old thoughts',()=>scenario(d=>{
 const root=render(d,source);assert.equal(root.querySelectorAll('[data-tisya-block=dialogue]').length,1);assert.equal(root.querySelector('.tisya-dialogue-heading strong').textContent,'守门人');assert.equal(root.querySelector('.tisya-dialogue-mood').textContent,'平静');assert.equal(root.querySelector('.tisya-dialogue-text').textContent,'“欢迎回来。”');assert.equal(root.querySelector('.tisya-thought-name').textContent,'旅人');assert.equal(root.querySelector('.tisya-thought-mood').textContent,'迟疑');assert.equal(root.querySelectorAll('[data-tisya-aside=thought]').length,1);assert(root.textContent.includes('旁白。'));
 const again=render(d,root.innerHTML);assert.equal(again.querySelectorAll('[data-tisya-block]').length,2);
}));
test('independent display switches keep the complete disabled wire and authored DOM stays untouched',()=>scenario(d=>{
 const off=render(d,source,{角色对白框:false,署名心声:false});assert.equal(off.querySelectorAll('[data-tisya-block]').length,0);assert.match(off.textContent,/【旅人#迟疑】■我该再问一句吗。■/);assert.equal(off.querySelectorAll('[data-tisya-aside=thought]').length,1);
 const protectedHTML='<pre><code>【守门人#平静】“代码”</code></pre><section class="authored">【旅人#迟疑】■原卡■</section>';
 const root=render(d,protectedHTML);assert.equal(root.querySelectorAll('[data-tisya-block]').length,0);assert.equal(root.querySelector('.authored').outerHTML,'<section class="authored">【旅人#迟疑】■原卡■</section>');
 for(const raw of ['【旅人#迟疑】■未完成','【守门人#平静】“未完成'])assert.equal(render(d,raw).querySelectorAll('[data-tisya-block]').length,0);
}));
test('bound speaker avatar is exact; ambiguous names do not borrow an image',()=>scenario(d=>{
 const characters=dialogueBlocks.characterRegistry(()=>({scope:{},characters:[{id:'a',name:'守门人',avatar:'/avatar.png'}],media:{}}));
 assert.equal(render(d,source,{dialogueCharacters:characters}).querySelector('.tisya-dialogue-avatar').getAttribute('src'),'/avatar.png');
 const ambiguous=dialogueBlocks.characterRegistry(()=>({scope:{},characters:[{id:'a',name:'守门人',avatar:'/a.png'},{id:'b',name:'守门人',avatar:'/b.png'}],media:{}}));assert.equal(render(d,source,{dialogueCharacters:ambiguous}).querySelector('img'),null);
}));
test('format selections enter upper preset once and closing the group removes both directives',()=>{
 const config={tags:structuredClone(DEFAULT_TAGS),prompts:{},story:{userName:'旅人',play:{choices:{'S09-Blocks':['S09-Dialogue','S09-Thought']}}}},source={prompts:baseline.prompts,order:baseline.prompt_order[1].order};
 const compiled=compilePrompts(source,config,{}),style=compiled.prompts.find(p=>p.identifier==='tisya_pref_narrative').content;const registry=compiled.prompts.find(p=>p.identifier==='tisya_registry').content;assert.match(registry,/直接对白 => @BODY\.BLOCK\.DIALOGUE/);assert.match(registry,/内心独白 => @BODY\.BLOCK\.THOUGHT/);assert.doesNotMatch(style,/@BODY\.BLOCK\.ROUTE/);
 config.story.play.choices['S09-Blocks']=[];const off=compilePrompts(source,config,{}).prompts.find(p=>p.identifier==='tisya_pref_narrative').content;assert.doesNotMatch(off,/DIALOGUE:=<body>中的直接对白|THOUGHT:=<body>中已获准展开的内心独白/);
 const display=withAppearanceOverrides({},'body',{角色对白框:false,署名心声:true});assert.equal(appearanceValues(display,'body').角色对白框,false);assert.equal(appearanceValues(display,'body').署名心声,true);
});

test('the stock opponent lens follows the scene on an ensemble card and leaves custom lenses alone',()=>{
 const source={prompts:baseline.prompts,order:baseline.prompt_order[1].order};
 const config={tags:structuredClone(DEFAULT_TAGS),prompts:{},story:{play:{choices:{N02:'N02-C'}}}};
 const row=()=>compilePrompts(source,config,{}).prompts.find(p=>p.identifier==='tisya_pref_narrative').content;
 for(const selection of [undefined,'N03-A']){
  if(selection)config.story.play.choices.N03=selection;
  const text=row(),lens=text.split('\n').find(line=>line.startsWith('LENS'));
  assert.match(lens,/贴近本场/);assert.doesNotMatch(lens,/\{\{char\}\}/);assert.match(text,/借他人与世界的视角凝视/);
 }
 config.story.play.choices.N03='N03-B';assert.match(row(),/镜头锁定主控乙|镜头锁定/);
 delete config.story.play.choices.N03;
 config.prompts.tisya_pref_narrative='<Pref_Narrative>\n@POV.LENS := 只随记录者。\n</Pref_Narrative>';
 assert.match(row(),/@POV.LENS := 只随记录者。/);
});

test('the registry owns the shared guide and preference slots only turn block use on or off',()=>{
 const source=structuredClone(baseline);
 const config={tags:structuredClone(DEFAULT_TAGS),prompts:{},story:{play:{choices:{'S09-Blocks':['S09-Dialogue','S09-Thought']}}}};
 const compiled=()=>compilePrompts(source,config,{}).prompts,style=()=>compiled().find(p=>p.identifier==='tisya_pref_narrative').content,registry=()=>compiled().find(p=>p.identifier==='tisya_registry').content;
 assert.match(registry(),/直接对白 => @BODY\.BLOCK\.DIALOGUE/);assert.match(registry(),/内心独白 => @BODY\.BLOCK\.THOUGHT/);assert.doesNotMatch(style(),/@BODY\.BLOCK\.ROUTE|【角色姓名#当下情绪】/);
 assert.equal(registry().split('@BODY.BLOCK :=').length-1,1);assert.match(registry(),/紧接下一段使用 @BODY\.BLOCK\.TRANSLATION/);
 config.story.play.choices['S09-Blocks']=['S09-Thought'];
 assert.doesNotMatch(registry(),/ => @BODY\.BLOCK\.DIALOGUE/);assert.match(registry(),/ => @BODY\.BLOCK\.THOUGHT/);assert.doesNotMatch(registry(),/本轮正文按所选人称/);
 source.prompt_order.find(row=>row.character_id===100001).order.find(row=>row.identifier==='tisya_pref_style').enabled=false;
 assert.doesNotMatch(registry(),/本轮正文按所选人称/);
});

test('selected named dialogue renders complete unquoted speech and keeps other labels and incomplete thoughts literal',()=>scenario(d=>{
 const text='<p>【守门人#迟疑】听见了。</p><p>【旅人】你也听见了？</p><p>【场景】雨后的路。</p><p>【旅人#惊讶】■没说完</p><p>旁白里【旅人#平静】举个例。</p>';
 const root=render(d,text,{namedDialogue:true,playerDialogueNames:['旅人']});
 assert.deepEqual([...root.querySelectorAll('.tisya-dialogue-text')].map(x=>x.textContent),['“听见了。”','“你也听见了？”']);
 assert.equal(root.querySelectorAll('.tisya-dialogue-mood').length,1);
 assert.match(root.textContent,/【场景】雨后的路/);assert.match(root.textContent,/■没说完/);assert.match(root.textContent,/旁白里【旅人#平静】/);
 assert.equal(render(d,text,{}).querySelectorAll('[data-tisya-block]').length,0);
 assert.equal(render(d,text,{namedDialogue:true,角色对白框:false}).querySelectorAll('[data-tisya-block]').length,0);
}));


test('framed dialogue portraits preserve the source aspect ratio before and after image inspection',()=>scenario(async d=>{
 const media={characters:[{id:'a',name:'守门人',aliases:['门官']}],media:{wide:{id:'wide',kind:'头像','载体类型':'image',display_variant:'',asset_locator:'wide.png','媒体配置':{imageInfo:{width:1200,height:600,background:'opaque'}},'内容绑定':[{target:{entity:'a'},use:'avatar',variant:''}]}}};
 const registry=dialogueBlocks.characterRegistry(()=>media,locator=>locator),root=render(d,'<p>【守门人#平静】“完整显示。”</p>',{dialogueCharacters:registry}),block=root.querySelector('.tisya-dialogue'),img=root.querySelector('.tisya-dialogue-avatar');
 assert.equal(block.style.getPropertyValue('--portrait-aspect'),'2');assert.match(DIALOGUE_CSS,/data-portrait-frame="framed"\] \.tisya-dialogue-avatar\{object-fit:contain/);assert.match(DIALOGUE_CSS,/aspect-ratio:var\(--portrait-aspect,/);
 d.body.append(root);block.dataset.portraitKnown='false';const model=globalThis.TisyaMediaBindings,inspect=model.inspectImage;model.inspectImage=async()=>({width:800,height:1200,background:'opaque',contentAspect:2/3});
 try{await dialogueBlocks.hydratePortrait(img);assert.equal(block.style.getPropertyValue('--portrait-aspect'),String(2/3));}finally{model.inspectImage=inspect;}
}));
