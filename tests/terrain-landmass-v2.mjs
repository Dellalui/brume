import assert from 'node:assert/strict';
import {GENERATOR_VERSION,createTerrainGenerator,normalizeGeneration,landmassScale,hasGeneratedTerrain,sampleGeneratedTerrain,naturalTerrainAt,TERRAIN_PRESETS} from '../dist/terrain-generator.mjs';

// Version 1 remains supported, including its original preset defaults.
const old=normalizeGeneration({version:1,preset:'archipelago',seed:'saved'});
assert.equal(old.version,1);
assert.equal(old.scale,150);
assert.equal(old.ocean,68);
assert.equal(landmassScale(old),150);
const oldCopy=normalizeGeneration(JSON.parse(JSON.stringify(old)));
assert.deepEqual(oldCopy,old);
assert(hasGeneratedTerrain({terrainGenerator:oldCopy}));
assert(!hasGeneratedTerrain({terrainGenerator:{version:99}}));

const fresh=createTerrainGenerator({preset:'archipelago',seed:'large-islands'},131072,131072);
assert.equal(fresh.version,GENERATOR_VERSION);
assert.equal(fresh.version,2);
assert.equal(fresh.scale,250);
assert.equal(fresh.ocean,62);
assert.equal(landmassScale(fresh),fresh.scale*4);
assert.deepEqual(normalizeGeneration(JSON.parse(JSON.stringify(fresh))),fresh);
const map={terrainGenerator:fresh};
for(let y=-32;y<=32;y+=7)for(let x=-32;x<=32;x+=7){
 const px=fresh.originX+x,py=fresh.originY+y,a=sampleGeneratedTerrain(fresh,px,py);
 assert.deepEqual(a,naturalTerrainAt(map,px,py));
 assert.deepEqual(a,sampleGeneratedTerrain(normalizeGeneration(fresh),px,py));
 assert(Number.isInteger(a.height*2)&&a.height>=-12&&a.height<=24);
}

// Measure land/water transitions over many equally spaced transects, with
// identical regional scales and sea settings. V2 should create longer land
// and ocean stretches rather than more tiny islands. Disable inland lakes
// here to isolate the intended continental noise change.
function survey(version){
 let crossings=0,wet=0,land=0;
 for(const seed of ['atlas','fjord','island','brume-coast']){
  const g=normalizeGeneration({version,preset:'archipelago',seed,scale:160,ocean:60,relief:45,roughness:35,lakes:0});
  for(let row=-1536;row<=1536;row+=384)for(const vertical of [false,true]){
   let last;
   for(let col=-3072;col<=3072;col+=16){
    const water=sampleGeneratedTerrain(g,vertical?row:col,vertical?col:row).water!==null;
    if(water)wet++;else land++;
    if(last!==undefined&&last!==water)crossings++;
    last=water;
   }
  }
 }
 return {crossings,wet,land};
}
const v1=survey(1),v2=survey(2);
assert(v1.land>0&&v1.wet>0&&v2.land>0&&v2.wet>0);
assert(v2.crossings<v1.crossings*.75,JSON.stringify({v1,v2}));
console.log('PASS: versioned terrain, larger landmasses and deterministic sampling',JSON.stringify({v1,v2}));
