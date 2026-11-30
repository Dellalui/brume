// Keep the old quiet/max delay. During sustained camera-only movement a
// small checkpoint is allowed. By default follow it with a full quiet
// save; an explicitly verified camera-only workload may patch on quiet too.
// Any world edit dominates camera-only requests.
export function createSaveQueue(flush,{clock=()=>performance.now(),setTimer=setTimeout,clearTimer=clearTimeout,canPatch=()=>false,canPatchQuiet=()=>false,quietMs=300,maxMs=1000}={}){
 let timer=null,started=null,last=null,cameraOnly=false;
 function cancel(){if(timer!==null)clearTimer(timer);timer=null;started=last=null;cameraOnly=false;}
 function queue(viewOnly=false){
  const now=clock();
  if(started===null){started=now;cameraOnly=viewOnly===true;}else if(viewOnly!==true)cameraOnly=false;
  last=now;if(timer!==null)clearTimer(timer);
  timer=setTimer(()=>{
   const now=clock(),moving=now-started>=maxMs-1&&now-last<quietMs-1,patch=cameraOnly&&(moving||canPatchQuiet())&&canPatch();
   cancel();flush(patch);
   // Quiet patches must not create a new periodic timer by themselves.
   if(patch&&moving)queue(true);
  },Math.max(0,Math.min(quietMs,maxMs-(now-started))));
 }
 return {queue,cancel};
}
