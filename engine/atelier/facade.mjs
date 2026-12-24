import {normalizeLayers,layerText} from './pixel-core.mjs'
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
export const building={kind:'building',w:W,h:H,sections,templates,title:'建筑画室',start:4,create:facade}
export function facade(raw={},preset=0){
 const shape=[[0,0,0,0,0,0,0,0],[1,1,1,0,1,1,1,1],[2,2,2,1,2,2,2,0]][preset]
 const hex=colors.slice(),names=words.slice()
 if(preset===1){hex[4]='#ae4931';names[4]='赤陶';hex[3]='#7f973c';names[3]='草绿'}
 if(preset===2){hex[4]='#2b7d79';names[4]='青绿';hex[0]='#e2e8d5';names[0]='月白'}
 return normalizeLayers(raw,building,{colors:hex,labels:names,parts:shape})
}
export const describeHouse=f=>layerText(f,building)
export {stroke} from './pixel-core.mjs'
