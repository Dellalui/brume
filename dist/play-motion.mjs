// Shared deterministic exploration ticks. Clients send controls, never a
// position or elapsed time. The MJ replays the same fixed steps and publishes
// a pose together with its acknowledgement; visual correction is local only.
import * as W from './world.mjs';
import {walkPlayer,headingFromCamera} from './player-control.mjs';
import {WALK_DT,WALK_PACKET,WALK_WINDOW,validWalkStream} from './play-protocol.mjs';
export const walkPose=o=>({x:o.x,y:o.y,voxelZ:o.voxelZ,facing:o.facing||0});
export function putWalkPose(o,p){o.x=p.x;o.y=p.y;o.facing=p.facing;if(p.voxelZ===undefined)delete o.voxelZ;else o.voxelZ=p.voxelZ;return o;}
export const walkMotion=(s={},id=null)=>({id,vy:Number.isFinite(s?.vy)?W.clamp(s.vy,-18,6.4):0,grounded:s?.grounded===true,crouched:s?.crouched===true,jumpHeld:s?.jumpHeld===true,portalCooldown:Number.isFinite(s?.portalCooldown)?W.clamp(s.portalCooldown,0,.75):0});
const samePose=(a,b)=>a&&b&&a.x===b.x&&a.y===b.y&&a.voxelZ===b.voxelZ&&a.facing===b.facing;
export function applyWalkFrame(map,actor,frame,motion,collisionIndex=null){
 const before=walkPose(actor);
 walkPlayer(map,actor,frame.angle,frame.forward,frame.side,WALK_DT,3.5,motion,{jump:frame.jump,crouch:frame.crouch,sprint:frame.sprint},collisionIndex);
 actor.facing=headingFromCamera(frame.angle);
 return !samePose(before,walkPose(actor));
}
const z=(p,map,o)=>p.voxelZ??W.terrainSurface({...o,x:p.x,y:p.y,voxelZ:undefined},map);
const angleDistance=(a,b)=>Math.abs(W.mod(a-b+Math.PI,W.TAU)-Math.PI);
export function createWalkPrediction(){
 let stream=null,seq=0,ack=0,accepted=0,pending=[],sim=null,motion=null,previous=null,acc=0,lastTime=null,baseKey='',correction={x:0,y:0,z:0},visual=null,blocked=false;
 function reset(){stream=null;seq=ack=accepted=0;pending=[];sim=motion=previous=visual=null;acc=0;lastTime=null;baseKey='';correction={x:0,y:0,z:0};blocked=false;}
 function reconcile(map,actor,network,geometryChanged=false){
  if(!network||!validWalkStream(network.stream)){reset();return;}
  const incomingAck=Number.isSafeInteger(network.ack)?network.ack:0,incomingAccepted=Math.max(incomingAck,Number.isSafeInteger(network.accepted)?network.accepted:0);
  const fresh=stream!==network.stream||!sim||incomingAck<ack||incomingAccepted>seq;
  if(fresh){reset();stream=network.stream;seq=incomingAccepted;ack=incomingAck;accepted=incomingAccepted;}
  else{ack=incomingAck;accepted=Math.max(accepted,incomingAccepted,ack);pending=pending.filter(f=>f.seq>ack);}
  const stateMotion=walkMotion(network.motion,actor.id),key=JSON.stringify([walkPose(actor),stateMotion,ack]);
  if(!fresh&&!geometryChanged&&baseKey===key){const pose=walkPose(sim);Object.assign(sim,actor);putWalkPose(sim,pose);return;}
  const before=sim?walkPose(sim):null,oldVisual=visual;
  sim={...actor};motion=stateMotion;
  for(const frame of pending)applyWalkFrame(map,sim,frame,motion);
  const after=walkPose(sim);baseKey=key;
  if(fresh||!samePose(before,after)){
   previous=after;
   if(!fresh&&!geometryChanged&&oldVisual){
    const dx=oldVisual.x-after.x,dy=oldVisual.y-after.y,dz=z(oldVisual,map,sim)-z(after,map,sim);
    // Small network corrections fade quickly. A teleport or a real collision
    // disagreement must not leave the camera drifting through a solid wall.
    correction=Math.hypot(dx,dy,dz)<=.45?{x:dx,y:dy,z:dz}:{x:0,y:0,z:0};
   }else correction={x:0,y:0,z:0};
  }
  if(fresh)visual=after;
 }
 function advance(map,controls,time){
  if(!sim||!stream)return false;
  const dt=lastTime===null?0:Math.min(.1,Math.max(0,(time-lastTime)/1000));lastTime=time;
  const needs=()=>!!(controls.forward||controls.side||controls.jump||motion.jumpHeld||!motion.grounded||motion.crouched!==!!controls.crouch||angleDistance(sim.facing||0,headingFromCamera(controls.angle))>.0005);
  acc+=dt;let changed=false;
  while(acc>=WALK_DT){
   acc-=WALK_DT;previous=walkPose(sim);
   if(blocked||pending.length>=WALK_WINDOW){acc=0;break;}
   if(!needs()){acc=0;break;}
   const frame={seq:++seq,angle:W.mod(controls.angle,W.TAU),forward:controls.forward,side:controls.side,jump:!!controls.jump,crouch:!!controls.crouch,sprint:!!controls.sprint};
   pending.push(frame);changed=applyWalkFrame(map,sim,frame,motion)||changed;
    if(motion.portalCooldown===.75)previous=walkPose(sim);
  }
  const p=previous||walkPose(sim),q=walkPose(sim),t=W.clamp(acc/WALK_DT,0,1),blend=Math.exp(-dt*20);
  correction.x*=blend;correction.y*=blend;correction.z*=blend;
  visual={x:p.x+(q.x-p.x)*t+correction.x,y:p.y+(q.y-p.y)*t+correction.y,voxelZ:z(p,map,sim)+(z(q,map,sim)-z(p,map,sim))*t+correction.z,facing:headingFromCamera(controls.angle)};
  const active=!blocked&&pending.length<WALK_WINDOW&&needs();
  const settling=!samePose(p,q)&&t<1||Math.hypot(correction.x,correction.y,correction.z)>.002;
  if(!active&&!settling&&!changed)lastTime=null;
  return active||settling||changed;
 }
 return {reset,reconcile,advance,pause(){lastTime=null;acc=0;},get pose(){return visual;},get motion(){return motion;},get stream(){return stream;},get pending(){return pending.length;},get ack(){return ack;},packet(){if(!stream||blocked)return null;const frames=pending.filter(f=>f.seq>accepted).slice(0,WALK_PACKET);return frames.length?{kind:'walk',stream,frames}:null;},confirm(response){if(response?.stream===stream&&Number.isSafeInteger(response.accepted))accepted=Math.max(accepted,response.accepted);},block(){blocked=true;},get enabled(){return !!stream&&!!sim;}};
}
