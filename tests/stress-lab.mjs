import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createStressWorld,stressManifest,STRESS_MAPS as M,STRESS_MARKER,STRESS_DAM,STRESS_PROJECTILE_TARGET,stressVideo,createStressMemoryStorage} from '../dist/stress-world.mjs';
import {portalFrame,portalBasis,flyPortalCrossing,resolvePortalDestination} from '../dist/portals.mjs';
import {portalCameraPathClear,clipPortalCameraPath} from '../dist/navigation.mjs';
import {stressStageSummary,runStressMacro} from '../dist/stress-macro.mjs';
import {createThrowQueue,applyImpactBatch,THROW_ITEMS} from '../dist/throw-effects.mjs';
const a=createStressWorld('quick'),b=createStressWorld('quick');assert.deepEqual(a,b,'every run starts from the same world');
assert.equal(a.maps.length,4);assert.equal(a.active,M.hub);assert.equal(stressManifest(a).maps.find(m=>m.id===M.quarry).voxels,4608);
const full=createStressWorld('standard'),manifest=stressManifest(full);assert.equal(manifest.maps.find(m=>m.id===M.quarry).voxels,48000);assert.equal(manifest.maps.find(m=>m.id===M.forest).groundColumns,180625);
for(const world of [a,full])for(const map of world.maps)for(const o of map.objects.filter(o=>o.type==='portal')){
 const dest=resolvePortalDestination(world,map,o,W);assert(dest?.linked);assert.equal(dest.linked.target,map.id);assert.equal(dest.linked.targetPortal,o.id);
 const f=portalFrame(map,o,W),back=portalBasis(f).back,at=d=>({x:f.x+back.x*d,y:f.y+back.y*d,z:f.z+back.z*d});
 const crossing=flyPortalCrossing(world,map,at(.5),at(-.5),-Math.PI/4,W);
 assert(crossing,'crossable fixture '+o.id);assert.equal(crossing.target,dest.target);assert(portalCameraPathClear(map,at(.5),crossing.hit),'clear entrance '+o.id);assert(clipPortalCameraPath(crossing.target,crossing.entry,crossing.position),'clear exit '+o.id);
}
const q=a.maps.find(m=>m.id===M.quarry),w=a.maps.find(m=>m.id===M.water),h=a.maps.find(m=>m.id===M.hub);
assert.equal(W.blockAt(q,STRESS_MARKER.x,STRESS_MARKER.y,STRESS_MARKER.z),null);assert.equal(W.blockAt(w,STRESS_DAM.x,STRESS_DAM.y,STRESS_DAM.z),'stone');assert.equal(W.blockAt(h,STRESS_PROJECTILE_TARGET.x,STRESS_PROJECTILE_TARGET.y,STRESS_PROJECTILE_TARGET.z),'stone');
// The same ray and damage recipe used by the real macro must hit the
// fixture target beyond the local portal; do not benchmark an empty shot.
const shooter=h.objects.find(o=>o.id==='hub-local-in'),f=portalFrame(h,shooter,W),back=portalBasis(f).back,queue=createThrowQueue();
assert(queue.fire(h,true,{x:f.x+back.x*5,y:f.z+back.z*5,z:f.y+back.y*5},{x:-back.x,y:-back.z,z:-back.y},{...THROW_ITEMS[0],destroy:true,damageStrength:8,power:4,range:32,speed:45,impactDelay:0},W,0));
const hits=[];for(let now=16;now<=2000;now+=16)queue.advance(h,true,now,(point,item,level,target)=>hits.push({point,item,level,target}),{world:a,deferTrails:true});
assert.equal(hits.length,1);assert(hits[0].point.y>48&&hits[0].point.x>45,'projectile emerges on the destination side');
assert(applyImpactBatch(h,hits,W).changed);assert.notEqual(W.blockAt(h,STRESS_PROJECTILE_TARGET.x,STRESS_PROJECTILE_TARGET.y,STRESS_PROJECTILE_TARGET.z),'stone');
assert.equal(stressVideo('standard').horizon,'64');assert.equal(stressVideo('quick').horizon,'16');
const s=createStressMemoryStorage({x:'1'}),t=createStressMemoryStorage();s.setItem('world','test');assert.equal(t.getItem('world'),null);s.removeItem('x');assert.equal(s.getItem('x'),null);
const sum=stressStageSummary([{interval:60,cpu:8,gpu:5,phases:{sol:6},counters:{a:3}},{interval:10,cpu:6,gpu:4,phases:{sol:2},counters:{a:5}}]);
assert.equal(sum.slow.over50,1);assert.equal(sum.phaseMaxMs.sol,6);assert.equal(sum.counterMax.a,5);
const controller=new AbortController(),events=[];let ticks=0;
await assert.rejects(runStressMacro({now:()=>ticks,mapId:()=>M.hub,waitReady:async()=>{},buildMode(){},frame:async()=>{ticks++;controller.abort();}},{profile:'quick',signal:controller.signal,onStage:e=>events.push(e)}),/arrêté/);
assert.equal(events[0].state,'running');assert.equal(events[1].state,'stopped');assert.equal(ticks,1);
console.log('PASS: deterministic isolated stress maps, 48000 voxels, 180625 ground edits, bidirectional portal geometry, summary and cancellation.');
