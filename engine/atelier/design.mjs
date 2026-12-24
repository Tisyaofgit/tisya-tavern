import {sharedNote} from './pixel-core.mjs'
import {tables} from './fields.mjs'
export const names=['南枝','弥音','小岚','贺舟']
export const swatches=[
 ['墨黑','#363349'],['银白','#e3e8f0'],['深棕','#7c463c'],['海蓝','#416ba0'],['金色','#f6bc57'],['松绿','#378574'],['浅粉','#e789a1'],['丁香紫','#8972bc'],['绯红','#bd444f'],['水蓝','#73c4d4'],['暖白','#ffefcf'],['琥珀','#be7930'],['浅棕','#b57e61'],['象牙','#ffe0c2'],['小麦','#dc9b68'],['古铜','#985e43'],['深褐','#623b32']]
export const looks={hair:['发色','hair_color'],eye:['瞳色','eye_color'],skin:['肤色','skin_tone'],coat:['衣色',null],trim:['配色',null],cut:['发型','hairstyle','齐耳短发','长直发','双丸子','侧马尾','卷发','长辫'],hat:['头饰',null,'无','报童帽','花冠','兽耳','软呢帽','蝴蝶结'],dress:['衣着','habitual_attire','水手服','长裙','工装','斗篷','和风袍','大衣'],face:['神态',null,'平静','弯眼','困倦','挑眉'],accessory:['配饰',null,'无','圆眼镜','耳坠','围巾','斜挎包','单片镜'],species:['种族外形',null,'人类','猫灵','月兔','绒羊','森精'],build:['体型',null,'匀称','小巧','修长'],cheeks:['脸型',null,'软圆脸','小尖脸','糯米脸','雀斑脸']}
export const themes=['晴海','樱花','金秋','雪原','灯夜','沙洲']
export const layouts=['运河','群岛','山城','环湖']
export const colorName=x=>swatches.find(c=>c[1]===x)?.[0]||x
const col=i=>swatches[i][1]
export const styleWord=(o,k)=>looks[k].length===2?colorName(o[k]):looks[k][2+(o[k]??0)]??'未选择'
export const outfit=o=>styleWord(o,'coat')+styleWord(o,'dress')
export function setLook(p,k,v){
 const o=p.look;o[k]=v
 const f=looks[k][1]
 if(f)p.values[f]=k==='dress'?outfit(o):styleWord(o,k)
 if(k==='coat')p.values.habitual_attire=outfit(o)
}
const visualFields=Object.entries(looks).filter(([,x])=>x[1])
export const appearanceFields=new Map([['body_build','build'],['facial_features','cheeks']])
export function appearanceSuggestion(p,field){
 const k=appearanceFields.get(field)
 if(!k||p.locked.includes(field)||p.values[field]?.trim()||!Number.isInteger(p.look[k]))return ''
 return looks[k].slice(2)[p.look[k]]||''
}
export function setField(p,key,v){
 p.values[key]=v
 const part=appearanceFields.get(key)
 if(part&&!p.locked.includes('look:'+part)){
  const n=looks[part].slice(2).indexOf(v.trim())
  if(n>=0)setLook(p,part,n)
 }
 for(let [k,row] of visualFields)if(row[1]===key){
  if(row.length===2){let val=matchColor(v);if(val)p.look[k]=val}
  else{const found=row.slice(2).findIndex(s=>v.includes(s));if(found>=0)p.look[k]=found
   if(k==='dress'&&matchColor(v))p.look.coat=matchColor(v)}
 }
}
const kinds=['见习校时员','修琴师','领航员','报童']
export function person(j=0){
 const v={name:names[j],public_identity:kinds[j],gender:['女','女','女','男'][j],age_raw:['23','26','20','29'][j]}
 const p={look:{},values:v,linked:[[],[],[]],visible:['gender','age_raw','public_identity','hair_color','eye_color','hairstyle','habitual_attire','ornament'],locked:[]}
 const parts={species:0,build:[0,1,0,2][j],cheeks:[0,2,1,3][j],hair:col([3,0,4,2][j]),eye:col([9,11,5,3][j]),coat:col([5,8,3,2][j]),skin:col([13,13,14,12][j]),trim:col([4,10,1,4][j]),cut:[3,2,0,4][j],hat:[1,5,3,4][j],dress:[0,1,2,5][j],face:[0,1,3,2][j],accessory:[4,2,3,1][j]}
 for(const [k,x] of Object.entries(parts))setLook(p,k,x)
 return p
}
export function toCast(team){
 const colors={},words={}
 for(let [j,p] of team.entries()){
  const s=names[j],o=p.look
  colors[s]={...o,portrait:true}
  const attrs=p.visible.map(k=>k==='ornament'?[styleWord(o,'hat'),styleWord(o,'accessory'),styleWord(o,'face')].filter(x=>x&&x!=='无').join('、'):p.values[k]?((tables[0].fields.find(x=>x[0]===k)?.[1]||'')+'为'+p.values[k]):'').filter(Boolean)
  if(p.visible.includes('ornament')&&sharedNote(p.pixel))attrs.push(sharedNote(p.pixel))
  words[s]=attrs.join('，')+(attrs.length?'。':'')
 }
 return {colors,words}
}
export function prng(seed){
 let h=1779033703
 for(let c of String(seed))h=Math.imul(h^c.codePointAt(0),3432918353)
 return n=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return Math.floor(h/4294967296*n)}
}
const matchColor=s=>/^#[a-f0-9]{6}$/i.test(s)?s:swatches.find(c=>s.includes(c[0]))?.[1]||({'黑':'#363349','蓝':'#416ba0','银':'#e3e8f0','白':'#e3e8f0','金':'#f6bc57','粉':'#e789a1','红':'#bd444f','绿':'#378574','紫':'#8972bc','棕':'#7c463c','碧':'#378574','灰':'#a7a8b7'})[s[0]]
export const sets=[['身份',0,26],['外貌',26,42],['心性',42,63],['日常',63,67],['表达',67,79],['能力',79,85],['命途',85,94],['动态',94,104]]
export const quick=['name','gender','age_raw','public_identity','body_build','facial_features','hair_color','eye_color','habitual_attire','presence_impression','pronouns','core_personality_tags','long_term_goals','signature_quote']
export const basic={world:'旧海行省',city:'潮生港',landmark:'潮汐夜校',theme:0,layout:0,density:2,seed:'1753',focus:0}
export const professions=[
 ['夜校','灯塔学校','校时室','校时员','校准潮钟','让每个晚班工都赶得上末班船','晚七分钟，天又不会塌。','旧船票','有人在船票背面算过，从工坊到码头要走几分钟。'],
 ['花店','山樱花舍','暖房','育花师','嫁接迟开的枝条','培育一枝在冬至开花的山樱','给我一盏灯。它还分不清春天。','压花纸','纸下的花瓣沾着细盐，来自七年前淹没的花圃。'],
 ['图书馆','拾雨图书馆','修复室','修书人','从水印辨出纸张的年代','追回被裁去的那一页航海志','书不会说谎，装订线会。','缺页','纸边有两排针眼，恰好和镇志的线孔重合。'],
 ['车站','白枫车站','值班室','列车长','辨认回声里的岔道','让停运的北线再发一班车','别撕票。回来还得用。','过期月票','剪票钳打出的星星，落在一条地图上没有的线旁边。'],
 ['剧院','鲸骨剧院','道具间','制偶师','用细线牵动木偶的手腕','给失声的首席排一场无词戏','你看，是它先松的手。','旧戏单','最后一幕的演员栏被涂掉，刮痕下露出一个家姓。'],
 ['茶馆','春灯茶寮','焙茶间','掌柜','辨认焙茶的火候','在停渡前凑齐一桌失散的熟客','你那盏，我还温着呢。','旧茶单','四人桌只收了三份钱。余下一份记在明年春天。']]
const terms=[/海|港|岸/,/樱|春|桃花|粉色/,/秋|枫|金黄/,/雪|冬|冰原/,/夜景|夜晚|星空|霓虹|灯夜/,/沙漠|沙洲|绿洲/]
const geos=[/运河|河港|水乡/,/海岛|群岛|岛屿/,/山城|高原|山谷/,/环湖|湖畔|湖心/]
const jobs=[/夜校|学校|学院|校园|老师/,/花房|花店|花铺|花屋|花匠|花舍|花圃/,/图书馆|书店|藏书|书屋/,/车站|铁路|火车/,/剧院|剧场|剧团|木偶/,/茶馆|茶楼|咖啡|茶寮/]
const aliases={性别:'gender',长相:'facial_features',外貌:'facial_features',姓名:'name',名字:'name',角色名:'name',人物:'name',主角:'name',职业:'public_identity',身份:'public_identity',性格:'core_personality_tags',愿望:'long_term_goals',目标:'long_term_goals',年龄:'age_raw',台词:'signature_quote',衣着:'habitual_attire',眼睛:'eye_color'}
// Local appearance keys have no authority over archive species IDs.
const shapeKeys={种族外形:'species',种族:'species',体型:'build',脸型:'cheeks',头饰:'hat',神态:'face',配饰:'accessory'}
function visualChoices(text){
 const result={},unknown=[]
 const lines=text.split(/[\n；;，,]/)
 const scan=lines.filter(line=>!/[：:=]/.test(line)).join(' ')
 for(const key of ['species','build','cheeks']){
  const hits=looks[key].slice(2).filter(t=>scan.includes(t))
  if(hits.length===1)result[key]=looks[key].indexOf(hits[0])-2
 }
 for(const line of lines){
  const m=line.trim().match(/^([^：:=]{1,20})\s*[：:=]\s*(.+)$/)
  if(!m||!Object.hasOwn(shapeKeys,m[1].trim()))continue
  const key=shapeKeys[m[1].trim()],i=looks[key].slice(2).indexOf(m[2].trim())
  if(i>=0)result[key]=i
  else {delete result[key];unknown.push(looks[key][0])}
 }
 return {visual:result,unknown}
}
export function interpret(raw){
 const text=raw.slice(0,24000),facts={},plan={}
 let i=terms.findLastIndex(t=>t.test(text));if(i>=0)plan.theme=i
 i=geos.findLastIndex(t=>t.test(text));if(i>=0)plan.layout=i
 i=jobs.findLastIndex(t=>t.test(text));if(i>=0)plan.focus=i
 if(/繁华|密集|拥挤/.test(text))plan.density=3
 if(/稀疏|空旷|荒凉/.test(text))plan.density=1
 for(const [k,ending] of [['hair_color','发|髪'],['eye_color','眸|瞳|眼']]){
  const c=text.match(new RegExp('(银白|墨黑|海蓝|深棕|浅粉|银|金|蓝|白|棕|灰|黑|红|绿|碧|粉|紫)(?:色)?(?:长|短|卷|直)?(?:'+ending+')'))
  if(c)facts[k]=colorName(matchColor(c[1]))
 }
 const cut=text.match(/双丸子|侧马尾|长辫|卷发|长直发|短发|长发/)
 if(cut)facts.hairstyle=({短发:'齐耳短发',长发:'长直发'})[cut[0]]||cut[0]
 for(const line of text.split(/[\n；;，]/)){
  const m=line.trim().match(/^([^：:=]{1,20})\s*[：:=]\s*(.+)$/);if(!m)continue
  const k=m[1].trim(),v=m[2].trim().slice(0,400)
  const f=tables[0].fields.find(([id,t])=>t===k||k===id)?.[0]||Object.hasOwn(aliases,k)&&aliases[k]
  if(f)facts[f]=v
  if(/^(世界|世界名|地图|城市|城市名|城名|城镇|地标|建筑|建筑名|店名|种子)$/.test(k))plan[/世界|地图/.test(k)?'world':/城/.test(k)?'city':k==='种子'?'seed':'landmark']=v.slice(0,18)
 }
 if(facts.name)facts.name=facts.name.slice(0,18)
 return {plan,facts,...visualChoices(text)}
}


const choose=(r,list)=>list[r(list.length)]
const given='澄汐琴禾舟桐鸥枝笙黎澜桥屿原野砂雀堇冬迟灯'
export function randomize(p,r,groups,focus,teamIndex=0){
 const locked=k=>p.locked.includes(k)
 const set=(k,v)=>{if(v&&!locked(k))setField(p,k,v)}
 let job=professions[focus]
 if(groups.identity){
  set('name',choose(r,['岑','林','叶','曲','辛','文','云','江','沈','夏','白','夜','苏','霍','魏','花'])+choose(r,given)+choose(r,given))
  set('gender',choose(r,['女','男']));set('age_raw',String(19+r(24)));set('life_stage','成年')
  set('public_identity',teamIndex?choose(r,['邮差','巡夜员','旧物商','修伞匠','绘图师','渡船人']):job[3])
 }
 if(groups.look){
  const inks=[r(12),r(12),13+r(4),r(12),r(12)]
  for(const [j,k] of Object.keys(looks).entries()){
   const f=looks[k][1]||(k==='coat'?'habitual_attire':'')
   if(!locked('look:'+k)&&!locked(f))setLook(p,k,j<5?col(inks[j]):r(looks[k].length-2))
  }
 }
 if(groups.nature){
  const traits=choose(r,[
   ['多疑，护短','总要验两次收据，替朋友作保却从来不看金额。','想留住人，又怕欠人一次挽留。','先报时刻，再说原因。','把道歉折进一张车票。'],
   ['腼腆，好胜','当面让出棋盘，回去能把输掉的残局摆到天亮。','想让人注意到自己，却总在谢幕前走开。','声音轻，提起旧账便一字不差。','把争辩写在纸背。'],
   ['爽朗，念旧','每逢搬家都请邻居吃饭，给离开的人也留座。','急着认识新朋友，害怕新面孔占了故人的椅子。','爱叫人的小名，动气才说全名。','先把照常吃饭这件事办完。']])
  for(let [i,key] of ['core_personality_tags','scene_personality_desc','core_contradiction','diction','stress_response'].entries())set(key,traits[i])
  set('voice',choose(r,['低哑，句尾总有一点笑音','清亮，着急时有轻微鼻音','偏低，像刚从梦里醒来']))
  set('routine',choose(r,['天亮前出门，午后闭门小睡。','常值夜班，靠第一班车的铃声认早晨。']))
  set('long_term_goals',teamIndex?'找回没有署名的寄件人':job[5]);set('signature_quote',teamIndex?'下次，请把回信地址也写上。':job[6])
  set('skilled_abilities',teamIndex?'凭脚步辨认熟人':job[4])
 }
 return p
}
export function propose(prior,team,source,groups,seed,index=0){
 const {plan,facts,visual,unknown}=interpret(source),r=prng(String(plan.seed||seed)),spec={...prior}
 const copy=structuredClone(team)
 if(groups.world){
  Object.assign(spec,{seed:String(seed),world:choose(r,['云岬','小满','鲸落','灯塔','星潮'])+choose(r,['纪','列岛','行省','湾']),city:choose(r,['松影','山雀','苍苔','月桂','银沙','栖霞'])+choose(r,['镇','城','港','街']),theme:r(6),layout:r(4),focus:r(6),density:r(3)+1},plan)
  spec.landmark=plan.landmark||professions[spec.focus][1]
  spec.generated=true
 }
 for(let j=0;j<4;j++)if(j===index||groups.others)randomize(copy[j],r,groups,spec.focus,j)
 const p=copy[index]
 const skipped=[]
 for(const key of Object.values(shapeKeys))if(unknown.includes(looks[key][0]))p.look[key]=team[index].look[key]
 for(const [key,items] of [['',facts],['look:',visual]])for(const [k,v] of Object.entries(items)){
  if(p.locked.includes(key+k))skipped.push(key+k)
  else if(key)setLook(p,k,v)
  else setField(p,k,v)
 }
 return {spec,team:copy,hits:[...Object.keys(plan),...Object.keys(visual),...Object.keys(facts)].length,skipped,unknown}
}
export function colorDecor(o){
 let v=o.decor
 if(v?.facade||v?.pixel)return sharedNote(v.facade||v.pixel)
 return v?[v.tint?'主色'+colorName(v.tint):'',ornaments[v.badge||0]==='无'?'':ornaments[v.badge],v.flip?'朝向翻转':''].filter(Boolean).join('，'):''
}
export const ornaments=['无','三角旗','花架','星光','灯串','铭牌']
export function landscape(m,x,y){
 const {layout,seed}=m.plan,hash=m.seed
 const wave=Math.round(1.6*Math.sin((x-48)/6)+.6*Math.sin(x/2))
 const zone=(Math.abs(x-51)<7&&y>=46&&y<=59)
 if([[10,10],[90,80],[80,15],[10,85]].some(([u,v])=>x===u&&y===v))return 'square'
 if(zone){
  if(layout!==2&&y>=55&&y<=57)return x===48?'road':'water'
  if(layout!==2&&(y===54||y===58))return 'quay'
  return x%5===3||y===52?'road':layout===2?'square':'grass'
 }
 const bridge=x%11===4||y%13===5
 let river
 if(layout===1)river=Math.abs(((x+Math.floor(y/6)+2)%19)-9)<2||Math.abs(((y+wave+7)%23)-11)<3
 else if(layout===3){const d=Math.hypot((x-51)*1.12,y-50);river=d>14+wave&&d<23+wave}
 else if(layout===0)river=y>=55+wave&&y<=57+wave||Math.abs(x-29-Math.round(1.7*Math.cos(y/5)))<=1
 else river=false
 if(river)return bridge?'quay':'water'
 const freq=layout===2?7:5
 return (x+hash)%freq===2||(y+Math.floor(hash/7))%freq===2?'road':(Math.floor(x/5)+Math.floor(y/4)+hash)%5===0?'square':'grass'
}
export function changeScene(m,add,story){
 const p=m.plan;if(!p?.generated)return
 const job=professions[p.focus],k=m.kind
 const change=(x,y,name,desc)=>{const o=m.items[x+','+y];if(o)Object.assign(o,{name,desc})}
 if(k==='city'){
  if(p.layout===2){
   for(let x of [50,54]){delete m.items[x+',56'];add(x,56,'tree')}
   change(46,53,'山顶瞭望台','风向标一转，山谷里就能听见铃响。')
  }
  change(46,50,job[0]+'旁的小铺','柜台压着一张捡来的收条。')
  if(story)change(51,50,p.landmark,'门口的木牌写着「'+p.landmark+'」。'+job[6])
  const configs=[['flower','light','bench'],['pink','flower','pot'],['tree','bench','light'],['tower','light','flower'],['pink','light','bench'],['bench','tree','flower']]
  const [a,b,c]=configs[p.focus]
  const line=[[50,49,a],[50,51,b],[52,50,c],[53,49,b],[48,50,c],[48,53,a]]
  for(let [x,y,t] of line)if(!m.items[x+','+y]&&((x+y+m.seed)%4<p.density||y===49))add(x,y,t==='pot'?'flower':t)
  if(!story)change(51,50,m.title+job[0],'这里的居民习惯在门廊下碰头。')
 }
 if(story&&p.focus){
  if(k==='school'){
   change(7,3,job[2],'门楣钉着一块旧牌，窗户朝向街口。')
   change(2,2,'会客厅','坐垫上留下浅浅的褶。');change(5,6,'小工坊','墙上的工具按大小排列。')
   add(1,6,'pot');add(4,6,'bench')
  }
  if(k==='lab'){change(4,3,job[3]+'的工作桌','一方桌面靠窗，木头被手肘磨亮。');add(2,2,'pot')}
  if(k==='desk'){change(3,1,'轮值簿','新的一页还没落笔。');change(2,3,'便笺',job[6]);change(4,3,'暗屉','拉环旁边留着一道浅浅的划痕。')}
  if(k==='drawer')change(2,1,'账本','封皮已经磨白。')
  if(k==='box'){change(4,1,job[7],job[8]);change(2,2,'铜壳怀表','玻璃上有一道细细的裂。')}
 }
}
