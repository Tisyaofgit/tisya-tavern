import {downloadJson} from '../browser-download.mjs'
import {catalog,modules} from './genesis-catalog.mjs'

// The 68 outlines are author-defined long-text headings, not a serialization
// of sheet(draft), which would include private or program-managed columns.
export function blueprintBookPages(id){
 const entry=catalog.get(id)
 if(!entry)throw Error('请选择内置创世蓝图。')
 const table='DLC_GENESIS_'+id
 const lines=['@tisya/1','@define '+id,'@package tisya.genesis.'+id.toLowerCase()+' {"version":"1.0.0"}',
  '@table '+table+' '+JSON.stringify({label:id+' · '+entry.title})]
 entry.labels.forEach((label,i)=>{
  const key=id+'_'+i
  lines.push('@field '+key+' '+JSON.stringify({table,key,label,type:'LONG_TEXT'}))
 })
 return [{content:lines.join('\n'),disable:false}]
}

// Program drafts share the workshop's save/restore lifecycle. Only authored
// pages cross the book boundary. Publishing values is a separate local action.
export function genesisBooks({root,api,book,registry,replaceForms,part,read,changed,toast,esc,button,option,current}){
 let index=0,stage='empty',code='OK',presetId=api?.presets[0]?.id
 const counts={imports:0,exports:0,installs:0,writes:0}
 const pages=()=>book()?.program??[]
 const requireLive=()=>{if(!current())throw Error('GENESIS_STALE')}
 const value=key=>root.querySelector('[data-program-'+key+']')?.value.trim()??''
 const download=(name,data)=>downloadJson(root.ownerDocument,name+'.worldbook.json',data)
 const report=()=>api?{stage,code,...counts,entries:pages().length,tables:registry()?.forms.filter(f=>f.book||f.bookBinding).length||0}:null
 function error(e){
  if(stage==='unavailable')return
  stage=e?.message==='timeout'?'timeout':'error'
  code=stage==='timeout'?'WORKSHOP_TIMEOUT':e?.code==='GENESIS_BOOK_STALE'?'GENESIS_BOOK_STALE':
   code==='GENESIS_BOOK_WRITE'?'GENESIS_BOOK_WRITE':'GENESIS_BOOK_FORMAT'
 }
 const success=()=>{stage='available';code='OK'}
 function dispose(){if(stage==='collecting'){stage='unavailable';code='OK'}}
 const launch=()=>api?button('tab:program','玩法世界书','gs-ok'):''
 const onlyMechanism=(item,f)=>/^[WSRGUKL]\d\d$/.test(item.id)&&!f.table&&f.key.startsWith(item.id+'_')
 const eligible=(item,f)=>onlyMechanism(item,f)&&item.draft.cells?.[f.key]?.status==='pass'&&
  item.values[f.key]===item.draft.cells[f.key].value&&/^@tisya\/1\r?\n/.test(item.values[f.key])
 function records(item){
  if(!api)return ''
  const groups=item.records?.map((row,i)=>{
   if(!row.book)return ''
   const form=registry().forms.find(f=>f.id===row.tableId&&row.book.signature&&(f.book?f.signature:f.bookBinding?.signature)===row.book.signature)
   if(!form)return '<small>请先装入与本定稿相符的玩法书。</small>'
   const note=form.bookBinding?'只写入预览列出的已审简表栏位。关联和明细等其他栏位请在原表维护。':'仅把本组已审字段写入图鉴。已有记录会先显示差异。'
   return '<section class="gs-card"><b>'+esc(form.title)+' · 第 '+row.group+' 组</b><p>'+note+'</p>'+
    '<label>记录标识<input data-program-record-'+i+(form.bookBinding?'':' maxlength="96"')+' placeholder="与宏引用一致，如 lamp"></label>'+button('programWrite:'+i,'预览写入图鉴','gs-ok')+'</section>'
  }).join('')||''
  return groups+(item.fields.some(f=>eligible(item,f))?'<p>可把下方勾选的 @tisya/1 机制栏加入玩法草稿。</p>'+button('programAdopt','追加勾选的机制'):'')
 }
 function adopt(item){
  requireLive()
  const chosen=[...root.querySelectorAll('[data-book-field]:checked')].map(n=>{
   const f=item?.fields[Number(n.dataset.bookField)]
   if(!f||!eligible(item,f)||n.closest('.gs-index')?.querySelector('p')?.textContent!==item.values[f.key])
    throw Error('请只勾选已审定的玩法源码栏。')
   return {content:item.values[f.key],disable:false}
  })
  if(!chosen.length)throw Error('请先勾选要追加的玩法源码。')
  add(chosen)
 }
 function add(extra){
  if(pages().length+extra.length>128)throw Error('本册条目已满。')
  index=pages().length
  book().program=pages().concat(extra)
  changed()
 }
 function replace(rows){
  requireLive()
  if(pages().length&&!confirm('替换当前玩法草稿？原生世界书和定稿库不变。'))return
  book().program=rows;index=0;changed()
 }
 function input(el){
  if(el.dataset.programContent==null&&el.dataset.programDisable==null)return false
  const page=pages()[index]
  if(page&&current()){
   if(el.dataset.programContent!=null)page.content=el.value
   else page.disable=el.checked
   changed();stage='empty';code='OK'
  }
  return true
 }
 function job(fn,done,write=false){
  stage='collecting';code=write?'GENESIS_BOOK_WRITE':'GENESIS_BOOK_FORMAT'
  return read(fn,value=>{done(value);success()},true,error)
 }
 function choose(file){
  if(!file)return
  return job(async()=>{
   if(file.size>api.limit)throw Error('玩法书文件超过 2 MB。')
   return api.creationPages(await file.text())
  },rows=>{replace(rows);counts.imports++})
 }
 function view(){
  if(!api)return ''
  const all=pages()
  if(!all[index])index=0
  const page=all[index]
  const currentBooks=api.selected()
  return `<h2>玩法世界书</h2>
  <p>玩法草稿随工坊保存。导出只带这里编写的条目，包含停用条目。定稿、人物和图鉴记录另存。</p>
  <div class="gs-actions">${button('programNew','新建')+button('programSample','用内置「守灯」起稿')}</div>
  <label>内置基础书<select data-program-preset>${api.presets.map(({id,label})=>option(id,label+' · '+id,presetId)).join('')}</select></label>
  <p>草稿只引用所选基础书。装入当前故事后，玩法表单与图鉴共用原记录。卸下书会收起表单，原记录仍在。</p>
  ${button('programPreset','引用所选基础书起稿')}
  <details class="gs-tools"><summary>从创世蓝图建立空表</summary>
  <label>蓝图<select data-program-outline>${modules.map(m=>option(m.id,m.id+' · '+m.title,part())).join('')}</select></label>
  <p>只取蓝图原有的长文本空栏。人物主档、关联表、手机表、程序字段和实值不复制。数值和枚举请另行定义。</p>
  ${button('programOutline','用这些空栏起稿')}</details>
  <label>载入纯玩法书<input type="file" data-program-file accept=".json,application/json"></label>
  <small>试用「守灯」时，先装入当前故事。在图鉴的灯塔值班簿新建标识为 lamp 的记录，把可燃时数从 3 改到 0，观察两个回合里的灯光。</small>
  ${!page?'':`<section class="gs-card">
  <label>编辑条目<select data-program-page>${all.map((p,i)=>option(String(i),(i+1)+' · '+p.content.split(/\r?\n/,2)[1],String(index))).join('')}</select></label>
  <label><input type="checkbox" data-program-disable ${page.disable?'checked':''}> 停用这条</label>
  <label>源码<textarea spellcheck="false" rows="11" maxlength="32768" data-program-content>${esc(page.content)}</textarea></label>
  <div class="gs-actions">${button('programAdd','加一条')+button('programDrop','移除本条')+button('programCheck','检查行格式')}</div>
  <details><summary>在本条定义下添加一张表或一个字段</summary>
  <label>表标识<input data-program-table placeholder="DLC_HARBOR"></label>
  <label>表名<input data-program-label placeholder="港务"></label>
  ${button('programTable','添加表')}
  <label>字段键<input data-program-key placeholder="water"></label>
  <label>字段名<input data-program-column placeholder="水位"></label>
  <label>类型<select data-program-type>${['TEXT','LONG_TEXT','INTEGER','NUMBER','BOOL','ENUM'].map(t=>option(t,t,'TEXT')).join('')}</select></label>
  <label>枚举项<input data-program-options placeholder="仅枚举使用，用逗号分隔"></label>
  <label>叙事表达<input data-program-template placeholder="{x}尺"></label>
  <label><input type="checkbox" data-program-required> 必填</label>${button('programField','添加字段')}</details>
  </section>
  <p>装入前会检查依赖与冲突。改定义请提升版本，新书会另存，原书仍在世界书管理里。</p>
  ${currentBooks.length?'<label>本故事的资料书<select data-program-replace>'+option('','追加新书','')+currentBooks.map(n=>option(n,'替换选择 · '+n,'')).join('')+'</select></label>':''}
  <div class="gs-actions">${button('programExport','导出世界书 JSON')+button('programInstall','装入当前故事','main')}</div>`}`
 }
 function append(kind){
  const table=value('table'),key=value('key'),type=value('type'),label=value(kind==='table'?'label':'column')
  const page=pages()[index]
  if(!/^@tisya\/1\r?\n@define\s/.test(page.content))throw Error('请选择定义条目。')
  if(!/^DLC_[A-Z][A-Z0-9_]{0,58}$/.test(table)||!label)throw Error('请填写 DLC_ 开头的英文大写表标识和名称。')
  let id=table,data={label}
  if(kind==='field'){
   if(!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key))throw Error('字段键用英文字母开头，只含字母、数字或下划线。')
   data={table,key,label,type}
   id='f'+(index+1)+'_'+page.content.split('\n').length
   if(type==='ENUM')data.enum=value('options').split(/[,，]/u).map(s=>s.trim()).filter(Boolean)
   if(value('template'))data.expression=value('template')
   if(root.querySelector('[data-program-required]').checked)data.required=true
  }
  const next=page.content.trimEnd()+'\n@'+kind+' '+id+' '+JSON.stringify(data)
  if(next.length>32768)throw Error('请另开一个定义条目。')
  page.content=next;changed()
 }
 function act(op,key,item){
  requireLive()
  code='OK'
  if(op==='programWrite'){
   const recordId=value('record-'+key)
   if(!recordId)throw Error('请填写图鉴记录标识。')
   return job(live=>api.write(item,Number(key),recordId,live,text=>confirm(text)),result=>{
    if(result==='written'){counts.writes++;toast('本组已写入图鉴')}
    else if(result==='same')toast('图鉴已是同一份值')
   },true)
  }
  if(op==='programNew')replace([{content:'@tisya/1\n@define 基础\n@package my.world {"version":"1.0.0"}',disable:false}])
  if(op==='programSample')replace(api.example())
  if(op==='programPreset'){
   presetId=value('preset')
   replace(api.preset(presetId))
  }
  if(op==='programOutline')replace(blueprintBookPages(value('outline')))
  if(op==='programPage')index=Number(key)
  if(op==='programAdd')add([{content:'@tisya/1\n@define 新条目'+(pages().length+1)+'\n',disable:false}])
  if(op==='programDrop'&&confirm('移除当前草稿条目？')){pages().splice(index,1);index=Math.max(0,index-1);changed()}
  if(op==='programTable')append('table')
  if(op==='programField')append('field')
  if(!['programCheck','programExport','programInstall'].includes(op))return
  const {name,book:data}=api.creationBook(pages())
  success()
  if(op==='programCheck')return toast('行格式通过，共 '+pages().length+' 条。装入时再核对依赖与字段。')
  if(op==='programExport'){
   if(confirm('确认本册 '+pages().length+' 条源码都可以公开？含停用条目。')){download(name,data);counts.exports++}
   return
  }
  const replaceName=value('replace')
  if(!confirm('将「'+name+'」存为原生书并'+(replaceName?'替换本故事的「'+replaceName+'」选择':'加入本故事')+'？请先检查条目源码。'))return
  return job(live=>api.install(pages(),replaceName,live),({tables})=>{
   replaceForms(api.addForms(registry().forms.filter(f=>!f.book),tables))
   counts.installs++;toast('已装入。档案中可选配已注册的表单。')
  },true)
 }
 return {report,launch,records,act,choose,input,view,adopt,error,dispose}
}
