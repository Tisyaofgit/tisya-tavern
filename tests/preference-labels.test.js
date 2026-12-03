import test from 'node:test';
import assert from 'node:assert/strict';
import options from '../engine/preference-options.json' with {type:'json'};

test('preference labels use approved names instead of old or placeholder titles',()=>{
 const groups=new Map(options.groups.map(group=>[group.id,group]));
 assert.equal(groups.get('S01').label,'体裁与句法密度');assert.deepEqual(groups.get('S01').options.map(o=>o.id),['S01-A','S01-B','S01-C','S01-D','S01-E','S01-F']);
 assert.equal(groups.get('S04-Pos').label,'主控亲密位置');
 assert.equal(groups.get('S04-Sculpt').label,'人物美学方向');
 assert.equal(groups.get('P01').label,'作者理解基调');
 assert.equal(groups.get('P03').label,'突发事件与扰动强度');
 const expected={'S01-B':'严肃文学·潜文本','S06-H':'官能小说·感官与背德','S04-Pos3':'无差·关系内固定','P01-B':'地狱笑话','P03-D':'高压摊牌'};
 for(const [id,label]of Object.entries(expected))assert.equal(options.groups.flatMap(g=>g.options).find(o=>o.id===id)?.label,label,id);
 for(const group of options.groups)for(const option of group.options)assert(!/^S\d+(?:-[^ ]+)?$/.test(option.label),option.id+' uses an empty placeholder title');
});
