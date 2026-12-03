// The portal exit preserves its height. An unsupported character falls
// through free space, even in tactical combat, without horizontal input.
// No re-entry test here: falling out of a portal must not immediately
// bounce back through the same linked aperture.
import * as W from './world.mjs';
export const createPortalFall=()=>({vy:0,done:false});
export function advancePortalFall(map,actor,state,dt){
 if(state.done)return false;
 const base=actor.voxelZ,free=z=>W.actorSpaceFree(map,actor.x,actor.y,{...actor,voxelZ:z});
 if(!map.blocks||!Number.isFinite(base)||!free(base)){state.done=true;state.vy=0;return false;}
 dt=Math.min(.05,Math.max(0,Number(dt)||0));if(!dt)return false;
 state.vy=Math.max(-18,state.vy-18*dt);
 let z=base;const dz=state.vy*dt,steps=Math.max(1,Math.ceil(Math.abs(dz)/.04)),step=dz/steps;
 for(let i=0;i<steps;i++){
  if(free(z+step)){z+=step;continue;}
  // Find the contact without tunnelling through thin blocks or floors.
  let lo=0,hi=1;for(let j=0;j<12;j++){const t=(lo+hi)/2;if(free(z+step*t))lo=t;else hi=t;}
  z+=step*lo;state.vy=0;state.done=true;break;
 }
 if(state.done){const exact=W.surfaceNear(map,actor.x,actor.y,z,.002,actor.bodyHeight||actor.height||1.8);if(Number.isFinite(exact)&&free(exact))z=exact;}
 actor.voxelZ=z;return Math.abs(z-base)>1e-7;
}
