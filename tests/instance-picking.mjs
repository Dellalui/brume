import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {accelerateInstancePicking,acceleratePlanePicking,buildRayBuckets,rayCandidates} from '../dist/instance-picking.mjs';
const geometry=new T.BoxGeometry(1,1,1),material=new T.MeshBasicMaterial(),original=new T.InstancedMesh(geometry,material,4096),fast=new T.InstancedMesh(geometry,material,4096),matrix=new T.Matrix4();
const bounds=[];
for(let x=0;x<64;x++)for(let z=0;z<64;z++){
 const i=x*64+z;matrix.makeTranslation(x+.5,.5,z+.5);original.setMatrixAt(i,matrix);fast.setMatrixAt(i,matrix);bounds.push({min:[x,0,z],max:[x+1,1,z+1]});
}
fast.computeBoundingSphere();accelerateInstancePicking(fast);
let matrixReads=0;const getMatrixAt=fast.getMatrixAt;fast.getMatrixAt=function(...args){matrixReads++;return getMatrixAt.apply(this,args)};
const miss=new T.Raycaster(new T.Vector3(32.5,100,32.5),new T.Vector3(0,1,0));
assert.equal(miss.intersectObject(fast,false).length,0);assert.equal(matrixReads,0,'cold offscreen ray does not build instance index');
miss.set(new T.Vector3(32.5,100,32.5),new T.Vector3(0,-1,0));miss.far=1;assert.equal(miss.intersectObject(fast,false).length,0);assert.equal(matrixReads,0,'short ray rejects distant mesh before indexing');
assert.deepEqual(rayCandidates(buildRayBuckets(bounds),bounds,[32.5,8,32.5],[0,-1,0]),[32*64+32]);
assert.deepEqual(rayCandidates(buildRayBuckets(bounds),bounds,[32.5,8,32.5],[0,-1,0],6),[]);
assert.deepEqual(rayCandidates(buildRayBuckets(bounds),bounds,[32.5,8,32.5],[0,-1,0],7),[32*64+32]);
const ray=new T.Raycaster(),key=h=>[h.instanceId,Math.round(h.distance*1e6),...h.face.normal.toArray()];
function compare(o,d){
 ray.set(new T.Vector3(...o),new T.Vector3(...d).normalize());
 const a=ray.intersectObject(original,false).map(key).sort(),b=ray.intersectObject(fast,false).map(key).sort();assert.deepEqual(b,a);
}
for(const [o,d]of [[[32.5,8,32.5],[0,-1,0]],[[1.4,8,4.2],[.6,-.4,.8]],[[0,.5,0],[1,0,1]],[[100,4,100],[0,-1,0]],[[32,5,32],[0,-1,0]]])compare(o,d);
matrix.makeRotationY(.7).setPosition(32.5,2.5,32.5);for(const m of [original,fast]){m.setMatrixAt(2080,matrix);m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere()}
compare([32.5,8,32.5],[0,-1,0]);
for(const m of [original,fast]){m.position.set(3,0,2);m.updateMatrixWorld(true)}
compare([35.5,8,34.5],[0,-1,0]);
// Verify finite world-space reach even for scaled instance groups.
for(const m of [original,fast]){m.scale.set(2,.5,3);m.updateMatrixWorld(true)}
for(const far of [1,5,12,100]){ray.far=far;compare([68,8,99.5],[0,-1,0])}ray.far=Infinity;
const small=accelerateInstancePicking(new T.InstancedMesh(geometry,material,8));small.computeBoundingSphere();let reads=0;const read=small.getMatrixAt;small.getMatrixAt=function(...args){reads++;return read.apply(this,args)};ray.set(new T.Vector3(0,50,0),new T.Vector3(0,-1,0));ray.far=2;assert.equal(ray.intersectObject(small,false).length,0);assert.equal(reads,0,'small batches reject an out-of-reach ray without visiting instances');small.dispose();
original.dispose();fast.dispose();geometry.dispose();material.dispose();
console.log('PASS: exact Three raycast parity, instance transforms, cache invalidation and 4096-to-1 broad phase.');

import {earthWallGeometry} from '../dist/local-surface-geometry.mjs';
const planeMaterial=new T.MeshBasicMaterial({side:T.DoubleSide});
for(const geo of [new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),...[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>earthWallGeometry(dx,dy))]){
 const a=new T.InstancedMesh(geo,planeMaterial,1024),b=acceleratePlanePicking(new T.InstancedMesh(geo,planeMaterial,1024));
 for(let i=0;i<1024;i++){
  matrix.makeScale(i%3+1,i%7+1,i%4+1).setPosition(i%32,(i%5)*.5,Math.floor(i/32));a.setMatrixAt(i,matrix);b.setMatrixAt(i,matrix);
 }
 for(const m of [a,b]){m.position.set(131072,2,131072);m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();m.updateMatrixWorld(true);}
 for(const [o,d]of [[[131088.5,20,131088.5],[0,-1,0]],[[131080.3,4,131076.2],[.6,-.2,.8]],[[131082,4,131088],[1,0,0]],[[131088,2,131100],[0,0,-1]],[[131088,10,131088],[0,-1,0]]]){
  ray.set(new T.Vector3(...o),new T.Vector3(...d).normalize());for(const far of [2,12,100,Infinity]){ray.far=far;assert.deepEqual(ray.intersectObject(b,false).map(key).sort(),ray.intersectObject(a,false).map(key).sort());}
 }
 matrix.makeRotationY(.7).setPosition(16,2,16);
 for(const m of [a,b]){m.setMatrixAt(528,matrix);m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();}
 ray.set(new T.Vector3(131088,15,131088),new T.Vector3(0,-1,0));ray.far=100;assert.deepEqual(ray.intersectObject(b,false).map(key).sort(),ray.intersectObject(a,false).map(key).sort());
 a.dispose();b.dispose();geo.dispose();
}
planeMaterial.dispose();console.log('PASS: exact plane picking parity for cold ground/wall batches, large coordinates and finite reach.');
