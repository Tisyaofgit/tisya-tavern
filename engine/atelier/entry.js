import {flowReport} from './quay.js'
import css from './style.css'
import {editing,snapshot,locked} from './ui.js'
export function controller(){
 const style=document.createElement('style')
 style.textContent=css
 document.head.append(style)
 return {snapshot,editing,locked,flowReport}
}
