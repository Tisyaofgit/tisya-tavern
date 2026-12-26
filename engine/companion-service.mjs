import {batchRoster} from './extension-topics.mjs';
import {stickerRoster} from './phone-multimedia.mjs';
import {activeOutline,closedTopics,designContext,parseDesign,parseProgress,playerInput,progressEvidence,readProgress,storyTime} from './arc-design.mjs';
import {clone,fail,stableId} from './common.mjs';
import {defaults,validateOptions,mainProjection,anchor,belongs,due,scene,activity,parsePlan,readHandset,inlineHandset} from './companion-policy.mjs';
import {companionDirection,companionMessages,arcMessages,arcDirection,designDirection} from './companion-prompt.mjs';
import {storyIndex} from './story-index.mjs';
import {settledSource} from './narrative-evidence.mjs';
import {auxiliaryFields} from './phone-sheet.mjs';

// Only the accepted head may supply a clock hint. Never search past a draft,
// a different branch or an incomplete title for a convenient timestamp.
export function acceptedSceneStamp(db,world=db.state.runtime?.scope?.world_ref){
 const at=anchor(db),src=settledSource(db.state.runtime??{},at.source,at.branch,world);
 if(typeof src?.title!=='string')return '';
 const text=src.title.trim();
 if(!text||text.length>1024||/[\r\n\u2028\u2029\\]/u.test(text))return '';
 const fields=text.split('|').map(x=>x.trim());
 if(fields.length!==4||!fields[0])return '';
 const parts=fields.slice(1,3);
 if(parts.some(x=>!x||x.length>160||/^(?:null|未知|未定|无|[?？])$/iu.test(x)||/[\p{Cc}<>|｜\[\]{}]/u.test(x)))return '';
 return parts.join('｜');
}

const missing=()=>fail('PHONE_COMPANION_STALE','本轮依据已变化，请重新打开后再试。');
const routeError=()=>fail('PHONE_API_UNSET','请先选择可用的辅助连接。');
const schedule='schedule',journal=['companion','bulletin'];
export function createCompanion({scope,read,write,locked,value,change,index,append,conversation,assertApp,confirmedMemos,
 directory,turnTargets,routes,settings,exchange,storeReply,clean,active,pageSize}){
 const load=db=>clone(value(db,'companion',schedule)??{options:defaults(),queue:[],base:anchor(db).count,planBase:anchor(db).count});
 const save=s=>change('companion',schedule,s);
 const planOf=db=>{
  const row=value(db,'plan','future');
  return row&&belongs(db,row.at)?row:null;
 };
 const worldOf=db=>scope.binding?.world?.worldId??db.state.runtime?.scope?.world_ref;
 const progressOf=(db,source)=>{
  const item=source&&value(db,'implementation',source);
  return item?.at&&item.at.source===source&&belongs(db,item.at)&&
   settledSource(db.state.runtime,source,item.at.branch,worldOf(db))?item:null;
 };
 const outcomes=(db,plan)=>closedTopics(db,plan,source=>progressOf(db,source),worldOf(db));
 const stateOf=(db,s)=>stableId([s,settings(db),db.revision,value(db,'plan','future')??null,anchor(db)]);
 function bulletinPage(db,page,publicOnly=false){
  const news=index(db,journal,page);
  if(!news.rows.length)return news;
  const current=new Set(turnTargets(db,null).filter(t=>!publicOnly||t.kind!=='app').map(t=>t.id));
  news.rows=news.rows.filter(r=>belongs(db,r.origin)).map(r=>({...r,items:r.items.filter(i=>current.has(i.target))})).filter(r=>r.items.length);
  return news;
 }
 // Traverse the public bulletin journal once per chapter shelf. Authority
 // is determined by current targets and the exact active turn, never a label.
 function chapterBulletins(db){
  if(!db)return [];
  const last=index(db,journal);
  if(!last.rows.length&&!last.last)return [];
  const allowed=new Map(turnTargets(db,null).filter(t=>t.kind!=='app').map(t=>[t.id,t]));
  const result=[];
  for(let i=0;i<=last.last;i++){
   const page=i===last.last?last:index(db,journal,i);
   for(const {origin,items} of page.rows){
    if(!belongs(db,origin))continue;
    const rows=items.flatMap(item=>{
     const target=allowed.get(item.target);
     return target?[{kind:target.kind,label:item.label??target.label,text:item.text}]:[];
    });
    if(rows.length)result.push({origin,items:rows});
   }
  }
  return result;
 }
 async function bulletins(page,publicOnly=true){
  const db=await read();
  return db?bulletinPage(db,page,publicOnly):{rows:[],page:0,last:0};
 }
 async function preferences({reviewProgress=false}={}){
  const db=await read(true);
  const s=load(db),plan=planOf(db),at=anchor(db),progress=progressOf(db,at.source);
  const review=reviewProgress&&s.options.design&&progress?{
   paragraphs:progressEvidence(db,progress,worldOf(db)),
   targets:progress.edition===plan?.edition?plan?.outline?.条目:undefined
  }:undefined;
  return {options:{...s.options,sharePreferences:s.options.design===true&&s.options.sharePreferences===true},design:plan?.design??null,outline:plan?.outline??null,
   closed:s.options.design?outcomes(db,plan):[],progress,...(review?{review}:{}),waiting:s.queue.map(q=>({lane:q.lane,preview:index(db,q.thread).rows.at(-1)?.text?.slice(0,40)})),queue:s.queue.length,queueAux:s.queue.filter(q=>q.lane==='aux').length,plan:plan?.text??null,at,token:stateOf(db,s),routes:routes(),
   paused:s.paused??{},base:s.base,planBase:s.planBase,connected:!!settings(db)};
 }
 // Load on explicit inspection only, never on phone startup or normal sends.
 async function archiveReview(token){
  const db=await read(true),s=load(db);
  if(!s.options.design||stateOf(db,s)!==token)missing();
  return storyIndex(db,{world:worldOf(db),branch:anchor(db).branch,readProgressAt:id=>progressOf(db,id)});
 }
 async function configure(input,token){
  const db=await read(true),s=load(db);
  if(token!==stateOf(db,s))missing();
  const o=validateOptions(input,routes());
  if(o.design&&!o.planner)routeError();
  // Consent for one saved destination must not silently move to another.
  if(s.options.sharePreferences===true&&s.options.planner?.connection!==o.planner?.connection)o.sharePreferences=false;
  if(o.every&&!routes().some(r=>r.id===settings(db)?.connection))routeError();
  if(!o.every&&s.paused)delete s.paused.aux;
  if(!o.planEvery&&s.paused)delete s.paused.plan;
  if(o.every!==s.options.every)s.base=anchor(db).count;
  if(o.planEvery!==s.options.planEvery)s.planBase=anchor(db).count;
  s.options=o;
  await write(db,[save(s)]);
 }
 async function defer(key,contact,text,lane){
  if(!['main','aux'].includes(lane))missing();
  const db=await read(true),thread=conversation(db,key,contact),s=load(db);
  if(index(db,thread).rows.at(-1)?.pending)missing();
  if(s.queue.length>=16)fail('PHONE_QUEUE_FULL','待回列表已满，请先处理原来的消息。');
  const msg={side:'out',text:clean(text,2000),id:crypto.randomUUID(),at:Date.now(),pending:true,lane};
  s.queue.push({thread,id:msg.id,lane});
  return write(db,[...append(db,thread,msg),save(s)]);
 }
 async function hold(i,token){
  const db=await read(true),s=load(db),q=s.queue[i];
  if(token!==stateOf(db,s)||!q)missing();
  await write(db,holdChanges(db,s,i));
 }
 function holdChanges(db,s,i){
  const [q]=s.queue.splice(i,1),p=index(db,q.thread),last=p.rows.at(-1),changes=[];
  if(last?.id===q.id&&last.pending){
   delete last.lane;
   changes.push(change('page',[q.thread,p.page],p.rows));
  }
  return [...changes,save(s)];
 }
 function unqueue(db,id){
  const s=load(db),queue=s.queue.filter(x=>x.id!==id);
  return queue.length===s.queue.length?[]:[save({...s,queue})];
 }
 function material(db,s,lane){
  const q=s.queue.find(x=>x.lane===lane),views=s.options.views;
  if(!q&&views.phone!==lane&&(lane==='main'||!Object.values(views).includes(lane)))return null;
  const needExtensions=lane==='aux'&&Object.entries(views).some(([key,v])=>key!=='phone'&&v===lane);
  const dir=directory(db),targets=!needExtensions&&views.phone!==lane?[]:turnTargets(db,q?.thread[1]??null,dir,!needExtensions).filter(t=>
   t.kind==='app'?views.phone===lane:lane==='aux'&&views[t.kind]===lane);
  if(!q&&!targets.length)return null;
  let recipient,privateTexts=[],phone;
  if(q){
   const [key,contact]=q.thread,thread=conversation(db,key,contact),p=index(db,thread);
   const last=p.rows.at(-1);
   if(last?.id!==q.id||!last.pending||last.lane!==lane)missing();
   recipient=dir.rows.find(r=>r.key===contact&&!r.self);if(!recipient)missing();
   const prev=p.page&&p.rows.length<12?index(db,thread,p.page-1).rows:[];
   const history=[...prev,...p.rows].filter(r=>!r.origin||belongs(db,r.origin)).slice(-12),memos=confirmedMemos(db,thread),f=recipient.fields;
   privateTexts=[...history.map(r=>r.text),...memos,f.address,f.phone_number,f.handle];
   const media=stickerRoster(value(db,'media','profile'),contact);
   phone={...(media?{可用多媒体:media}:{}),本机:dir.rows.find(r=>r.self)?.fields.name||scope.user,回信人:f.name,身份:f.identity,简介:f.bio,声口:f.voice,
    应用:assertApp(db,key,'sms')?.name??'短信',近期:history.map(r=>[r.side==='out'?'发出':'收到',r.text]),纪要:memos,
    空项:auxiliaryFields(recipient).map(f=>f.row+' '+f.label)};
  }
  const body=targets.find(t=>t.access)?.body;
  const input={世界:dir.context,...(phone?{待回:phone}:{}),...(body?{本轮正文:body}:{}),...batchRoster(targets)};
  return {q,recipient,privateTexts,targets,input,signature:stableId([q?.id??null,input,targets.map(t=>t.id)])};
 }
 function before(db,allow=true){
  const s=load(db),plan=planOf(db),extra=[];
  let packet,blocked=false;
  if(allow)try{packet=material(db,s,'main')}catch{blocked=true}
  if(packet)extra.push(companionDirection(packet.input));
  const edition=allow&&s.options.design&&plan?.outline?plan.edition:null;
  if(edition){
   const last=progressOf(db,anchor(db).source),closed=outcomes(db,plan);
   const sheet=activeOutline(plan.outline,closed);
   const current=last?.edition===edition&&!last.issue?last.rows.filter(row=>sheet.条目.some(t=>t.编号===row.条目)):null;
   extra.push(designDirection(sheet,current?.length?current:null,acceptedSceneStamp(db,worldOf(db)),closed));
  }
  if(allow&&!s.options.design&&s.options.guide&&plan?.text.引导&&plan.at.source===anchor(db).source)extra.push(arcDirection(plan.text.引导));
  return {blocked,edition,snapshot:mainProjection(db,s.options.views),directions:extra.map(content=>({role:'system',content})),signature:packet?.signature};
 }
 async function accept(db,s,packet,raw,lane,guard,origin){
  if(!packet)missing();
  const {q,targets}=packet,parsed=readHandset(raw,packet,lane==='main');
  const changes=[],items=parsed.items??[];
  if(q){
   s.queue=s.queue.filter(x=>x.id!==q.id);
   changes.push(...storeReply(db,q.thread,q.id,{...parsed,origin},targets));
  }
  if(items.length){
   const row={origin,at:Date.now(),items,id:crypto.randomUUID(),...(parsed.missingItems?{missingItems:parsed.missingItems}:{})};
   if(!q){
    const page=index(db,journal),n=page.page+Number(page.rows.length===pageSize);
    for(const item of items){
     const app=targets.find(t=>t.id===item.target)?.appKey;
     if(app)changes.push(...append(db,['updates',app],{thread:journal,page:n,message:row.id,target:item.target}));
    }
   }
   if(q)row.items=items.filter(item=>!targets.find(t=>t.id===item.target)?.appKey);
   if(row.items.length)changes.push(...append(db,journal,row));
  }
  s.last={...s.last,[lane]:origin.source};
  s.paused={...s.paused,[lane]:false};
  return write(db,[...changes,save(s)],guard);
 }
 async function generate(db,s,lane,origin){
  if(lane==='aux'){
   const packet=material(db,s,lane);
   if(!packet)return null;
   if(!routes().some(r=>r.id===settings(db)?.connection))routeError();
   return exchange(db,p=>companionMessages(p,packet.input),(raw,guard)=>accept(db,s,packet,raw,lane,guard,origin),undefined,false,packet.targets);
  }
  if(lane!=='plan'||!s.options.planner)routeError();
  const dir=directory(db),world=worldOf(db),prior=planOf(db),craft=s.options.design;
  const input={世界:dir.context,已采纳:scene(db,world),场外待办:s.options.includeTasks?activity(db,world,scope.binding?.character?.entityId):[],
   原计划:prior?.text??null,创作意图:s.options.intent};
  if(craft){
   Object.assign(input,designContext(db,scope,prior,id=>progressOf(db,id),world),{故事时刻:storyTime(db,world)});
   const closed=outcomes(db,prior);
   if(closed.length)input.本段收手=closed;
   delete input.已采纳;
  }
  if(!input.创作意图&&!(input.已采纳??input.近期).length&&!input.原计划&&!input.场外待办.length)fail('PHONE_PLAN_EMPTY','请先填写创作意图，或采纳第一轮。');
  const share=craft===true&&s.options.sharePreferences===true;
  return exchange(db,(p,directions)=>arcMessages(p,share&&directions?.length?
   {...input,适用偏好:directions}:input,craft),(raw,guard)=>{
   const draft=craft?{...parseDesign(raw),edition:crypto.randomUUID()}:{text:parsePlan(raw)};
   s.last={...s.last,plan:origin.source};s.paused={...s.paused,plan:false};
   return write(db,[change('plan','future',{at:origin,...draft}),save(s)],guard);
  },s.options.planner,share);
 }
 async function run(lane,token){
  const db=await read(true),s=load(db);
  if(token!==stateOf(db,s))missing();
  return !!await generate(db,s,lane,anchor(db));
 }
 async function editPlan(text,token){
  const db=await read(true),s=load(db);
  if(token!==stateOf(db,s))missing();
  const prior=planOf(db);
  const v=text===null?undefined:{...prior,at:prior?.design?prior.at:anchor(db),text:parsePlan('<reply><plan>'+text+'</plan></reply>')};
  await write(db,[change('plan','future',v)]);
 }
 async function editProgress(rows,note,token){
  const db=await read(true),s=load(db),src=anchor(db).source,row=progressOf(db,src);
  if(!row||stateOf(db,s)!==token)missing();
  if(typeof note!=='string'||note.length>2000)fail('PHONE_PROGRESS_INVALID','反馈不能超过 2000 字。');
  const corrected={...row,correctedFor:planOf(db)?.edition,rows:parseProgress(rows,row.topics,row.paragraphs),note:note.trim()};
  delete corrected.issue;
  await write(db,[change('implementation',src,corrected)]);
 }
 async function editOutline(text,token){
  const db=await read(true),s=load(db),prior=planOf(db);
  if(!prior?.design||stateOf(db,s)!==token)missing();
  const {outline}=parseDesign('<reply><design>'+JSON.stringify(prior.design)+'</design><plan>'+JSON.stringify(prior.text)+'</plan><outline>'+text+'</outline></reply>');
  // A correction to the public sheet is not a new planning cycle.
  await write(db,[change('plan','future',{...prior,outline})]);
 }
 async function settle(db,{uid,signature,extra,edition,guard,automatic=true,onFailure=()=>{}}){
  const at=anchor(db),src=db.state.runtime?.sources?.[at.source];
  if(src?.entry_id!==uid||!src.settlement)return;
  let s=load(db);
  const plan=planOf(db);
  if(automatic&&edition&&s.options.design&&plan?.edition===edition&&!progressOf(db,at.source)){
   guard();active();
   const item={at,edition,time:storyTime(db,worldOf(db)),input:playerInput(scope.chat,uid),note:'',
    ...readProgress(extra,activeOutline(plan.outline,outcomes(db,plan)),src)};
   db=await write(db,[change('implementation',at.source,item)],guard);
   if(item.issue)onFailure('progress',item.issue);
   s=load(db);
  }
  const lanes=[];
  if(signature&&s.last?.main!==at.source)lanes.push('main');
  if(automatic&&due(at,s.base,s.options.every,s.last?.aux)&&!s.paused?.aux)lanes.push('aux');
  if(automatic&&due(at,s.planBase,s.options.planEvery,s.last?.plan)&&!s.paused?.plan)lanes.push('plan');
  for(const lane of lanes){
   guard();active();
   try{
    const packet=lane==='main'?material(db,s,lane):null;
    if(lane==='main'&&packet?.signature!==signature)missing();
    const written=lane==='main'?await accept(db,s,packet,inlineHandset(extra),lane,guard,at):await generate(db,s,lane,at);
    if(written)db=written;
   }catch(err){
    guard();active();onFailure(lane,err.code);
    if(['PHONE_DESK_CHANGED','PHONE_CANCELLED','SAVE_CONFLICT'].includes(err.code))return;
    s=load(db);
    if(lane==='main'){
     const i=s.queue.findIndex(q=>q.lane==='main');
     if(i>=0)db=await write(db,holdChanges(db,s,i),guard);
    }else{
     s.paused={...s.paused,[lane]:true};
     db=await write(db,[save(s)],guard);
    }
   }
   s=load(db);
  }
 }
 return {preferences,archiveReview,bulletins,chapterBulletins,hold:locked(hold),configure:locked(configure),defer:locked(defer),unqueue,before,settle:locked(settle),run:locked(run),editPlan:locked(editPlan),editOutline:locked(editOutline),editProgress:locked(editProgress)};
}
