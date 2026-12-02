import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {projectNuclearBounds} from '../dist/nuclear-cloud.mjs';
const camera=new T.PerspectiveCamera(60,1,.5,20),rect=new T.Vector4(),m=new T.Matrix4(),p=new T.Vector4();
function verify(position,scale){
 m.multiplyMatrices(camera.projectionMatrix,new T.Matrix4().compose(new T.Vector3(...position),new T.Quaternion(),new T.Vector3(...scale)));
 projectNuclearBounds(m,rect);
 for(let z=0;z<=8;z++)for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
  p.set(x/8-.5,y/8-.5,z/8-.5,1).applyMatrix4(m);if(p.w<=0||p.z< -p.w||p.z>p.w)continue;
  const u=p.x/p.w,v=p.y/p.w;if(Math.abs(u)>1||Math.abs(v)>1)continue;
  assert(u>=rect.x-1e-8&&u<=rect.z+1e-8&&v>=rect.y-1e-8&&v<=rect.w+1e-8,'visible volume sample cannot escape the conservative rectangle');
 }
 return rect.clone();
}
assert(verify([0,0,-4],[1,1,1]).z<1);
const clipped=verify([.65,0,-.8],[.5,.4,1.0]);assert(clipped.x> -1&&clipped.y> -1&&clipped.w<1,'near-plane crossing need not cover whole viewport');
assert.deepEqual(verify([0,0,0],[4,4,4]).toArray(),[-1,-1,1,1]);
assert.deepEqual(verify([0,0,3],[1,1,1]).toArray(),[0,0,0,0]);
console.log('PASS: conservative projected volume bounds for ordinary, near-clipped, inside and behind-camera views.');
