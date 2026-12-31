// Verify the checked-in ownership map from a Git checkout. Staged additions
// count, generated previews and development tools are outside the runtime map.
import {sourceOwners,syncIndexes} from './architecture/api-index.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';

const root = fileURLToPath(new URL('../', import.meta.url));
const tracked = new Set(execFileSync('git', ['ls-files','-z'], {cwd:root,encoding:'utf8'}).split('\0').filter(Boolean));
const read = name => readFileSync(new URL('../docs/'+name,import.meta.url),'utf8');
const overview = read('modules.md');
const rows = [...overview.matchAll(/^\| \[([A-Z0-9]+) · .+?\]\(module-files\.md#([a-z0-9]+)\)/gm)];
const index = sourceOwners([...tracked],read('module-files.md'));
const groups = new Set(index.titles.keys()), scripts = index.scripts;
for (const [,id,anchor] of rows) {
  assert.equal(anchor,id.toLowerCase());
  assert(groups.has(id),'Missing group '+id);
}
assert.deepEqual(rows.map(row=>row[1]),[...groups]);
await syncIndexes(index);
assert(overview.includes('共 '+groups.size+' 组，覆盖 '+scripts.length+' 个应用脚本'),'Update overview counts');
console.log(groups.size+' groups / '+scripts.length+' scripts, one owner per script.');
