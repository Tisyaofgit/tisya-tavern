// Miniatures are drawn on a small inventory grid so their edges stay crisp at phone sizes.
export function paintJourneyItem(canvas, kind) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const path = (color, points, fill = true, width = 1) => {
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  };
  const oval = (color,x,y,a,b,angle=0) => {
    ctx.fillStyle=color; ctx.beginPath();
    ctx.ellipse(x,y,a,b,angle,0,Math.PI*2); ctx.fill();
  };
  const line = (color, pts, width) => path(color,pts,false,width);
  if (kind === "leaf") {
    const ribs=[[6,23],[9,15],[14,12],[19,9],[25,8],[30,7],[34,10],[36,15],[39,11],[45,10],[49,13],[54,16],[56,21],[58,24]];
    const colors=["#d39339","#efb345","#ffd777","#eeb446","#f9c85a","#ffe9a3","#efba55","#bb8135","#edb749","#fff0a5","#f4c35a","#dead46","#edb94f"];
    const base=[36,43];
    line("#9f6a36",[[46,58],[41,52],base],3);
    line("#ffda89",[[45,57],[40,50],base],1.2);
    for(let i=0;i<ribs.length-1;i++)path(colors[i],[base,ribs[i],ribs[i+1]]);
    for(let i=0;i<ribs.length;i+=2)line("#a8703670",[base,ribs[i]],.7);
  } else if (kind === "reed") {
    for(const [x,y] of [[18,14],[32,8],[44,15]]){
      line("#bf9950",[[34,57],[31,42],[x,y]],1.8);
      for(let i=0;i<5;i++){
        oval("#d0ad6d",x-2+i*.5,y+i*2.9,2,4,-.65);
        oval("#f1d79b",x+1+i*.5,y+1+i*2.9,1.8,3.8,.55);
      }
    }
    line("#a46b4d",[[27,42],[36,40],[28,45],[36,43]],2);
  } else if (kind === "stamp") {
    path("#d1ae7c",[[10,17],[45,9],[55,48],[17,55]]);
    path("#f3e1b7",[[11,14],[45,8],[54,46],[17,53]]);
    ctx.save();ctx.translate(32,31);ctx.rotate(-.22);
    ctx.strokeStyle="#a74c38";ctx.lineWidth=2.5;ctx.strokeRect(-12,-12,24,24);
    line("#a74c38",[[-7,-6],[7,-6],[4,0],[-5,0],[-5,6],[8,6]],2);
    ctx.restore();
  } else if (kind === "flower") {
    path("#c8ae82",[[13,17],[44,11],[51,47],[20,53]]);
    line("#78935b",[[31,47],[33,28],[29,22]],2);
    oval("#90a663",27,37,7,2.8,.5);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+.3;oval(i%2?"#859ec5":"#aec4d8",32+Math.cos(a)*5,24+Math.sin(a)*5,6,3.7,a);
    }
    oval("#f6d688",32,24,2.5,2.5);
  } else if (kind === "fish") {
    path("#a36b43",[[9,33],[20,22],[36,20],[45,27],[55,19],[53,42],[44,36],[31,43],[18,41]]);
    path("#d59e63",[[10,32],[20,24],[34,22],[43,28],[38,33],[20,36]]);
    for(let i=0;i<3;i++)line("#9e603a",[[24+i*5,27],[26+i*5,30],[24+i*5,32]],1);
    oval("#382c27",17,29,2,2);
  } else if(kind==="key"){
    line("#af8053",[[16,16],[9,8],[11,6],[23,12]],2);
    const ring=new Path2D();ring.ellipse(22,21,10,10,0,0,Math.PI*2);ring.ellipse(22,21,5,5,0,0,Math.PI*2);
    ctx.fillStyle="#d9b875";ctx.fill(ring,"evenodd");
    line("#c8a15c",[[28,28],[49,49]],5);
    line("#cfab65",[[44,43],[50,37],[53,40],[50,44],[54,47]],3);
    line("#f2dba0",[[28,26],[47,46]],1.4);
  } else if(kind==="button"){
    oval("#547970",32,33,19,18);oval("#a4cdb5",32,31,19,17);
    oval("#79a991",32,31,15,13);oval("#a2c6aa",32,32,13,11);
    oval("#365f56",27,32,2.4,3);oval("#365f56",37,30,2.4,3);
    line("#d3e6cb",[[18,24],[24,20],[33,18]],1.5);
  } else {
    path("#d2ab76",[[12,21],[39,14],[53,25],[49,43],[23,50],[11,40]]);
    line("#efdbad",[[23,18],[35,28],[32,47]],3);
  }
};
