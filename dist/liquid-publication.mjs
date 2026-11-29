// A published mesh set remains visible while its successor is built.
// No partially replaced set or duplicate old/new surfaces reaches the GPU.
// First loads and visibility/region changes can still publish progressively.
export function createLiquidPublication({make,add,remove,dispose}){
 let live=[],job=null,swaps=0,cancels=0;
 function cancel(){
  if(!job)return;
  for(const mesh of job.staged||[])dispose(mesh);
  if(job.staged)cancels++;
  job=null;
 }
 function clear(){cancel();for(const m of live)remove(m);live=[];}
 function start(iterator,retain=false){
  cancel();
  const stage=retain&&live.length>0;
  if(!stage)clear();
  job={iterator,staged:stage?[]:null};return true;
 }
 function drain(budget=2,maxSteps=Infinity){
  if(!job)return false;
  const start=performance.now();let steps=0;
  do{
   const step=job.iterator.next();steps++;
   if(step.done){
    if(job.staged){
     for(const mesh of live)remove(mesh);
     live=job.staged;for(const mesh of live)add(mesh);swaps++;
    }
    job=null;return false;
   }
   for(const batch of step.value){if(!batch.positions.length)continue;const mesh=make(batch);if(job.staged)job.staged.push(mesh);else{live.push(mesh);add(mesh);}}
  }while(steps<maxSteps&&performance.now()-start<budget);
  return true;
 }
 return {start,drain,clear,stats:()=>({swaps,cancels,pending:!!job,live:live.length,staged:job?.staged?.length||0})};
}
