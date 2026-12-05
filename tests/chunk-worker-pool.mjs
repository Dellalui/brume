import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {normalizeGeneration,naturalTerrainAt,sampleGeneratedTerrain} from '../dist/terrain-generator.mjs';
import {groundChunkDescriptor,indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {buildNaturalChunk,chunkWorkerPayload,installNaturalChunk,naturalEarthColumns} from '../dist/chunk-worker-data.mjs';
import {groundAt} from '../dist/blocks.mjs';
import {activeCell} from '../dist/chunk-index.mjs';
import {createChunkWorkerPool,chunkWorkerCount,createChunkWorkMetrics} from '../dist/chunk-worker-pool.mjs';
const x=131072,y=131072,id=x/16+','+y/16;
const map={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{[x+','+y]:-4,[(x-1)+','+y]:-3,'42,42':0},floor:{[(x+1)+','+y]:'#884422'},environment:{season:'winter'},terrainGenerator:normalizeGeneration({seed:'parallel-v5',version:5,originX:x,originY:y})};
const edits=indexGroundEdits(map),payload=chunkWorkerPayload(map,id,edits);
assert(!Object.hasOwn(payload.map.ground,'42,42'));
assert.equal(payload.map.ground[(x-1)+','+y],-3);
const result=buildNaturalChunk(structuredClone(payload));
assert.deepEqual(result.entry,groundChunkDescriptor(map,x/16,y/16,edits));
assert.deepEqual(result.earth,naturalEarthColumns(map,id));
const referenceWalls=[];
for(const [k,low]of result.earth){
 const [x,y]=k.split(',').map(Number);
 for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]])if(activeCell(map,x+dx,y+dy)){
  const high=groundAt(map,x+dx,y+dy);
  if(high>low)referenceWalls.push({x:x+.5+dx*.5,y:y+.5+dy*.5,z:(low+high)/2,h:high-low,dx,dy});
 }
}
assert.deepEqual(result.earthWalls,referenceWalls,'worker wall descriptors exactly match live ground including halo edits');
const fresh={...map,terrainGenerator:{...map.terrainGenerator}};
installNaturalChunk(fresh,result);
for(let j=-1;j<17;j++)for(let i=-1;i<17;i++)assert.deepEqual(naturalTerrainAt(fresh,x+i,y+j),sampleGeneratedTerrain(map.terrainGenerator,x+i,y+j));
const limited={...map,worldType:'limited',chunks:[id],width:x+9,height:y+10};
const edge=buildNaturalChunk(chunkWorkerPayload(limited,id,indexGroundEdits(limited)));
assert.equal(edge.entry.cells,90);
assert.deepEqual(edge.earth,naturalEarthColumns(limited,id));
assert.equal(buildNaturalChunk(chunkWorkerPayload(limited,(x/16-1)+','+y/16,indexGroundEdits(limited))).entry,null);
assert.deepEqual([1,2,3,4,8,32].map(chunkWorkerCount),[0,0,1,2,4,4]);
class ManualWorker{
 messages=[];postMessage(m){this.messages.push(structuredClone(m))}
 complete(){const m=this.messages.shift(),r=buildNaturalChunk(m.payload);this.onmessage({data:structuredClone({serial:m.serial,result:r},{transfer:r.samples?[r.samples.buffer]:[]})})}
 terminate(){this.dead=true;this.messages=[]}
}
const workers=[],pool=createChunkWorkerPool(()=>{const w=new ManualWorker();workers.push(w);return w},{count:2});
const ids=Array.from({length:9},(_,i)=>(x/16+i)+','+y/16),job={map,edits,ids},seen=[];
const apply=r=>seen.push(r.id);
assert.equal(pool.advance(job,apply),'pending');assert.equal(pool.stats().chunkWorkerBusy,2);
workers[1].complete();workers[0].complete();assert.equal(seen.length,0);
pool.advance(job,apply);assert.deepEqual(seen,[ids[1]]);assert.equal(pool.stats().chunkWorkerBusy,2);
for(let i=0;i<25;i++){
 for(const w of workers)if(w.messages.length)w.complete();
 const before=seen.length,status=pool.advance(job,apply);assert(seen.length-before<=1);assert(pool.stats().chunkWorkerReady+pool.stats().chunkWorkerBusy<=4);
 if(status==='done')break;
}
assert.equal(seen.length,ids.length);assert.equal(new Set(seen).size,ids.length);
const stale={map,edits,ids:[ids[0]]},next={map,edits,ids:[ids[1]]};
pool.advance(stale,apply);pool.cancel();pool.advance(next,apply);
for(const w of workers)if(w.messages.length)w.complete();
const before=seen.length;pool.advance(next,apply);
assert.deepEqual(seen.slice(before),[ids[1]]);assert(pool.stats().chunkWorkerDiscarded>=1);
pool.advance({map,edits,ids:[id]},apply);workers[0].onerror();
assert.equal(pool.advance(job,apply),'unavailable');assert(workers.every(w=>w.dead));
pool.dispose();
// Real independent worker threads exercise the exact browser module entry
// and its transferable buffers; no artificial result is substituted.
const threads=[];
function native(){
 const thread=new Worker(new URL('../test-support/chunk-worker-node.mjs',import.meta.url),{type:'module'});
 const adapter={postMessage(m){thread.postMessage(m)},terminate(){return thread.terminate()}};
 thread.on('message',data=>adapter.onmessage?.({data}));thread.on('error',error=>adapter.onerror?.(error));threads.push(thread);return adapter;
}
const metrics=createChunkWorkMetrics(),real=createChunkWorkerPool(native,{count:2,workMetrics:metrics}),realSeen=[];
try{
 const job={map,edits,ids:ids.slice(0,4)};
 assert.equal(real.advance(job,r=>realSeen.push(r)),'pending');assert.equal(real.stats().chunkWorkerBusy,2);
 const deadline=Date.now()+15000;
 while(real.advance(job,r=>realSeen.push(r))!=='done'){
  assert(Date.now()<deadline,'worker execution timed out');await new Promise(r=>setTimeout(r,5));
 }
 assert.equal(realSeen.length,4);assert.equal(real.stats().chunkWorkerPeak,2);
 const measured=metrics.stats();assert.equal(measured.chunkWorkSubmitted,4);assert.equal(measured.chunkWorkCompleted,4);assert.equal(measured.chunkWorkLocalMeasured,4);assert(measured.chunkWorkLocalMs>=0);assert(measured.chunkWorkLatencyMs>=0);
 for(const r of realSeen){const expected=buildNaturalChunk(chunkWorkerPayload(map,r.id,edits));assert.deepEqual(r,expected)}
}finally{real.dispose();await Promise.all(threads.map(t=>t.terminate()))}
console.log('PASS: parallel workers, exact terrain and halo transfer, bounded publication, stale cancellation, failure fallback and native thread execution.');

const hybridWorkers=[],hybrid=createChunkWorkerPool(()=>{const w=new ManualWorker();hybridWorkers.push(w);return w},{count:4,remote:{token:'test',baseURL:'http://localhost'}});
hybrid.advance({map,edits,ids:ids.slice(0,4)},()=>{});
assert.deepEqual(hybridWorkers.map(w=>!!w.messages[0].remote),[false,false,true,true],'keep nearest work local and never serialize all work on server');
assert.equal(hybrid.stats().chunkLocalJobs,2);assert.equal(hybrid.stats().chunkRemoteJobs,2);hybrid.dispose();
console.log('PASS: hybrid chunk worker pool preserves local capacity and uses remote cache in parallel.');

// Role changes preserve already submitted work and reclaim idle slots.
const elasticWorkers=[],elastic=createChunkWorkerPool(()=>{const w=new ManualWorker();elasticWorkers.push(w);return w},{count:1});
const elasticJob={map,edits,ids:ids.slice(0,6)},elasticSeen=[];
const accept=r=>elasticSeen.push(r.id);
elastic.advance(elasticJob,accept);assert.equal(elastic.stats().chunkWorkers,1);
elastic.setLimit(4);elastic.advance(elasticJob,accept);assert.equal(elastic.stats().chunkWorkerBusy,4);assert.equal(elastic.stats().chunkWorkerLimit,4);
elastic.setLimit(1);assert.equal(elastic.stats().chunkWorkerLimit,1);assert.equal(elastic.stats().chunkWorkerBusy,4,'never terminate in-flight current results');
for(const w of elasticWorkers)if(w.messages.length)w.complete();
assert.equal(elastic.stats().chunkWorkers,1);assert.equal(elastic.stats().chunkWorkerReady,4);
for(let i=0;i<30;i++){const status=elastic.advance(elasticJob,accept);for(const w of elasticWorkers)if(w.messages.length)w.complete();if(status==='done')break;}
assert.deepEqual(elasticSeen,elasticJob.ids);assert.equal(new Set(elasticSeen).size,6);elastic.dispose();
console.log('PASS: role-dependent worker budget grows lazily and retires only idle slots, preserving all chunk results.');

// Grouped halo traversal must preserve every Float64 value and descriptor,
// including sparse edits, clipped maps and negative-coordinate halo samples.
for(const m of [map,limited,{...map,environment:{season:'summer'}},{...map,terrainGenerator:normalizeGeneration({...map.terrainGenerator,seed:'flow-other'})}]){
 for(const k of [id,'0,0',(x/16+1)+','+y/16]){
  const input=chunkWorkerPayload(m,k,indexGroundEdits(m)),old={},next={};
  const a=buildNaturalChunk(structuredClone(input),null,{work:old}),b=buildNaturalChunk(structuredClone(input),null,{flow:true,work:next});
  assert.deepEqual(b,a);
  if(a.entry){assert.equal(old.sampleChunkLookups,324);assert.equal(next.sampleChunkLookups,9);assert.equal(next.sampleCells,324);}
 }
}
const flowMetrics=createChunkWorkMetrics(),flowPool=createChunkWorkerPool(native,{count:2,workMetrics:flowMetrics,flow:true}),flowSeen=[];
try{const job={map,edits,ids:ids.slice(0,4)},deadline=Date.now()+15000;while(flowPool.advance(job,r=>flowSeen.push(r))!=='done'){assert(Date.now()<deadline);await new Promise(r=>setTimeout(r,5));}assert.equal(flowSeen.length,4);assert.equal(flowMetrics.stats().chunkWorkSampleCells,1296);assert.equal(flowMetrics.stats().chunkWorkSampleChunkLookups,36);for(const r of flowSeen)assert.deepEqual(r,buildNaturalChunk(chunkWorkerPayload(map,r.id,edits)));}finally{flowPool.dispose();await Promise.all(threads.map(t=>t.terminate()));}
console.log('PASS: grouped halo exact parity and native worker instrumentation, 324 to 9 sample cache lookups per unseeded result.');
