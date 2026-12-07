import {stable} from './engine/common.mjs';
const check=(value,message)=>{if(!value)throw Error(message);};
export function createWorldbookBatchDelete({impact,remove,protectedNames=()=>[]}){
 const assertAllowed=name=>{const blocked=protectedNames().includes(name);check(!blocked,'当前基点书或受管存档不能加入批量删除：'+name);};
 async function prepare(names){check(Array.isArray(names)&&names.length>0&&names.length<=100,'请至少选择一本世界书，单批最多 100 本');check(new Set(names).size===names.length&&names.every(name=>typeof name==='string'&&name),'批量删除名单无效');const books=[];for(const name of names){assertAllowed(name);books.push(await impact(name));}return {format:'tisya.worldbook-batch-delete/1',names:[...names],books};}
 async function execute(payload){check(payload?.confirm===true&&payload.plan,'批量删除未确认');const plan=await prepare(payload.plan.names);check(stable(plan)===stable(payload.plan),'世界书或关联数据已变化，请重新确认');const deleted=[];try{for(const row of plan.books){assertAllowed(row.name);const fresh=await impact(row.name);check(stable(fresh.revision)===stable(row.revision),'世界书内容已变化：'+row.name);await remove({name:row.name,confirm:row.name,impact:fresh});deleted.push(row.name);}return {deleted,done:deleted.length};}catch(error){error.deleted=deleted;error.message+='\n已删除 '+deleted.length+' 本，剩余未处理项请刷新核对；未自动回滚。';throw error;}}
 return {prepare,execute};
}
