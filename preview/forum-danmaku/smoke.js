
window.addEventListener('load',async()=>{
 const notes=[]
 const test=(name,yes)=>{if(!yes)throw Error(name+' failed');notes.push(name)}
 const width=name=>test(name,document.documentElement.scrollWidth<=innerWidth)
 const click=(a,id)=>document.querySelector('[data-act="'+a+'"]'+(id!=null?'[data-id="'+id+'"]':'')).click()
 const wait=ms=>new Promise(done=>setTimeout(done,ms))
 try{
 click('reset');click('doReset');width('list')
 click('open',0);click('jump',5);test('deleted',!!$('#f5.mark'));click('round');test('later',!!$('#f8'));width('thread')
 click('go','danmaku');click('play');const before=cursor;await wait(320);click('play');test('play/pause',!playing&&cursor>before)
 click('seek',0);test('rewind',$('#lines').children.length===1);width('replay')
 click('go','setup');width('setup')
 $('[data-mode=levels]').click();$('[value=L3]').click()
 test('L3 only',$('#evidence').textContent.includes('L3')&&!$('#evidence').textContent.includes('L2'))
 click('choose','D1');test('audience split',!$('#evidence').textContent.includes('L3'))
 click('add','danmaku');click('from','D3');$('[data-mode=all]').click()
 test('all sees DM',$('#evidence').textContent.includes('私信'));width('all')
 click('duplicate');test('copy',current().mode==='public')
 click('save');test('persist',JSON.parse(localStorage.getItem(key))[0].settings.sources.length===6)
 click('review');test('verify',$('#popup').open);width('modal');click('close')
 click('reset');click('doReset')
 notes.push('DONE')
 }catch(err){notes.push(err.message,String(err.stack).slice(0,165))}
 document.body.innerHTML='<div style="font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere">'+notes.join('\n')+'</div>'
})
