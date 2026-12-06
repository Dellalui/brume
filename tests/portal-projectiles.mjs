import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import {configureNewPortal,portalFrame,normalizePortalConfig,portalPassageAllowed} from '../dist/portals.mjs';
import {createThrowQueue} from '../dist/throw-effects.mjs';
const m=W.newMap('portal-shot','Source',64,64),other=W.newMap('other','Destination',64,64);
W.prepareBlocks(m);W.prepareBlocks(other);m.objects=[];other.objects=[];
const a=configureNewPortal(W.newObject('portal',8,8,'a')),b=configureNewPortal(W.newObject('portal',24,24,'b'));
a.facing=Math.PI/2;b.facing=0;m.objects.push(a,b);a.target=m.id;a.targetPortal=b.id;b.target=m.id;b.targetPortal=a.id;
const source=portalFrame(m,a,W),dest=portalFrame(m,b,W),from={x:source.x-4,y:source.z,z:source.y},dir={x:1,y:0,z:0};
const cfg={speed:100,range:15,impactDelay:0,trailLength:8,destroy:false},universe={maps:[m,other]},q=createThrowQueue();
const hits=[],record=(point,item,level,target)=>hits.push({point,item,level,target});
const wallX=Math.floor(dest.x),wallY=Math.floor(dest.z+3),wallZ=Math.floor(dest.y);
W.setBlock(m,wallX,wallY,wallZ,'stone');
assert(q.fire(m,true,from,dir,cfg,W,0));
let visible=q.advance(m,true,50,record,{world:universe,deferTrails:true});
assert.equal(visible.length,1);assert.equal(visible[0].phase,'flight');assert(visible[0].id.includes(':portal1'));
assert(Math.abs(visible[0].position.x-dest.x)<.001);assert(Math.abs(visible[0].position.y-dest.z-1)<.001);
assert(Math.abs(visible[0].tail.y-dest.z)<.001,'trail starts at exit, never spans the two maps');
q.advance(m,true,120,record,{world:universe});assert.equal(hits.length,1);assert.equal(hits[0].item.contact.id,wallX+','+wallY+','+wallZ);assert.equal(hits[0].target,m);
q.advance(m,true,200,record,{world:universe});assert.equal(hits.length,1,'impact only once');q.clear();hits.length=0;
W.setBlock(m,Math.floor(source.x-2),Math.floor(source.z),Math.floor(source.y),'stone');
q.fire(m,true,from,dir,cfg,W,0);q.advance(m,true,100,record,{world:universe});
assert.equal(hits.length,1);assert(hits[0].point.x<source.x,'solid collision before gate wins');q.clear();hits.length=0;
W.setBlock(m,Math.floor(source.x-2),Math.floor(source.z),Math.floor(source.y),null);
q.fire(m,true,from,dir,{...cfg,range:3},W,0);q.advance(m,true,100,record,{world:universe});assert.equal(q.size,0);assert.equal(hits.length,0);
const remote=configureNewPortal(W.newObject('portal',24,24,'remote'));other.objects.push(remote);a.target=other.id;a.targetPortal=remote.id;
const rd=portalFrame(other,remote,W);W.setBlock(other,Math.floor(rd.x),Math.floor(rd.z+3),Math.floor(rd.y),'stone');
q.fire(m,true,from,dir,cfg,W,0);visible=q.advance(m,true,50,record,{world:universe});assert.equal(visible.length,0,'remote projectiles do not appear in active map');assert.equal(q.size,1);
visible=q.advance(other,true,60,record,{world:universe});assert(visible[0]?.phase==='flight');assert(Math.abs(visible[0].position.y-rd.z-2)<.001);
visible=q.advance(m,true,120,record,{world:universe});assert.equal(visible.length,0);assert.equal(hits.length,1);assert.equal(hits[0].target,other);assert.equal(hits[0].item.contact.id,Math.floor(rd.x)+','+Math.floor(rd.z+3)+','+Math.floor(rd.y));
q.advance(m,true,200,record,{world:universe});assert.equal(hits.length,1);q.clear();
console.log('PASS: portal projectile travel, direction, range, clipped trail, wall priority, cross-map collision and single target notification.');

// One simulation tick publishes effects by destination without drawing them
// in the source map or notifying the impact a second time.
const remoteVisuals=new Map();let remoteFeedback=0;hits.length=0;
q.fire(m,true,from,dir,cfg,W,0);
visible=q.advance(m,true,50,record,{world:universe,remoteVisuals,deferTrails:true});
assert.equal(visible.length,0);assert.equal(remoteVisuals.get(other)?.length,1);
assert.equal(remoteVisuals.get(other)[0].phase,'flight');
assert(remoteVisuals.get(other)[0].id.includes(':portal1'));
remoteVisuals.clear();q.advance(m,true,120,record,{world:universe,remoteVisuals,onFeedback:()=>remoteFeedback++});
assert.equal(hits.length,1);assert.equal(hits[0].target,other);assert.equal(remoteFeedback,0);
assert(remoteVisuals.get(other)?.some(p=>p.phase==='impact'));
q.advance(m,true,180,record,{world:universe,remoteVisuals:new Map()});
assert.equal(hits.length,1);q.clear();
console.log('PASS: cross-map visual snapshots without duplicate simulation, audio or damage.');

// The MJ controls characters, physical shots and offensive spell recipes independently.
a.portalConfig.passProjectiles=false;a.portalConfig.passOffensiveSpells=true;hits.length=0;
q.fire(m,true,from,dir,cfg,W,0);q.advance(m,true,100,record,{world:universe});assert.equal(q.size,0);assert.equal(hits.length,0,'forbidden projectile dissipates at the opening');
q.fire(m,true,from,dir,{...cfg,portalTravelKind:'spell'},W,0);q.advance(m,true,120,record,{world:universe});assert.equal(hits.length,1);assert.equal(hits[0].target,other);q.clear();
a.portalConfig.passProjectiles=true;a.portalConfig.passOffensiveSpells=false;hits.length=0;
q.fire(m,true,from,dir,{...cfg,portalTravelKind:'spell'},W,0);q.advance(m,true,120,record,{world:universe});assert.equal(hits.length,0);assert.equal(q.size,0);
q.fire(m,true,from,dir,cfg,W,0);q.advance(m,true,120,record,{world:universe});assert.equal(hits.length,1);assert.equal(hits[0].target,other);q.clear();
console.log('PASS: independent projectile and offensive spell portal permissions.');

// Translation belongs to the source map only. An ordinary linked portal
// does not carry the local MJ camera or create an offscreen landing.
hits.length=0;a.portalConfig.passProjectiles=true;
assert(q.fire(m,true,from,dir,{...cfg,preset:'rift-transfer',transferId:9},W,0));q.advance(m,true,120,record,{world:universe});assert.equal(q.size,0);assert.equal(hits.length,0);

// A rift can target an existing aperture even if that aperture has no
// outgoing link. It ends at the physical plane, with no residual impact.
a.target='';delete a.targetPortal;hits.length=0;
assert(q.fire(m,true,from,dir,{...cfg,preset:'rift-transfer',riftTargetMode:'linked',riftTargetMap:m.id,riftTargetPortal:a.id,transferId:10},W,0));
visible=q.advance(m,true,120,record,{world:universe});assert.equal(hits.length,1);assert.equal(hits[0].target,m);assert.equal(hits[0].item.transferId,10);assert(Math.abs(hits[0].point.x-source.x)<.001);assert.equal(visible.length,0);assert.equal(q.size,0);
console.log('PASS: selected rift aperture consumes the travelling effect without an outgoing link or lingering black hole.');

 // Permanent spherical portals use the same real queue, not a mock of the
 // transform. A reciprocal sphere must not retrigger at the arrival seam.
 const s=W.newMap('sphere-source','Sphere source',64,64),t=W.newMap('sphere-target','Sphere target',64,64);
 W.prepareBlocks(s);W.prepareBlocks(t);s.objects=[];t.objects=[];
 const sa=configureNewPortal(W.newObject('portal',16,16,'sa'),{sphereRadius:5}),sb=configureNewPortal(W.newObject('portal',40,40,'sb'),{sphereRadius:5});
 sa.baseZ=sb.baseZ=5;sa.facing=0;sb.facing=Math.PI/2;s.objects.push(sa);t.objects.push(sb);
 sa.target=t.id;sa.targetPortal=sb.id;sb.target=s.id;sb.targetPortal=sa.id;
 const sphereWorld={maps:[s,t]},sf=portalFrame(s,sa,W),tf=portalFrame(t,sb,W),shot={x:sf.x-7,y:sf.z,z:sf.y},direction={x:1,y:0,z:0};
 const tx=Math.floor(tf.x),ty=Math.floor(tf.z-1),tz=Math.floor(tf.y);
 W.setBlock(t,tx,ty,tz,'stone');
 const sq=createThrowQueue('sphere'),sh=[],rv=new Map(),collect=(point,item,level,target)=>sh.push({point,item,level,target});
 const reset=()=>{sq.clear();sh.length=0;rv.clear();};
 const shoot=(kind='projectile',range=15)=>assert(sq.fire(s,true,shot,direction,{...cfg,range,portalTravelKind:kind},W,0));
 const step=ms=>sq.advance(s,true,ms,collect,{world:sphereWorld,remoteVisuals:rv,deferTrails:true});
 assert.equal(portalPassageAllowed(sa,'projectile'),false);assert.equal(portalPassageAllowed(sa,'spell'),false);
 shoot();step(100);assert.equal(sh.length,0);assert.equal(sq.size,0);reset();
 sa.portalConfig.passProjectiles=true;
 sa.portalConfig=normalizePortalConfig(JSON.parse(JSON.stringify(sa.portalConfig)));
 assert(portalPassageAllowed(sa,'projectile'));assert(!portalPassageAllowed(sa,'spell'));
 shoot();assert.equal(step(30).length,0);const flight=rv.get(t)?.find(e=>e.phase==='flight');assert(flight?.id.includes(':portal1'));
 assert(Math.abs(flight.position.x-tf.x)<.001);assert(Math.abs(flight.position.y-(tf.z-4))<.001);
 assert(Math.abs(flight.tail.y-(tf.z-5))<.001);
 step(100);assert.equal(sh.length,1);assert.equal(sh[0].target,t);assert.equal(sh[0].item.contact.id,tx+','+ty+','+tz);step(200);assert.equal(sh.length,1);reset();
 shoot('spell');step(100);assert.equal(sh.length,0);assert.equal(sq.size,0);reset();
 sa.portalConfig.passProjectiles=false;sa.portalConfig.passOffensiveSpells=true;
 shoot('spell');step(100);assert.equal(sh.length,1);assert.equal(sh[0].target,t);reset();
 shoot();step(100);assert.equal(sh.length,0);assert.equal(sq.size,0);reset();
 sa.portalConfig.passProjectiles=true;
 W.setBlock(s,Math.floor(sf.x-6),Math.floor(sf.z),Math.floor(sf.y),'stone');
 shoot();step(100);assert.equal(sh.length,1);assert.equal(sh[0].target,s);reset();
 W.setBlock(s,Math.floor(sf.x-6),Math.floor(sf.z),Math.floor(sf.y),null);
 shoot('projectile',1);step(100);assert.equal(sh.length,0);assert.equal(sq.size,0);reset();
 // A long ray crosses both boundaries in one tick when entry is free.
 sa.portalConfig.sphereCrossingMode='exit';W.setBlock(t,tx,ty,tz,null);W.setBlock(t,tx,Math.floor(tf.z+7),tz,'stone');
 shoot('projectile',25);step(250);assert.equal(sh.length,1);assert.equal(sh[0].target,t);assert(sh[0].point.y>tf.z+5);reset();
 // A missing destination must not turn a forbidden shot into a local hit.
 sa.portalConfig.sphereCrossingMode='both';sa.targetPortal='missing';
 shoot();step(250);assert.equal(sh.length,0);assert.equal(sq.size,0);reset();
 console.log('PASS: sphere projectile/spell permission persistence, rotated seam transit, target impact, source collision, finite range, free entry and broken link.');
