import {clone,fail,ratePath} from './common.mjs';

  export const PERSONA_GROUPS=Object.freeze({instincts:['食','眠','色','御','执'],emotions:['喜','怒','哀','惧','爱','恶','欲'],axes:['外放','内敛','共生','独占','通透','戒备','直觉','迂回'],desires:['求安','求享','求亲','求认','求胜','求知']});
  const groups=PERSONA_GROUPS;
  export const PERSONA_PATHS=Object.freeze([...['instincts','emotions','axes'].flatMap(g=>groups[g].map(k=>g+'.'+k)),...groups.desires.flatMap(k=>['light','shadow'].map(s=>'desires.'+k+'.'+s))]);
  const paths=PERSONA_PATHS;
  export const PERSONA_TASK_LABELS=Object.freeze({食:'吃些东西',眠:'休息一会',色:'寻求亲密',御:'确认周围安全',执:'靠近心中所系',求安:'寻求安定',求享:'享受片刻',求亲:'主动亲近',求认:'寻求认可',求胜:'争取胜利',求知:'探究疑问'});
  const labels=PERSONA_TASK_LABELS;
  function initial(raw={}) {
    const d={version:1,values:{},rates:{},importance:{},threshold:85,release:65,daily:[],plans:[],statuses:[],armed:{},events:[],elapsedHours:0,target:'',...clone(raw)};
    for(const p of paths)if(!(p in d.values))d.values[p]=null;
    return d;
  }
  function number(v,label,nullable=true,min=0,max=100){
    if(v===null&&nullable)return null;
    if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error(label+'必须是 '+min+'–'+max+' 的有限数值'+(nullable?'，或 null':''));
    return v;
  }
  function validate(d){
    for(const [p,v] of Object.entries(d.values)){if(!paths.includes(p))throw Error('未知心性槽：'+p);number(v,p);}
    for(const [p,v] of Object.entries(d.rates)){if(!paths.includes(p))throw Error('未知增长槽：'+p);number(v,p+'每叙事小时变化',false,-100,100);}
    for(const [k,v] of Object.entries(d.importance)){if(!groups.instincts.includes(k))throw Error('未知本能：'+k);number(v,k+'重要性');}
    number(d.threshold,'触发阈值',false,1);number(d.release,'解除阈值',false,0,99);
    if(d.release>=d.threshold)throw Error('解除阈值必须低于触发阈值');
    for(const k of ['daily','plans','statuses','events'])if(!Array.isArray(d[k]))throw Error(k+'必须是数组');
    return d;
  }
  function reduce(raw,event,clock){
    const d=validate(initial(raw));
    if(!event||typeof event.id!=='string'||!event.id.trim())throw Error('心性事件缺少唯一 id');
    if(d.events.includes(event.id))return d;
    const pathsAtTick=new Map(),samples=new Map();
    function advance(key,value,rate,period,ticks,bounded=true){
      const path=ratePath({value,rate,period,carry:clock?.amounts[key],...(bounded?{minimum:0,maximum:100}:{})});
      const point=path.at(ticks);
      if(clock){
        const amount=point.carry();
        if(amount)clock.amounts[key]=amount;else delete clock.amounts[key];
      }
      samples.set(key,point);
      if(clock?.minutes&&rate>0)pathsAtTick.set(key,path);
      return point.value;
    }
    if(event.kind==='configure'){
      for(const k of ['values','rates','importance'])if(event[k])Object.assign(d[k],clone(event[k]));
      for(const k of ['threshold','release','target'])if(k in event)d[k]=event[k];
      validate(d);
      if(clock)for(const p of Object.keys(event.values??{}))delete clock.amounts[p];
    } else if(event.kind==='tick'){
      number(event.hours,'叙事时间增量',false,0,8760);
      const ticks=clock?.minutes??1,period=clock?.hourMinutes??1,scale=clock?.minutes!=null?1:event.hours;
      for(const [p,rate] of Object.entries(d.rates))if(d.values[p]!==null)
        d.values[p]=advance(p,d.values[p],rate*scale,period,ticks);
      d.elapsedHours=advance('elapsedHours',d.elapsedHours,scale,period,ticks,false);
    } else if(event.kind==='delta'){
      for(const [p,delta] of Object.entries(event.deltas||{})){
        if(!paths.includes(p))throw Error('未知心性槽：'+p);
        number(delta,p+'变化',false,-100,100);
        if(d.values[p]===null)throw Error(p+'尚未登记，不能以零代替');
        d.values[p]=advance(p,d.values[p],delta,1,1);
      }
    } else if(event.kind==='resolve'){
      const item=[...d.daily,...d.plans].find(x=>x.id===event.itemId);
      if(!item)throw Error('未找到日常或计划');
      if(!['completed','dismissed'].includes(event.status))throw Error('未识别的处理结果');
      if(item.status!=='pending')fail('PERSONA_PLAN_CLOSED','日常或计划已有处理结果');
      item.status=event.status;item.resolvedBy=event.id;
      // Completion does not infer satiation. A separate evidence-backed delta is required.
    } else throw Error('未识别的心性事件类型');
    for(const p of paths.filter(p=>p.startsWith('instincts.')||p.startsWith('desires.'))){
      const value=d.values[p],[,name,side]=p.split('.');
      if(value===null)continue;
      const exact=samples.get(p)??(clock?.amounts[p]?ratePath({value,carry:clock.amounts[p],rate:0}).start:null);
      if(exact?exact.compare(d.release)<=0n:value<=d.release){d.armed[p]=true;d.statuses=d.statuses.filter(x=>x.source!==p);}
      if(exact?exact.compare(d.threshold)>=0n:value>=d.threshold){
        if(!d.statuses.some(x=>x.source===p))d.statuses.push({source:p,name:name+(side==='shadow'?' · 影端':'')+'高涨'});
        const collection=p.startsWith('instincts.')?d.daily:d.plans;
        if(d.armed[p]!==false&&!collection.some(x=>x.source===p&&x.status==='pending')){
          const id=event.id+':'+p,path=pathsAtTick.get(p);
          const tick=path?.firstAtOrAbove(d.threshold);
          if(path)clock.crossings.set(id,clock.minutes-tick);
          collection.push({id,source:p,title:labels[name]+(side==='shadow'?' · 影向':''),status:'pending',origin:'threshold',
            triggerValue:path?path.at(tick).value:value,eventId:event.id});
        }
        d.armed[p]=false;
      }
    }
    d.events.push(event.id);
    return d;
  }

export function applyPersonaEvent(engine,actor,event,window){
 const row=engine.rows('T_CHAR_DOSSIER')[actor];if(!row)fail('PERSONA_ACTOR','心性人物不存在');
 if(window&&(event.kind!=='tick'||event.hours!==window.minutes/window.hourMinutes||!(window.crossings instanceof Map)))
  fail('PERSONA_CLOCK','心性推进时窗与本次计时不一致');
 const amounts={...row.metadata?.persona_amounts};
 const previous=row.values.persona_dynamics??{},dynamics=reduce(previous,event,{...window,amounts}),result={actor,event_id:event.id};
 if(previous.events?.includes(event.id))return result;
 // The pure reducer pads the preview with nulls. Persist only registered keys:
 // missing still permits a separate rule, explicit null means unknown.
 for(const key of paths)if(dynamics.values[key]===null&&!Object.hasOwn(previous.values??{},key)&&
    !Object.hasOwn(dynamics.rates,key)&&!(event.kind==='configure'&&Object.hasOwn(event.values??{},key)))delete dynamics.values[key];
 const settle=engine.offstageContext?.preparePersonaEvent?.(actor,event,dynamics);
 engine.set(['T_CHAR_DOSSIER',actor,'persona_dynamics',[]],dynamics);
 if(Object.keys(amounts).length)(row.metadata??={}).persona_amounts=amounts;
 else if(row.metadata)delete row.metadata.persona_amounts;
 settle?.();
 return result;
}

export {reduce as reducePersona, initial as initialPersona, validate as validatePersona};
