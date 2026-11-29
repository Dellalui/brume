import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createTerrainOcclusion} from '../dist/terrain-occlusion.mjs';
const camera=new T.PerspectiveCamera(60,1,.1,100);
camera.position.set(0,4,8);camera.lookAt(0,4,0);
const root=new T.Group(),cull=createTerrainOcclusion({clock:()=>0}),roots=[root];
function frame(enabled=true,shadows=false){
 cull.begin(camera,roots,enabled,shadows);const stats=cull.stats();cull.restore();return stats;
}
let skipped=0;
for(let i=0;i<120;i++)skipped+=frame().terrainOcclusionSkipped;
assert(skipped>=95,'unproductive views should spend almost all frames on normal rendering');
// The renderer replaces the Camera object when its pose changes. Small
// moves must not restart an otherwise unproductive probe every frame.
const equivalent=camera.clone();cull.begin(equivalent,roots,true,false);assert.equal(cull.stats().terrainOcclusionSkipped,1);cull.restore();
camera.position.x+=3;assert.equal(frame().terrainOcclusionSkipped,0,'translation reprobes');
camera.lookAt(20,4,0);assert.equal(frame().terrainOcclusionSkipped,0,'rotation reprobes');
camera.fov=75;camera.updateProjectionMatrix();assert.equal(frame().terrainOcclusionSkipped,0,'projection reprobes');
for(let i=0;i<12;i++)frame();
assert.equal(frame(false).terrainOcclusionSkipped,0);assert.equal(frame().terrainOcclusionSkipped,0,'disable/enable reprobes');
// A productive view must not back off: the hidden mesh is restored after
// each camera render and cannot disappear from another view or shadow pass.
camera.position.set(0,4,8);camera.lookAt(0,4,0);
const geo=new T.BoxGeometry(1,1,1);geo.computeBoundingSphere();
const behind=new T.Mesh(geo,new T.MeshBasicMaterial());behind.position.set(0,4,-8);behind.userData.reliefBatch='behind';
const wall=new T.Mesh(new T.PlaneGeometry(16,16),new T.MeshBasicMaterial());
wall.userData.terrainOccluders=[{points:[-8,-4,0,8,-4,0,8,12,0,-8,12,0],area:256}];root.add(wall,behind);
for(let i=0;i<15;i++){
 cull.begin(camera,roots,true,false);
 assert.equal(cull.stats().terrainOcclusionSkipped,0);
 assert.equal(behind.visible,false);
 cull.restore();assert.equal(behind.visible,true);
}
behind.castShadow=true;cull.begin(camera,roots,true,true);assert.equal(behind.visible,true);cull.restore();
// Huge candidate lists must not grow and sort unbounded; incomplete proofs fail open.
const limited=createTerrainOcclusion({clock:()=>0,maxCandidates:4});wall.userData.terrainOccluders=Array.from({length:10000},()=>wall.userData.terrainOccluders[0]);
limited.begin(camera,roots,true,false);assert.equal(limited.stats().terrainOcclusionCandidates,4);assert.equal(limited.stats().terrainOcclusionBudgetStops,1);limited.restore();assert.equal(behind.visible,true);
// Camera movement cannot repeatedly erase an established negative-probe budget.
const traveling=createTerrainOcclusion({clock:()=>0}),empty=new T.Group(),motion=new T.PerspectiveCamera(60,1,.1,100);let movingSkips=0,shadowSkips=0;
for(let i=0;i<120;i++){motion.position.x=i*3;motion.updateMatrixWorld();traveling.begin(motion,[empty],true,false);movingSkips+=traveling.stats().terrainOcclusionMotionSkipped;traveling.restore();}
assert(movingSkips>70,'moving through unproductive views backs off');
for(let i=0;i<120;i++){motion.position.x+=3;traveling.begin(motion,[empty],true,true);shadowSkips+=traveling.stats().terrainOcclusionShadowSkipped;traveling.restore();}
assert(shadowSkips>80,'shadow refreshes use a separate negative probe budget');
traveling.begin(motion,[empty],false,false);traveling.begin(motion,[empty],true,false);assert.equal(traveling.stats().terrainOcclusionSkipped,0);
// Projection changes must not defeat the zero-yield budget. Map changes
// and explicit enable/disable reset it; no previous visibility is reused.
const shifting=createTerrainOcclusion({clock:()=>0}),mapContext={},emptyRoots=[new T.Group()];let yieldSkips=0;
for(let i=0;i<240;i++){motion.fov=60+(i%20)*.1;motion.updateProjectionMatrix();shifting.begin(motion,emptyRoots,true,false,mapContext);yieldSkips+=shifting.stats().terrainOcclusionYieldSkipped;shifting.restore();}
assert(yieldSkips>150,'global zero-yield cooldown survives continuously changing projections');
shifting.begin(motion,emptyRoots,true,false,{});assert.equal(shifting.stats().terrainOcclusionSkipped,0,'new map immediately reprobes');
geo.dispose();wall.geometry.dispose();behind.material.dispose();wall.material.dispose();
console.log('PASS: unproductive occlusion backs off, motion reprobes, profitable views and shadow casters preserved.');
