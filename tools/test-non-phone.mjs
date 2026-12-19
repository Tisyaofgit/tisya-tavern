// Opt-in scope for the phone rewrite. npm test continues to run every suite.
import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const suites=readdirSync('tests').filter(name=>name.endsWith('.test.js')).sort();
const shell='shell.test.js';
const files=suites.filter(name=>!name.startsWith('phone-'));
if(!files.includes(shell)||files.length<2)throw new Error('Expected the shell and workspace test suites');

console.log('Running %d test files, excluding %d phone-*.test.js files.',files.length,suites.length-files.length);
// Match npm test. Each Matrix host loads the full catalog and creates browser windows.
const child=spawnSync(process.execPath,['--test','--test-concurrency=2',...files.map(name=>'tests/'+name)],{stdio:'inherit'});
if(child.error)throw child.error;
if(child.signal)throw new Error('Test process stopped by '+child.signal);
if(child.status!==0)process.exit(child.status??1);
