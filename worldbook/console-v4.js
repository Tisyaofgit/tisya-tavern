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

// The form edits a local projection of the entry body. The host owns the
// one parser shared with delivery. Applying returns to the ordinary draft.
const programFields={
 age:{table:'T_CHAR_DOSSIER',subject:'player',field:'age_raw'},
 place:{table:'T_STATIC_PLACES',subject:'scene',field:'name'},
 stage:{table:'T_CHAR_DOSSIER',subject:'player',field:'life_stage'},
 skill:{table:'T_CHAR_SKILLS',subject:'record',field:'proficiency'},
 gauge:{table:'T_DYN_ENTITY_GAUGES',subject:'record',field:'value'}
};
const programOps={eq:'等于',ne:'不等于',lt:'小于',lte:'不大于',gt:'大于',gte:'不小于'};
const programJSON=value=>JSON.stringify(value,null,2);

// Keep each JSON draft as typed, including temporarily invalid edits while
// switching rows. Only the host parser serializes these into the book.
const declarationTypes={
 dimension:['维度','tide',{label:'潮高',aliases:['潮位'],min:-50,max:150,unit:'厘米'},'上下限界定有效读数。单位只作说明，需要换算时请先登记公式。'],
 axis:['四极视图','axis.wind',{label:'航向',x:{negative:{id:'west',label:'西'},positive:{id:'east',label:'东'}},y:{negative:{id:'south',label:'南'},positive:{id:'north',label:'北'}}},'正极减去负极。每一端可登记新极点，或填写已有极点编号。'],
 tag:['标签与画像','ferry.calm',{label:'宜渡',summary:'船能贴岸，跳板够得着石阶。',tendency:'从船夫腾出来的那只手写起。',profile:{潮位:{target:40,radius:20}}},'summary 是释义，tendency 是描写倾向。别名只用来找回同一标签。画像可引用多项维度。可加 trajectory，用成长差值 delta 或共现偏移 mix 选择设定、叙事与审美方向。'],
 graph:['多维标签图','autonomy',{label:'收与放',vertices:['克制','放纵'],layout:{克制:[1,0],放纵:[-1,0]},lines:[{from:'克制',to:'放纵'}],opposites:[['克制','放纵']],edges:[{from:'克制',to:'放纵',weight:-10}]},'vertices 列出标签，layout 定义二维或三维位置，lines 描述连线。opposites 标记对向关系。edges 用正负权重表示促进或抑制。faces 在多项同时达标时推得标签或提供描写。加 complete:true 要求所有顶点都有读数。'],
 locate:['定位与比较','合宜',{profile:'宜渡',values:{tide:'水位'}},'示例用数值宏「水位」计算画像。可用 channels 选择 setting、narrative、aesthetic。也支持 comparison 比较读数，或用 {"describe":"宜渡","part":"tendency"} 取倾向。用 {"journey":"放纵","base":"初值","growth":"成长","part":"narrative"} 读同一对象的成长方向。图默认只读对象本身。在图上加 "vector":{"克制":{"target":80,"radius":30}} 取匹配分数（0 至 100）。只看实测顶点，缺值不命中。part 取 model 可读联动推算，view 另计阅读偏移，narrative 只取显式关联的写作材料。用 {"graph":"autonomy","base":"初值","growth":"成长"} 读整张图。初值与成长是同一行的 JSON 对象文本宏。把 growth 换成 history 可读同一行的时序数组宏。含首个时点在内，按时间递增列出 2 到 256 项，每项包含数值时点 at 和相对初值的累计增量 growth。指定 vertex 后可用 part 取路程 travel、最近变化 step 或折返次数 turns。'],
 table:['玩法表','DLC_LIGHTHOUSE',{label:'灯塔'},'先登记 @package，再给表添加原子字段。表标识用 DLC_ 加大写字母、数字和下划线。也能用 fields 数组复用已命名的原子。'],
 field:['原子字段','时长',{table:'DLC_LIGHTHOUSE',key:'hours',label:'燃灯时长',type:'INTEGER',minimum:0,required:true,expression:'{x}小时'},'可选 TEXT、LONG_TEXT、NUMBER、INTEGER、BOOL、ENUM。枚举用 enum 数组。去掉 table 后可在多张表的 fields 里引用此原子。'],
 skin:['日夜配色','雾灯',{day:{accent:'#315f76'},night:{accent:'#91ddeb'}},'仅限六位十六进制颜色，支持 ink、muted、accent、panel、control、tooltip、border、orb、shadow、surface。'],
 package:['扩展包','harbor.core',{version:'1.0.0',dependencies:[]},'每册最多一个包。依赖项填写 id 和 range。依赖 tisya.base 1.0.0 可在表的 fields 中引用基础名称、基础说明、基础数量、基础数值、基础启用。改定义时请升级版本。'],
 calendar:['历法字段','潮汐',{source:'world',parts:[{label:'涨潮',size:'360'},{label:'退潮',size:'360'}]},'用世界时钟分段。在宏列表添加 {"name":"潮名","mode":"calendar","field":"潮汐","output":"label"} 可读取时段名。'],
 formula:['数值公式','双倍水位',{base:'水位',steps:[{op:'multiply',value:'2'}]},'请先在本书或故事中登记数值宏「水位」。'],
 type:['对象类型','码头',{label:'码头',parents:[],capabilities:['靠泊']},'可声明父类型和能力键。'],
 assignment:['对象绑定','东港',{table:'T_STATIC_PLACES',recordId:'port',types:['码头']},'先声明「码头」类型，再把 port 换成已有地点的记录 ID。'],
 model:['对象模板','摘要',{parts:[{key:'名称',field:'name',required:true},{key:'说明',field:'description',label:'说明'}],separator:'｜'},'parts 按顺序列部件，key 给部件命名。field 读取对象本行的字段，required 标记必需项。也可用 {"key":"概览","form":"简表名"} 或 {"key":"读数","locate":{"graph":"取舍","base":"start","growth":"change"}}。这里 start 和 change 是本行的字段名。用 include 数组复用其他模板。'],
 object:['对象装配','灯台',{model:'摘要',table:'DLC_BEACON',subject:'record',recordId:'first',take:['名称','说明']},'先登记「摘要」模板。示例使用灯台表 DLC_BEACON 的 first 记录。表可引用 tisya.base 的基础名称和基础说明。take 选择部件，省略时取全部。正文用 {{灯台}} 取整组，或用 {{灯台_名称}} 单取名称。'],
 form:['档案简表','泊位',{table:'T_STATIC_PLACES',columns:[{key:'name',expression:'「{x}」'}],separator:'，'},'{x} 代表字段值。在宏列表添加 {"name":"地方","table":"T_STATIC_PLACES","subject":"scene","mode":"form","format":"泊位"} 可读取当前地点简表。'],
 state:['状态机','港况',{initial:'平静',transitions:[{from:'平静',to:'警戒',when:{macro:'水位',compare:'gte',value:'80'}}]},'示例使用数值宏「水位」判断状态。']
};
function declarationControls(){
 const {declarations:rows}=sheet.fields;
 const idx=sheet.declarationIndex??0,row=rows[idx];
 const option=(value,label,selected)=>'<option value="'+esc(value)+'" '+(selected?'selected':'')+'>'+esc(label)+'</option>';
 const command=(key,text,attr='')=>'<button type="button" data-declaration-command="'+key+'" '+attr+'>'+text+'</button>';
 const types=Object.entries(declarationTypes).map(([kind,[label]])=>option(kind,label+' · @'+kind,kind===sheet.declarationKind)).join('');
 const add='<div class="flex"><select aria-label="选择声明种类" id="program-declaration-type" data-declaration-field="type">'+types+'</select>'+command('add','添加声明')+'</div>';
 if(!row)return add;
 const choices=rows.map((item,i)=>option(i,(i+1)+' · '+declarationTypes[item.kind][0]+' · '+(item.id.trim()||'未命名'),i===idx)).join('');
 const [label,,,help]=declarationTypes[row.kind];
 const remove=sheet.removingDeclaration?command('cancel','保留')+command('remove','确认移除「'+esc(row.id||label)+'」','class="danger"'):command('ask','移除此项');
 return add+'<label class="field"><span>编辑声明 · 共 '+rows.length+' 项</span><select id="program-declaration-index" data-declaration-field="index">'+choices+'</select></label>'+
  '<label class="field"><span>'+label+'标识</span><input id="program-declaration-id" data-declaration-field="id" value="'+esc(row.id)+'"></label>'+
  '<label class="field"><span>定义 · JSON 对象</span><textarea id="program-declaration-data" data-declaration-field="data" rows="6" spellcheck="false">'+esc(row.data)+'</textarea></label>'+
  '<p class="hint">'+esc(help)+'</p><div class="flex">'+command('sample','填入示例',row.data.trim()||row.id.trim()?'hidden':'')+remove+'</div>';
}
function updateDeclarations(focus){
 sheet.removingDeclaration=focus==='remove';
 $('[data-declaration-controls]').innerHTML=declarationControls();
 const target=$('#program-declaration-'+focus)??$('[data-declaration-command="'+focus+'"]');
 target?.focus();
}
function editDeclaration(node){
 const action=node.dataset.declarationCommand,field=node.dataset.declarationField;
 if(!action&&!field)return;
 if(sheet?.type!=='programEntry'||sheet.pending||sheet.confirm||sheet.fields?.kind!=='define')return;
 const rows=sheet.fields.declarations,idx=sheet.declarationIndex??0,row=rows[idx];
 if(field==='type'){sheet.declarationKind=node.value;return;}
 if(field==='index'){sheet.declarationIndex=Number(node.value);updateDeclarations('index');return;}
 if(action==='ask'||action==='cancel'){updateDeclarations(action==='ask'?'remove':'ask');return;}
 let focus;
 if(action==='add'){
  const kind=sheet.declarationKind??'package';
  if(kind==='package'&&rows.some(d=>d.kind===kind)){programError(Error('当前条目已有扩展包，请选择原声明编辑。'));return;}
  sheet.declarationIndex=rows.push({kind,id:'',data:''})-1;focus='id';
 }else if(action==='sample'&&!row.id.trim()&&!row.data.trim()){
  const [,id,data]=declarationTypes[row.kind];
  row.id=id;row.data=programJSON(data);focus='id';
 }else if(action==='remove'&&sheet.removingDeclaration){
  rows.splice(idx,1);sheet.declarationIndex=Math.max(0,Math.min(idx,rows.length-1));focus=rows.length?'index':'type';
 }else if(field==='id'||field==='data'){
  row[field]=node.value;
  $('[data-declaration-command="sample"]').hidden=!!(row.data.trim()||row.id.trim());
  if(field==='id')$('#program-declaration-index').options[idx].textContent=(idx+1)+' · '+declarationTypes[row.kind][0]+' · '+(row.id.trim()||'未命名');
  if(sheet.removingDeclaration)focus=field;
 }else return;
 sheet.dirty=true;
 $('[data-program-error]').textContent='';
 if(focus)updateDeclarations(focus);
 if(action)notifyHost();
}
function programDeclarations(rows){
 return rows.map(({kind,id,data},index)=>{
  const value=id.trim();
  if(!value)throw Error('请填写第 '+(index+1)+' 项声明的标识。');
  let parsed;
  try{parsed=JSON.parse(data);}catch{}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('请为第 '+(index+1)+' 项声明填写 JSON 对象。');
  return {kind,id:value,data:parsed};
 });
}

function programFieldsFor(row,source){
 const rule=row?.when,keys=Object.keys(rule??{});
 const simple=keys.length===3&&typeof rule.macro==='string'&&typeof rule.value==='string'&&Object.hasOwn(programOps,rule.compare);
 const whenKind=!rule?'always':simple?'compare':keys.length===1&&typeof rule.conditionRef==='string'?'reference':'custom';
 return {kind:row?.kind??'entry',id:row?.id??'',chance:row?.chance??100,chanceTags:row?.chanceTags,order:row?.order??0,pool:row?.pool??'',weight:row?.weight??1,
  guideVia:[row?.guide?.via??''].flat().join('，'),guideChannel:row?.guide?.channel??'narrative',guideMin:row?.guide?.min??'',
  whenKind,left:simple?rule.macro:'',op:simple?rule.compare:'eq',right:simple?rule.value:'',ref:rule?.conditionRef??'',
  condition:rule?programJSON(rule):'',body:row?.body??source,macros:programJSON(row?.macros??[]),rules:programJSON(row?.rules??[]),
  declarations:(row?.declarations??[]).map(({kind,id,data})=>({kind,id,data:programJSON(data)})),
  binding:'stage',alias:'',record:''};
}
const programActive=editingSheet=>sheet===editingSheet&&draft===editingSheet.owner&&draft?.content===editingSheet.source&&hostVersion===editingSheet.version;
async function openProgramEntry(){
 if(!HOST_MODE||!draft||hostBusy||sheet)return;
 syncDraft();
 if(draft.mode==='condition'){say('请先在激活方式中移除原生条件，再用扩展条目的条件引用选择门禁。');return;}
 const panel=sheet={type:'programEntry',owner:draft,version:hostVersion,source:draft.content};
 renderSheet();
 try{
  const row=await hostCall('entryProgram',{operation:'parse',content:panel.source});
  if(!programActive(panel)){
   if(sheet===panel){closeSheet();say('原条目已变化，请重新打开。');}
   return;
  }
  panel.fields=programFieldsFor(row,panel.source);
  panel.parsed=!!row;
  panel.examples=!panel.source.trim();
  renderSheet();
  $('#program-id')?.focus();
 }catch(e){if(sheet===panel){closeSheet();say(e.message);}}
}
function exampleProgram(key){
 if(!sheet?.examples||sheet.dirty||sheet.pending)return;
 const age=key==='child'?'5':'15';
 const samples={
  portrait:{id:'年龄画像'+age,when:{macro:'年龄',compare:'eq',value:age},body:age==='5'?'一紧张就攥着衣角，小声问能不能再讲一次。':'说着自己会处理，走到门口却停下等人跟上来。'},
  port:{id:'港口偶遇',chance:35,macros:[{name:'当前地点',mode:'value',...programFields.place}],
   when:{macro:'当前地点',compare:'eq',value:'港口'},body:'<%= macro("当前地点") %>传来一阵骚动。<%= pick("港口见闻") %>'},
  item:{kind:'item',pool:'港口见闻',id:'空船',weight:2,body:'一艘空船自己靠了岸，甲板上还留着一排湿脚印。'}
 };
 sheet.fields=programFieldsFor(samples[key]??samples.portrait,'');
 sheet.dirty=true;renderSheet();notifyHost();
}
function editProgramField(input){
 const panel=sheet;
 if(panel?.type!=='programEntry'||!panel.fields||panel.pending)return;
 const name=input.dataset.programField;
 if(!Object.hasOwn(panel.fields,name))return;
 panel.fields[name]=input.value;panel.dirty=true;
 const samples=$('[data-program-samples]');if(samples)samples.hidden=true;
 if(input.tagName==='SELECT')refreshProgramFields();
}
function refreshProgramFields(){
 const data=sheet.fields;
 if(data.kind==='define')$('[data-program-definitions]').open=true;
 for(const el of document.querySelectorAll('[data-program-for]')){
  const [field,...options]=el.dataset.programFor.split(' ');
  el.hidden=!options.includes(data[field]);
 }
}
function programList(value,label){
 try{const list=JSON.parse(value.trim()||'[]');if(Array.isArray(list))return list;}catch{}
 throw Error(label+'需要填写 JSON 数组，请检查引号和括号。');
}
function addProgramMacro(){
 const fields=sheet.fields;
 const definition=programFields[fields.binding],name=fields.alias.trim(),recordId=fields.record.trim();
 if(!name)throw Error('请填写宏名。');
 const list=programList(fields.macros,'宏列表');
 if(list.some(m=>m?.name===name))throw Error('宏列表已有同名定义。');
 if(definition.subject==='record'&&!recordId)throw Error('请填写记录 ID。');
 list.push({name,mode:'value',...definition,...(definition.subject==='record'?{recordId}:{})});
 fields.macros=programJSON(list);fields.alias=fields.record='';
 sheet.dirty=true;notifyHost();
}
function registerProgramMacro(){
 try{addProgramMacro();renderSheet();$('#program-alias')?.focus();}
 catch(e){programError(e);}
}
function programError(e){
 const error=$('[data-program-error]');
 if(error){$('[data-program-panel]').inert=false;error.textContent=e.message;error.focus();}
}
function readProgramRow(f){
 const number=(key,label)=>{
  if(String(f[key]).trim()!==''&&Number.isFinite(Number(f[key])))return Number(f[key]);
  throw Error('请填写'+label+'。');
 };
 if(f.alias.trim()||f.record.trim())throw Error('请先把新宏添加到列表，或清空未添加的宏名与记录 ID。');
 const row={kind:f.kind,id:f.id.trim(),macros:programList(f.macros,'宏列表'),rules:programList(f.rules,'规则列表')};
 if(f.kind==='define'){
  if(f.guideVia.trim()||String(f.guideMin).trim())throw Error('请先在触发条目中清空标签关联与门槛。');
  if(f.body.trim()||f.whenKind!=='always')throw Error('定义条目不含正文与触发条件。请切回触发条目，先清空正文并取消条件。');
  if(f.declarations.length)row.declarations=programDeclarations(f.declarations);
  return row;
 }
 if(f.declarations.length)throw Error('请切回「只登记定义」处理扩展声明，改用途前需要先移除全部声明。');
 row.body=f.body;
 if(f.guideVia.trim()||String(f.guideMin).trim()){
  const names=f.guideVia.split(/[,，]/u).map(name=>name.trim());
  if(names.some(name=>!name))throw Error('请填写标签定位宏名。');
  row.guide={via:names.length===1?names[0]:names,channel:f.guideChannel};
  if(String(f.guideMin).trim())row.guide.min=number('guideMin','标签门槛');
 }
 if(f.kind==='item'){row.pool=f.pool.trim();row.weight=number('weight','权重');}
 else{
  row.chance=number('chance','概率');row.order=number('order','顺序');
  if(f.chanceTags)row.chanceTags=f.chanceTags;
 }
 if(f.whenKind==='compare'){
  if(!f.left.trim()||!f.right.trim())throw Error('请填写用于比较的宏名和比较值。');
  row.when={macro:f.left.trim(),compare:f.op,value:f.right};
 }
 if(f.whenKind==='reference'){
  if(!f.ref.trim())throw Error('请填写或选择已登记的条件标识。');
  row.when={conditionRef:f.ref.trim()};
 }
 if(f.whenKind==='custom'){
  try{row.when=JSON.parse(f.condition);}catch{throw Error('请检查条件 JSON 的引号和括号。');}
 }
 return row;
}
async function applyProgramEntry(){
 const panel=sheet;
 if(!panel?.fields||panel.pending||hostBusy)return;
 try{
  if(panel.parsed&&!panel.dirty){closeSheet();return;}
  const row=readProgramRow(panel.fields);
  panel.pending=true;
  const area=$('[data-program-panel]');if(area)area.inert=true;
  const result=await hostCall('entryProgram',{operation:'format',row});
  if(sheet!==panel)return;
  if(!programActive(panel)||typeof result!=='string'||draft.mode==='condition')throw Error('原条目已变化，请返回正文重新打开。');
  draft.content=result;sheet=null;
  render();say('已写入正文草稿。暂存条目后可继续编辑，保存全部后生效。');
 }catch(e){if(panel===sheet)programError(e);}
 finally{
  panel.pending=false;
  if(sheet===panel){const area=$('[data-program-panel]');if(area)area.inert=false;}
 }
}
const sheetBeforeProgram=sheetContent,closeBeforeProgram=closeSheet,unsavedBeforeProgram=hasUnsaved;
hasUnsaved=function(){return !!(sheet?.type==='programEntry'&&sheet.dirty)||unsavedBeforeProgram();};
closeSheet=function(discard=false){
 const program=sheet?.type==='programEntry';
 if(program&&sheet.pending)return;
 if(program&&sheet.dirty&&!discard){sheet.confirm=true;renderSheet();return;}
 closeBeforeProgram();
 if(program){notifyHost();$('[data-program-open]')?.focus();}
};
sheetContent=function(){
 if(sheet?.type!=='programEntry')return sheetBeforeProgram();
 const f=sheet.fields;
 if(!f)return '<p role="status">正在读取扩展条目…</p>';
 if(sheet.confirm)return '<h2>放弃表单修改？</h2><p>正文草稿会保持原样。</p><div class="sheet-footer"><button onclick="sheet.confirm=false;renderSheet()">继续编辑</button><button class="danger" onclick="closeSheet(true)">放弃表单修改</button></div>';
 const attrs=key=>'id="program-'+key+'" data-program-field="'+key+'"';
 const label=(name,control)=>'<label class="field"><span>'+name+'</span>'+control+'</label>';
 const input=(key,name,attr='')=>label(name,'<input '+attrs(key)+' '+attr+' value="'+esc(f[key])+'">');
 const area=(key,name,rows=3)=>label(name,'<textarea '+attrs(key)+' rows="'+rows+'">'+esc(f[key])+'</textarea>');
 const select=(key,name,options)=>label(name,'<select '+attrs(key)+'>'+Object.entries(options).map(([value,title])=>'<option value="'+esc(value)+'" '+(value===f[key]?'selected':'')+'>'+esc(title)+'</option>').join('')+'</select>');
 const show=(check,html)=>{
  const [key,...options]=check.split(' ');
  return '<div data-program-for="'+check+'" '+(options.includes(f[key])?'':'hidden')+'>'+html+'</div>';
 };
 const pair=(...items)=>'<div data-program-pair>'+items.join('')+'</div>';
 const choices=(hostCapabilities.conditionRules??[]).filter(r=>r.valid!==false);
 const samples=sheet.examples&&!sheet.dirty?'<div class="flex" data-program-samples><span>填入示例</span>'+Object.entries({child:'5 岁画像',teen:'15 岁画像',port:'港口偶遇',item:'见闻池项'}).map(([k,label])=>'<button type="button" data-program-example="'+k+'">'+label+'</button>').join('')+'</div>':'';
 const when=select('whenKind','抽取前的条件',{always:'不设条件',compare:'比较宏值',reference:'已登记门禁',custom:'组合条件 · JSON'})+
  show('whenKind compare',input('left','数值或文本宏名')+pair(select('op','比较方式',programOps),input('right','比较值'))+'<p class="hint">可用本书或故事已有的宏。年龄示例共用「年龄」。若还没有，新建「只登记定义」（@define）条目，选择「主控年龄（精确数值）」并登记一次。</p>')+
  show('whenKind reference',input('ref','条件标识','list="program-gates"')+'<datalist id="program-gates">'+choices.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+'</option>').join('')+'</datalist>')+
  show('whenKind custom',area('condition','条件对象')+'<p class="hint">可用 all、any 组合多个条件，或填写 {"ruleRef":"规则名"}。</p>');
 const guide='<details '+(f.guideVia?'open':'')+'><summary>关联标签与描写方向</summary>'+
  input('guideVia','标签定位宏名 · 可用逗号分隔')+
  pair(select('guideChannel','条目用途',{setting:'设定',narrative:'叙事',aesthetic:'审美引导'}),
   input('guideMin','最低匹配值（默认 1）','type="number" step="any" min="0" max="100"'))+
  '<p class="hint">填入 @locate 的宏名，例如「合宜」。任一定位达标后，仍需通过本条条件。标签强度最高 4，画像最高 100。标签图可用顶点的 current 或 effective，最高 100。</p></details>';
 const defs='<details '+(f.kind==='define'||f.macros!=='[]'||f.rules!=='[]'||f.alias?'open':'')+' data-program-definitions><summary>本书共用的宏与规则</summary>'+
  pair(select('binding','取值来源',{age:'主控年龄（精确数值）',stage:'主控 · 生命阶段',place:'当前场景 · 地点名称',skill:'技能 · 熟练度',gauge:'动态状态 · 当前数值'}),input('alias','新宏名','maxlength="36"'))+
  show('binding skill gauge',input('record','所在表的记录 ID'))+
  '<button type="button" onclick="registerProgramMacro()">添加到宏列表</button><p class="hint">每个宏只需在本书登记一次。定义和池项都不会自行注入。</p>'+
  area('macros','宏列表 · JSON')+area('rules','规则列表 · JSON')+'</details>';
 return '<div data-program-panel><h2>缇斯亚扩展条目</h2><p class="hint">保存后在故事资料中勾选本书。扩展按条目启用状态和下方条件工作，原生关键词与概率不叠加。</p>'+
  samples+pair(select('kind','条目用途',{entry:'触发条目',item:'清单池项',define:'只登记定义'}),input('id','本书唯一标识','maxlength="64"'))+
  show('kind entry',pair(input('chance','触发概率 %','type="number" min="0" max="100" step="0.000001"'),input('order','顺序','type="number" min="-1000000" max="1000000"'))+
   '<p class="hint">'+(f.chanceTags?'已从正文读出整段概率。修改上方概率会同步更新原有标签。':'也可保留 100，在正文填写 &lt;% if (chance(35)) { %&gt;整段正文&lt;% } %&gt;。两种写法只选一种。')+'</p>')+
  show('kind item',pair(input('pool','清单池名','maxlength="64"'),input('weight','抽取权重','type="number" min="1" max="1000000"'))+'<p class="hint">启用后只进入候选池。用同名池登记多项，各项按权重参与抽取。</p>')+
  show('kind entry item',guide+when+area('body','正文模板',4)+'<p class="hint">读宏可写 {{年龄}} 或 &lt;%= macro("年龄") %&gt;。触发条目可用 &lt;%= pick("港口见闻") %&gt; 抽取本书的池项。</p>')+
  show('kind define','<details open><summary>扩展声明</summary><div data-declaration-controls>'+declarationControls()+'</div></details>')+
  defs+'<p data-program-error class="error" role="alert" tabindex="-1"></p><div class="sheet-footer"><button type="button" onclick="closeSheet()">返回</button><button class="primary" type="button" data-program-submit onclick="applyProgramEntry()">写入正文草稿</button></div></div>';
};
for(const event of ['input','change'])document.addEventListener(event,e=>{
 if(e.target?.dataset?.programField)editProgramField(e.target);
 if(e.target?.dataset?.declarationField&&(event==='change')===(e.target.tagName==='SELECT'))editDeclaration(e.target);
},true);
document.addEventListener('click',e=>{
 if(e.target?.dataset?.programExample)exampleProgram(e.target.dataset.programExample);
 if(e.target?.dataset?.declarationCommand)editDeclaration(e.target);
});

render();
