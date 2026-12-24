// The same local grid is used for every part, map, preview and PNG export.
export const W=72,H=88
export const sections=[
 ['墙身','石灰墙','砌砖墙','木框墙','无'],['橱窗','长橱窗','双窗','圆窗','无'],
 ['门扉','拱门','双扇门','木板门','无'],['雨檐','条纹篷','短檐','无'],
 ['屋顶','双坡瓦顶','平露台','攒尖顶','无'],['招牌','怀表','面包','花朵','无'],
 ['屋脊','燕子风标','烟囱','小旗','无'],['前景','花盆','木箱','无']
]
export const houses=['house','shop','school','bakery','tower','city','town']
const colors=['#f2d4ae','#ffc167','#167878','#278899','#414898','#eaa537','#f3b730','#e05246','#252642','#fff5cd','#86402e','#76923a','#727dc1','#98ddee','#c86b98','#75655a']
const words=['暖白','蜜黄','湖绿','孔雀蓝','靛蓝','琥珀','鎏金','朱红','墨蓝','象牙','棕红','苔绿','雾紫','水蓝','蔷薇','烟灰']
export const templates=['燕归钟表铺','海盐面包房','青瓦小院']
export function facade(raw={},preset=0){
 const shape=[[0,0,0,0,0,0,0,0],[1,1,1,0,1,1,1,1],[2,2,2,1,2,2,2,0]][preset]
 const hex=colors.slice(),names=words.slice()
 if(preset===1){hex[4]='#ae4931';names[4]='赤陶';hex[3]='#7f973c';names[3]='草绿'}
 if(preset===2){hex[4]='#2b7d79';names[4]='青绿';hex[0]='#e2e8d5';names[0]='月白'}
 const safe=(s,n)=>typeof s==='string'&&s.length<=n&&!/[<>\r\n\u0000-\u001f]/.test(s)
 return {
  parts:sections.map((s,i)=>{const v=raw?.parts?.[i];return Number.isInteger(v)&&v>=0&&v<s.length-1?v:shape[i]}),
  colors:hex.map((v,i)=>/^#[0-9a-f]{6}$/i.test(raw?.colors?.[i])?raw.colors[i]:v),
  labels:names.map((v,i)=>safe(raw?.labels?.[i],12)?raw.labels[i]:v),
  pixels:sections.map((_,i)=>Object.fromEntries(Object.entries(raw?.pixels?.[i]||{}).filter(([k,v])=>/^(0|[1-9]\d{0,3})$/.test(k)&&+k<W*H&&Number.isInteger(v)&&v>=-1&&v<hex.length))),
  note:safe(raw?.note,120)?raw.note:'',share:raw?.share===true
 }
}
export function describeHouse(f){
 return sections.flatMap((s,i)=>s[1+f.parts[i]]==='无'?[]:[f.labels[i]+s[1+f.parts[i]]]).join('，').slice(0,120)
}
export function stroke(pixels,from,to,index){
 const dx=to[0]-from[0],dy=to[1]-from[1],n=Math.max(1,Math.abs(dx),Math.abs(dy))
 for(let i=0;i<=n;i++){
  const x=Math.round(from[0]+dx*i/n),y=Math.round(from[1]+dy*i/n)
  if(x>=0&&x<W&&y>=0&&y<H)pixels[y*W+x]=index
 }
}
