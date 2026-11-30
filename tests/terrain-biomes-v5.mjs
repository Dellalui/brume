import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {BIOMES,normalizeGeneration,createTerrainGenerator,sampleGeneratedTerrain,naturalTerrainAt,generatedGroundValue,terrainSurfaceValue} from '../dist/terrain-generator.mjs';
import {classifyBiome,INLAND_WATER_LEVEL} from '../dist/terrain-biomes.mjs';
import {biomeVegetationSites,forestGridSite,FOREST_GRID} from '../dist/biome-vegetation.mjs';
import {groundChunkDescriptor,indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {PerspectiveCamera} from '../dist/vendor/three.module.min.js';
import {partition,assemble} from '../dist/world-storage.mjs';
const x=131072,y=131072;
const map=W.newInfiniteMap('climate','Climate');W.prepareBlocks(map);
const g=createTerrainGenerator({preset:'continents',seed:'atlas',scale:250,landmass:16,ocean:45,relief:90},x,y);
map.terrainGenerator=g;
assert.equal(g.version,5);assert.equal(Object.keys(BIOMES).length,35);
assert.equal(W.maxBlockHeight(map),320);assert.equal(W.minBlockHeight(map),-160);
assert.equal(normalizeGeneration({biomeScale:100}).biomeScale,24);
assert.equal(normalizeGeneration({rivers:-1}).rivers,0);
assert.equal(normalizeGeneration({temperature:1000}).temperature,100);
assert(!Object.hasOwn(normalizeGeneration({version:4}),'humidity'));
assert.deepEqual(normalizeGeneration(structuredClone(g)),g);
let high=-Infinity,deep=Infinity,wet=0;
const found=new Set(),waterKinds=new Set(),materials=new Set();
for(let j=-10000;j<=10000;j+=160)for(let i=-10000;i<=10000;i+=160){
 const p=sampleGeneratedTerrain(g,x+i,y+j);
 assert(BIOMES[p.biome],p.biome);found.add(p.biome);materials.add(p.material);
 assert(Number.isInteger(p.height*2)&&p.height>=-128&&p.height<=256);
 assert(p.temperature>=0&&p.temperature<=1&&p.humidity>=0&&p.humidity<=1&&p.erosion>=0&&p.erosion<=1);
 if(p.water!==null){wet++;waterKinds.add(p.waterKind);assert(p.height<p.water);assert.equal(p.water,p.waterKind==='ocean'?0:INLAND_WATER_LEVEL)}
 high=Math.max(high,p.height);deep=Math.min(deep,p.height);
}
assert(found.size>=25,JSON.stringify([...found]));assert(materials.size>=4);
assert(waterKinds.has('ocean')&&waterKinds.has('river')&&waterKinds.has('lake'),JSON.stringify([...waterKinds]));
assert(high>100&&deep< -80&&wet>0);
const frozen=normalizeGeneration({...g,temperature:0}),hot=normalizeGeneration({...g,temperature:100});
let coldSum=0,hotSum=0;
for(let i=0;i<256;i++){
 const a=sampleGeneratedTerrain(frozen,x+i*31,y+i*43),b=sampleGeneratedTerrain(hot,x+i*31,y+i*43);coldSum+=a.temperature;hotSum+=b.temperature;
}
assert(hotSum>coldSum+40);
for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++){
 const p=sampleGeneratedTerrain(g,x+i,y+j);
 assert.deepEqual(naturalTerrainAt(map,x+i,y+j),p);
 assert.deepEqual(generatedGroundValue(map,x+i,y+j,false),terrainSurfaceValue(p));
}
const desc=groundChunkDescriptor(map,x/16,y/16,indexGroundEdits(map)),covered=new Set();
for(const r of desc.rects)for(let j=r.y;j<r.y+r.d;j++)for(let i=r.x;i<r.x+r.w;i++){
 const p=generatedGroundValue(map,i,j,false);assert.equal(r.height,p.height);assert.equal(r.biome,p.biome);assert.equal(r.tint,p.tint);assert.equal(r.water,p.water);covered.add(i+','+j);
}
assert.equal(covered.size,256);
const camera=new PerspectiveCamera();camera.position.set(x,40,y);
const region=createRenderRegion(camera,map),plan=horizonPlan(map,region,128,indexGroundEdits(map),'1');
assert.equal(plan.generationVersion,5);assert(plan.rects.length>0&&plan.walls.length>0);
for(const r of plan.rects.slice(0,300))assert(BIOMES[r.biome]&&r.tint);
const restored=assemble([...partition({version:4,active:map.id,maps:[map]}).values()]).maps[0];
assert.deepEqual(restored.terrainGenerator,g);
assert.deepEqual(naturalTerrainAt(restored,x+17,y-11),naturalTerrainAt(map,x+17,y-11));
const forest={...map,terrainGenerator:{...g,vegetation:100},objects:[],blocks:{},ground:{},floor:{}};
const rects=[{x:x-30,y:y-30,w:60,d:60,height:16,water:null,biome:'tropical_rainforest'}],origin={x,y};
const sites=biomeVegetationSites(forest,rects,origin,60);
const expected=new Set();
for(let j=Math.floor(rects[0].y/FOREST_GRID);j<Math.ceil((rects[0].y+60)/FOREST_GRID);j++)for(let i=Math.floor(rects[0].x/FOREST_GRID);i<Math.ceil((rects[0].x+60)/FOREST_GRID);i++){
 const s=forestGridSite(forest.terrainGenerator,i,j);
 if(s.x>=x-30&&s.x<x+30&&s.y>=y-30&&s.y<y+30&&s.roll<BIOMES.tropical_rainforest.density*.425)expected.add(s.x+','+s.y);
}
assert(expected.size>0);assert.deepEqual(new Set(sites.map(s=>s.x+','+s.y)),expected);assert(sites.every(p=>p.kind==='tropical'&&p.z===16));
assert.deepEqual(biomeVegetationSites(forest,rects,origin,60),sites);
const first=sites[0],key=Math.floor(first.x)+','+Math.floor(first.y);
forest.blocks[key]={16:'stone'};
assert(!biomeVegetationSites(forest,rects,origin,60).some(p=>p.x===first.x&&p.y===first.y));
assert.equal(biomeVegetationSites({...forest,terrainGenerator:{...g,vegetation:0}},rects,origin,60).length,0);
assert.equal(biomeVegetationSites(forest,rects.map(r=>({...r,water:20})),origin,60).length,0);
console.log('PASS: V5 multi-noise geography, '+found.size+' sampled biomes, hydrology, stable surfaces, LOD, sparse save and decorative foliage.');
