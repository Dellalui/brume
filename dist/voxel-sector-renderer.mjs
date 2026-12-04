import * as T from './vendor/three.module.min.js';
import {BLOCKS} from './blocks.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {packVoxelSectors,adoptPackedBlueprints} from './voxel-sector-meshing.mjs';
import {forestDrawTriangles} from './forest-clusters.mjs';
import {setResidentVoxelCollision,setResidentTreeCollision} from './resident-voxel-collision.mjs';
import {isVoxelFoliage,applyVoxelFoliage,createVoxelFoliageShadows} from './voxel-foliage-texture.mjs';
// One permanent quad, expanded in the vertex shader from eight bytes of
// face data. No matrix, object, UV array or separate vertex buffer per face.
const declarations=`
attribute vec4 voxelFace;
float voxelDirection(){return floor(voxelFace.y/1024.0);}
vec3 voxelNormal(){
 float d=voxelDirection();
 if(d<2.0)return vec3(d<1.0?-1.0:1.0,0.0,0.0);
 if(d<4.0)return vec3(0.0,0.0,d<3.0?-1.0:1.0);
 return vec3(0.0,d<5.0?-1.0:1.0,0.0);
}
vec3 voxelPosition(vec2 corner){
 float d=voxelDirection();
 vec3 p=vec3(mod(voxelFace.x,256.0),mod(voxelFace.y,1024.0)*0.5,floor(voxelFace.x/256.0));
 if(d==1.0||d==2.0||d==5.0)corner.x=1.0-corner.x;
 vec2 span=corner*voxelFace.zw;
 if(d<2.0)return p+vec3(0.0,span.y*0.5,span.x);
 if(d<4.0)return p+vec3(span.x,span.y*0.5,0.0);
 return p+vec3(span.x,0.0,span.y);
}
`;
export function patchPackedVoxelShader(shader){
 shader.vertexShader=declarations+shader.vertexShader
  .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=voxelNormal();')
  .replace('#include <begin_vertex>','vec3 transformed=voxelPosition(position.xy);')
  .replace('brumesSurfaceNormal=normal;','brumesSurfaceNormal=voxelNormal();')
  .replace('vec3 tacticalN=normal;','vec3 tacticalN=voxelNormal();');
}
function patchMaterial(material){
 const before=material.onBeforeCompile,programKey=material.customProgramCacheKey.call(material);
 material.onBeforeCompile=function(shader,renderer){before?.call(this,shader,renderer);patchPackedVoxelShader(shader);};
 material.customProgramCacheKey=()=>programKey+'|packed-voxel-face-v1';material.needsUpdate=true;return material;
}
const positions=new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0]),normals=new Int8Array([0,0,127,0,0,127,0,0,127,0,0,127]),uvs=new Float32Array([0,0,1,0,1,1,0,1]),indices=new Uint16Array([0,1,2,0,2,3]);
export function packedSectorGeometry(sector,data,metadata=null){
 const g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(positions,3));g.setAttribute('normal',new T.BufferAttribute(normals,3,true));g.setAttribute('uv',new T.BufferAttribute(uvs,2));g.setIndex(new T.BufferAttribute(indices,1));
 g.setAttribute('voxelFace',new T.InstancedBufferAttribute(data,4,false));g.instanceCount=data.length/4;
 const b=metadata?.bounds||[0,0,0,sector.size,sector.height/2,sector.size];
 g.boundingBox=new T.Box3(new T.Vector3(...b.slice(0,3)),new T.Vector3(...b.slice(3)));g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
 g.userData.packedDirectionRanges=metadata?.ranges||null;
 return g;
}
// In a perspective view, all faces of a direction are back-facing
// only if the eye is beyond every plane of that direction. Never
// shorten a range through a potentially visible face.
export function packedVisiblePrefix(ranges,eye,full){
 if(!ranges?.length)return full;
 for(let i=ranges.length-1;i>=0;i--){
  const {dir,end,plane}=ranges[i],v=dir<2?eye.x:dir<4?eye.z:eye.y;
  const invisible=dir%2?v<plane-1e-5:v>plane+1e-5;
  if(!invisible)return end;
 }
 return 0;
}
// A small CPU-only LRU for complete, immutable near-worker outputs.
// Exact ordered inputs, not a hash or map id, identify geometry and the
// collision layouts. No Three objects or live map references are retained.
export function createNearVoxelPlanCache({budget=12*1024*1024,limit=4}={}){
 const entries=new Map(),recipes=new WeakMap();let serial=0,bytes=0,hits=0,misses=0,evictions=0,sectorHits=0;
 function key(recipe,sites,blocks,cluster){
  if(typeof recipe!=='function'||!sites.length&&!blocks.length)return null;
  let id=recipes.get(recipe);if(!id){id=++serial;recipes.set(recipe,id);}
  try{
   const value=JSON.stringify([id,cluster,sites,blocks],(_,v)=>{
    if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return v;
    if(v&&typeof v==='object'&&(Array.isArray(v)||Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return v;
    throw Error('Unsupported packed input');
   });
   return value.length<=262144?value:null;
  }catch{return null;}
 }
 function estimate(value,seen){
  if(value===null||value===undefined)return 8;
  if(typeof value==='string')return 24+2*value.length;
  if(typeof value!=='object')return 8;
  if(seen.has(value))return 8;seen.add(value);
  if(ArrayBuffer.isView(value)){const b=value.buffer,n=seen.has(b)?0:b.byteLength;seen.add(b);return 96+n;}
  let size=64;for(const k of Object.keys(value))size+=32+2*k.length+estimate(value[k],seen);return size;
 }
 function get(k){
  if(k===null)return null;
  const e=entries.get(k);if(!e){misses++;return null;}
  entries.delete(k);entries.set(k,e);hits++;return e.plans;
 }
 function findSector(key,signature){
  // At most four complete windows. The signatures already describe the
  // exact geometry and halo; search newest first without retaining a
  // second independent set of sector buffers.
  for(const entry of [...entries.values()].reverse()){
   const p=entry.sectors.get(key);if(p?.signature===signature){sectorHits++;return p;}
  }
  return null;
 }
 function remember(k,plans){
  // Worker replies containing reuse stubs are not self-contained.
  if(k===null||!Array.isArray(plans)||plans.some(p=>p.reuse)||entries.has(k))return false;
  const size=2*k.length+estimate(plans,new WeakSet())+plans.length*96;
  if(size>budget||limit<1)return false;
  while(entries.size&&(entries.size>=limit||bytes+size>budget)){const id=entries.keys().next().value;bytes-=entries.get(id).bytes;entries.delete(id);evictions++;}
  entries.set(k,{plans,sectors:new Map(plans.map(p=>[p.key,p])),bytes:size});bytes+=size;return true;
 }
 return {key,get,findSector,remember,clear(){entries.clear();bytes=0;},stats:()=>({packedVoxelPlanCacheHits:hits,packedVoxelPlanCacheSectorHits:sectorHits,packedVoxelPlanCacheMisses:misses,packedVoxelPlanCacheEvictions:evictions,packedVoxelPlanCacheEntries:entries.size,packedVoxelPlanCacheBytes:bytes})};
}
export function createPackedVoxelLayer(parent,setupMaterial,recipeFor,{onReady=()=>{},cluster=true,deferFar=false,stageNear=false,preflight=null,nearPlanCache=null,workerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('voxel-sector-worker.mjs'),{type:'module'})}={}){
 const sectors=new Map(),materials=new Map(),ready=new Map();let liveKey=null,liveMap=null,worker=null,pending=null,serial=0,disabled=false,siteCount=0,reuses=0,builds=0,workerFallbacks=0,workerCancels=0,commits=0,activeCamera=null,cameraCalls=0,cameraTriangles=0,workerMs=0,backfaceTriangles=0,mirrorBackfaceTriangles=0;
 const inverse=new T.Matrix4(),eye=new T.Vector3(),shortened=new Set();let faces=0,bytes=0,batches=0,voxels=0,collisionBytes=0,deferredFaces=0,deferredGroups=0,stageSectors=0,stageMaxMs=0,commitMaxMs=0,syncPacks=0,syncPackMaxMs=0,blueprintsAdopted=0,occludedSectors=0,occludedTriangles=0,materialized=0,frustumGroups=0,frustumTriangles=0;
 const frustum=new T.Frustum(),wideFrustum=new T.Frustum(),proj=new T.Matrix4(),pv=new T.Matrix4(),frameHidden=[];let deferView=false;
 function setView(camera,enabled){parent.updateWorldMatrix(true,false);deferView=!!(deferFar&&enabled&&camera?.isPerspectiveCamera&&parent.matrixWorld.elements.every((v,i)=>v===(i%5===0?1:0)));if(!deferView)return;camera.updateMatrixWorld();frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));proj.copy(camera.projectionMatrix);proj.elements[0]*=.70;proj.elements[5]*=.70;wideFrustum.setFromProjectionMatrix(pv.multiplyMatrices(proj,camera.matrixWorldInverse));}
 function groupBounds(p,f){const b=f.bounds||[0,0,0,p.size,p.height/2,p.size];return new T.Box3(new T.Vector3(p.x+b[0],p.z/2+b[1],p.y+b[2]),new T.Vector3(p.x+b[3],p.z/2+b[4],p.y+b[5]));}
 function restoreHidden(){for(const m of frameHidden)m.visible=true;frameHidden.length=0;}
 function recount(){faces=bytes=batches=voxels=collisionBytes=deferredFaces=deferredGroups=0;for(const s of sectors.values()){faces+=s.faces;bytes+=s.bytes;batches+=s.meshes.length;voxels+=s.voxels;collisionBytes+=(s.collision?.offsets.byteLength||0)+(s.collision?.runs.byteLength||0);deferredGroups+=s.waiting.length;for(const w of s.waiting)deferredFaces+=w.f.data.length/4;}}
 function restoreRanges(){for(const g of shortened)g.instanceCount=g.attributes.voxelFace.count;shortened.clear();}
 const depth=patchMaterial(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})),distance=patchMaterial(new T.MeshDistanceMaterial());
 const leafShadows=createVoxelFoliageShadows(T);patchMaterial(leafShadows.depth);patchMaterial(leafShadows.distance);
 function material(kind,face){
  const k=kind+':'+face;if(!materials.has(k)){const def=BLOCKS[kind],m=new T.MeshStandardMaterial({color:def.side,roughness:1,shadowSide:T.DoubleSide});setupMaterial?.(m,{kind,face,projection:'box'});if(isVoxelFoliage(kind))applyVoxelFoliage(T,m);materials.set(k,patchMaterial(m));}
  return materials.get(k);
 }
 function drop(entry){for(const m of entry.meshes){parent.remove(m);m.geometry.dispose();}}
 function discardReady(key){const r=ready.get(key);if(!r)return;for(const e of r.stage?.entries.values()||[])drop(e);ready.delete(key);}
 function clearReady(){for(const key of ready.keys())discardReady(key);}
 function clear(){restoreHidden();setResidentTreeCollision(liveMap,sectors,null);setResidentVoxelCollision(liveMap,sectors,null);restoreRanges();for(const s of sectors.values())drop(s);sectors.clear();recount();liveKey=liveMap=null;siteCount=0;pending=null;clearReady();worker?.terminate();worker=null;}
 function cancelPreparation(abortWorker=false){clearReady();if(abortWorker&&pending){const old=worker;worker=null;pending=null;old?.terminate();workerCancels++;}}
 function fail(){const old=worker;worker=null;pending=null;old?.terminate();disabled=true;workerFallbacks++;onReady();}
 function ensure(){
  if(disabled||worker)return worker;
  try{worker=workerFactory();if(!worker){disabled=true;return null;}
   const w=worker;
   w.onmessage=({data})=>{
    if(worker!==w||!pending||data.id!==pending.id)return;
    if(data.error){fail();return;}
    const {key,map,count,casts,requestKey,horizon}=pending;pending=null;
    if(!horizon&&nearPlanCache){blueprintsAdopted+=adoptPackedBlueprints(data.plans);if(requestKey!==null)nearPlanCache.remember(requestKey,data.plans);}
    discardReady(key);ready.set(key,{map,count,casts,plans:data.plans});while(ready.size>2)discardReady(ready.keys().next().value);
    workerMs=data.ms||0;onReady();
   };
   w.onerror=w.onmessageerror=()=>{if(worker===w)fail();};
  }catch{fail();}
  return worker;
 }
 function prepare(map,key,sites,blocks,casts,horizon,background=false,farDetail=null){
  if(liveMap&&liveMap!==map||pending&&pending.map!==map)clear();
  if(liveMap===map&&liveKey===key)return true;
  const stage=background&&(horizon?deferFar:stageNear),prepared=ready.get(key);
  if(prepared?.map===map){
   if(!prepared.plans.some(p=>p.reuse&&sectors.get(p.key)?.signature!==p.signature))return stage?advanceStage(prepared):true;
   discardReady(key);
  }
  // A repeated poll for the same in-flight input cannot benefit from
  // another serialization and LRU lookup. A live near edit still takes
  // the exact synchronous path; a different key may have a cached plan.
  if(pending?.map===map&&pending.key===key&&(horizon||background))return false;
  const requestKey=!horizon&&nearPlanCache?nearPlanCache.key(recipeFor,sites,blocks,cluster):null;
  const cached=requestKey===null?null:nearPlanCache.get(requestKey);
  if(cached){const result={map,count:sites.length,casts,plans:cached};ready.set(key,result);while(ready.size>2)discardReady(ready.keys().next().value);return stage?advanceStage(result):true;}
  const known=liveMap===map?[...sectors].map(([k,s])=>[k,s.signature]):[];
  // Incoming near sectors are prepared on a worker as well. Live near
  // edits remain synchronous so picking/destruction never sees old cells.
  if((horizon||background)&&ensure()){
   if(pending)return false;
   pending={id:++serial,key,map,count:sites.length,casts,requestKey,horizon};
   try{worker.postMessage({id:serial,sites,blocks,size:horizon?128:32,known,cluster,farDetail});return false;}catch{fail();}
  }
  syncPacks++;const start=performance.now(),plans=packVoxelSectors(sites,recipeFor,blocks,{size:horizon?128:32,known,cluster,farDetail,retainedSector:!horizon&&nearPlanCache?nearPlanCache.findSector:null});workerMs=performance.now()-start;syncPackMaxMs=Math.max(syncPackMaxMs,workerMs);
  const result={map,count:sites.length,casts,plans};ready.set(key,result);while(ready.size>2)discardReady(ready.keys().next().value);return stage?advanceStage(result):true;
 }
 function makeMesh(p,f,casts){
  const g=packedSectorGeometry(p,f.data,f),m=new T.Mesh(g,material(f.kind,f.face));
    m.position.set(p.x,p.z/2,p.y);m.receiveShadow=true;m.castShadow=casts;m.customDepthMaterial=depth;m.customDistanceMaterial=distance;if(isVoxelFoliage(f.kind))leafShadows.attach(m);
    m.userData.biomeVegetation=true;m.userData.packedVoxelSector=true;m.userData.biomeVegetationPart='packed';m.userData.packedViewManaged=deferFar;m.userData.packedWorldBox=groupBounds(p,f);m.raycast=()=>{};
    m.onBeforeRender=function(renderer,scene,camera,geometry,material,group){
     const full=geometry.attributes.voxelFace.count;geometry.instanceCount=full;
     if(!this.castShadow&&camera.isPerspectiveCamera&&material.side===T.FrontSide&&!material.transparent&&!material.wireframe){
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(this.matrixWorld).invert());
      const count=packedVisiblePrefix(geometry.userData.packedDirectionRanges,eye,full);
      if(count<full){geometry.instanceCount=count;shortened.add(geometry);if(camera===activeCamera)backfaceTriangles+=(full-count)*2;else if(activeCamera)mirrorBackfaceTriangles+=(full-count)*2;}
     }
     if(camera===activeCamera){cameraCalls++;cameraTriangles+=forestDrawTriangles(this,geometry,group);}
    };
    m.onAfterRender=function(renderer,scene,camera,geometry){if(shortened.delete(geometry))geometry.instanceCount=geometry.attributes.voxelFace.count;};
  return m;
 }
 function internTrees(p,layouts){return (p.projectileTrees||[]).map(t=>{const old=layouts.get(t.layout.id);if(old&&old!==t.layout)return {...t,layout:old};layouts.set(t.layout.id,t.layout);return t;});}
 function makeEntry(p,casts,layouts){
  const entry={signature:p.signature,meshes:[],waiting:[],bounds:new T.Box3(),casts,anchor:{x:p.x,y:p.y,z:p.z,size:p.size,height:p.height},faces:p.faces,bytes:p.bytes,voxels:p.voxels,collision:p.collision,projectileTrees:internTrees(p,layouts)};
  for(const f of p.groups){const box=groupBounds(p,f);entry.bounds.union(box);
   if(deferView&&!casts&&!wideFrustum.intersectsBox(box))entry.waiting.push({f,box});
   else entry.meshes.push(makeMesh(p,f,casts));
  }
  return entry;
 }
 function layoutIndex(){const layouts=new Map();for(const s of sectors.values())for(const t of s.projectileTrees||[])layouts.set(t.layout.id,t.layout);return layouts;}
 // Prepare detached meshes in small slices; they cannot appear before
 // the matching terrain and collision publication. Warm only admitted
 // batches, never geometry outside the expanded viewing frustum.
 function advanceStage(r){
  if(!r.stage)r.stage={cursor:0,entries:new Map(),layouts:layoutIndex()};
  const st=r.stage,start=performance.now();let built=0,visited=0;
  while(st.cursor<r.plans.length&&built<2&&visited<32&&(!visited||performance.now()-start<2)){
   const p=r.plans[st.cursor++];visited++;
   if(p.reuse||sectors.get(p.key)?.signature===p.signature)continue;
   const e=makeEntry(p,r.casts,st.layouts);st.entries.set(p.key,e);stageSectors++;built++;
   if(e.meshes.length)preflight?.warm(e.meshes);
  }
  stageMaxMs=Math.max(stageMaxMs,performance.now()-start);
  if(st.cursor<r.plans.length)onReady();
  return st.cursor===r.plans.length;
 }
 function commit(map,key){
  if(liveMap===map&&liveKey===key)return false;
  const r=ready.get(key);if(!r||r.map!==map)return false;
  if(r.plans.some(p=>p.reuse&&sectors.get(p.key)?.signature!==p.signature)){discardReady(key);onReady();return false;}
  const commitStart=performance.now();ready.delete(key);const wanted=new Set(r.plans.map(p=>p.key)),layouts=layoutIndex();
  restoreHidden();
  for(const [k,s]of sectors)if(!wanted.has(k)){drop(s);sectors.delete(k);}
  for(const p of r.plans){
   const old=sectors.get(p.key),staged=r.stage?.entries.get(p.key);
   if(old?.signature===p.signature){reuses++;old.casts=r.casts;for(const m of old.meshes)m.castShadow=r.casts;if(staged)drop(staged);continue;}
   if(old)drop(old);
   const entry=staged||makeEntry(p,r.casts,layouts);
   for(const m of entry.meshes)parent.add(m);
   sectors.set(p.key,entry);builds++;
  }
  liveKey=key;liveMap=map;siteCount=r.count;commits++;recount();
  setResidentVoxelCollision(map,sectors,[...sectors.values()].some(s=>s.collision)?sectors:null);setResidentTreeCollision(map,sectors,[...sectors.values()].some(s=>s.projectileTrees?.length)?sectors:null);commitMaxMs=Math.max(commitMaxMs,performance.now()-commitStart);return true;
 }
 function reveal(terrainHidden){
  restoreHidden();occludedSectors=occludedTriangles=materialized=frustumGroups=frustumTriangles=0;
  let margin=4;
  function hide(m,off){
   if(!m.visible)return;
   m.visible=false;frameHidden.push(m);const n=forestDrawTriangles(m,m.geometry);
   if(off){frustumGroups++;frustumTriangles+=n;}else occludedTriangles+=n;
  }
  for(const s of sectors.values()){
   const test=deferView&&!s.casts,off=test&&!frustum.intersectsBox(s.bounds),hidden=test&&!off&&terrainHidden?.(s.bounds);
   if(hidden){occludedSectors++;for(const m of s.meshes)hide(m,false);continue;}
   // One tight box for a whole sector, then exact group AABBs where the
   // sector intersects the view. Three's default spheres are often much
   // larger than these elongated batches. Casters and reflections retain
   // the original path; no hidden decision survives the frame.
   if(test){
    for(const m of s.meshes){
     if(off||!frustum.intersectsBox(m.userData.packedWorldBox))hide(m,true);
     else if(terrainHidden?.(m.userData.packedWorldBox))hide(m,false);
    }
   }
   if(!s.waiting.length)continue;
   if(off&&(!margin||!wideFrustum.intersectsBox(s.bounds)))continue;
   const kept=[];
   for(const w of s.waiting){
    const visible=!test||!off&&frustum.intersectsBox(w.box),predicted=test&&!visible&&margin>0&&wideFrustum.intersectsBox(w.box);
    if((visible||predicted)&&!(test&&terrainHidden?.(w.box))){
     const m=makeMesh(s.anchor,w.f,s.casts);if(predicted){margin--;preflight?.warm([m]);}
     parent.add(m);s.meshes.push(m);batches++;deferredGroups--;deferredFaces-=w.f.data.length/4;materialized++;
     if(!visible)hide(m,true);
    }else kept.push(w);
   }
   s.waiting=kept;
  }
 }
 function stats(){
  return {count:siteCount,triangles:faces*2,models:0,modelBytes:0,idleModelBytes:0,modelEvictions:0,instanceBytes:bytes,batches,batchReuses:reuses,batchBuilds:builds,instanceWrites:0,clusterBatches:batches,adaptiveSwitches:0,planSlices:0,planCommits:commits,planFallbacks:workerFallbacks,planDiscards:0,planPending:!!pending,planFrameMs:0,residentTriangles:(faces-deferredFaces)*2,cameraTriangles,cameraCalls,fullTriangles:0,visibleClusters:0,packedVoxelSectors:sectors.size,packedVoxelFaces:faces,packedVoxelBytes:bytes,packedVoxelHalfCells:voxels,packedVoxelCollisionBytes:collisionBytes,packedVoxelWorkerMs:workerMs,packedVoxelWorkerCancels:workerCancels,packedVoxelDeferredGroups:deferredGroups,packedVoxelDeferredFaces:deferredFaces,packedVoxelDeferredBytes:deferredFaces*8,packedVoxelStageSectors:stageSectors,packedVoxelStageMaxMs:stageMaxMs,packedVoxelCommitMaxMs:commitMaxMs,packedVoxelSyncPacks:syncPacks,packedVoxelSyncPackMaxMs:syncPackMaxMs,packedVoxelBlueprintAdoptions:blueprintsAdopted,...nearPlanCache?.stats(),packedVoxelStagePending:[...ready.values()].reduce((n,r)=>n+(r.stage?r.plans.length-r.stage.cursor:0),0),packedVoxelOccludedSectors:occludedSectors,packedVoxelOccludedTriangles:occludedTriangles,packedVoxelMaterialized:materialized,packedVoxelFrustumGroups:frustumGroups,packedVoxelFrustumTriangles:frustumTriangles,packedBackfaceTriangles:backfaceTriangles,packedMirrorBackfaceTriangles:mirrorBackfaceTriangles};
 }
 return {prepare,commit,clear,isCurrent:(map,key)=>liveMap===map&&liveKey===key,cancelPreparation,setView,viewManaged:()=>deferView,beginFrame(camera,height,profile,terrainHidden){restoreRanges();setView(camera,deferView);reveal(terrainHidden);activeCamera=profile?camera:null;cameraCalls=cameraTriangles=backfaceTriangles=mirrorBackfaceTriangles=0;},endFrame(){restoreHidden();restoreRanges();activeCamera=null;},stats,pending:()=>!!pending,dispose(){clear();for(const m of materials.values())m.dispose();materials.clear();depth.dispose();distance.dispose();leafShadows.dispose();}};
}
