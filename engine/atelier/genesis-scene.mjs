// G06 author-only rehearsal. No story event dispatch, profile changes or saved cursor.
import {bindStateTransitions} from '../state-transitions.mjs'
import {portrayalSources,comparePortrayal} from './genesis-portrayal.mjs'

const names={normal:'平常',inside:'入场',paused:'打断',resumed:'复接',closed:'退场'}
const proof={channel:'仍在约定的场合与通道',listener:'说话人和听众都已核对',signal:'双方刚刚给了新的有效信号'}
const values=Object.keys(names)
const arcs=[['normal','enter','inside'],['inside','pause','paused'],['paused','resume','resumed'],
 ['resumed','pause','paused'],...values.slice(0,-1).map(from=>[from,'end','closed'])]
const domain={key:'speech',values}
const graph={domain:domain.key,start:'normal',nodes:values.map(id=>({id,value:id,end:id==='closed',
 next:arcs.filter(a=>a[0]===id).map(a=>a[2])}))}
const rules=arcs.map(([from,on,to])=>({key:from+'_'+on,from,on,to,priority:1,level:0,effects:['preview'],
 when:on==='enter'||on==='resume'?{all:Object.keys(proof).map(flag=>({flag}))}:{flag:'manual'}}))
const scope={world_ref:'preview',session_ref:'draft',branch_ref:'here',archive:'scene',scenario:'g06',instance:'local'}
const normalize=s=>s.normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]/gu,'').toLowerCase()
const labels=['场景节奏','语言特例','进入与退出','对照样例']
const outline=Object.values(names).map(n=>n+'：').join('\n')
export const sceneHints={G06_0:'这次在赶什么？哪里要停一下？收工后谁来善后？',
 G06_1:'场内用语：临时称呼或行话（可省去此行）\n谁对谁用，省了哪些话，换人后怎样说？',G06_2:'用语出处：限哪次差事，谁亲耳听过（可省去此行）\n'+outline,G06_3:outline}
// Only read explicitly labelled lines. Never guess a stage from free text.
function split(text){
 const out={}
 for(const line of text.split(/\r?\n/)){
  const m=line.trim().match(/^(平常|入场|打断|复接|退场|用语出处)\s*[:：]\s*(.*)$/u)
  if(m)out[m[1]]=Object.hasOwn(out,m[1])?'':m[2].trim()
 }
 return out
}
export function rehearsal([pace,language,cues,examples]){
 const signals=split(cues),quotes=split(examples)
 const origin=signals.用语出处||''
 delete signals.用语出处
 const words=language.split(/\r?\n/).map(s=>s.trim().match(/^场内用语\s*[:：]\s*(.+)$/u)?.[1]).filter(Boolean).map(normalize).filter(Boolean)
 const bleed=['平常','打断','退场'].filter(k=>words.some(x=>normalize(quotes[k]||'').includes(x)))
 const stats={signals:0,samples:0,bleeds:bleed.length,blocked:0,moves:0}
 for(const name of Object.values(names)){
  if(signals[name])stats.signals++
  if(quotes[name])stats.samples++
 }
 let node='normal',flags
 const planner=bindStateTransitions({scope,domain,graph,rules,events:['enter','pause','resume','end'],effects:['preview'],
  frame:()=>({...scope,node,epoch:'local',actor:'author',purpose:'rehearsal',revision:stats.moves,now:stats.moves}),
  receipt:()=>null,access:q=>({...q,allowed:true,revoked:false,clearance:0,
   projection:{get:key=>({key,value:node,adopted:true})},facts:{flags}})})
 function read(){
  const name=names[node],active=node==='inside'||node==='resumed'
  return {name,active,language:active?language:'',example:bleed.includes(name)?'':quotes[name]||''}
 }
 function move(kind,evidence={}){
  flags={manual:true}
  for(const k of Object.keys(proof))flags[k]=Object.hasOwn(evidence,k)&&evidence[k]===true
  const result=planner.preview({...scope,id:'step'+stats.moves,requests:[{kind,sender:'author',source:'button',
   version:'1',from:0,until:Number.MAX_SAFE_INTEGER}]})
  if(result.status!=='ready'){stats.blocked++;return false}
  node=result.plan.to;stats.moves++;return true
 }
 return {read,move,stats:()=>({...stats}),notes:()=>({pace,origin,signals:{...signals},bleed:[...bleed],marked:!!words.length})}
}

const readFields=d=>labels.map((_,i)=>{
 const c=d.cells['G06_'+i]
 return ['draft','review','return','pass'].includes(c?.status)?c.value:''
})
export function scenePanel({button,esc,option,people}){
 let home,fields,run,person,warning
 function clear(){home=fields=run=null;person=warning=''}
 function open(d){
  clear()
  if(d.id!=='G06'||!d.approved)throw Error('GENESIS_STALE')
  home=d;fields=readFields(d);run=rehearsal(fields)
 }
 function current(book){
  return !!run&&book.active==='G06'&&book.drafts.G06===home&&home.approved&&readFields(home).every((v,i)=>v===fields[i])
 }
 function act(book,op,value,root){
  if(!current(book))throw Error('GENESIS_STALE')
  if(op==='restart'||op==='person'){
   if(op==='person'&&value&&!portrayalSources(book,people).some(s=>s.id===value))throw Error('GENESIS_STALE')
   if(op==='person')person=value
   run=rehearsal(fields);warning='';return
  }
  const evidence={}
  for(const key of Object.keys(proof))evidence[key]=root.querySelector('[data-proof="'+key+'"]')?.checked===true
  warning=run.move(op,evidence)?'':'这次没换场。入场和复接都需要重新核对三项，旧录音或旁人模仿不算。'
 }
 function view(book,forms,prefs){
  const back=button('closeScene','返回手稿')
  if(!current(book))return '<p>手稿已变，请重新开始试演。</p>'+back
  const sources=portrayalSources(book,people)
  const rows=comparePortrayal(sources,[person,''],forms).sections.flatMap(s=>s.rows)
  const voice=rows.filter(r=>['diction','silence_conditions','relational_diff'].includes(r.key)&&r.pair[0]?.value)
   .map(({pair:[c]})=>'<p><b>'+esc(c.label)+'</b>　'+esc(c.value)+'</p>').join('')
  const {name,active,language,example}=run.read(),{signals,pace,origin,bleed,marked}=run.notes()
  const closed=name==='退场',entry=name==='平常'
  const {samples,signals:n}=run.stats()
  const check=Object.entries(proof).map(([key,text])=>'<label><input type="checkbox" data-proof="'+key+'"> '+text+'</label>').join('')
  const cue=key=>'<p><b>'+key+'</b>　'+esc(signals[key]||'由作者判断现场凭据')+'</p>'
  const actions=closed?'<p>本次差事已结束。旧信号不能复接，另开一场须重新核对。</p>':
   (active?cue('打断')+button('scene:pause','有人打断'):cue(entry?'入场':'复接')+
    '<div class="gs-grid">'+check+'</div>'+button(entry?'scene:enter':'scene:resume',entry?'入场':'复接','main'))+
    cue('退场')+button('scene:end','结束本场')
  return '<div class="gs-line"><h2>换场试演</h2>'+back+'</div>'+
   '<small>作者自查 · 仅本页试演，手动核对。换人从平常开始，不发送、不改稿、不更新角色状态。</small>'+
   '<label>人物原声<select data-scene-person>'+option('','只试场景',person)+sources.map(s=>option(s.id,s.label,person)).join('')+'</select></label>'+
   '<article class="gs-card"><div class="gs-line"><b aria-live="polite">'+name+' · '+(active?'场内说法':'平常说法')+'</b>'+button('scene:restart','另开一场')+'</div>'+
   (active?'<p>'+esc(language||'这份手稿还没写语言特例。')+'</p>':'')+
   '<p>'+(example?esc(example):bleed.includes(name)?'样例仍有场内用语，已收起，请回原栏核对。':'没有单列这一段的样例。')+'</p>'+
   '<details><summary>人物平常怎么说</summary>'+(voice||'<p>请选一份写过措辞、沉默条件或关系差异的人物稿。</p>')+'</details></article>'+
   '<article class="gs-card"><b>下一步 · 作者核对</b>'+actions+(warning?'<p role="alert">'+warning+'</p>':'')+'</article>'+
   (closed?'<article class="gs-card"><b>作者查来历 · 这次的说法已经停用</b><p>'+
    esc(origin||'「进入与退出」可单列「用语出处：哪次差事、谁亲耳听过」。')+'</p>'+
    '<small>后来的人从哪里听见？查清时间与在场者，别把这回的叫法写进更早的事。</small></article>':'')+
   '<details><summary>看节奏和本世界的游玩偏好</summary><p>'+esc(pace||'暂未写场景节奏')+'</p>'+
   (prefs.map(([group,label])=>'<p>'+esc(group)+' · '+esc(label)+'</p>').join('')||'<p>请回世界面板核对偏好。</p>')+'</details>'+
   '<p>凭据 '+n+'/5 · 样例 '+samples+'/5 · '+(marked?(bleed.length?'需检查场内用语出现在'+bleed.join('、'):'未见场外样例照用原词'):'未指定场内用语')+'</p>'+
   '<small>可在「语言特例」单列「场内用语：称呼」。凭据和样例按平常、入场、打断、复接、退场分行，加冒号后填写。缺行、重名行和自由段落留在原栏。这里只检查字面，引用旧话也请自行判断。</small>'+
   '<div class="gs-actions">'+labels.map((x,i)=>button('locateScene:G06_'+i,'看'+x)).join('')+'</div>'
 }
 return {clear,open,act,view,stats:book=>current(book)?run.stats():null}
}
