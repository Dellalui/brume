// Local MJ flight transfer. No world mutation until a validated commit.
// Coordinates follow the renderer: x/z horizontal, y vertical.
export const RIFT_PREVIEW_MS=5000,RIFT_OPEN_MS=360,RIFT_ARRIVAL_MS=760;
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const copyCamera=c=>({...c,fly:{...c.fly},anchor:c.anchor?{...c.anchor}:undefined});
const axes=c=>{
 const a=c.angle||0,t=clamp(c.tilt||0,-1,1),h=Math.sqrt(Math.max(0,1-t*t)),x=-(Math.cos(a)+Math.sin(a))/Math.SQRT2,z=-(Math.cos(a)-Math.sin(a))/Math.SQRT2;
 return {x:x*h,y:-t,z:z*h,hx:x,hz:z};
};
function portalAt(c,distance=1.65){
 const a=axes(c),p=c.fly;
 return {center:{x:p.x+a.x*distance,y:p.y+a.y*distance,z:p.z+a.z*distance},eye:{...p}};
}
export function findRiftLanding(map,point,direction,clear){
 if(!finite(point)||!finite(direction))return null;
 const n=Math.hypot(direction.x,direction.y,direction.z);if(n<1e-8)return null;
 const p={x:point.x,y:point.z,z:point.y},d={x:direction.x/n,y:direction.z/n,z:direction.y/n};
 // Back off the contact surface first, including wall/ceiling hits.
 for(const [back,lift] of [[1.05,.25],[1.65,.45],[.8,1.05],[0,1.6],[0,2.4],[2.5,1.2]]){
  const q={x:p.x-d.x*back,y:p.y-d.y*back+lift,z:p.z-d.z*back};
  if(clear(map,q,q))return q;
 }
 return null;
}
export function createRiftTransfer({clear,clip}){
 let state=null,serial=0;
 const keys=new Set();
 const reset=()=>{state=null;keys.clear();};
 const busy=()=>state?.phase==='opening'||state?.phase==='preview';
 function arm(map,direction,now,flightMs=12000){
  if(state||!finite(direction)||!Number.isFinite(now))return null;
  const id=++serial;state={id,map,phase:'flight',direction:{...direction},expires:now+clamp(flightMs,1000,30000)};return id;
 }
 function impact(map,id,point,direction,camera,now){
  if(state?.phase!=='flight'||state.id!==id||state.map!==map)return false;
  if(now>state.expires||camera.mode!=='fly'||!finite(camera.fly)){reset();return false;}
  const landing=findRiftLanding(map,point,finite(direction)?direction:state.direction,clear);
  if(!landing){reset();return false;}
  const source=copyCamera(camera),target={...copyCamera(camera),followId:null,mode:'fly',fly:landing,anchor:{...landing},tilt:.16,roll:0};
  state={id,map,phase:'opening',at:now,source,target,portal:portalAt(source),last:now,readyAt:null};keys.clear();return true;
 }
 function finish(map,now){
  if(state?.phase!=='preview'||state.map!==map||state.readyAt===null)return null;
  const target=copyCamera(state.target);
  if(!clear(map,target.fly,target.fly)){reset();return {cancelled:true};}
  const p=portalAt(target,1.35);
  state={id:state.id,map,phase:'arrival',at:now,portal:p};
  keys.clear();return {camera:target};
 }
 function tick(map,now){
  if(!state)return null;
  if(state.map!==map){reset();return {cancelled:true};}
  if(state.phase==='flight'){if(now>=state.expires)reset();return null;}
  if(state.phase==='opening'){
   if(now-state.at>=RIFT_OPEN_MS){state.phase='preview';state.at=now;state.last=now;}
   return null;
  }
  if(state.phase==='arrival'){if(now-state.at>=RIFT_ARRIVAL_MS)reset();return null;}
  if(state.readyAt===null){if(now-state.at>12000){reset();return {cancelled:true};}return null;}
  if(now-state.readyAt>=RIFT_PREVIEW_MS)return finish(map,now);
  const dt=clamp((now-state.last)/1000,0,.05);state.last=now;
  const f=Number(keys.has('forward'))-Number(keys.has('back')),s=Number(keys.has('right'))-Number(keys.has('left')),u=Number(keys.has('up'))-Number(keys.has('down'));
  if(dt&&(f||s||u)){
   const c=state.target,p=c.fly,a=axes(c),step=dt*(keys.has('boost')?12:5)/Math.max(1,Math.hypot(f,s,u));
   const to={x:p.x+step*(a.hx*f-a.hz*s),y:p.y+step*u,z:p.z+step*(a.hz*f+a.hx*s)},next=clip(map,p,to);
   if(finite(next)){c.fly={...next};c.anchor={...next};}
  }
  return null;
 }
 function markReady(map,now){if(state?.map===map&&state.phase==='preview'&&state.readyAt===null){state.readyAt=state.last=now;}}
 function look(dx,dy,controls){
  if(state?.phase!=='preview')return;
  const c=state.target,speed=.0025*(controls.sensitivity||1);
  c.angle=((c.angle-dx*speed)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
  c.tilt=Math.sin(clamp(Math.asin(clamp(c.tilt,-1,1))+dy*speed*(controls.invertY?-1:1),-1.48,1.48));
 }
 function camera(map){return state?.map===map?(state.phase==='opening'?state.source:state.phase==='preview'?state.target:null):null;}
 function visual(map,now){
  if(state?.map!==map)return null;
  if(state.phase==='opening')return {...state.portal,progress:clamp((now-state.at)/RIFT_OPEN_MS,0,1),arrival:false};
  if(state.phase==='arrival')return {...state.portal,progress:clamp((now-state.at)/RIFT_ARRIVAL_MS,0,1),arrival:true};
  return null;
 }
 return {arm,impact,tick,markReady,finish,look,camera,visual,reset,keys,busy,
  get phase(){return state?.phase||'idle';},get active(){return !!state;},remaining(now){return state?.phase==='preview'?(state.readyAt===null?RIFT_PREVIEW_MS:Math.max(0,RIFT_PREVIEW_MS-now+state.readyAt)):0;},
  get ready(){return state?.phase==='preview'&&state.readyAt!==null;}
 };
}
