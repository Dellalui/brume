import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createTerrainGenerator,sampleGeneratedTerrain} from '../dist/terrain-generator.mjs';
import {terrainLodStep} from '../dist/generated-horizon.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const map=W.newInfiniteMap('voxel-lod','Voxel LOD');W.prepareBlocks(map);const {x,y}=W.mapSpawn(map);
map.terrainGenerator=createTerrainGenerator({version:1,seed:'webgl-coast',preset:'archipelago',scale:96,ocean:72,relief:70},x,y);
const cam=new T.PerspectiveCamera();cam.position.set(x,15,y);
const region=createRenderRegion(cam,map),plan=horizonPlan(map,region,256,indexGroundEdits(map));
assert(!plan.smooth&&plan.rects.length>1000&&plan.walls.length>1000);
assert(terrainLodStep(4,'2')<terrainLodStep(4,'1')&&terrainLodStep(16,'1')===16);
const cells=new Map();
for(const r of plan.rects){
 assert(Number.isInteger(r.height*2)&&r.w<=16&&r.d<=16);
 for(let j=r.y;j<r.y+r.d;j++)for(let i=r.x;i<r.x+r.w;i++){const k=i+','+j;assert(!cells.has(k)&&!region.cell(i,j));cells.set(k,r.height);}
}
for(const t of plan.tiles)if(t.transition||t.exact)for(let j=t.y*16;j<(t.y+1)*16;j++)for(let i=t.x*16;i<(t.x+1)*16;i++)assert.equal(cells.get(i+','+j),W.groundAt(map,i,j));
let expected=0;
for(const [k,h]of cells){const [i,j]=k.split(',').map(Number);for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
 const px=i+dx,py=j+dy,other=region.cell(px,py)?W.groundAt(map,px,py):cells.get(px+','+py);if(other!==undefined)expected+=Math.max(0,other-h);
}}
assert.equal(plan.walls.reduce((a,b)=>a+b.h*b.w,0),expected,'every exposed LOD wall closed exactly once');
map.camera.mode='fly';map.camera.fly={x,y:15,z:y};
const {r}=fixture();r.render({map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'16',lod:'1'}});
const ground=r.debug().horizon.children.find(m=>m.userData.horizonGround),sea=r.debug().horizon.children.find(m=>m.userData.naturalWater);
assert(ground?.count>1000&&ground.material.customProgramCacheKey().includes('far-mip-bias-v1'));assert(sea?.material.customProgramCacheKey().includes('brumes-ocean-calm-v4')&&sea.material.transparent&&!sea.material.depthWrite&&sea.material.userData.oceanUniforms.oceanTransmissionMode.value===2);
assert(r.stats().horizonSmoothTriangles===0&&r.stats().horizonWalls>0);r.dispose();
console.log('PASS: stepped voxel horizon, exact boundary ring, closed walls, low-resolution distant texture and calm ocean.');
