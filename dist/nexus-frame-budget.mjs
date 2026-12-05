// Cooperative budget for optional portal preparation. Cannot preempt an
// already-running synchronous WebGL/CPU call. Foreground and urgent
// traversal always retain their original semantics.
export function createNexusFrameBudget({clock=()=>performance.now(),maxWait=64,reserveMs=3,strictEstimate=false,limitAgedPerFrame=false}={}){
 let start=clock(),target=1000/60,allowed=0,deferred=0,urgentRuns=0,agedRuns=0,workMs=0,maxMs=0,frameMs=0,waitMax=0,agedThisFrame=0,agedDeferred=0;
 const estimates=new Map(),debts=new Map();
 function beginFrame(fps=60){
  start=clock();target=1000/Math.max(30,Math.min(240,Number(fps)||60));frameMs=0;agedThisFrame=0;
  // Bound historical debts and remove old requests that stopped being relevant.
  for(const [k,d]of debts)if(start-d.last>1000)debts.delete(k);
 }
 function allow(key,{urgent=false,kind='warming'}={}){
  const now=clock(),debt=debts.get(key),age=debt?Math.max(0,now-debt.first):0;
  const estimate=estimates.get(kind)||1,remaining=target-Math.max(0,now-start)-reserveMs;
  // Do not defer just because a task has historically been expensive if
  // the current frame still has useful time. Never defer beyond age limit.
  const fits=remaining>=Math.min(estimate,strictEstimate?Math.max(0,target-reserveMs):target*.25);
  const aged=age>=maxWait;
  if(urgent||fits||(aged&&(!limitAgedPerFrame||agedThisFrame===0))){
   allowed++;if(urgent)urgentRuns++;else if(!fits&&aged){agedRuns++;agedThisFrame++;}
   waitMax=Math.max(waitMax,age);debts.delete(key);return true;
  }
  if(aged&&limitAgedPerFrame&&agedThisFrame>0)agedDeferred++;
  if(!debt&&debts.size>=64)debts.delete(debts.keys().next().value);
  debts.set(key,{first:debt?.first??now,last:now});deferred++;
  return false;
 }
 function record(kind,ms){
  if(!Number.isFinite(ms)||ms<0)return;
  estimates.set(kind,Math.max(.05,(estimates.get(kind)??ms)*.8+ms*.2));
  workMs+=ms;frameMs+=ms;maxMs=Math.max(maxMs,ms);
 }
 return {beginFrame,allow,record,clear(){debts.clear();estimates.clear();},stats:()=>({
  nexusBudgetTargetMs:target,nexusBudgetAllowed:allowed,nexusBudgetDeferred:deferred,nexusBudgetUrgent:urgentRuns,nexusBudgetAged:agedRuns,nexusBudgetAgedDeferred:agedDeferred,nexusBudgetWorkMs:workMs,nexusBudgetFrameWorkMs:frameMs,nexusBudgetMaxMs:maxMs,nexusBudgetWaitMaxMs:waitMax,nexusBudgetDebts:debts.size
 })};
}
