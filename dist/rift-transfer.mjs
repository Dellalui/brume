// A local, physical, two-sided MJ rift. The real camera remains at its
// last committed pose while the source-side approach is being presented.
export const RIFT_PREVIEW_MS=5000,RIFT_OPEN_MS=650,RIFT_CROSS_MS=480,RIFT_ARRIVAL_MS=820,RIFT_RADIUS=1.18;
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const copy=c=>({...c,fly:{...c.fly},anchor:c.anchor?{...c.anchor}:undefined});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const add=(a,b,t)=>({x:a.x+b.x*t,y:a.y+b.y*t,z:a.z+b.z*t});
export function riftAxes(c){
 const a=c.angle||0,t=clamp(c.tilt||0,-.995,.995),h=Math.sqrt(1-t*t),x=-(Math.cos(a)+Math.sin(a))/Math.SQRT2,z=-(Math.cos(a)-Math.sin(a))/Math.SQRT2;
 return {forward:{x:x*h,y:-t,z:z*h},right:{x:-z,y:0,z:x},up:{x:x*t,y:h,z:z*t}};
}
function planeAt(map,c,clear){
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
export function createRiftTransfer({clear,clip}){
 let state=null,serial=0,bookmark=null;
 const keys=new Set();
 function reset(clearReturn=true){state=null;keys.clear();if(clearReturn)bookmark=null;}
 const busy=()=>['opening','preview','crossing'].includes(state?.phase);
 function arm(map,direction,now,flightMs=12000){
  if(state||!finite(direction)||!Number.isFinite(now))return null;
  const id=++serial;state={id,map,phase:'flight',direction:{...direction},expires:now+clamp(flightMs,1000,30000)};return id;
 }
 function open(map,id,camera,target,now){
  if(camera.mode!=='fly'||!finite(camera.fly)||!finite(target.fly)||!clear(map,target.fly,target.fly))return false;
  const portal=planeAt(map,camera,clear);if(!portal)return false;
  state={id,map,phase:'opening',at:now,source:copy(camera),approach:copy(camera),target:copy(target),portal,last:now,readyAt:null,ready:false};keys.clear();return true;
 }
 function impact(map,id,point,direction,camera,now){
  if(state?.phase!=='flight'||state.id!==id||state.map!==map)return false;
  const landing=now<=state.expires&&findRiftLanding(map,point,finite(direction)?direction:state.direction,clear);
  const target=landing?{...copy(camera),followId:null,mode:'fly',fly:landing,anchor:{...landing},tilt:.16,roll:0}:null;
  if(!target||!open(map,id,camera,target,now)){reset(false);return false;}
  return true;
 }
 function openReturn(map,camera,now){
  if(state||bookmark?.map!==map||bookmark.level!==(map.editLevel||0))return false;
  if(!open(map,++serial,camera,bookmark.camera,now)){bookmark=null;return false;}
  return true;
 }
 function markReady(map,now,ready=true){
  if(state?.map!==map||!busy())return;
  state.ready=!!ready;
  if(ready){state.lastProof=now;if(state.phase==='preview'&&state.readyAt===null){state.readyAt=state.last=now;}}
 }
 const proof=(now)=>!!(state?.ready&&now-(state.lastProof??-Infinity)<600);
 function tick(map,now){
  if(!state)return null;
  if(state.map!==map){reset();return {cancelled:true};}
  if(state.phase==='flight'){if(now>=state.expires)reset(false);return null;}
  if(state.phase==='opening'){
   if(now-state.at>=RIFT_OPEN_MS){state.phase='preview';state.at=now;state.last=now;}
   return null;
  }
  if(state.phase==='arrival'){if(now-state.at>=RIFT_ARRIVAL_MS)reset(false);return null;}
  if(state.phase==='crossing'){
   if(now-state.at<RIFT_CROSS_MS)return null;
   // Recheck the real destination, never authorize a stale picture.
   if(!proof(now)||!clear(map,state.target.fly,state.target.fly)){reset(false);return {cancelled:true};}
   const target=copy(state.target);bookmark={map,level:map.editLevel||0,camera:copy(state.source)};
   state={id:state.id,map,phase:'arrival',at:now,exit:{center:add(target.fly,riftAxes(target).forward,-.35),pose:target}};keys.clear();return {camera:target};
  }
  if(state.readyAt===null){if(now-state.at>12000){reset(false);return {cancelled:true};}return null;}
  if(now-state.readyAt>=RIFT_PREVIEW_MS){reset(false);return {expired:true};}
  const dt=clamp((now-state.last)/1000,0,.05);state.last=now;
  const f=Number(keys.has('forward'))-Number(keys.has('back')),s=Number(keys.has('right'))-Number(keys.has('left')),u=Number(keys.has('up'))-Number(keys.has('down'));
  if(dt&&(f||s||u)){
   const c=state.approach,p=c.fly,{forward,right}=riftAxes(c),step=dt*(keys.has('boost')?12:5)/Math.max(1,Math.hypot(f,s,u));
   const to=add(add(add(p,forward,step*f),right,step*s),{x:0,y:1,z:0},step*u),next=clip(map,p,to);
   if(!finite(next))return null;
   const hit=riftCrossing(state.portal,p,next);
   if(hit){
    const near=add(hit,riftAxes(state.portal.pose).forward,-.26);
    if(!clear(map,near,near))return null;
    c.fly=near;c.anchor={...near};
    if(proof(now)){state.phase='crossing';state.at=now;keys.clear();}
   }else{c.fly={...next};c.anchor={...next};}
  }
  return null;
 }
 function look(dx,dy,controls){
  if(state?.phase!=='preview')return;
  const c=state.approach,speed=.0025*(controls.sensitivity||1);
  c.angle=((c.angle-dx*speed)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
  c.tilt=Math.sin(clamp(Math.asin(clamp(c.tilt,-1,1))+dy*speed*(controls.invertY?-1:1),-1.48,1.48));
 }
 function camera(map){return state?.map===map&&busy()?state.approach:null;}
 function visual(map,now){
  if(state?.map!==map)return null;
  if(busy())return {...state.portal,id:state.id,target:state.target,progress:state.phase==='opening'?clamp((now-state.at)/RIFT_OPEN_MS,0,1):1,warp:state.phase==='crossing'?clamp((now-state.at)/RIFT_CROSS_MS,0,1):0,arrival:false};
  if(state.phase==='arrival'){const progress=1-clamp((now-state.at)/RIFT_ARRIVAL_MS,0,1);return {...state.exit,id:state.id,arrival:true,progress,warp:progress};}
  return null;
 }
 return {arm,impact,openReturn,tick,markReady,look,camera,visual,reset,keys,busy,
  hasReturn:map=>bookmark?.map===map&&bookmark.level===(map.editLevel||0),
  get phase(){return state?.phase||'idle';},get active(){return !!state;},remaining(now){return state?.phase==='preview'?(state.readyAt===null?RIFT_PREVIEW_MS:Math.max(0,RIFT_PREVIEW_MS-now+state.readyAt)):0;},
  get ready(){return state?.phase==='preview'&&state.readyAt!==null&&state.ready;}
 };
}
