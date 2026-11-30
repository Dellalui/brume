import * as T from './vendor/three.module.min.js';
const EPS=.01;
// A batch may contain all four rotations. In each rotation group cache
// translation extrema in template space. No per-tree scan on camera motion.
export function voxelInstanceExtents(mesh){
 const groups=new Map(),m=new T.Matrix4();
 for(let i=0;i<mesh.count;i++){
  mesh.getMatrixAt(i,m);const e=m.elements;
  const a=Math.round(e[0]),b=Math.round(e[2]),c=Math.round(e[8]),d=Math.round(e[10]);
  if(Math.abs(e[0]-a)>1e-5||Math.abs(e[2]-b)>1e-5||Math.abs(e[8]-c)>1e-5||Math.abs(e[10]-d)>1e-5||a*a+b*b!==1||c*c+d*d!==1||a*c+b*d!==0||a*d-b*c!==1||Math.abs(e[5]-1)>1e-5||[1,3,4,6,7,9,11].some(j=>Math.abs(e[j])>1e-5)||e[15]!==1)return null;
  const id=[a,b,c,d].join(',');let g=groups.get(id);
  if(!g){g={a,b,c,d,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};groups.set(id,g);}
  const p=[a*e[12]+b*e[14],e[13],c*e[12]+d*e[14]];
  for(let j=0;j<3;j++){g.min[j]=Math.min(g.min[j],p[j]);g.max[j]=Math.max(g.max[j],p[j]);}
 }
 return [...groups.values()];
}
export function voxelBackfaceMask(groups,eye,box){
 if(!groups?.length||!box||box.isEmpty())return 0;
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const g of groups){const e=[g.a*eye.x+g.b*eye.z,eye.y,g.c*eye.x+g.d*eye.z];for(let j=0;j<3;j++){min[j]=Math.min(min[j],e[j]-g.max[j]);max[j]=Math.max(max[j],e[j]-g.min[j]);}}
 let mask=0;
 for(let j=0;j<3;j++){const k=['x','y','z'][j];if(max[j]<box.min[k]-EPS)mask|=1<<(j*2+1);if(min[j]>box.max[k]+EPS)mask|=1<<(j*2);}
 return mask;
}
export function voxelDirectionalIndex(geometry,mask){
 const normal=geometry.attributes.normal,index=geometry.index?.array;if(!index||!normal)return null;
 const out=[];
 for(let i=0;i<index.length;i+=3){const n=index[i],v=[normal.getX(n),normal.getY(n),normal.getZ(n)];let bit=0;for(let j=0;j<3;j++)if(Math.abs(v[j])>.999)bit=1<<(2*j+(v[j]>0?1:0));
  if(!(mask&bit))out.push(index[i],index[i+1],index[i+2]);
 }
 return out;
}
export function createVoxelFaceCulling({maxIndexBytes=8*1024*1024,maxVariants=256}={}){
 const extents=new WeakMap(),variants=new Map(),active=[],inverse=new T.Matrix4(),eye=new T.Vector3(),localEye=new T.Vector3(),pv=new T.Matrix4(),frustum=new T.Frustum(),sphere=new T.Sphere();
 const lru=new Map(),listeners=new Map();let indexBytes=0,evictions=0;
 function removeVariant(g,mask,v){const by=variants.get(g);by?.delete(mask);if(v!==g){indexBytes-=v.index.array.byteLength;lru.delete(v);v.dispose();evictions++;}if(by&&!by.size){variants.delete(g);const fn=listeners.get(g);if(fn)g.removeEventListener('dispose',fn);listeners.delete(g);}}
 function trim(){while(lru.size&&(lru.size>maxVariants||indexBytes>maxIndexBytes)){const [v,{g,mask}]=lru.entries().next().value;removeVariant(g,mask,v);}}
 const stats={voxelBackfaceTriangles:0,voxelBackfaceMirrorTriangles:0,voxelBackfaceBatches:0,voxelBackfaceMs:0,voxelBackfaceVariants:0};
 function restore(){for(const [m,g]of active)m.geometry=g;active.length=0;}
 function startFrame(){restore();trim();for(const k in stats)stats[k]=0;}
 function variant(g,mask){
  let byMask=variants.get(g);if(!byMask){byMask=new Map();variants.set(g,byMask);const fn=()=>{for(const [k,v]of [...byMask])removeVariant(g,k,v);};listeners.set(g,fn);g.addEventListener('dispose',fn);}
  if(byMask.has(mask)){const v=byMask.get(mask);if(v!==g){const e=lru.get(v);lru.delete(v);lru.set(v,e);}return v;}
  const idx=voxelDirectionalIndex(g,mask);
  if(!idx||idx.length===g.index.count){byMask.set(mask,g);return g;}
  const required=idx.length*(g.attributes.position.count>65535?4:2);
  if(required>maxIndexBytes||maxVariants<1)return g;
  for(const [old,{g:owner,mask:oldMask}]of lru){if(lru.size<maxVariants&&indexBytes+required<=maxIndexBytes)break;if(active.some(([m])=>m.geometry===old))continue;removeVariant(owner,oldMask,old);}
  if(lru.size>=maxVariants||indexBytes+required>maxIndexBytes)return g;
  // Eviction can empty the current owner's mask map. Reattach it before
  // publishing the new variant, with a fresh owner-dispose listener.
  if(!variants.has(g)){variants.set(g,byMask);const fn=()=>{for(const [k,v]of [...byMask])removeVariant(g,k,v);};listeners.set(g,fn);g.addEventListener('dispose',fn);}
  const v=new T.BufferGeometry();for(const [k,a]of Object.entries(g.attributes))v.setAttribute(k,a);
  v.setIndex(idx);v.boundingBox=g.boundingBox;v.boundingSphere=g.boundingSphere;byMask.set(mask,v);lru.set(v,{g,mask});indexBytes+=v.index.array.byteLength;stats.voxelBackfaceVariants++;
  return v;
 }
 function begin(camera,roots,mirror=false){
  restore();if(!camera?.isPerspectiveCamera)return;
  const start=performance.now();
  try{
   camera.updateMatrixWorld();eye.setFromMatrixPosition(camera.matrixWorld);frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   for(const root of roots){if(!root.visible)continue;root.updateWorldMatrix(true,false);
    for(const m of root.children){
     if(!m.visible||!m.userData.voxelForest||!m.isInstancedMesh||!m.count||m.castShadow||Array.isArray(m.material)||m.material.side!==T.FrontSide||!m.geometry.boundingBox||m.geometry.groups.length||!m.geometry.index||!m.boundingSphere||!m.layers.test(camera.layers))continue;
     m.updateWorldMatrix(false,false);sphere.copy(m.boundingSphere).applyMatrix4(m.matrixWorld);if(!frustum.intersectsSphere(sphere))continue;
     let e=extents.get(m);if(!e||e.version!==m.instanceMatrix.version||e.count!==m.count){e={version:m.instanceMatrix.version,count:m.count,groups:voxelInstanceExtents(m)};extents.set(m,e);}
     if(!e.groups)continue;
     inverse.copy(m.matrixWorld).invert();localEye.copy(eye).applyMatrix4(inverse);
     const g=m.geometry,mask=voxelBackfaceMask(e.groups,localEye,g.boundingBox);if(!mask)continue;
     const v=variant(g,mask);if(v===g)continue;
     active.push([m,g]);m.geometry=v;stats[mirror?'voxelBackfaceMirrorTriangles':'voxelBackfaceTriangles']+=(g.index.count-v.index.count)*m.count/3;stats.voxelBackfaceBatches++;
    }
   }
  }catch(error){restore();}
  finally{stats.voxelBackfaceMs+=performance.now()-start;}
 }
 return {startFrame,begin,restore,stats:()=>({...stats,voxelBackfaceIndexBytes:indexBytes,voxelBackfaceCachedVariants:lru.size,voxelBackfaceCacheEvictions:evictions}),dispose(){restore();for(const [g,vs]of [...variants])for(const [mask,v]of [...vs])removeVariant(g,mask,v);}};
}
