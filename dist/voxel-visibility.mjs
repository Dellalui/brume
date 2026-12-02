import * as T from './vendor/three.module.min.js';
import {createTerrainDepth} from './terrain-occlusion.mjs';
import {forestDrawTriangles} from './forest-clusters.mjs';
// Camera-local conservative visibility. Occluders are REAL opaque faces,
// never an invented solid canopy box. Boxes are used only as outer bounds
// of candidates. No hidden result survives a camera change or a world edit.
export function createVoxelVisibility({clock=()=>performance.now(),budgetMs=5,depthBudgetMs=2,maxFaces=512,maxOccluderTrees=48,maxCacheBytes=4*1024*1024}={}){
 const raster=createTerrainDepth(256,128),frustum=new T.Frustum(),pv=new T.Matrix4(),eye=new T.Vector3(),center=new T.Vector3(),sphere=new T.Sphere(),local=new T.Matrix4(),world=new T.Matrix4(),box=new T.Box3(),p=new T.Vector3(),normal=new T.Vector3();
 const cache=new Map(),boundsCache=new WeakMap(),active=[],groups=[],plates=[],trees=[];
 let misses=0,wait=0,previousPose=null,previousProjection=null;
 const stats={voxelVisibilitySkipped:0,voxelVisibilityMs:0,voxelVisibilityCovered:0,voxelVisibilityOccluderFaces:0,voxelVisibilityTested:0,voxelVisibilityFrustum:0,voxelVisibilityOccluded:0,voxelVisibilityTriangles:0,voxelVisibilityBatches:0,voxelVisibilityBudgetStops:0,voxelVisibilityUploads:0};
 function restore(){for(const e of active){e.source.visible=true;if(e.mesh?.parent)e.mesh.parent.remove(e.mesh);}active.length=0;}
 let cacheBytes=0,cacheEvictions=0;
 function disposeEntry(e){cacheBytes-=e.capacity*64;e.mesh?.parent?.remove(e.mesh);e.mesh?.dispose();}
 function trim(){while(cache.size&&cacheBytes>maxCacheBytes){const [m,e]=cache.entries().next().value;cache.delete(m);disposeEntry(e);cacheEvictions++;}}
 function dispose(){restore();for(const e of cache.values())disposeEntry(e);cache.clear();}
 const cost=m=>m.geometry.index?.count/3||m.geometry.attributes.position.count/3;
 function bounds(m,i,out){
  const version=m.instanceMatrix.version,transform=m.matrixWorld.elements;let c=boundsCache.get(m);
  if(!c||c.version!==version||c.count!==m.count||c.geometry!==m.geometry||transform.some((x,j)=>x!==c.transform[j])){c={version,count:m.count,geometry:m.geometry,transform:transform.slice(),valid:new Uint8Array(m.count),data:new Float64Array(m.count*6)};boundsCache.set(m,c);}
  const n=i*6;if(!c.valid[i]){m.getMatrixAt(i,local);world.multiplyMatrices(m.matrixWorld,local);out.copy(m.geometry.boundingBox).applyMatrix4(world);out.min.toArray(c.data,n);out.max.toArray(c.data,n+3);c.valid[i]=1;return out;}
  out.min.fromArray(c.data,n);out.max.fromArray(c.data,n+3);return out;
 }
 function publish(m,indices){
  const old=cache.get(m),count=m.count;
  let e=old;
  if(!e||e.geometry!==m.geometry||e.capacity<count){if(e){cache.delete(m);disposeEntry(e);}
   // Never evict a buffer used by this pass. If admission fails, draw the
   // original mesh normally; memory pressure is not a visibility test.
   if(count*64>maxCacheBytes)return false;
   for(const [k,c]of cache){if(cacheBytes+count*64<=maxCacheBytes)break;if(active.includes(c))continue;cache.delete(k);disposeEntry(c);cacheEvictions++;}
   if(cacheBytes+count*64>maxCacheBytes)return false;
   const mesh=new T.InstancedMesh(m.geometry,m.material,count);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.castShadow=false;mesh.raycast=()=>{};e={source:m,mesh,geometry:m.geometry,capacity:count,indices:[],version:-1};cache.set(m,e);cacheBytes+=count*64;}
  cache.delete(m);cache.set(m,e);
  const n=indices.length,mesh=e.mesh;
  if(e.version!==m.instanceMatrix.version||e.indices.length!==n||indices.some((v,i)=>v!==e.indices[i])){
   for(let i=0;i<n;i++){m.getMatrixAt(indices[i],local);mesh.setMatrixAt(i,local);}mesh.instanceMatrix.needsUpdate=true;e.indices=indices;e.version=m.instanceMatrix.version;stats.voxelVisibilityUploads++;
  }
  mesh.count=n;mesh.material=m.material;mesh.position.copy(m.position);mesh.quaternion.copy(m.quaternion);mesh.scale.copy(m.scale);mesh.matrix.copy(m.matrix);mesh.matrixAutoUpdate=m.matrixAutoUpdate;mesh.layers.mask=m.layers.mask;mesh.renderOrder=m.renderOrder;mesh.receiveShadow=m.receiveShadow;mesh.onBeforeRender=m.onBeforeRender;mesh.onAfterRender=m.onAfterRender;
  active.push(e);m.visible=false;if(n)m.parent.add(mesh);return true;
 }
 function begin(camera,roots,enabled=true,{skipManagedPacked=false}={}){
  restore();trim();for(const k in stats)stats[k]=0;
  for(const [m,e]of cache)if(!m.parent||m.geometry!==e.geometry){disposeEntry(e);cache.delete(m);}
  if(!enabled||!camera?.isPerspectiveCamera){misses=wait=0;previousPose=previousProjection=null;return;}
  camera.updateMatrixWorld();const pose=camera.matrixWorld.elements,projection=camera.projectionMatrix.elements;
  if(!previousProjection||projection.some((x,i)=>x!==previousProjection[i])){misses=wait=0;previousProjection=projection.slice();}previousPose=pose;
  if(wait>0){wait--;stats.voxelVisibilitySkipped=1;return;}
  const start=clock(),expired=()=>clock()-start>=budgetMs,depthExpired=()=>clock()-start>=depthBudgetMs;
  try{
   camera.updateMatrixWorld();eye.setFromMatrixPosition(camera.matrixWorld);frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   raster.begin(camera);groups.length=plates.length=trees.length=0;
   let visited=0;
   for(const root of roots){if(!root.visible)continue;root.updateWorldMatrix(true,false);
    for(const m of root.children){if(++visited%32===0&&expired()){stats.voxelVisibilityBudgetStops++;return;}if(!m.visible||!m.layers.test(camera.layers)||!m.isMesh||m.count===0)continue;
     if(skipManagedPacked&&m.userData.packedViewManaged&&!m.castShadow)continue;
     if(!m.userData.voxelForest&&!m.userData.packedVoxelSector&&!m.userData.terrainOccluders)continue;
     const bound=m.isInstancedMesh?m.boundingSphere:m.geometry.boundingSphere;if(!bound)continue;
     m.updateWorldMatrix(false,false);sphere.copy(bound).applyMatrix4(m.matrixWorld);if(!frustum.intersectsSphere(sphere))continue;
     const terrainWorldAligned=root.matrixWorld.elements.every((x,i)=>x===(i%5===0?1:0));
     groups.push({m,d:Math.max(0,sphere.center.distanceTo(eye)-sphere.radius),terrainWorldAligned});
    }
   }
   if(expired()){stats.voxelVisibilityBudgetStops++;return;}
   groups.sort((a,b)=>a.d-b.d);
   // Prioritize foreground terrain and crown plates. Each recorded face is
   // an actual quad in the mesh; screen cells are written only if fully
   // covered, making the proof conservative even through canopy holes.
   for(const {m,terrainWorldAligned}of groups){
    if(depthExpired())break;
    if(terrainWorldAligned&&m.userData.terrainOccluders){for(const face of m.userData.terrainOccluders){if(plates.length>=Math.floor(maxFaces*.35))break;if(face.top!==undefined&&eye.y<=face.top+.02)continue;plates.push(face);}}
    if(!m.userData.voxelForest||!m.geometry.userData.voxelOccluders?.length||m.userData.biomeVegetationPart!=='foliage'||m.material?.userData?.voxelFoliageCutout)continue;
    for(let i=0;i<m.count&&trees.length<maxOccluderTrees*4;i++){m.getMatrixAt(i,local);world.multiplyMatrices(m.matrixWorld,local);center.setFromMatrixPosition(world);trees.push({m,i,d:center.distanceToSquared(eye)});}
   }
   for(const face of plates){if(depthExpired())break;if(raster.add(face))stats.voxelVisibilityOccluderFaces++;}
   trees.sort((a,b)=>a.d-b.d);
   const coordinates=new Array(12);
   outer:for(const {m,i}of trees.slice(0,maxOccluderTrees)){
    m.getMatrixAt(i,local);world.multiplyMatrices(m.matrixWorld,local);
    for(const face of m.geometry.userData.voxelOccluders){
     if(depthExpired()||stats.voxelVisibilityOccluderFaces>=maxFaces)break outer;
     normal.fromArray(face.normal).transformDirection(world);p.fromArray(face.points).applyMatrix4(world);if(normal.dot(center.copy(eye).sub(p))<=0)continue;
     for(let j=0;j<12;j+=3){p.fromArray(face.points,j).applyMatrix4(world);p.toArray(coordinates,j);}
     if(raster.add({points:coordinates}))stats.voxelVisibilityOccluderFaces++;
    }
   }
   stats.voxelVisibilityCovered=raster.covered();if(!stats.voxelVisibilityCovered||expired()){if(expired())stats.voxelVisibilityBudgetStops++;return;}raster.seal();
   // Highest geometry cost first. Retain original caster meshes for sun
   // and point light cameras; restore all originals before a mirror pass.
   const candidates=groups.filter(({m})=>(m.userData.voxelForest&&m.isInstancedMesh||m.userData.packedVoxelSector)&&!m.castShadow&&m.geometry.boundingBox).sort((a,b)=>forestDrawTriangles(b.m,b.m.geometry)-forestDrawTriangles(a.m,a.m.geometry));
   for(const {m}of candidates){
    if(expired()){stats.voxelVisibilityBudgetStops++;break;}
    if(m.userData.packedVoxelSector){
     box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);stats.voxelVisibilityTested++;
     if(!frustum.intersectsBox(box)||raster.covered()&&raster.hiddenBox(box)){
      const off=!frustum.intersectsBox(box);active.push({source:m});m.visible=false;
      if(off)stats.voxelVisibilityFrustum++;else stats.voxelVisibilityOccluded++;
      stats.voxelVisibilityTriangles+=forestDrawTriangles(m,m.geometry);stats.voxelVisibilityBatches++;
     }
     continue;
    }
    const keep=[];let off=0,hidden=0,complete=true;
    for(let i=0;i<m.count;i++){
     if(i%16===0&&expired()){complete=false;break;}
     bounds(m,i,box);stats.voxelVisibilityTested++;
     if(!frustum.intersectsBox(box)){off++;continue;}
     if(raster.covered()&&raster.hiddenBox(box)){hidden++;continue;}
     keep.push(i);
    }
    if(!complete){stats.voxelVisibilityBudgetStops++;break;}
    // Do not upload a whole new matrix buffer to save just a few faces.
    if(!off&&!hidden||keep.length>0&&(off+hidden)*cost(m)<500)continue;
    if(!publish(m,keep))continue;const saved=off+hidden;stats.voxelVisibilityFrustum+=off;stats.voxelVisibilityOccluded+=hidden;stats.voxelVisibilityTriangles+=saved*cost(m);stats.voxelVisibilityBatches++;
   }
  }catch(error){restore();stats.voxelVisibilityTriangles=stats.voxelVisibilityBatches=stats.voxelVisibilityFrustum=stats.voxelVisibilityOccluded=0;}
  finally{stats.voxelVisibilityMs=clock()-start;if(!stats.voxelVisibilityOccluded&&stats.voxelVisibilityTriangles<500000){if(++misses>=2)wait=Math.min(120,15*(misses-1));}else{misses=wait=0;}}
 }
 return {begin,restore,dispose,stats:()=>({...stats,voxelVisibilityCacheBytes:cacheBytes,voxelVisibilityCacheEntries:cache.size,voxelVisibilityCacheEvictions:cacheEvictions})};
}
