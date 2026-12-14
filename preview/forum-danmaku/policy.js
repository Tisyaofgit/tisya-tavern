
const tiers=['L1','L2','L3']
const categories=['角色心声','私信','幕后记录']
const accessLabel=s=>s.mode==='all'?'本分支全知':s.mode==='levels'&&s.levels.length?'公开＋'+tiers.filter(l=>s.levels.includes(l)).join('、'):'仅公开'
function materials(i){
 const demos=i?[
 ['灯市说书已开场。','醒木响了。','桥头灯火齐灭。','河上出现青光。','一艘渡船离岸。'],
 '上元前一夜，同一处也见过青光。','灯笼用的是同一批灯油。','卖灯人把十根引线系在了一起。','熄灯是接人的暗号。','船夫在心里默数到十。','船夫收到一张字条，写着「等灯灭」。','渡船的船舱里早就藏了一位客人。'
 ]:[
 worlds[i].captions,'上次公演这段是双人合唱。','她一直用左侧耳返。','当天排练时耳返出现过两次杂音。','她和搭档私下约好，一旦返听失灵就交换声部。','她心里正在默数剩下的拍子。','她收到搭档的私信，只有一句「我来接」。','调音台记录了临时切换返听通道的操作。']
 const rows=demos[0].map((text,j)=>({text,kind:'public',channel:0,time:j*5}))
 rows.push({text:demos[1],kind:'public',channel:2,time:0},{text:worlds[i].next,kind:'public',channel:1,time:25})
 demos.slice(2).forEach((text,j)=>rows.push({text,kind:j<3?'secret':'private',level:tiers[j]||categories[j-3],time:[0,0,0,5,10,12][j]}))
 return rows.map((x,n)=>({world:i,session:'demo',branch:'adopted',adopted:true,fieldApproved:true,id:n,...x}))
}
function permitted(s,m,scope){
 if(!s.enabled||!m.adopted||m.fieldApproved!==true||m.world!==scope.world||m.session!==scope.session||m.branch!==scope.branch||!Number.isFinite(m.time)||m.time>scope.at||!Number.isFinite(scope.at))return false
 if(m.kind==='public')return [0,1,2].includes(m.channel)&&(s.mode==='all'||s.channels.includes(m.channel))
 if(m.kind==='secret')return tiers.includes(m.level)&&(s.mode==='all'||s.mode==='levels'&&s.levels.includes(m.level))
 return s.mode==='all'&&m.kind==='private'&&categories.includes(m.level)
}
function aim(x,enabled=true){
 const forum=x.type==='forum',n=forum?x.posts:0,total=n+(forum?new Set(x.targets).size:0)
 const r=total>0?x.replies*(x.distribution==='total'?1:total):0,d=forum?0:x.count
 const min=(n*(x.postMin||0)+r*(x.replyMin||0)+d*(x.min||0))
 const max=n*x.postMax+r*x.replyMax+d*x.max
 const values=forum?['posts','replies','show','showReplies']:['count','show']
 const ranges=forum?[['postMin','postMax'],['replyMin','replyMax']]:[['min','max']]
 let valid=values.every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)&&ranges.every(([k,l])=>Number.isSafeInteger(x[l])&&x[l]>=1&&(x[k]===null||(Number.isSafeInteger(x[k])&&x[k]>=0&&x[k]<=x[l])))
 if(x.mode==='levels'&&!tiers.some(l=>x.levels.includes(l)))valid=false
 if(!x.name.trim())valid=false
 valid=valid&&[r,total,min,max].every(Number.isSafeInteger)
 if(!enabled||!x.enabled||!valid)return {valid,n:0,r:0,d:0,min:0,max:0,total:0}
 return {valid,n,r,d,min,max,total}
}
function collect(cfg,rows,scope){
 const evidence=new Map(),results=[],counts={n:0,r:0,d:0,min:0,max:0},diagnostic={enabled:0,invalid:0,noEvidence:0,omitted:0}
 for(const x of cfg.sources){
  const a=aim(x,cfg[x.type])
  if(!x.enabled||!cfg[x.type])continue
  diagnostic.enabled++
  if(!a.valid){diagnostic.invalid++;continue}
  if(!a.n&&!a.r&&!a.d)continue
  const allowed=[]
  for(const m of rows){
   if(!permitted(x,m,scope)){diagnostic.omitted++;continue}
   if(!evidence.has(m.id))evidence.set(m.id,{short:'E'+(evidence.size+1),kind:m.kind,level:m.level,text:m.text,at:m.time})
   allowed.push(evidence.get(m.id).short)
  }
  if(!allowed.length){diagnostic.noEvidence++;continue}
  results.push({id:x.id,allowed,...a})
  for(const k in counts)counts[k]+=a[k]
 }
 return {counts,results,diagnostic,evidence:[...evidence.values()]}
}
const scopeAt=(world,at)=>({world,branch:'adopted',session:'demo',at})
function accessible(s,w,at){return materials(w).filter(m=>permitted(s,m,scopeAt(w,at)))}
