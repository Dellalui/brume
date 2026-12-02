import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain} from '../dist/terrain-generator.mjs';
import {reservoirFrontier,updateReservoirFrontier} from '../dist/reservoir-frontier.mjs';
import {createLiquidCache,deriveLiquids} from '../dist/liquid-flow.mjs';
const m=W.newMap('v19-water','Water',64,64);W.prepareBlocks(m);m.ground={};
m.terrainGenerator=normalizeGeneration({version:5,seed:'v19-water',vegetation:0});
primeNaturalTerrain(m,0,0,64,64,i=>{const wet=i%64===10&&Math.floor(i/64)===10;return {height:wet?-3:2,water:wet?0:null,material:'grass',biome:wet?'lake':'plains',tint:'#ffffff',temperature:.5};});
for(let y=20;y<60;y++)for(let x=20;x<60;x++)m.ground[x+','+y]=1;
const cache=createLiquidCache();let p=updateReservoirFrontier(m,W);
assert.equal(p.mode,'full');assert.equal(p.checked,1600);assert.deepEqual(cache(m,W,'mj'),deriveLiquids(m,W));
function update(journal=null){
 p=updateReservoirFrontier(m,W,p,journal);
 assert.deepEqual(p.candidates,reservoirFrontier(m,W).candidates);
 assert.deepEqual(cache(m,W,'mj'),deriveLiquids(m,W));
 return p;
}
m.ground['11,10']=-1;m.blockRevision++;assert.equal(update().mode,'diff');assert.equal(p.changed,1);assert(p.checked<=5);assert(p.candidates.size);
m.ground['12,10']=-2;m.blockRevision++;assert.equal(update(['12,10']).mode,'journal');assert.equal(p.changed,1);assert(p.checked<=5);
delete m.ground['11,10'];m.blockRevision++;assert.equal(update().mode,'diff');assert.equal(p.changed,1);assert.equal(p.candidates.size,0);
m.ground={...m.ground};m.blockRevision++;assert.equal(update().changed,0);assert.equal(p.checked,0);
m.width=60;assert.equal(update().mode,'full');
assert(cache.stats().liquidFrontierDiffScans>=3);assert(cache.stats().liquidFrontierDiffChanges>=3);
console.log('PASS: rejected/unknown edits reconcile exact bank height values, including deletion, replacement and geometry invalidation; hydraulic results match full solves.');
