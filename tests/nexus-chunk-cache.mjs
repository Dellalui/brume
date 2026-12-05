import assert from 'node:assert/strict';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {chunkWorkerPayload,buildNaturalChunk,installNaturalChunk} from '../dist/chunk-worker-data.mjs';
import {createChunkWorkerPool} from '../dist/chunk-worker-pool.mjs';
import {createNexusChunkCache,nexusChunkKey,readNexusSample} from '../dist/nexus-chunk-cache.mjs';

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
 complete(){const m=this.messages.shift(),result=buildNaturalChunk(m.payload,m.seedSamples);this.onmessage({data:structuredClone({serial:m.serial,result},{transfer:result.samples?[result.samples.buffer]:[]})})}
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

const leaseCache=createNexusChunkCache();
assert(leaseCache.store(key,expected));
const lease=leaseCache.lookup(original,{lease:true}).result;
for(let i=0;i<expected.samples.length;i++)assert(Object.is(readNexusSample(lease,i),expected.samples[i]),'exact packed value '+i);
assert.equal(leaseCache.stats().nexusSampleCopies,0);
assert.equal(leaseCache.stats().nexusPackedSampleBytes,21384);
assert.equal(leaseCache.stats().nexusSampleBytesSaved,4536);
installNaturalChunk({...map,terrainGenerator:{...map.terrainGenerator}},lease);
assert.equal(leaseCache.stats().nexusSampleCopies,0,'production installer reads private backing without full numeric clone');
lease.samples[0]=42;assert(Object.is(readNexusSample(lease,0),expected.samples[0]));
lease.earth.push(['bad',1]);assert.deepEqual(leaseCache.lookup(original).result,expected);
leaseCache.clear();
assert(Object.is(readNexusSample(lease,0),expected.samples[0]),'active lease survives eviction');

// Two independent scene pools request an identical chunk before either finishes.
const concurrent=createNexusChunkCache(),a=setup(concurrent),b=setup(concurrent);
const ja={map,edits:indexGroundEdits(map),ids:[id]},jb={...ja},ra=[],rb=[];
assert.equal(a.pool.advance(ja,r=>ra.push(r)),'pending');
assert.equal(b.pool.advance(jb,r=>rb.push(r)),'pending');
assert.equal(a.pool.stats().chunkWorkerSubmitted,1);assert.equal(b.pool.stats().chunkWorkerSubmitted,0);
assert.equal(b.pool.stats().chunkWorkerJoined,1);
a.workers[0].complete();
assert.equal(a.pool.advance(ja,r=>ra.push(r)),'done');
assert.equal(b.pool.advance(jb,r=>rb.push(r)),'done');
assert.deepEqual(ra[0],expected);assert.deepEqual(rb[0],expected);
assert.equal(concurrent.stats().nexusCoalesced,1);assert.equal(concurrent.stats().nexusFlights,0);
// Owner failure must release the joiner to retry on its own worker.
const failureId=ids[1],jf={...ja,ids:[failureId]},jr={...jf},rr=[];
a.pool.advance(jf,()=>assert.fail('failed owner installed'));
b.pool.advance(jr,r=>rr.push(r));assert.equal(b.pool.stats().chunkWorkerJoined,1);
a.workers[0].onerror();assert.equal(b.pool.stats().chunkWorkerJoined,0);
b.pool.advance(jr,r=>rr.push(r));assert.equal(b.pool.stats().chunkWorkerSubmitted,1);
b.workers[0].complete();assert.equal(b.pool.advance(jr,r=>rr.push(r)),'done');
assert.deepEqual(rr[0],buildNaturalChunk(payload(map,failureId)));
assert.equal(concurrent.stats().nexusJoinFailures,1);
// Cancel waiting consumer without canceling the worker or publishing stale data.
const owner=setup(concurrent),waiter=setup(concurrent),j1={...ja,ids:[ids[2]]},j2={...j1};
owner.pool.advance(j1,()=>{});waiter.pool.advance(j2,()=>assert.fail('canceled join published'));
waiter.pool.cancel();owner.workers[0].complete();owner.pool.advance(j1,()=>{});
assert.equal(concurrent.stats().nexusFlights,0);assert.equal(waiter.pool.stats().chunkWorkerReady,0);
for(const h of [a,b,owner,waiter])h.pool.dispose();
concurrent.clear();
console.log('PASS: compact exact sample leases, no installer copy, coalescence, retry after owner failure, cancellation and eviction lifetime.');

const lattice=createNexusChunkCache(),unedited=payload(),edited=payload(modified),uk=nexusChunkKey(unedited),ek=nexusChunkKey(edited);
assert.notEqual(uk,ek);
assert(lattice.store(uk,expected));
const seed=lattice.seed(ek);
assert.deepEqual(seed,expected.samples);
const editedFresh=buildNaturalChunk(structuredClone(edited));
const editedSeeded=buildNaturalChunk(structuredClone(edited),seed);
assert.deepEqual(editedSeeded,editedFresh);
assert.equal(editedSeeded.samples,seed,'worker reuses supplied exact numeric backing');
assert(lattice.store(ek,editedSeeded));
assert.equal(lattice.stats().nexusRawSamplePages,1);
assert.equal(lattice.stats().nexusRawSampleShares,1);
assert.equal(lattice.stats().nexusPackedSampleBytes,21384);
assert.equal(lattice.stats().nexusUnpackedSampleBytes,51840);
const differentGenerator=payload({...map,terrainGenerator:normalizeGeneration({...map.terrainGenerator,seed:'distinct'})});
assert.equal(lattice.seed(nexusChunkKey(differentGenerator)),null);
const seededPool=setup(lattice),editedAgain={...map,ground:{'131072,131072':-7}},jseed={map:editedAgain,edits:indexGroundEdits(editedAgain),ids:[id]},received=[];
seededPool.pool.advance(jseed,r=>received.push(r));
assert.deepEqual(seededPool.workers[0].messages[0].seedSamples,expected.samples);
seededPool.workers[0].complete();seededPool.pool.advance(jseed,r=>received.push(r));
assert.deepEqual(received[0],buildNaturalChunk(payload(editedAgain)));
assert.equal(lattice.stats().nexusRawSamplePages,1);
assert.equal(lattice.stats().nexusRawSampleShares,2);
assert.equal(lattice.stats().nexusPackedSampleBytes,21384);
seededPool.pool.dispose();lattice.clear();assert.equal(lattice.stats().nexusRawSamplePages,0);
// Eviction removes the page only when its final cache entry is gone.
const small=createNexusChunkCache({maxEntries:2,policy:'lru'});
small.store(uk,expected);small.store(ek,editedFresh);
small.store(otherKey,buildNaturalChunk(other));
assert.equal(small.stats().nexusRawSamplePages,2);
assert.deepEqual(small.seed(ek),expected.samples);
small.clear();
console.log('PASS: exact raw sample pages shared across local edits, seeded worker parity, generator isolation and eviction.');

 // Same real generation results through a scan, repeat and cancellation.
const selective=createNexusChunkCache({selective:true,maxEntries:8,probationLimit:2,historyLimit:32,victimLimit:2});
const selectControl=setup(),selectPool=setup(selective);
const scan=Array.from({length:20},(_,i)=>(8200+i)+',8192');
assert.deepEqual(run(selectPool,map,scan.slice(0,2)),run(selectControl,map,scan.slice(0,2)));
assert.deepEqual(run(selectPool,map,[scan[0]]),run(selectControl,map,[scan[0]]));
assert.deepEqual(run(selectPool,map,scan.slice(2)),run(selectControl,map,scan.slice(2)));
let ss=selective.stats();
assert(ss.nexusAdmissionSkipped>0);assert(ss.nexusProbationEntries<=2);
assert(ss.nexusAdmissionHistoryEntries<=32);assert(ss.nexusCacheEntries<=8);
assert(ss.nexusStores<ss.nexusWorkerCompleted);
const skipped=scan.find(id=>!selective.lookup(payload(map,id)).result);
assert(skipped);
assert.deepEqual(run(selectPool,map,[skipped]),run(selectControl,map,[skipped]));
const before=selectPool.pool.stats().chunkWorkerSubmitted;
assert.deepEqual(run(selectPool,map,[skipped]),run(selectControl,map,[skipped]));
assert.equal(selectPool.pool.stats().chunkWorkerSubmitted,before,'repeated skipped chunk now resident');
assert.deepEqual(run(selectPool,map,[scan[0]]),run(selectControl,map,[scan[0]]));
ss=selective.stats();assert(ss.nexusAdmissionRepeated>0);assert(ss.nexusVictimChecks<=ss.nexusEvictions*2);
selectPool.pool.dispose();selectControl.pool.dispose();selective.clear();
assert.equal(selective.stats().nexusAdmissionHistoryEntries,0);assert.equal(selective.stats().nexusCacheEstimatedBytes,0);
console.log('PASS: Trinity selective admission, bounded history and eviction effort, exact results and reuse after repeated access.');

// Cold scans must not evict promoted entries; a repeated miss can still enter.
const protectedCache=createNexusChunkCache({selective:true,protectHot:true,maxEntries:2,probationLimit:2,policy:'lru'});
const pk=ids.map(k=>payload(map,k)),kr=pk.map(nexusChunkKey),rv=pk.map(p=>buildNaturalChunk(structuredClone(p)));
for(let i=0;i<2;i++){assert(protectedCache.store(kr[i],rv[i]));assert.deepEqual(protectedCache.lookup(pk[i]).result,rv[i]);}
assert(!protectedCache.store(kr[2],rv[2]));assert.equal(protectedCache.stats().nexusAdmissionProtected,1);assert.equal(protectedCache.stats().nexusEvictions,0);
for(let i=0;i<2;i++)assert.deepEqual(protectedCache.lookup(pk[i]).result,rv[i]);
assert(protectedCache.store(kr[2],rv[2]));assert.deepEqual(protectedCache.lookup(pk[2]).result,rv[2]);assert.equal(protectedCache.stats().nexusCacheEntries,2);protectedCache.clear();
const mixed=createNexusChunkCache({selective:true,protectHot:true,maxEntries:2,probationLimit:2,policy:'lru'});assert(mixed.store(kr[0],rv[0]));assert(mixed.lookup(pk[0]).result);assert(mixed.store(kr[1],rv[1]));assert(mixed.store(kr[2],rv[2]));assert(mixed.lookup(pk[0]).result);assert.equal(mixed.lookup(pk[1]).result,null);assert.deepEqual(mixed.lookup(pk[2]).result,rv[2]);mixed.clear();console.log('PASS: cold cache admission protects promoted results and preserves exact repeat admission.');
