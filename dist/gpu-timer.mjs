// Optional WebGL2 timer queries. Never wait for the GPU or read back pixels.
export function createGpuTimer(renderer,{maxPending=8,clock=()=>performance.now(),slowMs=2}={}){
 let gl=null,ext=null,active=null,pending=[],results=[],status='off',enabled=false,dropped=0;
 let cooldown=0,skipFrame=false,slowPolls=0,skippedPolls=0,pollMs=0,backoff=0;
 function remove(q){try{gl?.deleteQuery(q)}catch{}}
 function clear(){
  if(active){try{gl.endQuery(ext.TIME_ELAPSED_EXT)}catch{}remove(active.query);active=null}
  for(const p of pending)remove(p.query);pending=[];results=[];
 }
 function setEnabled(on){
  on=!!on;if(on===enabled)return;
  enabled=on;clear();cooldown=0;skipFrame=false;backoff=0;
  if(!on){status='off';gl=ext=null;return}
  try{gl=renderer.getContext?.();ext=gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');status=ext&&typeof gl.createQuery==='function'?'ready':'unsupported'}
  catch{status='unsupported'}
 }
 function fail(){clear();status='error'}
 function poll(){
  skipFrame=false;pollMs=0;
  if(!enabled||status!=='ready')return;
  if(cooldown>0){cooldown--;skipFrame=true;skippedPolls++;return;}
  if(!pending.length)return;
  const start=clock();
  try{
   if(gl.isContextLost?.()){fail();return}
   if(gl.getParameter(ext.GPU_DISJOINT_EXT)){dropped+=pending.length;for(const p of pending)remove(p.query);pending=[];results=[];return}
   while(pending.length&&gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE)){
    const p=pending.shift(),ns=gl.getQueryParameter(p.query,gl.QUERY_RESULT);remove(p.query);
    if(Number.isFinite(ns)&&ns>=0)results.push({frame:p.frame,ms:ns/1e6,shadows:p.shadows});
    else dropped++;
   }
  }catch{fail()}
  finally{
   pollMs=clock()-start;
   // Some drivers stall even on nominally non-blocking query reads.
   // Reduce capture sampling only, never game rendering or simulation.
   if(pollMs>slowMs){slowPolls++;backoff=Math.min(60,Math.max(8,backoff*2));cooldown=backoff;skipFrame=true;}
   else backoff=Math.floor(backoff/2);
  }
 }
 function begin(frame,shadows=false){
  if(status!=='ready'||active||skipFrame)return false;
  if(pending.length>=maxPending){dropped++;return false}
  let query;try{query=gl.createQuery();if(!query){dropped++;return false}gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active={query,frame,shadows:!!shadows};return true}catch{if(query)remove(query);fail();return false}
 }
 function end(){if(!active)return;try{gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);active=null}catch{fail()}}
 return {setEnabled,poll,begin,end,take(){const a=results;results=[];return a},stats:()=>({gpuTimerStatus:status,gpuQueriesPending:pending.length,gpuQueriesDropped:dropped,gpuPollMs:pollMs,gpuPollSlow:slowPolls,gpuPollSkipped:skippedPolls}),dispose(){setEnabled(false);clear()}};
}
