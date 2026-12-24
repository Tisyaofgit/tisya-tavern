import {extraLocation,readWorldlineConfig} from './engine/worldline-config.mjs';
import {createJourneyMailService,readJourneyMailPrefs,journeyWorldId} from './engine/journey-mail-store.mjs';
import {journeyLetterRoll,journeyMailPlan,journeyMailTurn} from './engine/journey-mail-roll.mjs';
import {captureMessages} from './engine/controller.mjs';
import {journeyHistoryHash} from './engine/journey-mail-reviewed.mjs';
import {journeyEnvelopeReceipt} from './engine/journey-mail-receipt.mjs';

const literal=value=>JSON.stringify(value).replace(/[<>&]/gu,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const label=name=>typeof name==='string'&&name.length>0&&name.length<=180&&!/[【】|\r\n]/u.test(name);

export function createJourneyMailTurn({getContext,getBinding,getWorld=()=>null,readSource}){
 return async ({bundle,contextKey,type,extraTag='extra'})=>{
  if(!bundle?.state||!['normal','swipe','regenerate'].includes(type))return null;
  const config=readWorldlineConfig(bundle),scope=bundle.state.runtime?.scope;
  if(!extraLocation(config.extra_placement,'letter'))return null;
  const worldId=journeyWorldId(bundle,getWorld(),config),ownerId=config.user_ref||getBinding()?.entityId;
  if(!worldId||!ownerId)return null;
  const snapshot={state:bundle.state,contextKey,revision:bundle.local_revision??0};
  const prefs=readJourneyMailPrefs(snapshot,{worldId,ownerId});
  if(prefs.enabled!==true)return null;
  const turn=journeyMailTurn(getContext().chat,type,contextKey,worldId,scope?.branch_ref);
  if(!journeyLetterRoll(turn,prefs.letterChance))return null;
  const historyHash=journeyHistoryHash(captureMessages({chat:turn.history}));
  const view=await createJourneyMailService({database:{read:()=>snapshot},readSource}).read();
  const plan=journeyMailPlan(view,turn,bundle.state);
  if(!plan)return null;
  const {sender,recipient,pending,gift,kind}=plan;
  const senderLabel=view.prefs.anonymousSender?'匿名':sender.name;
  const recipientLabel=(view.prefs.anonymousRecipient||pending?.anonymous)?'匿名':recipient.name;
  if(!label(senderLabel)||!label(recipientLabel))return null;
  const hidden=[senderLabel==='匿名'?sender.name:'',recipientLabel==='匿名'?recipient.name:''].filter(Boolean);
  const summary=plan.summary.map(row=>row.map(s=>hidden.reduce((v,name)=>v.replaceAll(name,'匿名'),s)));
  const kindName={personal:'私人书信',notice:'事务通知',work:'工作委托'}[kind];
  const lines=['在本轮 <'+extraTag+'> 内按下列格式投递一封'+kindName+'。按署名、双方可知的近况和书信时差写，保留换行。写信时用【信件：发件人|收件人】起头，信头没有闭合标签。','【信件：'+senderLabel+'|'+recipientLabel+'】','信件正文'];
  if(summary.length)lines.push('往来摘要（由早到晚）：'+literal(summary)+'。');
  if(pending)lines.push('回应最近一封寄信中尚待答复的事。');
  if(gift){
   if(gift.id&&!label(gift.name))return null;
   const name=gift.name||'物品名称';
   lines.push('信内只留线索，信后另起礼物区块。领取才入包，禁填礼物背包和转移。',
    '【礼物：'+name+'|信筒@获得物品】','拆礼物描述：拆筒时发生的动作','物品描述：物品本身的外观',
    '物品引用：'+(gift.id?'T_STATIC_ITEMS_SKILLS#'+gift.id:'与本轮登记完全一致的物品名称'));
   if(!gift.id)lines.push('选发件人能赠的小物，礼物只在 <cells> 的【物品技能配方／1】按简表行号填名称、分类、未鉴定感官描述，沿用证据规则。');
  }
  return {text:lines.join('\n'),gift:!!gift,historyCount:summary.length,
   envelope:{worldId,ownerId,historyHash,turnUid:turn.seed.at(-1),senderId:sender.id,recipientId:recipient.id,senderLabel,recipientLabel,kind,
    replyId:pending?.id||'',gift:!!gift,itemRef:gift?.id||''}};
 };
}

export function acceptedJourneyMail(bundle,ctx,contextKey,envelope,{pendingReview=false}={}){
 const i=ctx.chat.findLastIndex(m=>m.is_user&&m.extra?.tisya_engine?.uid===envelope.turnUid);
 if(i<0)return null;
 const replies=ctx.chat.slice(i+1).filter(m=>!m.is_system);
 if(replies.length!==1||replies[0].is_user)return null;
 const message=replies[0];
 return journeyEnvelopeReceipt(bundle,contextKey,message,envelope,pendingReview?ctx.chat:null);
}
