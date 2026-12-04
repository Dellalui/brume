import assert from 'node:assert/strict';
import {createHorizonScheduler} from '../dist/horizon-scheduler.mjs';
import {horizonTerrainKey} from '../dist/horizon-revisions.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
const map={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{},floor:{},terrainGenerator:normalizeGeneration({seed:'foreground-v31'}),environment:{season:'summer'}};
const at=x=>({origin:{x,y:4096},key:String(x),chunks:new Set([Math.floor(x/16)+',256']),cell:(px,py)=>Math.abs(px-x)<48&&Math.abs(py-4096)<48});
const a=at(4096),b=at(4112),c=at(8192),d=at(12288),opts={map,terrainEpoch:1,localVideo:{lod:'max',terrainMesh:'greedy'}};
const workers=[],scheduler=createHorizonScheduler(()=>{const w={postMessage(q){this.sent=q},terminate(){this.dead=true}};workers.push(w);return w},()=>{},{progressive:true,asyncForeground:true});
let prep=0,allow=false;
const select=(r=a)=>scheduler.select(opts,r,1024,()=>allow,()=>{prep++});
const plan={generationVersion:5,packedSectors:[],vegetationSites:[]};
function reply(w){const q=w.sent;w.onmessage({data:{id:q.id,snapshotId:q.snapshotId,plan}})}
let result=select();assert(result.waitingForeground);assert(result.waitingInitial);assert.equal(result.terrainKey,null);assert.equal(result.plan,null);assert.equal(workers[0].sent.radius,256);assert.equal(workers[0].sent.sectorRadius,1024);
result=select(b);assert(result.waitingForeground);assert.equal(workers.length,1);assert.equal(workers[0].sent.region.origin.x,a.origin.x);assert.equal(prep,1);
reply(workers[0]);assert(select(b).waitingForeground,'no publication before cooperative preparation is ready');
allow=true;result=select(b);assert.equal(result.plan,plan);assert(!result.waitingForeground);assert.equal(result.region,a);assert.equal(result.radius,256);assert.equal(result.terrainKey,horizonTerrainKey(opts,a,256));assert.equal(scheduler.stats().horizonForegroundInitialCommits,1);
allow=false;result=select(c);assert(result.waitingForeground);assert(workers[0].dead);assert.equal(workers[1].sent.region.origin.x,c.origin.x);
result=select(d);assert(result.waitingForeground);assert(workers[1].dead);assert.equal(workers[2].sent.region.origin.x,d.origin.x);reply(workers[1]);assert(select(d).waitingForeground);
reply(workers[2]);assert(select(d).waitingForeground);allow=true;result=select(d);assert.equal(result.plan,plan);assert.equal(result.region,d);assert.equal(result.radius,256);assert.equal(scheduler.stats().horizonForegroundJumps,2);assert.equal(scheduler.stats().horizonWorkerFallbacks,0);
const e=at(16384);allow=false;select(e);const w=workers.at(-1),old=w.sent.id;opts.terrainEpoch++;map.ground[e.origin.x+','+(e.origin.y+64)]=-3;reply(w);assert(select(e).waitingForeground);assert.notEqual(w.sent.id,old);assert.equal(w.sent.map.ground[e.origin.x+','+(e.origin.y+64)],-3);reply(w);allow=true;assert.equal(select(e).plan,plan);
scheduler.dispose();
const noWorker=createHorizonScheduler(()=>null,()=>{},{progressive:true,asyncForeground:true});result=noWorker.select(opts,a,1024);assert(!result.waitingForeground);assert.equal(result.terrainKey,horizonTerrainKey(opts,a,1024));noWorker.dispose();
console.log('PASS: async foreground exact first horizon, continuous motion, jump cancellation, revision safety and workerless fallback.');

// Continuous flight must prioritize a same-radius detailed recenter over
// an obsolete expansion. It must never decrease the already published radius.
const movingWorkers=[],obsolete=[];
const moving=createHorizonScheduler(()=>{const w={postMessage(q){this.sent=q},terminate(){this.dead=true}};movingWorkers.push(w);return w},()=>{},{progressive:true,asyncForeground:true,onObsolete:reason=>obsolete.push(reason)});
const r1=at(4128),r2=at(4160),r3=at(4192),r4=at(4224);
assert(moving.select(opts,a,1024).waitingForeground);reply(movingWorkers[0]);
assert.equal(moving.select(opts,a,1024).radius,256);assert.equal(movingWorkers[0].sent.radius,512);
const expansionWorker=movingWorkers[0];moving.select(opts,r1,1024);const recenter=moving.select(opts,r2,1024);
assert(expansionWorker.dead);assert.equal(recenter.radius,256);assert.equal(movingWorkers[1].sent.radius,256);assert.equal(movingWorkers[1].sent.region.origin.x,r2.origin.x);assert.deepEqual(obsolete,['bootstrap','movement']);
// A recenter is never preempted by successive ordinary moves; it can finish.
moving.select(opts,r3,1024);moving.select(opts,r4,1024);assert(!movingWorkers[1].dead);assert.equal(movingWorkers.length,2);
reply(expansionWorker);assert.equal(moving.select(opts,r4,1024).region,a);
reply(movingWorkers[1]);const published=moving.select(opts,r4,1024);assert.equal(published.region,r2);assert.equal(published.radius,256);assert.equal(published.plan,plan);assert.equal(moving.stats().horizonMovementPreemptions,1);assert(moving.stats().horizonMovementRecenters>=1);
moving.dispose();console.log('PASS: outdated expansion yields to exact same-radius recenter without cancelling successive movement.');

// Medium (512) now starts with the same bounded first stage as high (1024).
const mediumWorkers=[],medium=createHorizonScheduler(()=>{const w={postMessage(q){this.sent=q},terminate(){}};mediumWorkers.push(w);return w},()=>{},{progressive:true,asyncForeground:true});
assert(medium.select(opts,a,512).waitingForeground);assert.equal(mediumWorkers[0].sent.radius,256);assert.equal(mediumWorkers[0].sent.sectorRadius,512);reply(mediumWorkers[0]);const firstMedium=medium.select(opts,a,512);assert.equal(firstMedium.radius,256);assert.equal(mediumWorkers[0].sent.radius,512);medium.dispose();
