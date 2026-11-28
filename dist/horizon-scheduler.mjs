import {hasGeneratedTerrain} from './terrain-generator.mjs';
// Keep a coherent near/far region on screen while its successor is computed.
// No stale LOD overlaps the near chunks; only one request is in flight.
export function createHorizonScheduler(factory,onReady=()=>{}){
 let worker=null,unavailable=false,current=null,pending=null,ready=null,serial=0,submitted=0,completed=0,fallbacks=0;
 function reset(){current=pending=ready=null;worker?.terminate();worker=null;}
 function ensure(){
  if(worker||unavailable)return worker;
  try{worker=factory?.()||null;}catch{}
  if(!worker){unavailable=true;return null;}
  const w=worker;
  const fail=()=>{if(worker!==w)return;unavailable=true;fallbacks++;reset();onReady();};
  w.onerror=fail;w.onmessageerror=fail;
  w.onmessage=({data})=>{
   if(worker!==w||!pending||data.id!==pending.id)return;
   if(data.error||!data.plan){fail();return;}
   ready={...pending,plan:data.plan};pending=null;completed++;onReady();
  };
  return worker;
 }
 function revision(opts,radius){
  const m=opts.map;
  return JSON.stringify([radius,opts.terrainEpoch,m.blockRevision,m.buildRevision,m.width,m.height,m.chunks.length,m.environment?.season,opts.localVideo?.lod,m.terrainGenerator]);
 }
 function select(opts,region,radius){
  const m=opts.map;
  if(!region||!radius||!hasGeneratedTerrain(m)){if(current||worker)reset();return {region,plan:null};}
  const rev=revision(opts,radius);
  const capture=()=>({map:m,rev,region,chunks:m.chunks,ground:m.ground,floor:m.floor});
  if(current?.map!==m||current.rev!==rev||current.chunks!==m.chunks||current.ground!==m.ground||current.floor!==m.floor){
   if(pending||ready)reset();
   current=capture();return {region,plan:null};
  }
  if(!ensure()){current.region=region;return {region,plan:null};}
  let plan=null;
  if(ready){current.region=ready.region;plan=ready.plan;ready=null;}
  if(Math.hypot(region.origin.x-current.region.origin.x,region.origin.y-current.region.origin.y)>Math.max(64,(m.renderSettings?.far??80)*.8)){
   reset();fallbacks++;current=capture();return {region,plan:null};
  }
  if(region!==current.region&&!pending){
   const snapshot={width:m.width,height:m.height,worldType:m.worldType,chunks:m.chunks,ground:m.ground||{},floor:m.floor||{},terrainGenerator:m.terrainGenerator,environment:{season:m.environment?.season}};
   pending={id:++serial,region};const visual=region.terrainView||region;
   try{worker.postMessage({id:pending.id,map:snapshot,region:{origin:visual.origin,chunks:[...visual.chunks]},radius,quality:opts.localVideo?.lod});submitted++;}
   catch{unavailable=true;fallbacks++;reset();current=capture();return {region,plan:null};}
  }
  return {region:current.region,plan};
 }
 return {select,stats:()=>({horizonWorkerSubmitted:submitted,horizonWorkerCompleted:completed,horizonWorkerFallbacks:fallbacks,horizonWorkerBusy:!!pending}),dispose:reset};
}
