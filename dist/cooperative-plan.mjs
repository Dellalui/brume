// A resumable, invisible CPU preparation job. Never begin another slice
// after the time budget; one indivisible slice can still exceed it.
export function advancePlan(job,clock=()=>performance.now(),budgetMs=1.5,maxSlices=32){
 if(job.done)return true;
 const start=clock();let slices=0;
 do{
  const result=job.iterator.next();slices++;job.slices=(job.slices||0)+1;
  if(result.done){job.done=true;job.result=result.value;job.iterator=null;break;}
 }while(slices<maxSlices&&clock()-start<budgetMs);
 job.lastMs=clock()-start;return job.done;
}
export function finishPlan(iterator){let step;do{step=iterator.next()}while(!step.done);return step.value;}
