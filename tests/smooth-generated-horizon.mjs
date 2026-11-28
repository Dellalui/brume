import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createTerrainGenerator,sampleGeneratedTerrain,sampleSmoothHeight} from '../dist/terrain-generator.mjs';
import {clipWaterTriangle,terrainLodStep} from '../dist/generated-horizon.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {naturalWaterMesh} from '../dist/natural-water.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const map=W.newInfiniteMap('smooth','Smooth');W.prepareBlocks(map);const {x,y}=W.mapSpawn(map);
map.terrainGenerator=createTerrainGenerator({seed:'webgl-coast',preset:'archipelago',scale:96,ocean:72,relief:70},x,y);
for(let i=-20;i<=20;i++)for(let j=-20;j<=20;j++)assert.equal(sampleGeneratedTerrain(map.terrainGenerator,x+i,y+j).height,Math.round(sampleSmoothHeight(map.terrainGenerator,x+i+.5,y+j+.5)*2)/2||0);
const cam=new T.PerspectiveCamera();cam.position.set(x,15,y);
const region=createRenderRegion(cam,map),plan=horizonPlan(map,region,512,indexGroundEdits(map));
const p=plan.smooth,edges=new Map();
assert(p.indices.length>1000&&p.seamPositions.length>0&&p.waterPositions.length>0);assert(p.waterPositions.length/9<=p.indices.length/3+plan.tiles.length*2);assert.equal(p.waterDepths.length,p.waterPositions.length/3);assert(p.waterDepths.some(d=>d>4)&&p.waterDepths.some(d=>d<1));
assert(p.positions.every(Number.isFinite));assert(p.positions.some((v,i)=>i%3===1&&Math.abs(v*2-Math.round(v*2))>.01));
let slopes=0;
for(let i=0;i<p.indices.length;i+=3){
 const [a,b,c]=p.indices.slice(i,i+3),q=[a,b,c].map(v=>p.positions.slice(v*3,v*3+3));
 const area=(q[1][2]-q[0][2])*(q[2][0]-q[0][0])-(q[1][0]-q[0][0])*(q[2][2]-q[0][2]);assert(area>0);
 if(q.some(v=>Math.abs(v[1]-q[0][1])>.01))slopes++;
 for(const [u,v]of [[a,b],[b,c],[c,a]]){const k=Math.min(u,v)+','+Math.max(u,v);edges.set(k,(edges.get(k)||0)+1)}
}
assert(slopes>p.indices.length/6,'continuous slopes rather than flat slabs');
for(const [key,count]of edges){
 assert(count===1||count===2);
 if(count!==1)continue;
 const [a,b]=key.split(',').map(Number),u=p.positions.slice(a*3,a*3+3),v=p.positions.slice(b*3,b*3+3);
 const mx=(u[0]+v[0])/2+region.origin.x,my=(u[2]+v[2])/2+region.origin.y;
 // Every unpaired edge is on the outside boundary or beside an exact
 // tile. A coarse/fine internal edge must have exactly two triangles.
 assert(Math.abs(u[0]-v[0])<1e-9||Math.abs(u[2]-v[2])<1e-9,'no internal diagonal cracks');
 const dx=u[0]===v[0]?.2:0,dy=u[2]===v[2]?.2:0;
 const tileAt=(a,b)=>plan.tiles.find(t=>a>=t.x*16&&a<(t.x+t.size)*16&&b>=t.y*16&&b<(t.y+t.size)*16);
 const left=tileAt(mx-dx,my-dy),right=tileAt(mx+dx,my+dy);
 assert(!left||!right||left.exact||right.exact,'unstitched LOD boundary '+key);
}
assert(terrainLodStep(4,'2')<terrainLodStep(4,'1'));
const water=clipWaterTriangle([[0,-1,0],[0,1,2],[2,1,0]]);
assert.equal(water.length,9);assert(water.every((v,i)=>i%3!==1||v===.002));
const mesh=naturalWaterMesh(plan.rects,region.origin.x,region.origin.y,new T.MeshStandardMaterial(),p.waterPositions);
assert(mesh.geometry.attributes.liquidColorA&&mesh.geometry.attributes.liquidColorB&&mesh.geometry.attributes.liquidStyleParams);mesh.geometry.dispose();mesh.material.dispose();
map.camera.mode='fly';map.camera.fly={x,y:15,z:y};
const {r}=fixture();r.render({map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'32',lod:'1'}});
const smooth=r.debug().horizon.children.find(m=>m.userData.horizonSmooth),sea=r.debug().horizon.children.find(m=>m.userData.naturalWater);
assert(smooth?.geometry.index.count>0);assert(sea?.material.customProgramCacheKey().includes('brumes-ocean-fresnel-v2')&&!sea.material.transparent&&sea.material.depthWrite);
assert(r.stats().horizonSmoothTriangles>0);r.dispose();
console.log('PASS: continuous terrain, shared LOD edges, clipped water, unchanged voxel heights and shared water block material.');
