import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as C from '../dist/construction.mjs';
import {inventoryFamilyFor} from '../dist/canvas-hud.mjs';
import {configureNewPortal,normalizePortalConfig,linkedSphereSource,resolvePortalDestination,resolvePortalObservation,flyPortalCrossing,portalSegmentCrossing,portalPassageAllowed,portalApertureRay,walkThroughPortal,linkedSphereLanding,portalLanding,crossedPortal,portalHandoffWait} from '../dist/portals.mjs';
import {createPortalPlayerViews} from '../dist/portal-player-view.mjs';
import {publicGeometry} from '../dist/play-protocol.mjs';
const a=W.newMap('a','A',64,64),b=W.newMap('b','B',64,64),world={maps:[a,b]};
W.prepareBlocks(a);W.prepareBlocks(b);
const item=C.PORTAL_ITEMS.find(i=>i.sphereRadius);
assert(item);assert.equal(C.itemName(item,world),'Portail sphérique');
assert.equal(inventoryFamilyFor('movement')[0],'game');
const [p]=C.placement(item,{x:20.5,y:20.5,z:0},world,()=> 'p');
assert.equal(p.portalConfig.sphereRadius,5);assert(!p.portalConfig.riftUntil);assert(!p.blocking);
assert.equal(C.placementError(a,[p]),'');
const make=(id,x)=>{const o=configureNewPortal(W.newObject('portal',x,20,id),item);o.height=1.8;o.baseZ=0;return o;};
p.height=1.8;const q=make('q',40);a.objects.push(p,q);
p.target=a.id;p.targetPortal=q.id;q.target=a.id;q.targetPortal=p.id;
const center=linkedSphereSource(a,p,W).center,remote=linkedSphereSource(a,q,W).center;
assert.equal(center.y,.9);assert.equal(resolvePortalDestination(world,a,p,W).sphere.destination.x,remote.x);
assert.equal(normalizePortalConfig(JSON.parse(JSON.stringify(p.portalConfig))).sphereRadius,5);
assert(!portalPassageAllowed(p,'projectile'));assert(!portalPassageAllowed(p,'spell'));
for(const kind of ['projectile','spell']){const field=kind==='projectile'?'passProjectiles':'passOffensiveSpells';p.portalConfig[field]=true;assert(portalPassageAllowed(p,kind));p.portalConfig=normalizePortalConfig(JSON.parse(JSON.stringify(p.portalConfig)));assert(portalPassageAllowed(p,kind));p.portalConfig[field]=false;}
for(const axis of ['x','y','z'])for(const sign of [-1,1]){
 const from={...center,[axis]:center[axis]+sign*6},to={...center,[axis]:center[axis]+sign*4};
 const hit=flyPortalCrossing(world,a,from,to,.7,W);
 assert(hit?.spherical);assert.equal(hit.linked,q);assert(Math.abs(hit.position[axis]-(remote[axis]+sign*4))<1e-8);
 assert.equal(hit.rotation,0);assert(!portalSegmentCrossing(world,a,from,to,W),'plane transit must not activate sphere');
 const reverse=flyPortalCrossing(world,a,{...remote,[axis]:remote[axis]+sign*4},{...remote,[axis]:remote[axis]+sign*6},.7,W);
 assert(reverse?.spherical);assert.equal(reverse.linked,p);
}
assert.equal(normalizePortalConfig({sphereRadius:5}).sphereCrossingMode,'both');
assert.equal(normalizePortalConfig({sphereRadius:5,sphereCrossingMode:'invalid'}).sphereCrossingMode,'both');
for(const mode of ['both','exit','enter']){
 p.portalConfig.sphereCrossingMode=mode;
 for(const axis of ['x','y','z'])for(const sign of [-1,1]){
  const outer={...center,[axis]:center[axis]+sign*6},inner={...center,[axis]:center[axis]+sign*4};
  assert.equal(!!flyPortalCrossing(world,a,outer,inner,0,W),mode!=='exit');
  assert.equal(!!flyPortalCrossing(world,a,inner,outer,0,W),mode!=='enter');
 }
 assert(portalApertureRay(a,p,{...center,x:center.x-7},{x:1,y:0,z:0},10,W),'optical selection is independent of transit direction');
}
p.portalConfig.sphereCrossingMode='both';
const exact=flyPortalCrossing(world,a,{...center,x:center.x-6},{...center,x:center.x-5},0,W);assert(exact.position.x>remote.x-5);assert(!flyPortalCrossing(world,a,exact.position,{...exact.position,x:exact.position.x+.1},0,W),'continuing across exact seam must not trigger return');
assert(portalApertureRay(a,p,{...center,x:center.x-7},{x:1,y:0,z:0},10,W));
const actor=W.newObject('hero',center.x-5-.5+.1,20,'hero');actor.voxelZ=0;a.objects.push(actor);
const before={x:center.x-5-.1,y:center.z,z:.9},state={portalCooldown:0,vy:0,grounded:true};
assert(walkThroughPortal(a,actor,before,state,W));assert(Math.abs(actor.x-(remote.x-5-.5+.1))<1e-8);assert.equal(state.portalCooldown,.75);
assert(!walkThroughPortal(a,actor,before,state,W));
actor.x=center.x-6-.5;actor.y=20;actor.voxelZ=0;
const views=createPortalPlayerViews();
assert(views.collect(world,a,actor).get(p.id));
p.portalConfig.viewAccess='mj';assert(!views.collect(world,a,actor).get(p.id));p.portalConfig.viewAccess='all';
assert(publicGeometry(a).objects.find(o=>o.id===p.id)?.targetPortal===q.id);
q.secret=true;assert(!resolvePortalDestination(world,a,p,W,{publicOnly:true}));assert(!views.collect(world,a,actor).get(p.id));q.secret=false;
q.portalConfig.sphereRadius=4;assert.equal(resolvePortalDestination(world,a,p,W),null);q.portalConfig.sphereRadius=5;
q.x+=2;assert.equal(resolvePortalDestination(world,a,p,W).sphere.destination.x,remote.x+2);
a.objects=a.objects.filter(o=>o!==q);b.objects.push(q);p.target=b.id;q.target=a.id;
const cross=flyPortalCrossing(world,a,{...center,x:center.x-6},{...center,x:center.x-4},0,W);
assert.equal(cross.target,b);assert.equal(cross.linked,q);
const wait=portalHandoffWait(null,a,cross,0,{warming:true});assert(!wait.expired);assert(portalHandoffWait(wait,a,cross,2001,{warming:true}).expired);
assert(!publicGeometry(a).objects.find(o=>o.id===p.id).target,'cross-map private link is not exposed');
assert(views.collect(world,a,actor).get(p.id));
actor.x=center.x-5-.5+.1;actor.y=20;actor.voxelZ=0;
assert.equal(crossedPortal(a,actor,before,W,{otherMap:true}),p);
assert(portalLanding(world,a,actor,p,W,{publicOnly:true}).error,'a click is not a swept crossing');
const landing=linkedSphereLanding(world,a,actor,p,W,{publicOnly:true,fromPose:before});assert(!landing.error,landing.error);assert.equal(landing.target,b);
const occupied=W.newObject('hero',landing.landing.x,landing.landing.y,'blocked-exit');occupied.voxelZ=landing.landing.z;b.objects.push(occupied);
assert(linkedSphereLanding(world,a,actor,p,W,{publicOnly:true,fromPose:before}).error,'occupied exit must be refused');b.objects=b.objects.filter(o=>o!==occupied);
p.portalConfig.passCharacters=false;assert(linkedSphereLanding(world,a,actor,p,W,{publicOnly:true,fromPose:before}).error);p.portalConfig.passCharacters=true;
const transfer=W.transferActor(world,a,actor,p,{publicOnly:true,fromPose:before});assert(!transfer.error,transfer.error);assert.equal(world.active,b.id);assert(!a.objects.includes(actor));assert(b.objects.includes(actor));assert.equal(actor.x,landing.landing.x);
b.fog.push(W.cellKey(W.center(q).x,W.center(q).y));assert(!resolvePortalDestination(world,a,p,W,{publicOnly:true}));
console.log('PASS: sphere inventory, six-axis swept links, local walking, independent permissions, filtered cross-map views, broken links and moving endpoints.');

// Fixed coordinates use a virtual sphere of the source radius. No linked
// object is necessary, and an invalid linked id must not silently fall back.
const coordinate=configureNewPortal(W.newObject('portal',12,12,'coord'),{sphereRadius:5});
coordinate.baseZ=0;coordinate.target=a.id;coordinate.spawnX=50;coordinate.spawnY=45;coordinate.spawnZ=10;a.objects.push(coordinate);
const src=linkedSphereSource(a,coordinate,W),dst=resolvePortalDestination(world,a,coordinate,W);
assert.deepEqual(dst.sphere.destination,{x:50.5,y:10,z:45.5});assert.equal(dst.sphere.radius,5);assert.equal(dst.linked,null);
const outer={...src.center,x:src.center.x-6},inner={...src.center,x:src.center.x-4};
const transit=flyPortalCrossing(world,a,outer,inner,0,W);assert(transit?.spherical);assert.deepEqual(transit.position,{x:46.5,y:10,z:45.5});
delete coordinate.spawnZ;assert.equal(resolvePortalDestination(world,a,coordinate,W).sphere.destination.y,W.blockHeight(a,50,45)+5);
coordinate.spawnZ=10;coordinate.target=b.id;assert.equal(resolvePortalDestination(world,a,coordinate,W).target,b);
b.fog.push(W.cellKey(50,45));assert.equal(resolvePortalDestination(world,a,coordinate,W,{publicOnly:true}),null);b.fog.pop();
coordinate.target=a.id;coordinate.targetPortal='missing';assert.equal(resolvePortalDestination(world,a,coordinate,W),null);delete coordinate.targetPortal;
coordinate.spawnX=-1;assert.equal(resolvePortalDestination(world,a,coordinate,W),null);coordinate.spawnX=50;
coordinate.spawnZ=10000;assert.equal(resolvePortalDestination(world,a,coordinate,W),null);
console.log('PASS: spherical coordinate destination, altitude, translation, cross-map and invalid destinations.');

coordinate.spawnZ=10;coordinate.spawnFacing=Math.PI/2;
const turned=flyPortalCrossing(world,a,outer,inner,0,W);
assert(turned?.spherical);assert(Math.abs(turned.position.x-50.5)<1e-8);assert(Math.abs(turned.position.z-41.5)<1e-8);
assert(Math.abs(turned.angle-3*Math.PI/2)<1e-8);
coordinate.portalConfig.exitPitch=Math.PI/2;coordinate.spawnFacing=0;
const vertical=flyPortalCrossing(world,a,{...src.center,z:src.center.z-6},{...src.center,z:src.center.z-4},0,W);
assert(vertical?.spherical);assert(Math.abs(vertical.position.y-14)<1e-8);
coordinate.portalConfig.exitPitch=0;coordinate.facing=0;coordinate.target=b.id;delete coordinate.spawnZ;
const walker=W.newObject('hero',src.center.x-Math.sqrt(25-(src.center.y-.9)**2)+.1-.5,src.center.z-.5,'coordinate-walker');walker.voxelZ=0;a.objects.push(walker);
const approach={x:src.center.x-Math.sqrt(25-(src.center.y-.9)**2)-.1,y:src.center.z,z:.9};
const autoResult=W.transferActor(world,a,walker,coordinate,{fromPose:approach,publicOnly:true});
assert(!autoResult.error,autoResult.error);assert(b.objects.includes(walker));assert(!a.objects.includes(walker));
console.log('PASS: sphere yaw, pitch and actual world transfer with automatic terrain altitude.');

 // An observation sphere follows its subject even across charts, while
 // remaining an optical window rather than a character or projectile gate.
 const watchMap=W.newMap('watch','Observation',128,128),nextMap=W.newMap('next','Next',128,128),watchWorld={maps:[watchMap,nextMap]};
 W.prepareBlocks(watchMap);W.prepareBlocks(nextMap);
 const watch=configureNewPortal(W.newObject('portal',16,16,'watch-sphere'),{sphereRadius:5});watch.baseZ=0;
 const spectator=W.newObject('hero',16,16,'spectator'),subject=W.newObject('npc',24,24,'subject');
 watchMap.objects.push(watch,spectator,subject);
 Object.assign(watch.portalConfig,{viewMode:'observe',followActorId:subject.id,followActorMap:watchMap.id,followCutaway:true,viewAccess:'all',passCharacters:true,passProjectiles:true,passOffensiveSpells:true});
 watch.portalConfig=normalizePortalConfig(JSON.parse(JSON.stringify(watch.portalConfig)));
 const observed=()=>resolvePortalObservation(watchWorld,watchMap,watch,W,{publicOnly:true});
 const observationViews=createPortalPlayerViews(),granted=()=>observationViews.collect(watchWorld,watchMap,spectator,{now:0}).get(watch.id);
 assert.equal(observed().actor,subject);assert.equal(observed().frame.observation.cutaway,true);
 assert.equal(resolvePortalDestination(watchWorld,watchMap,watch,W),null);
 for(const kind of ['character','projectile','spell'])assert(!portalPassageAllowed(watch,kind));
 const grant=granted();assert(grant);assert(grant.map.portalSphereViewDistance>=64);assert(grant.actors.some(o=>o.id===subject.id));
 subject.x+=2;subject.facing=Math.PI/2;assert.equal(observed().frame.x,W.center(subject).x);
 assert.equal(granted().frame.heading,Math.PI/2);assert.equal(granted().map,grant.map);
 watchMap.objects=watchMap.objects.filter(o=>o!==subject);nextMap.objects.push(subject);
 assert.equal(observed().target,nextMap);assert.notEqual(granted().map,grant.map);
 subject.secret=true;assert.equal(observed(),null);assert(!granted());subject.secret=false;
 watch.portalConfig.viewAccess='mj';assert(!granted());assert(resolvePortalObservation(watchWorld,watchMap,watch,W));
 console.log('PASS: sphere observation follows the authorized character across charts without passage rights.');
