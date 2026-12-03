import assert from 'node:assert/strict';
import {createWorkerWorldStorage} from '../dist/world-save-client.mjs';
import {createSaveReceiver} from '../dist/snapshot-delta.mjs';
import {enableSparseHistory,markSparseKey} from '../dist/sparse-history.mjs';
const world=enableSparseHistory({maps:[{id:'m',objects:[],ground:{},blocks:{},blockHeights:{},camera:{x:1}}]});
const m=world.maps[0];for(let i=0;i<20000;i++)m.ground[(i%200)+','+Math.floor(i/200)]=-1;
let release;const gate=new Promise(resolve=>release=resolve),saved=[],checkpoints=[];let stored,first=true;
const receive=createSaveReceiver({
 async save(w){if(first){first=false;await gate;}stored=structuredClone(w);saved.push(stored);return {changed:1};},
 async saveCamera(id,camera){checkpoints.push(['camera',id,structuredClone(camera)]);return {changed:1};},
 async saveForest(id,patch){checkpoints.push(['forest',id,structuredClone(patch)]);return {changed:1};},
 async load(){return stored;}
});
const seen=[];const worker={postMessage(message){const copy=structuredClone(message);seen.push(copy);this.chain=(this.chain||Promise.resolve()).then(async()=>{try{this.onmessage({data:{id:copy.id,result:await receive(copy)}});}catch(error){this.onmessage({data:{id:copy.id,error:String(error)}});}});},terminate(){}};
const client=createWorkerWorldStorage(null,{factory:()=>worker});
const expected=[structuredClone(world)],a=client.save(world);
const camera={x:7},c=client.saveCamera('m',camera);camera.x=99;
m.ground['3,3']=-4;markSparseKey(m.ground,'3,3');expected.push(structuredClone(world));const b=client.save(world);
const patch={added:['t']},f=client.saveForest('m',patch);patch.added.push('unexpected');
delete m.ground['4,4'];markSparseKey(m.ground,'4,4');expected.push(structuredClone(world));const next=client.save(world);
assert.equal(seen.length,1,'no redundant campaign clone while the first save is in flight');
assert.equal(client.stats().queueDepth,4);assert.equal(client.stats().queuedFullSaves,2);
m.ground['5,5']=-9;markSparseKey(m.ground,'5,5');
release();await Promise.all([a,c,b,f,next]);
assert.deepEqual(seen.map(x=>x.op),['save','camera','delta','forest','delta']);
assert.equal(seen[2].baseId,seen[0].id);assert.equal(seen[4].baseId,seen[2].id);
assert.deepEqual(saved,expected,'every requested world persists in order with no later mutation');
assert.deepEqual(checkpoints,[['camera','m',{x:7}],['forest','m',{added:['t']}]]);
assert.equal(client.stats().fullSends,1);assert.equal(client.stats().deltaSends,2);
const l=client.load(),afterLoad=client.save(world);await Promise.all([l,afterLoad]);
assert.deepEqual(seen.slice(-2).map(x=>x.op),['load','save'],'load invalidates the acknowledged delta baseline');
assert.deepEqual(stored,world);
await receive({op:'load'});
m.ground['6,6']=-8;markSparseKey(m.ground,'6,6');
const retry=client.save(world);m.ground['7,7']=-7;markSparseKey(m.ground,'7,7');const following=client.save(world);
await Promise.all([retry,following]);
assert.deepEqual(seen.slice(-3).map(x=>x.op),['delta','save','delta'],'expired baseline recovers before the next queued write');
assert.equal(client.stats().deltaFallbacks,1);assert.deepEqual(stored,world);
client.dispose();
// A fatal worker error rejects both the in-flight write and the entire
// accepted queue. Never replay pending server edits to a different store.
let fallbackCalls=0;const broken={postMessage(){},terminate(){}};
const failing=createWorkerWorldStorage(null,{factory:()=>broken,fallbackFactory:()=>{fallbackCalls++;return {save:async()=>({})}}});
const waiting=[failing.save(world),failing.save(world),failing.saveCamera('m',{x:2})];
const checks=waiting.map(p=>assert.rejects(p,/Storage worker failed/));
broken.onerror({preventDefault(){}});await Promise.all(checks);
assert.equal(fallbackCalls,0);assert.equal(failing.stats().queueDepth,0);
failing.dispose();
// A remote writer must not retry a delta after an ambiguous crash.
let remoteFallbacks=0;const remoteWorker={postMessage(q){if(q.op==='delta')queueMicrotask(()=>this.onerror({message:'remote crash',preventDefault(){}}));else queueMicrotask(()=>this.onmessage({data:{id:q.id,result:{changed:1}}}));},terminate(){}};
const remote=createWorkerWorldStorage(null,{factory:()=>remoteWorker,recoverLocalDelta:false,fallbackFactory:()=>{remoteFallbacks++;return {save:async()=>({})}}});
await remote.save(world);m.camera.x=5;await assert.rejects(remote.save(world),/remote crash/);assert.equal(remoteFallbacks,0);remote.dispose();
console.log('PASS: ordered immutable save queue, delta reuse across busy saves and checkpoints, load barrier, exact retry, fatal failure isolation and no ambiguous remote replay.');
