import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {configureNewPortal,normalizePortalConfig,normalizePortalVideo,resolvePortalObservation,portalPassageAllowed,resolvePortalDestination,portalLanding,portalApproachPath,portalEntryNear,portalBodyContact,portalFrame,portalApertureRay,portalApproachVisible,walkThroughPortal,crossedPortal,portalPose,disconnectPortal,createPortalQualityController} from '../dist/portals.mjs';
import {publicGeometry} from '../dist/play-protocol.mjs';
import {planPortalContinuation,portalContinuationPath} from '../dist/movement-target.mjs';
import {createPortalFall,advancePortalFall} from '../dist/portal-fall.mjs';
const a=W.newMap('a','A',32,32),b=W.newMap('b','B',32,32),world={version:4,active:'a',maps:[a,b]};
W.prepareBlocks(a);W.prepareBlocks(b);
const source=configureNewPortal(W.newObject('portal',8,8,'source')),target=configureNewPortal(W.newObject('portal',20,20,'target')),actor=W.newObject('hero',8.7,7,'hero');
actor.voxelZ=0;a.objects.push(source,target,actor);
source.target=a.id;source.targetPortal=target.id;target.target=a.id;target.targetPortal=source.id;
assert.equal(resolvePortalDestination(world,a,source,W).linked,target);
assert.equal(resolvePortalDestination(world,a,source,W).target,a);
assert.equal(publicGeometry(a).objects.find(o=>o.id===source.id).targetPortal,target.id);
const before=portalPose(a,actor,W);
actor.y=8;assert.equal(crossedPortal(a,actor,before,W),source);
source.portalConfig.passCharacters=false;assert.equal(crossedPortal(a,actor,before,W),null);assert(portalLanding(world,a,actor,source,W).error);assert.equal(publicGeometry(a).objects.find(o=>o.id===source.id).portalConfig.passCharacters,false);source.portalConfig.passCharacters=true;
const state={portalCooldown:0,vy:-2,grounded:true};
assert(walkThroughPortal(a,actor,before,state,W));assert.equal(state.portalCooldown,.75);assert.equal(state.vy,0);assert(actor.x>18&&actor.y>18);
assert(!walkThroughPortal(a,actor,before,state,W));assert.equal(a.objects.filter(o=>o.id===actor.id).length,1);
target.secret=true;assert.equal(resolvePortalDestination(world,a,source,W,{publicOnly:true}),null);
assert.equal(publicGeometry(a).objects.find(o=>o.id===source.id).targetPortal,undefined);target.secret=false;
source.target=b.id;delete source.targetPortal;source.spawnX=10;source.spawnY=12;source.spawnZ=0;
W.setBlock(b,10,12,0,'stone');assert(portalLanding(world,a,actor,source,W).error);W.setBlock(b,10,12,0,null);
const result=W.transferActor(world,a,actor,source);assert(!result.error);assert.equal(world.active,'b');assert.equal(actor.x,10);assert.equal(actor.y,12);assert.equal(actor.voxelZ,0);assert(!a.objects.includes(actor));assert(b.objects.includes(actor));
assert.equal(publicGeometry(a).objects.find(o=>o.id===source.id).target,undefined);
source.target=a.id;source.targetPortal=target.id;
assert.equal(disconnectPortal(world,a.id,target.id),1);assert.equal(source.target,'');assert.equal(source.targetPortal,undefined);
assert.equal(normalizePortalConfig({shape:'bad',distortion:99}).distortion,1.5);
assert.equal(normalizePortalVideo(null).portalQuality,'high');
const video={portalQuality:'high',portalAdaptive:true,portalTargetFps:50},controller=createPortalQualityController();
let now=0,q=controller.select(video,now);
for(let i=0;i<32;i++)q=controller.select(video,now+=50,45);assert(q==='low'||q==='balanced'||q==='minimal');
for(let i=0;i<1500;i++)q=controller.select(video,now+=10,7);assert.equal(q,'high');
for(let i=0;i<100;i++)q=controller.select({...video,portalAdaptive:false,portalQuality:'ultra'},now+=70,65);assert.equal(q,'ultra');
console.log('PASS: portal link, crossing, cooldown, blocked exact destination, cross-map transfer, guest filtering and adaptive quality.');

source.portalConfig={...source.portalConfig,viewMode:'observe',followActorId:actor.id,followActorMap:b.id,followCutaway:false};
assert.equal(resolvePortalObservation(world,a,source,W).target,b);
assert.equal(resolvePortalDestination(world,a,source,W),null);
for(const kind of ['character','projectile','spell'])assert(!portalPassageAllowed(source,kind));
assert(portalLanding(world,a,actor,source,W).error);
assert.equal(normalizePortalConfig({}).viewMode,'spatial');

// A click routes to a walkable aperture cell, even when the geometric
// center is occupied, and never authorizes a remote teleport by itself.
{
 const m=W.newMap('route-source','Source',32,32),n=W.newMap('route-dest','Destination',32,32),w={maps:[m,n],active:m.id};W.prepareBlocks(m);W.prepareBlocks(n);
 const gate=configureNewPortal(W.newObject('portal',8,8,'route-gate')),hero=W.newObject('hero',4,5,'route-hero');
 hero.voxelZ=0;gate.portalConfig.shape='gate';gate.target=n.id;gate.spawnX=20;gate.spawnY=20;gate.spawnZ=0;m.objects.push(gate,hero);
 const plan=portalApproachPath(w,m,hero,gate,W,{publicOnly:true});assert(!plan.error,plan.error);assert(plan.path.length>1);assert(!portalEntryNear(m,hero,gate,W,{publicOnly:true}));
 const end=plan.path.at(-1),arrived={...hero,x:end.x,y:end.y,voxelZ:end.z??0};assert(portalEntryNear(m,arrived,gate,W,{publicOnly:true}));assert.equal(w.active,m.id);assert.equal(hero.x,4);
 Object.assign(hero,arrived);const immediate=portalApproachPath(w,m,hero,gate,W,{publicOnly:true});assert.equal(immediate.path.length,1);
 gate.portalConfig.passCharacters=false;assert(portalApproachPath(w,m,hero,gate,W,{publicOnly:true}).error);
 gate.portalConfig.passCharacters=true;gate.portalConfig.liveView=false;assert.equal(portalApproachPath(w,m,hero,gate,W,{publicOnly:true}).path.length,1);
 gate.portalConfig.viewMode='observe';assert(portalApproachPath(w,m,hero,gate,W,{publicOnly:true}).error);
 gate.portalConfig.viewMode='spatial';W.setBlock(n,20,20,0,'stone');assert(portalApproachPath(w,m,hero,gate,W,{publicOnly:true}).error);W.setBlock(n,20,20,0,null);
 assert(!W.transferActor(w,m,hero,gate,{publicOnly:true}).error);assert.equal(w.active,n.id);assert.equal(hero.x,20);
}
console.log('PASS: pathfinding approach, near-threshold traversal, teleport-only mode and arrival/access validation.');

// A visible target adds a second leg, while a void or hidden view
// leaves the first leg intact. Both sides use their own height.
{
 const s=W.newMap('continuation-source','Source',32,32),d=W.newMap('continuation-dest','Destination',32,32),w={maps:[s,d]};
 W.prepareBlocks(s);W.prepareBlocks(d);
 const gate=configureNewPortal(W.newObject('portal',8,8,'continue-gate')),hero=W.newObject('hero',4,5,'continue-hero');
 hero.voxelZ=0;gate.target=d.id;gate.spawnX=10;gate.spawnY=10;gate.spawnZ=0;s.objects.push(hero,gate);
 const aim={source:s,map:d,portalId:gate.id,throughPortal:true,point:{x:13.5,y:12.5,z:0,ground:true}};
 const planned=planPortalContinuation(w,s,hero,gate,aim);assert(planned);assert.equal(planned.points[0].x,10.5);assert.equal(planned.points.at(-1).x,13.5);assert.equal(hero.x,4);
 assert.equal(planPortalContinuation(w,s,hero,gate,{...aim,point:{x:-1,y:-1}}),null);
 assert.equal(planPortalContinuation(w,s,hero,gate,{...aim,point:{...aim.point,z:8,ground:false,normal:{z:0}}}),null);
 gate.portalConfig.liveView=false;assert.equal(planPortalContinuation(w,s,hero,gate,aim),null);assert(!portalApproachPath(w,s,hero,gate,W).error);
 gate.portalConfig.liveView=true;gate.spawnZ=5;assert.equal(planPortalContinuation(w,s,hero,gate,aim),null,'no path from an unsupported arrival');assert(!portalLanding(w,s,hero,gate,W).error,'air arrival remains traversable');
 gate.spawnZ=0;d.fog.push(W.cellKey(13,12));assert.equal(planPortalContinuation(w,s,hero,gate,aim),null);
}

// Horizontal portals preserve their configured altitude. A standing
// character can enter a plane intersecting its body, but not a ceiling
// far above its head or the empty corners of a round opening.
{
 const m=W.newMap('horizontal-source','Source',32,32),n=W.newMap('horizontal-dest','Destination',32,32),w={maps:[m,n]};
 W.prepareBlocks(m);W.prepareBlocks(n);
 const gate=configureNewPortal(W.newObject('portal',8,8,'horizontal-gate')),hero=W.newObject('hero',4,8,'horizontal-hero');
 hero.voxelZ=0;hero.bodyHeight=1.8;gate.portalConfig.pitch=Math.PI/2;gate.target=n.id;gate.spawnX=18;gate.spawnY=18;gate.spawnZ=0;m.objects.push(gate,hero);
 const plan=portalApproachPath(w,m,hero,gate,W,{publicOnly:true});assert(!plan.error,plan.error);
 const end=plan.path.at(-1),at={...hero,x:end.x,y:end.y,voxelZ:end.z??0};
 assert(portalBodyContact(m,at,gate,W));assert(portalEntryNear(m,at,gate,W,{publicOnly:true}));
 assert.equal(hero.x,4);const original=portalFrame(m,gate,W);
 gate.baseZ=8;assert(!portalBodyContact(m,at,gate,W));assert(!portalEntryNear(m,at,gate,W,{publicOnly:true}));assert(portalApproachPath(w,m,hero,gate,W).error);
 gate.baseZ=0;assert.equal(portalFrame(m,gate,W).y,original.y);
 const corner={...at,x:W.center(gate).x+gate.w*.48-.5,y:W.center(gate).y+gate.height*.48-.5};
 assert(!portalBodyContact(m,corner,gate,W));
 gate.portalConfig.liveView=false;assert(!portalApproachPath(w,m,hero,gate,W).error);
}
console.log('PASS: horizontal aperture uses the character body and actual height, including teleport-only mode.');

// Full tactical crossing: a deliberately unsupported destination is
// traversable, no side-cell search or ground snap, then gravity works in
// combat and on a large occupied token. A solid arrival remains denied.
{
 const s=W.newMap('fall-source','Source',32,32),d=W.newMap('fall-target','Target',32,32),world={maps:[s,d],active:s.id};W.prepareBlocks(s);W.prepareBlocks(d);
 const gate=configureNewPortal(W.newObject('portal',8,8,'fall-gate')),hero=W.newObject('hero',4,7,'fall-hero');
 hero.voxelZ=0;hero.occupancy=[1];hero.bodyHeight=1.8;gate.target=d.id;gate.spawnX=18;gate.spawnY=18;gate.spawnZ=12;gate.portalConfig.liveView=false;s.objects.push(hero,gate);d.combat={active:true};
 assert(!W.cellFree(d,18,18,{...hero,voxelZ:12}),'ordinary path requires support');assert(W.actorSpaceFree(d,18,18,{...hero,voxelZ:12}),'air volume is free');
 const plan=portalApproachPath(world,s,hero,gate,W,{publicOnly:true});assert(!plan.error,plan.error);
 const end=plan.path.at(-1);Object.assign(hero,{x:end.x,y:end.y,voxelZ:end.z??0});assert(portalEntryNear(s,hero,gate,W,{publicOnly:true}));
 const result=W.transferActor(world,s,hero,gate,{publicOnly:true});assert(!result.error,result.error);assert(result.airborne);assert.equal(hero.voxelZ,12);assert.equal(hero.x,18);assert.equal(world.active,d.id);
 hero.portalFalling=true;assert.equal(W.repairEmbeddedActors(world),0,'loading a saved falling pose must not snap it to the ground');delete hero.portalFalling;
 W.setBlock(d,18,18,3,'stone');
 const motion=createPortalFall();let prev=hero.voxelZ;
 for(let i=0;i<360&&!motion.done;i++){advancePortalFall(d,hero,motion,1/60);assert(hero.voxelZ<=prev+1e-6);assert(hero.voxelZ>=4-.002);prev=hero.voxelZ;}
 assert(motion.done);assert(Math.abs(hero.voxelZ-4)<.002);assert.equal(hero.x,18);assert.equal(hero.y,18);assert.equal(motion.vy,0);
 gate.spawnZ=3;assert(portalLanding(world,s,hero,gate,W).error,'a solid is still an invalid exit');
}
{
 const m=W.newMap('pick','Pick',32,32);W.prepareBlocks(m);
 const gate=configureNewPortal(W.newObject('portal',8,8,'pick-gate')),hero=W.newObject('hero',5,5,'pick-hero');m.objects.push(gate,hero);
 gate.portalConfig.pitch=Math.PI/2;const f=portalFrame(m,gate,W);
 assert(portalApertureRay(m,gate,{x:f.x,y:f.y+5,z:f.z},{x:0,y:-1,z:0},10,W));
 assert.equal(portalApertureRay(m,gate,{x:f.x+gate.w,y:f.y+5,z:f.z},{x:0,y:-1,z:0},10,W),null);
 assert(portalApproachVisible(m,hero,gate,W,(_m,_a,p)=>p.x!==f.x||p.y!==f.z),'a blocked center must not hide an accessible aperture edge');
}
console.log('PASS: unsupported tactical exit and collision-tested gravity, inclined aperture picking and partial visibility.');
