import {Worker} from 'node:worker_threads';
// Derived-cache work (including SQLite) never blocks the HTTP event loop.
// A bounded queue prevents terrain work from starving gameplay or saving.
export function createTerrainChunkService(directory,{limit=16}={}){
 let worker=null,closed=false,serial=0;const pending=new Map();
 const unavailable=()=>Object.assign(Error('Calcul terrain temporairement indisponible'),{status:503});
 function fail(w){if(worker!==w)return;worker=null;for(const p of pending.values())p.reject(unavailable());pending.clear();w.terminate().catch(()=>{});}
 function ensure(){
  if(worker)return worker;
  const w=new Worker(new URL('./terrain-cache-worker.mjs',import.meta.url),{workerData:{directory}});worker=w;
  w.on('message',m=>{if(worker!==w)return;const p=pending.get(m.id);if(!p)return;pending.delete(m.id);if(m.error)p.reject(unavailable());else p.resolve({bytes:m.bytes,hit:m.hit});});
  w.on('error',()=>fail(w));w.on('exit',()=>fail(w));return w;
 }
 return {compute(scope,payload){
  if(closed||pending.size>=limit)return Promise.reject(unavailable());
  let w;try{w=ensure();}catch{return Promise.reject(unavailable());}
  return new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});try{w.postMessage({id,scope,payload});}catch{pending.delete(id);reject(unavailable());}});
 },close(){closed=true;if(worker)fail(worker);}};
}
