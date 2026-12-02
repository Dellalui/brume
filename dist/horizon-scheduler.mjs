import {hasGeneratedTerrain} from './terrain-generator.mjs';
import {horizonTerrainKey} from './horizon-revisions.mjs';
// Initial load and teleports have a synchronous fallback. Ordinary edits
// and movement keep the last coherent horizon until a worker result arrives.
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
export function createHorizonScheduler(factory,onReady=()=>{},{progressive=false}={}){
 let worker=null,unavailable=false,current=null,pending=null,ready=null,serial=0,submitted=0,completed=0,fallbacks=0,desired=null;
 let cacheSession=0,cachedSectors=new Map(),sectorCacheReuses=0,sectorTransferBytes=0,previewStarts=0,stageCommits=0;
 function reset(){current=pending=ready=null;cachedSectors.clear();worker?.terminate();worker=null;}
 function ensure(){
  if(worker||unavailable)return worker;
  try{worker=factory?.()||null;}catch{}
  if(!worker){unavailable=true;return null;}
  const w=worker;cacheSession=++cacheSessionSerial;cachedSectors.clear();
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
    sectorCacheReuses+=plan.sectorCacheReuses||0;sectorTransferBytes+=plan.sectorTransferBytes||0;
   }else cachedSectors.clear();
   ready={...pending,plan};pending=null;completed++;onReady();
  };
  return worker;
 }
 function select(opts,region,radius,beforePublish=()=>true,preparePending=()=>{}){
  const m=opts.map;
  if(!region||!radius||!hasGeneratedTerrain(m)){if(current||worker)reset();desired=null;return {region,plan:null,terrainKey:null};}
  const priorDesired=desired;desired={map:m,origin:region.origin};
  const key=horizonTerrainKey(opts,region,radius),capture=()=>({map:m,key,region,radius});
  // A distant visual horizon must not hold the initial nearby world hostage.
  // The actual target radius and region stay unchanged. A small coherent
  // preview uses the same generator, seam and near collision as usual.
  let bootstrapping=false;
  function bootstrap(){
   reset();current=capture();
   if(progressive&&m.terrainGenerator.version===5&&radius>=1024&&ensure()){
    const preview=Math.min(radius,Math.max(256,(m.renderSettings?.far??80)+32));
    if(preview<radius){current={...current,key:horizonTerrainKey(opts,region,preview),renderRadius:preview};previewStarts++;bootstrapping=true;return true;}
   }
   return false;
  }
  if(current?.map!==m||current.radius!==radius){if(!bootstrap())return {region,plan:null,terrainKey:key};}
  if(!ensure()){current=capture();return {region,plan:null,terrainKey:key};}
  let plan=null,preparing=false;
  if(ready){
   if(ready.key!==horizonTerrainKey(opts,ready.region,ready.radius))ready=null;
   else if((preparing=true,beforePublish(ready.region,ready.plan,ready.key,ready.radius))){
    current={map:m,key:ready.key,region:ready.region,radius,...(ready.radius<radius?{renderRadius:ready.radius}:{})};plan=ready.plan;ready=null;stageCommits++;
   }
  }
  // V5 staging can take several frames. Do not discard all the prepared
  // data and force a synchronous rebuild while the desired camera origin
  // is still inside the currently resident detailed region.
  const jumpLimit=Math.max(64,(m.renderSettings?.far??80)*.8);
  // A slow worker may fall behind continuous flight. Distance from the
  // committed region alone is not a teleport: never turn normal movement
  // into a synchronous full-world plan. Keep the immediate fallback for
  // an actual discontinuous camera jump (and legacy terrain).
  const jump=priorDesired?.map===m?Math.hypot(region.origin.x-priorDesired.origin.x,region.origin.y-priorDesired.origin.y):Infinity;
  const safeV5Wait=m.terrainGenerator.version===5&&(current.region.cell(region.origin.x,region.origin.y)||jump<=jumpLimit);
  if(!bootstrapping&&!safeV5Wait&&Math.hypot(region.origin.x-current.region.origin.x,region.origin.y-current.region.origin.y)>jumpLimit){
   fallbacks++;if(!bootstrap())return {region,plan:null,terrainKey:key};plan=null;preparing=false;
  }
  const stageRadius=current.renderRadius?nextHorizonStage(current.renderRadius,radius):radius;
  const stageKey=stageRadius===radius?key:horizonTerrainKey(opts,region,stageRadius);
  if(stageKey!==current.key&&!pending&&!ready){
   const snapshot={width:m.width,height:m.height,worldType:m.worldType,chunks:m.chunks,ground:m.ground||{},floor:m.floor||{},terrainGenerator:m.terrainGenerator,environment:{season:m.environment?.season}};
   pending={id:++serial,region,key:stageKey,radius:stageRadius,generationVersion:m.terrainGenerator.version};const visual=region.terrainView||region;
   try{worker.postMessage({id:pending.id,map:snapshot,region:{origin:visual.origin,chunks:[...visual.chunks]},radius:stageRadius,sectorRadius:radius,quality:opts.localVideo?.lod,terrainMesh:opts.localVideo?.terrainMesh,sectorCache:{session:cacheSession,known:[...cachedSectors].map(([k,s])=>[k,s.signature])}});submitted++;}
   catch{unavailable=true;fallbacks++;reset();current=capture();return {region,plan:null,terrainKey:key};}
  }
  // Start warming incoming chunks immediately, concurrently with the worker.
  // Never run both preparation callbacks in the same frame.
  if(pending&&!preparing&&!bootstrapping)preparePending(pending.region,pending.key,pending.radius);
  return {region:current.region,plan,terrainKey:current.key,radius:current.renderRadius??radius};
 }
 return {select,stats:()=>({horizonWorkerSubmitted:submitted,horizonWorkerCompleted:completed,horizonWorkerFallbacks:fallbacks,horizonWorkerBusy:!!pending,horizonWorkerReady:!!ready,horizonWorkerSectorReuses:sectorCacheReuses,horizonWorkerTransferBytes:sectorTransferBytes,horizonPreviewStarts:previewStarts,horizonPreviewActive:Number(!!current?.renderRadius),horizonStageCommits:stageCommits,horizonStageRadius:current?.renderRadius??current?.radius??0,horizonTargetRadius:current?.radius??0}),dispose:reset};
}
