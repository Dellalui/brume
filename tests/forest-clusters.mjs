import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createBiomeVegetation,biomeTreeRecipe,forestCellKey,forestChunkKey} from '../dist/biome-vegetation.mjs';
import {forestClusterAddress,forestClusterSize,projectedForestHeight,forestClusterLOD,forestDrawTriangles,retainInstanceSlots} from '../dist/forest-clusters.mjs';
// Simulate a dense horizon buffer: one tree enters, one leaves, most
// branches stay byte-identical despite sorting by world position.
const previous=Array.from({length:18000},(_,i)=>({slot:'edge:'+i,position:i}));
const inserted={slot:'new',position:-1},desired=[inserted,...previous.slice(0,9000),...previous.slice(9001)];
const retained=retainInstanceSlots(previous,desired,s=>s.slot);
assert.equal(retained.length,18000);
assert.equal(retained.filter((s,i)=>s!==previous[i]).length,1,'only the vacated instance slot changes');
assert.deepEqual(new Set(retained),new Set(desired));
const smaller=retainInstanceSlots(previous,previous.slice(1),s=>s.slot);
assert.equal(smaller.filter((s,i)=>s!==previous[i]).length,1,'compaction only moves a displaced final slot');
const duplicate=[{slot:'same',position:1},{slot:'same',position:2}];
assert.deepEqual(retainInstanceSlots(previous,duplicate,s=>s.slot),duplicate);
const shuffled=[...previous].reverse();assert.deepEqual(retainInstanceSlots(previous,shuffled,s=>s.slot),previous);
assert.equal(forestClusterSize('adaptive'),128);
assert.equal(forestClusterSize('hierarchical','max'),128);assert.equal(forestClusterSize('hierarchical','horizon'),1024);
assert.deepEqual(forestClusterAddress(-1,-65,64),{key:'-1,-2',x:-64,y:-128});
assert.equal(projectedForestHeight(10,100,0,2,1000),100);
assert.equal(projectedForestHeight(10,100,50,2,1000),200);
assert.equal(forestClusterLOD(1000),'max');assert.equal(forestClusterLOD(60),'low');assert.equal(forestClusterLOD(30),'far');assert.equal(forestClusterLOD(5),'distant');
assert.equal(forestClusterLOD(108,'max'),'max');assert.equal(forestClusterLOD(112,'low'),'low');
assert.equal(forestClusterLOD(130,'low'),'max');
const map={terrainGenerator:{version:5,seed:'cluster-test',vegetation:100},objects:[],ground:{},floor:{},blocks:{}};
const origin={x:0,y:0},sites=[],recipe=biomeTreeRecipe({x:0,y:0,kind:'deciduous',biome:'temperate_forest',size:1}).key;
for(const sign of [-1,1]){
 let n=0;
 for(let z=224;z<=288&&n<16;z+=4)for(let x=-40;x<=40&&n<16;x+=4){
  const s={x,y:z*sign,z:0,kind:'deciduous',biome:'temperate_forest',size:1,angle:.3};
  if(biomeTreeRecipe(s).key===recipe){sites.push(s);n++;}
 }
 assert.equal(n,16);
}
const root=new T.Group(),forest=createBiomeVegetation(root),camera=new T.PerspectiveCamera(60,1,.1,2000);
camera.position.set(0,8,0);camera.lookAt(0,8,-1);camera.updateMatrixWorld();
function transforms(){
 root.updateMatrixWorld(true);const a=[],m=new T.Matrix4();
 for(const mesh of root.children)for(let i=0;i<(mesh.userData.forestSites?.length||0);i++){
  const site=mesh.userData.forestSites[i];mesh.getMatrixAt(i,m);m.premultiply(mesh.matrixWorld);
  a.push([site.x+','+site.y,m.elements.map(v=>Math.round(v*100000)/100000)]);
 }
 return a.sort((a,b)=>a[0].localeCompare(b[0]));
}
function submitted(){
 forest.beginFrame(camera,256,true);root.updateMatrixWorld(true);
 const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 for(const m of root.children)if(frustum.intersectsObject(m)){
  for(const group of Array.isArray(m.material)?m.geometry.groups:[null])m.onBeforeRender(null,null,camera,m.geometry,m.material,group);
 }
 forest.endFrame();return forest.details();
}
forest.rebuild(map,[],origin,512,1000,'plan',false,sites,true,'max','off');
const classic=transforms(),a=submitted();
assert.equal(a.count,32);assert(a.cameraTriangles>0);assert(a.clusterBatches===1);
assert(forest.rebuild(map,[],origin,512,1000,'plan',false,sites,true,'max','64'));
const b=submitted();assert.equal(b.count,a.count);assert.equal(b.residentTriangles,a.residentTriangles);
assert.deepEqual(transforms(),classic,'fixed cluster mode preserves exact world transforms');
assert(b.clusterBatches>a.clusterBatches);assert(b.cameraTriangles<a.cameraTriangles*.65);
assert(root.children.every(m=>m.visible),'culling is camera-specific, not a global visibility flag');
forest.rebuild(map,[],origin,512,1000,'plan',false,sites,true,'max','hierarchical');
assert.deepEqual(transforms(),classic);assert.equal(submitted().residentTriangles,a.residentTriangles);
forest.rebuild(map,[],origin,512,1000,'plan',false,sites,true,'max','64');
const meshes=root.children.slice(),writes=forest.details().instanceWrites;
assert(forest.rebuild(map,[],origin,512,1000,'new-plan',false,[...sites].reverse(),true,'max','64'));
assert(meshes.every(m=>root.children.includes(m)));assert.equal(forest.details().instanceWrites,writes);
const claimed=sites[0];map.naturalForest={[forestChunkKey(claimed.x,claimed.y)]:[forestCellKey(claimed.x,claimed.y)]};map.forestRevision=1;
assert(forest.rebuild(map,[],origin,512,1000,'new-plan',false,sites,true,'max','64'));
assert.equal(forest.stats(),31);assert(meshes.every(m=>root.children.includes(m)));
delete map.naturalForest;map.forestRevision++;
forest.rebuild(map,[],origin,512,1000,'adaptive',false,sites,true,'max','adaptive');
const c=submitted(),adaptiveMeshes=root.children.slice(),adaptiveWrites=forest.details().instanceWrites;
assert.equal(c.count,32);assert.equal(c.fullTriangles,a.residentTriangles);
assert(c.cameraTriangles>0&&c.cameraTriangles<b.cameraTriangles,'projected LOD reduces actual submitted geometry');
camera.position.set(0,8,-210);camera.lookAt(0,8,-260);camera.updateMatrixWorld();
const d=submitted();assert(d.adaptiveSwitches>c.adaptiveSwitches);assert(root.children.some(m=>m.userData.biomeVegetationLOD==='max'));
assert(adaptiveMeshes.every(m=>root.children.includes(m)));assert.equal(forest.details().instanceWrites,adaptiveWrites,'camera LOD swaps shared geometry only');
forest.rebuild(map,[],origin,512,1000,'plan',false,sites,true,'max','off');
assert.deepEqual(transforms(),classic);assert.equal(forest.details().triangles,a.residentTriangles);
// Staged planning cannot mutate the currently visible instance batches.
const beforeStage=transforms(),stageMeshes=root.children.slice(),stageWrites=forest.details().instanceWrites,stageCount=forest.stats();
let iterations=0;
while(!forest.prepare(map,[],origin,512,1000,'staged-plan',false,sites,true,'max','64',()=>0,2,1)){
 iterations++;assert(iterations<500);assert.deepEqual(transforms(),beforeStage);assert.equal(forest.stats(),stageCount);assert.equal(forest.details().instanceWrites,stageWrites);assert(stageMeshes.every(m=>root.children.includes(m)));
}
assert(iterations>0);const fallbackCount=forest.details().planFallbacks;
assert(forest.rebuild(map,[],origin,512,1000,'staged-plan',false,sites,true,'max','64'));
assert.deepEqual(transforms(),classic);assert.equal(forest.details().planCommits,1);assert.equal(forest.details().planFallbacks,fallbackCount);
while(!forest.prepare(map,[],origin,512,1000,'late-claim',false,sites,true,'max','64',()=>0,2,8)){}
map.naturalForest={[forestChunkKey(claimed.x,claimed.y)]:[forestCellKey(claimed.x,claimed.y)]};map.forestRevision++;
assert(forest.rebuild(map,[],origin,512,1000,'late-claim',false,sites,true,'max','64'));assert.equal(forest.stats(),31,'late materialization does not publish a duplicate procedural tree');
assert(root.children.some(m=>m.userData.forestHidden?.size===1));
forest.prepare(map,[],origin,512,1000,'abandoned',false,sites,true,'max','64',()=>0,2,1);const discards=forest.details().planDiscards;
forest.cancelPreparation();assert.equal(forest.details().planDiscards,discards+1);
forest.dispose();assert.equal(root.children.length,0);
const geometry=new T.BoxGeometry(),mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial(),3);
assert.equal(forestDrawTriangles(mesh,geometry),36);
assert.equal(forestDrawTriangles(mesh,geometry,geometry.groups[0]),6);
geometry.dispose();mesh.material.dispose();mesh.dispose();
console.log('PASS: world-aligned forest batches, unchanged fixed geometry, camera culling, adaptive hysteresis, claim masking and instance reuse.');
