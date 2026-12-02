import assert from 'node:assert/strict';
import {createHorizonScheduler} from '../dist/horizon-scheduler.mjs';
import {horizonTerrainKey} from '../dist/horizon-revisions.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
const m={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{},floor:{},terrainGenerator:normalizeGeneration({seed:'preview'}),environment:{season:'summer'}},region={origin:{x:4096,y:4096},key:'a',chunks:new Set(['256,256']),cell:(x,y)=>x>=4096&&x<4112&&y>=4096&&y<4112};
const opts={map:m,terrainEpoch:1,localVideo:{lod:'max',terrainMesh:'greedy'}};
const workers=[],scheduler=createHorizonScheduler(()=>{const w={postMessage(m){this.sent=m;},terminate(){this.dead=true;}};workers.push(w);return w;},()=>{},{progressive:true});
let prep=0,result=scheduler.select(opts,region,2048,()=>true,()=>prep++);
assert.equal(result.radius,256);assert.equal(result.terrainKey,horizonTerrainKey(opts,region,256));assert.equal(prep,0);assert.equal(workers[0].sent.radius,512);assert.equal(workers[0].sent.sectorRadius,2048);assert.equal(scheduler.stats().horizonPreviewActive,1);
result=scheduler.select(opts,region,2048,()=>true,()=>prep++);assert.equal(result.radius,256);assert.equal(prep,1);
let displayed=256;
for(const radius of [512,768,1024,1536,2048]){
 const plan={generationVersion:5,packedSectors:[],vegetationSites:[]};assert.equal(workers[0].sent.radius,radius);workers[0].onmessage({data:{id:workers[0].sent.id,plan}});
 result=scheduler.select(opts,region,2048,(_r,_p,_k,stage)=>{assert.equal(stage,radius);return false;});assert.equal(result.radius,displayed);assert.equal(result.plan,null);
 result=scheduler.select(opts,region,2048,(_r,_p,_k,stage)=>{assert.equal(stage,radius);return true;});assert.equal(result.radius,radius);assert.equal(result.plan,plan);displayed=radius;
}
assert.equal(scheduler.stats().horizonPreviewActive,0);assert.equal(scheduler.stats().horizonStageCommits,5);
const region2={...region,origin:{x:8192,y:8192},key:'b'};result=scheduler.select(opts,region2,2048);assert.equal(result.radius,256);assert.equal(workers[0].dead,true);assert.equal(workers[1].sent.radius,512);
scheduler.dispose();const unavailable=createHorizonScheduler(()=>null,()=>{},{progressive:true});assert.equal(unavailable.select(opts,region,2048).terrainKey,horizonTerrainKey(opts,region,2048));unavailable.dispose();
console.log('PASS: large horizon starts with a coherent preview, successive asynchronous publications and exact no-worker fallback.');
