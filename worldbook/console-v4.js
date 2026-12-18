// Character links and common file operations stay inside this UI.
let linkCharacters=[],linkCharacter='',linkValue=null,deleteImpact=null,linkDraft=null,batchBooks=new Set(),batchDeletePlan=null;
const bindingDirty=()=>!!linkValue&&!!linkDraft&&JSON.stringify(linkDraft)!==JSON.stringify({primary:linkValue.primary,extra:linkValue.extra});
function editBinding(){if(!linkDraft||!$('#link-primary'))return;linkDraft.primary=$('#link-primary').value;const checked=[...document.querySelectorAll('[data-link-extra]:checked')].map(x=>x.dataset.linkExtra);linkDraft.extra=[...linkDraft.extra.filter(n=>checked.includes(n)),...checked.filter(n=>!linkDraft.extra.includes(n))];notifyHost();}
function moveLinkExtra(index,delta){if(!linkDraft||!linkDraft.extra[index+delta])return;[linkDraft.extra[index],linkDraft.extra[index+delta]]=[linkDraft.extra[index+delta],linkDraft.extra[index]];notifyHost();render();}
function discardBinding(){linkDraft=linkValue?{primary:linkValue.primary,extra:[...linkValue.extra]}:null;render();}
const notifyV3=notifyHost;notifyHost=function(){if(hostPort)hostPort.postMessage({method:'state',payload:{dirty:hasUnsaved(),bindingDirty:bindingDirty(),busy:hostBusy}})};
window.addEventListener('beforeunload',e=>{if(bindingDirty()){e.preventDefault();e.returnValue=''}});
const renderV3=render,booksPageV3=booksPageV2,sheetContentV3=sheetContent;
async function manageJob(fn){if(hostBusy)return;hostBusy=true;hostError='';render();notifyHost();try{return await fn()}catch(e){hostError=e.message;say(e.message)}finally{hostBusy=false;render();notifyHost()}}
async function selectLinkCharacter(id){if(hasUnsaved()||bindingDirty()){say('请先保存或取消当前世界书／绑定草稿');render();return}await manageJob(async()=>{linkCharacters=await hostCall('characters');linkCharacter=id??linkCharacter??'';if(!linkCharacters.some(c=>c.id===linkCharacter))linkCharacter=linkCharacters[0]?.id??'';linkValue=linkCharacter?await hostCall('bindingRead',{id:linkCharacter}):null;linkDraft=linkValue?{primary:linkValue.primary,extra:[...linkValue.extra]}:null;});}
reservedBindingsHTML=function(){return `<div class="panel bindings"><h2>角色卡 · 世界书绑定</h2><p class="hint">切换下方角色只改变编辑目标，不切换当前聊天。</p><div class="binding-row"><span>角色卡</span><select aria-label="绑定目标角色" onchange="selectLinkCharacter(this.value)"><option value="">选择角色</option>${linkCharacters.map(c=>`<option value="${esc(c.id)}" ${c.id===linkCharacter?'selected':''}>${esc(c.name)}</option>`).join('')}</select><button onclick="selectLinkCharacter()">刷新</button></div>${linkValue?`<label class="field"><span>主世界书</span><select id="link-primary" onchange="editBinding()"><option value="">不绑定</option>${linkValue.names.map(n=>`<option value="${esc(n)}" ${n===(linkDraft?.primary??linkValue.primary)?'selected':''}>${esc(n)}</option>`).join('')}</select></label><p class="hint">附加世界书 · 上方优先</p><div>${(linkDraft?.extra??linkValue.extra).map((n,i)=>`<div class="binding-row"><span>${esc(n)}</span><button onclick="moveLinkExtra(${i},-1)">↑</button><button onclick="moveLinkExtra(${i},1)">↓</button></div>`).join('')}</div><div class="flex wrap">${linkValue.names.map(n=>`<label class="checkfield"><input type="checkbox" data-link-extra="${esc(n)}" onchange="editBinding()" ${(linkDraft?.extra??linkValue.extra).includes(n)?'checked':''}>${esc(n)}</label>`).join('')}</div><button class="primary" onclick="saveCharacterLinks()">保存此角色绑定</button><button onclick="discardBinding()">取消绑定修改</button><p class="tisya-field-help">只修改本角色主书及附加书。解除绑定保留卡内嵌入内容；聊天书与用户身份书各自独立。</p>`:'<p class="hint">选择角色后查看并修改绑定。</p>'}</div>`};
async function saveCharacterLinks(){if(hasUnsaved()){say('先保存或放弃世界书条目草稿');return}editBinding();const {primary,extra}=structuredClone(linkDraft);await manageJob(async()=>{linkValue=await hostCall('bindingSave',{...linkValue,primary,extra});linkDraft={primary:linkValue.primary,extra:[...linkValue.extra]};setHostData(await hostCall('load'));hostSaved='角色主书与附加书绑定已保存';});}
nativeManage=async function(id=book,action='manage'){if(hasUnsaved()){say('请先保存或放弃当前草稿');return}if(action==='delete'){await manageJob(async()=>{deleteImpact=await hostCall('deleteImpact',{id});sheet={type:'hostDelete'};renderSheet()});return}if(action==='rename'){await manageJob(async()=>{deleteImpact=await hostCall('deleteImpact',{id});sheet={type:'hostRename'};renderSheet()});return}sheet={type:'hostImport'};renderSheet()};
async function confirmWorldDelete(){const p=deleteImpact;if(!p)return;await manageJob(async()=>{await hostCall('deleteBook',{name:p.name,confirm:p.name,impact:p});sheet=null;deleteImpact=null;setHostData(await hostCall('load'));hostSaved='世界书及已列角色绑定已删除';});}
async function importWorldFile(){const file=$('#tisya-world-import-file').files[0],name=$('#tisya-world-import-name').value.trim();if(!file){say('请选择文件');return}await manageJob(async()=>{const result=await hostCall('importFile',{file,name});sheet=null;setHostData(await hostCall('load'));hostSaved='已导入：'+result.name;});}
exportBook=async function(id){if(hasUnsaved()){say('请先保存；未保存内容可导出草稿');return}await manageJob(async()=>{await hostCall('export',{id});hostSaved='已交给系统保存';});};
booksPageV2=function(){return booksPageV3().replaceAll('原生导入…','导入文件').replaceAll('重命名…','重命名').replace('角色绑定另行接入。','角色绑定可在下方设置。');};
async function confirmWorldRename(){const p=deleteImpact,name=$('#tisya-world-rename-name').value.trim();await manageJob(async()=>{const result=await hostCall('renameBook',{name:p.name,newName:name,confirm:p.name,impact:p});sheet=null;deleteImpact=null;linkValue=null;linkDraft=null;linkCharacters=[];setHostData(await hostCall('load'));hostSaved='世界书已改名：'+result.name;});}
function updateBookBatchTools(){const count=document.querySelector('[data-book-batch-count]'),remove=document.querySelector('[data-book-batch-remove]');if(count)count.textContent='已选 '+batchBooks.size+' 本';if(remove)remove.disabled=!batchBooks.size||hostBusy;}
function enhanceBookBatch(){if(view!=='books')return;const valid=new Set(books.map(row=>row.id));batchBooks=new Set([...batchBooks].filter(id=>valid.has(id)));const cards=[...document.querySelectorAll('.tisya-book-card[data-book-id]')];if(!cards.length)return;const toolbar=document.createElement('section');toolbar.className='panel tisya-book-batch-tools';const title=document.createElement('h2');title.textContent='批量管理世界书';const count=document.createElement('p');count.className='hint';count.dataset.bookBatchCount='';const row=document.createElement('div');row.className='flex wrap';const make=(label,fn)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=fn;row.append(button);return button;};make('全选当前列表',()=>{for(const id of valid)batchBooks.add(id);document.querySelectorAll('[data-book-batch]').forEach(input=>{input.checked=true;});updateBookBatchTools();});make('清空选择',()=>{batchBooks.clear();document.querySelectorAll('[data-book-batch]').forEach(input=>{input.checked=false;});updateBookBatchTools();});const remove=make('批量删除',openWorldBatchDelete);remove.dataset.bookBatchRemove='';remove.className='danger';toolbar.append(title,count,row);cards[0].before(toolbar);for(const card of cards){const id=card.dataset.bookId,book=books.find(row=>row.id===id);if(!book)continue;const label=document.createElement('label');label.className='checkfield tisya-book-batch-select';const input=document.createElement('input');input.type='checkbox';input.dataset.bookBatch=id;input.checked=batchBooks.has(id);input.setAttribute('aria-label','选择世界书 '+book.name);input.onchange=()=>{if(input.checked)batchBooks.add(id);else batchBooks.delete(id);updateBookBatchTools();};label.append(input,document.createTextNode('选择'));card.querySelector('.row')?.prepend(label);}updateBookBatchTools();}
async function openWorldBatchDelete(){if(hasUnsaved()||bindingDirty()){say('请先保存或放弃当前草稿');return}const names=books.filter(row=>batchBooks.has(row.id)).map(row=>row.name);if(!names.length)return;await manageJob(async()=>{batchDeletePlan=await hostCall('batchDeleteImpact',{names});sheet={type:'hostBatchDelete'};renderSheet();});}
async function confirmWorldBatchDelete(){if(!batchDeletePlan)return;await manageJob(async()=>{const result=await hostCall('batchDeleteBooks',{confirm:true,plan:batchDeletePlan});batchBooks.clear();batchDeletePlan=null;sheet=null;setHostData(await hostCall('load'));hostSaved='已批量删除 '+result.done+' 本世界书';});}
sheetContent=function(){if(sheet?.type==='hostBatchDelete'){const plan=batchDeletePlan;return `<h2>批量删除 ${plan.names.length} 本世界书？</h2><p class="warning">此操作不能撤销。将逐本解除已列绑定并回读确认；基点书和当前受管存档已在预检中排除。</p><p>${plan.names.map(name=>esc(name)).join('、')}</p><div class="sheet-footer"><button onclick="closeSheet()">取消</button><button class="danger" onclick="confirmWorldBatchDelete()">确认批量删除</button></div>`}if(sheet?.type==='hostRename'){const p=deleteImpact;return `<h2>世界书改名</h2><label class="field"><span>新名称</span><input id="tisya-world-rename-name" value="${esc(p.name)}"></label><p>角色主书：${p.characters.map(c=>esc(c.name)).join('、')||'无'}</p><p>附加书关联：${p.extra.map(x=>esc(x.name)).join('、')||'无'}</p><p class="warning">迁移已列角色、全局、现有身份与当前聊天绑定。其他历史聊天引用不会逐条改写，旧书名将不可用。</p><div class="sheet-footer"><button onclick="closeSheet()">取消</button><button class="primary" onclick="confirmWorldRename()">确认改名并迁移</button></div>`}if(sheet?.type==='hostImport')return `<h2>导入世界书</h2><p class="hint">JSON 或 PNG，保留宿主格式转换；同名文件不会被覆盖。</p><input type="file" id="tisya-world-import-file" accept=".json,.png"><label class="field"><span>新名称（可选）</span><input id="tisya-world-import-name" placeholder="留空使用文件名"></label><div class="sheet-footer"><button onclick="closeSheet()">取消</button><button class="primary" onclick="importWorldFile()">导入</button></div>`;if(sheet?.type==='hostDelete'){const p=deleteImpact;return `<h2>删除 ${esc(p.name)}？</h2><p class="hint">此操作不能撤销，将解除以下角色主书、附加书及全局启用；不会删除角色卡和聊天。</p><p>角色主书：${p.characters.map(c=>esc(c.name)).join('、')||'无'}</p><p>附加书关联：${p.extra.map(x=>esc(x.name)).join('、')||'无'}</p>${p.currentChat?'<p class="warning">当前聊天仍引用此书；历史聊天绑定不会自动逐个改写，删除后该引用不可用。</p>':''}<div class="sheet-footer"><button onclick="closeSheet()">取消</button><button class="danger" onclick="confirmWorldDelete()">确认删除</button></div>`}return sheetContentV3()};
render=function(){renderV3();enhanceBookBatch();const button=document.querySelector('header .tisya-native-link');if(button){button.textContent='导入文件';button.onclick=()=>nativeManage();}const sheetRoot=$('#sheet-root')??$('#sheet');if(sheetRoot)sheetRoot.classList.toggle('tisya-host-busy',hostBusy);};
const originalSetHostData=setHostData;setHostData=function(data){originalSetHostData(data);if(hostPort&&!linkCharacters.length)setTimeout(()=>selectLinkCharacter(),0);};

function openEntryCommit(){
 if(hostBusy||!hostReady||!hostCapabilities.entryCommit)return;
 if(draft&&draftChanged()&&!commitDraft())return;
 const baseline=JSON.parse(hostStateBaseline);
 const before=new Map(baseline.entries.map(entry=>[entry.uid,entry]));
 const savedBooks=new Set(baseline.books.map(item=>item.id));
 const current=new Map(entries.map(entry=>[entry.uid,entry]));
 const rows=[];
 for(const id of new Set([...before.keys(),...current.keys()])){
  const prior=before.get(id),entry=current.get(id)??null;
  if(JSON.stringify(prior)===JSON.stringify(entry))continue;
  const bookId=entry?.book??prior.book;
  const target=books.find(item=>item.id===bookId);
  const movable=prior&&entry&&prior.book!==entry.book;
  const newBook=!savedBooks.has(bookId);
  rows.push({id,bookId,entry,bookName:target?.name??'',title:(entry??prior).comment,
   action:entry?prior?'修改':'新增':'删除',reason:movable?'跨书移动用保存全部':newBook?'请先保存新书':''});
 }
 if(!rows.length){say('没有可提交的条目改动');return;}
 const selectedChanges=rows.some(row=>!row.reason&&selected.has(row.id));
 sheet={type:'entryCommit',rows:structuredClone(rows),selected:new Set(rows.filter(row=>!row.reason&&(!selectedChanges||selected.has(row.id))).map(row=>row.id))};
 renderSheet();
}
function toggleEntryCommit(index,checked){
 const row=sheet?.rows[index];
 if(!row||row.reason)return;
 if(checked)sheet.selected.add(row.id);else sheet.selected.delete(row.id);
 const submit=document.querySelector('[data-tisya-entry-submit]');
 if(submit)submit.disabled=!sheet.selected.size;
}
function applyEntryReceipt(result){
 const baseline=JSON.parse(hostStateBaseline);
 for(const {id,entry}of result.committed){
  const current=entries.findIndex(row=>row.uid===id),saved=baseline.entries.findIndex(row=>row.uid===id);
  if(!entry){if(saved>=0)baseline.entries.splice(saved,1);continue;}
  if(current>=0)entries[current]=entry;
  if(saved>=0)baseline.entries[saved]=entry;
  else{
   const next=entries.slice(current+1).find(row=>baseline.entries.some(savedRow=>savedRow.uid===row.uid));
   const insert=next?baseline.entries.findIndex(row=>row.uid===next.uid):baseline.entries.length;
   baseline.entries.splice(insert,0,entry);
  }
  if(id===editing){draft=structuredClone(entry);editorOrigin=JSON.stringify(draft);}
 }
 hostStateBaseline=JSON.stringify(baseline);
 plan=null;collectTags();
}
async function submitEntries(){
 if(hostBusy||sheet?.type!=='entryCommit')return;
 const batch=sheet;
 const groups=new Map();
 for(const row of batch.rows){
  if(row.reason||!batch.selected.has(row.id))continue;
  if(!groups.has(row.bookId))groups.set(row.bookId,[]);
  groups.get(row.bookId).push({id:row.id,entry:row.entry});
 }
 if(!groups.size)return;
 let saved=0;
 await manageJob(async()=>{
  for(const [bookId,changes]of groups){
   const result=await hostCall('saveEntries',{version:hostVersion,bookId,changes});
   applyEntryReceipt(result);
   const committed=new Set(result.committed.map(change=>change.id));
   for(const id of committed)batch.selected.delete(id);
   batch.rows=batch.rows.filter(row=>!committed.has(row.id));
   saved+=result.changed;hostSaved='已提交 '+saved+' 条改动';
  }
  if(sheet===batch)sheet=null;
  say(hostSaved);
 });
}
const batchPageBeforeEntries=batchPageV2;
batchPageV2=function(){
 return (HOST_MODE&&hostCapabilities.entryCommit?'<div class="shortcut-row"><button type="button" onclick="openEntryCommit()">按条目提交</button></div>':'')+batchPageBeforeEntries();
};
const sheetBeforeEntries=sheetContent;
sheetContent=function(){
 if(sheet?.type!=='entryCommit')return sheetBeforeEntries();
 return `<h2>按条目提交</h2><p class="hint">本次只保存勾选的条目。未选改动、排序和全局设置继续暂存。</p>
 <div>${sheet.rows.map((row,index)=>`<label class="checkfield"><input type="checkbox" ${sheet.selected.has(row.id)?'checked':''} ${row.reason||hostBusy?'disabled':''} onchange="toggleEntryCommit(${index},this.checked)"><span>${esc(row.action+' · '+row.bookName+' · '+(row.title||'无标题'))}${row.reason?' · '+esc(row.reason):''}</span></label>`).join('')}</div>
 <div class="sheet-footer"><button onclick="closeSheet()" ${hostBusy?'disabled':''}>返回</button><button class="primary" data-tisya-entry-submit ${!sheet.selected.size||hostBusy?'disabled':''} onclick="submitEntries()">提交勾选条目</button></div>`;
};
render();
