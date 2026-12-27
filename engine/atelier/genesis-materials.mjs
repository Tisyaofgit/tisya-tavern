// Only the author's current, temporary input. This is not an archive search.
// Never inspect, trim or reorder the assembled request to make room.
const normalize=s=>s.normalize('NFKC').toLowerCase()
export function sourceSections(text){
 return text.split(/\r?\n(?:[ \t]*\r?\n)+/).filter(x=>x.trim())
}
export function planSections(parts,{query='',budget='',pins=[],skip=[],done=[]}={}){
 const raw=String(budget).trim(),limit=raw?Number(raw):Infinity
 if(raw&&(!/^[1-9]\d*$/.test(raw)||!Number.isSafeInteger(limit)))throw Error('选材上限请填正整数，不限时留空')
 const must=new Set(pins),removed=new Set(skip),used=new Set(done)
 for(const i of [...must,...removed,...used])if(!Number.isSafeInteger(i)||i<0||i>=parts.length)throw Error('语料已变，请重新选材')
 for(const i of must)if(removed.has(i))throw Error('必带段不能同时排除')
 const terms=[...new Set(normalize(query).trim().split(/\s+/).filter(Boolean))]
 const picked=[],waiting=[],states=[],seen=new Set([...used].map(i=>parts[i]))
 let length=0,required=0
 const cost=i=>parts[i].length+(picked.length?2:0)
 function take(i,state){
  length+=cost(i);picked.push(i);states[i]=state
  seen.add(parts[i])
 }
 // Repetition in explicitly pinned sections can be intentional.
 for(let i=0;i<parts.length;i++)if(must.has(i))take(i,'pin')
 required=length
 for(let i=0;i<parts.length;i++){
  if(must.has(i))continue
  if(removed.has(i)){states[i]='skip';continue}
  if(used.has(i)){states[i]='done';continue}
  const body=parts[i]
  if(terms.length){
   const haystack=normalize(body)
   if(!terms.every(t=>haystack.includes(t))){states[i]='miss';continue}
  }
  if(seen.has(body)){states[i]='duplicate';continue}
  if(length+cost(i)>limit){seen.add(body);waiting.push(i);states[i]='wait';continue}
  take(i,'hit')
 }
 picked.sort((a,b)=>a-b)
 const blocked=required>limit
 const canAdvance=states.includes('hit')&&waiting.some(i=>required+(must.size?2:0)+parts[i].length<=limit)
 return {picked,waiting,states,length,required,blocked,canAdvance,
  text:blocked?'':picked.map(i=>parts[i]).join('\n\n')}
}
const labels={pin:'必带',hit:'选入',skip:'排除',wait:'放不下',miss:'未命中',done:'前批已用',duplicate:'重复'}
export function materialEditor({button,esc,box}){
 const saved=new Map()
 let draft
 const visible=10
 function open(id,current,people,copies,back){
  const last=saved.get(id),original=last?.original??current,parts=sourceSections(original)
  if(!parts.length)throw Error('请在讨论或核心页先填原始语料')
  const lock=new Set()
  for(const name of people||[]){
   const doc=copies?.get(name)
   if(!doc||!original.includes(doc))throw Error('请先核对或重新选取关联人物的原始语料')
   const lines=new Set(sourceSections(doc))
   for(const [i,part]of parts.entries())if(lines.has(part))lock.add(i)
   if([...lines].some(x=>!parts.includes(x)))throw Error('关联人物材料请单独成段')
  }
  draft={id,current,original,parts,lock,back,page:0,dirty:false,query:last?.query??'',budget:last?.budget??'',
   pins:new Set([...(last?.pins??[0]),...lock]),skip:new Set(last?.skip),done:new Set(last?.done)}
  compute()
 }
 function compute(){
  draft.dirty=true
  draft.plan=planSections(draft.parts,draft)
  draft.dirty=false
 }
 function edit(key,value){
  if(!draft)return false
  if(key==='materialQuery'||key==='materialBudget'){
   draft[key==='materialQuery'?'query':'budget']=value
   draft.dirty=true
   return true
  }
  return false
 }
 function view(){
  const {plan:p,parts,page,pins,lock,skip,query,budget}=draft
  const total=Math.ceil(parts.length/visible)
  const list=parts.slice(page*visible,(page+1)*visible).map((v,j)=>{
   const i=j+page*visible
   return '<article class="gs-card"><b>第 '+(i+1)+' 段 · '+v.length+' 字符 · '+(lock.has(i)?'关联人物必带':labels[p.states[i]])+'</b>'+
    '<details><summary>'+esc(v.slice(0,60))+(v.length>60?'…':'')+'</summary><pre>'+esc(v)+'</pre></details>'+
    (lock.has(i)?'':'<div class="gs-actions">'+button('matPin:'+i,pins.has(i)?'取消必带':'必带')+button('matSkip:'+i,skip.has(i)?'允许选用':'排除')+'</div>')+'</article>'
  }).join('')
  const nav=total>1?'<div class="gs-actions">'+button('matPrev','上一页','',!page)+'<small>'+ (page+1)+' / '+total+'</small>'+button('matMore','下一页','',page+1>=total)+'</div>':''
  return '<h2>本批选材</h2><p>仅整理本稿临时原始语料。空行分段，首段默认必带。请把不能删的要求逐段标为必带。只影响语料，表单、权限、校准和定稿引用另算。</p>'+
   '<label>同段包含全部关键词'+box('materialQuery',query,'空格分开，留空按原顺序取材',1,600)+'</label>'+
   '<label>本批语料字符上限'+box('materialBudget',budget,'留空不限，按 UTF-16 计，含段间空行',1,16)+'</label>'+
   '<div class="gs-actions">'+button('matPlan','重新计算','main')+button('matNext','换下一批','',!p.canAdvance)+button('matReset','从首批重排')+'</div>'+
   '<p role="status" data-material-count>'+parts.length+' 段 · 必带 '+pins.size+' 段 · 选入共 '+p.picked.length+' 段 · '+p.length+' 字符 · 放不下 '+p.waiting.length+' 段</p>'+
   (p.blocked?'<em>必带段共需 '+p.required+' 字符，请提高上限或核对必带项。</em>':!p.text?'<em>本批没有可用整段，请调整关键词或上限。</em>':'<details><summary>核对本批语料全文</summary><pre>'+esc(p.text)+'</pre></details>')+
   (p.waiting.length&&!p.blocked&&!p.canAdvance?'<em>剩余整段单独与必带段合放也超限，请增加上限或调整必带项。</em>':'')+
   '<small>换批保留必带段，跳过前批已选的普通段。采用后本稿的后续委托沿用所选段，直至恢复全文或关闭写卡台。选材不发送。</small>'+
   nav+list+nav+'<div class="gs-sticky">'+button('matCancel','取消')+button('matApply','采用本批语料','main',!p.text)+'</div>'
 }
 function act(op,k,id,current){
  const a=draft
  if(!a||id!==a.id||current!==a.current)throw Error('GENESIS_STALE')
  if(op==='matCancel'){draft=null;return {back:a.back}}
  if(op==='matApply'){
   if(a.dirty||!a.plan.text)throw Error('请先重新计算，核对本批语料')
   const {original,query,budget,pins,skip,done,plan}=a
   saved.set(id,{original,query,budget,pins,skip,done,count:plan.picked.length,length:plan.length,waiting:plan.waiting.length})
   draft=null
   return {back:a.back,text:plan.text}
  }
  if(op==='matNext'){
   if(a.dirty||!a.plan.canAdvance)throw Error('请先核对本批，调整上限或从首批重排')
   for(const i of a.plan.picked)if(!a.pins.has(i))a.done.add(i)
   a.page=0
  }
  if(op==='matReset'){a.done.clear();a.page=0}
  if(op==='matPrev'||op==='matMore')a.page=Math.max(0,Math.min(Math.ceil(a.parts.length/visible)-1,a.page+(op==='matMore'?1:-1)))
  if(op==='matPin'||op==='matSkip'){
   const i=Number(k)
   if(!Number.isSafeInteger(i)||!a.parts[i]||a.lock.has(i))throw Error('请核对原始语料')
   const list=op==='matPin'?a.pins:a.skip
   if(list.has(i))list.delete(i)
   else{a.pins.delete(i);a.skip.delete(i);list.add(i)}
  }
  compute()
 }
 function tools(id){
  const s=saved.get(id)
  return '<div class="gs-actions">'+button('materials',s?'调整本批选材':'按段选材')+
   (s?button('matRestore','恢复全文')+'</div><small>当前采用 '+s.count+' 段 · '+s.length+' 字符。恢复全文后可编辑或增删图鉴参考。</small>':'</div>')
 }
 function stats(id){
  const s=saved.get(id)
  return {selected:s?.count||0,characters:s?.length||0,waiting:s?.waiting||0}
 }
 return {open,view,edit,act,tools,stats,applied:id=>saved.has(id),reset(id){saved.delete(id)},leave(){draft=null},
  restore(id){const text=saved.get(id)?.original;saved.delete(id);return text},
  clear(){draft=null;saved.clear()}}
}
