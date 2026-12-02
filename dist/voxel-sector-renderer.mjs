import * as T from './vendor/three.module.min.js';
import {BLOCKS} from './blocks.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {packVoxelSectors} from './voxel-sector-meshing.mjs';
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
export function createPackedVoxelLayer(parent,setupMaterial,recipeFor,{onReady=()=>{},cluster=true,workerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('voxel-sector-worker.mjs'),{type:'module'})}={}){
 const sectors=new Map(),materials=new Map(),ready=new Map();let liveKey=null,liveMap=null,worker=null,pending=null,serial=0,disabled=false,siteCount=0,reuses=0,builds=0,workerFallbacks=0,commits=0,activeCamera=null,cameraCalls=0,cameraTriangles=0,workerMs=0,backfaceTriangles=0,mirrorBackfaceTriangles=0;
 const inverse=new T.Matrix4(),eye=new T.Vector3(),shortened=new Set();let faces=0,bytes=0,batches=0,voxels=0,collisionBytes=0;
 function recount(){faces=bytes=batches=voxels=collisionBytes=0;for(const s of sectors.values()){faces+=s.faces;bytes+=s.bytes;batches+=s.meshes.length;voxels+=s.voxels;collisionBytes+=(s.collision?.offsets.byteLength||0)+(s.collision?.runs.byteLength||0);}}
 function restoreRanges(){for(const g of shortened)g.instanceCount=g.attributes.voxelFace.count;shortened.clear();}
 const depth=patchMaterial(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})),distance=patchMaterial(new T.MeshDistanceMaterial());
 const leafShadows=createVoxelFoliageShadows(T);patchMaterial(leafShadows.depth);patchMaterial(leafShadows.distance);
 function material(kind,face){
  const k=kind+':'+face;if(!materials.has(k)){const def=BLOCKS[kind],m=new T.MeshStandardMaterial({color:def.side,roughness:1,shadowSide:T.DoubleSide});setupMaterial?.(m,{kind,face,projection:'box'});if(isVoxelFoliage(kind))applyVoxelFoliage(T,m);materials.set(k,patchMaterial(m));}
  return materials.get(k);
 }
 function drop(entry){for(const m of entry.meshes){parent.remove(m);m.geometry.dispose();}}
 function clear(){setResidentTreeCollision(liveMap,sectors,null);setResidentVoxelCollision(liveMap,sectors,null);restoreRanges();for(const s of sectors.values())drop(s);sectors.clear();recount();liveKey=liveMap=null;siteCount=0;pending=null;ready.clear();worker?.terminate();worker=null;}
 function fail(){worker?.terminate();worker=null;pending=null;disabled=true;workerFallbacks++;onReady();}
 function ensure(){
  if(disabled||worker)return worker;
  try{worker=workerFactory();if(!worker){disabled=true;return null;}
   worker.onmessage=({data})=>{
    if(!pending||data.id!==pending.id)return;
    if(data.error){fail();return;}
    const {key,map,count,casts}=pending;pending=null;
    ready.set(key,{map,count,casts,plans:data.plans});while(ready.size>2)ready.delete(ready.keys().next().value);
    workerMs=data.ms||0;onReady();
   };
   worker.onerror=fail;worker.onmessageerror=fail;
  }catch{fail();}
  return worker;
 }
 function prepare(map,key,sites,blocks,casts,horizon,background=false,farDetail=null){
  if(liveMap&&liveMap!==map||pending&&pending.map!==map)clear();
  if(liveMap===map&&liveKey===key)return true;
  const prepared=ready.get(key);
  if(prepared?.map===map){
   if(!prepared.plans.some(p=>p.reuse&&sectors.get(p.key)?.signature!==p.signature))return true;
   ready.delete(key);
  }
  const known=liveMap===map?[...sectors].map(([k,s])=>[k,s.signature]):[];
  // Incoming near sectors are prepared on a worker as well. Live near
  // edits remain synchronous so picking/destruction never sees old cells.
  if((horizon||background)&&ensure()){
   if(pending)return false;
   pending={id:++serial,key,map,count:sites.length,casts};
   try{worker.postMessage({id:serial,sites,blocks,size:horizon?128:32,known,cluster,farDetail});return false;}catch{fail();}
  }
  const start=performance.now(),plans=packVoxelSectors(sites,recipeFor,blocks,{size:horizon?128:32,known,cluster,farDetail});workerMs=performance.now()-start;
  ready.set(key,{map,count:sites.length,casts,plans});return true;
 }
 function commit(map,key){
  if(liveMap===map&&liveKey===key)return false;
  const r=ready.get(key);if(!r||r.map!==map)return false;
  // A worker's reuse references are valid only as long as those exact
  // buffers are still resident. A competing publication invalidates them.
  if(r.plans.some(p=>p.reuse&&sectors.get(p.key)?.signature!==p.signature)){ready.delete(key);onReady();return false;}
  ready.delete(key);const wanted=new Set(r.plans.map(p=>p.key));
  // Structured cloning shares templates within a worker result. Intern them
  // across retained and incoming sectors too, so repeated rebuilds cannot
  // leave one copy per sector or per generation of the worker cache.
  const layouts=new Map();for(const s of sectors.values())for(const t of s.projectileTrees||[])layouts.set(t.layout.id,t.layout);
  for(const [k,s]of sectors)if(!wanted.has(k)){drop(s);sectors.delete(k);}
  for(const p of r.plans){
   let old=sectors.get(p.key);if(old?.signature===p.signature){reuses++;for(const m of old.meshes)m.castShadow=r.casts;continue;}
   if(old)drop(old);
   const meshes=[];
   for(const f of p.groups){const g=packedSectorGeometry(p,f.data,f),m=new T.Mesh(g,material(f.kind,f.face));
    m.position.set(p.x,p.z/2,p.y);m.receiveShadow=true;m.castShadow=r.casts;m.customDepthMaterial=depth;m.customDistanceMaterial=distance;if(isVoxelFoliage(f.kind))leafShadows.attach(m);
    m.userData.biomeVegetation=true;m.userData.packedVoxelSector=true;m.userData.biomeVegetationPart='packed';m.raycast=()=>{};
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
    parent.add(m);meshes.push(m);
   }
   const projectileTrees=(p.projectileTrees||[]).map(t=>{const old=layouts.get(t.layout.id);if(old&&old!==t.layout)return {...t,layout:old};layouts.set(t.layout.id,t.layout);return t;});
   sectors.set(p.key,{signature:p.signature,meshes,faces:p.faces,bytes:p.bytes,voxels:p.voxels,collision:p.collision,projectileTrees});builds++;
  }
  liveKey=key;liveMap=map;siteCount=r.count;commits++;recount();
  // Only the detailed 32-cell sectors carry physical occupancy. Far
  // geometry must never add an invisible collision wall in the near view.
  setResidentVoxelCollision(map,sectors,[...sectors.values()].some(s=>s.collision)?sectors:null);setResidentTreeCollision(map,sectors,[...sectors.values()].some(s=>s.projectileTrees?.length)?sectors:null);return true;
 }
 function stats(){
  return {count:siteCount,triangles:faces*2,models:0,modelBytes:0,idleModelBytes:0,modelEvictions:0,instanceBytes:bytes,batches,batchReuses:reuses,batchBuilds:builds,instanceWrites:0,clusterBatches:batches,adaptiveSwitches:0,planSlices:0,planCommits:commits,planFallbacks:workerFallbacks,planDiscards:0,planPending:!!pending,planFrameMs:0,residentTriangles:faces*2,cameraTriangles,cameraCalls,fullTriangles:0,visibleClusters:0,packedVoxelSectors:sectors.size,packedVoxelFaces:faces,packedVoxelBytes:bytes,packedVoxelHalfCells:voxels,packedVoxelCollisionBytes:collisionBytes,packedVoxelWorkerMs:workerMs,packedBackfaceTriangles:backfaceTriangles,packedMirrorBackfaceTriangles:mirrorBackfaceTriangles};
 }
 return {prepare,commit,clear,isCurrent:(map,key)=>liveMap===map&&liveKey===key,cancelPreparation(){ready.clear();},beginFrame(camera,height,profile){restoreRanges();activeCamera=profile?camera:null;cameraCalls=cameraTriangles=backfaceTriangles=mirrorBackfaceTriangles=0;},endFrame(){restoreRanges();activeCamera=null;},stats,pending:()=>!!pending,dispose(){clear();for(const m of materials.values())m.dispose();materials.clear();depth.dispose();distance.dispose();leafShadows.dispose();}};
}
