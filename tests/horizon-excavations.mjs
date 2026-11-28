import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createRenderRegion} from '../dist/render-region.mjs';
import {horizonPlan} from '../dist/horizon-lod.mjs';
import {indexGroundEdits} from '../dist/ground-rectangles.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const map=W.newInfiniteMap('craters','Craters');W.prepareBlocks(map);
const {x,y}=W.mapSpawn(map),cx=x+160,cy=y;
for(let j=0;j<4;j++)for(let i=0;i<6;i++)W.digGround(map,cx+i,cy+j);
W.digGround(map,cx+2,cy+1);W.digGround(map,cx+2,cy+2,.5);
const camera=new T.PerspectiveCamera();camera.position.set(x,3,y);
const region=createRenderRegion(camera,map),plan=horizonPlan(map,region,512,indexGroundEdits(map));
assert(!region.cell(cx,cy));assert(plan.walls.length>4);
const wallArea=plan.walls.reduce((a,w)=>a+w.w*w.h,0);
let expected=0;for(let j=0;j<4;j++)for(let i=0;i<6;i++)for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]])expected+=Math.max(0,W.groundAt(map,cx+i+dx,cy+j+dy)-W.groundAt(map,cx+i,cy+j));
assert.equal(wallArea,expected,'every exposed vertical surface is closed exactly once');
assert(plan.walls.length<40,'equal-height wall segments merge');
// Put an excavation across the resident boundary, including a half-height
// difference. Both chunks must preserve the true neighbor height.
const k=[...region.chunks].map(k=>k.split(',').map(Number)).find(([a,b])=>!region.chunks.has((a+1)+','+b));
const bx=(k[0]+1)*16-1,by=k[1]*16+3;
W.digGround(map,bx,by);W.digGround(map,bx+1,by);W.digGround(map,bx+1,by,.5);
const seam=horizonPlan(map,region,512,indexGroundEdits(map));
assert(seam.walls.some(w=>w.dx===-1&&w.x===bx+1&&w.y===by+.5&&w.h===.5),'far low cell owns exact boundary wall');
assert(!seam.walls.some(w=>w.dx===1&&w.x===bx+1&&w.y===by+.5),'no duplicate wall from high cell');
Object.assign(map.camera,{mode:'fly',fly:{x,y:3,z:y}});
const {r}=fixture(),opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'32',shadowDistance:'visible'}};
r.render(opts);
const meshes=r.debug().horizon.children.filter(m=>m.userData.horizonWall);
assert(meshes.length===4);
assert(meshes.every(m=>m.material.depthWrite&&!m.material.transparent&&m.castShadow&&m.receiveShadow));
const mat=new T.Matrix4(),p=new T.Vector3(),ray=new T.Raycaster(new T.Vector3(cx+3,-.5,cy+2.25),new T.Vector3(1,0,0));
let hits=0;
for(const m of meshes){
 const old=m.raycast;m.raycast=T.InstancedMesh.prototype.raycast;
 hits+=ray.intersectObject(m).length;m.raycast=old;
 for(let i=0;i<m.count;i++){m.getMatrixAt(i,mat);p.setFromMatrixPosition(mat).applyMatrix4(m.matrixWorld);assert(Number.isFinite(p.x)&&Math.abs(mat.elements[12])<600);}
}
assert(hits>0,'a grazing ray through the distant excavation hits a real wall');
const nearEarth=r.debug().reliefGroup.children.filter(m=>m.userData.earth&&!m.userData.cutOverlay);
for(const m of nearEarth)for(let i=0;i<m.count;i++){m.getMatrixAt(i,mat);p.setFromMatrixPosition(mat).applyMatrix4(m.matrixWorld);const n=m.geometry.attributes.normal;assert(region.cell(p.x+n.getX(0)*.25,p.z+n.getZ(0)*.25),'near wall owned by resident cell');}
const builds=r.stats().horizonBuilds;map.camera.angle+=.3;r.render(opts);assert.equal(r.stats().horizonBuilds,builds);
map.camera.fly.x=cx;r.render(opts);
assert(!r.debug().horizon.children.filter(m=>m.userData.horizonWall).some(m=>{for(let i=0;i<m.count;i++){m.getMatrixAt(i,mat);p.setFromMatrixPosition(mat).applyMatrix4(m.matrixWorld);if(p.x>=cx&&p.x<=cx+6&&p.z>=cy&&p.z<=cy+4)return true;}return false;}));
assert(r.debug().reliefGroup.children.some(m=>m.userData.earth));
opts.localVideo.horizon='off';r.render(opts);assert.equal(r.stats().horizonWalls,0);
r.dispose();
console.log('PASS: closed distant excavations, exact chunk seams, merged walls, local geometry, shadows and exclusive LOD ownership.');
