import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {DETAIL_LIGHTS,buildSpatialLightGrid,createSpatialLights,injectSpatialLighting} from '../dist/spatial-lights.mjs';
import {injectEmitterShadow} from '../dist/emitter-shadow.mjs';
import {pointShadowResolution,selectRenderLights,stableRenderLightFocus,POINT_SHADOW_NEAR,POINT_SHADOW_FAR} from '../dist/shadow-system.mjs';
import {fixture} from '../test-support/three-fixture.mjs';
const make=(i,x=i*8,y=10,z=3)=>({sourceId:'l'+i,x,y,z,radius:5,power:1,color:'#ffffff'});
const scattered=Array.from({length:40},(_,i)=>make(i));
const grid=buildSpatialLightGrid(scattered);
assert.equal(grid.sources,40);assert(grid.occupied>40);assert.equal(grid.overflow,0);
function entry(g,p){const [x,y,z]=p.map((v,i)=>Math.floor((v-g.origin[i])/g.cell)),[nx,ny,nz]=g.dimensions;assert(x>=0&&x<nx&&y>=0&&y<ny&&z>=0&&z<nz);return ((z*ny+y)*nx+x)*8}
for(const s of scattered){const at=entry(grid,[s.x,s.z,s.y]),offset=grid.data[at],n=grid.data[at+1];assert(n>0);let found=false;for(let i=0;i<n;i++){const j=(offset+i*2)*4;if(grid.data[j]===s.x&&grid.data[j+1]===s.z&&grid.data[j+2]===s.y)found=true}assert(found,'every spatially separated lamp is represented')}
const dense=buildSpatialLightGrid(Array.from({length:40},(_,i)=>make(i,10,10,3)));
const at=entry(dense,[10,3,10]);assert.equal(dense.data[at+1],DETAIL_LIGHTS);assert(dense.data[at+4]>0,'dense overflow contributes instead of switching off');
const manager=createSpatialLights();assert(manager.update(scattered,scattered.slice(0,8)));assert.equal(manager.stats().spatialLightSources,32);assert(!manager.update(scattered,scattered.slice(0,8)));assert(!manager.update([...scattered],scattered.slice(0,8)));assert(manager.update(scattered,scattered.slice(1,9)));manager.dispose();
const reuse=createSpatialLights(),single={...scattered[0]},changed={...single,color:'#ff00ff'};assert(reuse.update([single],[]));const oldTexture=reuse.uniforms.brumeLightGrid.value;const oldData=oldTexture.image.data;assert(reuse.update([changed],[]));assert.equal(reuse.uniforms.brumeLightGrid.value,oldTexture,'equal-size light grid keeps its GPU texture');assert.notEqual(oldTexture.image.data,oldData);assert.notDeepEqual(oldTexture.image.data,oldData);assert.equal(reuse.stats().spatialLightTextureReuses,1);reuse.dispose();
assert.equal(POINT_SHADOW_NEAR,96);assert.equal(POINT_SHADOW_FAR,128);
for(const d of [0,36,64,80,96,112,128])assert.equal(pointShadowResolution(d),256,'full shadow resolution throughout normal view');
assert.equal(pointShadowResolution(129),128);assert.equal(pointShadowResolution(112,128),128);assert.equal(pointShadowResolution(96,128),128);assert.equal(pointShadowResolution(95,128),256);
const owners=[make(0,0,0,3),make(1,20,0,3),make(2,40,0,3)];
const anchor={x:0,y:0},focus=x=>({x,y:0,z:3});
const near=selectRenderLights(owners,anchor,focus(29),[],2,3);
assert.deepEqual(near.slice(0,2).map(s=>s.sourceId),['l0','l1']);
const across=selectRenderLights(owners,anchor,focus(31),near,2,3);
assert.deepEqual(across.slice(0,2).map(s=>s.sourceId),['l0','l1'],'small moves do not abruptly transfer a shadow');
const further=selectRenderLights(owners,anchor,focus(37),across,2,3);
assert.deepEqual(further.slice(0,2).map(s=>s.sourceId),['l0','l2'],'a substantially closer source still takes priority');
const anchorNear=selectRenderLights(owners,{x:11,y:0},focus(11),near,2,3);
assert.equal(anchorNear[0].sourceId,'l0','anchor shadow remains on a small score difference');
assert.equal(selectRenderLights(owners,{x:18,y:0},focus(18),anchorNear,2,3)[0].sourceId,'l1','large anchor improvement still switches');
assert(!selectRenderLights(owners.slice(1),anchor,focus(0),near,2,3).some(s=>s.sourceId==='l0'),'removed shadow sources are never retained');
const initialFocus=stableRenderLightFocus(null,{x:20,y:20,z:3},{x:16,y:16},'fly');
for(const [x,y,z]of [[30,20,3],[48,20,4],[20,50,3],[20,20,18]]){
 assert.equal(stableRenderLightFocus(initialFocus,{x,y,z},{x:48,y:48},'fly'),initialFocus,'local movement and streaming anchor changes retain the same lamp selection focus');
}
assert.notEqual(stableRenderLightFocus(initialFocus,{x:53,y:20,z:3},{x:48,y:16},'fly'),initialFocus,'travel into another area recenters');
assert.notEqual(stableRenderLightFocus(initialFocus,{x:20,y:20,z:20},{x:16,y:16},'fly'),initialFocus,'changing floors recenters');
assert.notEqual(stableRenderLightFocus(initialFocus,{x:20,y:20,z:3},{x:16,y:16},'third'),initialFocus,'camera mode change resets the focus');
const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
injectSpatialLighting(shader,{});assert(shader.vertexShader.includes('brumeGridWorld ='));assert(shader.fragmentShader.includes('reflectedLight.directDiffuse += brumeGridIrradiance'));
const shadow={uniforms:{},vertexShader:T.ShaderLib.distanceRGBA.vertexShader,fragmentShader:T.ShaderLib.distanceRGBA.fragmentShader};
injectEmitterShadow(shadow,new T.Vector3(.5,.5,.5));assert(shadow.vertexShader.includes('modelMatrix * instanceMatrix'));assert(shadow.fragmentShader.includes('if(brumeSelfEmitter>0.5) discard'));
const map=W.newMap('omni','Omni cave',64,64);W.prepareBlocks(map);map.lighting.bounce=false;map.blockLighting={quality:2,radius:5,power:1};
for(let i=0;i<12;i++)W.setBlock(map,8+i*4,20,2,'glowstone');
Object.assign(map.camera,{mode:'fly',fly:{x:20,y:3,z:30},angle:0});
const lights=W.buildLights(map);assert.equal(lights.sources.filter(s=>s.block).length,12);assert(lights.sources.every(s=>s.renderPosition));
const {r}=fixture(),opts={map,mode:'mj',building:true,images:new Map(),lights,vision:new Set(),explored:new Set(),terrainEpoch:1,path:[]};
r.render(opts);assert.equal(r.stats().pointIllumination,8);assert.equal(r.stats().spatialLightSources,4);assert.equal(r.stats().pointShadows,4);
for(const l of r.debug().pointLights.filter(l=>l.visible)){assert.equal(l.position.y,2.5);assert.equal(l.position.z,20.5);assert.equal(l.position.x%1,.5)}
const emissive=r.debug().reliefGroup.children.filter(m=>m.userData.reliefBatch?.startsWith('glowstone|'));assert(emissive.length&&emissive.every(m=>m.customDistanceMaterial?.isMeshDistanceMaterial));
const before=r.stats().spatialLightRebuilds;map.camera.angle+=Math.PI;r.render(opts);assert.equal(r.stats().spatialLightRebuilds,before,'turning does not rebuild lighting grid');
const slots=()=>r.debug().pointLights.map(l=>[l.userData.sourceId,l.castShadow]);
const originalSlots=slots();
for(const [x,y,z]of [[25,3,30],[35,4,30],[48,3,30],[22,10,32],[20,3,30]]){
 map.camera.fly={x,y,z};r.render(opts);assert.deepEqual(slots(),originalSlots,'room traversal retains all native slots and shadow owners');assert.equal(r.stats().spatialLightRebuilds,before,'room traversal does not upload a new spatial grid');
}
map.camera.fly={x:57,y:3,z:30};r.render(opts);assert.notDeepEqual(slots(),originalSlots,'long travel can choose a new local lighting set');
const removed=r.debug().pointLights.find(l=>l.castShadow&&l.userData.sourceId.startsWith('voxel:')).userData.sourceId;
const [rx,ry,rz]=removed.slice(6).split(',').map(Number);W.setBlock(map,rx,ry,rz,null);opts.lights=W.buildLights(map);opts.terrainEpoch++;r.render(opts);
assert(!slots().some(([id])=>id===removed),'real deletion updates light ownership immediately');
assert.equal(r.stats().pointIllumination+r.stats().spatialLightSources,11);
map.lighting.shadows=false;r.render(opts);assert.equal(r.stats().pointShadows,0);assert.equal(r.stats().pointIllumination+r.stats().spatialLightSources,11);
r.dispose();console.log('PASS: omnidirectional emitter centers, per-instance self-shadow exemption, spatial overflow lighting, distance shadow LOD and stable rotation.');
