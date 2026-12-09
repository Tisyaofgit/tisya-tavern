import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountReviewFormEditor} from '../engine/review-form-ui.mjs';

const groups=[{
 title:'任务与委托 · 春季讲席',heading:'任务与委托／1',recordId:'task',rows:[
  {key:'progress_current',label:'当前进度',type:'NUMBER',value:'2',previous:1,start:12,valueStart:12,valueEnd:13,evidence:'P2',recordId:'task'},
  {key:'next_step',label:'已成立下一步',type:'LONG_TEXT',value:'继续答疑',previous:'开始讲席',start:34,valueStart:34,valueEnd:38,evidence:'P3',help:'只写已成立的下一步。',recordId:'task'}
 ]
},{
 title:'双层历史事件 · 05',heading:'双层历史事件／1',recordId:'event',rows:[
  {key:'spine_digest',label:'一行因果梗概',type:'LONG_TEXT',value:'学生开始演算',previous:undefined,start:80,valueStart:80,valueEnd:86,evidence:'P5',recordId:'event'}
 ]
}];

test('event-chain review cards lead with current values and fold evidence and help',async()=>{
 const w=new Window();globalThis.document=w.document;
 const editor=mountReviewFormEditor(w.document,{service:{describeTurnReview:async()=>({cells:{groups:[]},archive:{groups}})},onChange(){},onError(){}});
 const root=editor.root;w.document.body.append(root);
 await editor.load({cells:'synthetic',archive:''});
 const cards=root.querySelectorAll('details.tisya-review-record');assert.equal(cards.length,2);assert(cards[0].open);assert(!cards[1].open);
 assert(cards[0].querySelector('summary').textContent.includes('2 项变化'));assert.equal(cards[0].querySelector('input').value,'2');
 const previous=cards[0].querySelector('.tisya-review-previous-value');assert([...cards[0].querySelectorAll('.tisya-review-previous-value')].some(node=>node.textContent.includes('开始讲席')));
 const evidence=cards[0].querySelector('details.tisya-review-evidence');assert(!evidence.open);assert.equal(evidence.querySelector('input').value,'P2');
 const help=cards[0].querySelector('details.tisya-review-field-help');assert(!help.open);
 const second=cards[1];editor.showIssues([{channel:'archive',recordId:'event',field:'spine_digest'}]);assert(second.open);assert(editor.focusIssue({channel:'archive',recordId:'event',field:'spine_digest'}));
 await w.happyDOM.abort();
});
