// Run in the isolated showcase immediately after loading it.
window.hit=label=>[...document.querySelectorAll('button')].find(b=>b.innerText===label).click();
hit('主控 · 试算');
(async()=>{
 let n=0;
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const check=(ok,s)=>{if(!ok)throw Error(s);n++};
 const get=s=>document.querySelector(s);
 const press=s=>get(s).click();
 const text=()=>document.body.innerText;
 try{
  hit('技能');
  hit('练习半小时');
  check(text().includes('Lv. 3')&&text().includes('第 3 阶')&&text().includes('0018.01.01 00:10'),'level+calendar');
  hit('撤回上一步');check(text().includes('Lv. 2')&&text().includes('0017.10.30 23:40'),'undo');
  hit('背包');hit('饮用一瓶');check(text().includes('月露　× 1')&&text().includes('69'),'item');hit('撤回上一步');
  check(text().includes('月露　× 2'),'undo-item');
  hit('时间历法');hit('公历');hit('推移一天');check(text().includes('2028.02.29'),'leap');
  hit('四季历');hit('休整一小时');check(text().includes('第5年')&&text().includes('00:40'),'seasons');
  hit('潮历');check(text().includes('0017.10.30 23:40'),'scope');
  hit('论坛');await delay(180);press('.tisya-forum-card');hit('追帖');await delay(180);
  hit('评论');hit('匿名观众');get('textarea').value='匿名样例';hit('匿名发送');await delay(180);
  check(text().includes('匿名样例')&&text().includes('匿名观众'),'anon');
  hit('转发');const f=get('form select');check(f.options[2].disabled,'deny');f.selectedIndex=1;
  get('textarea').value='跨组附言';press('form [type=submit]');await delay(240);
  check(text().includes('跨组附言')&&text().includes('转发了'),'repost');
  hit('‹ 帖子列表');check(text().includes('追帖 1')&&text().includes('匿名业内组'),'follow');
  hit('弹幕');await delay(200);hit('直播间');await delay(350);hit('暂停');
  const value=get('input').value,offset=get('.tisya-danmaku-flight').style.transform;
  await delay(300);check(value===get('input').value&&offset===get('.tisya-danmaku-flight').style.transform,'pause');
  hit('投影屏');check(value===get('input').value&&!get('.tisya-danmaku-log button'),'seek');hit('直播间');
  hit('按段落');hit('下一段');check(text().includes('第 2 段'),'paragraph');
  hit('放大');check(get('.tisya-danmaku-expanded'),'large');hit('缩小');
  hit('按时间');const scrub=get('input');scrub.value=12;scrub.dispatchEvent(new Event('input'));check(text().includes('全景呢')&&!text().includes('花又没报名'),'future');
  scrub.value=0;scrub.dispatchEvent(new Event('input'));check(!text().includes('全景呢'),'rewind');
  document.title='DONE '+n;
 }catch(e){document.title='FAIL '+n+' '+e.message}
})();
