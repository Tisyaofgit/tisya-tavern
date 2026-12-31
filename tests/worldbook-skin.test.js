import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {compileBookSkin} from '../engine/worldbook-skin.mjs';
import {compileWorldbooks} from '../engine/worldbook-runtime.mjs';
import {createBookWorkspace} from '../engine/worldbook-workspace.mjs';
import {formatProgramEntry,parseProgramEntry} from '../engine/worldbook-program.mjs';
import {applyWorldTheme} from '../engine/global-theme.mjs';

const skin=data=>({kind:'skin',id:'海雾',data});

test('book skin projects only fixed palette tokens and rejects unsafe or unknown data without echoing it',()=>{
 assert.equal(compileBookSkin([{kind:'state'}]),null);
 for(const data of [
  null,[],{}, {day:{}},{day:null},{day:{ink:23}}, {css:'.tisya-page{display:none}'},
  {day:{ink:'#ffff'}},{night:{panel:'red'}},{day:{accent:'#456789!important'}},
  {night:{accent:'url(https://canary.invalid/)'}},{day:{surface:'#ff0000; --x:canary'}},
  {night:{ink:'var(--canary)'}},{day:{css:'#ff0000'}},{constructor:{accent:'#123456'}},
  JSON.parse('{"night":{"__proto__":"#123456"}}'),JSON.parse('{"__proto__":{"ink":"#123456"}}')
 ])assert.throws(()=>compileBookSkin([skin(data)]),err=>err.code==='BOOK_SKIN'&&!JSON.stringify(err).includes('canary'));
});

test('disjoint books merge by day/night and token, equal colours collapse and contradictions block mounting',()=>{
 const a=skin({day:{accent:'#345ABC'}}),b=skin({day:{accent:'#345abc',panel:'#9abcde'},night:{accent:'#abc123'}});
 const result=compileBookSkin([a,b]);
 assert.deepEqual(result,compileBookSkin([b,a]));
 assert.deepEqual(result,b.data);
 assert.ok(Object.isFrozen(result.day));
 b.data.day.accent='#fee567';
 assert.equal(result.day.accent,'#345abc');
 assert.throws(()=>compileBookSkin([a,b]),{code:'BOOK_CONFLICT'});
});

test('the worldbook compiler scopes skins to active definitions, including when a skin arrives as a dependency',()=>{
 const base={name:'fog',entries:[{uid:0,content:'@tisya/1\n@define 雾\n@package fog {"version":"1.0.0"}\n@skin 海雾 {"day":{"surface":"#dedede"}}'}]};
 const more={name:'glow',entries:[{uid:0,content:'@tisya/1\n@define 灯\n@package glow {"version":"1.0.0","dependencies":[{"id":"fog","range":"*"}]}\n@skin 微光 {"night":{"accent":"#cdef00"}}'}]};
 const dormant={name:'night',entries:[{uid:0,disable:true,content:'@tisya/1\n@define 夜\n@skin 深夜 {"night":{"accent":"#abc123"}}'}]};
 const row=parseProgramEntry(base.entries[0]);
 assert.deepEqual(parseProgramEntry({content:formatProgramEntry(row)}),row);
 const program=compileWorldbooks([more,dormant,base]);
 assert.equal(program.counts.skins,2);
 assert.equal(program.counts.entries,0);
 assert.deepEqual(program.skin,{day:{surface:'#dedede'},night:{accent:'#cdef00'}});
 assert.equal(compileWorldbooks([dormant]).skin,null);
 dormant.entries[0].disable=false;
 assert.throws(()=>compileWorldbooks([base,dormant,more]),{code:'BOOK_CONFLICT'});
});

test('book skin follows the active variant and peels off to the latest theme without touching native styles',()=>{
 const document=new Window().document,root=document.documentElement;
 const pref={family:'rain',background:{opacity:.5}};
 const packs=[{family:'rain',pack:{family:'rain',day:{palette:{ink:'#123456',surface:'#ecedfe'},css:'.tisya-panel{color:green}'}}}];
 const layer=compileBookSkin([skin({day:{surface:'#efe1dd',ink:'#331234',shadow:'#011025'},night:{panel:'#345678'}})]);
 const variable=key=>root.style.getPropertyValue('--tisya-'+key);
 applyWorldTheme(document,pref,packs);
 const original=document.head.innerHTML;
 document.body.style.backgroundColor='#555555';
 root.style.setProperty('--unrelated','unchanged');
 applyWorldTheme(document,pref,packs,layer,true);
 assert.equal(root.dataset.tisyaThemeFamily,'rain');
 assert.equal(document.head.innerHTML,original);
 assert.equal(document.body.style.backgroundColor,'#555555');
 assert.equal(variable('reading-fill'),'rgba(239,225,221,0.5)');
 assert.equal(variable('ink'),'#331234');
 assert.equal(variable('reading-text-shadow'),'0 1px 1px #011025');
 assert.equal(packs[0].pack.day.palette.ink,'#123456');
 const night={night:true};
 applyWorldTheme(document,night,[],layer);
 assert.equal(variable('panel-fill'),'#345678');
 assert.equal(variable('ink'),'#f0e7cf');
 const base=new Window().document;
 applyWorldTheme(base,night);
 applyWorldTheme(document,night,[],null,true);
 for(const token of ['panel-fill','theme-backdrop','reading-fill','ink','reading-text-shadow'])
  assert.equal(variable(token),base.documentElement.style.getPropertyValue('--tisya-'+token));
 assert.equal(root.style.getPropertyValue('--unrelated'),'unchanged');
});

test('the workspace deduplicates skin changes, ignores previews and invalidates delayed reads on a story switch',async()=>{
 const applied=[],settings={story:{referenceBooks:['fog']}};
 let resolve,selected=['#456789'];
 const source=tone=>[{name:'fog',entries:[{uid:0,content:'@tisya/1\n@define 雾\n@skin 海雾 '+JSON.stringify({day:{accent:tone}})}]}];
 const workspace=createBookWorkspace({
  capture:()=>({key:'demo',settings,valid:()=>true}),
  settled:async()=>{},definitions:()=>null,select:fn=>fn({contextKey:'demo',revision:0,state:{runtime:{}}}),
  load:(_settings,preview)=>preview?source('#112233'):selected?source(selected[0]):new Promise(done=>{resolve=done;}),
  skin:value=>applied.push(value?.day.accent??null)
 });
 await workspace.api.refresh();
 await workspace.api.open();
 await workspace.api.preview('fog',{entries:{}});
 assert.deepEqual(applied,['#456789']);
 selected=['canary-invalid-colour'];
 await assert.rejects(workspace.api.refresh(),{code:'BOOK_SKIN'});
 assert.equal(workspace.report().code,'BOOK_SKIN');
 assert.doesNotMatch(JSON.stringify(workspace.report()),/canary|fog|456789/);
 selected=['#123456'];
 await workspace.api.refresh();
 selected=null;
 const pending=workspace.api.refresh();
 await new Promise(done=>setImmediate(done));
 workspace.reset();
 resolve(source('#abcdef'));
 await assert.rejects(pending,{code:'BOOK_STALE'});
 assert.deepEqual(applied,['#456789',null,'#123456',null]);
});
