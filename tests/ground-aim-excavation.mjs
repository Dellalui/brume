import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {solidAt} from '../dist/blocks.mjs';
import {traceGroundAim} from '../dist/ground-aim.mjs';
import {targetCell,excavate} from '../dist/creative-tools.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const simple={ground:{'131073,131072':40}};
const api={activeCell:()=>true,groundAt:(m,x,y)=>m.ground[x+','+y]??0,minBlockHeight:()=>-160};
const o={x:131072.5,y:131072.5,z:8.25},d={x:1,y:0,z:0};
let hit=traceGroundAim(simple,o,d,12,api);
assert.deepEqual(hit.point.groundCell,{x:131073,y:131072,z:8});
assert.deepEqual(hit.point.normal,{x:-1,y:0,z:0});assert.equal(hit.distance,.5);
assert.equal(traceGroundAim(simple,o,d,.49,api),null,'never extend configured reach');
assert.equal(traceGroundAim(simple,o,d,.5,api).distance,.5,'hit exactly at the reach boundary');
assert.equal(traceGroundAim(simple,o,d,12,api,{cell:()=>false}),null,'no wall outside resident geometry');
assert.equal(traceGroundAim(simple,{...o,z:41},d,12,api),null,'sky never picks a cliff');
const bedrock={ground:{'131072,131072':-160}};
assert.equal(traceGroundAim(bedrock,{...o,z:-157},{x:0,y:0,z:-1},4,api).point.z,-160,'minimum floor still supports placement');
const half={ground:{'131072,131072':8.5}};
hit=traceGroundAim(half,{...o,z:12},{x:0,y:0,z:-1},8,api);
assert.deepEqual(hit.point.groundCell,{x:131072,y:131072,z:8});assert.equal(hit.point.z,8.5);
for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
 const x=131072+dx,y=131072+dy,m={ground:{[x+','+y]:40}};
 const result=traceGroundAim(m,o,{x:dx,y:dy,z:0},12,api);
 assert.deepEqual(result.point.groundCell,{x,y,z:8});
 assert.equal(result.point.normal.x,-dx||0);assert.equal(result.point.normal.y,-dy||0);
}
let samples=0;const counted={...api,groundAt(...args){samples++;return api.groundAt(...args)}};
traceGroundAim({ground:{}},o,{x:.6,y:.8,z:0},12,counted);
assert(samples<=24,'short aim samples only crossed cells, not the world');
const map=W.newMap('cliff-aim','Cliff aim',64,64);W.prepareBlocks(map);
map.terrainGenerator=normalizeGeneration({version:5,seed:'cliff-aim',vegetation:0});
map.ground={};
for(let y=12;y<=18;y++)for(let x=12;x<=19;x++)map.ground[x+','+y]=x<16?0:35;
Object.assign(map.camera,{mode:'fly',fly:{x:15.5,y:8.25,z:15.5},angle:-3*Math.PI/4,tilt:0});
const {r,canvas}=fixture(),opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'off',blockMesh:'greedy',terrainMesh:'greedy'}};
try{
 r.render(opts);
 const px=canvas.width/2,py=canvas.height/2;
 const before=r.aimAt(px,py,12);
 assert.deepEqual(targetCell(before.point),{x:16,y:15,z:8},'camera selects the actual unit inside a tall natural wall');
 assert.equal(before.id,null);
 assert.equal(r.world(px,py,.25).z,undefined);
 // Natural ground selection must not construct or query instance indices.
 for(const mesh of r.debug().reliefGroup.children.filter(m=>m.userData.earth))mesh.raycast=()=>{throw Error('natural aim used a wall mesh')};
 assert.deepEqual(targetCell(r.world(px,py,12)),{x:16,y:15,z:8});
 const changes={voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels:[]},token=r.beginRemovalEdit(map,opts.terrainEpoch);
 assert(excavate(map,16,15,8,changes));map.buildRevision=(map.buildRevision||0)+1;opts.terrainEpoch++;
 assert(r.finishRemovalEdit(map,opts.terrainEpoch,token,changes));
 assert(!solidAt(map,16,15,8.25));assert(solidAt(map,16,15,7.25));assert(solidAt(map,16,15,9.25));
 assert.equal(changes.addedVoxels.length,26,'preserve the remaining column, not destroy it');
 r.render(opts);
 assert.deepEqual(targetCell(r.aimAt(px,py,12).point),{x:17,y:15,z:8},'next click reaches the next block through the opening');
 // The previous test stopped at z=8, where the slab origin is zero.
 // Verify actual world-space mesh placement across the higher slabs,
 // and that the face left above the hole is still visibly present.
 const matrix=new T.Matrix4(),center=new T.Vector3(),heights=new Set();
 for(const m of r.debug().reliefGroup.children.filter(m=>m.userData.reliefBatch&&!m.userData.cutOverlay)){
  m.updateWorldMatrix(true,false);
  for(let i=0;i<m.count;i++){
   const b=m.userData.blocks[i];m.getMatrixAt(i,matrix);
   center.setFromMatrixPosition(matrix).applyMatrix4(m.matrixWorld);
   assert.deepEqual(center.toArray(),[b.x+.5,b.z+b.h/2,b.y+.5],'visible geometry must occupy the real block coordinates');
   heights.add(Math.floor(b.z/16));
  }
 }
 assert(heights.has(1)&&heights.has(2),'test crosses positive slab boundaries');
 for(const z of [9,16,20,31,32,34]){
  map.camera.fly.y=z+.25;r.render(opts);
  const p=r.aimAt(px,py,12).point;
  assert.deepEqual(targetCell(p),{x:16,y:15,z},'retained soil face is rendered at its actual height '+z);
  assert(Math.abs(p.x-16)<1e-6,'face really stands in the excavated column');
 }
}finally{r.dispose()}
console.log('PASS: actual creative camera targets and excavates one voxel in a 35-cell cliff, preserves the ceiling and selects the next wall; finite reach and mesh-independent picking.');
