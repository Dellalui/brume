// One additional scene residency, shared GPU, no duplicate campaign.
// The caller supplies real scene preparation; this module owns lifetime,
// epoch checks, scheduling and atomic handoff, independently of WebGL.
export function createPortalScenePool(primary,{make,prepare,clock=()=>performance.now(),idleMs=15000,onError=()=>{}}){
 let active=primary,spare=null,requested=null,touched=-Infinity,lastPrepared=-Infinity,preparationKey='',disposed=false,retryMap=null,retryAt=-Infinity;
 const revision=m=>[m.blockRevision||0,m.buildRevision||0,m.forestRevision||0,m.editLevel||0,m.width,m.height].join(':');
 const covers=(s,map,p)=>s?.map===map&&(s.region?.terrainView||s.region)?.cell(p.x,p.z)&&s.revision===revision(map);
 function discard(){spare?.dispose?.();spare=null;requested=null;preparationKey='';lastPrepared=-Infinity;}
 function begin(opts){
  requested=null;
  const s=spare?.portalSnapshot(),current=active.portalSnapshot();
  // On a manual/cold switch, free the old secondary before allocating
  // the new foreground geometry. A warm promotion already owns opts.map.
  if(spare&&(current?.map&&current.map!==opts.map||clock()-touched>idleMs||s?.map&&opts.portalWorldMaps&&!opts.portalWorldMaps.includes(s.map)))discard();
 }
 function request({map,eye,exit,opts,quality}){
  if(disposed||opts.mode!=='mj'||!map||!exit||!eye)return null;
  if(requested&&requested.map!==map)return null;
  const now=clock();touched=now;
  if(retryMap===map&&now<retryAt)return null;
  if(!spare){try{spare=make();}catch{spare=null;}if(!spare||spare.error){discard();retryMap=map;retryAt=now+2000;return null;}}
  const epoch=opts.terrainEpoch+(map===opts.map?0:1);
  // A bounded near window centered on the destination, never the entire
  // second map or a far-away transformed eye outside its playable bounds.
  const far=Math.max(16,Math.min(map.renderSettings?.far??80,32));
  const region=spare.portalRegion(map,exit,far);
  const desiredHorizon=opts.localVideo?.horizon==='off'?0:Math.min(128,Math.max(0,(Number(opts.localVideo?.horizon)||32)*16));
  const horizon=Math.max(map.width,map.height)<=64?0:Math.min(desiredHorizon,['minimal','low'].includes(quality)?64:128);
  const key=JSON.stringify([map.id,epoch,revision(map),region.key,horizon,map.environment,map.lighting,opts.localVideo?.lod,opts.localVideo?.forestLOD,opts.localVideo?.terrainMesh,opts.localVideo?.blockMesh]);
  if(requested&&requested.key!==key){
   const s=spare.portalSnapshot();return covers(s,map,exit)&&s.epoch===epoch?s:null;
  }
  requested={map,key};
  const old=spare.portalSnapshot(),same=old?.map===map&&old.epoch===epoch&&preparationKey===key;
  // Geometry refresh is independent of perspective. The caller renders
  // the current transformed eye every frame, even between prep slices.
  const due=!same||now-lastPrepared>=(old?.ready?250:55);
  if(due){
   try{prepare(spare,{map,eye,region,horizon,epoch,opts});preparationKey=key;lastPrepared=now;}
   catch(error){discard();retryMap=map;retryAt=now+2000;onError(error,map);return null;}
  }
  const s=spare.portalSnapshot();
  return covers(s,map,exit)&&s.epoch===epoch?s:null;
 }
 function canPromote(map,position,epoch){
  if(disposed)return false;
  return [active.portalSnapshot(),spare?.portalSnapshot()].some(s=>covers(s,map,position)&&s.ready&&s.epoch===epoch);
 }
 function promote(map,position,epoch){
  if(disposed)return false;
  const current=active.portalSnapshot();
  if(covers(current,map,position)&&current.ready&&current.epoch===epoch)return true;
  const next=spare?.portalSnapshot();
  if(!covers(next,map,position)||!next.ready||next.epoch!==epoch)return false;
  active.setPortalActive(false);const previous=active;active=spare;spare=previous;
  active.setPortalActive(true,true);touched=clock();preparationKey='';lastPrepared=-Infinity;requested=null;return true;
 }
 return {get active(){return active;},begin,request,canPromote,promote,stats:()=>({portalSecondaryScenes:Number(!!spare),portalSecondaryReady:Number(!!spare?.portalSnapshot()?.ready),portalSecondaryChunks:spare?.portalSnapshot()?.region?.chunks?.size||0}),dispose(){if(disposed)return;disposed=true;discard();active.dispose();}};
}
