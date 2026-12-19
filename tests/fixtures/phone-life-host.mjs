import {createPhoneService} from '../../phone-core.mjs';
import {chatKey} from '../../engine/controller.mjs';
import {fundedPhoneProfile} from './phone-current.mjs';
import {currentPhoneHost,matrixMemoryStorage} from './phone-host-current.mjs';

const seed={accounts:{me:{name:'我',role:'self'},system:{name:'通知'}},documents:[{id:'inbox',kind:'inbox',title:'通知',visibility:'private',audience:['me'],author:'system',at:null,items:[]}]};
function profile(world={},character={}){return fundedPhoneProfile({worldId:'test-world',world:{name:'有来源的世界',...world},character:{accounts:[{id:'main',name:'主账号',handle:'main',owned:true},{id:'other',name:'对方',handle:'other',owned:false,personId:'person-b'}],...character}});}
async function setup(){let fail=false,i=0;const context={chatId:'life-chat',characterId:0,groupId:null,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true},disk=matrixMemoryStorage({onWrite:async()=>{if(fail)throw Error('simulated disk failure');}}),database=await currentPhoneHost({context,storage:disk,profile:profile()}),service=createPhoneService({seed,contextKey:chatKey(context),now:()=> '2026-11-09T15:00:00Z',idFactory:()=>`service-${++i}`,storage:database.phoneStorage});await service.init();return {service,database,context,disk,saved:()=>database.snapshot(),setFail:v=>{fail=v;}};}
const dispatch=async(service,id,type,data={})=>{if(type==='order.checkout'&&!data.quoteId){const quote=await service.dispatchLife({id:id+':quote',type:'order.quote',...data},{expectedRevision:service.getState().revision,bindingKey:service.readLife()?.bindingKey});data={kind:data.kind,quoteId:quote.result.quoteId};}return service.dispatchLife({id,type,...data},{expectedRevision:service.getState().revision,bindingKey:service.readLife()?.bindingKey});};
const cash=s=>s.wallet.accounts[0].balance;
const frozenView=s=>({frame:s.frame,documents:s.suite.documents,accounts:s.suite.accounts,markers:s.markers,life:s.life,lifeBoundary:s.lifeBoundary});
async function prepare(service,id='r1'){return service.prepareTurn({chatKey:service.getState().contextKey,requestId:id,anchorUid:`user-${id}`});}
const raw=(requestId,acks,lifeUpdates=[],markers=[])=>`<extra><phone>${JSON.stringify({requestId,acks,blocks:[],lifeUpdates,markers})}</phone></extra>`;
async function accept(service,{requestId='r1',sourceId='uid-a:candidate-a',updates=[],markers=[]}={}){const request=service.getState().requests[requestId];const source={sourceId,uid:sourceId.split(':')[0],candidate:sourceId.split(':')[1],requestId,raw:raw(requestId,request.actionIds,updates,markers),chatKey:service.getState().contextKey};await service.acceptTurn(source);return source;}

export {seed,profile,setup,dispatch,cash,frozenView,prepare,raw,accept};
