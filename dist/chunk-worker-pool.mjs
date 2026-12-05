import {chunkWorkerPayload,validNaturalChunk} from './chunk-worker-data.mjs';
// Leave room for the main thread and the existing horizon worker.
export function chunkWorkerCount(cores=globalThis.navigator?.hardwareConcurrency??4){
 const n=Number.isFinite(cores)?Math.floor(cores):4;
 return Math.max(0,Math.min(4,n-2));
}
// Shared across scene roles, including the OFF control. Worker-reported
// elapsed time excludes queue/transport, but is not OS thread CPU time.
export function createChunkWorkMetrics(){
 let submitted=0,completed=0,localMeasured=0,localMs=0,localMax=0,remoteMeasured=0,remoteMs=0,latencyMs=0,sampleCells=0,sampleChunkLookups=0;
 return {submit(){submitted++;},complete(data,elapsed){completed++;if(Number.isFinite(elapsed)&&elapsed>=0)latencyMs+=elapsed;
  if(Number.isFinite(data.buildMs)&&data.buildMs>=0){localMeasured++;localMs+=data.buildMs;localMax=Math.max(localMax,data.buildMs);}
  if(Number.isFinite(data.remoteMs)&&data.remoteMs>=0){remoteMeasured++;remoteMs+=data.remoteMs;}
  if(Number.isFinite(data.sampleCells)&&data.sampleCells>=0)sampleCells+=data.sampleCells;
  if(Number.isFinite(data.sampleChunkLookups)&&data.sampleChunkLookups>=0)sampleChunkLookups+=data.sampleChunkLookups;
 },stats:()=>({chunkWorkSubmitted:submitted,chunkWorkCompleted:completed,chunkWorkLocalMeasured:localMeasured,chunkWorkLocalMs:localMs,chunkWorkLocalMaxMs:localMax,chunkWorkRemoteMeasured:remoteMeasured,chunkWorkRemoteMs:remoteMs,chunkWorkLatencyMs:latencyMs,chunkWorkSampleCells:sampleCells,chunkWorkSampleChunkLookups:sampleChunkLookups})};
}
export function createChunkWorkerPool(factory,{count=chunkWorkerCount(),onReady=()=>{},remote=null,nexus=null,workMetrics=null,flow=false,clock=()=>performance.now()}={}){
 const clampLimit=n=>Math.max(0,Math.min(4,Math.floor(Number(n)||0))),slots=[];
 let limit=clampLimit(count),unavailable=false,current=null,serial=0,submitted=0,completed=0,applied=0,discarded=0,failures=0,peak=0,serverHits=0,serverMisses=0,serverFallbacks=0,localJobs=0,remoteJobs=0;
 function cancel(){if(current){discarded+=current.ready.length;for(const w of current.waiting)w.ticket?.cancel();current.waiting.clear();}current=null}
 function fail(){
  if(unavailable)return;
  failures++;unavailable=true;cancel();
  for(const s of slots){s.task?.ticket?.finish(null);s.task=null;s.worker.terminate()}
  slots.length=0;onReady();
 }
 function retireIdle(){for(let i=slots.length-1;i>=0;i--){const slot=slots[i];if(slot.index>=limit&&!slot.task){slots.splice(i,1);slot.worker.terminate();}}}
 function setLimit(n){limit=clampLimit(n);retireIdle();}
 function ensure(){
  if(unavailable||!limit)return false;
  retireIdle();
  for(let i=0;i<limit;i++){
   if(slots.some(s=>s.index===i))continue;
   let worker=null;try{worker=factory?.()}catch{}
   if(!worker){if(!slots.length){unavailable=true;return false}limit=i;break}
   const slot={worker,task:null,index:i};slots.push(slot);
   worker.onerror=worker.onmessageerror=()=>{if(slots.includes(slot))fail();};
   worker.onmessage=({data})=>{
    if(unavailable||!slots.includes(slot)||!slot.task)return;
    const task=slot.task;slot.task=null;
    if(data?.serial!==task.serial||data.error||!validNaturalChunk(data.result,task.id)){task.ticket?.finish(null);fail();return}
    completed++;workMetrics?.complete(data,clock()-task.started);if(data.source==='server-hit')serverHits++;else if(data.source==='server-miss')serverMisses++;else if(data.source==='local-fallback')serverFallbacks++;
    // A canceled camera batch may still have produced an exact reusable result.
    // Never install it into the new batch, but retain it under its original payload.
    task.ticket?.finish(data.result);
    if(current===task.batch)current.ready.push(data.result);else discarded++;
    retireIdle();onReady();
   };
  }
  return !!slots.length;
 }
 function advance(job,apply,maxResults=1){
  if(!ensure())return 'unavailable';
  if(current?.job!==job){cancel();current={job,next:0,ready:[],waiting:new Set(),retry:[]}}
  const batch=current;
  for(let i=0;i<maxResults&&batch.ready.length;i++){
   const result=batch.ready.shift();apply(result);applied++;
  }
  if(batch.next===job.ids.length&&!batch.ready.length&&!batch.waiting.size&&!batch.retry.length&&!slots.some(s=>s.task?.batch===batch))return 'done';
  // At most two waves: running and waiting for main-thread installation.
  let outstanding=batch.ready.length+batch.waiting.size+slots.filter(s=>s.task?.batch===batch).length,cacheReady=false;
  for(const slot of slots){
   if(slot.index>=limit||slot.task||(!batch.retry.length&&batch.next>=job.ids.length)||outstanding>=limit*2)continue;
   const id=batch.retry.length?batch.retry.shift():job.ids[batch.next++],payload=chunkWorkerPayload(job.map,id,job.edits);
   const cached=nexus?.lookup(payload,{lease:true});
   if(cached?.result){batch.ready.push(cached.result);outstanding++;cacheReady=true;continue;}
   const waiter={ticket:null},ticket=nexus?.reserve(cached?.key,result=>{
    batch.waiting.delete(waiter);if(current!==batch)return;
    if(result)batch.ready.push(result);else batch.retry.push(id);
    onReady();
   });
   if(ticket&&!ticket.owner){waiter.ticket=ticket;batch.waiting.add(waiter);outstanding++;continue;}
   const task={batch,id,serial:++serial,ticket,started:clock()};
   slot.task=task;
   // Keep the first wave and at least half the actual slots local. A
   // serialized cold SQLite worker can never monopolize browser progress.
   // The remaining slots still read warm cache entries and populate misses.
   const useRemote=!!remote&&slot.index>=Math.ceil(limit/2);
   try{
    const seedSamples=!useRemote?nexus?.seed(cached?.key):null;
    slot.worker.postMessage({serial:task.serial,payload,...(flow?{flow:true}:{}),...(useRemote?{remote}:{}),...(seedSamples?{seedSamples}:{})},seedSamples?[seedSamples.buffer]:[]);submitted++;workMetrics?.submit();outstanding++;if(useRemote)remoteJobs++;else localJobs++;}catch{fail();return 'unavailable'}
  }
  peak=Math.max(peak,slots.filter(s=>s.task).length);
  if(cacheReady)onReady();
  return 'pending';
 }
 return {advance,cancel,setLimit,stats:()=>({chunkWorkers:slots.length,chunkWorkerLimit:limit,chunkWorkerBusy:slots.filter(s=>s.task).length,chunkWorkerReady:current?.ready.length||0,chunkWorkerJoined:current?.waiting.size||0,chunkWorkerSubmitted:submitted,chunkWorkerCompleted:completed,chunkWorkerApplied:applied,chunkWorkerDiscarded:discarded,chunkWorkerFailures:failures,chunkWorkerPeak:peak,chunkServerHits:serverHits,chunkServerMisses:serverMisses,chunkServerFallbacks:serverFallbacks,chunkLocalJobs:localJobs,chunkRemoteJobs:remoteJobs}),dispose(){cancel();unavailable=true;for(const s of slots){s.task?.ticket?.finish(null);s.task=null;s.worker.terminate()}slots.length=0}};
}
