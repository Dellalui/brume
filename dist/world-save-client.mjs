import {createWorldStorage} from './world-storage.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {captureSaveWorld} from './history.mjs';
import {hasSparseSavePages,createSparseSaveDecoder} from './sparse-history.mjs';
import {snapshotDelta} from './snapshot-delta.mjs';
import {SAVE_CODEC,SAVE_CODEC_PAGED,createCompactSaveCodec} from './compact-save.mjs';
// Keep the existing IndexedDB schema and legacy fallback. A failed worker
// rejects all outstanding promises; the next operation opens a fresh
// writer, never an old cache that could resurrect deleted records.
export function createWorkerWorldStorage(indexedDB,{factory=()=>new Worker(moduleWorkerURL('world-save-worker.mjs'),{type:'module'}),fallbackFactory=()=>createWorldStorage(indexedDB),recoverLocalDelta=true}={}){
 let worker=null,fallback=null,serial=0,failed=false,recoverableFailure=false,baseline=null,fullSends=0,deltaSends=0,deltaFallbacks=0;
 let captureMs=0,captureMaxMs=0,deltaMs=0,deltaMaxMs=0,postMs=0,postMaxMs=0,pagedSends=0;
 // The worker already serializes writes. Keep immutable requests here
 // until the preceding acknowledgement, so a busy writer does not force
 // repeated full structured clones of the campaign. Checkpoints and loads
 // share the same order; no operation is dropped or coalesced.
 const queue=[];let running=false,queuePeak=0,queuedFullSaves=0,queueWaitMaxMs=0;
 const pending=new Map(),encoder=createCompactSaveCodec(),fallbackDecoder=createCompactSaveCodec({decode:true}),decodePages=createSparseSaveDecoder();
 function fail(error,recover=false){
  const w=worker;worker=null;failed=true;recoverableFailure=recover;baseline=null;w?.terminate();
  for(const p of pending.values())p.reject(error);pending.clear();
  for(const p of queue.splice(0))p.reject(error);
 }
 try{
  worker=factory();
  if(!worker)failed=true;
  else{
   worker.onmessage=({data})=>{
    const p=pending.get(data.id);if(!p)return;pending.delete(data.id);
    if(data.error)p.reject(Error(data.error));else p.resolve(data.result);
   };
   worker.onerror=event=>{event.preventDefault?.();fail(Error(event.message||'Storage worker failed'),true);};
   worker.onmessageerror=()=>fail(Error('Storage worker response could not be decoded'),true);
  }
 }catch{worker=null;failed=true;}
 function drain(){
  if(running||!queue.length)return;
  const item=queue.shift();running=true;queueWaitMaxMs=Math.max(queueWaitMaxMs,performance.now()-item.at);
  const finish=(ok,value)=>{running=false;if(ok)item.resolve(value);else item.reject(value);drain();};
  try{Promise.resolve(item.run()).then(value=>finish(true,value),error=>finish(false,error));}
  catch(error){finish(false,error);}
 }
 function ordered(run,full=false){
  // Even after a local worker crash, a newly accepted operation must
  // not overtake recovery of the previous acknowledged baseline.
  return new Promise((resolve,reject)=>{
   if(running&&full)queuedFullSaves++;
   queue.push({run,resolve,reject,at:performance.now()});queuePeak=Math.max(queuePeak,queue.length+(running?1:0));drain();
  });
 }
 function request(op,payload,codec=null){
  if(failed||!worker){
   fallback??=fallbackFactory();
   if(op==='delta')return Promise.reject(Error('Snapshot worker unavailable'));
   return op==='load'?fallback.load():op==='camera'?fallback.saveCamera(payload.mapId,payload.camera):op==='forest'?fallback.saveForest(payload.mapId,payload.patch):fallback.save(codec===SAVE_CODEC_PAGED?decodePages(fallbackDecoder.transform(payload)):codec===SAVE_CODEC?fallbackDecoder.transform(payload):payload);
  }
  // The ordered queue receives only an owned snapshot (or an immediate
  // request). Never defer a reference to mutable editor state.
  return new Promise((resolve,reject)=>{
   const id=++serial;pending.set(id,{resolve,reject});
   const measured=op==='save'||op==='delta',start=measured?performance.now():0;
   try{worker.postMessage(op==='delta'?{id,op,...payload,codec}:op==='save'?{id,op,world:payload,codec}:op==='camera'?{id,op,mapId:payload.mapId,camera:payload.camera}:op==='forest'?{id,op,mapId:payload.mapId,patch:payload.patch}:{id,op});}
   catch(error){pending.delete(id);reject(error);}
   finally{if(measured){postMs=performance.now()-start;postMaxMs=Math.max(postMaxMs,postMs);}}
  });
 }
 function sendSnapshot(snapshot,allowDelta,codec){
  const previous=baseline,delta=allowDelta&&previous&&previous.codec===codec&&pending.size===0&&!failed&&!!worker;
  baseline=null;if(delta)deltaSends++;else fullSends++;if(codec===SAVE_CODEC_PAGED)pagedSends++;
  deltaMs=0;let change;
  if(delta){const start=performance.now();change=snapshotDelta(previous.snapshot,snapshot);deltaMs=performance.now()-start;deltaMaxMs=Math.max(deltaMaxMs,deltaMs);}
  const job=delta?request('delta',{baseId:previous.id,delta:change},codec):request('save',snapshot,codec),id=serial;
  return Promise.resolve(job).then(result=>{if(id===serial&&!pending.size&&!failed&&worker)baseline={id,snapshot,codec};return result;},error=>{
   if(id===serial&&!pending.size){baseline=null;if(delta&&((!failed&&worker)||(recoverLocalDelta&&recoverableFailure))){deltaFallbacks++;return sendSnapshot(snapshot,false,codec);}}
   throw error;
  });
 }
 // Local project authorization can be asynchronous. Capture before the
 // check, then send the exact owned snapshot after it succeeds.
 function prepareSave(world){
  const start=performance.now();
  try{const snapshot=encoder.transform(captureSaveWorld(world,true));return {snapshot,codec:hasSparseSavePages(snapshot)?SAVE_CODEC_PAGED:SAVE_CODEC};}
  finally{captureMs=performance.now()-start;captureMaxMs=Math.max(captureMaxMs,captureMs);}
 }
 function savePrepared({snapshot,codec}){return ordered(()=>sendSnapshot(snapshot,true,codec),true);}
 function save(world){
  if(failed||!worker){let owned;try{owned=running?structuredClone(world):world;}catch(error){return Promise.reject(error);}return ordered(()=>request('save',owned),true);}
  let prepared;try{prepared=prepareSave(world);}
  catch{
   // Rare unsupported snapshot values still use structured clone. Own
   // the payload now if it has to wait for an earlier operation.
   let owned;try{owned=running?structuredClone(world):world;}catch(error){return Promise.reject(error);}
   return ordered(()=>{baseline=null;fullSends++;return request('save',owned);},true);
  }
  return savePrepared(prepared);
 }
 function other(op,payload){
  let owned;try{owned=running&&payload!==undefined?structuredClone(payload):payload;}catch(error){return Promise.reject(error);}
  return ordered(()=>{if(op==='load')baseline=null;return request(op,owned);});
 }
 return {load:()=>other('load'),save,prepareSave,savePrepared,saveCamera:(mapId,camera)=>other('camera',{mapId,camera}),saveForest:(mapId,patch)=>other('forest',{mapId,patch}),stats:()=>({worker:!!worker,pending:pending.size+queue.length,queueDepth:queue.length,queuePeak,queuedFullSaves,queueWaitMaxMs,fallback:failed,fullSends,deltaSends,deltaFallbacks,pagedSends,captureMs,captureMaxMs,deltaMs,deltaMaxMs,postMs,postMaxMs,...encoder.stats()}),dispose(){fail(Error('Storage disposed'));}};
}
