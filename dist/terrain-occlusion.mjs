import * as T from './vendor/three.module.min.js';
import {forestDrawTriangles} from './forest-clusters.mjs';
// Conservative low-resolution software depth: a cell is covered ONLY
// when all four corners are strictly inside one actual opaque face.
// Store the farthest view-space depth of that face. No samples, readbacks,
// alpha-test foliage, approximate bounding boxes or guessed visibility.
export function createTerrainDepth(columns=64,rows=36){
 const depth=new Float64Array(columns*rows),point=new T.Vector3(),clip=new T.Vector4(),polygon=[],edges=[];
 let view=null,projection=null,near=0,far=0,covered=0,pyramid=null;
 const screen=(x,y,z,out)=>{
  clip.set(x,y,z,1).applyMatrix4(projection);
  if(!Number.isFinite(clip.w)||clip.w<=0)return false;
  out.x=(clip.x/clip.w+1)*columns*.5;out.y=(clip.y/clip.w+1)*rows*.5;
  return Number.isFinite(out.x)&&Number.isFinite(out.y);
 };
 function begin(camera){
  camera.updateMatrixWorld();view=camera.matrixWorldInverse;projection=camera.projectionMatrix;near=camera.near;far=camera.far;
  depth.fill(Infinity);covered=0;pyramid=null;
 }
 function add(plate){
  polygon.length=0;let farthest=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(let i=0;i<12;i+=3){
   point.fromArray(plate.points,i).applyMatrix4(view);const d=-point.z;
   // An uncertain near/far clip is never an occluder.
   if(d<=near+.02||d>=far-.02)return false;
   const p={x:0,y:0};if(!screen(point.x,point.y,point.z,p))return false;
   polygon.push(p);farthest=Math.max(farthest,d);minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);
  }
  const x0=Math.max(0,Math.ceil(minX)),x1=Math.min(columns,Math.floor(maxX)),y0=Math.max(0,Math.ceil(minY)),y1=Math.min(rows,Math.floor(maxY));
  if(x1<=x0||y1<=y0)return false;
  let signed=0;for(let i=0;i<4;i++){const a=polygon[i],b=polygon[(i+1)%4];signed+=a.x*b.y-a.y*b.x;}
  if(Math.abs(signed)<1e-7)return false;
  const sign=Math.sign(signed);edges.length=0;
  for(let i=0;i<4;i++){
   const a=polygon[i],b=polygon[(i+1)%4],dx=sign*(b.x-a.x),dy=sign*(b.y-a.y);
   // Inward offset of .03 tiles protects world-coordinate/float errors.
   edges.push({a,b,dx,dy,limit:.03*(Math.abs(dx)+Math.abs(dy))});
  }
  let changed=false;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   if(!edges.every(e=>e.dx*(y+(e.dx<0?1:0)-e.a.y)-e.dy*(x+(e.dy>0?1:0)-e.a.x)>e.limit))continue;
   const i=y*columns+x;if(depth[i]<=farthest)continue;
   if(depth[i]===Infinity)covered++;depth[i]=farthest;changed=true;
  }
  if(changed)pyramid=null;return changed;
 }
 const projected={x:0,y:0};
 // Conservative hierarchical Z buffer. A parent stores the farthest
 // depth in its children; an uncovered pixel propagates Infinity.
 function seal(){
  pyramid=[{w:columns,h:rows,data:depth,step:1}];
  while(pyramid.at(-1).w>1||pyramid.at(-1).h>1){const p=pyramid.at(-1),w=Math.ceil(p.w/2),h=Math.ceil(p.h/2),data=new Float64Array(w*h);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){let max=-Infinity;for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const xx=x*2+dx,yy=y*2+dy;if(xx<p.w&&yy<p.h)max=Math.max(max,p.data[yy*p.w+xx]);}data[y*w+x]=max;}pyramid.push({w,h,data,step:p.step*2});
  }
 }
 function rectangleHidden(x0,y0,x1,y1,limit){
  if(!pyramid)seal();
  function test(level,x,y){const p=pyramid[level],s=p.step,l=x*s,t=y*s,r=Math.min(columns,l+s)-1,b=Math.min(rows,t+s)-1;if(r<x0||l>x1||b<y0||t>y1)return true;
   if(p.data[y*p.w+x]<limit)return true;
   if(level===0||l>=x0&&r<=x1&&t>=y0&&b<=y1)return false;
   const q=pyramid[level-1];for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const xx=x*2+dx,yy=y*2+dy;if(xx<q.w&&yy<q.h&&!test(level-1,xx,yy))return false;}return true;
  }return test(pyramid.length-1,0,0);
 }
 function hiddenBox(box){
  if(!covered||box.isEmpty())return false;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,nearest=Infinity;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){point.set(x,y,z).applyMatrix4(view);const d=-point.z;if(d<=near+.02||d>=far-.02||!screen(point.x,point.y,point.z,projected))return false;nearest=Math.min(nearest,d);minX=Math.min(minX,projected.x);minY=Math.min(minY,projected.y);maxX=Math.max(maxX,projected.x);maxY=Math.max(maxY,projected.y);}
  if(maxX<=0||minX>=columns||maxY<=0||minY>=rows)return false;
  const x0=Math.max(0,Math.floor(minX-.04)),x1=Math.min(columns-1,Math.floor(maxX+.04)),y0=Math.max(0,Math.floor(minY-.04)),y1=Math.min(rows-1,Math.floor(maxY+.04));
  return rectangleHidden(x0,y0,x1,y1,nearest-Math.max(.08,nearest*.001));
 }
 function hidden(sphere){
  if(!covered||!Number.isFinite(sphere.radius)||sphere.radius<0)return false;
  point.copy(sphere.center).applyMatrix4(view);const x=point.x,y=point.y,z=point.z,r=sphere.radius,nearest=-z-r;
  if(nearest<=near+.02||-z+r>=far-.02)return false;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  // The view-aligned cube encloses the entire sphere. Project all eight
  // corners; the resulting rectangle is an OUTER bound of the mesh.
  for(const dx of [-r,r])for(const dy of [-r,r])for(const dz of [-r,r]){
   if(!screen(x+dx,y+dy,z+dz,projected))return false;
   minX=Math.min(minX,projected.x);minY=Math.min(minY,projected.y);maxX=Math.max(maxX,projected.x);maxY=Math.max(maxY,projected.y);
  }
  if(maxX<=0||minX>=columns||maxY<=0||minY>=rows)return false; // normal frustum handles this
  const x0=Math.max(0,Math.floor(minX-.04)),x1=Math.min(columns-1,Math.floor(maxX+.04)),y0=Math.max(0,Math.floor(minY-.04)),y1=Math.min(rows-1,Math.floor(maxY+.04));
  const margin=Math.max(.08,nearest*.001);
  for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)if(depth[yy*columns+xx]+margin>=nearest)return false;
  return true;
 }
 return {begin,add,hidden,hiddenBox,seal,covered:()=>covered,total:columns*rows};
}
// Frame-local visibility only. No change to world data, raycast, collision
// or shadow-map contents. During a shadow update, retain every caster.
export function createTerrainOcclusion({clock=()=>performance.now(),budgetMs=3,plateBudgetMs=1.5,maxCandidates=8192}={}){
 const raster=createTerrainDepth(),sphere=new T.Sphere(),box=new T.Box3(),eye=new T.Vector3(),hidden=[],plates=[];let proofReady=false;
 // Negative-result backoff: if expensive software depth proves no hidden
 // meshes, drawing normally is both faster on the CPU and pixel-identical.
 // Never cache a positive visibility decision across frames.
 let misses=0,cooldown=0,motionMisses=0,motionCooldown=0,shadowMisses=0,shadowCooldown=0,lastRoots=[],lastPose=null,lastProjection=null,lastContext=null;
 const benefit=[{misses:0,wait:0},{misses:0,wait:0}];
 function resetBenefit(){for(const b of benefit)b.misses=b.wait=0;}
 function resetProbe(){misses=cooldown=motionMisses=motionCooldown=shadowMisses=shadowCooldown=0;lastPose=lastProjection=null;lastRoots=[];}
 function similarView(camera,roots){
  if(!lastPose||!lastProjection||lastRoots.length!==roots.length||roots.some((r,i)=>r!==lastRoots[i]))return false;
  const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
  if(p.some((v,i)=>v!==lastProjection[i]))return false;
  // Reprobe promptly after translation by two cells or a meaningful turn.
  return (m[12]-lastPose[12])**2+(m[13]-lastPose[13])**2+(m[14]-lastPose[14])**2<=4&&
   (m[8]-lastPose[8])**2+(m[9]-lastPose[9])**2+(m[10]-lastPose[10])**2<=.003&&
   (m[0]-lastPose[0])**2+(m[1]-lastPose[1])**2+(m[2]-lastPose[2])**2<=.003;
 }
 function rememberProbe(camera,roots){
  lastRoots=roots.slice();lastPose=camera.matrixWorld.elements.slice();lastProjection=camera.projectionMatrix.elements.slice();
 }
 const stats={terrainOcclusionPlates:0,terrainOcclusionCovered:0,terrainOcclusionTested:0,terrainOcclusionCulled:0,terrainOcclusionTriangles:0,terrainOcclusionMs:0,terrainOcclusionSkipped:0,terrainOcclusionCandidates:0,terrainOcclusionBudgetStops:0,terrainOcclusionMotionSkipped:0,terrainOcclusionShadowSkipped:0,terrainOcclusionYieldSkipped:0};
 function restore(){for(const mesh of hidden)mesh.visible=true;hidden.length=0;}
 function begin(camera,roots,enabled,shadows,context=null,occluders=null){
  proofReady=false;restore();for(const key in stats)stats[key]=0;
  if(!enabled||!camera.isPerspectiveCamera){resetProbe();resetBenefit();lastContext=null;return;}
  if(context!==lastContext){resetProbe();resetBenefit();lastContext=context;}
  const trial=benefit[shadows?1:0];
  // Repeated zero-yield probes remain unprofitable across a moving camera
  // or changing projection. Re-test periodically without hiding anything.
  if(trial.wait>0){trial.wait--;stats.terrainOcclusionSkipped=stats.terrainOcclusionYieldSkipped=1;return;}
  const start=clock();let probed=false,similar=false;try{
   camera.updateMatrixWorld();
   const incompatible=lastProjection&&(lastRoots.length!==roots.length||roots.some((r,i)=>r!==lastRoots[i])||camera.projectionMatrix.elements.some((v,i)=>v!==lastProjection[i]));
   if(incompatible)resetProbe();
   // Moving negative probes must not reset the global probe rate. Shadow
   // refreshes have an independent budget because casters cannot be hidden.
   if(shadows&&shadowCooldown>0){shadowCooldown--;stats.terrainOcclusionSkipped=stats.terrainOcclusionShadowSkipped=1;return;}
   if(!shadows&&motionCooldown>0){motionCooldown--;stats.terrainOcclusionSkipped=stats.terrainOcclusionMotionSkipped=1;return;}
   similar=similarView(camera,roots);
   if(!similar&&!shadows){misses=0;cooldown=0;}
   if(!shadows&&cooldown>0){cooldown--;stats.terrainOcclusionSkipped=1;return;}
   probed=true;rememberProbe(camera,roots);
   eye.setFromMatrixPosition(camera.matrixWorld);raster.begin(camera);plates.length=0;
   let visited=0;
   function collect(m){
    if(++visited%32===0&&clock()-start>=plateBudgetMs)return false;
    if(!m.visible||!m.layers.test(camera.layers)||!m.userData.terrainOccluders)return true;
    for(const p of m.userData.terrainOccluders){
     if(plates.length>=maxCandidates||++visited%32===0&&clock()-start>=plateBudgetMs)return false;
     if(p.top!==undefined&&eye.y<=p.top+.02)continue;
     const x=(p.points[0]+p.points[6])*.5,y=(p.points[1]+p.points[7])*.5,z=(p.points[2]+p.points[8])*.5;
     const score=p.area/Math.max(1,(x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2);
     plates.push({p,score});
    }
    return true;
   }
   function aligned(root){return root?.visible&&root.position.lengthSq()===0&&root.quaternion.x===0&&root.quaternion.y===0&&root.quaternion.z===0&&root.quaternion.w===1&&root.scale.x===1&&root.scale.y===1&&root.scale.z===1;}
   // The surface publisher already knows which meshes contain plates.
   // Do not walk thousands of tree meshes before finding nearby terrain.
   if(occluders){for(const m of occluders)if(aligned(m.parent)&&!collect(m)){stats.terrainOcclusionBudgetStops++;break;}}
   else gather:for(const root of roots)if(aligned(root))for(const m of root.children)if(!collect(m)){stats.terrainOcclusionBudgetStops++;break gather;}
   // Only a bounded number of the largest apparent actual faces can
   // contribute to the proof. Missing occluders never hide anything.
   stats.terrainOcclusionCandidates=plates.length;
   if(clock()-start>=budgetMs)return;
   plates.sort((a,b)=>b.score-a.score);
   for(let i=0;i<Math.min(768,plates.length);i++){
    raster.add(plates[i].p);stats.terrainOcclusionPlates++;
    if(raster.covered()===raster.total||i%16===15&&clock()-start>plateBudgetMs)break;
   }
   stats.terrainOcclusionCovered=raster.covered();
   if(!raster.covered()||clock()-start>=budgetMs)return;
   raster.seal();proofReady=true;
   visited=0;
   outer:for(const root of roots){
    if(!root.visible)continue;
    root.updateWorldMatrix(true,false);
    for(const m of root.children){
     if(++visited%32===0&&clock()-start>=budgetMs){stats.terrainOcclusionBudgetStops++;break outer;}
     const u=m.userData;
     if(!m.visible||!m.isMesh||!m.layers.test(camera.layers)||!m.frustumCulled||shadows&&m.castShadow||!(u.horizonGround||u.horizonWall||u.biomeVegetation||u.horizonProxy||u.reliefBatch&&!u.cutOverlay)||m.count===0)continue;
     const bound=m.isInstancedMesh?m.boundingSphere:m.geometry.boundingSphere;
     if(!bound)continue;
     m.updateWorldMatrix(false,false);sphere.copy(bound).applyMatrix4(m.matrixWorld);
     stats.terrainOcclusionTested++;
     if(u.packedVoxelSector&&m.geometry.boundingBox?raster.hiddenBox(box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)):raster.hidden(sphere)){
      m.visible=false;hidden.push(m);stats.terrainOcclusionCulled++;stats.terrainOcclusionTriangles+=forestDrawTriangles(m,m.geometry);
     }
     // Fail open under load. This experimental CPU pass must not become
     // the very streaming stall it is designed to remove.
     if(stats.terrainOcclusionTested%32===0&&clock()-start>budgetMs)break outer;
    }
   }
  }catch(error){proofReady=false;restore();stats.terrainOcclusionCulled=stats.terrainOcclusionTriangles=0;}
  finally{
   if(probed){
    if(stats.terrainOcclusionTriangles>0){trial.misses=trial.wait=0;}else if(++trial.misses>=12)trial.wait=Math.min(120,30*(trial.misses-11));
    if(stats.terrainOcclusionCulled>0){if(shadows)shadowMisses=shadowCooldown=0;else misses=cooldown=motionMisses=motionCooldown=0;}
    // Shadow-only probes cannot conclude that the normal camera pass has
    // no useful occluders. Back them off independently instead.
    else if(shadows){if(++shadowMisses>=2)shadowCooldown=Math.min(31,2**Math.min(shadowMisses,5)-1);}
    else{
     if(++misses>=2)cooldown=Math.min(31,2**Math.min(misses,5)-1);
     if(!similar)motionMisses++;else motionMisses=Math.max(0,motionMisses-1);
     if(motionMisses>=4)motionCooldown=Math.min(31,2**Math.min(motionMisses-1,5)-1);
    }
   }
   stats.terrainOcclusionMs=clock()-start;
  }
 }
 return {begin,restore,hasProof:()=>proofReady,hiddenBox:box=>proofReady&&raster.hiddenBox(box),stats:()=>({...stats})};
}
