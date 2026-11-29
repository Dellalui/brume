import * as T from './vendor/three.module.min.js';
export function buildRayBuckets(bounds,cellSize=4){
 const bins=new Map();
 for(let i=0;i<bounds.length;i++){
  const b=bounds[i],key=b.min.map((v,j)=>Math.floor((v+b.max[j])/(2*cellSize))).join(',');
  let bin=bins.get(key);
  if(!bin){bin={min:[...b.min],max:[...b.max],entries:[]};bins.set(key,bin)}
  for(let j=0;j<3;j++){bin.min[j]=Math.min(bin.min[j],b.min[j]);bin.max[j]=Math.max(bin.max[j],b.max[j])}
  bin.entries.push(i);
 }
 return [...bins.values()];
}
export function rayBoxDistance(origin,direction,min,max){
 let lo=0,hi=Infinity;
 for(let i=0;i<3;i++){
  const d=direction[i],p=origin[i];
  if(Math.abs(d)<1e-12){if(p<min[i]-1e-9||p>max[i]+1e-9)return Infinity;continue}
  let a=(min[i]-p)/d,b=(max[i]-p)/d;if(a>b)[a,b]=[b,a];
  lo=Math.max(lo,a);hi=Math.min(hi,b);if(hi+1e-9<lo)return Infinity;
 }
 return lo;
}
export function rayCandidates(bins,bounds,origin,direction,maxDistance=Infinity){
 const candidates=[];
 for(const bin of bins){
  const entry=rayBoxDistance(origin,direction,bin.min,bin.max);if(!Number.isFinite(entry)||entry>maxDistance)continue;
  for(const i of bin.entries){const b=bounds[i];const d=rayBoxDistance(origin,direction,b.min,b.max);if(Number.isFinite(d)&&d<=maxDistance)candidates.push(i)}
 }
 return candidates;
}
// Preserve exact per-triangle raycasting, normal and instance ID.
export function accelerateInstancePicking(mesh,threshold=48){
 const original=mesh.raycast,instance=new T.Matrix4(),inverse=new T.Matrix4(),box=new T.Box3(),localRay=new T.Ray(),sphere=new T.Sphere(),localEnd=new T.Vector3(),proxy=new T.Mesh(),hits=[];
 let index=null;
 function rebuild(){
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
  const bounds=[];
  for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,instance);box.copy(mesh.geometry.boundingBox).applyMatrix4(instance);bounds.push({min:box.min.toArray(),max:box.max.toArray()})}
  index={geometry:mesh.geometry,version:mesh.instanceMatrix.version,count:mesh.count,bounds,bins:buildRayBuckets(bounds)};
 }
 mesh.raycast=function(raycaster,intersections){
  if(!mesh.material||mesh.morphTexture)return original.call(mesh,raycaster,intersections);
  // Match Three's enclosing-sphere broad phase BEFORE constructing a cold
  // per-instance index. Looking at the sky or away from a chunk must not
  // walk thousands of instance transforms just to reject the ray.
  if(mesh.boundingSphere===null)mesh.computeBoundingSphere();
  sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
  if(!raycaster.ray.intersectsSphere(sphere)||raycaster.ray.origin.distanceTo(sphere.center)-sphere.radius>raycaster.far)return;
  if(mesh.count<threshold)return original.call(mesh,raycaster,intersections);
  if(!index||index.geometry!==mesh.geometry||index.version!==mesh.instanceMatrix.version||index.count!==mesh.count)rebuild();
  inverse.copy(mesh.matrixWorld).invert();localRay.copy(raycaster.ray).applyMatrix4(inverse);
  const localFar=Number.isFinite(raycaster.far)?localRay.origin.distanceTo(raycaster.ray.at(raycaster.far,localEnd).applyMatrix4(inverse))+1e-7:Infinity;
  const candidates=rayCandidates(index.bins,index.bounds,localRay.origin.toArray(),localRay.direction.toArray(),localFar);
  proxy.geometry=mesh.geometry;proxy.material=mesh.material;
  for(const i of candidates){
   mesh.getMatrixAt(i,instance);proxy.matrixWorld.multiplyMatrices(mesh.matrixWorld,instance);hits.length=0;proxy.raycast(raycaster,hits);
   for(const hit of hits){hit.instanceId=i;hit.object=mesh;intersections.push(hit)}
  }
 };
 return mesh;
}

// Ground and cliff walls are axis-aligned planes, with diagonal instance
// matrices. Their cold picking path need not build thousands of JS boxes.
// Only the cheap broad phase is specialized: Three still tests the actual
// triangles, sidedness, instance IDs and world-space near/far distances.
export function acceleratePlanePicking(mesh){
 const generic=accelerateInstancePicking(mesh).raycast;
 const matrix=new T.Matrix4(),inverse=new T.Matrix4(),localRay=new T.Ray(),end=new T.Vector3(),sphere=new T.Sphere(),proxy=new T.Mesh(),hits=[];
 let validatedGeometry=null,validatedVersion=-1,validatedCount=-1,axis=-1;
 mesh.raycast=function(raycaster,intersections){
  if(!mesh.material||mesh.morphTexture)return generic.call(mesh,raycaster,intersections);
  if(mesh.boundingSphere===null)mesh.computeBoundingSphere();
  sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
  if(!raycaster.ray.intersectsSphere(sphere)||raycaster.ray.origin.distanceTo(sphere.center)-sphere.radius>raycaster.far)return;
  const g=mesh.geometry;if(!g.boundingBox)g.computeBoundingBox();
  const box=g.boundingBox,lo=[box.min.x,box.min.y,box.min.z],hi=[box.max.x,box.max.y,box.max.z],a=mesh.instanceMatrix.array;
  if(validatedGeometry!==g||validatedVersion!==mesh.instanceMatrix.version||validatedCount!==mesh.count){
   axis=lo.findIndex((v,i)=>hi[i]-v<1e-8);
   // The original raycast remains available for any unexpected transform.
   if(axis>=0)for(let i=0;i<mesh.count;i++){const k=i*16;if(a[k+1]||a[k+2]||a[k+3]||a[k+4]||a[k+6]||a[k+7]||a[k+8]||a[k+9]||a[k+11]||a[k+15]!==1||!a[k]||!a[k+5]||!a[k+10]){axis=-1;break;}}
   validatedGeometry=g;validatedVersion=mesh.instanceMatrix.version;validatedCount=mesh.count;
  }
  if(axis<0)return generic.call(mesh,raycaster,intersections);
  inverse.copy(mesh.matrixWorld).invert();localRay.copy(raycaster.ray).applyMatrix4(inverse);
  const origin=localRay.origin.toArray(),direction=localRay.direction.toArray();
  if(Math.abs(direction[axis])<1e-10)return generic.call(mesh,raycaster,intersections);
  const far=Number.isFinite(raycaster.far)?localRay.origin.distanceTo(raycaster.ray.at(raycaster.far,end).applyMatrix4(inverse))+1e-7:Infinity;
  const u=(axis+1)%3,v=(axis+2)%3,da=direction[axis],pad=1e-6;
  proxy.geometry=g;proxy.material=mesh.material;
  for(let i=0;i<mesh.count;i++){
   const k=i*16,at=a[k+12+axis],scale=a[k+axis*5];
   const t=(at+(lo[axis]+hi[axis])*.5*scale-origin[axis])/da;
   // For a nearly coplanar ray, avoid excluding any near-edge hit.
   if(t < -pad||t>far+pad)continue;
   const x=origin[u]+direction[u]*t,y=origin[v]+direction[v]*t,us=a[k+u*5],vs=a[k+v*5],ux=a[k+12+u],vy=a[k+12+v];
   if(x<ux+Math.min(lo[u]*us,hi[u]*us)-pad||x>ux+Math.max(lo[u]*us,hi[u]*us)+pad||
      y<vy+Math.min(lo[v]*vs,hi[v]*vs)-pad||y>vy+Math.max(lo[v]*vs,hi[v]*vs)+pad)continue;
   matrix.fromArray(a,k);proxy.matrixWorld.multiplyMatrices(mesh.matrixWorld,matrix);hits.length=0;proxy.raycast(raycaster,hits);
   for(const hit of hits){hit.instanceId=i;hit.object=mesh;intersections.push(hit);}
  }
 };
 return mesh;
}
