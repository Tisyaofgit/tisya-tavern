// An entrance owns its ground floor and the additional floor keys. The
// navigation stack contains only the active floor at each depth.
export function landings(o){
 if(!o?.inside)return []
 const {id,levels=[]}=o
 if(typeof id!=='string'||!id||/[~/]/.test(id)||!Array.isArray(levels)||
  levels.some(k=>typeof k!=='string'||!k.startsWith(id+'~')||!/^[1-9][0-9]*$/.test(k.slice(id.length+1)))||
  new Set(levels).size!==levels.length)throw Object.assign(Error('楼层归属不完整。'),{code:'WORKSHOP_DATA'})
 return [id,...levels]
}
export const levelKeys=(parent,o)=>landings(o).map(k=>parent+'/'+k)
export const floorAt=(parent,o,id)=>levelKeys(parent,o).indexOf(id)+1
export function levelContext(a){
 const parent=a.path.at(-2),m=a.maps[parent]
 if(!m)return null
 const o=m.items[m.pick.x+','+m.pick.y],id=a.path.at(-1)
 const number=floorAt(parent,o,id)
 return number?{parent,m,o,number,keys:levelKeys(parent,o)}:null
}
export function linkedRoute(maps,path){
 if(!Array.isArray(path)||path[0]!=='w'||!maps.w)return false
 return path.slice(1).every((id,i)=>{
  const key=path[i],m=maps[key]
  return !!m?.pick&&!!maps[id]&&!!floorAt(key,m.items?.[m.pick.x+','+m.pick.y],id)
 })
}
export function rectangle(m,p,q){
 if(![p,q].every(v=>v&&Number.isInteger(v.x)&&Number.isInteger(v.y)&&v.x>=1&&v.x<=m.w&&v.y>=1&&v.y<=m.h))return []
 const cells=[]
 for(let y=Math.min(p.y,q.y);y<=Math.max(p.y,q.y);y++)for(let x=Math.min(p.x,q.x);x<=Math.max(p.x,q.x);x++)cells.push({x,y})
 return cells
}
