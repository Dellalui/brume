import {setRiftPreviewShield,markRiftPreviewShieldReady,clearRiftPreviewShield,shieldEntry} from './rift-shield.mjs';
// A local, physical, two-sided MJ rift. The real camera remains at its
// last committed pose while the source-side approach is being presented.
export const RIFT_PREVIEW_MS=10000,RIFT_OPEN_MS=220,RIFT_CROSS_MS=180,RIFT_ARRIVAL_MS=280,RIFT_RADIUS=1.18;
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const riftDuration=value=>Number.isFinite(Number(value))&&value!==''&&value!=null?clamp(Number(value),1,120):10;
export function riftVolumeOptions(raw={}){
 const n=(v,d,min,max)=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?clamp(Number(v),min,max):d;
 return {riftVolume:raw.riftVolume===true,riftVolumeRadius:n(raw.riftVolumeRadius,10,1,20),riftVolumeDuration:n(raw.riftVolumeDuration,25,1,120),riftVolumeOutgoing:raw.riftVolumeOutgoing!==false,riftVolumeProtect:raw.riftVolumeProtect!==false,riftVolumeIncoming:raw.riftVolumeIncoming===true,riftVolumePersist:raw.riftVolume===true&&raw.riftVolumeShared!==false||raw.riftVolumePersist===true,riftVolumeShared:raw.riftVolume===true&&raw.riftVolumeShared!==false};
}
const copy=c=>({...c,fly:{...c.fly},anchor:c.anchor?{...c.anchor}:undefined});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const add=(a,b,t)=>({x:a.x+b.x*t,y:a.y+b.y*t,z:a.z+b.z*t});
export function riftAxes(c){
 const a=c.angle||0,t=clamp(c.tilt||0,-.995,.995),h=Math.sqrt(1-t*t),x=-(Math.cos(a)+Math.sin(a))/Math.SQRT2,z=-(Math.cos(a)-Math.sin(a))/Math.SQRT2;
 return {forward:{x:x*h,y:-t,z:z*h},right:{x:-z,y:0,z:x},up:{x:x*t,y:h,z:z*t}};
}
export function riftPlaneAt(map,c,clear){
 const {forward}=riftAxes(c);
 for(const d of [1.65,1.25,.95,.65]){
  const center=add(c.fly,forward,d);
  if(clear(map,c.fly,center))return {center,eye:{...c.fly},pose:copy(c),radius:RIFT_RADIUS};
 }
 return null;
}
export function findRiftLanding(map,point,direction,clear){
 if(!finite(point)||!finite(direction))return null;
 const n=Math.hypot(direction.x,direction.y,direction.z);if(n<1e-8)return null;
 const p={x:point.x,y:point.z,z:point.y},d={x:direction.x/n,y:direction.z/n,z:direction.y/n};
 for(const [back,lift] of [[1.05,.25],[1.65,.45],[.8,1.05],[0,1.6],[0,2.4],[2.5,1.2]]){
  const q={x:p.x-d.x*back,y:p.y-d.y*back+lift,z:p.z-d.z*back};
  if(clear(map,q,q))return q;
 }
 return null;
}
// Intersection with the FIXED aperture plane, from the front only.
export function riftCrossing(portal,from,to){
 const n=riftAxes(portal.pose).forward,a=dot(sub(from,portal.center),n),b=dot(sub(to,portal.center),n);
 if(!(a<0&&b>=0&&b>a))return null;
 const at=add(from,sub(to,from),-a/(b-a)),r=sub(at,portal.center);
 return dot(r,r)<=(portal.radius-.19)**2?at:null;
}
// Same world-axis translation on both sides; no hidden rotation or scaling.
export function translateRiftVolume(point,source,destination){return add(destination,sub(point,source),1);}
export function riftVolumeExit(center,radius,from,to){
 if(!finite(center)||!finite(from)||!finite(to)||!(radius>0))return null;
 const a=sub(from,center),b=sub(to,center),d=sub(to,from),rr=radius*radius;
 if(dot(a,a)>rr+1e-7||dot(b,b)<rr-1e-7)return null;
 const aa=dot(d,d),bb=dot(a,d),cc=dot(a,a)-rr;if(aa<1e-12)return null;
 const disc=bb*bb-aa*cc;if(disc<0)return null;
 const t=(-bb+Math.sqrt(disc))/aa;if(t< -1e-7||t>1+1e-7)return null;
 return add(from,d,clamp(t,0,1));
}
// Ground-targeted spheres should preserve the camera's clearance above the
// source floor. Keep the impact column and a single rigid translation.
// Explicit airborne destinations and obstructed aligned poses keep the
// original collision-checked landing.
export function alignRiftLandingToFloor(map,source,landing,surface,clear){
 if(!finite(source)||!finite(landing)||typeof surface!=='function')return landing;
 const a=surface(map,source),b=surface(map,landing);
 if(!Number.isFinite(a)||!Number.isFinite(b))return landing;
 const clearance=source.y-a,targetClearance=landing.y-b;
 if(clearance<.19||clearance>2.5||targetClearance<.19||targetClearance>2.5)return landing;
 const aligned={...landing,y:b+clearance};
 return clear(map,aligned,aligned)?aligned:landing;
}
export function createRiftTransfer({clear,clip,surface=null}){
 let state=null,serial=0;
 const keys=new Set(),protectionOwner={};
 function reset(){clearRiftPreviewShield(protectionOwner);state=null;keys.clear();}
 const busy=()=>state?.phase==='crossing';
 const opened=()=>state?.phase==='opening'||state?.phase==='preview';
 function arm(map,direction,now,flightMs=12000,settings={}){
  if(state||!finite(direction)||!Number.isFinite(now))return null;
  const id=++serial,volume=riftVolumeOptions(settings);state={id,map,phase:'flight',direction:{...direction},volume,duration:(volume.riftVolume?volume.riftVolumeDuration:riftDuration(settings.riftDuration))*1000,expires:now+clamp(flightMs,1000,30000)};return id;
 }
 function impact(map,id,point,direction,camera,now){
  if(state?.phase!=='flight'||state.id!==id||state.map!==map)return false;
  let landing=now<=state.expires&&findRiftLanding(map,point,finite(direction)?direction:state.direction,clear);
  if(landing&&state.volume.riftVolume)landing=alignRiftLandingToFloor(map,camera.fly,landing,surface,clear);
  const target=landing?{...copy(camera),followId:null,mode:'fly',fly:landing,anchor:{...landing},tilt:.16,roll:0}:null;
  const volume=state.volume;
  const portal=target&&camera.mode==='fly'&&finite(camera.fly)&&(volume.riftVolume?{center:{...camera.fly},eye:{...camera.fly},pose:copy(camera),radius:volume.riftVolumeRadius,spherical:true}:riftPlaneAt(map,camera,clear));
  if(!portal){reset();return false;}
  state={id,map,phase:'opening',at:now,target,portal,volume,duration:state.duration,readyAt:null,ready:false};
  if(portal.spherical)setRiftPreviewShield(protectionOwner,map,map.editLevel||0,{x:portal.center.x,y:portal.center.z,z:portal.center.y},portal.radius,{outgoing:volume.riftVolumeOutgoing,incoming:volume.riftVolumeProtect,shared:volume.riftVolumeShared,transferIncoming:volume.riftVolumeIncoming,destination:{x:landing.x,y:landing.z,z:landing.y}});return true;
 }
 function markReady(map,now,ready=true){
  if(state?.map!==map||!(opened()||busy()))return;
  state.ready=!!ready;if(state.portal.spherical)markRiftPreviewShieldReady(protectionOwner,ready||state.volume.riftVolumePersist&&state.readyAt!==null);
  if(ready){state.lastProof=now;if(state.readyAt===null)state.readyAt=now;}
 }
 const proof=now=>!!(state?.ready&&now-(state.lastProof??-Infinity)<600);
 // Movement is driven by the normal editor navigation loop. Only the
 // segment that intersects this aperture is consumed. Looking away,
 // walking around it, or expiration never resets the actual camera.
 function tryMove(map,from,to,now,camera=null){
  if(state?.map!==map||!opened()||!finite(from)||!finite(to))return null;
  if(state.portal.spherical){
   const {center,radius}=state.portal,offset=sub(from,center),d2=dot(offset,offset),rr=radius*radius;
   const enteringAtSeam=state.volume.riftVolumePersist&&Math.abs(d2-rr)<=1e-7&&dot(offset,sub(to,from))<0;
   const inside=d2<=rr+1e-7&&!enteringAtSeam;
   const entryT=!inside&&state.volume.riftVolumePersist?shieldEntry({center,radius},from,to):null;
   const hit=inside?riftVolumeExit(center,radius,from,to):entryT===null?null:add(from,sub(to,from),entryT);if(!hit)return null;
   // The source owns the segment up to the seam. The destination owns
   // the remainder, exactly like the standard planar portal.
   const radial=sub(hit,center),near=add(center,radial,(radius+(inside?-.01:.01))/radius);
   if(!clear(map,from,hit)){const stopped=clip?.(map,from,hit);return {position:stopped||from,crossing:false,blocked:true};}
   const ready=proof(now)&&state.readyAt!==null&&now-state.readyAt<state.duration&&now-state.at>=RIFT_OPEN_MS;
   if(!ready)return {position:clear(map,from,near)?near:from,crossing:false,waiting:true};
   const entry=translateRiftVolume(hit,center,state.target.fly),wanted=translateRiftVolume(to,center,state.target.fly);
   const exit=clear(map,entry,entry)?(clip?clip(map,entry,wanted):(clear(map,entry,wanted)?wanted:entry)):null;
   if(!exit||!finite(exit)||!clear(map,exit,exit))return {position:clear(map,from,near)?near:from,crossing:false,blocked:true};
   const arrival={...copy(camera?.fly?camera:state.portal.pose),mode:'fly',followId:null,fly:exit,anchor:{...exit}};
   // Commit in the same navigation tick, without the legacy warp or key reset.
   const persistent=state.volume.riftVolumePersist;
   if(persistent){state.detached=true;}else{clearRiftPreviewShield(protectionOwner);state=null;}
   return {position:exit,camera:arrival,crossing:true,seamless:true,persistent};
  }
  const hit=riftCrossing(state.portal,from,to);if(!hit)return null;
  const near=add(hit,riftAxes(state.portal.pose).forward,-.26);
  if(!clear(map,from,near)||!clear(map,near,near))return {position:from,crossing:false};
  const ready=proof(now)&&state.readyAt!==null&&now-state.readyAt<state.duration&&now-state.at>=RIFT_OPEN_MS;
  if(ready){state.phase='crossing';state.at=now;}
  return {position:near,crossing:ready};
 }
 function tick(map,now){
  if(!state)return null;
  if(state.map!==map){reset();return {cancelled:true};}
  if(state.phase==='flight'){if(now>=state.expires)reset();return null;}
  if(state.phase==='opening'&&now-state.at>=RIFT_OPEN_MS)state.phase='preview';
  if(state.phase==='arrival'){if(now-state.at>=RIFT_ARRIVAL_MS)reset();return null;}
  if(state.phase==='crossing'){
   if(now-state.at<RIFT_CROSS_MS)return null;
   // Proof is still required, but a full-quality recapture is not a
   // prerequisite every frame during the very short transition.
   const destination=state.crossTarget||state.target;
   if(!proof(now)||!clear(map,destination.fly,destination.fly)){reset();return {cancelled:true};}
   const target=copy(destination);clearRiftPreviewShield(protectionOwner);
   state={id:state.id,map,phase:'arrival',at:now,exit:state.portal.spherical?{}:{center:add(target.fly,riftAxes(target).forward,-.35),pose:target}};return {camera:target};
  }
  if(state.readyAt===null){if(now-state.at>15000){reset();return {cancelled:true};}return null;}
  if(now-state.readyAt>=state.duration){reset();return {expired:true};}
  return null;
 }
 function visual(map,now){
  if(state?.map!==map)return null;
  if(opened()||busy())return {...state.portal,id:state.id,target:state.target,shared:state.volume?.riftVolumeShared===true,outgoing:state.volume?.riftVolumeOutgoing,incoming:state.volume?.riftVolumeIncoming,protect:state.volume?.riftVolumeProtect,obstacles:state.volume?.riftVolumeShared?'dark':'black',progress:state.phase==='opening'?clamp((now-state.at)/RIFT_OPEN_MS,0,1):1,warp:busy()?clamp((now-state.at)/RIFT_CROSS_MS,0,1):0,arrival:false};
  if(state.phase==='arrival'){const progress=1-clamp((now-state.at)/RIFT_ARRIVAL_MS,0,1);return {...state.exit,id:state.id,arrival:true,progress,warp:progress};}
  return null;
 }
 return {arm,impact,tick,tryMove,markReady,visual,reset,keys,busy,opened,acceptsImpact:(map,id)=>state?.phase==='flight'&&state.map===map&&state.id===id,
  distanceToBoundary(map,point){return state?.map===map&&state.portal?.spherical&&finite(point)?Math.abs(state.portal.radius-Math.sqrt(dot(sub(point,state.portal.center),sub(point,state.portal.center)))):null;},
  contains(map,point){return state?.map===map&&state.portal?.spherical&&finite(point)&&dot(sub(point,state.portal.center),sub(point,state.portal.center))<=state.portal.radius**2;},
  get persistent(){return !!state?.portal?.spherical&&!!state.volume?.riftVolumePersist;},get detached(){return !!state?.detached;},
  get spherical(){return !!state?.portal?.spherical;},get outgoing(){return !!state?.volume?.riftVolumeOutgoing;},
  get phase(){return state?.phase||'idle';},get active(){return !!state;},remaining(now){return opened()?(state.readyAt===null?state.duration:Math.max(0,state.duration-now+state.readyAt)):0;},
  get ready(){return opened()&&state.readyAt!==null&&state.ready;}
 };
}

// Start on the first presented frame, not before a potentially slow scene
// handoff. This warp is purely visual and does not lock navigation.
export function createRiftWarp(){let pending=false,at=null;return {start(){pending=true;at=null;},reset(){pending=false;at=null;},get active(){return pending||at!==null;},sample(now){if(pending){pending=false;at=now;}if(at===null)return null;const t=clamp((now-at)/RIFT_ARRIVAL_MS,0,1);if(t>=1){at=null;return null;}return {arrival:true,warp:1-t};}};}
