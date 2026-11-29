import {createWorldStorage} from './world-storage.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {captureWorld} from './history.mjs';
import {snapshotDelta} from './snapshot-delta.mjs';
// Keep the existing IndexedDB schema and legacy fallback. A failed worker
// rejects all outstanding promises; the next operation opens a fresh
// writer, never an old cache that could resurrect deleted records.
export function createWorkerWorldStorage(indexedDB,{factory=()=>new Worker(moduleWorkerURL('world-save-worker.mjs'),{type:'module'}),fallbackFactory=()=>createWorldStorage(indexedDB)}={}){
 let worker=null,fallback=null,serial=0,failed=false,baseline=null,fullSends=0,deltaSends=0,deltaFallbacks=0;
 const pending=new Map();
 function fail(error){
  const w=worker;worker=null;failed=true;baseline=null;w?.terminate();
  for(const p of pending.values())p.reject(error);pending.clear();
 }
 try{
  worker=factory();
  if(!worker)failed=true;
  else{
   worker.onmessage=({data})=>{
    const p=pending.get(data.id);if(!p)return;pending.delete(data.id);
    if(data.error)p.reject(Error(data.error));else p.resolve(data.result);
   };
   worker.onerror=event=>{event.preventDefault?.();fail(Error(event.message||'Storage worker failed'));};
   worker.onmessageerror=()=>fail(Error('Storage worker response could not be decoded'));
  }
 }catch{worker=null;failed=true;}
 function request(op,payload){
  if(failed||!worker){
   fallback??=fallbackFactory();
   return op==='load'?fallback.load():op==='camera'?fallback.saveCamera(payload.mapId,payload.camera):op==='forest'?fallback.saveForest(payload.mapId,payload.patch):fallback.save(payload);
  }
  // Do not defer a live world reference until a timer or previous write:
  // postMessage captures the world exactly at this call, including deletes.
  return new Promise((resolve,reject)=>{
   const id=++serial;pending.set(id,{resolve,reject});
   try{worker.postMessage(op==='delta'?{id,op,...payload}:op==='save'?{id,op,world:payload}:op==='camera'?{id,op,mapId:payload.mapId,camera:payload.camera}:op==='forest'?{id,op,mapId:payload.mapId,patch:payload.patch}:{id,op});}
   catch(error){pending.delete(id);reject(error);}
  });
 }
 function sendSnapshot(snapshot,allowDelta){
  const previous=baseline,delta=allowDelta&&previous&&pending.size===0&&!failed&&!!worker;
  baseline=null;if(delta)deltaSends++;else fullSends++;
  const job=delta?request('delta',{baseId:previous.id,delta:snapshotDelta(previous.snapshot,snapshot)}):request('save',snapshot),id=serial;
  return Promise.resolve(job).then(result=>{if(id===serial&&!pending.size&&!failed&&worker)baseline={id,snapshot};return result;},error=>{
   if(id===serial&&!pending.size){baseline=null;if(delta){deltaFallbacks++;return sendSnapshot(snapshot,false);}}
   throw error;
  });
 }
 function save(world){if(failed||!worker)return request('save',world);let snapshot;try{snapshot=captureWorld(world,true);}catch{baseline=null;fullSends++;return request('save',world);}return sendSnapshot(snapshot,true);}
 function other(op,payload){baseline=null;return request(op,payload);}
 return {load:()=>other('load'),save,saveCamera:(mapId,camera)=>other('camera',{mapId,camera}),saveForest:(mapId,patch)=>other('forest',{mapId,patch}),stats:()=>({worker:!!worker,pending:pending.size,fallback:failed,fullSends,deltaSends,deltaFallbacks}),dispose(){fail(Error('Storage disposed'));}};
}
