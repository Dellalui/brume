import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain,generatedGroundValue} from '../dist/terrain-generator.mjs';
import {deriveLiquids,createLiquidCache,liquidMeshData,liquidVolumeAt} from '../dist/liquid-flow.mjs';
import {liquidMediumAt} from '../dist/liquid-medium.mjs';
import {deriveReservoirFlood} from '../dist/reservoir-flood.mjs';
function fixture(head){
 const m=W.newMap('water-'+head,'Water',32,32);W.prepareBlocks(m);
 m.terrainGenerator=normalizeGeneration({version:5,seed:'reservoir-test-'+head});
 primeNaturalTerrain(m,0,0,32,32,i=>{
  const x=i%32,y=Math.floor(i/32),wet=x===10&&y===10,basin=x===13&&y===10;
  return {height:wet?head-3:basin?head-4:head+2,water:wet?head:null,material:'grass'};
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
const blocked=deriveReservoirFlood({edits:['1,0'],active:(x,y)=>x>=0&&x<5&&y===0,naturalAt:x=>({height:-4,water:x===0?0:null}),blockedAt:x=>x===1?[[-4,0]]:[]});
assert.equal(blocked.runs,0,'sealed opening stays dry');
const bounded=deriveReservoirFlood({edits:['1,0'],active:(x,y)=>x>=0&&x<100&&y===0,naturalAt:x=>({height:-4,water:x===0?0:null}),blockedAt:()=>[],limit:2});
assert.equal(bounded.runs,2);assert(bounded.limited);
console.log('PASS: natural sea/lake frontier, dry-cache invalidation, connected cuts, dams, reopening, underpass pressure, immersion and bounded sparse intervals.');
