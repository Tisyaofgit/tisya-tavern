// References only. Asset bytes stay in the device's existing media store.
export const purposes=Object.freeze({
 sprite:['image','像素立绘'],portrait:['image','全身立绘'],avatar:['image','头像'],
 object:['image','物件外观'],floor:['image','地面'],wall:['image','墙面'],sky:['image','天空'],scene:['image','场景背景'],
 icon:['image','图标'],voice:['audio','语音'],effect:['audio','音效'],bgm:['audio','背景音乐'],clip:['video','短片']
})
export const mediaKey=(target,purpose)=>target+'/'+purpose
export function mediaReference(target,purpose,locator){
 if(!/^[a-z][a-z0-9_-]{0,30}:[a-zA-Z0-9_-]{1,60}$/.test(target)||!Object.hasOwn(purposes,purpose)||!/^tisya-media:\/\/sha256-[a-f0-9]{64}$/.test(locator))throw Error('请检查用途与本机素材地址')
 return {target,purpose,kind:purposes[purpose][0],locator}
}
export function indexMedia(records){
 const result={}
 for(const row of Object.values(records||{}).slice(0,512)){
  try{
   const r=mediaReference(row.target,row.purpose,row.locator)
   if(row.kind===r.kind)result[mediaKey(r.target,r.purpose)]=r
  }catch{}
 }
 return result
}
export function bindMedia(records,record){
 const r=mediaReference(record.target,record.purpose,record.locator)
 if(record.kind!==r.kind)throw Error('用途与素材类型不符')
 const next={...indexMedia(records),[mediaKey(r.target,r.purpose)]:r}
 if(Object.keys(next).length>512)throw Error('本档素材已满，请先解除旧绑定')
 return next
}
