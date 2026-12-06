// One additional scene residency, shared GPU, no duplicate campaign.
// The caller supplies real scene preparation; this module owns lifetime,
// epoch checks, scheduling and atomic handoff, independently of WebGL.
import {portalRegionCoversExit} from './portal-visuals.mjs';
import {portalObservationKey} from './portals.mjs';
import {usesBlockTrees} from './voxel-tree.mjs';
import {sphereHorizon,sphereDetailDistance} from './rift-view-distance.mjs';
// Organic V5 destinations initially show only the exact near window and a
// small horizon. The foreground scheduler expands it after promotion.
export function portalPreviewHorizon(map,opts,observation=null,sphereRadius=0){
 if(sphereRadius>0&&!observation)return sphereHorizon(map,opts);
 if(Math.max(map.width,map.height)<=64)return 0;
 if(opts.mode!=='mj'||observation||map.terrainGenerator?.version===5&&!usesBlockTrees(map))return 64;
 return opts.localVideo?.horizon==='off'?64:Math.min(128,Math.max(64,(Number(opts.localVideo?.horizon)||32)*16));
}
export function portalArrivalReady(state,map){
 if(state?.map!==map||!state.region)return false;
 const near=map.terrainGenerator?.version===5&&!usesBlockTrees(map)?state.nearReady??state.ready:state.ready;
 return !!near&&(!state.eye||portalRegionCoversExit(state.region,map,state.eye.x,state.eye.z));
}
const revision=m=>[m.blockRevision||0,m.buildRevision||0,m.forestRevision||0,m.editLevel||0,m.width,m.height].join(':');

// Terrain epochs describe a map's content, not the player's chart. Keep
// each map's epoch when switching between already resident scenes. The
// active map continues to increment its own epoch on every real edit.
export function createPortalEpochs(){
 const epochs=new WeakMap();
 function remember(map,epoch){epochs.set(map,{epoch,revision:revision(map)});}
 function forMap(map,active,activeEpoch){
  remember(active,activeEpoch);
  if(map===active)return activeEpoch;
  const old=epochs.get(map),rev=revision(map);
  if(old?.revision===rev)return old.epoch;
  const epoch=Math.max(activeEpoch+1,(old?.epoch??-1)+1);
  epochs.set(map,{epoch,revision:rev});return epoch;
 }
 return {remember,forMap};
}
// Match presentation inputs without including the transient camera,
// portal resolution, or foreground/preview region radius.
const viewKey=(m,o)=>JSON.stringify([m.renderSettings,m.environment,m.lighting,m.blockLighting,m.showUpper,m.hideRoofs,o.mode,o.building,o.showGrid,o.localVideo?.horizon,o.localVideo?.lod,o.localVideo?.forestLOD,o.localVideo?.forestClusters,o.localVideo?.terrainMesh,o.localVideo?.blockMesh,o.localVideo?.waterDecor,o.localVideo?.shadowDistance]);

const emptyPreparePhases=()=>({portalPrepStreamMs:0,portalPrepGroundMs:0,portalPrepHorizonMs:0,portalPrepOcclusionMs:0,portalPrepReliefMs:0,portalPrepObjectsMs:0,portalPrepLightsMs:0,portalPrepEntryMs:0,portalPrepCameraMs:0,portalPrepDisposeMs:0,portalPrepLiquidMs:0,portalPrepReliefIndexMs:0,portalPrepEnvironmentMs:0,portalPrepSetupMs:0,portalPrepLightBuildMs:0,portalPrepRenderMs:0,portalPrepOtherMs:0});
export function createPortalScenePool(primary,{make,prepare,clock=()=>performance.now(),idleMs=15000,onError=()=>{},warmGpu=null,frameBudget=null}){
 let active=primary,spare=null,requested=null,touched=-Infinity,lastPrepared=-Infinity,preparationKey='',disposed=false,retryMap=null,retryAt=-Infinity;
 let retained=null,foreground=null,retainedHits=0,prepareCalls=0,prepareMs=0,prepareMaxMs=0,prepareWaitingCalls=0,preparePhases=emptyPreparePhases(),gpuStatus=null,stableCapture=null,spareObservation='',residentRequest=null;
 const covers=(s,map,p)=>s?.map===map&&(s.region?.terrainView||s.region)?.cell(p.x,p.z)&&s.revision===revision(map);
 const arrivalCovers=(s,map,p)=>covers(s,map,p)&&portalRegionCoversExit(s.region,map,p.x,p.z);
 function discard(){spare?.dispose?.();spare=null;retained=null;gpuStatus=null;stableCapture=null;spareObservation='';residentRequest=null;requested=null;preparationKey='';lastPrepared=-Infinity;}
 function begin(opts){
  requested=null;prepareMs=0;preparePhases=emptyPreparePhases();foreground={map:opts.map,epoch:opts.terrainEpoch,key:viewKey(opts.map,opts)};
  const s=spare?.portalSnapshot(),current=active.portalSnapshot();
  // On a manual/cold switch, free the old secondary before allocating
  // the new foreground geometry. A warm promotion already owns opts.map.
  const allowed=opts.mode==='mj'?opts.portalWorldMaps:[...(opts.portalViews?.values()||[])].map(v=>v.map);
  if(spare&&(current?.map&&current.map!==opts.map||clock()-touched>idleMs||s?.map&&allowed&&!allowed.includes(s.map)))discard();
 }
 function captureMatches(state){
  return !!(stableCapture&&stableCapture.core===spare&&stableCapture.map===state?.map&&stableCapture.epoch===state?.epoch&&stableCapture.revision===state?.revision&&stableCapture.region===state?.region&&stableCapture.scene===state?.scene&&stableCapture.observationKey===spareObservation&&stableCapture.visibilityVersion===(state?.map?.portalViewVisibilityVersion||0));
 }
 function rememberCapture(state){stableCapture={core:spare,map:state.map,epoch:state.epoch,revision:state.revision,region:state.region,scene:state.scene,observationKey:spareObservation,visibilityVersion:state.map?.portalViewVisibilityVersion||0};}
 function warmed(state,eye,opts,parked=false,sphere=false){
  if(state)state={...state,observationKey:spareObservation};
  if(!captureMatches(state))stableCapture=null;
  // Readiness for the initial publication and traversal is strict. Once
  // this exact resident scene/region/revision has completed, normal
  // background maintenance need not interrupt optical rendering.
  if(!state?.ready){gpuStatus=null;return state?{...state,captureAvailable:captureMatches(state)||sphere&&(state.opticalNearReady??state.nearReady)===true,handoffReady:false}:state;}
  if(!warmGpu){rememberCapture(state);return {...state,retained:parked,captureAvailable:true};}
  const status=warmGpu(state,eye,{player:opts.mode!=='mj'||!!spareObservation,retained:parked});gpuStatus={...status,core:spare,map:state.map,epoch:state.epoch,revision:state.revision,region:state.region};
  if(status.captureReady)rememberCapture(state);
  return {...state,retained:parked,ready:state.ready&&status.captureReady,warmupProgress:status.progress,handoffReady:status.handoffReady,captureAvailable:captureMatches(state)||sphere&&(state.opticalNearReady??state.nearReady)===true};
 }
 function sameGpuState(state){return !!(gpuStatus&&gpuStatus.core===spare&&gpuStatus.map===state?.map&&gpuStatus.epoch===state?.epoch&&gpuStatus.revision===state?.revision&&gpuStatus.region===state?.region);}
 function warmedFor(state){return !warmGpu||sameGpuState(state)&&gpuStatus.handoffReady;}
 function request({map,eye,exit,opts,quality,observation=null,urgent=true,sphereRadius=0}){
  const player=opts.mode!=='mj',observationKey=portalObservationKey(observation);
  if(disposed||!map||!exit||!eye||player&&![...(opts.portalViews?.values()||[])].some(v=>v.map===map))return null;
  if(requested&&(requested.map!==map||requested.observationKey!==observationKey))return null;
  const now=clock();touched=now;
  if(retryMap===map&&now<retryAt)return null;
  if(!spare){try{spare=make();}catch{spare=null;}if(!spare||spare.error){discard();retryMap=map;retryAt=now+2000;return null;}}
  const epoch=opts.portalTerrainEpoch?.(map)??(opts.terrainEpoch+(map===opts.map?0:1));
  const parked=spare.portalSnapshot();
  // Returning through a nearby portal must not shrink or rebuild the
  // world just left. Reuse its exact already-uploaded foreground region
  // and horizon as long as both content and presentation still match.
  if(!sphereRadius&&!observation&&retained?.core===spare&&retained.map===map&&retained.epoch===epoch&&retained.key===viewKey(map,opts)&&parked?.ready&&covers(parked,map,exit)&&portalRegionCoversExit(parked.region,map,exit.x,exit.z)&&parked.epoch===epoch){
   requested={map,key:'retained',observationKey:''};retainedHits++;return warmed(parked,eye,opts,true);
  }
  retained=null;
  // A bounded near window centered on the destination, never the entire
  // second map or a far-away transformed eye outside its playable bounds.
  const far=sphereRadius>0&&!observation?sphereDetailDistance(map,opts,sphereRadius):Math.max(16,Math.min(map.renderSettings?.far??80,observation?48:32));
  // A moving observation uses a bounded resident working set. Don't
  // recenter it just because the watched actor crossed a chunk boundary.
  const reuse=(observation||sphereRadius>0)&&residentRequest?.map===map&&residentRequest.epoch===epoch&&residentRequest.observationKey===observationKey&&residentRequest.far===far&&portalRegionCoversExit(residentRequest.region,map,exit.x,exit.z,20);
  const region=reuse?residentRequest.region:spare.portalRegion(map,exit,far);
  const horizon=portalPreviewHorizon(map,opts,observation,sphereRadius);
  const key=JSON.stringify([map.id,epoch,revision(map),region.key,horizon,observationKey,map.portalViewActorVersion||0,opts.localVideo?.lod,opts.localVideo?.forestLOD,opts.localVideo?.forestClusters,opts.localVideo?.terrainMesh,opts.localVideo?.blockMesh]);
  if(requested&&requested.key!==key){
   const s=spare.portalSnapshot();return covers(s,map,exit)&&s.epoch===epoch&&spareObservation===observationKey?{...s,observationKey,ready:s.ready&&(!warmGpu||sameGpuState(s)&&gpuStatus.captureReady),handoffReady:!warmGpu||sameGpuState(s)&&gpuStatus.handoffReady,captureAvailable:captureMatches(s)||sphereRadius>0&&(s.opticalNearReady??s.nearReady)===true}:null;
  }
  requested={map,key,observationKey};
  const old=spare.portalSnapshot(),same=old?.map===map&&old.epoch===epoch&&preparationKey===key;
  if(!same&&!(spareObservation===observationKey&&residentRequest?.region===region&&old?.epoch===epoch&&captureMatches(old)))stableCapture=null;
  // Geometry refresh is independent of perspective. The caller renders
  // the current transformed eye every frame, even between prep slices.
  const due=!same||now-lastPrepared>=(old?.preparing?16:old?.ready?(observation?750:250):55);
  const kind=!same?'cold':old?.ready?'refresh':'warming';
  if(due&&frameBudget&&!frameBudget.allow(map.id,{urgent,kind})){
   // Do not expose a snapshot for a different request just because work
   // was deferred. A stable same-request capture remains usable.
   return same&&covers(old,map,exit)?warmed(old,eye,opts,false,sphereRadius>0):null;
  }
  if(due){
   const before=clock();prepareCalls++;let timing=null;
   try{timing=prepare(spare,{map,eye,region,horizon,epoch,opts,observation});spareObservation=observationKey;residentRequest={map,epoch,observationKey,region,far};preparationKey=key;lastPrepared=clock();}
   catch(error){discard();retryMap=map;retryAt=now+2000;onError(error,map);return null;}
   finally{const elapsed=clock()-before;frameBudget?.record(kind,elapsed);prepareMs+=elapsed;prepareMaxMs=Math.max(prepareMaxMs,elapsed);const snapshot=spare?.portalSnapshot();if(snapshot?.preparing)prepareWaitingCalls++;const phases=spare?.frameStats?.()?.phaseMs||{};preparePhases={portalPrepStreamMs:phases['streaming / préparation']||0,portalPrepGroundMs:phases.sol||0,portalPrepHorizonMs:phases.horizon||0,portalPrepOcclusionMs:phases.occlusion||0,portalPrepReliefMs:phases.relief||0,portalPrepObjectsMs:phases.objets||0,portalPrepLightsMs:phases.lumières||0,portalPrepEntryMs:phases['lecture GPU / début rendu']||0,portalPrepCameraMs:phases['caméra']||0,portalPrepDisposeMs:phases['libération maillages']||0,portalPrepLiquidMs:(phases['flux liquides']||0)+(phases['préparation liquides portail']||0),portalPrepReliefIndexMs:phases['index relief']||0,portalPrepEnvironmentMs:phases['environnement portail']||0,portalPrepSetupMs:timing?.setupMs||0,portalPrepLightBuildMs:timing?.lightBuildMs||0,portalPrepRenderMs:timing?.renderMs||0,portalPrepOtherMs:Math.max(0,elapsed-(timing?.setupMs||0)-Object.values(phases).reduce((sum,n)=>sum+(Number.isFinite(n)?n:0),0))};}
  }
  const s=spare.portalSnapshot();
  return covers(s,map,exit)&&s.epoch===epoch?warmed(s,eye,opts,false,sphereRadius>0):null;
 }
 function secondaryLiquidStats(){
  const stats=spare?.frameStats?.()||{};
  return {portalLiquidWorkerColdRequests:stats.liquidWorkerColdRequests||0,portalLiquidWorkerColdPublished:stats.liquidWorkerColdPublished||0,portalLiquidWorkerColdFallbacks:stats.liquidWorkerColdFallbacks||0,portalLiquidWorkerPending:stats.liquidWorkerPending||0,portalLiquidWorkerPostMaxMs:stats.liquidWorkerPostMaxMs||0,portalLiquidWorkerFrontierAdopted:stats.liquidWorkerFrontierAdopted||0,portalLiquidWorkerFrontierRejected:stats.liquidWorkerFrontierRejected||0,portalLiquidWorkerFrontierAdoptMaxMs:stats.liquidWorkerFrontierAdoptMaxMs||0};
 }
 function canPromote(map,position,epoch){
  if(disposed)return false;
  const current=active.portalSnapshot(),next=spare?.portalSnapshot();
  return arrivalCovers(current,map,position)&&current.ready&&current.epoch===epoch||!spareObservation&&arrivalCovers(next,map,position)&&next.ready&&next.epoch===epoch&&warmedFor(next);
 }
 function promote(map,position,epoch){
  if(disposed)return false;
  const current=active.portalSnapshot();
  if(arrivalCovers(current,map,position)&&current.ready&&current.epoch===epoch)return true;
  const next=spare?.portalSnapshot();
  if(spareObservation||!arrivalCovers(next,map,position)||!next.ready||next.epoch!==epoch||!warmedFor(next))return false;
  active.setPortalActive(false);const previous=active;active=spare;spare=previous;
  retained=current?.ready&&foreground?.map===current.map&&foreground.epoch===current.epoch?{core:previous,map:current.map,epoch:current.epoch,key:foreground.key}:null;
  active.setPortalActive(true,true);gpuStatus=null;stableCapture=null;spareObservation='';residentRequest=null;touched=clock();preparationKey='';lastPrepared=-Infinity;requested=null;return true;
 }
 return {get active(){return active;},begin,request,canPromote,promote,warming:map=>{const s=spare?.portalSnapshot();return !!(s?.map===map&&s.preparing&&residentRequest?.map===map&&!spareObservation||gpuStatus&&gpuStatus.core===spare&&gpuStatus.map===map&&!gpuStatus.handoffReady&&!gpuStatus.failed);},stats:()=>({portalSecondaryScenes:Number(!!spare),portalSecondaryReady:Number(!!spare?.portalSnapshot()?.ready),portalSecondaryChunks:spare?.portalSnapshot()?.region?.chunks?.size||0,portalRetainedHits:retainedHits,portalPrepareCalls:prepareCalls,portalPrepareMs:prepareMs,portalPrepareMaxMs:prepareMaxMs,portalPrepareWaitingCalls:prepareWaitingCalls,portalInitialWaiting:Number(!!spare?.portalSnapshot()?.preparing),...preparePhases,...secondaryLiquidStats()}),dispose(){if(disposed)return;disposed=true;discard();active.dispose();}};
}
