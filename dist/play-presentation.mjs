// Presentation never mutates authoritative movement or persistence.
import * as W from './world.mjs';
import {PLAY_INTERPOLATION_MAX_MS,PLAY_FLIGHT_LINGER_MS,PLAY_FLIGHT_TERMINAL_MS,WALK_DT,validPoint} from './play-protocol.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function actorRenderPose(o,map){const p=W.center(o);return {x:p.x,y:p.y,z:W.elevation(o,map),facing:o.facing||0};}
const changed=(a,b)=>a.x!==b.x||a.y!==b.y||a.z!==b.z||a.facing!==b.facing;
function lerpPose(a,b,t){return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,facing:a.facing+(W.mod(b.facing-a.facing+Math.PI,W.TAU)-Math.PI)*t};}
function samplePose(entry,now){
 let from=entry.from,at=entry.at;
 for(const node of entry.nodes){if(now<=node.at)return lerpPose(from,node.pose,clamp((now-at)/Math.max(.001,node.at-at),0,1));from=node.pose;at=node.at;}
 return from;
}
export function createRemotePresentation(){
 const entries=new Map();let map=null;
 function reset(next=null){map=next;entries.clear();}
 function push(next,id,before,path,now,legacy=false){
  if(next!==map)reset(next);
  if(!path.length||!path.some((p,i)=>changed(i?path[i-1]:before,p)))return;
  const after=path.at(-1),last=entries.get(id),continuous=last&&now-last.received<160&&!changed(last.nodes.at(-1).pose,before);
  const from=continuous?samplePose(last,now):before;
  if(Math.hypot(after.x-from.x,after.y-from.y,after.z-from.z)>1.5){entries.delete(id);return;}
  // Append to the existing simulation timeline. A packet arriving early
  // must not repeatedly restart and stretch the same unfinished step.
  const nodes=continuous?last.nodes.filter(n=>n.at>now).map(n=>({...n})):[];
  let at=nodes.at(-1)?.at??now;
  for(const pose of path){at+=legacy?PLAY_INTERPOLATION_MAX_MS:WALK_DT*1000;nodes.push({pose,at});}
  const max=legacy?PLAY_INTERPOLATION_MAX_MS:60,span=at-now;
  if(span>max)for(const n of nodes)n.at=now+(n.at-now)*max/span;
  entries.set(id,{from,at:now,received:now,nodes});
 }
 return {reset,push(next,id,before,after,now){push(next,id,before,[after],now,true);},pushBatch(next,id,before,path,now){push(next,id,before,path,now);},sample(next,now){
  if(next!==map)reset(next);const poses=new Map();
  for(const [id,e]of entries){const end=e.nodes.at(-1).at;if(now>=end){if(now-e.received>160)entries.delete(id);continue;}poses.set(id,samplePose(e,now));}
  return poses;
 },remove(id){entries.delete(id);}};
}
// Send only visual fields, never damage recipes, collision targets or MJ metadata.
const color=(v,fallback='#ffb05b')=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:fallback;
const num=(v,d,min,max)=>Number.isFinite(v)?clamp(v,min,max):d;
const level=v=>Number.isFinite(v)?clamp(Math.round(v),0,1000):0;
const point=p=>({x:p.x,y:p.y,z:p.z});
export function packLiveImpacts(input){
 if(!Array.isArray(input))return [];
 return input.slice(0,64).flatMap(e=>{
  if(!e||typeof e.id!=='string'||e.id.length>120||!validPoint(e.position)||!['flight','impact','charge'].includes(e.phase)||!e.config||e.secret||e.visible===false)return [];
  const c=e.config,config={id:typeof c.id==='string'&&/^[a-z0-9_-]{1,32}$/i.test(c.id)?c.id:'blast',color:color(c.color),flightColor:color(c.flightColor,color(c.color)),radius:num(c.radius,1,.05,480),visualScale:num(c.visualScale,1,.05,8),widthScale:num(c.widthScale,1,.1,8),heightScale:num(c.heightScale,1,.1,8),lift:num(c.lift,0,0,32),flightSize:num(c.flightSize,1,.05,5),trailLength:num(c.trailLength,5,0,30),strength:num(c.strength,1,0,5),duration:num(c.duration,3,.016,3600),...(c.id==='debris'?{debrisCount:Math.round(num(c.debrisCount,1,1,96)),debrisStyle:['classic','heavy','wide','scorch','strike','fracture','arcane','collapse','surface'].includes(c.debrisStyle)?c.debrisStyle:'classic'}:{}),shape:typeof c.shape==='string'&&/^[a-z0-9_-]{1,32}$/i.test(c.shape)?c.shape:'sphere',flightStyle:['orb','ribbon','beads','bare'].includes(c.flightStyle)?c.flightStyle:'orb',visualQuality:c.visualQuality==='high'?'high':'auto',...(e.phase==='impact'&&c.shakeEnabled===true?{shakeEnabled:true,shakeIntensity:num(c.shakeIntensity,1.2,0,5),shakeDuration:num(c.shakeDuration,.7,.05,4),shakeRange:num(c.shakeRange,32,1,160),shakeFrequency:num(c.shakeFrequency,14,1,30),shakeTravel:num(c.shakeTravel,0,0,3)}:{})};
  return [{id:e.id,position:point(e.position),tail:validPoint(e.tail)?point(e.tail):point(e.position),phase:e.phase,level:level(e.level),age:num(e.age,0,0,3600),...(e.phase==='flight'?{flightFinished:e.flightFinished===true,flightSample:Number.isSafeInteger(e.flightSample)?clamp(e.flightSample,0,1e9):0}:{}),config}];
 });
}
export function packLiveEffects(input,sourceNow,receivedNow){
 if(!Array.isArray(input)||!Number.isFinite(sourceNow))return [];
 return input.slice(0,48).flatMap(e=>{
  if(!e||typeof e.id!=='string'||e.id.length>120||!Object.hasOwn(W.FX,e.kind)||!Number.isFinite(e.x)||!Number.isFinite(e.y)||Math.abs(e.x)>1e7||Math.abs(e.y)>1e7||e.visible===false||e.secret)return [];
  const remaining=e.endsAt==null?null:Number(e.endsAt)-sourceNow;
  if(remaining!==null&&(!Number.isFinite(remaining)||remaining<=0))return [];
  return [{id:e.id,kind:e.kind,x:e.x,y:e.y,level:level(e.level),color:color(e.color,W.FX[e.kind].color),size:num(e.size,1,.2,12),widthScale:num(e.widthScale,1,.1,8),heightScale:num(e.heightScale,1,.1,8),lift:num(e.lift,0,0,32),speed:num(e.speed,1,.1,3),density:num(e.density,1,.2,3),visible:true,createdAt:receivedNow-Math.max(0,sourceNow-(Number(e.createdAt)||sourceNow)),endsAt:remaining===null?null:receivedNow+Math.min(300000,remaining)}];
 });
}
export function ageLiveImpacts(input,elapsed){
 return input.flatMap(e=>{const age=e.age+Math.max(0,elapsed)/1000;return (e.phase!=='flight'?age>=e.config.duration:age*1000>=(e.flightFinished?PLAY_FLIGHT_TERMINAL_MS:PLAY_FLIGHT_LINGER_MS))?[]:[{...e,age}];});
}
// Keep completed impacts, plus the final confirmed projectile segment,
// across HTTP snapshots. Never extend the life of a repeated sample.
export function createLiveImpactFeed(){
 const entries=new Map();
 function snapshot(now){
  const out=[];for(const [id,e]of entries){const age=Math.max(0,(now-e.started)/1000);
   if(e.event.phase!=='flight'?age>=e.event.config.duration:age*1000>=(e.event.flightFinished?PLAY_FLIGHT_TERMINAL_MS:PLAY_FLIGHT_LINGER_MS)){entries.delete(id);continue;}
   out.push({...e.event,age});
  }return out;
 }
 return {clear(){entries.clear();},update(input,now){
  snapshot(now);const seen=new Set();
  for(const raw of packLiveImpacts(input)){seen.add(raw.id);const old=entries.get(raw.id);const event=raw.phase==='impact'?{...raw,config:{...raw.config,duration:Math.max(.25,raw.config.duration)}}:raw;
   const same=old?.event.phase===event.phase&&(event.phase!=='flight'||old.event.flightSample===event.flightSample&&old.event.flightFinished===event.flightFinished);
   const started=same?Math.min(old.started,now-event.age*1000):now-event.age*1000;
   entries.set(event.id,{event,at:now,started});
  }
  for(const [id,e]of entries)if((e.event.phase==='charge'||e.event.phase==='flight'&&!e.event.flightFinished)&&!seen.has(id))entries.delete(id);
  while(entries.size>64)entries.delete(entries.keys().next().value);
  return snapshot(now);
 },snapshot};
}
export function visibleLiveEffects(map,actor,room,now,walls){
 const eye=W.center(actor),z=W.elevation(actor,map)+W.eyeHeight(actor),range=Math.max(1,Math.min(96,actor.vision?.far??64)),actorLevel=W.levelOf(actor);
 const inView=(p,l)=>l===actorLevel&&W.activeCell(map,p.x,p.y)&&!map.fog?.includes(W.cellKey(p.x,p.y))&&Math.hypot(p.x-eye.x,p.y-eye.y,p.z-z)<=range;
 const visible=(p,l)=>inView(p,l)&&W.terrainLineClear(map,eye,p,z,p.z)&&!W.sightHit(map,eye,p,walls,actor.id,z,p.z);
 // A projectile collision often sits exactly on or fractionally inside an
 // opaque voxel. Test the exposed surface on the observer side instead of
 // discarding the whole explosion. Never disclose a hidden impact origin.
 function exposed(p,l){
  if(!inView(p,l))return null;if(visible(p,l))return p;
  const dx=eye.x-p.x,dy=eye.y-p.y,dz=z-p.z,d=Math.hypot(dx,dy,dz)||1;
  for(const n of [.04,.15,.35]){const q={x:p.x+dx/d*n,y:p.y+dy/d*n,z:p.z+dz/d*n};if(visible(q,l))return q;}
  for(const n of [.1,.35]){const q={...p,z:p.z+n};if(visible(q,l))return q;}
  return null;
 }
 const effects=(room.effectsVisible===false?[]:room.effects||[]).filter(e=>(e.endsAt===null||e.endsAt>now)&&visible({x:e.x,y:e.y,z:W.elevation({x:e.x-.5,y:e.y-.5,w:1,d:1,level:e.level},map)+.1},e.level));
 const active=room.impactFeed?room.impactFeed.snapshot(now):ageLiveImpacts(room.impacts||[],now-(room.impactAt??now));
 const impacts=active.flatMap(e=>{
  if(e.phase!=='flight'){const p=exposed(e.position,e.level);return p?[{...e,position:p,tail:p}]:[];}
  // Only release a contiguous visible portion of the already travelled path.
  // Never transmit the planned target or an unseen part of the trail.
  if(e.level!==actorLevel)return [];
  const a=e.tail,b=e.position,d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),n=Math.max(1,Math.min(48,Math.ceil(d/.35)));let head=null,tail=null;
  for(let i=n;i>=0;i--){const t=i/n,q={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};const p=i===n&&e.flightFinished?exposed(q,e.level):visible(q,e.level)?q:null;
   if(p){head??=p;tail=p;}else if(head)break;}
  return head?[{...e,position:head,tail}]:[];
 });
 return {effects,impacts};
}
