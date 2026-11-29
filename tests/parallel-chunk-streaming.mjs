import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {groundChunkDescriptor,indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {buildNaturalChunk} from '../dist/chunk-worker-data.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
class ManualWorker{
 messages=[];postMessage(m){this.messages.push(structuredClone(m))}
 terminate(){this.messages=[];this.dead=true}
}
const horizon=new ManualWorker(),workers=[];
const {r}=fixture(undefined,{horizonWorkerFactory:()=>horizon,chunkWorkerFactory:()=>{const w=new ManualWorker();workers.push(w);return w},chunkWorkerCount:2});
const map=W.newInfiniteMap('multicore-stream','Multicore streaming');W.prepareBlocks(map);
const {x,y}=W.mapSpawn(map);
map.terrainGenerator=normalizeGeneration({version:5,seed:'parallel-stream',vegetation:0,originX:x,originY:y});
map.camera.mode='fly';map.camera.fly={x:x+8,y:W.groundAt(map,x,y)+20,z:y+8};
let wakes=0;
const opts={map,mode:'mj',selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],onAssetReady:()=>wakes++,localVideo:{horizon:'16',lod:'1',shadowDistance:'near'}};
try{
 r.render(opts);assert.equal(workers.length,0,'lazy worker creation');
 const initial=r.debug().renderRegion,old=new Map(r.debug().nearSurfaces);
 map.camera.fly.x+=16;
 for(let i=0;i<6&&!r.stats().chunkWorkerSubmitted;i++)r.render(opts);
 assert.equal(workers.length,2);assert.equal(r.stats().chunkWorkerPeak,2);
 assert.equal(r.debug().renderRegion,initial,'keep the old window during background work');
 const request=horizon.messages.shift(),region={origin:request.region.origin,chunks:new Set(request.region.chunks)};
 region.cell=(a,b)=>region.chunks.has(Math.floor(a/16)+','+Math.floor(b/16));
 const plan=horizonPlan(request.map,region,request.radius,indexGroundEdits(request.map),request.quality);
 horizon.onmessage({data:{id:request.id,plan}});
 for(let i=0;i<240&&r.debug().renderRegion===initial;i++){
  for(const w of workers)if(w.messages.length){
   const msg=w.messages.shift(),result=buildNaturalChunk(msg.payload);
   w.onmessage({data:structuredClone({serial:msg.serial,result},{transfer:result.samples?[result.samples.buffer]:[]})});
  }
  const before=r.stats().chunkWorkerApplied;r.render(opts);assert(r.stats().chunkWorkerApplied-before<=1);
 }
 assert.notEqual(r.debug().renderRegion,initial,'prepared chunks published');
 assert(r.stats().chunkWorkerApplied>0);assert.equal(r.stats().chunkWorkerFailures,0);assert(wakes>0);
 const edits=indexGroundEdits(map);
 for(const id of r.debug().renderRegion.chunks){const [cx,cy]=id.split(',').map(Number);assert.deepEqual(r.debug().terrainChunks.get(id),groundChunkDescriptor(map,cx,cy,edits))}
 assert([...old].some(([k,v])=>r.debug().nearSurfaces.get(k)===v),'unchanged GPU sectors preserved');
}finally{r.dispose()}
assert(workers.every(w=>w.dead));
console.log('PASS: renderer requests several concurrent chunks, consumes one result per preparation step, retains the previous window and publishes exact V5 terrain.');
