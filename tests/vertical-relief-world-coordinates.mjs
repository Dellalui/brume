import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {reliefBatchOrigin} from '../dist/local-surface-geometry.mjs';
import {buildBlockOcclusion} from '../dist/block-occlusion.mjs';
import {buildReliefWorkerResult} from '../dist/relief-worker.mjs';
import {blockObject} from '../dist/construction.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
// Regression for missing geometry at nonzero vertical chunk origins.
const map=W.newMap('vertical-render','Vertical render',64,64);W.prepareBlocks(map);
map.terrainGenerator=normalizeGeneration({version:5,seed:'vertical-render',vegetation:0});
map.objects=[];map.ground={};
for(let y=14;y<=18;y++)for(let x=14;x<=19;x++)map.ground[x+','+y]=-64;
for(const z of [-33,-32,-31,-17,-16,-15,-1,0,15,16,17,31,32,33]){
 assert(W.setBlock(map,16,16,z,'dirt'));
 assert(W.setBlock(map,17,16,z,'dirt'));
}
assert(W.setBlock(map,16,16,34.5,'stone',.5));
assert(W.setBlock(map,18,16,-35.5,'stone',.5));
map.objects.push(blockObject('stone',18,17,20,1,1,1,0,'placed-high'));
Object.assign(map.camera,{mode:'fly',fly:{x:15.5,y:0,z:16.5},angle:-3*Math.PI/4,tilt:0});
const {r}=fixture(),opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'off',blockMesh:'greedy',terrainMesh:'greedy'}};
const matrix=new T.Matrix4(),center=new T.Vector3();
function checkCenter(b,p){
 const expected=[b.x+.5,b.z+b.h/2,b.y+.5];
 for(let i=0;i<3;i++)assert(Math.abs(p[i]-expected[i])<1e-5,'wrong world position at altitude '+b.z+': '+p+' != '+expected);
}
try{
 for(const meshMode of ['classic','greedy']){
  opts.localVideo.blockMesh=meshMode;r.render(opts);
  const slabs=new Set();let fractional=0;
  for(const m of r.debug().reliefGroup.children.filter(m=>m.userData.reliefBatch&&!m.userData.cutOverlay)){
   m.updateWorldMatrix(true,false);
   const anchor=reliefBatchOrigin(m.userData.reliefBatch,m.userData.blocks);slabs.add(anchor[1]);
   assert.deepEqual(m.position.toArray(),anchor);
   for(let i=0;i<m.count;i++){
    const b=m.userData.blocks[i];m.getMatrixAt(i,matrix);
    center.setFromMatrixPosition(matrix);
    assert(m.boundingSphere.containsPoint(center),'local culling sphere contains instance center');
    checkCenter(b,center.applyMatrix4(m.matrixWorld).toArray());
    if(b.h===.5)fractional++;
   }
  }
  for(const z of [-48,-32,-16,0,16,32])assert(slabs.has(z),'missing vertical slab '+z);
  assert(fractional>=2,'fractional blocks also checked');
 }
 const occ=buildBlockOcclusion(map),src={columns:Object.entries(map.blocks),objects:map.objects,earth:[],preparedEarth:[]};
 const {results,transfer}=buildReliefWorkerResult({map,origin:{x:0,y:0},size:{x:64,y:64},cut:false,slice:W.maxBlockHeight(map),mode:'mj',large:true,greedy:true,imageIds:[],tasks:[{key:'1,1',src,fullUnits:[...occ.fullUnits],hiddenVoxels:[...occ.hiddenVoxels],hiddenObjects:[...occ.hiddenObjects]}]});
 const plans=results[0].entry.plans,slabs=new Set();
 assert.equal(transfer.length,plans.length);
 for(const plan of plans){
  const anchor=reliefBatchOrigin(plan.key,plan.cells),sphere=new T.Sphere(new T.Vector3(...plan.sphere.slice(0,3)),plan.sphere[3]);slabs.add(anchor[1]);
  for(let i=0;i<plan.cells.length;i++){
   matrix.fromArray(plan.matrices,i*16);center.setFromMatrixPosition(matrix);
   assert(sphere.containsPoint(center),'worker bounds include locally positioned instance');
   checkCenter(plan.cells[i],center.toArray().map((v,j)=>v+anchor[j]));
  }
 }
 for(const z of [-48,-32,-16,0,16,32])assert(slabs.has(z),'worker missing slab '+z);
}finally{r.dispose()}
console.log('PASS: actual world coordinates and culling bounds of positive and negative relief slabs, fractional blocks, classic/greedy and worker matrices.');
