import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {reflectedWaterCamera,reflectionViewTransform} from '../dist/water-planar-reflection.mjs';
for(const head of [0.002,6.002,12.002]){
 for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const x=131072,z=131072,dx=Math.sin(yaw),dz=-Math.cos(yaw);
  const main=new T.PerspectiveCamera(75,2,.05,3000);main.position.set(x,head+8,z);
  const surface=new T.Vector3(x+dx*4,head,z+dz*4);main.lookAt(surface);main.updateMatrixWorld(true);
  const mirror=reflectedWaterCamera(main,head);assert(mirror);assert(Math.abs(mirror.position.y-(head-8))<1e-8);
  const above=new T.Vector3(x+dx*10,head+12,z+dz*10).project(mirror);
  const below=new T.Vector3(x+dx*2,head-4,z+dz*2).project(mirror);
  assert(Math.abs(above.x)<1e-6&&Math.abs(above.y)<1e-6&&above.z>-1&&above.z<1,'off-screen object lies in reflected camera');
  assert(below.z<-1,'oblique clipping excludes submerged geometry');
  const view=surface.clone().applyMatrix4(main.matrixWorldInverse);
  const reflected=view.clone().applyMatrix4(reflectionViewTransform(main,mirror));
  const expected=surface.clone().project(mirror);
  assert(reflected.distanceTo(expected)<1e-8,'camera-relative projection at large world coordinates');
 }
}
const below=new T.PerspectiveCamera();below.position.y=-1;assert.equal(reflectedWaterCamera(below,0),null);
console.log('PASS: reflected cameras at arbitrary yaw, steep pitch and elevated planes; clipped submerged geometry and large-coordinate projection.');
