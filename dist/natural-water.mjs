import * as T from './vendor/three.module.min.js';
// Natural sea/lake surfaces are static and separate from placed liquid sources.
// One local instanced mesh per LOD layer; no individual water blocks in saves.
export function naturalWaterMesh(rects,originX,originY,material){
 const wet=rects.filter(r=>Number.isFinite(r.water)&&r.water>r.height);
 if(!wet.length)return null;
 const geometry=new T.PlaneGeometry(1,1);geometry.rotateX(-Math.PI/2);
 const mesh=new T.InstancedMesh(geometry,material,wet.length),dummy=new T.Object3D();
 mesh.position.set(originX,0,originY);mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData.naturalWater=true;mesh.raycast=()=>{};
 for(let i=0;i<wet.length;i++){const r=wet[i];dummy.position.set(r.x+r.w/2-originX,r.water+.002,r.y+r.d/2-originY);dummy.scale.set(r.w,1,r.d);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
 mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();return mesh;
}
