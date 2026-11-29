import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {createHorizonLayer} from '../dist/horizon-lod.mjs';
import {biomeVegetationCandidates,filterBiomeVegetationSites,forestCellKey} from '../dist/biome-vegetation.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
// A real raw plan (no vegetationSites field) with deterministic dense forest.
// Test the layer itself, including live suppression/restoration and reuse.
const map=W.newMap('raw-forest','Raw forest',512,512);W.prepareBlocks(map);map.objects=[];
map.terrainGenerator=normalizeGeneration({version:5,seed:'raw-forest',vegetation:100});
const origin={x:64,y:64},radius=256,region={origin,cell:(x,y)=>x<128&&y<128,object:o=>o.x<128&&o.y<128,key:'static'};
const rects=[{x:160,y:160,w:96,d:96,height:5,type:0,paint:'',tint:'#74964f',biome:'tropical_rainforest',water:null}];
const raw={rects,walls:[],tiles:[],chunks:36,generationVersion:5};
const expected=biomeVegetationCandidates(map,rects,origin,radius,true);
assert(expected.length>20,'fixture must exercise actual trees');
const root=new T.Group(),mat=new T.MeshStandardMaterial(),layer=createHorizonLayer(root,mat,mat);
const opts={map,mode:'mj',terrainEpoch:1,profileCapture:true,localVideo:{lod:'max',forestLOD:'high',forestClusters:'hierarchical',terrainMesh:'greedy'}};
const render=(plan=null)=>layer.update(opts,region,radius,new Map(),null,plan,'same-terrain');
render(raw);
const first=layer.stats(),oldMeshes=layer.group.children.slice();
assert.equal(first.horizonVegetationCandidateBuilds,1);
assert.equal(first.vegetationDependencyChecks,1);
assert.equal(first.horizonVegetationCandidates,expected.length);
assert.equal(first.horizonBiomeVegetation,filterBiomeVegetationSites(map,expected,origin,radius,12000,true).length);
for(let i=0;i<8;i++){
 assert(W.digGround(map,64+i,64));map.buildRevision=(map.buildRevision||0)+1;opts.terrainEpoch++;render();
 const next=layer.stats();
 assert.equal(next.horizonVegetationCandidateBuilds,1,'raw candidate enumeration must never repeat on a local edit');
 assert.equal(next.horizonVegetationPlanFallbacks,first.horizonVegetationPlanFallbacks,'no full forest plan on unrelated edits');
 assert.equal(next.horizonVegetationInstanceWrites,first.horizonVegetationInstanceWrites);
 assert.equal(next.horizonVegetationBatchReuses,first.horizonVegetationBatchReuses,'do not even revisit all the batches');
 assert.deepEqual(layer.group.children,oldMeshes);
}
assert.equal(layer.stats().vegetationDependencyHits,8);
const site=expected[0],key=forestCellKey(site.x,site.y);map.floor[key]='stone';map.buildRevision++;opts.terrainEpoch++;render();
assert.equal(layer.stats().horizonVegetationCandidateBuilds,1);
assert.equal(layer.stats().horizonBiomeVegetation,first.horizonBiomeVegetation-1,'a truly blocked candidate must disappear');
delete map.floor[key];map.buildRevision++;opts.terrainEpoch++;render();
assert.equal(layer.stats().horizonBiomeVegetation,first.horizonBiomeVegetation,'removing the obstruction restores the site');
layer.dispose();mat.dispose();
// End-to-end renderer: the initial horizon is synchronous even with workers
// available, and a missing worker must not disable dependency tracking.
const world=W.newInfiniteMap('no-worker-forest','No worker');W.prepareBlocks(world);const spawn=W.mapSpawn(world);
world.terrainGenerator=normalizeGeneration({version:5,seed:'atlas',preset:'continents',vegetation:100,originX:spawn.x,originY:spawn.y});
world.camera.mode='fly';world.camera.fly={x:spawn.x+8,y:W.groundAt(world,spawn.x,spawn.y)+20,z:spawn.y+8};
const {r}=fixture(undefined,{horizonWorkerFactory:()=>null});
const options={map:world,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(world),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],profileCapture:true,localVideo:{horizon:'16',lod:'max',forestLOD:'high',forestClusters:'hierarchical',terrainMesh:'greedy',blockMesh:'greedy',shadowDistance:'near'}};
r.render(options);
const initial=r.stats();
assert.equal(initial.horizonWorkerSubmitted,0);
assert.equal(initial.horizonVegetationCandidateBuilds,1);
assert(initial.vegetationDependencyChecks>0,'synchronous horizon must use dependency keys');
for(let i=0;i<3;i++){
 const x=spawn.x+i,y=spawn.y,token=r.beginImpactEdit(world,options.terrainEpoch);
 assert(W.digGround(world,x,y));world.buildRevision=(world.buildRevision||0)+1;options.terrainEpoch++;
 r.finishImpactEdit(world,options.terrainEpoch,token,{voxels:[],objects:[],ground:1,groundColumns:[x+','+y]});
 options.lights=W.buildLights(world);r.render(options);
 const s=r.stats();
 assert.equal(s.horizonBuilds,initial.horizonBuilds,'local impacts keep the same horizon geometry');
 assert.equal(s.horizonVegetationCandidateBuilds,initial.horizonVegetationCandidateBuilds);
 assert.equal(s.horizonVegetationPlanFallbacks,initial.horizonVegetationPlanFallbacks,'local impact does not rescan the forest');
 assert.equal(s.horizonVegetationBatchReuses,initial.horizonVegetationBatchReuses);
}
r.dispose();
console.log('PASS: raw V5 horizon candidates are computed once; actual no-worker impact path retains the forest, while real blocked sites still update.');
