import {openingDraft} from './actor-opening.mjs'
import {styleWord} from './design.mjs'

const example='姓名：云岚\n种族外形：猫灵\n体型：小巧\n脸型：糯米脸\n发色：海蓝\n头饰：蝴蝶结\n神态：弯眼\n身份：钟楼职工\n措辞：每次约人都要把钟点说到分。'

export function openingPanel({btn,tick,input,E,fresh,read,live,render,context}){
 let entries=null,epoch=0,draft=null,slots=[],status={stage:'empty',code:'OK'},message=''
 function reset(all=false){
  epoch++;draft=null;message=''
  if(all){entries=null;slots=[]}
  status={stage:'empty',code:'OK'}
 }
 function settings(){
  const {index}=context()
  return slots[index]??={source:'',seed:'',groups:{look:false,identity:false,nature:false},choice:''}
 }
 function html(){
  const {index}=context(),s=settings()
  const label=index?'同行 '+index:'主控'
  if(draft){
   const {changes,unknown,skipped,next}=draft
   return `<div class="st-closeup"><canvas id="initActor"></canvas><div><h3>${E(next.values.name)}</h3>
   <p class="tisya-doll-profile">${['species','build','cheeks'].map(k=>E(styleWord(next.look,k))).join(' · ')}</p><small>${label} · ${changes.length} 处变化</small></div></div>
   ${unknown.length?'<small>未识别的选项　'+E(unknown.join('、'))+'</small>':''}
   ${skipped.length?'<small>已锁定，保留原值　'+E(skipped.join('、'))+'</small>':''}
   <div class="st-acts">${btn('initBack','返回调整','outline')}${changes.length?btn('initAccept','填入这位的草稿','main'):''}</div>
   <div class="tisya-init-diff">${changes.map(v=>`<div><small>${E(v.label)}</small><span>${E(v.before)} → <b>${E(v.after)}</b></span></div>`).join('')||'没有可更改的字段。可输入设定或勾选随机项。'}</div>`
  }
  const pending=status.stage==='collecting'
  return `<div class="row"><b>${label} · 原始语料</b>${btn('initSample','填入示例','smallbtn')}</div>
   <textarea id="initSource" rows="5" maxlength="24000" placeholder="种族外形：月兔&#10;体型：修长&#10;脸型：小尖脸&#10;职业：领航员">${E(s.source)}</textarea>
   <small>只改选中角色。可按档案字段逐行填写。锁定项优先，其次取原文，剩余项按勾选随机。原文只在本次编辑中使用。</small>
   <div class="checks">${['look','identity','nature'].map((k,i)=>tick('init-'+k,s.groups[k],['随机外貌','随机身份','随机性格与目标'][i])).join('')}</div>
   <div class="row"><label for="initSeed">种子</label>${input('initSeed',s.seed,18,'placeholder="留空自动选取"')}${btn('initShuffle','更换')}</div>
   ${btn('initPreview','生成角色预览','main')}
   ${read?`<div class="tisya-init-reader"><div class="row"><b>从本聊档案开始</b>${btn('initRead',pending?'读取中…':entries?'刷新':'读取','outline')}</div>
   <small>仅读取可见的基础资料，保留锁定项。采用后仍是工坊草稿，正式档案和主控选择保持原样。</small>
   ${entries?.length?`<select aria-label="本聊已登记人物" id="initChoice"><option value="">选择人物</option>${entries.map((v,i)=>`<option value="${i}" ${s.choice===String(i)?'selected':''}>${i+1}　${E(v.name)}${v.identity?' · '+E(v.identity):''}</option>`).join('')}</select>${btn('initExisting','预览档案','outline')}`:''}
   <small role="status">${E(message)}</small></div>`:''}`
 }
 function change({id,value,checked}){
  const s=settings()
  if(id==='initSource')s.source=value
  if(id==='initSeed')s.seed=value
  if(id==='initChoice')s.choice=value
  if(id.startsWith('init-'))s.groups[id.slice(5)]=checked
 }
 function preview(profile){
  const {team,index,spec}=context(),s=settings()
  draft=openingDraft(team,index,spec,{...s,profile})
  status={stage:'available',code:'OK',changes:draft.changes.length,skipped:draft.skipped.length,unknown:draft.unknown.length}
 }
 async function load(existing){
  const s=settings(),row=existing?entries?.[s.choice]:null
  if(existing&&!row){message='请先选择人物。';render();return}
  const token=++epoch,valid=()=>epoch===token&&live()
  status={stage:'collecting',code:'OK'};message='';render()
  let timer
  try{
   const result=await Promise.race([read(row?.id??null),new Promise((_,reject)=>{timer=setTimeout(()=>reject({code:'WORKSHOP_TIMEOUT'}),10000)})])
   if(!valid())return
   if(row){
    if(result.name!==row.name||s.choice!==String(entries.indexOf(row)))throw Error()
    preview(result)
   }else{
    entries=result
    for(const slot of slots)if(slot)slot.choice=''
    status={stage:result.length?'available':'empty',code:'OK'}
    if(!result.length)message='本聊暂无可读取的人物。'
   }
  }catch(error){
   if(!valid())return
   const timeout=error?.code==='WORKSHOP_TIMEOUT'
   status={stage:timeout?'timeout':'error',code:timeout?'WORKSHOP_TIMEOUT':'ACTOR_DATA'}
   message='未能读取当前档案，请刷新后重试。'
  }finally{clearTimeout(timer)}
  if(valid())render()
 }
 function act(k){
  const s=settings()
  if(k==='initRead'||k==='initExisting'){if(status.stage!=='collecting')load(k==='initExisting');return}
  epoch++
  if(k==='initSample')s.source=example
  if(k==='initShuffle')s.seed=fresh()
  if(k==='initPreview'){s.seed=s.seed||fresh();preview()}
  if(k==='initBack')reset()
  if(k==='initAccept'&&draft?.changes.length)return draft.next
  if(status.stage==='collecting')reset()
  render()
 }
 return {act,html,change,reset,proposed:()=>draft?.next,report:()=>({...status})}
}
