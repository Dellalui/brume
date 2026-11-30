import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {rememberNaturalBlockTree,releaseNaturalBlockTrees,naturalBlockResidencyStats} from '../dist/natural-block-residency.mjs';
import {createChunkOcclusionCache,buildBlockOcclusion} from '../dist/block-occlusion.mjs';
import {createVoxelFaceCulling} from '../dist/voxel-face-culling.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {measureSceneBuffers,countWorldVoxels} from '../dist/voxel-memory.mjs';
const map=W.newMap('residency','Residency',256,256);W.prepareBlocks(map);map.objects=[];
function tree(x,y){const site={x:x+.5,y:y+.5},blocks=[{x,y,z:0,height:1,material:'oak'},{x,y,z:1,height:.5,material:'treeleaves'}];for(const b of blocks)assert(W.setBlock(map,b.x,b.y,b.z,b.material,b.height));assert(rememberNaturalBlockTree(map,site,{blocks,safe:blocks},blocks));return {site,blocks};}
const a=tree(16,16),b=tree(40,40),c=tree(60,60);
assert.equal(naturalBlockResidencyStats(map).naturalBlockResidentTrees,3);
assert(W.setBlock(map,40,40,1,null)); // player removal pins the remaining tree
assert(W.setBlock(map,60,60,2,'stone')); // foreign block pins it too
const near=releaseNaturalBlockTrees(map,[a.site]);assert.equal(near.removed,0);
let unclaimed=[];const release=releaseNaturalBlockTrees(map,[{x:200,y:200}],{maxTrees:8,unclaim:s=>{unclaimed.push(s);return '1,1';}});
assert.equal(release.removed,1);assert.equal(release.removedVoxels.length,2);assert.deepEqual(unclaimed,[a.site]);assert.equal(W.blockAt(map,16,16,0),null);assert.equal(W.blockAt(map,40,40,0),'oak');assert.equal(W.blockAt(map,40,40,1),null);assert.equal(W.blockAt(map,60,60,2),'stone');
assert.equal(naturalBlockResidencyStats(map).naturalBlockPinnedTrees,2);
for(const cell of a.blocks)assert(W.setBlock(map,cell.x,cell.y,cell.z,cell.material,cell.height));assert.equal(W.blockAt(map,16,16,0),'oak');assert.equal(W.blockAt(map,16,16,1),'treeleaves');assert.equal(W.blockSize(map,16,16,1),.5);
map.terrainGenerator=normalizeGeneration({version:5,treeMode:'blocks',debug:{terrain:false,trees:false,vegetation:false,ocean:false,lakes:false,rivers:false}});
for(let i=0;i<4;i++){assert(W.setBlock(map,80+i,80,4,'stone'));assert(W.setBlock(map,160+i,160,4,'stone'));}
const cache=createChunkOcclusionCache(),region={chunks:new Set(['5,5']),cell:(x,y)=>Math.floor(x/16)===5&&Math.floor(y/16)===5,object:()=>false};
const got=cache.collect(map,{region,epoch:1}),reference=buildBlockOcclusion(map,{region});assert.deepEqual(got,reference);assert.equal(cache.stats().occlusionIndexedVoxels,4);assert.equal(cache.stats().occlusionScopedSectors,1);
const other={chunks:new Set(['10,10']),cell:(x,y)=>Math.floor(x/16)===10&&Math.floor(y/16)===10,object:()=>false};assert.deepEqual(cache.collect(map,{region:other,epoch:1}),buildBlockOcclusion(map,{region:other}));assert.equal(cache.stats().occlusionIndexedVoxels,4);
const root=new T.Group(),g=new T.BoxGeometry(),mat=new T.MeshBasicMaterial(),m1=new T.InstancedMesh(g,mat,10),m2=new T.InstancedMesh(g,mat,20);root.add(m1,m2);m1.count=5;m2.count=15;
const mem=measureSceneBuffers(root);assert.equal(mem.profileResidentGeometryCount,1);assert.equal(mem.profileResidentInstanceCapacity,30);assert.equal(mem.profileResidentInstances,20);assert(mem.profileResidentBufferBytes>30*64);assert(countWorldVoxels(map).profileWorldVoxels>=8);
g.clearGroups();g.computeBoundingBox();m1.count=1;m1.setMatrixAt(0,new T.Matrix4());m1.computeBoundingSphere();m1.userData.voxelForest=true;root.remove(m2);const camera=new T.PerspectiveCamera(60,1,.1,100);camera.position.set(0,10,10);camera.lookAt(0,0,0);camera.updateMatrixWorld();const capped=createVoxelFaceCulling({maxIndexBytes:1,maxVariants:1});capped.startFrame();capped.begin(camera,[root]);assert.equal(m1.geometry,g);assert.equal(capped.stats().voxelBackfaceIndexBytes,0);capped.dispose();m1.dispose();m2.dispose();g.dispose();mat.dispose();
console.log('PASS: untouched natural voxels release, edited voxels retained, scoped occlusion parity and deduplicated byte counts.');
