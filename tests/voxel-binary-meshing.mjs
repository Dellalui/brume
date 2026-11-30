import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {greedyTreeFaces,naturalBlockTreeGeometry} from '../dist/voxel-tree.mjs';
import {geometryBufferBytes} from '../dist/voxel-memory.mjs';
import {prepareVoxelDirectionalRanges} from '../dist/voxel-face-culling.mjs';
// Fuzz disconnected shapes, negative coordinates, holes and mixed materials.
let seed=9231;function rng(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
for(let trial=0;trial<48;trial++){
 const cells=new Map();for(let x=-7;x<9;x++)for(let y=-5;y<7;y++)for(let z=-3;z<5;z++)if(rng()<.35){const p={x,y,z,m:rng()<.65?0:1};cells.set([x,y,z].join(','),p);}
 for(const compareAxes of [false,true])assert.deepEqual(greedyTreeFaces(cells,.5,{compareAxes}),greedyTreeFaces(cells,.5,{compareAxes,binary:false}));
}
const sparse=new Map([['-5000,0,0',{x:-5000,y:0,z:0,m:0}],['5000,0,0',{x:5000,y:0,z:0,m:0}]]);
assert.deepEqual(greedyTreeFaces(sparse),greedyTreeFaces(sparse,.5,{binary:false}));
const graph=[[0,0,.5,.2,-1,'round'],[0,0,3,.2,0,'round'],[1,0,4,.1,1,'round']],clusters=[{x:0,y:0,z:4,rx:2,ry:2,rz:2}];
const {wood,leaves}=naturalBlockTreeGeometry(T,graph,clusters,{foliageDensity:.8},42,1);
for(const g of [wood,leaves]){
 const n=g.attributes.normal,p=g.attributes.position;assert(n.array instanceof Int8Array&&n.normalized);
 const index=g.index,plan=prepareVoxelDirectionalRanges(g);assert.equal(g.index,index);assert.equal(plan.count,index.count);
 assert.equal(plan.ranges[1],index.count);
 for(let i=0;i<n.count;i++)assert.equal(Math.abs(n.getX(i))+Math.abs(n.getY(i))+Math.abs(n.getZ(i)),1);
 assert(geometryBufferBytes(g)<=p.count*23+g.index.array.byteLength);
 g.dispose();
}
console.log('PASS: exact binary rectangle parity, compact axis normals, immutable directional index.');
