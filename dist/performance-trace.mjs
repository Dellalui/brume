import {measuredFrameInterval} from './frame-meter.mjs';
// Bounded, opt-in capture. No scene objects, map contents or asset URLs
// are retained. Numeric counters are kept at native frame granularity.
export const PROFILER_LIMIT=7200;
const eventKeys=['terrainBuilds','terrainReuses','terrainPreloads','streamPrepared','streamThrottled','streamImpactRetained','streamImpactDeferred','impactVisualSubmissions','impactVisualOver20ms','impactMeshBuilds','impactMeshReuses','impactMeshPoolEvictions','nearSectorPreparedReuses','nearSurfacePlanHits','groundJournalReuses','groundJournalBuilds','nearSectorPatches','nearSectorRetiredDisposals','nearSurfaceChunkPacks','nearSurfaceChunkPackHits','nearSurfacePartialInstances','nearSurfacePartialBytes','nearSectorBuilds','nearSectorReuses','nearSectorCommits','nearSectorDiscarded','nearVegetationPlanSlices','nearVegetationPlanCommits','nearVegetationPlanFallbacks','nearVegetationPlanDiscards','nearVegetationInstanceWrites','nearVegetationBatchReuses','horizonSectorBuilds','horizonSectorReuses','horizonSectorCommits','horizonSectorDiscarded','horizonBuilds','horizonWorkerSubmitted','horizonWorkerSnapshotFulls','horizonWorkerSnapshotReuses','streamGroundIndexReuses','streamGroundIndexBuilds','horizonWorkerCompleted','horizonWorkerFallbacks','horizonRefreshSubmitted','horizonRefreshPublished','horizonRefreshIntermediate','horizonRefreshPreemptions','horizonForegroundYields','portalViewRenders','portalViewFailures','chunkWorkerSubmitted','chunkWorkerCompleted','chunkWorkerApplied','chunkWorkerDiscarded','chunkWorkerFailures','reliefBuilds','reliefSectorBuilds','reliefSectorHits','reliefSlabBuilds','reliefSlabHits','projectileIndexBuilds','projectileIndexImpactReuses','projectileIndexBuildMs','projectileTraces','projectileCells','projectileObjectTests','gpuPollSlow','gpuPollSkipped','liquidFrontierBuilds','liquidFrontierPatches','liquidFrontierChecks','liquidSolves','liquidWorkerSubmitted','liquidWorkerCompleted','liquidWorkerDropped','liquidWorkerPublished','liquidWorkerProofReuses','liquidWorkerFallbacks','liquidRemoteReuses','liquidStableResults','liquidRemovalReuses','liquidAtomicSwaps','liquidAtomicCancels','vegetationDependencyChecks','vegetationDependencyHits','horizonVegetationCandidateBuilds','reliefWorkerCompleted','reliefWorkerFallbacks','reliefUploadSectors','occlusionBuilds','impactJournalAccepted','impactJournalRejected','manualJournalAccepted','manualJournalRejected','manualJournalMerged','occlusionFinalColumnPatches','occlusionGridPromotions','waterOccupancyLocalPatches','waterOccupancyLocalColumns','waterOccupancyFullBuilds','horizonTerrainJournalHits','horizonTerrainKeyScans','saveFullSends','saveDeltaSends','saveDeltaFallbacks','savePackedGraphs','savePackedGraphBytes','historySparseBuilds','historySparseHits','historySparsePatchedKeys','historySparseResets','historySparseDeltaKeys','liquidBuilds','shadowUpdates','localShadowUpdates','surfacePreflightSectors','surfacePreflightEstimatedBytes','surfacePreflightFailures','treeLODCacheEvictions','horizonFoliageWorkerSubmitted','horizonFoliageWorkerCompleted','horizonFoliageWorkerFallbacks','horizonFoliagePublished','horizonFoliageSectorReuses','horizonFoliageSectorDiscarded','horizonProxyForestReuses','horizonProxyRebuilds','horizonProxyPlanSlices','horizonProxyPlanCommits','horizonProxyPlanFallbacks','horizonProxyPlanDiscards','earthMeshesPrepared','earthMeshesReused','horizonProxySignatureReads','horizonProxySignatureHits','horizonProxyBatchReuses','horizonProxyBatchBuilds','horizonProxyInstanceWrites','horizonFoliageSignatureReads','horizonFoliageSignatureHits','horizonVegetationBatchReuses','horizonVegetationBatchBuilds','horizonVegetationInstanceWrites','horizonVegetationPlanSlices','horizonVegetationPlanCommits','horizonVegetationPlanFallbacks','horizonVegetationPlanDiscards','horizonWorkerSectorReuses','horizonWorkerTransferBytes','horizonForestAdaptiveSwitches','forestModelsPrepared','forestModelsReused','forestModelsCold','spriteUploads','bufferResizes'];
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function percentile(values,p){
 if(!values.length)return null;const a=values.slice().sort((x,y)=>x-y);return a[Math.max(0,Math.min(a.length-1,Math.ceil(a.length*p)-1))];
}
export function summarizeFrames(frames){
 const intervals=frames.map(f=>f.interval).filter(finite),cpu=frames.map(f=>f.cpu).filter(finite),gpu=frames.map(f=>f.gpu).filter(finite);
 const avg=a=>a.length?a.reduce((n,v)=>n+v,0)/a.length:null;
 const interval=avg(intervals);intervals.sort((a,b)=>a-b);cpu.sort((a,b)=>a-b);gpu.sort((a,b)=>a-b);
 const at=(a,p)=>a.length?a[Math.max(0,Math.ceil(a.length*p)-1)]:null;
 const low=p=>{if(!intervals.length)return null;const t=avg(intervals.slice(-Math.max(1,Math.floor(intervals.length*p))));return t>0?1000/t:null;};
 return {count:frames.length,intervalCount:intervals.length,gpuCount:gpu.length,fps:interval>0?1000/interval:null,low1Fps:low(.01),low01Fps:low(.001),avgCPU:avg(cpu),avgGPU:avg(gpu),p50:at(intervals,.5),p95:at(intervals,.95),p99:at(intervals,.99),worst:intervals.at(-1)??null,cpuP95:at(cpu,.95),gpuP95:at(gpu,.95)};
}
export function createPerformanceTrace({limit=PROFILER_LIMIT,clock=()=>performance.now(),observe=globalThis.PerformanceObserver}={}){
 limit=Math.max(1,Math.min(PROFILER_LIMIT,Math.floor(limit)||PROFILER_LIMIT));
 let ring=new Array(limit),head=0,size=0,byFrame=new Map(),last=null,enabled=false,paused=false,started=null,observer=null,events=[],maxEvent=240,revision=0;
 function stopObserver(){observer?.disconnect();observer=null}
 function addEvent(event){if(!enabled||paused)return;events.push(event);revision++;if(events.length>maxEvent)events.shift()}
 function observeLong(){
  if(!observe)return;
  try{
   const supported=observe.supportedEntryTypes||[],type=supported.includes('long-animation-frame')?'long-animation-frame':supported.includes('longtask')?'longtask':null;
   if(!type)return;
   observer=new observe(list=>{for(const e of list.getEntries())if(e.startTime>=started)addEvent({type,start:e.startTime,duration:e.duration,blocking:finite(e.blockingDuration)?e.blockingDuration:null})});
   observer.observe({type,buffered:false});
  }catch{stopObserver()}
 }
 function reset(){ring=new Array(limit);head=size=0;byFrame.clear();last=null;events=[];started=clock();revision++}
 function configure(on){
  on=!!on;if(on===enabled)return;enabled=on;stopObserver();paused=false;last=null;revision++;if(on){if(started===null)started=clock();observeLong()}
 }
 function pause(on){paused=!!on;last=null;revision++;if(paused)stopObserver();else if(enabled&&!observer)observeLong();return paused}
 function record(now,cpu,stats={},context={},requestedAt=null){
  if(!enabled||paused||!finite(now)||!finite(cpu))return;
  const gap=last&&now>last.now?now-last.now:null;
  // The timestamp is taken after rendering: a slow current frame is part
  // of the gap, not idle time. Preserve it even above the idle cutoff.
  const interval=measuredFrameInterval(last?.now,now,cpu,requestedAt);
  if(gap!==null&&gap>600)addEvent({type:'Interruption entre frames (repos ou blocage)',start:last.now,duration:gap});
  const counters={},phases={},delta={};
  for(const k in stats)if(Object.hasOwn(stats,k)){const v=stats[k];if(finite(v))counters[k]=v;else if(typeof v==='boolean')counters[k]=Number(v)}
  const source=stats.phaseMs||{};for(const k in source)if(Object.hasOwn(source,k)){const v=source[k];if(finite(v)&&v>=0)phases[k]=v;}
  if(last)for(const k of eventKeys){const v=counters[k],old=last.counters[k];if(finite(v)&&finite(old)&&v>old)delta[k]=v-old}
  const f={now,cpu,interval,gpu:null,gpuShadows:null,frame:finite(stats.profileFrame)?stats.profileFrame:null,counters,phases,delta,context:{...(typeof context.stressStage==='string'?{stressStage:context.stressStage,stressMap:context.stressMap}:{}),objects:finite(context.objects)?context.objects:null,forestAdded:finite(context.forestAdded)?context.forestAdded:0,version:finite(context.version)?context.version:null,mode:typeof context.mode==='string'?context.mode:null,forestLOD:typeof context.forestLOD==='string'?context.forestLOD:null,forestClusters:typeof context.forestClusters==='string'?context.forestClusters:null,blockMesh:typeof context.blockMesh==='string'?context.blockMesh:null,terrainMesh:typeof context.terrainMesh==='string'?context.terrainMesh:null,terrainOcclusion:typeof context.terrainOcclusion==='string'?context.terrainOcclusion:null,horizon:typeof context.horizon==='string'?context.horizon:null,waterReflection:typeof context.waterReflection==='string'?context.waterReflection:null,waterDecor:typeof context.waterDecor==='string'?context.waterDecor:null,waterReflectionRate:typeof context.waterReflectionRate==='string'?context.waterReflectionRate:null,waterReflectionSharpness:typeof context.waterReflectionSharpness==='string'?context.waterReflectionSharpness:null,waterReflectionCrop:typeof context.waterReflectionCrop==='string'?context.waterReflectionCrop:null,waterReflectionMethod:typeof context.waterReflectionMethod==='string'?context.waterReflectionMethod:null}};
  if(size===limit){const old=ring[head];if(old.frame!==null&&byFrame.get(old.frame)===old)byFrame.delete(old.frame)}else size++;
  ring[head]=f;head=(head+1)%limit;if(f.frame!==null)byFrame.set(f.frame,f);last=f;revision++;return f;
 }
 function gpuSamples(samples){if(!enabled||paused)return;for(const s of samples||[]){const f=byFrame.get(s.frame);if(f&&finite(s.ms)&&s.ms>=0){f.gpu=s.ms;f.gpuShadows=!!s.shadows;revision++}}}
 function frames(){const a=[];for(let i=0;i<size;i++)a.push(ring[(head-size+i+limit)%limit]);return a}
 function window(seconds=30){const end=ring[(head-1+limit)%limit]?.now??clock(),cutoff=end-seconds*1000,a=[];for(let i=0;i<size;i++){const f=ring[(head-1-i+limit)%limit];if(f.now<cutoff)break;a.push(f);}return a.reverse();}
 function report({seconds=60,threshold=33.3,metadata={}}={}){
  const all=frames(),visible=window(seconds),slow=all.filter(f=>(f.interval??0)>=threshold||f.cpu>=threshold||(f.gpu??0)>=threshold).sort((a,b)=>Math.max(b.interval||0,b.cpu,b.gpu||0)-Math.max(a.interval||0,a.cpu,a.gpu||0)).slice(0,100);
  // A capture may contain successive experiments or resumed recordings.
  // Retain the complete trace but label its window and each contiguous
  // setting segment, so historical spikes cannot be confused with the
  // active mode's summary.
  const segments=[];let run=[],runKey=null;
  function publish(){if(!run.length)return;segments.push({forestLOD:run[0].context.forestLOD,forestClusters:run[0].context.forestClusters,blockMesh:run[0].context.blockMesh,terrainMesh:run[0].context.terrainMesh,terrainOcclusion:run[0].context.terrainOcclusion,horizon:run[0].context.horizon,waterReflection:run[0].context.waterReflection,waterDecor:run[0].context.waterDecor,waterReflectionRate:run[0].context.waterReflectionRate,waterReflectionSharpness:run[0].context.waterReflectionSharpness,waterReflectionCrop:run[0].context.waterReflectionCrop,waterReflectionMethod:run[0].context.waterReflectionMethod,startFrame:run[0].frame,endFrame:run.at(-1).frame,start:run[0].now,end:run.at(-1).now,summary:summarizeFrames(run)});run=[];}
  for(const f of all){const k=JSON.stringify([f.context.forestLOD,f.context.forestClusters,f.context.blockMesh,f.context.terrainMesh,f.context.terrainOcclusion,f.context.horizon,f.context.waterReflection,f.context.waterDecor,f.context.waterReflectionRate,f.context.waterReflectionSharpness,f.context.waterReflectionCrop,f.context.waterReflectionMethod]);if(run.length&&(k!==runKey||f.interval===null))publish();runKey=k;run.push(f);}
  publish();
  return {schema:1,generatedAt:new Date().toISOString(),metadata,limit,threshold,summary:summarizeFrames(visible),summaryWindow:{seconds,startFrame:visible[0]?.frame??null,endFrame:visible.at(-1)?.frame??null},segments,spikes:slow,browserEvents:events.slice(),frames:all};
 }
 return {configure,pause,reset,breakFrame(){last=null;},record,gpuSamples,frames,window,latest:()=>size?ring[(head-1+limit)%limit]:undefined,report,addEvent,enabled:()=>enabled,paused:()=>paused,count:()=>size,events:()=>events.slice(),revision:()=>revision,dispose(){stopObserver();enabled=false;reset()}};
}
