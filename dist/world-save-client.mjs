import {createWorldStorage} from './world-storage.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
// Keep the existing IndexedDB schema and legacy fallback. A failed worker
// rejects all outstanding promises; the next operation opens a fresh
// writer, never an old cache that could resurrect deleted records.
export function createWorkerWorldStorage(indexedDB,{factory=()=>new Worker(moduleWorkerURL('world-save-worker.mjs'),{type:'module'}),fallbackFactory=()=>createWorldStorage(indexedDB)}={}){
 let worker=null,fallback=null,serial=0,failed=false;
 const pending=new Map();
 function fail(error){
  const w=worker;worker=null;failed=true;w?.terminate();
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
   try{worker.postMessage(op==='save'?{id,op,world:payload}:op==='camera'?{id,op,mapId:payload.mapId,camera:payload.camera}:op==='forest'?{id,op,mapId:payload.mapId,patch:payload.patch}:{id,op});}
   catch(error){pending.delete(id);reject(error);}
  });
 }
 return {load:()=>request('load'),save:world=>request('save',world),saveCamera:(mapId,camera)=>request('camera',{mapId,camera}),saveForest:(mapId,patch)=>request('forest',{mapId,patch}),stats:()=>({worker:!!worker,pending:pending.size,fallback:failed}),dispose(){fail(Error('Storage disposed'));}};
}
