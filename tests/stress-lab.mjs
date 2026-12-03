import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createStressWorld,stressManifest,STRESS_MAPS as M,STRESS_MARKER,STRESS_DAM,STRESS_PROJECTILE_TARGET,stressVideo,createStressMemoryStorage,stressArenaTargets,STRESS_PROFILES,STRESS_REPEAT_TARGET,stressRepeatBlocks} from '../dist/stress-world.mjs';
import {portalFrame,portalBasis,flyPortalCrossing,resolvePortalDestination} from '../dist/portals.mjs';
import {portalCameraPathClear,clipPortalCameraPath} from '../dist/navigation.mjs';
import {stressStageSummary,runStressMacro,playStressPath,runStressExplosionSequence,runStressRepeat} from '../dist/stress-macro.mjs';
import {createThrowQueue,applyImpactBatch,THROW_ITEMS} from '../dist/throw-effects.mjs';
const a=createStressWorld('quick'),b=createStressWorld('quick');assert.deepEqual(a,b,'every run starts from the same world');
assert.equal(a.maps.length,5);assert.equal(a.active,M.hub);assert.equal(stressManifest(a).maps.find(m=>m.id===M.quarry).voxels,4608);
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
// Every periodic shot has its own real target; the first real impact
// must destroy it without consuming the next target.
for(const [profile,world]of [['quick',a],['standard',full]]){
 const arena=world.maps.find(m=>m.id===M.arena),targets=stressArenaTargets(profile);
 assert.equal(stressRepeatBlocks().length,27);for(const p of stressRepeatBlocks())assert.equal(W.blockAt(arena,p.x,p.y,p.z),'stone');
 assert(targets.every(p=>Math.hypot(p.x-STRESS_REPEAT_TARGET.x,p.y-STRESS_REPEAT_TARGET.y)>8));
 assert.equal(targets.length,STRESS_PROFILES[profile].blastCount);
 for(const p of targets)assert.equal(W.blockAt(arena,p.x,p.y,p.z),'stone');
 const p=targets[0],point={x:p.x+.5,y:p.y+.5,z:p.z+.5};
 const launch=createThrowQueue(),item={...THROW_ITEMS.find(x=>x.preset==='meteor'),destroy:true,damageShape:'sphere',damageStrength:8,power:4,range:32,speed:40,impactDelay:0};
 assert(launch.launch(arena,true,{...point,z:point.z+6},point,item,W,0));
 const impacts=[];launch.advance(arena,true,1000,(point,item,level,target)=>impacts.push({point,item,level,target}),{world,deferTrails:true});
 assert.equal(impacts.length,1);assert(applyImpactBatch(arena,impacts,W).changed);assert.equal(W.blockAt(arena,p.x,p.y,p.z),null);
 assert.equal(W.blockAt(arena,targets[1].x,targets[1].y,targets[1].z),'stone');
}
let time=0,poses=[],shotTimes=[],removed=new Set(),targetList=stressArenaTargets('quick');
const key=p=>Math.floor(p.x)+','+Math.floor(p.y)+','+Math.floor(p.z);
const fake={now:()=>time,frame:async()=>{time+=100},pose:(p,target)=>poses.push([p,target]),block:p=>removed.has(key(p))?null:'stone',blast:p=>{shotTimes.push(time);removed.add(key(p));},waitFor:async fn=>assert(fn())};
await playStressPath(fake,4,1000,null,(i)=>poses.push(i));assert(time>=1000);
const run=await runStressExplosionSequence(fake,targetList,{intervalMs:1000});
assert.equal(run.shots.length,4);assert(run.shots.every(x=>x.destroyed));assert(shotTimes.slice(1).every((v,i)=>v-shotTimes[i]>=1000));assert(poses.length>4);
// Exercise the real world + projectile queue at an identical point:
 // repeated non-destructive shots preserve blocks, destructive ones must
 // really remove the same target after each repair.
const repeatWorld=createStressWorld('quick'),repeatArena=repeatWorld.maps.find(m=>m.id===M.arena),repeatQueue=createThrowQueue();
let repeatTime=0,visuals=0,shotPoints=[],repairs=0;
const real={
 now:()=>repeatTime,pose(){},block:p=>W.blockAt(repeatArena,p.x,p.y,p.z),ground:(x,y)=>W.groundAt(repeatArena,x,y),
 frame:async()=>{repeatTime+=50;const hits=[];const shown=repeatQueue.advance(repeatArena,true,repeatTime,(point,item,level,target)=>hits.push({point,item,level,target}),{world:repeatWorld,presentFreshLayers:true,deferTrails:true});visuals+=shown.filter(x=>Number.isFinite(x.firstVisualDueAt)).length;if(hits.length)applyImpactBatch(repeatArena,hits,W);},
 stats:()=>({impactVisualSubmissions:visuals}),
 blast:(p,power,preset,destroy)=>{shotPoints.push({...p});assert(repeatQueue.launch(repeatArena,true,{...p,z:p.z+6},p,{...THROW_ITEMS.find(x=>x.preset===preset),destroy,power,damageShape:'sphere',damageStrength:8,speed:40,impactDelay:0},W,repeatTime));},
 rebuildRepeat:points=>{repairs+=points.length;for(const p of points)assert(W.setBlock(repeatArena,p.x,p.y,p.z,'stone'));return points.length;},
 waitFor:async(fn,timeout)=>{const end=repeatTime+timeout;while(!fn()&&repeatTime<end)await real.frame();assert(fn());},
 waitEffects:async()=>real.waitFor(()=>repeatQueue.size===0,20000)
};
const vfx=await runStressRepeat(real,{count:4,intervalMs:700});assert.equal(vfx.count,4);assert(vfx.visualSubmissions>=4);assert(stressRepeatBlocks().every(p=>real.block(p)==='stone'));
const damage=await runStressRepeat(real,{count:3,intervalMs:1000,destructive:true});assert.equal(damage.count,3);assert.equal(damage.rebuilt,repairs);assert(repairs>0);assert.equal(real.block(STRESS_REPEAT_TARGET),null);
assert(shotPoints.every(p=>JSON.stringify(p)===JSON.stringify(shotPoints[0])));
assert.equal(stressVideo('standard').horizon,'64');assert.equal(stressVideo('quick').horizon,'16');
const s=createStressMemoryStorage({x:'1'}),t=createStressMemoryStorage();s.setItem('world','test');assert.equal(t.getItem('world'),null);s.removeItem('x');assert.equal(s.getItem('x'),null);
const sum=stressStageSummary([{interval:60,cpu:8,gpu:5,phases:{sol:6},counters:{a:3}},{interval:10,cpu:6,gpu:4,phases:{sol:2},counters:{a:5}}]);
assert.equal(sum.slow.over50,1);assert.equal(sum.phaseMaxMs.sol,6);assert.equal(sum.counterMax.a,5);
const controller=new AbortController(),events=[];let ticks=0;
await assert.rejects(runStressMacro({now:()=>ticks,mapId:()=>M.hub,waitReady:async()=>{},buildMode(){},pose(){},frame:async()=>{ticks++;controller.abort();}},{profile:'quick',signal:controller.signal,onStage:e=>events.push(e)}),/arrêté/);
assert.equal(events[0].state,'running');assert.equal(events[1].state,'stopped');assert.equal(ticks,1);
console.log('PASS: five deterministic stress maps, 48000 voxels, 180625 ground edits, portal geometry, actual arena impacts, paced camera and periodic shots, summary and cancellation.');
