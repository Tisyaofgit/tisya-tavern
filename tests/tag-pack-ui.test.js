import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountTagPackEditor} from '../engine/tag-pack-ui.mjs';

const pack={manifest:{package:'synthetic.tags',name:'合成标签包',version:'1.0.0',schema_version:1,namespace:'synthetic.tags'},enabled:true,poles:[],axes:[],corpora:[{id:'scene',label:'场景',slot:'scene',brief:'短',full:'完整'}],techniques:[],chains:[],tags:[
 {id:'scene.active',label:'当前场景',owners:['world'],scopes:['story'],slot:'scene',status:'enabled',trigger:{types:['world'],mode:'all'},resources:{corpora:['scene'],techniques:[],chains:[]}},
 {id:'scene.candidate',label:'雨夜克制',owners:['character'],scopes:['scene'],slot:'scene',status:'candidate',trigger:{types:['world'],mode:'all',condition_ref:'synthetic.rule'},resources:{corpora:[],techniques:[],chains:[]}}
]};

test('tag package directory keeps search, status filters and structured metadata usable',async()=>{
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);mountTagPackEditor(w.document,root,{value:pack,onChange(){}});
 assert.equal(root.querySelectorAll('.tisya-tag-card').length,2);assert(root.querySelector('[data-tag-id="scene.candidate"] [data-meta="condition"]').textContent.includes('synthetic.rule'));
 const search=root.querySelector('[aria-label="标签包搜索"]');search.value='雨夜';search.dispatchEvent(new w.Event('input'));assert.equal(root.querySelectorAll('.tisya-tag-card').length,1);assert.equal(root.querySelector('.tisya-tag-card-title strong').textContent,'雨夜克制');
 search.value='';search.dispatchEvent(new w.Event('input'));const filter=root.querySelector('[aria-label="标签状态筛选"]');filter.value='candidate';filter.dispatchEvent(new w.Event('change'));assert.equal(root.querySelectorAll('.tisya-tag-card').length,1);
 assert(!root.textContent.includes('undefined'));await w.happyDOM.abort();
});
