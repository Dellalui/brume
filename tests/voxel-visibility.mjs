import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {naturalBlockTreeTransform,naturalBlockTreeLayout,naturalBlockTreeWorldBlocks,naturalBlockTreeGeometry} from '../dist/voxel-tree.mjs';
import {createTerrainDepth} from '../dist/terrain-occlusion.mjs';
import {createVoxelVisibility} from '../dist/voxel-visibility.mjs';
const graph=[[0,0,.5,.2,-1,'round'],[0,0,3,.2,0,'round'],[1,0,4,.1,1,'round']],clusters=[{x:0,y:0,z:4,rx:2,ry:2,rz:2}],config={foliageDensity:.8},seed=42;
const t=naturalBlockTreeTransform({angle:1.7},{scale:1.13});assert.equal(t.turns,1);assert.equal(t.scale,1.25);
const layout=naturalBlockTreeLayout(graph,clusters,config,seed,t.scale),blocks=naturalBlockTreeWorldBlocks(graph,clusters,config,seed,{x:50.5,y:60.5,z:3,angle:t.angle,scale:t.scale});
assert.deepEqual(blocks,layout.map(b=>({...b,x:50-b.y,y:60+b.x,z:b.z+3})));
const {wood,leaves}=naturalBlockTreeGeometry(T,graph,clusters,config,seed,t.scale);
assert(wood.index.count>0&&leaves.index.count>0);assert(leaves.userData.voxelOccluders.length>0);
const cam=new T.PerspectiveCamera(60,1,.1,1000);cam.position.set(0,0,0);cam.lookAt(0,0,-1);cam.updateMatrixWorld();
const depth=createTerrainDepth(128,64);depth.begin(cam);assert(depth.add({points:[-20,-20,-10,20,-20,-10,20,20,-10,-20,20,-10]}));depth.seal();
assert(depth.hiddenBox(new T.Box3(new T.Vector3(-1,-1,-30),new T.Vector3(1,1,-28))));assert(!depth.hiddenBox(new T.Box3(new T.Vector3(-1,-1,-8),new T.Vector3(1,1,-6))));
depth.begin(cam);depth.add({points:[-20,-20,-10,0,-20,-10,0,20,-10,-20,20,-10]});depth.seal();assert(!depth.hiddenBox(new T.Box3(new T.Vector3(-1,-1,-30),new T.Vector3(1,1,-28))));
const group=new T.Group(),g=new T.BoxGeometry(2,2,2,8,8,8),mat=new T.MeshBasicMaterial(),m=new T.InstancedMesh(g,mat,2);g.computeBoundingBox();m.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-30));m.setMatrixAt(1,new T.Matrix4().makeTranslation(0,0,-5));m.computeBoundingSphere();m.userData.voxelForest=true;group.add(m);
const occluder=new T.Mesh(new T.BoxGeometry(40,40,1),mat);occluder.position.z=-10;occluder.geometry.computeBoundingSphere();occluder.userData.terrainOccluders=[{points:[-20,-20,-10,20,-20,-10,20,20,-10,-20,20,-10],area:1600}];group.add(occluder);
const visibility=createVoxelVisibility({clock:()=>0});visibility.begin(cam,[group]);assert(!m.visible,'occluded expensive instance must be omitted');const compact=group.children.find(x=>x!==m&&x!==occluder);assert.equal(compact?.count,1);assert(visibility.stats().voxelVisibilityOccluded>=1);assert(visibility.stats().voxelVisibilityTriangles>=500);visibility.restore();assert(m.visible);assert(!compact.parent);m.castShadow=true;visibility.begin(cam,[group]);assert(m.visible,'keep shadow casters');visibility.restore();m.castShadow=false;occluder.visible=false;visibility.begin(cam,[group]);assert(m.visible,'no stale occlusion after occluder removal');visibility.dispose();
wood.dispose();leaves.dispose();g.dispose();mat.dispose();occluder.geometry.dispose();
console.log('PASS: canonical grid tree, conservative hierarchical depth, near geometry and canopy hole retained.');

// Enlarging a continuous trunk must never leave artificial half-cell
// gaps. The original centre-only mapping fails at 1.5 and 2.
const straight=[[0,0,0,.15,-1,'round'],[0,0,6,.15,0,'round']];
for(const scale of [1.25,1.5,1.75,2,2.5]){
 const blocks=naturalBlockTreeLayout(straight,[],{foliageDensity:0},1,scale).filter(b=>b.x===0&&b.y===0&&b.m===0),slots=new Set();
 for(const b of blocks)for(let z=b.z;z<b.z+b.height;z+=.5)slots.add(z);
 assert(slots.size>=13*scale,'enlarged trunk retains its volume');
 for(let z=Math.min(...slots);z<=Math.max(...slots);z+=.5)assert(slots.has(z),'no scale-induced half-block gap at '+scale+' / '+z);
}
console.log('PASS: enlarged deterministic block-tree trunks remain solid.');
