import {mountDanmakuReplay} from './danmaku-replay.js';
import {createForumInteractions} from './engine/forum-interactions.mjs';
import {mountForumInteractions} from './forum-interactions.js';
import {WorldClock} from './engine/math.mjs';
const $=s=>document.querySelector(s);
const spectators=['橘子汽水','泡面没放盐','尾排十六号','刚刚到家','半拍','小满','花是我送的','青布伞'];
const group=id=>profiles.find(x=>x[0]===id)[1];
const contextKey='demo';
const projection=(kind,recordId,value)=>({kind,value,allowed:true,contextKey,reference:{tableId:'T_DYN_EXTENSION_BLOCKS',recordId,snapshotId:'final'}});
const comments=[...streams[0],[0,'D2','盯紧左边的升降台'],[0,'D1','前排报到！'],[0,'D1','啊啊啊终于等到你'],[0,'D2','手里的麦还在'],[4,'D1','这段我会唱'],[8,'D1','等下？？？'],[10,'D1','耳返掉了？'],[11,'D2','镜头能不能往回一点'],[12,'D1','全景呢'],[12,'D1','我妈也听出来了'],[14,'D1','哈哈哈哈哈哈'],[19,'D1','今晚的导播扣鸡腿']];
const danmaku={contextKey,projections:['D1','D2'].map(id=>projection('danmaku',id,{sourceName:group(id),sourceGroup:id,sourceLimit:24,
 items:comments.map(([atSeconds,g,text],i)=>({id:String(i),atSeconds,g,text,author:spectators[i%spectators.length],paragraph:Math.floor(atSeconds/5)+1})).filter(x=>x.g===id)}))};
const forum={contextKey,projections:historyData[0].map(([id,author,title,text,items],i)=>projection('forum','post'+i,{sourceName:group(id),author,title,text,
 forumRoutes:[{key:id==='F1'?'F2':'F1',name:group(id==='F1'?'F2':'F1'),allowed:true},{key:'extra',name:'仅公告组',allowed:false}],
 items:items.map(([author,text,floor],k)=>({id:'r'+k,author,text,deleted:!text,floor:k+2,quote:floor>1?{floor}:null}))}))};
const db={contextKey,revision:0,state:{tables:{},runtime:{scope:{branch_ref:'stage'}}}};
const database={read:async()=>db,commit:async({changes,expectedRevision},{assertCurrent})=>{
 assertCurrent();if(db.revision!==expectedRevision)throw Error();
 for(const {tableId,recordId,values} of changes){
  const table=db.state.tables[tableId]??={};Object.assign((table[recordId]??={values:{}}).values,values);
 }
 db.revision++;
}};
let epoch=0,reader;
async function show(page){
 const token=++epoch;
 reader?.dispose();reader=null;
 $('#audience').replaceChildren();
 document.body.dataset.page=page;
 $('#player').hidden=page!=='user';$('#tisya-overlay').hidden=page==='user';
 for(const b of document.querySelectorAll('nav button')){
  b.classList.toggle('active',b.dataset.page===page);b.setAttribute('aria-pressed',String(b.dataset.page===page));
 }
 const assertCurrent=()=>{if(token!==epoch)throw Error()};
 if(page==='user'){panel();return}
 if(page==='forum'){
  const service=createForumInteractions({database,readPresentation:async()=>forum,getIdentity:()=>({config:{story:{userMode:'bound',userBinding:{sourceMode:'prose',name:'艾黎'}}},stamp:'guest'}),assertCurrent});
  reader=await mountForumInteractions($('#audience'),{assertCurrent,service});
 }else{
  reader=await mountDanmakuReplay($('#audience'),{read:async()=>danmaku,assertCurrent});
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('#audience .tisya-danmaku-bar button')?.click();
 }
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.page));
$('#restart').onclick=()=>{db.state.tables={};db.revision++;resetPanel();show(document.body.dataset.page)};
