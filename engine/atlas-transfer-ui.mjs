import {worldAtlasData} from './world-atlas-data.mjs';
import {copyContextText,exportContextText} from '../config/context-export.js';
import {dossierDocument,renderDossier,parseDossier,readDossierPeople,receivePerson,adaptationInput,adaptationNote,personImportPatch,worldCast,fileCast,castFields,editablePerson,personEditPatch} from './atlas-transfer.mjs';

export const transferStyle=`
.tisya-atlas-transfer{margin:12px var(--pad,18px) 20px;overflow-wrap:anywhere;line-height:1.65}
.tisya-atlas-transfer summary,.tisya-atlas-transfer button,.tisya-atlas-transfer select{display:flex;align-items:center;justify-content:center;gap:6px;min-height:44px;border-radius:9px;border:1px solid var(--line);color:var(--gold);font:inherit;padding:8px 14px;background:#153b34}
.tisya-atlas-transfer summary{list-style:none}
.tisya-atlas-transfer button:disabled{opacity:.5}
.tisya-atlas-transfer button.primary,.tisya-atlas-transfer [aria-pressed=true]{color:#123b31;background:#edce93}
.tisya-atlas-transfer h3{color:var(--gold);margin:18px 0 6px}
.tisya-atlas-transfer p,.tisya-atlas-transfer small{display:block;color:var(--dim);font-size:14px;white-space:pre-wrap;margin:6px 0 10px}
.tisya-atlas-transfer label{display:block;padding:8px 0}
.tisya-atlas-transfer :is(input:not([type=checkbox]),textarea,select,pre){display:block;width:100%;margin:5px 0;border:1px solid #87ac9670;background:var(--dark);border-radius:9px;font:inherit;color:var(--ink);padding:10px}
.tisya-atlas-transfer pre{max-height:40vh;overflow:auto;white-space:pre-wrap;font-size:14px}
.tisya-atlas-transfer input[type=checkbox]{width:19px;height:19px;vertical-align:middle;accent-color:#d3b16e;margin-right:9px}
.tisya-atlas-transfer .pair{display:flex;flex-wrap:wrap;gap:9px;margin:10px 0}
.tisya-atlas-transfer .pair>*{flex:1 1 auto}
.tisya-atlas-transfer [role=status]:not(:empty){position:sticky;top:0;padding:10px;background:#22453d;color:var(--ink);z-index:2}
.tisya-atlas-transfer .after{white-space:pre-wrap;padding-left:12px;border-left:2px solid var(--gold)}
.tisya-atlas-transfer .before{color:var(--dim);white-space:pre-wrap}
.tisya-atlas-transfer details{margin:10px 0}
.tisya-atlas-transfer .item{border-bottom:1px solid var(--line);padding:8px 0}
.tisya-atlas-transfer [hidden]{display:none}
`;

const attr='tisya-atlas-transfer';
const el=(root,name,text)=>{const n=root.ownerDocument.createElement(name);if(text!=null)n.textContent=text;return n};
const btn=(root,label,op,primary=false)=>{
 const n=el(root,'button',label);n.type='button';n.dataset.transfer=op;if(primary)n.className='primary';return n;
};
export function exportPanel({main,book,r,readSnapshot,live,stats,service}){
 const box=el(main,'details');box.className=attr;
 const line=el(box,'div'),status=el(box,'div');
 line.className='pair';status.setAttribute('role','status');
 const include=el(box,'input'),label=el(box,'label');
 include.type='checkbox';include.checked=true;label.append(include,' 附上可见关联表供阅读');
 const summary=el(box,'summary','导出'+(r.type==='person'?' / 复制角色':'这份档案'));
 if(r.type==='person')line.append(btn(box,'复制角色','copy',true));
 line.append(btn(box,'存 YAML','yaml'),btn(box,'存 MD','md'));
 box.append(summary,status,el(box,'p','只导出图鉴可见资料，不附聊天、通讯录、图片和内部编号。请留意正文里手写的私人信息。'),label,line);
 let busy=false;
 box.onclick=async ev=>{
  const op=ev.target.dataset.transfer;if(!op||busy||!live())return;
  busy=true;status.textContent='正在核对当前存档…';
  const parts=include.checked;include.disabled=true;stats('collecting');
  let timer;
  try{
   const fresh=await Promise.race([readSnapshot(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TIMEOUT')),30000)})]);
   if(!live())return;
   const before=dossierDocument(book,r.key,parts),doc=dossierDocument(worldAtlasData(fresh),r.key,parts);
   if(JSON.stringify(before)!==JSON.stringify(doc))throw Error('STALE');
   const text=renderDossier(doc,op==='md'?'md':'yaml');
   const name=(doc.名称.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,48)||'图鉴档案')+'.'+op;
   if(op==='copy'){
    try{await copyContextText(main.ownerDocument,text)}
    catch{
     if(!live())return;
     box.querySelector('textarea')?.remove();
     const output=el(box,'textarea');output.value=text;output.readOnly=true;output.rows=6;box.append(output);output.focus();output.select();
     status.textContent='已选中角色档案，请长按复制。';stats('available',doc.档案.length);return;
    }
   }else{
    const save=service?.exportFile??((data,name)=>exportContextText(data,name,{document:main.ownerDocument,load:()=>import('/scripts/file-export.js').catch(()=>({}))}));
    await save(new Blob([text],{type:op==='md'?'text/markdown;charset=utf-8':'application/yaml;charset=utf-8'}),name);
   }
   if(live()){stats('available',doc.档案.length);status.textContent=op==='copy'?'已复制。去目标世界的图鉴点「载入角色」。':'已交给系统保存，共 '+doc.档案.length+' 个主表字段。'}
  }catch(e){
   if(live()){
    stats(e.message==='TIMEOUT'?'timeout':'error',0,'ATLAS_EXPORT');
    status.textContent=e.message==='STALE'?'资料有变，请重新打开图鉴。':'未导出，请重新打开图鉴或改用复制。';
   }
  }finally{clearTimeout(timer);busy=false;include.disabled=false}
 };
 return box;
}

const defaultEdits=new Set('quality_rank cultural_background nationality legal_status public_identity social_identity_duty habitual_attire livelihood routine short_term_plans skilled_abilities workflow narrative_role summary'.split(' '));
export function importPanel({main,book,service,live,stats,refresh,edition,editId,shelfPerson=null}){
 const root=el(main,'section'),status=el(root,'div'),form=el(root,'div');
 root.className=attr;status.setAttribute('role','status');root.append(status,form);main.replaceChildren(root);
 const node=(tag,text)=>el(root,tag,text);
 const pair=(...items)=>{const row=node('div');row.className='pair';row.append(...items);return row};
 const action=(label,op,primary)=>btn(root,label,op,primary);
 const note=t=>node('p',t),heading=t=>node('h3',t);
 const fold=(name,...items)=>{const group=node('details');group.append(node('summary',name),...items);return group};
 const field=(text,value='',lines=0)=>{
  const label=node('label',text),input=node(lines?'textarea':'input');input.value=value;
  if(lines)input.rows=lines;
  label.append(input);return {label,input};
 };
 const mark=(text,checked=false)=>{
  const label=node('label'),input=node('input');input.type='checkbox';input.checked=checked;label.append(input,text);return {label,input};
 };
 const choose=(text,options)=>{
  const label=node('label',text),input=node('select');
  options.forEach((s,i)=>{const opt=node('option',s);opt.value=String(i);input.append(opt)});
  label.append(input);return {label,input};
 };
 let busy=false,expired=false,controller,timer,page='choose',books=[],people=[],received,snapshot,mode='original',packet,draft,keys,ai,reply;
 let local=[],localPick,publicPick,editable,working,changes,lastCommit,record,submitted=false;
 let source,bookPick,personPick,name,setting,instructions,edits,rules,accepted;
 const show=(which,...items)=>{page=which;form.replaceChildren(...items);main.scrollTop=0;status.textContent=''};
 const ensure=()=>{if(!live()||controller?.signal.aborted)throw Error('STALE')};
 function start(){
  shelfPerson=null;people=[];snapshot=received=packet=reply=draft=null;
  source=field('粘贴从图鉴复制的角色','',5);
  const file=node('input');file.type='file';file.accept='.yml,.yaml,application/yaml,text/yaml';file.hidden=true;
  file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)run(async()=>{
   if(f.size>1048576)throw Error('文件超过 1 MB');const text=await f.text();ensure();await select(parseDossier(text));
  },'read')};
  const json=node('input');json.type='file';json.accept='.json,application/json';json.hidden=true;
  json.onchange=()=>{const f=json.files?.[0];json.value='';if(f)run(async()=>{
   if(f.size>16*1024*1024)throw Error('文件超过 16 MB');
   const text=await f.text();ensure();const registry=await service.genesis();ensure();
   await chooseLocal(fileCast(text,registry));
  },'json')};
  show('choose',heading('本世界人物'),note('从已保存的写卡台定稿或工坊试演人物中选择。确认后写入当前世界，保留主控。'),
   pair(action('从写卡台与工坊选人','workshop',true),action('打开成稿 JSON','editionFile')),json,
   heading('从其他存档带来角色'),note('本地存档库自动保留已保存的人物。另可选择手动同步过的世界书备份。'),
   ...(service.openShelf?[action('从本地存档库选人','shelf',true)]:[]),pair(action('选存档书','books',!service.openShelf),action('打开 YAML','file')),file,source.label,pair(action('读取粘贴内容','parse')));
 }
 async function chooseLocal(people,target=false){
  local=people;
  if(!people.length){start();status.textContent='当前世界还没有已保存的定稿或工坊人物。';return}
  if(target||people.length===1)return previewLocal(0);
  localPick=choose('选择定稿或试演人物',people.map(p=>p.title));
  show('people',heading('本世界写卡台与工坊'),localPick.label,pair(action('返回','reset'),action('核对人物','selectLocal',true)));
 }
 const archiveNote=()=>note(service.sync?'归档目标为本聊绑定的世界书「'+(service.archiveName||'当前聊天存档书')+'」。同步包含本聊存档，不改原始设定书。':'');
 const saveActions=()=>pair(action('仅保存到图鉴','commitLocal'),...(service.sync?[action('保存并归档到世界书','publish',true)]:[]));
 async function previewLocal(i){
  const db=await destination();ensure();
  const picked=local[i],rows=castFields(db,picked);received={rows};
  name=field('图鉴显示名称',picked.name);name.input.maxLength=120;
  publicPick=rows.filter(x=>x.key!=='name').map(f=>({f,...mark(f.label+'　'+f.value,true)}));
  const toggles=pair(action('全选','markAll'),action('全不选','markNone'));
  const same=book.rows.filter(r=>r.type==='person'&&r.key.startsWith('T_CHAR_DOSSIER#')&&r.title===picked.name);
  const existing=[];
  if(same.length===1){
   form.dataset.record=same[0].key.slice('T_CHAR_DOSSIER#'.length);
   existing.push(note('已有同名人物。可以打开原档微调，或改名另建。'),action('查看已有档案','view'));
  }
  show('local',heading(picked.title),...existing,name.label,
   note('只新建这一个人物。勾选要用于叙事的公开栏。原稿、私密栏、关联表和试演进度不作为角色资料导入。'),
   toggles,...publicPick.map(x=>x.label),archiveNote(),saveActions(),action('重选','reset'));
 }
 async function beginEdit(){
  const db=await destination();ensure();
  editable=editablePerson(db,editId,service.player?.());
  if(!editable.length)throw Error('档案没有可编辑的公开栏');
  editable.sort((a,b)=>Number(!a.value)-Number(!b.value));
  working=new Map();editField(0);
 }
 function editField(index){
  const spec=editable[index],pick=choose('选择字段',editable.map(f=>(working.has(f.key)?'● ':'')+f.label+(!f.value?' · 空白':'')));
  pick.input.value=String(index);pick.input.onchange=()=>editField(+pick.input.value);
  const value=working.get(spec.key)??spec.value;
  const box=spec.options?choose(spec.label,['',...spec.options]):field(spec.label,value,spec.key==='name'?0:5);
  const input=box.input;input.dataset.editValue='';
  if(spec.options)input.value=String(Math.max(0,spec.options.indexOf(value)+1));
  else input.maxLength=8000;
  const count=note('');
  const remember=()=>{
   const next=spec.options?spec.options[Number(input.value)-1]??'':input.value;
   if(next===spec.value)working.delete(spec.key);else working.set(spec.key,next);
   count.textContent='已改 '+working.size+' 栏。切换字段会保留本次修改。';
  };
  input.oninput=input.onchange=remember;remember();
  show('edit',heading('微调本世界人物'),note('仅修改所选人物的公开栏。主控改名请到身份页。结构化关系、锁定栏和系统计算结果保持原样。'),
   pick.label,box.label,count,pair(action('取消编辑','cancelEdit'),action('预览修改','editPreview',true)));
 }
 async function compareEdit(){
  const db=await destination();ensure();
  changes=Object.fromEntries(working);
  personEditPatch(db,editId,changes,service.player?.());
  const items=editable.filter(f=>working.has(f.key)).map(f=>{
   const row=node('div');row.className='item';row.append(node('b',f.label),note('原　'+(f.value||'空白')),note('改　'+(changes[f.key]||'清空')));return row;
  });
  show('reviewEdit',heading('核对 '+items.length+' 处修改'),...items,archiveNote(),saveActions(),action('继续修改','editBack'));
 }
 function completed(text,retry=false){
  const label=editId?'已保存修改':'已导入图鉴';
  show('done',heading(label),note(text),pair(action('查看人物档案','view',true),...(retry?[action('只重试世界书归档','retryBook')]:[])));
  form.dataset.record=record;
 }
 async function syncBook(){
  ensure();
  const db=await service.read();ensure();
  if(db.contextKey!==snapshot.contextKey||db.revision!==lastCommit||!db.state.tables.T_CHAR_DOSSIER?.[record])throw Error('STALE');
  const report=await service.sync(ensure);ensure();
  if(report?.status!=='saved'||report.revision!==lastCommit)throw Error('ARCHIVE');
  completed('已同步并回读「'+report.name+'」。人物与叙事共用同一份档案。');
 }
 async function commitLocal(publish){
  const db=await destination();ensure();
  const patch=editId?personEditPatch(db,editId,changes,service.player?.()):
   personImportPatch(db,[{key:'name',value:name.input.value.trim()},...publicPick.filter(x=>x.input.checked).map(x=>x.f)]);
  const result=await service.commit(patch,ensure);ensure();
  if(!result?.state||result.contextKey!==snapshot.contextKey)throw Error('STALE');
  record=editId||patch.changes[0].recordId;
  submitted=true;lastCommit=result.revision;
  if(!result.state.tables.T_CHAR_DOSSIER?.[record])throw Error('STALE');
  if(publish)await syncBook();
  else if(editId)await refresh('T_CHAR_DOSSIER#'+record);
  else completed('已创建本世界人物，主控身份未变。');
 }
 async function select(doc){
  const {rows,skipped,parts}=receivePerson(doc,await destination());ensure();
  received={rows,skipped,parts};
  const world=book.rows.find(r=>r.type==='world');
  setting=field('目标世界 · 发送前可改',[world?.v.name,world?.v.era_name,world?.v.core_proposition].filter(Boolean).join('\n'),3);
  instructions=field('给缇斯亚的要求',adaptationNote,5);
  name=field('在这里使用的名字',rows.find(f=>f.key==='name').value);name.input.maxLength=120;
  rules=book.rows.filter(r=>r.type==='rule'&&r.v.proposition).map(r=>mark([r.title,r.v.proposition].join(' · ')));
  edits=new Map(rows.filter(f=>f.canAdapt).map(f=>[f.key,mark(f.label+'　'+f.value,defaultEdits.has(f.key))]));
  mode='original';preview();
 }
 async function verifySource(){
  if(!shelfPerson)return;
  try{await shelfPerson.verify();}catch{throw Error('STALE')}
  ensure();
 }
 async function destination(){
  await verifySource();
  const current=await service.read();ensure();
  if(!current?.state||current.contextKey!==service.contextKey||current.revision!==service.revision)throw Error('STALE');
  snapshot={contextKey:current.contextKey,revision:current.revision};
  return current;
 }
 function preview(){
  const {rows,skipped,parts}=received,adapt=mode==='adapt';
  const a=action('本人穿越','original',!adapt),b=action('画风适配','adapt',adapt);
  const info=fold('查看全部 '+rows.length+' 栏',...rows.map(f=>note(f.label+'　'+f.value)));
  const items=[name.label,pair(a,b),note(adapt?'缇斯亚按这里的世界返修勾选栏。其余资料只读，回稿逐项选择。':'保留原来的写法，直接新建角色。不会调用 AI 或切换主控。'),info];
  if(skipped.length||parts)items.push(note('仅供阅读，不迁移的附表 '+parts+' 张'+(skipped.length?'。不写入的栏有 '+skipped.join('、'):'')));
  items.push(note('关系、物品、进度和旧编号不在新世界生效。年龄、身量与历法按文字保留。'));
  if(adapt){
   const chosen=()=>[...edits.values()].filter(m=>m.input.checked).length;
   const select=fold('允许改写 · 已选 '+chosen()+' 栏',...[...edits.values()].map(x=>x.label));
   select.onchange=()=>select.querySelector('summary').textContent='允许改写 · 已选 '+chosen()+' 栏';
   items.push(select,setting.label);
   if(rules.length)items.push(fold('选用公开世界规则',...rules.map(x=>x.label)));
   items.push(instructions.label);
  }
  items.push(pair(action('重选','reset'),adapt?action('预览适配委托','prepare',true):action('确认载入当前存档','save',true)));
  show('preview',...items);
 }
 function named(){
  const next=name.input.value.trim();if(!next)throw Error('请填写名字');
  return received.rows.map(f=>f.key==='name'?{...f,value:next}:f);
 }
 async function prepare(){
  const db=await destination(),rows=named();
  personImportPatch(db,rows);
  const material=[setting.input.value,...rules.filter(x=>x.input.checked).map(x=>x.label.textContent)].filter(Boolean).join('\n');
  if(!material.trim())throw Error('请先写下目标世界的时代或画风');
  const registry=await service.genesis();ensure();
  const edit=new Set([...edits].filter(([,m])=>m.input.checked).map(([k])=>k));
  const input=adaptationInput(rows,edit,material,registry);draft=input.d;keys=input.keys;
  ai=service.genesisAI(live);
  packet=await ai.prepare(draft,'repair',keys,instructions.input.value);ensure();
  show('request',heading('确认本次适配'),note('发送至 '+(packet.target||'未配置连接')+' · 仅此一次'),note('允许修改 '+keys.length+' 栏。以下为完整发送内容。'),
   fold('查看完整委托',...packet.messages.map(m=>node('pre',m.content))),pair(action('返回调整','back'),...(packet.ready?[action('确认并发送一次','send',true)]:[])));
  if(!packet.ready)status.textContent='请先设置创世连接。';
 }
 async function send(){
  const pending=packet;packet=null;
  try{
   await destination();ensure();
   const raw=await ai.send(pending,controller.signal);ensure();
   const result=await ai.reply(draft,'repair',keys,raw);ensure();
   const diffs=[];accepted=new Map();reply=new Map();
   for(const f of named()){
    const v=result.values[f.key];
    if(!keys.includes(f.key)||!v?.trim()||v===f.value)continue;
    const item=node('div');item.className='item';
    const choice=mark('采用新稿 · '+f.label,true),before=note('原　'+f.value),after=node('div',v);
    after.className='after';before.className='before';item.append(choice.label,before,after);
    diffs.push(item);accepted.set(f.key,choice.input);reply.set(f.key,v);
   }
   show('compare',heading('核对改稿 · '+diffs.length+' 处变化'),note('取消勾选就保留原文。没有改动的栏照原稿载入。'),fold('缇斯亚的回信',note(result.body)),...diffs,pair(action('返回调整','back'),action('确认载入当前存档','save',true)));
  }catch(e){if(live()&&!controller.signal.aborted)preview();throw e}
 }
 async function save(){
  const db=await destination();ensure();
  const rows=named().map(f=>page==='compare'&&accepted.get(f.key)?.checked?{...f,value:reply.get(f.key)}:f);
  const patch=personImportPatch(db,rows);
  await verifySource();ensure();
  const receipt=await service.commit(patch,ensure);ensure();
  if(!receipt?.state||receipt.contextKey!==snapshot.contextKey)throw Error('STALE');
  show('done',heading('已载入 '+name.input.value),note('已新建人物档案。原存档与主控身份均保留。'),pair(action('查看新档案','view',true)));
  form.dataset.record=patch.changes[0].recordId;
 }
 async function handle(op){
  if(op==='shelf')return service.openShelf();
  if(op==='shelfPerson')return select(shelfPerson.doc);
  if(op==='workshop'||op==='openEdition'){
   const db=await destination();ensure();
   await chooseLocal(worldCast(db,op==='openEdition'?edition:null),op==='openEdition');
  }else if(op==='selectLocal')await previewLocal(Number(localPick.input.value));
  else if(op==='edit')await beginEdit();
  else if(op==='editPreview')await compareEdit();
  else if(op==='commitLocal'||op==='publish')await commitLocal(op==='publish');
  else if(op==='retryBook')await syncBook();
  else if(op==='books'){
   books=await service.list();ensure();
   if(!books.length){status.textContent='未找到其他可选的存档书。';return}
   bookPick=choose('选择存档书',books);
   show('books',heading('从存档书读取'),note('这里只列书名。选中后检查是否为缇斯亚存档。'),bookPick.label,pair(action('返回','reset'),action('读取这本书','load',true)));
  }else if(op==='load'){
   const raw=await service.book(books[Number(bookPick.input.value)]);ensure();
   people=await readDossierPeople(raw,service.owner);ensure();
   if(!people.length){status.textContent='这本存档没有可见人物。';return}
   personPick=choose('选择人物',people.map(d=>[d.名称,d.档案.find(x=>x.字段==='public_identity')?.内容].filter(Boolean).join(' · ')));
   show('people',heading('本书有 '+people.length+' 位人物'),personPick.label,pair(action('换一本','books'),action('查看角色','select',true)));
  }else if(op==='select')await select(people[Number(personPick.input.value)]);
  else if(op==='parse')await select(parseDossier(source.input.value));
  else if(op==='prepare')await prepare();
  else if(op==='send')await send();
  else if(op==='save')await save();
 }
 async function run(fn,op){
  if(!live()||busy||expired)return;
  busy=true;controller=new AbortController();form.inert=true;stats('collecting');status.textContent=op==='send'?'缇斯亚正在改稿…':'正在核对…';
  try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('TIMEOUT'))},op==='send'?180000:30000)});
   await Promise.race([fn(),timeout]);ensure();
   stats(op==='workshop'&&!local.length||op==='load'&&!people.length||op==='books'&&!books.length?'empty':'available',editId?working?.size||0:received?.rows.length??(local.length||people.length));
   if(status.textContent==='正在核对…')status.textContent='';
  }catch(e){
   if(!live())return;
   const timed=e.message==='TIMEOUT',code=submitted?'ATLAS_SYNC':editId?'ATLAS_EDIT':op==='send'||op==='prepare'?'ATLAS_ADAPT':'ATLAS_IMPORT';
   stats(timed?'timeout':'error',0,code);
   if(timed){expired=true;form.replaceChildren(note('请返回图鉴重新打开载入页。'))}
   if(submitted){
    completed('本地档案已保存，世界书同步尚未确认。请勿重复导入。',!timed&&e.message!=='STALE');
    return;
   }
   status.textContent=timed?'操作超时，未自动重试，请先核对结果。':e.message==='STALE'?'当前聊天或存档已变化，请重新打开图鉴。':
    op==='send'?'未收到有效的返修稿，请核对连接和请求记录。':op==='load'?'无法读取，请确认所选为其他聊天已同步的缇斯亚存档书。':
    /^(请选择|请先|请填写|请核对|这本|当前存档|未找到|缺少可用|档案|文件超过)/.test(e.message)?e.message:'操作未完成，请检查档案与当前存档。';
  }finally{clearTimeout(timer);busy=false;form.inert=false}
 }
 root.onclick=e=>{
  const op=e.target.dataset.transfer;if(!op||busy||expired&&op!=='view'||!live())return;
  if(op==='reset')return start();
  if(op==='editionFile')return form.querySelector('[type=file][accept*="json"]').click();
  if(op==='editBack')return editField(Math.max(0,editable.findIndex(x=>working.has(x.key))));
  if(op==='cancelEdit')return refresh('T_CHAR_DOSSIER#'+editId);
  if(op==='markAll'||op==='markNone'){for(const item of publicPick)item.input.checked=op==='markAll';return}
  if(op==='file')return form.querySelector('[type=file][accept*="yaml"]').click();
  if(op==='back'){reply=packet=null;return preview()}
  if(op==='original'||op==='adapt'){mode=op;return preview()}
  if(op==='view')return refresh('T_CHAR_DOSSIER#'+form.dataset.record);
  void run(()=>handle(op),op);
 };
 if(shelfPerson){void run(()=>handle('shelfPerson'),'shelfPerson');}
 else if(editId||edition){
  const op=editId?'edit':edition==='local'?'workshop':'openEdition';void run(()=>handle(op),op);
 }else start();
 return ()=>{controller?.abort();clearTimeout(timer)};
}
