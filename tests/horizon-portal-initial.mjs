import assert from 'node:assert/strict';
import {createHorizonScheduler} from '../dist/horizon-scheduler.mjs';
import {horizonTerrainKey} from '../dist/horizon-revisions.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
const m={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{},floor:{},terrainGenerator:normalizeGeneration({seed:'portal-initial'}),environment:{season:'summer'}};
const at=x=>({origin:{x,y:4096},key:String(x),chunks:new Set([Math.floor(x/16)+',256']),cell:(px,py)=>px>=x&&px<x+16&&py>=4096&&py<4112});
const opts={map:m,terrainEpoch:1,portalPreview:true,localVideo:{lod:'max',terrainMesh:'greedy'}};
const workers=[],scheduler=createHorizonScheduler(()=>{const w={postMessage(q){this.sent=q;},terminate(){this.dead=true;}};workers.push(w);return w;},()=>{},{progressive:true});
let region=at(4096),prepares=0;
const plan={generationVersion:5,packedSectors:[],vegetationSites:[]};
function reply(w){const q=w.sent;w.onmessage({data:{id:q.id,snapshotId:q.snapshotId,plan}});}
let result=scheduler.select(opts,region,128,()=>false,()=>prepares++);
assert(result.waitingInitial);assert.equal(result.plan,null);assert.equal(result.terrainKey,null);assert.equal(workers[0].sent.radius,128);
result=scheduler.select(opts,region,128,()=>false,()=>prepares++);assert(result.waitingInitial);assert.equal(prepares,1);
reply(workers[0]);result=scheduler.select(opts,region,128,()=>false);assert(result.waitingInitial,'ready worker result alone does not publish an incomplete scene');
result=scheduler.select(opts,region,128,()=>true);assert(!result.waitingInitial);assert.equal(result.plan,plan);assert.equal(result.terrainKey,horizonTerrainKey(opts,region,128));assert.equal(scheduler.stats().horizonPortalInitialCommits,1);
result=scheduler.select(opts,region,128);assert.equal(result.plan,null);assert(!result.waitingInitial);
scheduler.dispose();
// New destination while the first one is pending must discard the old
// result. A normal foreground call cannot consume a hidden initial state.
region=at(4096);result=scheduler.select(opts,region,128);assert(result.waitingInitial);
const stale=workers.at(-1),other=at(8192);
result=scheduler.select(opts,other,128);assert(stale.dead);assert(result.waitingInitial);assert.equal(workers.at(-1).sent.region.origin.x,8192);
reply(stale);assert(scheduler.select(opts,other,128).waitingInitial);
reply(workers.at(-1));assert.equal(scheduler.select(opts,other,128).plan,plan);
scheduler.dispose();
result=scheduler.select(opts,region,128);assert(result.waitingInitial);
const background=workers.at(-1);result=scheduler.select({...opts,portalPreview:false},region,128);
assert(background.dead);assert(!result.waitingInitial);assert.equal(result.terrainKey,horizonTerrainKey(opts,region,128));
scheduler.dispose();
const unavailable=createHorizonScheduler(()=>null,()=>{},{progressive:true});
assert(!unavailable.select(opts,region,128).waitingInitial,'unsupported workers retain the exact synchronous fallback');
unavailable.dispose();
console.log('PASS: asynchronous first portal horizon, staged publication, stale destination cancellation, foreground isolation and exact fallback.');
