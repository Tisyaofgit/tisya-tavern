import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url),root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=process.env.TISYA_QA_DIR;if(!out)throw Error('TISYA_QA_DIR required');fs.mkdirSync(out,{recursive:true});
const result={passed:false,boundary:'Real Chromium, production configuration/media UI and Matrix services; synthetic IndexedDB host; no real SillyTavern, model or Android.',checks:[],pageErrors:[],consoleErrors:[]};
const write=()=>fs.writeFileSync(path.join(out,'browser-result.json'),JSON.stringify(result,null,2)+'\n');
let browser,server;
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
try{
 const playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 server=http.createServer((req,res)=>{try{const url=new URL(req.url,'http://local');if(url.pathname==='/favicon.ico'){res.statusCode=204;res.end();return;}const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep))throw Error('Path outside repository');const body=fs.readFileSync(file);res.setHeader('Content-Type',/\.m?js$/.test(file)?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'text/html');res.end(body);}catch{res.statusCode=404;res.end();}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 browser=await playwright.chromium.launch({executablePath:process.env.TISYA_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:390,height:1000},reducedMotion:'reduce'}),base='http://127.0.0.1:'+server.address().port;
 page.on('pageerror',error=>result.pageErrors.push(error.stack??error.message));page.on('console',message=>{if(message.type()==='error')result.consoleErrors.push(message.text());});
 await page.goto(base+'/tests/browser-preferences-ui.html',{waitUntil:'load'});
 await page.locator('#build').filter({hasText:'版本'}).waitFor({timeout:60000});
 await page.getByRole('button',{name:'多媒体资源',exact:true}).first().click();
 await page.locator('select[aria-label="绑定对象"]').waitFor();
 const chooseByText=async(label,text)=>{const select=page.locator(`select[aria-label="${label}"]`).first(),value=await select.evaluate((node,text)=>Array.from(node.options).find(option=>option.textContent.includes(text))?.value,text);assert(value,`Missing option ${text} in ${label}`);await select.selectOption(value);};
 const inspect=async()=>{await page.getByRole('button',{name:'检查页面',exact:true}).click();return JSON.parse(await page.locator('#report').textContent());};
 const upload=async(name,field,comparator,value)=>{
  await page.locator('input[aria-label="图片文件"]').setInputFiles({name:name+'.png',mimeType:'image/png',buffer:pixel});
  await page.locator('.tisya-media-atlas [role="status"]').filter({hasText:'已读取图片'}).waitFor();
  await chooseByText('绑定对象','合成角色');await page.locator('select[aria-label="规范条件"]').first().selectOption('new');
  await page.locator('input[aria-label="自定义条件名称"]').fill(name);await page.getByRole('button',{name:'添加字段比较',exact:true}).click();
  await chooseByText('条件字段 1',field);await page.locator('select[aria-label="比较方式 1"]').selectOption(comparator);
  const number=page.locator('input[aria-label="比较值 1"]'),choice=page.locator('select[aria-label="比较值 1"]');
  if(await choice.count())await choice.selectOption(value);else await number.fill(value);
  await page.getByRole('button',{name:'加入待保存',exact:true}).click();
 };
 await upload('未成年时期','合成年龄','lt','18');await upload('尚未亲密','合成关系阶段','lt','亲密');
 let report=await inspect();assert.equal(report.media.rows.length,0,'Draft upload wrote Matrix before shared save');assert.equal(report.media.pendingCards,2);assert.equal(report.overflow,false);result.checks.push({stage:'two-drafts',media:report.media,overflow:report.overflow});write();
 await page.getByRole('button',{name:'全部保存',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#app')?.textContent.includes('已保存，本页修改下次使用时生效。'));
 report=await inspect();assert.equal(report.media.rows.length,2);assert.equal(report.media.pendingCards,0);assert.deepEqual(Object.values(report.media.routes).map(row=>row.source_name).sort(),['尚未亲密','未成年时期']);assert.equal(report.media.conditionNodes,3,'Ordered enum must expand to two earlier stages');result.checks.push({stage:'batch-saved',media:report.media});write();
 await page.waitForFunction(()=>[...document.querySelectorAll('.tisya-media-card')].filter(card=>card.textContent.includes('条件已通过')).length===2,null,{timeout:5000}).catch(async error=>{const diagnostic=await inspect(),cards=await page.locator('.tisya-media-card').allTextContents();throw Error(error.message+'\n'+JSON.stringify({diagnostic,cards}));});
 const cards=page.locator('.tisya-media-card');await cards.nth(0).locator('summary').click();
 const id=await cards.nth(0).getAttribute('data-media-id'),oldName=await cards.nth(0).locator(`input[aria-label="编辑媒体名称 ${id}"]`).inputValue();
 await cards.nth(0).locator(`input[aria-label="编辑媒体名称 ${id}"]`).fill('少年头像改');
 await cards.nth(1).locator('summary').click();await cards.nth(1).getByRole('button',{name:'解除绑定',exact:true}).click();await cards.nth(1).getByRole('button',{name:'再次点击确认待移除',exact:true}).click();
 report=await inspect();assert.equal(report.media.rows.length,2,'Draft edit/delete changed authority before save');assert.equal(report.media.pendingCards,0);result.checks.push({stage:'edit-delete-drafts',rows:report.media.rows});write();
 await page.getByRole('button',{name:'全部保存',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#app')?.textContent.includes('已保存，本页修改下次使用时生效。'));
 report=await inspect();assert.equal(report.media.rows.length,1);assert.equal(report.media.rows[0],id);result.checks.push({stage:'edit-delete-saved',rows:report.media.rows});write();
 await page.getByRole('button',{name:'多媒体资源',exact:true}).first().click();await page.locator(`input[aria-label="编辑媒体名称 ${id}"]`).waitFor({state:'attached'});
 await page.locator(`.tisya-media-card[data-media-id="${id}"] summary`).click();await page.locator(`input[aria-label="编辑媒体名称 ${id}"]`).waitFor();
 assert.equal(await page.locator(`input[aria-label="编辑媒体名称 ${id}"]`).inputValue(),'少年头像改');assert.notEqual(oldName,'少年头像改');
 report=await inspect();assert.equal(report.overflow,false);assert.equal(report.errors,'');result.checks.push({stage:'reopened-390',rows:report.media.rows,overflow:report.overflow});write();
 await page.getByRole('button',{name:'360px',exact:true}).click();report=await inspect();assert.equal(report.overflow,false);result.checks.push({stage:'narrow-360',overflow:report.overflow});
 await page.screenshot({path:path.join(out,'tisya-media-360.png'),fullPage:true});
 assert.deepEqual(result.pageErrors,[]);assert.deepEqual(result.consoleErrors,[]);result.passed=true;
}catch(error){result.error={name:error.name,message:error.message,stack:error.stack};console.error(error.stack??error);process.exitCode=1;}
finally{write();await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));console.log(JSON.stringify({passed:result.passed,checks:result.checks,output:path.join(out,'browser-result.json')}));}
