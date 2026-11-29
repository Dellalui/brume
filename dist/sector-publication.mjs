// Keep the previous coherent window visible until replacements are ready.
export function createSectorPublication({build,attach,detach,dispose,preflight=null,clock=()=>performance.now(),retainPrepared=0,retainBytes=32*1024*1024,sizeOf=()=>0,updateLive=null,deferDisposal=false}){
 let live=new Map(),owner=null,liveKey=null,job=null,builds=0,reuses=0,commits=0,discarded=0;
 let parkedOwner=null,parked=new Map(),parkedBytes=0,preparedReuses=0,patches=0,retiredBytes=0,retiredDisposals=0;
 const retired=[];
 function release(){const e=retired.shift();if(e){retiredBytes-=e.bytes;dispose(e.value);retiredDisposals++;}}
 function retireLive(value){if(!deferDisposal){dispose(value);return;}const bytes=sizeOf(value);if(!Number.isFinite(bytes)||bytes<0||bytes>retainBytes){dispose(value);return;}retired.push({value,bytes});retiredBytes+=bytes;while(retired.length>16||retiredBytes>retainBytes)release();}
 function drain(max=1,budget=1.5){const start=clock();let n=0;while(retired.length&&n<max&&(!n||clock()-start<budget)){release();n++;}return n;}
 function drop(k){const p=parked.get(k);if(!p)return;parked.delete(k);parkedBytes-=p.bytes;dispose(p.entry.value);discarded++;}
 function clearParked(){for(const k of parked.keys())drop(k);parkedOwner=null;}
 function park(map,key,entry){
  if(!retainPrepared){dispose(entry.value);discarded++;return;}
  if(parkedOwner!==map){clearParked();parkedOwner=map;}
  drop(key);const bytes=sizeOf(entry.value);
  if(!Number.isFinite(bytes)||bytes<0||bytes>retainBytes){dispose(entry.value);discarded++;return;}
  parked.set(key,{entry,bytes});parkedBytes+=bytes;
  while(parked.size>retainPrepared||parkedBytes>retainBytes)drop(parked.keys().next().value);
 }
 function retire(map){
  if(!job)return;
  if(job.map===map&&retainPrepared){
   const created=new Set(job.created);
   for(const [key,e]of job.entries)if(created.has(e))park(map,key,e);
  }else for(const e of job.created){dispose(e.value);discarded++}
  job=null;
 }
 function cancel(){retire(null);clearParked();}
 function prepare(map,key,specs){
  if(owner===map&&liveKey===key)return true;
  if(job?.map===map&&job.key===key)return job.cursor===job.pending.length;
  if(parkedOwner!==map)clearParked();
  retire(map);const entries=new Map(),pending=[],created=[];
  for(const spec of specs){
   const old=owner===map?live.get(spec.key):null;
   if(old&&old.signature===spec.signature){entries.set(spec.key,old);reuses++;continue;}
   const p=parkedOwner===map?parked.get(spec.key):null;
   if(p?.entry.signature===spec.signature){parked.delete(spec.key);parkedBytes-=p.bytes;entries.set(spec.key,p.entry);created.push(p.entry);reuses++;preparedReuses++;}
   else pending.push(spec);
  }
  job={map,key,entries,pending,created,cursor:0};return pending.length===0;
 }
 function advance(maxSectors=1,budgetMs=2,warm=true){
  if(!job)return true;const start=clock();let count=0;
  while(job.cursor<job.pending.length&&count<maxSectors&&(!count||clock()-start<budgetMs)){
   const spec=job.pending[job.cursor],value=build(spec,job.map),e={signature:spec.signature,value};
   job.entries.set(spec.key,e);job.created.push(e);job.cursor++;builds++;count++;
   if(warm)preflight?.(value);
  }
  return job.cursor===job.pending.length;
 }
 function commit(map,key){
  if(owner===map&&liveKey===key)return false;
  if(!job||job.map!==map||job.key!==key||job.cursor<job.pending.length)throw Error('Incomplete sector publication');
  for(const [k,e]of live)if(job.entries.get(k)!==e){detach(e.value);retireLive(e.value)}
  for(const e of job.created)attach(e.value);
  live=job.entries;owner=map;liveKey=key;job=null;commits++;return true;
 }
 function sync(map,key,specs){
  if(owner===map&&liveKey===key)return false;
  // Only the immediate publication path may mutate live buffers. A staged
  // camera window must remain detached until its complete commit.
  if(updateLive&&owner===map&&!(job?.map===map&&job.key===key)){
   retire(map);
   for(const spec of specs){const e=live.get(spec.key);if(e&&e.signature!==spec.signature&&updateLive(e.value,spec,map)){e.signature=spec.signature;patches++;}}
  }
  prepare(map,key,specs);advance(Infinity,Infinity,false);return commit(map,key);
 }
 function clear(){cancel();drain(Infinity,Infinity);for(const e of live.values()){detach(e.value);dispose(e.value)}live.clear();owner=null;liveKey=null}
 return {prepare,advance,commit,sync,clear,cancel,drain,pendingDisposal:()=>retired.length,pending:()=>!!job&&job.cursor<job.pending.length,entries:()=>live,stats:()=>({sectorBuilds:builds,sectorReuses:reuses,sectorCommits:commits,sectorDiscarded:discarded,sectorPending:job?job.pending.length-job.cursor:0,sectorLive:live.size,sectorPreparedReuses:preparedReuses,sectorParked:parked.size,sectorParkedBytes:parkedBytes,sectorPatches:patches,sectorRetired:retired.length,sectorRetiredBytes:retiredBytes,sectorRetiredDisposals:retiredDisposals})};
}
