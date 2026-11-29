import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {capture,materialize} from '../dist/history.mjs';
import {partition,assemble,createWorldStorage,equalStorageValue} from '../dist/world-storage.mjs';
import {createWorkerWorldStorage} from '../dist/world-save-client.mjs';
import {createSaveReceiver} from '../dist/snapshot-delta.mjs';
import {SAVE_CODEC} from '../dist/compact-save.mjs';
import {captureWorld} from '../dist/history.mjs';
import {enableSparseHistory} from '../dist/sparse-history.mjs';
import {createForestSaveJournal,forestSaveStamp} from '../dist/forest-save-journal.mjs';
import * as W from '../dist/world.mjs';
const renamed={a:1,b:2};capture(renamed);delete renamed.a;renamed.c=3;assert.deepEqual(capture(renamed),{b:2,c:3});
const world=W.defaultWorld();const m=world.maps[0];W.prepareBlocks(m);
const before=structuredClone(world),s1=capture(world),untouched=s1.maps[0].objects[1];
m.objects[0].x+=1;const s2=capture(world);
assert.equal(s2.maps[0].objects[1],untouched);assert.notEqual(s2.maps[0].objects[0],s1.maps[0].objects[0]);assert.deepEqual(materialize(s1),before);
const restored=materialize(s2);restored.maps[0].objects[1].name='Other';assert.notEqual(untouched.name,'Other');assert.equal(capture(world),s2);
assert.deepEqual(assemble([...partition(world).values()]),world);
const legacy=structuredClone(world);delete legacy.maps[0].blocks;assert.deepEqual(assemble([...partition(legacy).values()]),legacy,'missing block field must not turn legacy terrain into empty voxels');
const db=new IDBFactory(),storage=createWorldStorage(db);assert.equal(await storage.load(),null);
const first=await storage.save(world);assert(first.changed>m.objects.length);
assert.deepEqual(await storage.load(),world);assert.equal((await storage.save(world)).changed,0);
m.objects[0].hp-=2;assert.equal((await storage.save(world)).changed,1,'one HP edit writes one record');
W.setBlock(m,3,3,0,'stone');await storage.save(world);assert.deepEqual(await storage.load(),world);
m.objects.pop();await storage.save(world);assert.deepEqual(await storage.load(),world);
const expected=structuredClone(world),queued=storage.save(world);world.maps[0].objects[0].name='After enqueue';await queued;assert.deepEqual(await storage.load(),expected,'queued saves retain their original snapshot');
await Promise.all([storage.save(world),storage.save({...world,active:world.maps.at(-1).id})]);assert.equal((await storage.load()).active,world.maps.at(-1).id);
const reopened=createWorldStorage(db);assert.deepEqual(await reopened.load(),await storage.load());
// A freshly opened writer must delete persisted records on its first save.
const reload=await reopened.load(),rm=reload.maps[0];
W.setBlock(rm,7,7,0,'stone');await reopened.save(reload);
const writer=createWorldStorage(db),loadedAgain=await writer.load(),lm=loadedAgain.maps[0];
W.setBlock(lm,7,7,0,null);lm.objects.pop();await writer.save(loadedAgain);
const checked=await createWorldStorage(db).load();assert.deepEqual(checked,loadedAgain,'deleted columns and objects stay deleted after reopening');
assert.equal(W.blockAt(checked.maps[0],7,7,0),null);
console.log('PASS: immutable shared history, legacy/voxel roundtrips, real IndexedDB API, sparse writes, deletions, ordered saves and reopening.');

const db2=new IDBFactory(),workerStore=createWorldStorage(db2,{detached:true});
const workerWorld=structuredClone(world);
assert.equal(await workerStore.load(),null);
assert((await workerStore.save(structuredClone(workerWorld))).changed>0);
assert.equal((await workerStore.save(structuredClone(workerWorld))).changed,0,'cloned graphs still produce zero changes');
workerWorld.maps[0].objects[0].name='edited worker name';
assert.equal((await workerStore.save(structuredClone(workerWorld))).changed,1);
assert(equalStorageValue({a:[1,undefined]},{a:[1,undefined]}));assert(!equalStorageValue({a:undefined},{}));assert(!equalStorageValue([1,,3],[1,undefined,3]));
const receive=createSaveReceiver(workerStore),sent=[];
const fake={
 postMessage(message){const m=structuredClone(message);sent.push(m);this.chain=(this.chain||Promise.resolve()).then(async()=>{try{this.onmessage({data:{id:m.id,result:await receive(m)}});}catch(error){this.onmessage({data:{id:m.id,error:String(error)}});}});},
 terminate(){this.dead=true;}
};
const client=createWorkerWorldStorage(db2,{factory:()=>fake});
await client.load();
const original=structuredClone(workerWorld),one=client.save(workerWorld);workerWorld.maps[0].objects[0].name='next';const two=client.save(workerWorld);
await one;await two;assert.deepEqual(await client.load(),workerWorld);assert.notDeepEqual(original,workerWorld);
assert.equal(client.stats().pending,0);
const savedBefore=await client.load(),cm=workerWorld.maps[0];cm.camera.angle=1.25;const cameraCheckpoint=client.saveCamera(cm.id,cm.camera);cm.camera.angle=2.5;await cameraCheckpoint;const cameraSaved=await client.load();assert.deepEqual(cameraSaved,{...savedBefore,maps:savedBefore.maps.map(m=>m.id===cm.id?{...m,camera:{...m.camera,angle:1.25}}:m)},'camera checkpoint touches only the header and captures the call-time camera');
await client.save(workerWorld);assert.deepEqual(await client.load(),workerWorld,'full save follows camera checkpoint');
await assert.rejects(workerStore.saveCamera('missing-map',{angle:0}),/Carte non sauvegardée/);assert.deepEqual(await client.load(),workerWorld,'missing camera patch never resurrects a deleted map');
// Forest-only checkpoint is an exact append plus sparse claims, not a replacement of other map data.
const journal=createForestSaveJournal(),beforeForest=forestSaveStamp(cm),objectsBefore=cm.objects;
const promoted={...W.newObject('tree',4,4,'natural-test'),naturalTreeSite:'4,4'};cm.objects.push(promoted);cm.naturalForest??={};cm.naturalForest['0,0']=['4,4'];cm.buildRevision=(cm.buildRevision||0)+1;cm.forestBuildRevision=(cm.forestBuildRevision||0)+1;cm.forestRevision=(cm.forestRevision||0)+1;
assert(journal.record(cm,beforeForest,objectsBefore,{changed:true,added:1,changedChunks:['0,0']}));
const forestPatch=journal.patch(cm);assert.equal(forestPatch.objects.length,1);const forestExpected=structuredClone(workerWorld);const savedForest=await client.saveForest(cm.id,forestPatch);assert.equal(savedForest.changed,3);assert.deepEqual(await client.load(),forestExpected);
await assert.rejects(workerStore.saveForest(cm.id,forestPatch),/Forêt sauvegardée différente/);assert.deepEqual(await client.load(),forestExpected,'stale patches cannot duplicate trees or overwrite claims');
journal.clear();const claimStamp=forestSaveStamp(cm);cm.naturalForest['0,0']=true;cm.forestRevision++;assert(journal.record(cm,claimStamp,cm.objects,{changed:true,added:0,changedChunks:['0,0']}));assert.equal((await client.saveForest(cm.id,journal.patch(cm))).changed,2);assert.deepEqual(await client.load(),workerWorld);
await client.save(workerWorld);assert.deepEqual(await client.load(),workerWorld,'full save after patch remains exact');
cm.objects=cm.objects.slice();assert.equal(journal.canPatch(cm),false,'array replacement invalidates partial save');
await client.save(workerWorld);const fullCount=client.stats().fullSends;cm.camera.angle+=.125;cm.objects[0].name='delta change';await client.save(workerWorld);assert.equal(sent.at(-1).op,'delta');assert.equal(client.stats().fullSends,fullCount);assert.deepEqual(await workerStore.load(),workerWorld);assert(JSON.stringify(sent.at(-1)).length<JSON.stringify(workerWorld).length,'delta transport sends less than full snapshot');
const packedTree={...W.newObject('tree',8,8,'packed-test'),naturalTreeSite:'8,8',treeGraph:[[0,0,0,.2,-1,'round'],[1.2345,-.2345,3.4567,.091234567890123,0,'broken'],[0,0,-.5,.04,0,'taper','root']]};cm.objects.push(packedTree);await client.save(workerWorld);assert.equal(sent.at(-1).codec,SAVE_CODEC);assert(client.stats().packedGraphs>0);assert.deepEqual(await workerStore.load(),workerWorld);
const baselineFulls=client.stats().fullSends;cm.camera.angle+=.125;await client.saveCamera(cm.id,cm.camera);cm.camera.angle+=.125;await client.save(workerWorld);assert.equal(sent.at(-1).op,'delta','camera checkpoints preserve acknowledged transport baseline');assert.equal(client.stats().fullSends,baselineFulls);assert.deepEqual(await workerStore.load(),workerWorld);
const stamp=forestSaveStamp(cm);const claimJournal=createForestSaveJournal();cm.naturalForest['1,0']=true;cm.forestRevision++;assert(claimJournal.record(cm,stamp,cm.objects,{changed:true,added:0,changedChunks:['1,0']}));await client.saveForest(cm.id,claimJournal.patch(cm));cm.camera.angle+=.25;await client.save(workerWorld);assert.equal(sent.at(-1).op,'delta','forest checkpoints preserve acknowledged transport baseline');assert.deepEqual(await workerStore.load(),workerWorld);
await receive({op:'load'});cm.camera.angle+=.125;await client.save(workerWorld);assert.equal(client.stats().deltaFallbacks,1,'expired worker baseline falls back to exact full save');assert.deepEqual(await workerStore.load(),workerWorld);
const broken=createWorkerWorldStorage(db2,{factory:()=>({postMessage(){},terminate(){this.dead=true}})});
const fallback=createWorkerWorldStorage(db2,{factory:()=>{throw Error('unsupported')}});
assert.deepEqual(await fallback.load(),workerWorld);assert(fallback.stats().fallback);
const errorPromise=broken.save(workerWorld);const errorCheck=assert.rejects(errorPromise,/Storage disposed/);broken.dispose();await errorCheck;
// The same exact terrain journal drives history and compact worker saves.
enableSparseHistory(workerWorld);const journalBefore=captureWorld(workerWorld,true);await client.save(workerWorld);assert(W.setBlock(cm,5,5,0,'stone',.5));assert(W.digGround(cm,5,6,.5));await client.save(workerWorld);assert.equal(sent.at(-1).op,'delta');assert.deepEqual(await workerStore.load(),workerWorld);assert.notDeepEqual(journalBefore,workerWorld);
assert(W.setBlock(cm,5,5,0,null));await client.save(workerWorld);assert.deepEqual(await workerStore.load(),workerWorld,'terrain journal deletions persist');
// A worker crash during a delta must never persist the packed transport format.
const db3=new IDBFactory(),store3=createWorldStorage(db3,{detached:true}),receive3=createSaveReceiver(store3);
const unstable={postMessage(message){const m=structuredClone(message);queueMicrotask(async()=>{if(m.op==='delta'){this.onerror({message:'worker crash',preventDefault(){}});return;}try{this.onmessage({data:{id:m.id,result:await receive3(m)}});}catch(error){this.onmessage({data:{id:m.id,error:String(error)}});}});},terminate(){}};
const recovering=createWorkerWorldStorage(db3,{factory:()=>unstable});await recovering.save(workerWorld);cm.camera.angle+=.5;await recovering.save(workerWorld);assert(recovering.stats().fallback);assert.deepEqual(await createWorldStorage(db3).load(),workerWorld,'fallback must decode binary graphs before persistence');recovering.dispose();
client.dispose();assert(fake.dead);
console.log('PASS: worker snapshot ordering, value-based sparse writes and fallback.');
