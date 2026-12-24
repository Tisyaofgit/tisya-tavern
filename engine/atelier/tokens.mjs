// Persist the stable number, never derive it from the active translated list.
const definitions={
 object:[1,'paper ink book seal clock lamp cup drawer case pot city town school house shop bakery tower room lab class desk shelf bed chair rug tree pink light well bench flower ship rock guest',
 'folded letter|ink bottle|cloth notebook|brass seal|pocket watch|green desk lamp|teacup|oak drawer|small wooden chest|potted fern|harbor city|hill town|clock tower school|townhouse|watch repair shop|striped awning bakery|lighthouse|lodging room|craft workshop|classroom|writing desk|bookcase|bed|chair|woven rug|pine tree|cherry tree|street lamp|stone fountain|garden bench|flower bed|sailboat|rocky hill|traveler'],
 floor:[101,'soil oak walnut porcelain slate water grass road square quay tile wood felt desk',
 'packed earth|pale oak planks|walnut planks|blue and white porcelain|slate paving|rippling water|meadow grass|cobblestone path|limestone plaza|harbor quay|terracotta tiles|wood planks|wool felt|worktop wood grain'],
 wall:[201,'plaster glazed walnut oak brick open default','white plaster|celadon tile|walnut paneling|light oak|red brick|open edge|plain wall'],
 sky:[301,'dawn day sunset night mist default','sunrise|clear daylight|sunset|starry night|rain and mist|coastal sky'],
 scene:[401,'world city school home store tower room lab class desk drawer box shelf empty',
 'island realm|port city|school|home|shop|lighthouse|room|workshop|lecture hall|desktop|drawer interior|box interior|bookshelf|interior']
}
const table=[],byNumber=new Map(),byKey=new Map()
for(const [kind,[base,words,titles]] of Object.entries(definitions)){
 const en=titles.split('|')
 for(const [i,key] of words.split(' ').entries()){
  const row=Object.freeze({id:base+i,kind,key,en:en[i]})
  if(!row.en||byNumber.has(row.id))throw Error('素材编号重复或缺失')
  byNumber.set(row.id,row);byKey.set(kind+'/'+key,row);table.push(row)
 }
}
export const tokens=Object.freeze(table)
export const tokenById=(id,kind)=>{const row=byNumber.get(id);return !kind||row?.kind===kind?row:undefined}
export const token=(kind,key)=>byKey.get(kind+'/'+key)
export const typeId=k=>token('object',k)?.id??-1
export const wallKeys=Object.freeze({'白灰墙':'plaster','青瓷砖':'glazed','胡桃木':'walnut','浅橡木':'oak','红砖':'brick','敞开':'open','默认':'default'})
export const skyKeys=Object.freeze({'晨曦':'dawn','晴昼':'day','夕照':'sunset','星夜':'night','雨雾':'mist','默认':'default'})
export const finishId=(kind,label)=>token(kind,(kind==='wall'?wallKeys:skyKeys)[label])?.id
export const finishName=(kind,id)=>Object.keys(kind==='wall'?wallKeys:skyKeys).find(k=>finishId(kind,k)===id)
export function initializeObject(defs,k,x,y,{id,name,desc,inside}={}){
 const t=typeof k==='number'?tokenById(k,'object'):token('object',k)
 if(!t||!Object.hasOwn(defs,t.key)||![x,y].every(n=>Number.isSafeInteger(n)&&n>0&&n<=100))throw Error('物件类型或位置无效')
 const d=defs[t.key],o={k:t.key,id:'o'+(id??x+','+y),name:name||d[0],desc:desc||d[1],inside:inside===undefined?d[2]||null:inside,x,y}
 if(t.key==='guest')o.slot=o.name
 return o
}
