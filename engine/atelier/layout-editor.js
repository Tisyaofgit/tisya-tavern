import {current,tiles,floors,inner,skies,walls} from './atlas.mjs'
import {token,finishId,typeId} from './tokens.mjs'
import {kit,defs} from './atlas.mjs'
import {rollScene,acceptDesign,designArea,drawPlan,localDesign,planLayout,encodeDesign} from './layout.mjs'
import {draw} from './paint.mjs'

export function layoutEditor(a,E,b){
 const m=current(a),value=k=>document.getElementById('lay-'+k),opt=(k,title,list)=>'<label>'+title+'<select id="lay-'+k+'"><option value="">保留原样</option>'+list.map(n=>'<option>'+E(n)+'</option>').join('')+'</select></label>'
 let draft=null,before=null
 const indices=['x','y','toX','toY']
 const box=()=>indices.map(k=>value(k).valueAsNumber)
 const dir=['北','东','南','西']
 const paint=()=>{
  const sample=draft?drawPlan(draft):{...m,cam:m.cam&&{...m.cam}}
  draw(value('view'),sample,{clean:true})
  const info=value('summary')
  info.textContent=draft?'草稿 · '+draft.places.length+' 件物件，'+draft.paint.size+' 格铺面':'当前布局 · 本地预览，不发送请求'
  value('json').value=draft?JSON.stringify(encodeDesign(draft,true),null,1):''
  value('apply').disabled=!draft
  value('back').disabled=!before
 }
 function html(){
  const list=[...kit(m).map(k=>typeId(k)+' '+defs[k][0]),...floors(m).map(k=>token('floor',k).id+' '+tiles[k]),...skies.map(k=>finishId('sky',k)+' '+k),...(inner(m)?walls.map(k=>finishId('wall',k)+' '+k):[])]
  return '<div class="lay-page"><div class="pair"><label>场景种子<input id="lay-seed" maxlength="48" value="'+E(m.seed)+'"></label>'+b('rollLayer','随机本层')+'</div><details><summary>本层类型编号</summary><small>'+E(list.join('　'))+'</small></details><canvas id="lay-view"></canvas><p id="lay-summary"></p><div class="pair">'+opt('ground','铺面',floors(m).map(k=>tiles[k]))+opt('sky','天空',skies)+'</div>'+
  (inner(m)?'<div class="pair">'+dir.map((s,i)=>opt(i,s+'墙',walls)).join('')+'</div>':'')+
  '<div class="lay-range">'+indices.map((k,i)=>'<label>'+['起始 X','起始 Y','终点 X','终点 Y'][i]+'<input id="lay-'+k+'" type="number" min="1" max="'+(i%2?m.h:m.w)+'" value="'+[1,1,m.w,m.h][i]+'"></label>').join('')+'</div>'+
  '<small>装修只修改选定的铺面和整层天色、墙面。重排只调整范围内的草稿物件。已有物件、路面与入口均锁定。</small>'+
  '<div class="smallrow">'+b('finishLayer','预览装修')+b('redesign','范围内重排')+'<button id="lay-back" data-q="backLayer">上版</button></div>'+
  '<details><summary>物件表与布局</summary><p>编号、类型、名称、外观、用途。布局用表号和坐标引用。可修改后重新预览。</p><textarea rows="9" id="lay-json"></textarea>'+b('importLayer','核对并预览')+'</details>'+
  '<label><input type="checkbox" id="lay-auto" '+(a.autoGrow?'checked':'')+'> 首次进入各层时，本地补放最多两件小物</label>'+
  '<div class="smallrow"><button id="lay-apply" class="main" data-q="applyLayer">采用布局</button>'+b('growSwitch','只保存生长设置')+'</div></div>'
 }
 function act(op){
  const auto=value('auto').checked
  if(op==='applyLayer'||op==='growSwitch'){
   if(op==='applyLayer')acceptDesign(a,draft)
   a.autoGrow=auto;return true
  }
  if(op==='backLayer'){[draft,before]=[before,draft];paint();return false}
  let next
  if(op==='rollLayer'){
   const seed=value('seed')
   if(seed.dataset.previous===seed.value||!seed.value.trim())seed.value=String(crypto.getRandomValues(new Uint32Array(1))[0])
   next=rollScene(m,seed.value)
   seed.dataset.previous=seed.value
  }else if(op==='importLayer'){
   let doc
   try{doc=JSON.parse(value('json').value)}catch{throw Error('表单格式有误，未修改草稿')}
   next=planLayout(m,doc)
  }else if(op==='redesign'){
   const area=designArea(m,box())
   next=localDesign(m,area,draft,false,(draft?.step||0)+1)
   next.step=(draft?.step||0)+1
   if(draft){
    next.paint=new Map(draft.paint)
    next=Object.assign(planLayout(m,encodeDesign(next)),{step:next.step})
   }
  }else{
   const [x,y,r,t]=box(),tile=value('ground').value
   if(tile)designArea(m,[x,y,r,t])
   const spec=draft?encodeDesign(draft):{物件:[],布局:[],地面:[]}
   if(tile)spec.地面.push([tile,x,y,r-x+1,t-y+1])
   spec.天空=value('sky').value||spec.天空||''
   spec.四壁=dir.map((_,i)=>value(i)?.value||spec.四壁?.[i]||'')
   next=planLayout(m,spec)
  }
  before=draft;draft=next;paint();return false
 }
 return {html,paint,act}
}
