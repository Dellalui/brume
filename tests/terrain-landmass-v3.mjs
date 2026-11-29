import assert from 'node:assert/strict';
import {GENERATOR_VERSION,createTerrainGenerator,normalizeGeneration,landmassScale,hasGeneratedTerrain,sampleGeneratedTerrain,naturalTerrainAt} from '../dist/terrain-generator.mjs';
import * as W from '../dist/world.mjs';
import {assemble,partition} from '../dist/world-storage.mjs';
const x=131072,y=131072,seed='vast-archipelago';
const a=createTerrainGenerator({preset:'archipelago',seed},x,y);
assert.equal(GENERATOR_VERSION,3);assert.equal(a.version,3);
assert.equal(a.scale,250);assert.equal(a.landmass,16);assert.equal(landmassScale(a),4000);
assert.equal(landmassScale(createTerrainGenerator({preset:'continents',seed},x,y)),8400);
assert.equal(normalizeGeneration({landmass:100}).landmass,32);
assert.equal(normalizeGeneration({landmass:-3}).landmass,4);
assert.equal(normalizeGeneration({version:1,preset:'archipelago'}).scale,150);
const old=normalizeGeneration({version:2,preset:'archipelago',seed});
assert.equal(old.scale,250);assert.equal(landmassScale(old),1000);
assert(!Object.hasOwn(old,'landmass'));assert(hasGeneratedTerrain({terrainGenerator:old}));
const saved=JSON.parse(JSON.stringify(a));assert.deepEqual(normalizeGeneration(saved),a);
const map=W.newInfiniteMap('big','Big');map.terrainGenerator=a;W.prepareBlocks(map);
const restored=assemble([...partition({version:4,active:map.id,maps:[map]}).values()]).maps[0];
for(let j=-100;j<=100;j+=19)for(let i=-100;i<=100;i+=17){
 const p=sampleGeneratedTerrain(a,x+i,y+j);
 assert.deepEqual(p,sampleGeneratedTerrain(saved,x+i,y+j));
 assert.deepEqual(p,naturalTerrainAt(restored,x+i,y+j));
 assert(Number.isInteger(p.height*2));
}
// Isolate continental geometry from local details and lake carving.
function countCrossings(version,landmass){
 let crossings=0,water=0,land=0;
 for(const seed of ['atlas','fjord','island','brume-coast']){
  const g=normalizeGeneration({version,landmass,preset:'archipelago',seed,scale:250,ocean:60,relief:50,roughness:0,lakes:0});
  for(let row=-6000;row<=6000;row+=1500){
   let prior;
   for(let col=-12000;col<=12000;col+=32){
    const wet=sampleGeneratedTerrain(g,x+col,y+row).water!==null;
    if(wet)water++;else land++;
    if(prior!==undefined&&wet!==prior)crossings++;
    prior=wet;
   }
  }
 }
 return {crossings,water,land};
}
const v2=countCrossings(2,4),v3=countCrossings(3,16);
assert(v2.water&&v2.land&&v3.water&&v3.land);
assert(v3.crossings<v2.crossings*.8,JSON.stringify({v2,v3}));
console.log('PASS: adjustable continental scale, preserved v1/v2 and sparser v3 coast crossings',JSON.stringify({v2,v3}));
