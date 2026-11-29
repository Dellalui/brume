import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain,generatedGroundValue} from '../dist/terrain-generator.mjs';
import {deriveLiquids,createLiquidCache,liquidMeshData,liquidVolumeAt} from '../dist/liquid-flow.mjs';
import {liquidMediumAt} from '../dist/liquid-medium.mjs';
import {deriveReservoirFlood} from '../dist/reservoir-flood.mjs';
import {fixture as renderFixture} from '../test-support/three-fixture.mjs';
import {excavate} from '../dist/creative-tools.mjs';
function fixture(head){
 const m=W.newMap('water-'+head,'Water',32,32);W.prepareBlocks(m);
 m.terrainGenerator=normalizeGeneration({version:5,seed:'reservoir-test-'+head,vegetation:0});
 primeNaturalTerrain(m,0,0,32,32,i=>{
  const x=i%32,y=Math.floor(i/32),wet=x===10&&y===10,basin=x===13&&y===10;
  return {height:wet?head-3:basin?head-4:head+2,water:wet?head:null,material:'grass',biome:wet?'lake':'plains',tint:'#ffffff',temperature:.5,humidity:.5,erosion:.5,continentalness:.2,mountain:0,drainage:0};
 });
 return m;
}
for(const head of [0,6]){
 const map=fixture(head),cache=createLiquidCache();
 assert.equal(generatedGroundValue(map,10,10).water,head);
 assert.equal(generatedGroundValue(map,11,10).water,null);
 let r=cache(map,W,'mj');assert.equal(r.cells.length,0);
 // Excavate an isolated basin first. It must stay dry.
 W.digGround(map,13,10);r=cache(map,W,'mj');assert.equal(r.cells.length,0);
 W.digGround(map,11,10);W.digGround(map,11,10);
 r=cache(map,W,'mj');assert.equal(r.cells.length,0,'bank still at water level');
 const prev=map.blockRevision;W.digGround(map,11,10);
 r=cache(map,W,'mj',{map,manualRemoval:true,previousBlockRevision:prev,previousBuildRevision:0,blockRevision:map.blockRevision,buildRevision:0});
 assert.equal(r.reservoir.runs,1,'a dry cache must wake when the natural bank is opened');
 assert.equal(r.cells[0].z,head-1);assert.equal(r.cells[0].h,1);
 assert(!liquidVolumeAt(r,13.5,10.5,head-1));
 for(let i=0;i<3;i++)W.digGround(map,12,10);
 const saved=JSON.stringify(map);r=cache(map,W,'mj');assert.equal(JSON.stringify(map),saved);
 assert.equal(r.reservoir.runs,3,'newly flooded intervals feed the next excavated cell');
 assert.equal(liquidVolumeAt(r,13.5,10.5,head-1).surface,head+.002);
 assert.equal(liquidMediumAt(map,W,r,13.5,10.5,head-1).kind,'water');
 assert(!liquidVolumeAt(r,13.5,10.5,head+.1));
 assert(liquidMeshData(r).every(b=>b.natural&&b.positions.every((n,i)=>i%3!==1||Math.abs(n-head-.002)<1e-5)),'only the connected free surface is meshed, at the native water level');
 // A complete dam cuts the connection, and removing it re-opens it.
 W.setBlock(map,11,10,head-1,'stone');assert.equal(cache(map,W,'mj').cells.length,0);
 W.setBlock(map,11,10,head-1,null);assert.equal(cache(map,W,'mj').reservoir.runs,3);
 const again=deriveLiquids(map,W);assert.equal(again.reservoir.runs,3);
}
const run=deriveReservoirFlood({edits:['1,0'],active:(x,y)=>x>=0&&x<5&&y===0,naturalAt:x=>({height:-4,water:x===0?0:null}),blockedAt:x=>x===1?[[-1,0]]:[],limit:10});
assert.equal(run.runs,4);assert.equal(run.cells[0].spillTop,false,'water can pass beneath an overhang');
assert(run.cells.some(b=>b.x===4&&b.spillTop));
const roof=deriveReservoirFlood({edits:['1,0'],active:(x,y)=>x>=0&&x<4&&y===0,naturalAt:x=>({height:-3,water:x===0?0:null}),blockedAt:x=>x===1?[[0,1]]:[]});
assert.equal(roof.runs,3);
assert.equal(roof.cells.find(b=>b.x===1).spillTop,false);
assert(roof.cells.find(b=>b.x===2).spillTop);
const roofMesh=liquidMeshData({cells:roof.cells,irregular:[]});
assert(roofMesh.length>0);
assert(roofMesh.every(b=>b.positions.filter((_,i)=>i%3===0).every(x=>x>=2)),'no water triangles under a roof at the head');
const blocked=deriveReservoirFlood({edits:['1,0'],active:(x,y)=>x>=0&&x<5&&y===0,naturalAt:x=>({height:-4,water:x===0?0:null}),blockedAt:x=>x===1?[[-4,0]]:[]});
assert.equal(blocked.runs,0,'sealed opening stays dry');
const bounded=deriveReservoirFlood({edits:['1,0'],active:(x,y)=>x>=0&&x<100&&y===0,naturalAt:x=>({height:-4,water:x===0?0:null}),blockedAt:()=>[],limit:2});
assert.equal(bounded.runs,2);assert(bounded.limited);
console.log('PASS: natural sea/lake frontier, dry-cache invalidation, connected cuts, dams, reopening, underpass pressure, immersion and bounded sparse intervals.');

// Reproduce the actual construction stroke, not just the CPU solver.
const map=fixture(6);Object.assign(map.camera,{mode:'fly',fly:{x:12,y:10,z:14},angle:0});
const {r:renderer}=renderFixture();
const opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],profileCapture:true,localVideo:{waterDecor:'off',horizon:'off'}};
const render=()=>renderer.render(opts),surfaces=()=>renderer.debug().reliefGroup.children.filter(m=>m.userData.naturalWater&&m.userData.liquidSurface);
render();assert.equal(surfaces().length,0);
function cut(x,z){
 const token=renderer.beginRemovalEdit(map,opts.terrainEpoch);assert(token);
 assert(excavate(map,x,10,z));map.buildRevision=(map.buildRevision||0)+1;opts.terrainEpoch++;opts.lights=W.buildLights(map);
 assert(renderer.finishRemovalEdit(map,opts.terrainEpoch,token,{voxels:[],objects:[],ground:1,groundColumns:[x+',10']}));
 render();
}
cut(11,7);cut(11,6);assert.equal(surfaces().length,0);
cut(11,5);assert(surfaces().length>0,'newly opened bank renders water in the same frame');assert.equal(renderer.stats().liquidReservoirRuns,1);
cut(12,7);cut(12,6);cut(12,5);assert.equal(renderer.stats().liquidReservoirRuns,3,'opening the next bank extends the live mesh');
renderer.dispose();
console.log('PASS: actual manual excavation transaction republishes the connected water mesh immediately.');

// Prefilter parity, including independently opened banks, repeated edits,
// a dam and reopened flow. Compare both result and dependency set, not
// merely the number of visible water cells.
import {reservoirFrontier} from '../dist/reservoir-frontier.mjs';
import {beginImpactJournal,finishImpactJournal} from '../dist/impact-edit-journal.mjs';
const frontierMap=fixture(6);
for(let x=2;x<8;x++)for(let y=2;y<8;y++)W.digGround(frontierMap,x,y);
let prior=reservoirFrontier(frontierMap,W),lastEpoch=1;assert.equal(prior.candidates.size,0);
const frontierCache=createLiquidCache();
function parity(){
 const expectedDeps=new Set(),localDeps=new Set(),expected=deriveLiquids(frontierMap,W,'mj',12000,expectedDeps);
 assert.deepEqual(deriveLiquids(frontierMap,W,'mj',12000,localDeps,prior.candidates),expected);
 assert.deepEqual(localDeps,expectedDeps);
 return expected;
}
assert.deepEqual(frontierCache(frontierMap,W,'mj'),parity());
for(const [x,y]of [[11,10],[11,10],[11,10],[12,10],[12,10],[12,10],[9,10],[9,10],[9,10],[5,5]]){
 const before=beginImpactJournal(frontierMap,lastEpoch);
 assert(W.digGround(frontierMap,x,y));frontierMap.buildRevision=(frontierMap.buildRevision||0)+1;
 const edit=finishImpactJournal(frontierMap,++lastEpoch,before,{objects:[],voxels:[],addedVoxels:[],ground:1,groundColumns:[x+','+y]});assert(edit);
 prior=reservoirFrontier(frontierMap,W,prior.candidates,edit.changes.groundColumns);
 assert(prior.incremental);assert(prior.checked<=5);assert.deepEqual(frontierCache(frontierMap,W,'mj',edit),parity());
}
assert(prior.candidates.size>0);assert(frontierCache.stats().liquidFrontierPatches>0);
W.setBlock(frontierMap,11,10,5,'stone');assert.deepEqual(frontierCache(frontierMap,W,'mj'),parity());
W.setBlock(frontierMap,11,10,5,null);assert.deepEqual(frontierCache(frontierMap,W,'mj'),parity());
console.log('PASS: exact reservoir frontier pruning, local patching, dependency parity and solid dam fallback.');
