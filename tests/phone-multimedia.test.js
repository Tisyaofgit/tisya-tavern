import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {IDBFactory} from 'fake-indexeddb';
import {bindPhoneCharm} from '../phone-charm.js';
import {phoneImages,playTavernVoice} from '../phone-media-ui.js';
import {checkMedia,blankMedia,smsParts,mediaThread,chooseDevice} from '../engine/phone-multimedia.mjs';
import {phoneIndicator} from '../engine/phone-workspace.mjs';
import {readPhoneTurn} from '../engine/phone-sheet.mjs';
import {stableId} from '../engine/common.mjs';
import {openMediaDatabase,MEDIA_STORES} from '../engine/media-database.mjs';
import {transact} from '../engine/idb-framework.mjs';
test('device follows a readable world and a manual override survives an unknown era',()=>{
 const scope='one',world={values:{era_name:'西幻',name:'城堡'}};
 const tables={T_STATIC_WORLDS:{w:world},X_PHONE_DESK:{}};
 assert.deepEqual(phoneIndicator({tables},scope),{device:'crystal',unread:false});
 world.states={era_name:'unknown'};
 assert.equal(phoneIndicator({tables},scope).device,'phone');
 tables.X_PHONE_DESK[stableId([scope,'media','profile'])]={values:{scope,kind:'media',value:{device:'letter'}}};
 assert.equal(phoneIndicator({tables},scope).device,'letter');
 assert.equal(chooseDevice('auto','星际历'),'pad');
 assert.equal(chooseDevice('auto','汉末三国'),'letter');
 assert.equal(chooseDevice('auto','现代都市'),'phone');
});
test('the device sits above the divider, subscribes only on the latest floor and ignores stale receipt completions',async t=>{
 const w=new Window(),d=w.document; t.after(()=>w.happyDOM.abort());
 const dock=d.createElement('div');dock.innerHTML='<div class="tisya-pendant-divider"></div><div class="tisya-pendant-hooks"></div>';
 d.body.append(dock);
 let latest=false,resolve,listener,opened=0,removed=0;
 const pin=bindPhoneCharm(dock,{scope:()=>({key:'x'}),isLatest:()=>latest,
  read:(_,receipt)=>receipt??new Promise(r=>resolve=r),subscribe:l=>{listener=l;return ()=>removed++},open:()=>opened++});
 pin.sync(false);assert.equal(listener,undefined);latest=true;pin.sync(false);
 const button=dock.querySelector('.tisya-phone-desk-pin');assert.equal(button,dock.firstChild);
 assert.equal(dock.querySelector('.tisya-pendant-hooks').childElementCount,0);
 await listener({device:'pad',unread:true});assert.ok(button.querySelector('span'));button.click();assert.equal(opened,1);
 resolve({device:'letter',unread:false});await Promise.resolve();assert.ok(button.querySelector('span'));
 await listener({device:'pad',unread:false});assert.equal(button.querySelector('span'),null);
 latest=false;pin.sync(true);assert.equal(removed,1);assert.ok(!button.isConnected);pin.dispose();
});
test('literal host voice call never interprets slash commands. Marker text is not contact evidence',async()=>{
 const calls=[],c={SlashCommandParser:{commands:{speak:{callback:(...args)=>calls.push(args)}}}};
 const raw='别动 | /echo {{x}}';
 await playTavernVoice(()=>c,'小白',raw);
 assert.deepEqual(calls,[[{voice:'小白'},raw]]);
 await assert.rejects(playTavernVoice(()=>({}),'R',raw),{code:'PHONE_TTS_UNAVAILABLE'});
 const mixed='〔语音｜8秒〕到门口了。\n〔拍一拍〕\n〔表情〕探头\n〔转账｜80 铜〕车费\n晚安';
 assert.deepEqual(smsParts(mixed).map(p=>p.type),['voice','pat','sticker','transfer','text']);
 const turn=readPhoneTurn('<reply><extra><sms>'+mixed+'</sms></extra><archive>【手机联络档案／1】\n2 电话：80</archive></reply>',{recipient:{fields:{name:'阿青'},origins:{}}});
 assert.equal(turn.archive.status,'invalid');
});
test('gallery images stay in the unified phone store, staged originals roll back and preview URLs are released',async()=>{
 const indexedDB=new IDBFactory(),created=[],removed=[];
 const view={indexedDB,Image:class{naturalWidth=3;async decode(){}},
  URL:{createObjectURL:b=>{created.push(b);return 'blob:'+created.length},revokeObjectURL:u=>removed.push(u)}};
 const file=new Blob(['CANARY'],{type:'image/png'});file.name='CANARY.png';
 const service={mediaKeys:['chat','desk/owner'],current(){},async saveMedia(){throw Error('conflict')}};
 const images=phoneImages({view,service}),img=await images.add(file),p=blankMedia();
 p.images.push(img);p.threads[mediaThread('sms','a')]={avatar:img.id,background:{id:img.id,fit:'cover',overlay:45}};
 assert.equal(checkMedia(p),p);
 assert.notEqual(mediaThread('sms','a'),mediaThread('sms','b'));
 await assert.rejects(images.save({profile:p}),/conflict/);
 const db=await openMediaDatabase({indexedDB});
 const count=()=>transact(db,MEDIA_STORES.phoneAssets,'readonly',(s,set)=>{const q=s.count();q.onsuccess=()=>set(q.result)});
 assert.equal(await count(),0);
 service.saveMedia=async()=>{};await images.save({profile:p});
 assert.equal(await count(),1);images.close();
 const reopened=phoneImages({view,service});
 assert.ok((await reopened.url(img.id)).startsWith('blob:'));
 const denied=phoneImages({view,service:{...service,mediaKeys:['other','desk/owner']}});
 assert.equal(await denied.url(img.id),'');
 assert.equal(await denied.url('album:'+stableId(['other'])),'');
 reopened.close();denied.close();db.close();await Promise.resolve();
 assert.equal(created.length,removed.length);
});
test('the local gallery exposes only current, owned photos and rechecks a revoked wallpaper on reopen',async()=>{
 const photos=['mine','other','removed','movie'].map(id=>({source:'file',id,assetId:id,ownerId:id==='other'?'them':'me',
  mime:id==='movie'?'video/mp4':'image/png',deletedAt:id==='removed'?1:null}));
 const life={bindingKey:'bound',state:{media:{photos,ownerId:'me'}}},service={current(){},mediaKeys:['scope','desk/one']};
 const view={indexedDB:new IDBFactory(),URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}}};
 const db=await openMediaDatabase({indexedDB:view.indexedDB});
 await transact(db,MEDIA_STORES.phoneAssets,'readwrite',s=>s.add({id:JSON.stringify(['scope','bound','mine']),blob:new Blob(['image'],{type:'image/png'})}));
 const open=()=>phoneImages({view,service,getLife:async()=>life});
 const first=open();await first.life();
 assert.equal(first.album.size,1);
 const id=[...first.album.keys()][0];assert.equal(await first.url(id),'blob:local');first.close();
 photos[0].deletedAt=2;
 const next=open();assert.equal(await next.url(id),'');assert.equal(next.album.size,0);next.close();db.close();
});
