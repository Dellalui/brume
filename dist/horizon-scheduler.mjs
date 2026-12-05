import {hasGeneratedTerrain} from './terrain-generator.mjs';
import {horizonTerrainKey} from './horizon-revisions.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
// With a V5 worker, initial loads and discontinuous jumps can stage the
// first exact local horizon behind the loading cover. Legacy/no-worker
// callers retain the synchronous fallback; ordinary flight retains its mesh.
// Cooperative work: one indivisible chunk may exceed the soft budget, but
// never start another one after the deadline or the per-frame chunk limit.
// Prefer the next chunk in front of the camera, then expand in Manhattan
// rings (four-connected waves). A missing player chunk always comes first.
export function orderChunkWaves(ids,x,y,fx=0,fy=0){
 if(ids.length<2)return ids.slice();
 const length=Math.hypot(fx,fy),dx=length>.001?fx/length:0,dy=length>.001?fy/length:0;
 const px=Math.floor(x/16),py=Math.floor(y/16),tx=Math.floor((x+16*dx)/16),ty=Math.floor((y+16*dy)/16);
 const cells=ids.map(id=>{const [cx,cy]=id.split(',').map(Number);return {id,cx,cy,player:cx===px&&cy===py,forward:(cx-px)*dx+(cy-py)*dy,dist:Math.abs(cx-tx)+Math.abs(cy-ty)}});
 const tie=(a,b)=>b.forward-a.forward||a.dist-b.dist||a.cy-b.cy||a.cx-b.cx;
 const seed=cells.filter(c=>!c.player).sort((a,b)=>a.dist-b.dist||tie(a,b))[0]||cells[0];
 const ring=c=>Math.abs(c.cx-seed.cx)+Math.abs(c.cy-seed.cy);
 return cells.sort((a,b)=>Number(b.player)-Number(a.player)||ring(a)-ring(b)||tie(a,b)).map(c=>c.id);
}
export function advanceChunkPreparation(job,prepare,clock=()=>performance.now(),budgetMs=2,maxChunks=2){
 const start=clock();let count=0;
 while(job.cursor<job.ids.length&&count<maxChunks&&(count===0||clock()-start<budgetMs)){
  prepare(job.ids[job.cursor]);job.cursor++;count++;
 }
 return job.cursor===job.ids.length;
}
// The radius is a display limit, not a command to publish every distant
// surface at once. Keep intermediate windows coherent and bound the added
// area of each stage. The last stage is exactly the requested horizon.
export function nextHorizonStage(current,target){
 if(current>=target)return target;
 const step=current<1024?256:512;
 return Math.min(target,Math.floor(current/step+1)*step);
}
let cacheSessionSerial=0;
export function createHorizonScheduler(factory,onReady=()=>{},{progressive=false,asyncForeground=false,onObsolete=()=>{},paletteWire=false}={}){
 let worker=null,unavailable=false,current=null,pending=null,ready=null,serial=0,submitted=0,completed=0,fallbacks=0,desired=null;
 let snapshotRevision=0,workerSnapshotId=null,snapshotFulls=0,snapshotReuses=0,postMs=0,postMaxMs=0;
 let cacheSession=0,cachedSectors=new Map(),sectorCacheReuses=0,sectorTransferBytes=0,paletteSavedBytes=0,paletteBatches=0,previewStarts=0,stageCommits=0,portalInitialStarts=0,portalInitialCommits=0,foregroundInitialStarts=0,foregroundInitialCommits=0,foregroundJumps=0,foregroundInitialWaitMs=0,foregroundInitialWaitMaxMs=0,movementPreemptions=0,movementRecenters=0;
 let observed=null,recentChunks=new Set(),foregroundSkipped=false,refreshSubmitted=0,refreshPublished=0,refreshIntermediate=0,refreshPreemptions=0,foregroundYields=0,refreshLatencyMs=0,refreshMaxLatencyMs=0;
 function observe(opts){
  const m=opts.map,edit=opts.impactEdit,block=m.blockRevision||0,structural=structuralBuildRevision(m),epoch=opts.terrainEpoch;
  const context=JSON.stringify([m.width,m.height,m.worldType,m.chunks.length,m.environment?.season,m.terrainGenerator,opts.localVideo?.lod,opts.localVideo?.terrainMesh]);
  const same=observed?.map===m&&observed.context===context&&observed.chunks===m.chunks&&observed.floor===m.floor&&observed.ground===m.ground&&observed.generator===m.terrainGenerator;
  const changed=!same||observed.epoch!==epoch||observed.block!==block||observed.structural!==structural;
  const verified=!!(same&&edit?.impactOnly&&edit.map===m&&edit.from===observed.epoch&&edit.to===epoch&&edit.previousBlockRevision===observed.block&&edit.previousStructuralBuildRevision===observed.structural&&edit.blockRevision===block&&edit.buildRevision===(m.buildRevision||0)&&Array.isArray(edit.changes?.groundColumns)&&edit.changes.groundColumns.length===edit.changes.ground);
  // Same revision contract as horizonTerrainKey. Unversioned callers
  // never reuse a worker snapshot. A changed reference also invalidates it.
  if(changed||!Number.isFinite(epoch))snapshotRevision++;
  if(observed?.map!==m)recentChunks.clear();
  if(changed&&!verified){if(pending?.refresh)pending.allowIntermediate=false;if(ready?.refresh)ready.allowIntermediate=false;}
  if(verified)for(const k of edit.changes.groundColumns){
   const [x,y]=k.split(',').map(Number);if(!Number.isInteger(x)||!Number.isInteger(y))continue;
   const c=Math.floor(x/16)+','+Math.floor(y/16);recentChunks.delete(c);recentChunks.add(c);
  }
  while(recentChunks.size>128)recentChunks.delete(recentChunks.values().next().value);
  observed={map:m,epoch,block,structural,context,chunks:m.chunks,floor:m.floor,ground:m.ground,generator:m.terrainGenerator};
  return !changed;
 }
 function reset(){current=pending=ready=null;cachedSectors.clear();workerSnapshotId=null;worker?.terminate();worker=null;}
 function ensure(){
  if(worker||unavailable)return worker;
  try{worker=factory?.()||null;}catch{}
  if(!worker){unavailable=true;return null;}
  const w=worker;cacheSession=++cacheSessionSerial;cachedSectors.clear();workerSnapshotId=null;
  const fail=()=>{if(worker!==w)return;unavailable=true;fallbacks++;reset();onReady();};
  w.onerror=fail;w.onmessageerror=fail;
  w.onmessage=({data})=>{
   if(worker!==w||!pending||data.id!==pending.id)return;
   // Never replace valid procedural terrain with a flat or obsolete plan.
   // Older cached workers may silently treat an unknown generator as flat.
   if(data.error||!data.plan||data.plan.generationVersion!==pending.generationVersion){fail();return;}
   const plan=data.plan;
   if(plan.sectorCacheSession!==undefined){
    if(plan.sectorCacheSession!==cacheSession||!Array.isArray(plan.packedSectors)){fail();return;}
    const next=new Map();
    for(const sector of plan.packedSectors){
     const packed=sector.reuseSignature?cachedSectors.get(sector.key):sector;
     if(!packed||sector.reuseSignature&&packed.signature!==sector.reuseSignature){fail();return;}
     next.set(sector.key,packed);
    }
    plan.packedSectors=[...next.values()];cachedSectors=next;
    sectorCacheReuses+=plan.sectorCacheReuses||0;sectorTransferBytes+=plan.sectorTransferBytes||0;paletteSavedBytes+=plan.paletteSavedBytes||0;paletteBatches+=plan.paletteBatches||0;
   }else cachedSectors.clear();
   // Only an explicit acknowledgement authorizes later map-free requests.
   // Old workers and test doubles continue receiving complete snapshots.
   workerSnapshotId=data.snapshotId===pending.snapshotId?data.snapshotId:null;
   ready={...pending,plan};pending=null;completed++;onReady();
  };
  return worker;
 }
 function select(opts,region,radius,beforePublish=()=>true,preparePending=()=>{},beforeRefresh=beforePublish){
  const m=opts.map;postMs=0;
  if(!region||!radius||!hasGeneratedTerrain(m)){if(current||worker)reset();desired=null;observed=null;recentChunks.clear();return {region,plan:null,terrainKey:null};}
  const priorDesired=desired;desired={map:m,origin:region.origin};
  const jumpLimit=Math.max(64,(m.renderSettings?.far??80)*.8),jump=priorDesired?.map===m?Math.hypot(region.origin.x-priorDesired.origin.x,region.origin.y-priorDesired.origin.y):Infinity;
  const stable=observe(opts);
  // A new visible impact gets a frame without background horizon work.
  // Never yield twice in a row or postpone a real map/context transition.
  if(stable&&opts.prioritizeImpact&&!opts.impactEdit&&!foregroundSkipped&&current?.map===m&&current.radius===radius&&current.region.cell(region.origin.x,region.origin.y)){
   foregroundSkipped=true;foregroundYields++;return {region:current.region,plan:null,terrainKey:current.key,radius:current.renderRadius??radius,foregroundYield:true};
  }
  foregroundSkipped=false;
  const key=horizonTerrainKey(opts,region,radius),capture=()=>({map:m,key,region,radius});
  // A distant visual horizon must not hold the initial nearby world hostage.
  // The actual target radius and region stay unchanged. A small coherent
  // preview uses the same generator, seam and near collision as usual.
  let bootstrapping=false;
  function bootstrap(){
   reset();onObsolete('bootstrap');current=capture();
   // An unpublished secondary scene has no foreground to preserve.
   // Do not generate even the first small horizon synchronously inside
   // the main scene's portal draw. Wait for the exact worker plan.
   if(opts.portalPreview===true&&m.terrainGenerator.version===5&&ensure()){
    current={...current,key:null,initial:true,initialKind:'portal',initialRadius:radius};portalInitialStarts++;bootstrapping=true;return true;
   }
   if(asyncForeground&&opts.portalPreview!==true&&m.terrainGenerator.version===5&&ensure()){
    const first=progressive&&radius>256?Math.min(radius,Math.max(256,(m.renderSettings?.far??80)+32)):radius;
    current={...current,key:null,initial:true,initialKind:'foreground',initialRadius:first,initialAt:performance.now()};
    foregroundInitialStarts++;if(first<radius)previewStarts++;bootstrapping=true;return true;
   }
   if(progressive&&m.terrainGenerator.version===5&&radius>=1024&&ensure()){
    const preview=Math.min(radius,Math.max(256,(m.renderSettings?.far??80)+32));
    if(preview<radius){current={...current,key:horizonTerrainKey(opts,region,preview),renderRadius:preview};previewStarts++;bootstrapping=true;return true;}
   }
   return false;
  }
  if(current?.map===m&&!current.initial&&radius>current.radius&&progressive&&m.terrainGenerator.version===5&&current.region.cell(region.origin.x,region.origin.y)){
   // A portal handoff may expand a prepared local horizon. Preserve the
   // published mesh and grow through the normal staged worker path.
   current={...current,radius,renderRadius:current.renderRadius??current.radius};
  }else if(current?.map!==m||current.radius!==radius||current.initial&&(current.initialKind==='portal'?(current.region!==region||opts.portalPreview!==true):opts.portalPreview===true)){if(!bootstrap())return {region,plan:null,terrainKey:key};}
  // Detect discontinuous jumps before staging an old ready plan. A normal
  // succession of camera chunks must not continually cancel initial work.
  if(!bootstrapping&&asyncForeground&&opts.portalPreview!==true&&m.terrainGenerator.version===5&&current?.map===m&&priorDesired?.map===m&&jump>jumpLimit&&!current.region.cell(region.origin.x,region.origin.y)){
   if(!bootstrap()){fallbacks++;return {region,plan:null,terrainKey:key};}foregroundJumps++;
  }
  if(!ensure()){current=capture();return {region,plan:null,terrainKey:key};}
  let plan=null,preparing=false,publishedRefresh=false;
  const displayed=()=>current.renderRadius??radius;
  const currentTerrainKey=()=>horizonTerrainKey(opts,current.region,displayed());
  let refreshNeeded=!current.initial&&m.terrainGenerator.version===5&&currentTerrainKey()!==current.key;
  // Do not wait for a huge expanding horizon or another camera window to
  // finish when its currently visible terrain has been destroyed.
  if(refreshNeeded&&(pending&&!pending.refresh||ready&&!ready.refresh)){
   worker?.terminate();worker=null;pending=ready=null;cachedSectors.clear();refreshPreemptions++;
   if(!ensure()){current=capture();return {region,plan:null,terrainKey:key};}
  }
  // A larger visual ring must not starve the detailed window while flying.
  // Keep the published radius, and cancel only an expansion that no longer
  // covers the camera. Never repeatedly cancel a same-radius recenter.
  const expansion=pending||ready;
  if(asyncForeground&&opts.portalPreview!==true&&m.terrainGenerator.version===5&&!current.initial&&!refreshNeeded&&current.renderRadius&&expansion&&!expansion.refresh&&expansion.radius>displayed()&&!current.region.cell(region.origin.x,region.origin.y)&&!expansion.region.cell(region.origin.x,region.origin.y)){
   const old=worker;worker=null;pending=ready=null;cachedSectors.clear();workerSnapshotId=null;old?.terminate();onObsolete('movement');movementPreemptions++;
   if(!ensure()){current=capture();return {region,plan:null,terrainKey:key};}
  }
  if(ready){
   const exact=ready.key===horizonTerrainKey(opts,ready.region,ready.radius);
   // Ordered intermediate refreshes may be shown only across a verified
   // destructive journal chain. Undo, paint, context and unknown edits
   // invalidate this exception. A newer target is requested immediately.
   const intermediate=ready.refresh&&ready.allowIntermediate&&ready.region===current.region&&ready.radius===displayed();
   if(!exact&&!intermediate)ready=null;
   else if((preparing=true,(ready.refresh?beforeRefresh:beforePublish)(ready.region,ready.plan,ready.key,ready.radius))){
    publishedRefresh=!!ready.refresh;if(publishedRefresh){refreshPublished++;if(!exact)refreshIntermediate++;refreshLatencyMs=performance.now()-ready.requestedAt;refreshMaxLatencyMs=Math.max(refreshMaxLatencyMs,refreshLatencyMs);}
    if(current.initialKind==='portal')portalInitialCommits++;
    if(current.initialKind==='foreground'){foregroundInitialCommits++;foregroundInitialWaitMs=performance.now()-current.initialAt;foregroundInitialWaitMaxMs=Math.max(foregroundInitialWaitMaxMs,foregroundInitialWaitMs);}
    current={map:m,key:ready.key,region:ready.region,radius,...(ready.radius<radius?{renderRadius:ready.radius}:{})};plan=ready.plan;ready=null;stageCommits++;
   }
  }
  // V5 staging can take several frames. Do not discard all the prepared
  // data and force a synchronous rebuild while the desired camera origin
  // is still inside the currently resident detailed region.
  // A slow worker may fall behind continuous flight. Distance from the
  // committed region alone is not a teleport: never turn normal movement
  // into a synchronous full-world plan. Keep the immediate fallback for
  // an actual discontinuous camera jump (and legacy terrain).
  const safeV5Wait=m.terrainGenerator.version===5&&(current.region.cell(region.origin.x,region.origin.y)||jump<=jumpLimit);
  if(!bootstrapping&&!current.initial&&!safeV5Wait&&Math.hypot(region.origin.x-current.region.origin.x,region.origin.y-current.region.origin.y)>jumpLimit){
   fallbacks++;if(!bootstrap())return {region,plan:null,terrainKey:key};plan=null;preparing=false;
  }
  refreshNeeded=!current.initial&&m.terrainGenerator.version===5&&currentTerrainKey()!==current.key;
  const targetRegion=refreshNeeded||current.initial?current.region:region;
  const recenter=asyncForeground&&opts.portalPreview!==true&&m.terrainGenerator.version===5&&!current.initial&&!refreshNeeded&&!!current.renderRadius&&!current.region.cell(region.origin.x,region.origin.y);
  const stageRadius=current.initial?current.initialRadius:refreshNeeded||recenter?displayed():current.renderRadius?nextHorizonStage(current.renderRadius,radius):radius;
  const stageKey=refreshNeeded?currentTerrainKey():stageRadius===radius&&targetRegion===region?key:horizonTerrainKey(opts,targetRegion,stageRadius);
  if(stageKey!==current.key&&!pending&&!ready&&!publishedRefresh){
   const reuseSnapshot=Number.isFinite(opts.terrainEpoch)&&workerSnapshotId===snapshotRevision;
   const snapshot=reuseSnapshot?null:{width:m.width,height:m.height,worldType:m.worldType,chunks:m.chunks,ground:m.ground||{},floor:m.floor||{},terrainGenerator:m.terrainGenerator,environment:{season:m.environment?.season}};
   pending={id:++serial,snapshotId:snapshotRevision,region:targetRegion,key:stageKey,radius:stageRadius,generationVersion:m.terrainGenerator.version,refresh:refreshNeeded,allowIntermediate:refreshNeeded,requestedAt:performance.now()};const visual=targetRegion.terrainView||targetRegion;
   const postStart=performance.now();
   try{worker.postMessage({id:pending.id,snapshotId:pending.snapshotId,...(reuseSnapshot?{}:{map:snapshot}),region:{origin:visual.origin,chunks:[...visual.chunks]},radius:stageRadius,sectorRadius:radius,quality:opts.localVideo?.lod,terrainMesh:opts.localVideo?.terrainMesh,...(paletteWire?{paletteWire:true}:{}),priorityChunks:[...recentChunks],sectorCache:{session:cacheSession,known:[...cachedSectors].map(([k,s])=>[k,s.signature])}});postMs=performance.now()-postStart;postMaxMs=Math.max(postMaxMs,postMs);if(reuseSnapshot)snapshotReuses++;else snapshotFulls++;submitted++;if(refreshNeeded)refreshSubmitted++;if(recenter)movementRecenters++;}
   catch{unavailable=true;fallbacks++;reset();current=capture();return {region,plan:null,terrainKey:key};}
  }
  // The resident near terrain is already installed on a same-window
  // refresh. Do not make its publication wait for a complete prefetch.
  if(pending&&!pending.refresh&&!preparing&&!bootstrapping)preparePending(pending.region,pending.key,pending.radius);
  return {region:current.region,plan,terrainKey:current.key,radius:current.renderRadius??radius,...(current.initial?{waitingInitial:true,...(current.initialKind==='foreground'?{waitingForeground:true}:{})}:{})};
 }
 return {select,stats:()=>({horizonWorkerSubmitted:submitted,horizonWorkerSnapshotFulls:snapshotFulls,horizonWorkerSnapshotReuses:snapshotReuses,horizonWorkerPostMs:postMs,horizonWorkerPostMaxMs:postMaxMs,horizonWorkerCompleted:completed,horizonWorkerFallbacks:fallbacks,horizonWorkerBusy:!!pending,horizonWorkerReady:!!ready,horizonWorkerSectorReuses:sectorCacheReuses,horizonWorkerTransferBytes:sectorTransferBytes,horizonWorkerPaletteSavedBytes:paletteSavedBytes,horizonWorkerPaletteBatches:paletteBatches,horizonPortalInitialStarts:portalInitialStarts,horizonPortalInitialCommits:portalInitialCommits,horizonPortalInitialWaiting:Number(current?.initialKind==='portal'),horizonForegroundInitialStarts:foregroundInitialStarts,horizonForegroundInitialCommits:foregroundInitialCommits,horizonForegroundInitialWaiting:Number(current?.initialKind==='foreground'),horizonForegroundJumps:foregroundJumps,horizonMovementPreemptions:movementPreemptions,horizonMovementRecenters:movementRecenters,horizonForegroundInitialWaitMs:foregroundInitialWaitMs,horizonForegroundInitialWaitMaxMs:foregroundInitialWaitMaxMs,horizonPreviewStarts:previewStarts,horizonPreviewActive:Number(!!current?.renderRadius),horizonStageCommits:stageCommits,horizonStageRadius:current?.renderRadius??current?.radius??0,horizonTargetRadius:current?.radius??0,horizonRefreshSubmitted:refreshSubmitted,horizonRefreshPublished:refreshPublished,horizonRefreshIntermediate:refreshIntermediate,horizonRefreshPreemptions:refreshPreemptions,horizonForegroundYields:foregroundYields,horizonRefreshLatencyMs:refreshLatencyMs,horizonRefreshMaxLatencyMs:refreshMaxLatencyMs}),dispose:reset};
}
