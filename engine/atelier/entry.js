import {flowReport} from './quay.js'
import manuscript from './genesis.css'
import pixels from './pixel-desk.css'
import css from './style.css'
import {editing,snapshot,locked,artStats,floorStats,openingStats,genesisStats,disposeArt} from './ui.js'
export function controller(){
 const style=document.createElement('style')
 style.textContent=css+'\n'+pixels+'\n'+manuscript
 document.head.append(style)
 return {snapshot,editing,locked,disposeArt,flowReport:()=>({...flowReport(),media:artStats(),floors:floorStats(),opening:openingStats(),genesis:genesisStats()})}
}
