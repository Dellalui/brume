import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {createStressWorld,stressManifest,STRESS_MAPS as M,STRESS_MARKER,STRESS_DAM,STRESS_PROJECTILE_TARGET,stressVideo,createStressMemoryStorage,stressArenaTargets,STRESS_PROFILES,STRESS_REPEAT_TARGET,stressRepeatBlocks,STRESS_GENERATED_MAPS} from '../dist/stress-world.mjs';
import {portalFrame,portalBasis,flyPortalCrossing,resolvePortalDestination} from '../dist/portals.mjs';
import {portalCameraPathClear,clipPortalCameraPath} from '../dist/navigation.mjs';
import {stressStageSummary,runStressMacro,playStressPath,runStressExplosionSequence,runStressRepeat,runStressCatalog,STRESS_CATALOG,STRESS_RIFT_MODES} from '../dist/stress-macro.mjs';
import {createThrowQueue,applyImpactBatch,THROW_ITEMS,throwConfig} from '../dist/throw-effects.mjs';
import {stressGeneratedPlan,stressRoutePoints,runGeneratedFlight,runGeneratedJumps,settleGenerated,findStressConstructionSite} from '../dist/stress-generated.mjs';
import {sampleGeneratedTerrain} from '../dist/terrain-generator.mjs';
const a=createStressWorld('quick'),b=createStressWorld('quick');assert.deepEqual(a,b,'every run starts from the same world');
assert.equal(a.maps.length,7);assert.equal(a.active,M.hub);assert.equal(stressManifest(a).maps.find(m=>m.id===M.quarry).voxels,4608);
const full=createStressWorld('standard'),manifest=stressManifest(full);assert.equal(manifest.maps.find(m=>m.id===M.quarry).voxels,48000);assert.equal(manifest.maps.find(m=>m.id===M.forest).groundColumns,180625);
for(const world of [a,full])for(const map of world.maps)for(const o of map.objects.filter(o=>o.type==='portal')){
 const dest=resolvePortalDestination(world,map,o,W);assert(dest?.linked);assert.equal(dest.linked.target,map.id);assert.equal(dest.linked.targetPortal,o.id);
 const f=portalFrame(map,o,W),back=portalBasis(f).back,at=d=>({x:f.x+back.x*d,y:f.y+back.y*d,z:f.z+back.z*d});
 const crossing=flyPortalCrossing(world,map,at(.5),at(-.5),-Math.PI/4,W);
 assert(crossing,'crossable fixture '+o.id);assert.equal(crossing.target,dest.target);assert(portalCameraPathClear(map,at(.5),crossing.hit),'clear entrance '+o.id);assert(clipPortalCameraPath(crossing.target,crossing.entry,crossing.position),'clear exit '+o.id);
}
for(const world of [a,full])for(const id of STRESS_GENERATED_MAPS){
 const map=world.maps.find(m=>m.id===id),plan=stressGeneratedPlan(map,world.stressProfile),points=stressRoutePoints(plan.route);
 assert.equal(map.terrainGenerator.version,5);assert.equal(Object.keys(map.ground).length,0);assert.equal(Object.keys(map.blocks).length,0);assert.deepEqual(plan,stressGeneratedPlan(map,world.stressProfile));
 assert(plan.start.water===null&&plan.farDry.water===null);assert(Math.hypot(plan.farDry.x-plan.start.x,plan.farDry.y-plan.start.y)>=4096);assert(Math.hypot(plan.farOther.x-plan.farDry.x,plan.farOther.y-plan.farDry.y)>=4096);
 if(id===M.atlas)assert(sampleGeneratedTerrain(map.terrainGenerator,plan.farOther.x,plan.farOther.y).water!==null);
 assert(points.slice(1).every((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y)<=8));assert.deepEqual(points.at(-1),plan.route.at(-1));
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
// Validate pacing, real requested/observed chunk counts and remote jumps.
let flightClock=0,eye=null;
const flightApi={now:()=>flightClock,frame:async()=>{flightClock+=10;},pose:p=>{eye=p;},ground:()=>12,sampleTerrain:()=>({water:null,biome:'plains'}),streamProbe:p=>({cameraChunk:Math.floor(eye.x/16)+','+Math.floor(eye.z/16),centerPublished:true,nearReady:true,pendingChunks:0}),waitFor:async fn=>assert(fn())};
const flight=await runGeneratedFlight(flightApi,[{x:0,y:0},{x:128,y:0},{x:128,y:64}],{speed:128});
assert.equal(flight.distanceCells,192);assert(flight.durationMs>=1500);assert(flight.actualSpeed<=128);assert(flight.requestedChunks>=13);assert.equal(flight.renderedCameraChunks,flight.requestedChunks);
const jump=await runGeneratedJumps(flightApi,{x:128,y:64},[{x:8192,y:8192},{x:0,y:0}],{dwellMs:100});assert(jump.totalDistanceCells>20000);assert.equal(jump.jumps.length,2);assert((await settleGenerated(flightApi,{x:0,y:0})).nearReady);
assert.equal(stressVideo('standard').horizon,'64');assert.equal(stressVideo('quick').horizon,'16');
const s=createStressMemoryStorage({x:'1'}),t=createStressMemoryStorage();s.setItem('world','test');assert.equal(t.getItem('world'),null);s.removeItem('x');assert.equal(s.getItem('x'),null);
const sum=stressStageSummary([{interval:60,cpu:8,gpu:5,phases:{sol:6},counters:{a:3}},{interval:10,cpu:6,gpu:4,phases:{sol:2},counters:{a:5}}]);
assert.equal(sum.slow.over50,1);assert.equal(sum.phaseMaxMs.sol,6);assert.equal(sum.counterMax.a,5);
const controller=new AbortController(),events=[];let ticks=0;
await assert.rejects(runStressMacro({now:()=>ticks,mapId:()=>M.hub,waitReady:async()=>{},buildMode(){},pose(){},frame:async()=>{ticks++;controller.abort();}},{profile:'quick',signal:controller.signal,onStage:e=>events.push(e)}),/arrêté/);
assert.equal(events[0].state,'running');assert.equal(events[1].state,'stopped');assert.equal(ticks,1);
console.log('PASS: seven deterministic stress maps and long procedural routes, 48000 voxels, 180625 ground edits, portal geometry, actual arena impacts, paced camera and periodic shots, summary and cancellation.');

// Organic by default, historical fixture still reproducible without touching campaigns.
const oldForest=createStressWorld('quick',{trees:'blocks'});
assert.equal(a.stressFixture,'brume-stress-5');assert.equal(oldForest.stressFixture,'brume-stress-4');
for(const id of [M.forest,M.naturalForest]){const modern=a.maps.find(m=>m.id===id),old=oldForest.maps.find(m=>m.id===id);assert.equal(modern.terrainGenerator.treeMode,'organic');assert.equal(old.terrainGenerator.treeMode,'blocks');assert.equal(modern.terrainGenerator.seed,old.terrainGenerator.seed);assert.deepEqual(modern.ground,old.ground);}
const probe={ground:()=>5,sampleTerrain:(x,y)=>({water:x===9?1:null}),block:p=>p.x===10&&p.y===10?'wood':null,placementError:p=>p.x===11?'tree collision':''};
const chosen=findStressConstructionSite(probe,{x:10,y:10},'stone',{excavate:true});assert.deepEqual(chosen.target,{x:10,y:9,z:5});assert.equal(findStressConstructionSite(probe,{x:10,y:10},'glass').target.z,6);
assert.throws(()=>findStressConstructionSite({...probe,block:()=> 'wood'},{x:10,y:10},'stone',{radius:2}),/Aucun emplacement/);

 // Run the same real ray queue and fixture used by the browser catalog, with deterministic time.
const catalogWorld=createStressWorld('quick'),catalogArena=catalogWorld.maps.find(m=>m.id===M.arena);
const {makeRiftPortal,expireRiftPortals}=await import('../dist/rift-portals.mjs');
assert.deepEqual(STRESS_CATALOG,THROW_ITEMS.filter(i=>!throwConfig(i).portalTransfer).map(i=>i.preset));
assert.equal(STRESS_CATALOG.length,25);assert.equal(new Set(STRESS_CATALOG).size,25);
assert.equal(STRESS_RIFT_MODES.length,5);
const catalogResult=await runStressCatalog({async fireCatalog(preset){
 const item=THROW_ITEMS.find(i=>i.preset===preset),queue=createThrowQueue('catalog-test'),events=[];let impacts=0,visuals=0;
 const revision=catalogArena.blockRevision;
 assert(queue.fire(catalogArena,true,{x:32.5,y:72.5,z:8},{x:0,y:0,z:-1},{...item,destroy:false,debrisEnabled:false},W,0));
 for(let now=0;queue.size&&now<=20000;now+=50){
  for(const event of queue.advance(catalogArena,true,now,(point,config,level,map)=>{impacts++;assert.equal(map,catalogArena);assert.equal(config.destroy,false);events.push({point,item:config,level,target:map});},{world:catalogWorld,presentFreshLayers:true}))if(Number.isFinite(event.firstVisualDueAt))visuals++;
 }
 assert.equal(queue.size,0,preset+' did not finish');assert.equal(impacts,1,preset+' impact count');assert(visuals>0,preset+' no visual event');
 assert.equal(catalogArena.blockRevision,revision);
 return {preset,visualSubmissions:visuals};
}},STRESS_CATALOG);
assert.equal(catalogResult.shots.length,25);
await assert.rejects(runStressCatalog({fireCatalog:async()=>({preset:'wrong',visualSubmissions:0})},['blast']),/non confirmée/);
const riftItem=THROW_ITEMS.find(i=>i.preset==='rift-transfer'),cam={...catalogArena.camera,mode:'fly',angle:-Math.PI*1.25,tilt:2/Math.hypot(8,2),fly:{x:32.5,y:2,z:68.5}};
const wall=Date.now();
for(const kind of STRESS_RIFT_MODES){
 const target=kind==='linked'||kind==='map'?M.hub:M.arena,options={...riftItem,riftTargetMode:kind,riftShared:true,riftDuration:45,riftTargetMap:target,riftTargetPortal:'hub-arena',riftTargetX:33,riftTargetY:69,riftTargetZ:0};
 let point=null,direction=null;
 if(kind==='impact'){
  const queue=createThrowQueue('rift-test');assert(queue.fire(catalogArena,true,{x:32.5,y:68.5,z:2},{x:0,y:8,z:-2},{...options,transferId:1},W,0));
  for(let now=0;queue.size&&now<=2000;now+=20)queue.advance(catalogArena,true,now,(p,c)=>{point=p;direction=c.transferDirection;assert(c.portalTransfer);assert.equal(c.transferId,1);},{world:catalogWorld});
  assert(point&&direction,'real rift ray hit');
 }
 const {portal,error}=makeRiftPortal(catalogWorld,catalogArena,cam,point,direction,options,'stress-rift-'+kind,wall,W,portalCameraPathClear);
 assert(portal,error||kind);catalogArena.objects.push(portal);
 if(kind==='none')assert(!resolvePortalDestination(catalogWorld,catalogArena,portal,W));
 else{
  const dest=resolvePortalDestination(catalogWorld,catalogArena,portal,W);assert.equal(dest?.target.id,target);
  const f=portalFrame(catalogArena,portal,W),back=portalBasis(f).back,at=d=>({x:f.x+back.x*d,y:f.y+back.y*d,z:f.z+back.z*d});
  const crossing=flyPortalCrossing(catalogWorld,catalogArena,at(.5),at(-.5),cam.angle,W);assert(crossing,kind+' traversal');assert.equal(crossing.target.id,target);
  assert(portalCameraPathClear(catalogArena,at(.5),crossing.hit),kind+' entrance');assert(clipPortalCameraPath(crossing.target,crossing.entry,crossing.position),kind+' exit');
 }
 assert.deepEqual(expireRiftPortals(catalogWorld,wall+45000),[catalogArena]);assert(!catalogArena.objects.some(o=>o.id===portal.id));
}
console.log('PASS: full catalog ray impacts and five temporary rift modes on the real fixture.');
