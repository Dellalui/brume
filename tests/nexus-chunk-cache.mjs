import assert from 'node:assert/strict';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {chunkWorkerPayload,buildNaturalChunk} from '../dist/chunk-worker-data.mjs';
import {createChunkWorkerPool} from '../dist/chunk-worker-pool.mjs';
import {createNexusChunkCache,nexusChunkKey} from '../dist/nexus-chunk-cache.mjs';

const map={width:262144,height:262144,worldType:'infinite',chunks:[],ground:{},floor:{},environment:{season:'winter'},terrainGenerator:normalizeGeneration({seed:'nexus-reference',version:5,originX:131072,originY:131072})};
const id='8192,8192',ids=[id,'8193,8192','8192,8193','8193,8193'],payload=(m=map,k=id)=>chunkWorkerPayload(m,k,indexGroundEdits(m));
const original=payload(),key=nexusChunkKey(original),expected=buildNaturalChunk(structuredClone(original));
const cache=createNexusChunkCache({maxBytes:32*1024*1024,maxEntries:512});
assert.equal(cache.lookup(original).result,null);
assert(cache.store(key,expected));
assert.deepEqual(cache.lookup(original).result,expected);
assert.equal(nexusChunkKey(payload({...map,ground:{'10,10':-3}})),key,'far edit cannot invalidate this exact halo');
for(const altered of [
 {...map,ground:{'131071,131072':-3}},
 {...map,floor:{'131072,131072':'#884422'}},
 {...map,environment:{season:'summer'}},
 {...map,terrainGenerator:normalizeGeneration({...map.terrainGenerator,seed:'another'})},
 {...map,width:131073},
 {...map,worldType:'limited',chunks:[id]}
])assert.notEqual(nexusChunkKey(payload(altered)),key);
assert.equal(nexusChunkKey({n:NaN}),null);assert.equal(nexusChunkKey({n:-0}),null);
const privateCopy=cache.lookup(original).result;
if(privateCopy.samples)privateCopy.samples[0]=123456789;
privateCopy.earth.push(['bad',1]);assert.deepEqual(cache.lookup(original).result,expected,'consumers never share mutable results');
const bounded=createNexusChunkCache({maxEntries:1,maxBytes:1024*1024});
assert(bounded.store(key,expected));const other=payload(map,ids[1]),otherKey=nexusChunkKey(other);
assert(bounded.store(otherKey,buildNaturalChunk(structuredClone(other))));
assert.equal(bounded.lookup(original).result,null);assert.equal(bounded.stats().nexusEvictions,1);
bounded.clear();assert.equal(bounded.stats().nexusCacheEstimatedBytes,0);
const tiny=createNexusChunkCache({maxBytes:1});assert(!tiny.store(key,expected));assert.equal(tiny.stats().nexusRejected,1);

class ManualWorker{
 messages=[];postMessage(m){this.messages.push(structuredClone(m))}
 complete(){const m=this.messages.shift(),result=buildNaturalChunk(m.payload);this.onmessage({data:structuredClone({serial:m.serial,result},{transfer:result.samples?[result.samples.buffer]:[]})})}
 terminate(){this.messages=[];}
}
function setup(shared=null){
 const workers=[],pool=createChunkWorkerPool(()=>{const w=new ManualWorker();workers.push(w);return w},{count:2,nexus:shared});
 return {workers,pool};
}
function run(h,m,list){
 const results=[],job={map:m,ids:list,edits:indexGroundEdits(m)};
 for(let i=0;i<100;i++){
  const before=results.length,status=h.pool.advance(job,r=>results.push(r));
  assert(results.length-before<=1,'cached results obey publication budget');
  assert(h.pool.stats().chunkWorkerReady+h.pool.stats().chunkWorkerBusy<=4);
  if(status==='done')return results.sort((a,b)=>a.id.localeCompare(b.id));
  for(const w of h.workers)if(w.messages.length)w.complete();
 }
 assert.fail('chunk pool did not settle');
}
const shared=createNexusChunkCache(),baseline=setup(),primary=setup(shared),portal=setup(shared);
const at=performance.now(),control=run(baseline,map,ids);run(baseline,map,ids);const controlMs=performance.now()-at;
const start=performance.now();assert.deepEqual(run(primary,map,ids),control);assert.deepEqual(run(portal,map,ids),control);const nexusMs=performance.now()-start;
assert.equal(baseline.pool.stats().chunkWorkerSubmitted,8);
assert.equal(primary.pool.stats().chunkWorkerSubmitted,4);
assert.equal(portal.pool.stats().chunkWorkerSubmitted,0);
assert.equal(shared.stats().nexusHits,4);
assert.equal(shared.stats().nexusSavedBuilds,4);
const modified={...map,ground:{'131072,131072':-5}};
assert.deepEqual(run(portal,modified,[id]),run(baseline,modified,[id]));
assert.equal(portal.pool.stats().chunkWorkerSubmitted,1,'local edit forces new worker result');
const canceled=setup(shared),unseen='8199,8199';
canceled.pool.advance({map,ids:[unseen],edits:indexGroundEdits(map)},()=>assert.fail('premature install'));
canceled.pool.cancel();for(const w of canceled.workers)if(w.messages.length)w.complete();
assert.equal(canceled.pool.stats().chunkWorkerDiscarded,1);
const reused=setup(shared);assert.equal(run(reused,map,[unseen])[0].id,unseen);assert.equal(reused.pool.stats().chunkWorkerSubmitted,0);
for(const h of [baseline,primary,portal,canceled,reused])h.pool.dispose();
const result={schema:1,fixture:'nexus-reference',identicalResults:true,controlWorkerJobs:8,nexusWorkerJobs:4,avoidedJobs:4,controlMs,nexusMs,notes:'Two four-chunk passes, real generation with manual worker transport, no hardware timing threshold.',cache:shared.stats()};
console.log(JSON.stringify(result,null,2));
shared.clear();assert.equal(shared.stats().nexusCacheEntries,0);
console.log('PASS: exact V5 results, shared portal/foreground cache, halo invalidation, bounded memory, cancellation and publication parity.');
