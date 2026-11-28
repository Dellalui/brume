import * as T from './vendor/three.module.min.js';
import {liquidVertexStyle} from './liquid-style.mjs';
// Natural water shares the editable water block's shader and vertex style.
// Oceans are implicit surfaces rather than millions of flowing sources.
export function naturalWaterMesh(rects,originX,originY,material,clipped=[]){
 const positions=clipped.slice();
 for(const r of rects){
  if(!Number.isFinite(r.water)||r.water<=r.height)continue;
  const x=r.x-originX,z=r.y-originY,a=x+r.w,b=z+r.d,h=r.water+.002;
  positions.push(x,h,z,x,h,b,a,h,b,x,h,z,a,h,b,a,h,z);
 }
 if(!positions.length)return null;
 const geometry=new T.BufferGeometry(),count=positions.length/3,normals=new Float32Array(positions.length),style=liquidVertexStyle('water');
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const fill=values=>{const a=new Float32Array(count*3);for(let i=0;i<count;i++)a.set(values,i*3);return new T.BufferAttribute(a,3)};
 for(let i=0;i<count;i++)normals[i*3+1]=1;
 geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
 geometry.setAttribute('liquidColorA',fill(style.a));geometry.setAttribute('liquidColorB',fill(style.b));geometry.setAttribute('liquidStyleParams',fill(style.params));
 geometry.computeBoundingSphere();
 const mesh=new T.Mesh(geometry,material);mesh.position.set(originX,0,originY);mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData.naturalWater=true;mesh.raycast=()=>{};
 return mesh;
}
