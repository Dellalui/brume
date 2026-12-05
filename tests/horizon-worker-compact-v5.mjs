import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {normalizeGeneration} from '../dist/terrain-generator.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {biomeVegetationCandidates,biomeVegetationSites,filterBiomeVegetationSites} from '../dist/biome-vegetation.mjs';
import {horizonSurfaceSpecs,packHorizonSector,unpackSurfaceMatrices,unpackSurfaceColors,packedSurfaceCount} from '../dist/surface-sectors.mjs';
import {mergeNaturalWaterRects} from '../dist/natural-water.mjs';
const map=W.newInfiniteMap('compact-v5','Compact V5');W.prepareBlocks(map);
const {x,y}=W.mapSpawn(map);
map.terrainGenerator=normalizeGeneration({version:5,seed:'compact-v5',preset:'continents',vegetation:100,originX:x,originY:y});
const camera=new T.PerspectiveCamera();camera.position.set(x+8,20,y+8);
const region=createRenderRegion(camera,map),radius=128;
const expected=horizonPlan(map,region,radius,indexGroundEdits(map),'max');
let response,transfers;const old=globalThis.self;
try{
 globalThis.self={postMessage(data,buffers){response=data;transfers=buffers}};
 await import('../dist/horizon-worker.mjs');
 self.onmessage({data:{id:9,map:structuredClone(map),region:{origin:region.origin,chunks:[...region.chunks]},radius,quality:'max'}});
 assert(response&&!response.error,response?.error);
 const p=response.plan;
 assert.equal(p.generationVersion,5);assert.equal(p.rectCount,expected.rects.length);assert.equal(p.wallCount,expected.walls.length);assert.equal(p.tileCount,expected.tiles.length);assert.equal(p.chunks,expected.chunks);
 assert.equal(p.rects,undefined,'no duplicate raw terrain objects');assert.equal(p.walls,undefined,'no duplicate raw wall objects');
 assert.deepEqual(p.vegetationSites,biomeVegetationCandidates(map,expected.rects,region.origin,radius,true));
 const specs=horizonSurfaceSpecs(expected,map.environment?.season,radius);
 assert.equal(p.packedSectors.length,specs.length);
 for(let i=0;i<specs.length;i++){
  const full=packHorizonSector(specs[i],map.environment?.season),compact=p.packedSectors[i];
  assert.equal(compact.signature,full.signature);assert.deepEqual(compact.ground,full.ground);assert.deepEqual(compact.walls,full.walls);
  assert(compact.rects.every(r=>Number.isFinite(r.water)&&r.water>r.height));
  const order=rs=>rs.map(r=>JSON.stringify([r.x,r.y,r.w,r.d,r.water])).sort();assert.deepEqual(order(mergeNaturalWaterRects(compact.rects)),order(mergeNaturalWaterRects(full.rects)));
  if(compact.ground)assert(transfers.includes(compact.ground.matrices.buffer));
 }
 self.onmessage({data:{id:10,map:structuredClone(map),region:{origin:region.origin,chunks:[...region.chunks]},radius,quality:'max',terrainMesh:'greedy'}});
 assert(!response.error,response.error);const optimized=response.plan;
 assert.deepEqual(optimized.vegetationSites,p.vegetationSites);assert.equal(optimized.rectCount,p.rectCount);assert.equal(optimized.wallCount,p.wallCount);
 const mergedSpecs=horizonSurfaceSpecs(expected,map.environment?.season,radius,true);
 for(let i=0;i<mergedSpecs.length;i++){
  const full=packHorizonSector(mergedSpecs[i],map.environment?.season),compact=optimized.packedSectors[i];
  assert.deepEqual(compact.ground,full.ground);assert.deepEqual(compact.walls,full.walls);assert.deepEqual(compact.occluders,full.occluders);
  assert((compact.ground?.matrices.length||0)<=(p.packedSectors[i].ground?.matrices.length||0));
 }
 assert.deepEqual(filterBiomeVegetationSites(map,p.vegetationSites,region.origin,radius,3000,true),biomeVegetationSites(map,expected.rects,region.origin,radius,3000,true));
 // Transfer only sectors that the caller does not already own. Identical
 // exact signatures reuse their session-local compact IDs; edits cannot.
 const cachedRequest={snapshotId:41,map:structuredClone(map),region:{origin:region.origin,chunks:[...region.chunks]},radius,quality:'max',terrainMesh:'greedy',sectorCache:{session:123,known:[]}};
 self.onmessage({data:{...cachedRequest,id:11}});assert(!response.error,response.error);assert.equal(response.snapshotId,41);
 const firstCached=response.plan,known=firstCached.packedSectors.map(s=>[s.key,s.signature]);
 assert(firstCached.sectorTransferBytes>0);assert.equal(firstCached.sectorCacheReuses,0);
 let legacyBytes=0;
 for(let i=0;i<mergedSpecs.length;i++){
  const legacy=packHorizonSector(mergedSpecs[i],map.environment?.season,true),wire=firstCached.packedSectors[i];
  if(legacy.ground){
   assert.equal(wire.ground.stride,5);assert.equal(wire.ground.matrices,undefined);
   assert.equal(packedSurfaceCount(wire.ground),legacy.ground.matrices.length/16);
   assert.deepEqual(unpackSurfaceMatrices(wire.ground),legacy.ground.matrices);
   assert.deepEqual(wire.ground.types,legacy.ground.types);assert.deepEqual(wire.ground.colors,legacy.ground.colors);
   assert.deepEqual(wire.ground.sphere,legacy.ground.sphere);
   legacyBytes+=legacy.ground.matrices.byteLength+legacy.ground.types.byteLength+(legacy.ground.colors?.byteLength||0);
  }
  for(let j=0;j<legacy.walls.length;j++){
   assert.equal(wire.walls[j].stride,6);assert.deepEqual(unpackSurfaceMatrices(wire.walls[j]),legacy.walls[j].matrices);
   assert.deepEqual(wire.walls[j].sphere,legacy.walls[j].sphere);
   assert.deepEqual(wire.walls[j].colors,legacy.walls[j].colors);
   legacyBytes+=legacy.walls[j].matrices.byteLength+(legacy.walls[j].colors?.byteLength||0);
  }
 }
 assert(firstCached.sectorTransferBytes<legacyBytes*.5,'more than half the packed transfer bytes saved on this terrain');
 self.onmessage({data:{...cachedRequest,map:undefined,id:12,sectorCache:{session:123,known}}});assert(!response.error,response.error);assert.equal(response.snapshotId,41);
 assert.equal(response.plan.sectorTransferBytes,0);assert.equal(response.plan.sectorCacheReuses,known.length);
 assert(response.plan.packedSectors.every(s=>known.some(([k,v])=>s.key===k&&s.reuseSignature===v)));assert.equal(transfers.length,0);
 self.onmessage({data:{...cachedRequest,id:13,sectorCache:{session:124,known}}});assert(!response.error,response.error);
 assert.equal(response.plan.sectorCacheReuses,0);assert(response.plan.sectorTransferBytes>0);
 assert.equal(response.snapshotId,41);
 // Exact palette transport in a fresh session; no quantization or GPU color change.
 self.onmessage({data:{...cachedRequest,id:16,paletteWire:true,sectorCache:{session:125,known:[]}}});assert(!response.error,response.error);
 const flowPlan=response.plan;assert(flowPlan.paletteSavedBytes>0);assert(flowPlan.paletteBatches>0);assert.equal(firstCached.sectorTransferBytes-flowPlan.sectorTransferBytes,flowPlan.paletteSavedBytes);
 for(let i=0;i<flowPlan.packedSectors.length;i++){
  const old=firstCached.packedSectors[i],next=flowPlan.packedSectors[i];
  for(const [a,b] of [[old.ground,next.ground],...old.walls.map((w,j)=>[w,next.walls[j]])])if(a){assert.deepEqual(unpackSurfaceColors(b),a.colors);assert.deepEqual(unpackSurfaceMatrices(b),unpackSurfaceMatrices(a));if(b.colorPalette){assert(transfers.includes(b.colorPalette.buffer));assert(transfers.includes(b.colorIndices.buffer));}}
 }
 const flowKnown=flowPlan.packedSectors.map(s=>[s.key,s.signature]);self.onmessage({data:{...cachedRequest,map:undefined,id:17,paletteWire:true,sectorCache:{session:125,known:flowKnown}}});assert(!response.error,response.error);assert.equal(response.plan.sectorTransferBytes,0);assert.equal(response.plan.paletteSavedBytes,0);assert.equal(response.plan.sectorCacheReuses,flowKnown.length);
 self.onmessage({data:{...cachedRequest,map:undefined,id:14,snapshotId:42}});assert.match(response.error,/Unknown horizon terrain snapshot/);
 self.onmessage({data:{...cachedRequest,map:undefined,id:15}});assert.match(response.error,/Unknown horizon terrain snapshot/,'an error clears the retained snapshot');
 // Current gameplay state is authoritative even if it changed after worker submission.
 const site=p.vegetationSites[0];
 if(site){map.ground??={};map.ground[Math.floor(site.x)+','+Math.floor(site.y)]=0;assert(!filterBiomeVegetationSites(map,p.vegetationSites,region.origin,radius).includes(site));}
}finally{if(old===undefined)delete globalThis.self;else globalThis.self=old}
console.log('PASS: compact V5 worker matches original packed ground, wall, water and vegetation, with live edit filtering.');
