import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createSurfaceSectors,createNearSurfacePlanner,nearSurfaceSpecs,surfaceSetKey} from '../dist/surface-sectors.mjs';
import {createNaturalOceanMaterial} from '../dist/natural-water.mjs';
import {naturalEarthDescriptor} from '../dist/chunk-worker-data.mjs';
const parent=new T.Group(),floor=new T.MeshStandardMaterial(),water=createNaturalOceanMaterial(),map={environment:{season:'summer'},ground:{}};
const x=131072,y=131072;
const rect=(x,y,w=1,d=1,height=2,water=null)=>({x,y,w,d,height,type:0,paint:'',tint:'#74964f',biome:'grassland',water});
const entry=(id,rects)=>({signature:id,rects});
const a=entry('a',Array.from({length:16},(_,i)=>rect(x+i,y,1,16))),b=entry('b',Array.from({length:16},(_,i)=>rect(x+16+i,y,1,16))),c=entry('c',[rect(x+64,y,16,16)]);
const entries=[[x/16+','+y/16,a],[x/16+1+','+y/16,b],[x/16+4+','+y/16,c]];
const planner=createNearSurfacePlanner(),surface=createSurfaceSectors(parent,{floorMaterial:floor,waterMaterial:water,patchLive:true});
function sync(region=null){const specs=planner.specs(map,entries,region);surface.sync(map,surfaceSetKey(specs),specs);parent.updateMatrixWorld(true);return specs;}
function compare(region=null){
 const freshParent=new T.Group(),fresh=createSurfaceSectors(freshParent,{floorMaterial:floor,waterMaterial:water});
 const specs=nearSurfaceSpecs(map,entries,region);fresh.sync(map,surfaceSetKey(specs),specs);freshParent.updateMatrixWorld(true);
 const data=s=>[...s.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,e])=>[key,e.value.meshes.map(m=>m.isInstancedMesh?{matrix:Array.from(m.instanceMatrix.array.slice(0,m.count*16)),types:Array.from(m.geometry.attributes.surfaceGroundType.array.slice(0,m.count)),colors:m.instanceColor?Array.from(m.instanceColor.array.slice(0,m.count*3)):null,count:m.count,sphere:m.boundingSphere.center.toArray().concat(m.boundingSphere.radius)}:{position:Array.from(m.geometry.attributes.position.array),depth:Array.from(m.geometry.attributes.oceanDepth.array)})]);
 assert.deepEqual(data(surface),data(fresh));fresh.dispose();
}
sync();compare();const key=x+','+y,mesh=surface.entries().get(key).value.meshes[0],attribute=mesh.instanceMatrix,remote=surface.entries().get((x+64)+','+y);
entries[0][1]=entry('a2',a.rects.map((r,i)=>i? r:{...r,height:1}));
sync();compare();assert.equal(surface.entries().get(key).value.meshes[0],mesh);assert.equal(mesh.instanceMatrix,attribute);assert.equal(surface.entries().get((x+64)+','+y),remote);assert.equal(surface.stats().sectorPatches,1);assert.equal(surface.stats().surfacePartialInstances,16);assert(surface.stats().surfaceChunkPackHits>0);assert(planner.stats().nearSurfacePlanHits>0);
const ray=new T.Raycaster(new T.Vector3(x+.5,10,y+.5),new T.Vector3(0,-1,0));assert.equal(ray.intersectObject(mesh)[0].point.y,1);
entries[0][1]=entry('a3',[...entries[0][1].rects.slice(0,15),rect(x+15,y,1,8),rect(x+15,y+8,1,8,1)]);
sync();compare();assert.equal(surface.entries().get(key).value.meshes[0],mesh);assert(mesh.instanceMatrix.updateRanges.length>0);
entries[0][1]=entry('a4',[rect(x,y,16,16,1,3)]);const wet=sync();compare();assert.equal(planner.specs(map,entries,null)[0],wet[0],'unchanged wet plan is cached');map.ground[(x-1)+','+y]=1;assert.notEqual(planner.specs(map,entries,null)[0],wet[0],'wet edge height changes invalidate the plan');sync();compare();assert.notEqual(surface.entries().get(key).value.meshes[0],mesh,'wet sector uses exact full fallback');assert(!mesh.parent);assert(surface.pendingDisposal()>0);surface.drain(1,1.5);
map.environment.season='winter';sync();compare();
// The exact fallback also handles growth beyond the current allocation.
entries[0][1]=entry('dry-again',[rect(x,y,16,16)]);sync();const beforeGrowth=surface.entries().get(key).value.meshes[0];entries[0][1]=entry('dense',Array.from({length:256},(_,i)=>rect(x+i%16,y+Math.floor(i/16))));sync();compare();assert.notEqual(surface.entries().get(key).value.meshes[0],beforeGrowth);
surface.dispose();floor.dispose();water.dispose();assert.equal(parent.children.length,0);
const heights=(x,y)=>Math.sin(x*.1)+Math.cos(y*.2),active=(m,x,y)=>x>=0&&y>=0&&x<m.width&&y<m.height&&!(x===16&&y===16),m={width:33,height:33};
let calls=0;const W={activeCell:active,groundAt:(m,x,y)=>{calls++;return heights(x,y)}};
function reference(id){const [cx,cy]=id.split(',').map(Number),earth=[],walls=[];for(let y=cy*16;y<Math.min(m.height,(cy+1)*16);y++)for(let x=cx*16;x<Math.min(m.width,(cx+1)*16);x++){if(!active(m,x,y))continue;const low=heights(x,y);let exposed=false;for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){if(!active(m,x+dx,y+dy))continue;const high=heights(x+dx,y+dy);if(high<=low)continue;exposed=true;walls.push({x:x+.5+dx*.5,y:y+.5+dy*.5,z:(low+high)/2,h:high-low,dx,dy});}if(exposed)earth.push([x+','+y,low]);}return {earth,walls};}
for(const id of ['0,0','1,1','2,2']){calls=0;assert.deepEqual(naturalEarthDescriptor(m,id,W),reference(id));assert(calls<=324,'each halo height sampled at most once');}
console.log('PASS: exact local surface patches, stable buffers and picking, capacity growth, wet fallback, seasons and exact cached cliff stencil.');
