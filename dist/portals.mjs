import {normalizeSharedSphere,sphereCrossing,sphereTranslate,sphereRotate} from './rift-shared-sphere.mjs';
import {shieldOptions} from './rift-shield.mjs';
// Persistent portals reuse the legacy passage object and target map fields.
import {PORTAL_SHAPES,portalShapeContains,portalHalfWidth,portalHalfHeight,portalFrameWidth,portalItemShape} from './portal-shapes.mjs';
export {PORTAL_SHAPES,PORTAL_SHAPE_OPTIONS} from './portal-shapes.mjs';
export const PORTAL_QUALITIES=Object.freeze(['minimal','low','balanced','high','ultra']);
export const PORTAL_QUALITY_OPTIONS=Object.freeze([['minimal','Minimal (surface seule)'],['low','Basse'],['balanced','Equilibree'],['high','Haute'],['ultra','Ultra']]);
export const PORTAL_PROFILES=Object.freeze({
 minimal:{pixels:0,detail:0},low:{pixels:256,detail:1},
 balanced:{pixels:384,detail:2},high:{pixels:640,detail:3},ultra:{pixels:896,detail:4}
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const portalPitch=value=>Number.isFinite(value)?clamp(value,-Math.PI/2,Math.PI/2):0;
export function normalizePortalConfig(raw={}){
 raw=raw&&typeof raw==='object'?raw:{};
 return {shape:PORTAL_SHAPES.includes(raw.shape)?raw.shape:'circle',enabled:raw.enabled!==false,automatic:raw.automatic!==false,
  color:typeof raw.color==='string'&&/^#[a-f0-9]{6}$/i.test(raw.color)?raw.color:'#b5e6ff',
  distortion:Number.isFinite(raw.distortion)?clamp(raw.distortion,0,1.5):.72,
  frameWidth:portalFrameWidth(raw.frameWidth),
  intensity:Number.isFinite(raw.intensity)?clamp(raw.intensity,.1,2):1,
  animation:Number.isFinite(raw.animation)?clamp(raw.animation,0,3):1,
  viewMode:raw.viewMode==='observe'?'observe':'spatial',followActorId:typeof raw.followActorId==='string'?raw.followActorId.slice(0,200):'',followActorMap:typeof raw.followActorMap==='string'?raw.followActorMap.slice(0,200):'',followCutaway:raw.followCutaway!==false,
  liveView:raw.liveView!==false,passCharacters:raw.passCharacters!==false,passProjectiles:Number.isFinite(raw.sphereRadius)&&raw.sphereRadius>=1&&raw.sphereRadius<=20&&!raw.riftUntil?raw.passProjectiles===true:raw.passProjectiles!==false,passOffensiveSpells:Number.isFinite(raw.sphereRadius)&&raw.sphereRadius>=1&&raw.sphereRadius<=20&&!raw.riftUntil?raw.passOffensiveSpells===true:raw.passOffensiveSpells!==false,pitch:portalPitch(raw.pitch),exitPitch:portalPitch(raw.exitPitch),
  viewAccess:raw.viewAccess===undefined?(raw.viewMode==='observe'?'mj':'all'):['all','selected','mj'].includes(raw.viewAccess)?raw.viewAccess:'mj',
  ...(Number.isFinite(raw.sphereRadius)&&raw.sphereRadius>=1&&raw.sphereRadius<=20&&!raw.riftUntil?{sphereRadius:raw.sphereRadius,sphereCrossingMode:['both','exit','enter'].includes(raw.sphereCrossingMode)?raw.sphereCrossingMode:'both'}:{}),viewActors:[...new Set((Array.isArray(raw.viewActors)?raw.viewActors:[]).filter(id=>typeof id==='string'&&id.length>0&&id.length<=200))].slice(0,256),...(Number.isFinite(raw.riftUntil)&&raw.riftUntil>0?{riftUntil:raw.riftUntil,riftDuration:Number.isFinite(raw.riftDuration)?clamp(raw.riftDuration,1,120):10,...(raw.riftShield===true?shieldOptions(raw):{}),...(normalizeSharedSphere(raw.riftSphere)?{riftSphere:normalizeSharedSphere(raw.riftSphere)}:{})}:{})};
}
export function normalizePortalVideo(v={}){
 v=v&&typeof v==='object'?v:{};
 return {portalQuality:PORTAL_QUALITIES.includes(v.portalQuality)?v.portalQuality:'high',portalAdaptive:v.portalAdaptive!==false,portalTargetFps:[30,50,60].includes(v.portalTargetFps)?v.portalTargetFps:50};
}
export function configureNewPortal(o,item=null){
 Object.assign(o,{name:'Portail',w:2.4,d:.24,height:3,shadow:false,blocking:false,blocksSight:false,portalConfig:normalizePortalConfig({shape:portalItemShape(item),viewAccess:'all',sphereRadius:item?.sphereRadius})});if(o.portalConfig.sphereRadius){o.name='Portail sphérique';o.w=1;o.d=1;o.height=2*o.portalConfig.sphereRadius;}return o;
}
export function portalActive(map,o,publicOnly=false){
 return o?.type==='portal'&&!(Number.isFinite(o.portalConfig?.riftUntil)&&o.portalConfig.riftUntil<=Date.now())&&normalizePortalConfig(o.portalConfig).enabled&&o.visible!==false&&
  !map.groups?.some(g=>g.id===o.group&&g.visible===false)&&(!publicOnly||!o.secret);
}
// Looking through and crossing are independent permissions. A player
// cannot inherit the GM camera's unrestricted view by taking control.
export function portalViewAllowed(map,portal,actor){
 if(!actor||!portalActive(map,portal,true)||actor.secret||actor.visible===false||map.groups?.some(g=>g.id===actor.group&&g.visible===false))return false;
 const c=normalizePortalConfig(portal.portalConfig);
 return c.liveView&&(c.viewAccess==='all'||c.viewAccess==='selected'&&c.viewActors.includes(actor.id));
}
export function portalPassageAllowed(portal,kind){
 const c=normalizePortalConfig(portal?.portalConfig);
 return c.enabled&&!(Number.isFinite(c.riftUntil)&&c.riftUntil<=Date.now())&&c.viewMode!=='observe'&&(kind==='character'?c.passCharacters:kind==='spell'?c.passOffensiveSpells:kind==='projectile'?c.passProjectiles:false);
}
export function publicPortalConfig(raw){
 const {viewAccess,viewActors,followActorId,followActorMap,followCutaway,...config}=normalizePortalConfig(raw);
 return config;
}
// Observation is a separate optical mode, never a traversable chart.
export function portalObservationKey(o){return o?JSON.stringify([o.actorId,o.level,!!o.cutaway]):'';}
export function resolvePortalObservation(world,from,portal,W,{publicOnly=false}={}){
 const c=normalizePortalConfig(portal?.portalConfig);
 if(c.viewMode!=='observe'||!c.liveView||!c.followActorId||!portalActive(from,portal,publicOnly))return null;
 const matches=(world.maps||[]).flatMap(target=>(target.objects||[]).filter(a=>a.id===c.followActorId&&W.character(a)).map(actor=>({target,actor})));
 const selected=matches.find(m=>m.target.id===c.followActorMap)||(matches.length===1?matches[0]:null);
 if(!selected)return null;
 const {target,actor}=selected,p=W.center(actor);
 if(actor.visible===false||target.groups?.some(g=>g.id===actor.group&&g.visible===false)||!W.activeCell(target,p.x,p.y)||publicOnly&&(actor.secret||target.fog?.includes(W.cellKey(p.x,p.y))))return null;
 const level=W.levelOf(actor),observation={actorId:actor.id,level,cutaway:c.followCutaway};
 return {target,actor,level,frame:{x:p.x,y:W.elevation(actor,target)+.9,z:p.y,heading:actor.facing||0,pitch:0,observation}};
}
export function resolvePortalDestination(world,from,portal,W,{publicOnly=false}={}){
 if(!portalActive(from,portal,publicOnly)||normalizePortalConfig(portal.portalConfig).viewMode==='observe'||!portal.target)return null;
 const target=world.maps.find(m=>m.id===portal.target);if(!target)return null;
 const permanent=linkedSphereSource(from,portal,W);
 if(permanent){
  // Coordinate destinations describe a virtual sphere of identical radius.
  // Explicit Z is its centre altitude; omitted Z keeps the source's
  // centre offset above the destination ground.
  if(!portal.targetPortal){
   const x=portal.spawnX,y=portal.spawnY,level=portal.spawnLevel||0;
   if(!Number.isInteger(x)||!Number.isInteger(y)||!W.activeCell(target,x,y)||publicOnly&&target.fog?.includes(W.cellKey(x,y)))return null;
   const altitude=portal.spawnZ===undefined?W.blockHeight(target,x,y)+portalHalfHeight(portal.height):portal.spawnZ;
   if(!Number.isFinite(altitude)||altitude<W.minBlockHeight(target)||altitude>W.maxBlockHeight(target))return null;
   const destination={x:x+.5,y:altitude,z:y+.5};
   if(target===from&&Math.hypot(destination.x-permanent.center.x,destination.y-permanent.center.y,destination.z-permanent.center.z)<1e-6)return null;
   const heading=Number.isFinite(portal.spawnFacing)?portal.spawnFacing:0,pitch=portalPitch(portal.portalConfig?.exitPitch);
   return {target,x,y,z:undefined,level,heading,pitch,linked:null,sphere:{...permanent,destination,targetHeading:heading,targetPitch:pitch}};
  }
  const linked=target.objects.find(o=>o.id===portal.targetPortal),other=linkedSphereSource(target,linked,W);
  if(!other||linked===portal||target===from&&linked.id===portal.id||!portalActive(target,linked,publicOnly)||normalizePortalConfig(linked.portalConfig).viewMode==='observe'||Math.abs(other.radius-permanent.radius)>1e-6)return null;
  const x=Math.floor(other.center.x),y=Math.floor(other.center.z);
  if(!W.activeCell(target,x,y)||publicOnly&&target.fog?.includes(W.cellKey(x,y)))return null;
  return {target,x,y,z:undefined,level:W.levelOf(linked),heading:other.sourceHeading,pitch:other.sourcePitch,linked,sphere:{...permanent,destination:other.center,targetHeading:other.sourceHeading,targetPitch:other.sourcePitch}};
 }
 const sphere=normalizeSharedSphere(portal.portalConfig?.riftSphere);
 if(sphere){const x=Math.floor(sphere.destination.x),y=Math.floor(sphere.destination.z);if(target!==from||!W.activeCell(target,x,y)||publicOnly&&target.fog?.includes(W.cellKey(x,y)))return null;return {target,x,y,z:undefined,level:portal.spawnLevel||0,heading:0,pitch:0,linked:null,sphere};}
 let x,y,z,heading,pitch=0,linked=null,level=portal.spawnLevel||0;
 if(portal.targetPortal){
  linked=target.objects.find(o=>o.id===portal.targetPortal);
  if(target===from&&linked?.id===portal.id||!portalActive(target,linked,publicOnly)||linked.portalConfig?.sphereRadius||normalizePortalConfig(linked.portalConfig).viewMode==='observe')return null;
  if(publicOnly&&portal.portalConfig?.riftUntil&&(!portalPassageAllowed(linked,'character')||normalizePortalConfig(linked.portalConfig).viewAccess!=='all'))return null;
  const c=W.center(linked),a=linked.facing||0,exit=Math.max(.85,(linked.d||.24)/2+.7);
  // Return on the outward side of the linked opening, not inside its plane.
  const planarExit=exit*Math.cos(portalPitch(linked.portalConfig?.pitch));
  x=Math.floor(c.x+Math.sin(a)*planarExit);y=Math.floor(c.y-Math.cos(a)*planarExit);
  z=target.blocks?W.elevation(linked,target):undefined;
  heading=a;pitch=portalPitch(linked.portalConfig?.pitch);level=W.levelOf(linked);
 }else{
  const origin=W.mapSpawn(target);
  x=portal.spawnX??origin.x;y=portal.spawnY??origin.y;
  z=Number.isFinite(portal.spawnZ)&&target.blocks?portal.spawnZ:undefined;
  heading=Number.isFinite(portal.spawnFacing)?portal.spawnFacing:(portal.facing||0);pitch=portalPitch(portal.portalConfig?.exitPitch);
 }
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=target.width||y>=target.height)return null;
 if((portal.portalConfig||portal.targetPortal||Number.isFinite(portal.spawnZ))&&!W.activeCell(target,x,y))return null;
 if(publicOnly&&(target.fog?.includes(W.cellKey(x,y))||linked&&target.fog?.includes(W.cellKey(W.center(linked).x,W.center(linked).y))))return null;
 if(z!==undefined&&(!Number.isFinite(z)||z<W.minBlockHeight(target)||z>W.maxBlockHeight(target)))return null;
 return {target,x,y,z,level,heading,pitch,linked};
}
// Camera-space frame shared by the rendered window and free-flight transit.
// The map's second horizontal coordinate is Three's Z; Y is altitude.
export function linkedSphereSource(map,o,W){
 const radius=o?.portalConfig?.sphereRadius;if(o?.type!=='portal'||o.portalConfig?.riftUntil||!Number.isFinite(radius)||radius<1||radius>20)return null;
 const p=W.center(o),mode=normalizePortalConfig(o.portalConfig).sphereCrossingMode;return {center:{x:p.x,y:W.elevation(o,map)+portalHalfHeight(o.height),z:p.y},radius,sourceHeading:o.facing||0,sourcePitch:portalPitch(o.portalConfig?.pitch),external:mode!=='exit',internal:mode!=='enter',obstacles:'dark'};
}
export function portalFrame(map,o,W){
 const permanent=linkedSphereSource(map,o,W);if(permanent)return {...permanent.center,heading:permanent.sourceHeading,pitch:permanent.sourcePitch};
 const sphere=normalizeSharedSphere(o.portalConfig?.riftSphere);if(sphere)return {...sphere.center,heading:0,pitch:0};
 const p=W.center(o);
 return {x:p.x,y:W.elevation(o,map)+portalHalfHeight(o.height),z:p.y,heading:o.facing||0,pitch:portalPitch(o.portalConfig?.pitch)};
}
export function portalDestinationFrame(dest,source,W){
 if(dest.sphere)return {...dest.sphere.destination,heading:dest.sphere.targetHeading||0,pitch:dest.sphere.targetPitch||0};
 if(dest.linked)return portalFrame(dest.target,dest.linked,W);
 const base=dest.z??W.blockHeight(dest.target,dest.x,dest.y);
 return {x:dest.x+.5,y:base+portalHalfHeight(source.height),z:dest.y+.5,heading:dest.heading,pitch:portalPitch(dest.pitch)};
}
// Same basis as Three's R_y(-heading) R_x(pitch).
export function portalBasis(frame){
 const a=frame.heading||0,p=portalPitch(frame.pitch),c=Math.cos(a),s=Math.sin(a),cp=Math.cos(p),sp=Math.sin(p);
 return {right:{x:c,y:0,z:s},up:{x:-s*sp,y:cp,z:c*sp},back:{x:-s*cp,y:-sp,z:c*cp}};
}
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
function localVector(v,b){return {x:dot(v,b.right),y:dot(v,b.up),z:dot(v,b.back)};}
function worldVector(v,b){return {x:v.x*b.right.x+v.y*b.up.x+v.z*b.back.x,y:v.x*b.right.y+v.y*b.up.y+v.z*b.back.y,z:v.x*b.right.z+v.y*b.up.z+v.z*b.back.z};}
export function portalTransformDirection(v,source,destination){
 const q=localVector(v,portalBasis(source));
 return worldVector({x:-q.x,y:q.y,z:-q.z},portalBasis(destination));
}
function apertureCrossing(src,o,from,to,shape){
 const basis=portalBasis(src),a=localVector(sub(from,src),basis),b=localVector(sub(to,src),basis);
 if(Math.abs(a.z)<1e-8||a.z*b.z>0||Math.abs(a.z-b.z)<1e-8)return null;
 const t=a.z/(a.z-b.z);if(t<0||t>1)return null;
 const hit={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t};
 const u=(a.x+(b.x-a.x)*t)/portalHalfWidth(o.w),v=(a.y+(b.y-a.y)*t)/portalHalfHeight(o.height);
 if(!insidePortal(shape,u,v))return null;
 return {hit,t,side:Math.sign(a.z)};
}
export function portalSegmentCrossing(world,map,from,to,W,{publicOnly=false,automaticOnly=true,accept=null,spherical=false,projectile=false}={}){
 if(!from||!to||![from.x,from.y,from.z,to.x,to.y,to.z].every(Number.isFinite)||Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)<1e-8)return null;
 let best=null,first=Infinity;
 for(const o of portalIndex(map)){
  const c=normalizePortalConfig(o.portalConfig);
  if(!o.portalConfig||automaticOnly&&!c.automatic||!portalActive(map,o,publicOnly)||!o.target||accept&&!accept(o))continue;
  if(c.riftSphere)continue; // temporary spheres use their own swept body contact
  if(c.sphereRadius){
   if(!spherical)continue;
   const s=linkedSphereSource(map,o,W),cross=sphereCrossing(s,from,to);if(!cross||cross.t>=first)continue;
   const dest=resolvePortalDestination(world,map,o,W,{publicOnly});if(!dest?.sphere){if(projectile){first=cross.t;best={portal:o,hit:cross.hit,t:cross.t,spherical:true,blocked:true};}continue;}
   const entry=sphereTranslate(dest.sphere,cross.hit),position=sphereTranslate(dest.sphere,to),src=portalFrame(map,o,W),dst=portalDestinationFrame(dest,o,W);
   // A frame ending exactly on the membrane must not trigger the return
   // link on the next frame with the same direction of movement.
   const radial=Math.hypot(position.x-dst.x,position.y-dst.y,position.z-dst.z);
   if(Math.abs(radial-s.radius)<1e-5){const d=sphereRotate(dest.sphere,sub(to,from)),len=Math.hypot(d.x,d.y,d.z);for(const axis of ['x','y','z'])position[axis]+=d[axis]/len*.0001;}
   // The continuous shot restarts at the matching membrane, on the side
   // it actually entered. A tiny radial bias prevents a reciprocal portal
   // from treating the same contact as a second crossing at t=0.
   if(projectile){const sign=cross.inside?1:-1;for(const axis of ['x','y','z'])entry[axis]+=sign*(entry[axis]-dst[axis])*1e-5/s.radius;}
   const rotation=src.heading-dst.heading;
   first=cross.t;best={portal:o,target:dest.target,position,entry,hit:cross.hit,t:cross.t,rotation,cos:Math.cos(rotation),sin:Math.sin(rotation),transformDirection:v=>sphereRotate(dest.sphere,v),linked:dest.linked,level:dest.level,dst,src,spherical:true};continue;
  }
  const src=portalFrame(map,o,W),cross=apertureCrossing(src,o,from,to,c.shape);
  if(!cross||cross.t>=first)continue;
  const dest=resolvePortalDestination(world,map,o,W,{publicOnly});if(!dest)continue;
  const dst=portalDestinationFrame(dest,o,W),delta=src.heading-dst.heading+Math.PI,cos=Math.cos(delta),sin=Math.sin(delta);
  const back=portalBasis(dst).back,normal={x:back.x*cross.side,y:back.y*cross.side,z:back.z*cross.side};
  const transformDirection=v=>portalTransformDirection(v,src,dst);
  const transform=q=>{const v=transformDirection(sub(q,src));return {x:dst.x+v.x,y:dst.y+v.y,z:dst.z+v.z};};
  const bias=q=>{const clearance=dot(sub(q,dst),normal);if(clearance<1e-5){const d=1e-5-clearance;q.x+=normal.x*d;q.y+=normal.y*d;q.z+=normal.z*d;}return q;};
  const entry=bias(transform(cross.hit)),position=bias(transform(to));
  first=cross.t;best={portal:o,target:dest.target,position,entry,hit:cross.hit,t:cross.t,rotation:delta,cos,sin,transformDirection,linked:dest.linked,level:dest.level,dst,src};
 }
 return best;
}
// Resolve the same single visible chart as the non-recursive rendered aperture.
// The callbacks query actual local/destination geometry without switching maps.
export function portalRayInteraction(world,map,origin,direction,reach,W,{windowFor,query,publicOnly=false}){
 const length=Math.hypot(direction.x,direction.y,direction.z);
 if(!Number.isFinite(reach)||reach<=0||!Number.isFinite(length)||length<1e-8)return null;
 const dir={x:direction.x/length,y:direction.y/length,z:direction.z/length};
 const to={x:origin.x+dir.x*reach,y:origin.y+dir.y*reach,z:origin.z+dir.z*reach};
 const crossing=portalSegmentCrossing(world,map,origin,to,W,{publicOnly,automaticOnly:false,accept:o=>!!windowFor(o.id)});
 if(!crossing)return null;
 const traveled=reach*crossing.t,remaining=reach-traveled;
 const local=query(origin,dir,traveled,{ignorePortalId:crossing.portal.id});
 if(local&&local.distance<traveled-1e-5)return {...local,map,source:map,throughPortal:false};
 const win=windowFor(crossing.portal.id);
 const empty={point:{x:-1,y:-1},id:null,map:crossing.target,source:map,throughPortal:true,portalId:crossing.portal.id,distance:Infinity,blocked:true};
 if(!win||win.map!==crossing.target||!win.ready||remaining<=1e-5)return empty;
 const ask=win.remote?win.aimRay:query;
 if(typeof ask!=='function')return empty;
 const transformedDirection=crossing.transformDirection(dir);
 const result=ask(crossing.entry,transformedDirection,remaining,{pickCamera:win.camera,ignorePortals:true});
 if(!result)return empty;
 return {...result,map:crossing.target,source:map,throughPortal:true,portalId:crossing.portal.id,direction:{x:transformedDirection.x,y:transformedDirection.z,z:transformedDirection.y},distance:traveled+result.distance};
}
// Stay on the source side while the destination is cold.
export function portalWaitingPosition(from,hit){
 const length=Math.hypot(hit.x-from.x,hit.y-from.y,hit.z-from.z);
 // Leave enough clearance to avoid pinning the virtual eye against the exit plane.
 if(length<=.01)return {...from};
 const t=1-.01/length;
 return {x:from.x+(hit.x-from.x)*t,y:from.y+(hit.y-from.y)*t,z:from.z+(hit.z-from.z)*t};
}
// Waiting is scoped to the current source, portal and target. A cold
// destination eventually uses the normal world-loading path.
export function portalHandoffWait(previous,source,exit,now,{warming=false}={}){
 const id=exit.portal.id,target=exit.target;
 const startedAt=previous?.source===source&&previous.id===id&&previous.target===target?previous.startedAt:now;
 return {source,id,target,startedAt,expired:now-startedAt>=(exit.spherical?2000:warming?8000:2000)};
}
// The crossing itself is a rigid transform so the first frame matches the
// portal image. Free-flight controls use the destination's world vertical;
// recover that reference after the seam instead of keeping a permanent roll.
// This presentation state is not persisted and never changes gaze or position.
export function createPortalCameraLeveler(){
 let camera=null,start=0,initial=0,expected=0,duration=0;
 function reset(){camera=null;}
 function advance(c,now){
  if(c?.mode!=='fly'||!Number.isFinite(c.roll)||!Number.isFinite(now)){reset();return {active:false,changed:false,settled:false};}
  const angle=Math.atan2(Math.sin(c.roll),Math.cos(c.roll));
  if(Math.abs(angle)<1e-6){
   const changed=c.roll!==0;c.roll=0;reset();
   return {active:false,changed,settled:changed};
  }
  if(camera!==c||c.roll!==expected||now<start){
   camera=c;start=now;initial=angle;expected=c.roll;
   duration=Math.max(180,480*Math.abs(angle)/Math.PI);
   return {active:true,changed:false,settled:false};
  }
  const u=clamp((now-start)/duration,0,1),smooth=u*u*(3-2*u);
  const next=u>=1?0:initial*(1-smooth),changed=c.roll!==next;
  c.roll=expected=next;
  if(u>=1){reset();return {active:false,changed,settled:true};}
  return {active:true,changed,settled:false};
 }
 return {advance,reset};
}
export function flyPortalCrossing(world,map,from,to,angle,W,{tilt=0,roll=0}={}){
 if(!Number.isFinite(angle))return null;
 const exit=portalSegmentCrossing(world,map,from,to,W,{spherical:true});if(!exit)return null;
 const wrap=a=>((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
 tilt=clamp(Number.isFinite(tilt)?tilt:0,-1,1);roll=Number.isFinite(roll)?roll:0;
 if(!exit.src.pitch&&!exit.dst.pitch)return {...exit,angle:wrap(angle+exit.rotation),tilt,roll};
 // Transform both camera basis vectors; a floor/wall seam changes roll.
 const yaw=angle+Math.PI/4,s=Math.sin(yaw),c=Math.cos(yaw),cp=Math.sqrt(Math.max(0,1-tilt*tilt));
 const forward={x:-s*cp,y:-tilt,z:-c*cp},right={x:c,y:0,z:-s},up={x:-s*tilt,y:cp,z:-c*tilt};
 const cr=Math.cos(roll),sr=Math.sin(roll),r={x:right.x*cr+up.x*sr,y:right.y*cr+up.y*sr,z:right.z*cr+up.z*sr};
 const f=exit.transformDirection(forward),rr=exit.transformDirection(r),horizontal=Math.hypot(f.x,f.z);
 const nextYaw=horizontal>1e-8?Math.atan2(-f.x,-f.z):Math.atan2(-rr.z,rr.x);
 const nextTilt=clamp(-f.y,-1,1),sn=Math.sin(nextYaw),cs=Math.cos(nextYaw),pc=Math.sqrt(Math.max(0,1-nextTilt*nextTilt));
 const nr={x:cs,y:0,z:-sn},nu={x:-sn*nextTilt,y:pc,z:-cs*nextTilt};
 return {...exit,angle:wrap(nextYaw-Math.PI/4),tilt:nextTilt,roll:Math.atan2(dot(rr,nu),dot(rr,nr))};
}
// The same swept character landing serves walking, scripted movement
// and local cross-chart transfers. A click alone cannot trigger a sphere.
export function linkedSphereLanding(world,from,actor,portal,W,options={}){
 const fail=error=>({error});
 const s=linkedSphereSource(from,portal,W),previous=options.fromPose;
 if(!s||!previous||!actor||actor.locked||from.groups?.some(g=>g.id===actor.group&&g.locked)||from.combat?.active||W.levelOf(actor)!==W.levelOf(portal)||!portalPassageAllowed(portal,'character')||!normalizePortalConfig(portal.portalConfig).automatic)return fail('Franchissez la membrane sphérique en déplacement libre.');
 const dest=resolvePortalDestination(world,from,portal,W,options);if(!dest?.sphere)return fail('Destination sphérique indisponible.');
 const to=portalPose(from,actor,W),a={x:previous.x,y:previous.z,z:previous.y},b={x:to.x,y:to.z,z:to.y},cross=sphereCrossing(s,a,b);
 if(!cross)return fail('La membrane sphérique n’a pas été franchie.');
 const target=dest.target,h=actor.bodyHeight||actor.height||1.8,w=actor.w||1,d=actor.d||1;
 const start=sphereTranslate(dest.sphere,cross.hit),end=sphereTranslate(dest.sphere,b),distance=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z);
 const steps=Math.max(1,Math.ceil(distance/.15));if(steps>128)return fail('Déplacement sphérique trop long.');
 let landing;
 for(let i=0;i<=steps;i++){
  const t=i/steps,p={x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t,z:start.z+(end.z-start.z)*t};
  const x=p.x-w/2,y=p.z-d/2,rawZ=p.y-h/2,half=Math.round(rawZ*2)/2,z=Math.abs(rawZ-half)<1e-8?half:rawZ,level=dest.level,candidate={...actor,x,y,level,voxelZ:z};delete candidate.travelZ;
  if(!W.validObject(target,candidate)||options.publicOnly&&target.fog?.includes(W.cellKey(p.x,p.z)))return fail('Sortie sphérique inaccessible.');
  const free=target.blocks?W.actorSpaceFree(target,x,y,candidate):Math.abs(W.elevation(candidate,target)-z)<.25&&W.cellFree(target,x,y,candidate);
  if(!free)return fail('Sortie sphérique occupée.');
  landing={x,y,z:target.blocks?z:undefined,level};
 }
 const facing=actor.facing||0,forward=sphereRotate(dest.sphere,{x:Math.sin(facing),y:0,z:-Math.cos(facing)});
 return {...dest,landing,rotation:(dest.sphere.sourceHeading||0)-(dest.sphere.targetHeading||0),facing:Math.hypot(forward.x,forward.z)>1e-8?Math.atan2(forward.x,-forward.z):facing,airborne:!!(target.blocks&&W.actorSpaceFree(target,landing.x,landing.y,{...actor,x:landing.x,y:landing.y,level:landing.level,voxelZ:landing.z-.025})),adjusted:false,rift:true};
}
export function portalLanding(world,from,actor,portal,W,options={}){
 if(portal?.portalConfig?.sphereRadius)return linkedSphereLanding(world,from,actor,portal,W,options);
 if(portal?.portalConfig?.riftSphere)return {error:'Franchissez la membrane sphérique en déplacement libre.'};
 if(!portalPassageAllowed(portal,'character'))return {error:'Passage des personnages interdit par le MJ.'};
 const dest=resolvePortalDestination(world,from,portal,W,options);if(!dest)return {error:'Portail inactif ou destination indisponible.'};
 const {target,x,y,z,level}=dest,precise=!!portal.portalConfig||!!portal.targetPortal||Number.isFinite(portal.spawnZ);
 let landing;
 if(z!==undefined){
  const candidate={...actor,x,y,level,voxelZ:z};delete candidate.travelZ;
  const occupied=target.objects.some(o=>o.id!==actor.id&&W.character(o)&&W.levelOf(o)===level&&Math.hypot(W.center(o).x-(x+.5),W.center(o).y-(y+.5))<.7&&Math.abs(W.elevation(o,target)-z)<Math.max(1,o.bodyHeight||o.height||1.8));
  if(W.validObject(target,candidate)&&(W.actorSpaceFree||W.cellFree)(target,x,y,candidate)&&!occupied&&z+(actor.bodyHeight||actor.height||1.8)<=W.maxBlockHeight(target))landing={x,y,z,level};
 }else landing=W.landingAt(target,actor,x,y,level,precise?0:4);
 if(!landing)return {error:'Arrivee occupee ou inaccessible. Modifiez la destination du portail.'};
 const airborne=!!(target.blocks&&Number.isFinite(landing.z)&&W.actorSpaceFree?.(target,landing.x,landing.y,{...actor,x:landing.x,y:landing.y,level:landing.level,voxelZ:landing.z-.025}));
 return {...dest,landing,airborne,adjusted:landing.x!==x||landing.y!==y,...(portal.portalConfig?.riftUntil?{rift:true}:{})};
}
// Intersect the actual vertical character volume with the inclined
// aperture. Keep the chosen altitude/pitch: a floating portal is valid,
// but neither an unreachable ceiling nor a rectangle outside its contour
// is a walkable entrance. The presentation may use a small visual margin.
export function portalBodyContact(map,actor,portal,W,{reach=.10,margin=0,pose=null}={}){
 if(portal?.portalConfig?.riftSphere||portal?.portalConfig?.sphereRadius)return null;
 const frame=portalFrame(map,portal,W),basis=portalBasis(frame),center=W.center(actor);
 const height=actor.bodyHeight||actor.height||1.8,foot={x:pose?.x??center.x,y:pose?.z??W.elevation(actor,map),z:pose?.y??center.y};
 const f=localVector(sub(foot,frame),basis),ny=basis.back.y;
 const samples=[height*.5,0,height];
 if(Math.abs(ny)>1e-6)samples.unshift(clamp(-f.z/ny,0,height));
 if(Math.abs(basis.up.y)>1e-6)samples.push(clamp(-f.y/basis.up.y,0,height));
 let best=null;const shape=normalizePortalConfig(portal.portalConfig).shape;
 for(const t of samples){
  const pos={x:foot.x,y:foot.y+t,z:foot.z},local=localVector(sub(pos,frame),basis),distance=Math.abs(local.z);
  if(distance>reach||best&&distance>=best.distance||!insidePortal(shape,local.x/(portalHalfWidth(portal.w)+margin),local.y/(portalHalfHeight(portal.height)+margin)))continue;
  const point={x:pos.x-basis.back.x*local.z,y:pos.y-basis.back.y*local.z,z:pos.z-basis.back.z*local.z};best={point,distance,body:pos};
 }
 return best;
}
// Independent of dynamic mesh clipping and sprite occlusion. All picking
// and pathfinding use the same normalized aperture, including pitch.
export function portalApertureRay(map,portal,origin,direction,reach,W){
 if(portal?.portalConfig?.riftSphere)return null;
 if(!Number.isFinite(reach)||reach<=0)return null;
 const n=Math.hypot(direction.x,direction.y,direction.z);if(n<1e-8||!Number.isFinite(n))return null;
 const to={x:origin.x+direction.x/n*reach,y:origin.y+direction.y/n*reach,z:origin.z+direction.z/n*reach};
 const sphere=linkedSphereSource(map,portal,W),hit=sphere?sphereCrossing({...sphere,external:true,internal:true},origin,to):apertureCrossing(portalFrame(map,portal,W),portal,origin,to,normalizePortalConfig(portal.portalConfig).shape);
 return hit?{...hit,distance:hit.t*reach}:null;
}
// The portal itself, not just its geometric center, can be seen/reached.
// Check the actual contour at several heights for partially buried gates.
export function portalApproachVisible(map,actor,portal,W,allowedPoint,range=64){
 if(!actor||!portalActive(map,portal,true))return false;
 const frame=portalFrame(map,portal,W),basis=portalBasis(frame),shape=normalizePortalConfig(portal.portalConfig).shape;
 for(const [x,y]of [[0,0],[0,.65],[0,-.65],[-.60,0],[.60,0],[-.35,.35],[.35,.35],[-.35,-.35],[.35,-.35]]){
  if(!insidePortal(shape,x,y))continue;
  const offset=worldVector({x:x*portalHalfWidth(portal.w),y:y*portalHalfHeight(portal.height),z:0},basis);
  if(allowedPoint(map,actor,{x:frame.x+offset.x,y:frame.z+offset.z,z:frame.y+offset.y},range))return true;
 }
 return false;
}
// Click-to-traverse uses a walkable approach to the actual aperture, not
// a remote floor hit behind it. Never move or teleport the actor here.
export function portalEntryNear(map,actor,portal,W,{publicOnly=false}={}){
 if(!actor||!W.character(actor)||actor.locked||!portalActive(map,portal,publicOnly)||!portalPassageAllowed(portal,'character')||W.levelOf(actor)!==W.levelOf(portal))return false;
 const frame=portalFrame(map,portal,W);
 const cell=W.center(actor);
 if(publicOnly&&(actor.secret||actor.visible===false||map.groups?.some(g=>g.id===actor.group&&(g.locked||g.visible===false))||map.fog?.includes(W.cellKey(cell.x,cell.y))||map.fog?.includes(W.cellKey(frame.x,frame.z))))return false;
 const reach=Math.abs(Math.sin(frame.pitch))>=.7?.16:.95,contact=portalBodyContact(map,actor,portal,W,{reach});
 if(!contact)return false;
 if(contact.distance<1e-5)return true;
 const a={x:contact.body.x,y:contact.body.z},b={x:contact.point.x,y:contact.point.z};
 return W.terrainLineClear(map,a,b,contact.body.y,contact.point.y)&&!W.sightHit(map,a,b,W.obstacles(map,'blocking',W.levelOf(actor)),actor.id,contact.body.y,contact.point.y);
}
export function portalApproachPath(world,map,actor,portal,W,{publicOnly=false,maxSteps=Infinity}={}){
 if(!actor||!W.character(actor)||actor.locked||!map.objects.includes(actor)||!portal||!map.objects.includes(portal)||W.levelOf(actor)!==W.levelOf(portal))return {error:'Portail inaccessible à ce personnage.'};
 const frame=portalFrame(map,portal,W),landing=portalLanding(world,map,actor,portal,W,{publicOnly});
 if(landing.error)return landing;
 if(publicOnly&&(map.fog?.includes(W.cellKey(frame.x,frame.z))||map.groups?.some(g=>g.id===actor.group&&(g.locked||g.visible===false))))return {error:'Portail inaccessible.'};
 if(portalEntryNear(map,actor,portal,W,{publicOnly})){
  const destination={x:Math.floor(actor.x),y:Math.floor(actor.y),...(map.blocks?{z:actor.voxelZ??W.terrainSurface(actor,map)}:{})};return {destination,path:[destination]};
 }
 const candidates=[],radius=Math.min(8,Math.ceil(Math.hypot(portal.w||1,portal.height||1)/2+1)),cx=Math.floor(frame.x-(actor.w||1)/2),cy=Math.floor(frame.z-(actor.d||1)/2);
 const height=actor.bodyHeight||actor.height||1.8,offset=map.blocks?W.elevation(actor,map)-(actor.voxelZ??W.terrainSurface(actor,map)):0,base=W.elevation(portal,map)-offset,normal=portalBasis(frame).back,inclined=Math.abs(normal.y)>=.7;
 for(let y=cy-radius;y<=cy+radius;y++)for(let x=cx-radius;x<=cx+radius;x++){
  if(!W.activeCell(map,x,y))continue;
  const px=x+(actor.w||1)/2,py=y+(actor.d||1)/2,planeY=inclined?frame.y-(normal.x*(px-frame.x)+normal.z*(py-frame.z))/normal.y:base;
  // Enumerate the actual walkable levels instead of choosing one nearest
  // surface at the base of the portal. The aperture may span a stair,
  // platform or crater rim and its center need not be a walkable cell.
  const levels=map.blocks?W.surfaces(map,x,y,height).filter(z=>Math.abs(z-(inclined?planeY-offset-height*.5:base))<=(inclined?height*.5+.16:height+portalHalfHeight(portal.height)+1)): [undefined];
  for(const z of levels){
   const candidate={...actor,x,y,...(z===undefined?{}:{voxelZ:z})};delete candidate.travelZ;
   if(!portalEntryNear(map,candidate,portal,W,{publicOnly})||!W.cellFree(map,x,y,candidate))continue;
   candidates.push({x,y,...(z===undefined?{}:{z}),distance:Math.hypot(x-actor.x,y-actor.y,(z??0)-(actor.voxelZ??0))});
  }
 }
 candidates.sort((a,b)=>a.distance-b.distance||a.y-b.y||a.x-b.x);
 // Limit expensive searches; a blocked center can still have an entrance
 // on either side. An impossible approach is never an instant teleport.
 for(const {distance,...destination}of candidates.slice(0,20)){
  let path=W.findPath(map,actor,destination);
  if(!path.length||path.length-1>maxSteps||publicOnly&&path.some(q=>map.fog?.includes(W.cellKey(q.x,q.y))))continue;
  // A continuous exploration pose may share a grid cell with the entry
  // but not actually touch it. Walk that final sub-cell instead of failing
  // the contact recheck at teleport time.
  if(path.length===1){const start={x:actor.x,y:actor.y,...(map.blocks?{z:actor.voxelZ??W.terrainSurface(actor,map)}:{})};if(Math.hypot(start.x-destination.x,start.y-destination.y)>1e-5)path=[start,destination];else continue;}
  if(path.length-1<=maxSteps)return {destination,path};
 }
 return {error:'Aucun chemin praticable vers l’ouverture du portail.'};
}
export function applyPortalLanding(actor,result){
 const {landing,target}=result;Object.assign(actor,{x:landing.x,y:landing.y,level:landing.level});
 if(Number.isFinite(result.facing))actor.facing=(result.facing+Math.PI*2)%(Math.PI*2);
 delete actor.travelZ;if(target.blocks)actor.voxelZ=landing.z??0;else delete actor.voxelZ;
 // A presentation-only receipt. It is emitted solely after a validated
 // landing, and the session protocol sends it only to the owning player.
 if(result.rift)actor.riftTransit=Math.max(Date.now(),(Number.isSafeInteger(actor.riftTransit)?actor.riftTransit:0)+1);
 return actor;
}
export function clearPortalLink(o){
 o.target='';delete o.targetPortal;delete o.spawnX;delete o.spawnY;delete o.spawnZ;delete o.spawnFacing;o.spawnLevel=0;
}
export function disconnectPortal(world,mapId,id){
 let count=0;for(const m of world.maps){let changed=false;for(const o of m.objects)if(o.type==='portal'&&o.target===mapId&&o.targetPortal===id){clearPortalLink(o);count++;changed=true;}if(changed)m.buildRevision=(m.buildRevision||0)+1;}return count;
}
export function portalPose(map,actor,W){const p=W.center(actor);return {x:p.x,y:p.y,z:W.elevation(actor,map)+(actor.bodyHeight||actor.height||1.8)*.5};}
// The same aperture equation drives rendering and collision. Coordinates
// are normalized to the half-width and half-height of the vertical plane.
export function insidePortal(shape,x,y){return portalShapeContains(shape,x,y);}
const portalIndexes=new WeakMap();
function portalIndex(map){
 const old=portalIndexes.get(map),rev=map.buildRevision||0;
 if(old?.objects===map.objects&&old.rev===rev&&old.length===map.objects?.length)return old.portals;
 const portals=(map.objects||[]).filter(o=>o.type==='portal');portalIndexes.set(map,{objects:map.objects,rev,length:map.objects?.length,portals});return portals;
}
export function spherePortals(map){return portalIndex(map).filter(o=>o.portalConfig?.sphereRadius||o.portalConfig?.riftSphere);}
export function activeRiftPortals(map,now=Date.now()){return portalIndex(map).filter(o=>o.portalConfig?.riftUntil>now);}
// Swept plane crossing, not a radius trigger. Standing still in an exit
// never activates it. Hidden, unconfigured and legacy click-only passages
// do not automatically transport actors.
export function crossedPortal(map,actor,from,W,{otherMap=false,publicOnly=true,spheresOnly=false}={}){
 if(!from||map.combat?.active||!actor||actor.locked)return null;
 const to=portalPose(map,actor,W);if(Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z)<1e-6)return null;
 let winner=null,first=Infinity;
 for(const o of portalIndex(map)){
  if(!o.portalConfig||spheresOnly&&!o.portalConfig.sphereRadius||!portalActive(map,o,publicOnly)||!normalizePortalConfig(o.portalConfig).automatic||!portalPassageAllowed(o,'character')||!o.target||(otherMap?o.target===map.id:o.target!==map.id)||W.levelOf(actor)!==W.levelOf(o))continue;
  const p=W.center(o),sphere=normalizeSharedSphere(o.portalConfig.riftSphere)||linkedSphereSource(map,o,W),a={x:from.x,y:from.z,z:from.y},b={x:to.x,y:to.z,z:to.y},cross=sphere?sphereCrossing(sphere,a,b):apertureCrossing(portalFrame(map,o,W),o,a,b,normalizePortalConfig(o.portalConfig).shape);
  if(!cross||cross.t>=first)continue;
  const t=cross.t;
  if(publicOnly&&map.fog?.includes(W.cellKey(p.x,p.y)))continue;
  first=t;winner=o;
 }
 return winner;
}
export function walkThroughPortal(map,actor,from,state,W,{publicOnly=true}={}){
 if(state.portalCooldown>0)return false;
 const portal=crossedPortal(map,actor,from,W,{publicOnly:true})||(!publicOnly?crossedPortal(map,actor,from,W,{publicOnly:false,spheresOnly:true}):null);if(!portal)return false;
 if(portal.portalConfig?.sphereRadius){
  const result=linkedSphereLanding({maps:[map]},map,actor,portal,W,{publicOnly,fromPose:from});
  if(result.error){actor.x=from.x-(actor.w||1)/2;actor.y=from.y-(actor.d||1)/2;actor.voxelZ=from.z-(actor.bodyHeight||actor.height||1.8)/2;return false;}
  applyPortalLanding(actor,result);state.portalRotation=result.rotation||0;state.portalCooldown=.75;state.grounded=false;return true;
 }
 const sphere=normalizeSharedSphere(portal.portalConfig?.riftSphere);
 if(sphere){
  const dest=resolvePortalDestination({maps:[map]},map,portal,W,{publicOnly:true});if(!dest){const h=actor.bodyHeight||actor.height||1.8;actor.x=from.x-(actor.w||1)/2;actor.y=from.y-(actor.d||1)/2;actor.voxelZ=from.z-h/2;return false;}
  const to=portalPose(map,actor,W),cross=sphereCrossing(sphere,{x:from.x,y:from.z,z:from.y},{x:to.x,y:to.z,z:to.y});if(!cross)return false;
  const h=actor.bodyHeight||actor.height||1.8,w=actor.w||1,d=actor.d||1;
  const landingAt=p=>{const x=p.x-w/2,y=p.z-d/2,z=p.y-h/2,level=dest.level,candidate={...actor,x,y,level,voxelZ:z};delete candidate.travelZ;
   if(map.fog?.includes(W.cellKey(p.x,p.z))||!W.validObject(map,candidate)||!W.actorSpaceFree(map,x,y,candidate))return null;
   return {x,y,z,level};};
  const entry=landingAt(sphereTranslate(dest.sphere,cross.hit)),end=landingAt(sphereTranslate(dest.sphere,{x:to.x,y:to.z,z:to.y}));
  if(!entry||!end){actor.x=from.x-w/2;actor.y=from.y-d/2;actor.voxelZ=from.z-h/2;return false;}
  applyPortalLanding(actor,{target:map,landing:end,rift:true});state.portalCooldown=.75;state.grounded=false;return true;
 }
 const result=portalLanding({maps:[map]},map,actor,portal,W,{publicOnly:true});if(result.error)return false;
 applyPortalLanding(actor,result);state.portalCooldown=.75;state.vy=0;state.grounded=false;return true;
}
// User quality is a ceiling in adaptive mode. Slow frames lower it after
// a sustained interval; recovery requires several seconds of headroom.
export function createPortalQualityController(){
 let key='',level=3,last=null,slow=0,fast=0,changedAt=-Infinity;
 return {select(raw,now,cpuMs=0,active=true){
  const v=normalizePortalVideo(raw),max=PORTAL_QUALITIES.indexOf(v.portalQuality),nextKey=JSON.stringify(v);
  if(key!==nextKey){key=nextKey;level=max;last=now;slow=fast=0;changedAt=now;}
  const elapsed=last===null?0:now-last;last=now;
  if(!v.portalAdaptive){level=max;return PORTAL_QUALITIES[level];}
  if(!active||elapsed<=0||elapsed>1000&&cpuMs<100){slow=fast=0;return PORTAL_QUALITIES[level];}
  const dt=Math.min(250,elapsed),cost=Math.max(elapsed,cpuMs),budget=1000/v.portalTargetFps;
  if(cost>budget*1.12){slow+=dt;fast=0;}else if(cost<budget*.76){fast+=dt;slow=Math.max(0,slow-dt);}else{slow=Math.max(0,slow-dt);fast=0;}
  if(slow>=550&&now-changedAt>=750&&level>0){level--;slow=fast=0;changedAt=now;}
  else if(fast>=4200&&now-changedAt>=4000&&level<max){level++;slow=fast=0;changedAt=now;}
  return PORTAL_QUALITIES[level];
 }};
}
