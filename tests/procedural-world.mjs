import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {TERRAIN_PRESETS,createTerrainGenerator,sampleGeneratedTerrain,naturalTerrainAt,hasGeneratedTerrain,normalizeGeneration} from '../dist/terrain-generator.mjs';
import {configureNewWorld,generationLabel} from '../dist/world-creator.mjs';
import {groundChunkDescriptor,indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {createPathSync,applyPathSync} from '../dist/path-sync.mjs';
import {partition,assemble} from '../dist/world-storage.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const flat=W.newMap('flat','Flat',32,24);configureNewWorld(flat,{appearance:{enabled:false}});
assert(!hasGeneratedTerrain(flat));assert.equal(W.groundAt(flat,1,1),0);assert.equal(flat.environment.enabled,false);
const map=W.newInfiniteMap('gen','Generated'),{x,y}=W.mapSpawn(map);
const g=createTerrainGenerator({preset:'continents',seed:'brume-test',scale:96,ocean:48},x,y);
configureNewWorld(map,{generation:g,appearance:{zenith:'#123456',horizon:'#654321',cloudColor:'#c1d2e3',weather:'rain'}});
assert(hasGeneratedTerrain(map));assert.equal(generationLabel(map),'Continents');assert.equal(map.chunks.length,0);assert.deepEqual(map.blocks,{});
assert.equal(map.environment.zenith,'#123456');assert.equal(map.environment.weather,'rain');
assert(map.camera.fly.y>W.groundAt(map,x,y));assert.equal(map.camera.mode,'fly');
const same=normalizeGeneration(structuredClone(g)),other=createTerrainGenerator({...g,seed:'different'},x,y),values=new Set();let wet=0,different=0;
for(let j=-512;j<=512;j+=8)for(let i=-512;i<=512;i+=8){
 const a=sampleGeneratedTerrain(g,x+i,y+j);assert.deepEqual(a,sampleGeneratedTerrain(same,x+i,y+j));
 values.add(a.height);if(a.water!==null)wet++;if(a.height!==sampleGeneratedTerrain(other,x+i,y+j).height)different++;
 assert(a.height>=-12&&a.height<=24&&!Object.is(a.height,-0));
}
assert(wet>100&&wet<16000&&values.size>8&&different>100);
for(const p of TERRAIN_PRESETS){const a=createTerrainGenerator({preset:p.id,seed:'presets'},x,y);assert.equal(a.preset,p.id);assert.equal(a.relief,p.relief);}
const edits=indexGroundEdits(map),desc=groundChunkDescriptor(map,x/16,y/16,edits);
assert.equal(desc.cells,256);const cells=new Set();
for(const r of desc.rects)for(let j=r.y;j<r.y+r.d;j++)for(let i=r.x;i<r.x+r.w;i++){
 const k=i+','+j;assert(!cells.has(k));cells.add(k);assert.equal(r.height,W.groundAt(map,i,j));assert.equal(r.water,naturalTerrainAt(map,i,j).water);
}
assert.equal(cells.size,256);
const old=W.groundAt(map,x,y);assert(W.digGround(map,x,y,.5));assert.equal(W.groundAt(map,x,y),old-.5);assert.equal(Object.keys(map.ground).length,1);
assert(!W.clearBody(map,x,y,old-1));assert(W.clearBody(map,x,y,old-.5));
const worker=applyPathSync(null,structuredClone(createPathSync().prepare(map))).map;
assert.equal(W.groundAt(worker,x,y),old-.5);assert.equal(W.groundAt(worker,x+97,y+54),W.groundAt(map,x+97,y+54));
const world={version:4,active:map.id,maps:[flat,map]};const restored=assemble([...partition(world).values()]).maps[1];
assert.deepEqual(restored.terrainGenerator,g);assert.equal(W.groundAt(restored,x,y),old-.5);
map.environment.zenith='#abcdef';assert.equal(W.groundAt(map,x+23,y+31),W.groundAt(restored,x+23,y+31));
const camera=new T.PerspectiveCamera();camera.position.set(x,30,y);
const region=createRenderRegion(camera,map),plan=horizonPlan(map,region,512,indexGroundEdits(map));
assert(plan.chunks>3000&&plan.smooth.indices.length>0&&plan.smooth.seamPositions.length>0);
assert(new Set(plan.smooth.positions.filter((v,i)=>i%3===1)).size>3);assert(plan.smooth.waterPositions.length>0||plan.rects.some(r=>r.water!==null&&r.water>r.height));
for(const r of plan.rects)assert(!region.cell(r.x,r.y),'horizon never overlays the resident terrain');
// The exact outer ring must agree at every adjacent resident boundary.
const tileKeys=new Set(plan.tiles.filter(t=>t.exact||t.transition).map(t=>t.x+','+t.y));
for(const key of region.chunks){const [cx,cy]=key.split(',').map(Number);for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const k=(cx+dx)+','+(cy+dy);if(!region.chunks.has(k))assert(tileKeys.has(k),k);}}
const {r}=fixture(),opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'16',shadowDistance:'visible'}};
r.render(opts);const near=r.debug().groundBatch,mat=new T.Matrix4(),p=new T.Vector3();
assert(near.count>20);assert(near.castShadow);let hit=false;
for(let i=0;i<near.count;i++){near.getMatrixAt(i,mat);p.setFromMatrixPosition(mat).applyMatrix4(near.matrixWorld);const sx=mat.elements[0],sz=mat.elements[10];if(x>=p.x-sx/2&&x<p.x+sx/2&&y>=p.z-sz/2&&y<p.z+sz/2){assert.equal(p.y,old-.5);hit=true;}}
assert(hit);assert(r.debug().reliefGroup.children.some(m=>m.userData.earth));assert(r.stats().horizonSeamTriangles>0);
r.dispose();
console.log('PASS: deterministic seeded terrain, natural surface edits, sparse persistence, collision worker, horizon ring and real renderer instances.');
