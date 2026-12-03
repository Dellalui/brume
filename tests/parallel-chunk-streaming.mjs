import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {createRenderRegion} from '../dist/render-region.mjs';
import {treeTypeConfig,treeVariant} from '../dist/tree-types.mjs';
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
 map.camera.fly.x+=48;
 const futureCam=new T.PerspectiveCamera();futureCam.position.set(map.camera.fly.x,map.camera.fly.y,map.camera.fly.z);
 const future=createRenderRegion(futureCam,map),config=treeTypeConfig({key:'oak'}),v=treeVariant(config,0),e=v.extent;
 let entering=null;
 for(const id of future.chunks){const [cx,cy]=id.split(',').map(Number),px=cx*16+8,py=cy*16+8,o={...W.newObject('tree',px-e.w/2,py-e.d/2,'incoming-natural'),...e,x:px-e.w/2,y:py-e.d/2,treeGraph:v.graph,treeConfig:config,treeVariantSeed:v.seed,naturalTreeSite:px+','+py};
  if(!initial.object(o)&&future.object(o)){entering=o;break;}
 }
 assert(entering,'test region has an incoming natural tree');
 map.objects.push(entering);map.buildRevision=(map.buildRevision||0)+1;map.forestBuildRevision=(map.forestBuildRevision||0)+1;
 const coldBefore=r.stats().forestModelsCold,nearFallbacks=r.stats().nearVegetationPlanFallbacks;
 for(let i=0;i<6&&!r.stats().chunkWorkerSubmitted;i++)r.render(opts);
 assert.equal(workers.length,2);assert.equal(r.stats().chunkWorkerPeak,2);
 assert(r.stats().streamGroundIndexReuses>0,'camera movement reuses the already committed sparse ground index');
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
  const before=r.stats().chunkWorkerApplied,prepared=r.stats().forestModelsPrepared;r.render(opts);assert(r.stats().chunkWorkerApplied-before<=1);assert(r.stats().forestModelsPrepared-prepared<=1);
 }
 assert.notEqual(r.debug().renderRegion,initial,'prepared chunks published');
 assert.equal(r.stats().nearVegetationPlanCommits,1,'incoming near plan consumed rather than synchronously rebuilt');assert.equal(r.stats().nearVegetationPlanFallbacks,nearFallbacks);assert(r.stats().nearVegetationPlanSlices>0);
 assert.equal(r.stats().forestModelsPrepared,1);assert.equal(r.stats().forestModelsReused,1);assert.equal(r.stats().forestModelsCold,coldBefore,'incoming tree is not built during region publication');
 assert(r.debug().cache.has(entering.id));
 assert(r.stats().horizonProxyPlanSlices>0,'incoming proxy plan was prepared cooperatively');assert.equal(r.stats().horizonProxyPlanCommits,1,'complete proxy plan consumed at publication');
 assert(r.stats().earthMeshesPrepared>=r.stats().earthMeshesReused,'only matching prepared earth meshes may publish');
 assert(r.stats().chunkWorkerApplied>0);assert.equal(r.stats().chunkWorkerFailures,0);assert(wakes>0);
 const edits=indexGroundEdits(map);
 for(const id of r.debug().renderRegion.chunks){const [cx,cy]=id.split(',').map(Number);assert.deepEqual(r.debug().terrainChunks.get(id),groundChunkDescriptor(map,cx,cy,edits))}
 assert([...old].some(([k,v])=>r.debug().nearSurfaces.get(k)===v),'unchanged GPU sectors preserved');
}finally{r.dispose()}
assert(workers.every(w=>w.dead));
console.log('PASS: renderer requests several concurrent chunks, consumes one result per preparation step, retains the previous window and publishes exact V5 terrain.');
