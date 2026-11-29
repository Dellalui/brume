import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {reliefPlan,reliefHitCell,reliefSignature} from '../dist/relief-batches.mjs';
import {buildBlockOcclusion} from '../dist/block-occlusion.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
import {buildReliefWorkerResult} from '../dist/relief-worker.mjs';
const map=W.newMap('greedy','Greedy test',64,64);W.prepareBlocks(map);map.objects=[];
for(let x=4;x<44;x++)for(let y=4;y<44;y++)for(let z=0;z<5;z++)W.setBlock(map,x,y,z,'stone');
const occ=buildBlockOcclusion(map),cells=[];
for(const [key,column]of Object.entries(map.blocks)){
 const [x,y]=key.split(',').map(Number);
 for(const z of Object.keys(column).map(Number))if(!occ.hiddenVoxels.has(key+','+z))cells.push({x,y,z,h:1});
}
const groups=new Map([['stone',cells]]),make=(greedy,cut=false,g=groups)=>reliefPlan(g,occ.fullUnits,cut,()=>true,true,greedy),classic=make(false),greedy=make(true);
const triangles=plans=>plans.reduce((n,p)=>n+p.cells.length*(p.face===null?12:2),0);
assert.equal(triangles(classic),8000);assert.equal(triangles(greedy),60);
assert.equal(greedy.reduce((n,p)=>n+(p.sourceFaces??p.cells.length)*(p.face===null?12:2),0),8000);
function expanded(plans){
 const result=[];
 for(const p of plans)for(const b of p.cells)for(const face of p.face===null?[0,1,2,3,4,5]:[p.face]){
  const xs=b.greedy?b.minX:b.x,ys=b.greedy?b.minY:b.y,zs=b.greedy?b.minZ:b.z;
  for(let z=zs;z<zs+b.h;z++)for(let y=ys;y<ys+(b.d||1);y++)for(let x=xs;x<xs+(b.w||1);x++)result.push([p.kind,face,x,y,z].join('|'));
 }
 return result.sort();
}
assert.deepEqual(expanded(greedy),expanded(classic),'same exact visible unit faces, no holes filled');
assert.deepEqual(make(true,true),make(false,true),'cutaway not merged');
for(const kind of ['grass','oak','pinewood','glass','glowstone','leaves'])assert.deepEqual(make(true,false,new Map([[kind,cells]])),make(false,false,new Map([[kind,cells]])));
const irregular={x:5,y:5,z:5,h:.5},placed={x:8,y:8,z:5,h:1,w:1,d:1,id:'placed',angle:0};
const mixed=make(true,false,new Map([['stone',[...cells,irregular,placed]]]));
assert(mixed.some(p=>p.cells.includes(irregular)));assert(mixed.some(p=>p.cells.includes(placed)));
const {r}=fixture();Object.assign(map.camera,{mode:'fly',fly:{x:24,y:12,z:24}});
const opts={map,mode:'mj',selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{blockMesh:'greedy'}};
r.render(opts);
const meshes=()=>r.debug().reliefGroup.children.filter(m=>m.userData.reliefBatch&&!m.userData.cutOverlay);
const actual=()=>meshes().reduce((n,m)=>n+m.geometry.index.count/3*m.count,0);
assert.equal(actual(),60);
for(const mesh of meshes())for(let i=0;i<mesh.count;i++){
 const b=mesh.userData.blocks[i];if(!b.greedy)continue;
 const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],normal=new T.Vector3(...axes[b.face]),point=new T.Vector3(b.minX+.25,b.minZ+.25,b.minY+.25);
 if(normal.x)point.x=b.minX+(normal.x>0?b.w:0);
 if(normal.y)point.y=b.minZ+(normal.y>0?b.h:0);
 if(normal.z)point.z=b.minY+(normal.z>0?b.d:0);
 const ray=new T.Raycaster(point.clone().addScaledVector(normal,2),normal.clone().negate());
 const hit=ray.intersectObject(mesh).find(h=>h.instanceId===i);
 assert(hit,'merged face remains raycastable');assert.deepEqual(reliefHitCell(hit),{x:b.minX,y:b.minY,z:b.minZ,h:1});
 // Pick the opposite corner of the same rectangle, not its center.
 const corner=new T.Vector3(b.minX+b.w-.25,b.minZ+b.h-.25,b.minY+b.d-.25);
 if(normal.x)corner.x=point.x;if(normal.y)corner.y=point.y;if(normal.z)corner.z=point.z;
 const endHit=new T.Raycaster(corner.clone().addScaledVector(normal,2),normal.clone().negate()).intersectObject(mesh).find(h=>h.instanceId===i);
 assert(endHit);assert.deepEqual(reliefHitCell(endHit),{x:b.minX+b.w-1,y:b.minY+b.d-1,z:b.minZ+b.h-1,h:1});
}
const old=meshes().find(m=>m.userData.reliefBatch.includes('2,2'));
W.setBlock(map,5,5,4,null);opts.terrainEpoch++;r.render(opts);
assert(meshes().includes(old),'unaffected chunk persists after digging');
const edited=buildBlockOcclusion(map),newCells=[];
for(const [key,column]of Object.entries(map.blocks)){const [x,y]=key.split(',').map(Number);for(const z of Object.keys(column).map(Number))if(!edited.hiddenVoxels.has(key+','+z))newCells.push({x,y,z,h:1});}
const g=new Map([['stone',newCells]]);
assert.deepEqual(expanded(reliefPlan(g,edited.fullUnits,false,()=>true,true,true)),expanded(reliefPlan(g,edited.fullUnits,false,()=>true,true,false)));
opts.localVideo.blockMesh='classic';r.render(opts);assert(actual()>7000);
opts.localVideo.blockMesh='greedy';r.render(opts);assert(actual()<100);r.dispose();
// The worker receives the same flag and transfers exactly the merged
// instance matrices, while original voxel descriptors remain editable.
const src={columns:Object.entries(map.blocks).filter(([k])=>{const [x,y]=k.split(',').map(Number);return x<16&&y<16}),objects:[],earth:[]};
const payload={map,origin:{x:0,y:0},size:{x:64,y:64},cut:false,slice:32,mode:'mj',large:true,greedy:true,tasks:[{key:'0,0',src,fullUnits:[...edited.fullUnits],hiddenVoxels:[...edited.hiddenVoxels],hiddenObjects:[]}],imageIds:[]};
const {results,transfer}=buildReliefWorkerResult(payload),plans=results[0].entry.plans;
assert(plans.some(p=>p.cells.some(b=>b.greedy)));
assert(transfer.length===plans.length&&plans.every(p=>p.matrices.length===p.cells.length*16));
assert(plans.every(p=>p.signature===reliefSignature(p.cells)));
assert(results[0].entry.cells.get('stone').every(b=>!b.greedy));
console.log('PASS: 8000 exterior triangles reduced to 60, exact surface coverage, six-face voxel picking, local edits, classic restoration and worker transfer.');
