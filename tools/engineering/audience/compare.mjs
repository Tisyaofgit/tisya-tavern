import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawn} from 'node:child_process';
const [first,second,rounds='12',coreA,coreB]=process.argv.slice(2);
if(!first||!second)throw Error('Specify two checked-out product folders.');
const run=(root,label,cpu)=>{
 const cwd=resolve(root,'tests');
 const file=readFileSync(join(cwd,'shell.test.js'),'utf8');
 const split=file.indexOf("test('APP_READY selects Tisya");
 if(split<0)throw Error('Shell fixture changed');
 const patch=file.slice(0,split)
  .replace('w.eval(code);await handlers.ready();','globalThis.lap();w.eval(code);globalThis.lap();await handlers.ready();globalThis.lap();')
  .replace('await handlers.chat();if(settle)','await handlers.chat();globalThis.lap();if(settle)');
 if(!patch.includes('globalThis.lap();w.eval(code);')||!patch.includes('await handlers.chat();globalThis.lap();'))throw Error('Shell fixture changed');
 const source=patch+readFileSync(new URL('turn.fixture.mjs',import.meta.url),'utf8');
 return new Promise((ok,fail)=>{
  const proc=spawn(cpu?'taskset':process.execPath,[...(cpu?['-c',cpu,process.execPath]:[]),'--input-type=module'],
   {cwd,env:{...process.env,SIZE:'1000',WORDS:'50'},stdio:['pipe','pipe','inherit']});
  let log='';
  proc.stdout.setEncoding('utf8').on('data',text=>log+=text);
  proc.on('error',fail);
  proc.on('close',code=>{
   const record=log.split('\n').find(line=>line.includes('PROBE '));
   if(code!==0||!record)return fail(Error(log.slice(-1400)));
   ok({label,cpu,...JSON.parse(record.slice(record.indexOf('PROBE ')+6))});
  });
  proc.stdin.end(source);
 });
};
for(let i=0;i<Number(rounds);i++){
 const [a,b]=i%2?[coreB,coreA]:[coreA,coreB];
 const pair=await Promise.all([run(first,'main',a),run(second,'preview',b)]);
 console.log(JSON.stringify(pair));
}
