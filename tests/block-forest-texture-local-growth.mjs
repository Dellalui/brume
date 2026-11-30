import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createChunkOcclusionCache,buildBlockOcclusion} from '../dist/block-occlusion.mjs';
import {filterBiomeVegetationSites} from '../dist/biome-vegetation.mjs';
import {surfaceDefinition} from '../dist/surface-textures.mjs';
import {treeLeafMaterialKind} from '../dist/voxel-tree.mjs';
const map=W.newMap('block-growth','Block growth',128,128);W.prepareBlocks(map);map.objects=[];
for(let i=0;i<8;i++)W.setBlock(map,80+i,80,0,'stone');
const cache=createChunkOcclusionCache();let epoch=1;
const check=()=>assert.deepEqual(cache.collect(map,{epoch}),buildBlockOcclusion(map));
check();const builds=cache.stats().occlusionIndexBuilds;
for(let j=0;j<2;j++){
 const token=cache.beginRemoval(map,epoch),addedVoxels=[];
 for(let x=15+j*16;x<18+j*16;x++)for(let y=15;y<18;y++)for(let z=0;z<3;z++){
  const h=z===2?.5:1;assert(W.setBlock(map,x,y,z,'treeleaves',h));addedVoxels.push([x,y,z].join(','));
 }
 map.buildRevision=(map.buildRevision||0)+1;epoch++;
 assert(cache.finishRemoval(map,epoch,token,{voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels,voxelPlacement:true}));
 check();assert.equal(cache.stats().occlusionIndexBuilds,builds);
}
const procedural={...map,blocks:{},terrainGenerator:{version:5,treeMode:'blocks'}};
const sites=Array.from({length:200},(_,i)=>({x:2+i%20*6,y:2+Math.floor(i/20)*6,kind:'deciduous',biome:'temperate_forest'}));
assert.equal(filterBiomeVegetationSites(procedural,sites,{x:64,y:64},128,3,true).length,sites.length);
assert.equal(treeLeafMaterialKind({foliageColor:'#335533'}),'darktreeleaves');
assert.equal(surfaceDefinition('treeleaves').asset,'leaves');assert.notEqual(surfaceDefinition('treeleaves').color,'#ffffff');
console.log('PASS: local voxel growth matches full occlusion, full forest density and consistent opaque leaf palette.');
