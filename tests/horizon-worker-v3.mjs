import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,sampleGeneratedTerrain} from '../dist/terrain-generator.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {PerspectiveCamera} from '../dist/vendor/three.module.min.js';
const map=W.newInfiniteMap('v3-coast','V3 coast');W.prepareBlocks(map);
const {x,y}=W.mapSpawn(map);
map.terrainGenerator=normalizeGeneration({version:3,preset:'archipelago',seed:'worker-coast-v3',scale:250,landmass:16,ocean:55,relief:65,roughness:35,lakes:0,originX:x,originY:y});
const g=map.terrainGenerator;
// Locate a genuine V3 coastline rather than assuming the spawn is coastal.
let coast=null;
for(let j=-2048;j<=2048&&!coast;j+=256){
 let prior=sampleGeneratedTerrain(g,x-8192,y+j).water!==null;
 for(let i=-8128;i<=8192;i+=64){
  const wet=sampleGeneratedTerrain(g,x+i,y+j).water!==null;
  if(wet!==prior){coast={x:x+i,y:y+j};break}prior=wet;
 }
}
assert(coast,'deterministic test seed has a coast');
const cam=new PerspectiveCamera();cam.position.set(coast.x,20,coast.y);
const region=createRenderRegion(cam,map),radius=256;
const expected=horizonPlan(map,region,radius,indexGroundEdits(map),'1');
assert.equal(expected.generationVersion,3);
assert(expected.rects.some(r=>r.water===0&&r.height<0),'ocean outside resident chunks');
assert(expected.rects.some(r=>r.height>0),'land outside resident chunks');
let response=null;const previous=globalThis.self;
try{
 globalThis.self={postMessage(data){response=data}};
 await import('../dist/horizon-worker.mjs');
 self.onmessage({data:{id:7,map:structuredClone(map),region:{origin:region.origin,chunks:[...region.chunks]},radius,quality:'1'}});
 assert(response&&!response.error,response?.error);
 assert.equal(response.id,7);
 assert.deepEqual(response.plan,expected,'real horizon worker must use the exact same v3 terrain');
}finally{if(previous===undefined)delete globalThis.self;else globalThis.self=previous}
console.log('PASS: actual horizon worker preserves V3 coastline and matches synchronous terrain.');
