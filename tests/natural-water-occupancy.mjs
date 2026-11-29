import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {normalizeGeneration,primeNaturalTerrain} from '../dist/terrain-generator.mjs';
import {naturalWaterOccupancy,clipNaturalWaterRects} from '../dist/natural-water-occupancy.mjs';
import {nearSurfaceSpecs,surfaceSetKey} from '../dist/surface-sectors.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
function makeMap(head){
 const m=W.newMap('waterline-'+head,'Waterline',32,32);W.prepareBlocks(m);
 m.terrainGenerator=normalizeGeneration({version:5,seed:'waterline-'+head,vegetation:0});
 primeNaturalTerrain(m,0,0,32,32,i=>{
  const x=i%32,y=Math.floor(i/32),wet=x>=8&&x<16&&y>=8&&y<16;
  return {height:wet?head-3:head+2,water:wet?head:null,material:'grass',biome:wet?'lake':'plains',tint:'#ffffff',temperature:.5,humidity:.5,erosion:.5,continentalness:.2,mountain:0,drainage:0};
 });
 return m;
}
const area=r=>r.reduce((n,p)=>n+(Number.isFinite(p.water)?p.w*p.d:0),0);
for(const head of [0,6]){
 const m=makeMap(head),rects=[{x:8,y:8,w:8,d:8,height:head-3,water:head,type:2,paint:''}],entries=[['0,0',{signature:'constant-ground',rects}]];
 assert.equal(naturalWaterOccupancy(m).key,'');
 const original=surfaceSetKey(nearSurfaceSpecs(m,entries,null));
 W.setBlock(m,10,10,head-1,'dirt');
 W.setBlock(m,11,10,head-.5,'stone',.5);
 W.setBlock(m,12,10,head-2,'stone');
 W.setBlock(m,13,10,head,'stone');
 const mask=naturalWaterOccupancy(m);assert.equal(mask,naturalWaterOccupancy(m));
 const clipped=clipNaturalWaterRects(rects,mask);
 assert.equal(area(clipped),61);
 const covered=(x,y)=>clipped.some(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.d);
 assert(!covered(10.5,10.5)&&!covered(11.5,10.5)&&covered(12.5,10.5)&&!covered(13.5,10.5));
 const changed=nearSurfaceSpecs(m,entries,null);
 assert.notEqual(surfaceSetKey(changed),original);
 assert.equal(area(changed[0].rects),64);assert.equal(area(changed[0].waterRects),61);
 for(const x of [10,11,12,13])W.setBlock(m,x,10,x===11?head-.5:x===12?head-2:x===13?head:head-1,null);
 assert.equal(surfaceSetKey(nearSurfaceSpecs(m,entries,null)),original);
}
const map=makeMap(6),{r}=fixture();
map.camera.mode='fly';map.camera.fly={x:12,y:12,z:20};
const opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'off',waterDecor:'off'}};
const waterArea=()=>r.debug().terrain.children.filter(m=>m.userData.naturalWater).reduce((n,m)=>{
 const p=m.geometry.attributes.position;for(let i=0;i<p.count;i+=3){const ax=p.getX(i+1)-p.getX(i),az=p.getZ(i+1)-p.getZ(i),bx=p.getX(i+2)-p.getX(i),bz=p.getZ(i+2)-p.getZ(i);n+=Math.abs(ax*bz-az*bx)/2;}return n;
},0);
r.render(opts);const initial=waterArea();assert.equal(initial,64);
W.setBlock(map,10,10,5,'dirt');opts.terrainEpoch++;r.render(opts);assert.equal(waterArea(),initial-1);
const token=r.beginRemovalEdit(map,opts.terrainEpoch);assert(token);W.setBlock(map,10,10,5,null);map.buildRevision=(map.buildRevision||0)+1;opts.terrainEpoch++;
assert(r.finishRemovalEdit(map,opts.terrainEpoch,token,{voxels:['10,10,5'],objects:[],ground:0,groundColumns:[]}));
r.render(opts);assert.equal(waterArea(),initial);
r.dispose();console.log('PASS: waterline solid cutouts at sea and lake levels, live voxel edit and removal, submerged block stays wet.');
