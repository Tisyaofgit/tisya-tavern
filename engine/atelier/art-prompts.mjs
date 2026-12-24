import {swatches} from './design.mjs'
import {tokenById} from './tokens.mjs'
const colors='ink black|silver white|dark brown|ocean blue|golden|pine green|blush pink|lilac|crimson|aqua|warm white|amber|hazel|ivory|tan|bronze|deep brown'.split('|')
const color=x=>colors[swatches.findIndex(s=>s[1]===x)]||(/^#[0-9a-f]{6}$/i.test(x)?x:'muted')
const parts={cut:'chin-length bob|long straight hair|double buns|side ponytail|curls|long braid',
 hat:'|newsboy cap|flower crown|animal ears|felt hat|bow',dress:'sailor suit|long dress|overalls|travel cloak|kimono|overcoat',
 face:'calm expression|smiling eyes|sleepy gaze|one raised eyebrow',accessory:'|round glasses|drop earrings|scarf|satchel|monocle'}
const style=(p,k)=>parts[k].split('|')[p[k]]
const shots={
 sprite:'Single full-body RPG sprite, three heads tall, both boots visible, isometric 2:1 view facing lower right, 48 by 64 pixel grid, crisp stepped edges, 16 colors, flat pale gray background.',
 portrait:'Full-length character illustration, natural proportions, relaxed standing pose, hands and feet fully visible, gouache on paper, soft side light, plain gray background.',
 avatar:'Square head-and-shoulders portrait, three-quarter angle, both eyes visible, clear silhouette, warm reflected light, muted blue background.',
 object:'One complete isometric pixel art prop, 2:1 projection, top and two sides visible, base centered, generous margins, plain pale gray background.',
 floor:'One seamless isometric pixel art floor tile. A single 2:1 diamond touching all four edges, top face only. No bevel, no objects, no shadows.',
 wall:'One front-facing seamless square pixel art wall texture, straight edges, uniform light, flat elevation, no floor or windows.',
 sky:'Wide pixel art sky panorama, distant clouds only, no buildings or ground.',
 scene:'Wide isometric pixel art environment, distant edges framing a calm open center, soft daylight.',
 icon:'Single game inventory icon, chunky pixel clusters, plain gray background.'
}
export function artPrompt(target,purpose,p={}){
 const [type,id]=target.split(':'),t=tokenById(Number(id),type)
 const subject=type==='actor'?['One character',color(p.skin)+' skin',color(p.hair)+' '+style(p,'cut'),color(p.eye)+' eyes',color(p.coat)+' '+style(p,'dress')+' with '+color(p.trim)+' trim',...['hat','accessory','face'].map(k=>style(p,k))].filter(Boolean).join(', '):t?.en||'brass pocket watch'
 return subject+'. '+(shots[purpose]||shots.icon)+' No text, watermark, frame, collage or sprite sheet.'
}
