// Keep the previous coherent window visible until replacements are ready.
export function createSectorPublication({build,attach,detach,dispose,preflight=null,clock=()=>performance.now()}){
 let live=new Map(),owner=null,liveKey=null,job=null,builds=0,reuses=0,commits=0,discarded=0;
 function cancel(){if(!job)return;for(const e of job.created){dispose(e.value);discarded++}job=null}
 function prepare(map,key,specs){
  if(owner===map&&liveKey===key)return true;
  if(job?.map===map&&job.key===key)return job.cursor===job.pending.length;
  cancel();const entries=new Map(),pending=[],created=[];
  for(const spec of specs){const old=owner===map?live.get(spec.key):null;if(old&&old.signature===spec.signature){entries.set(spec.key,old);reuses++}else pending.push(spec)}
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
  for(const [k,e]of live)if(job.entries.get(k)!==e){detach(e.value);dispose(e.value)}
  for(const e of job.created)attach(e.value);
  live=job.entries;owner=map;liveKey=key;job=null;commits++;return true;
 }
 function sync(map,key,specs){if(owner===map&&liveKey===key)return false;prepare(map,key,specs);advance(Infinity,Infinity,false);return commit(map,key)}
 function clear(){cancel();for(const e of live.values()){detach(e.value);dispose(e.value)}live.clear();owner=null;liveKey=null}
 return {prepare,advance,commit,sync,clear,cancel,pending:()=>!!job&&job.cursor<job.pending.length,entries:()=>live,stats:()=>({sectorBuilds:builds,sectorReuses:reuses,sectorCommits:commits,sectorDiscarded:discarded,sectorPending:job?job.pending.length-job.cursor:0,sectorLive:live.size})};
}
