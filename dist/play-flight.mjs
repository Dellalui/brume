import {PLAY_FLIGHT_LINGER_MS} from './play-protocol.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function position(e,now){return mix(e.from,e.event.position,clamp((now-e.at)/e.duration,0,1));}
// Client presentation uses only confirmed, server-clipped segments. A short
// completed flight gets a bounded visual replay instead of disappearing.
export function createLiveFlightPresentation(){
 const entries=new Map();
 return {clear(){entries.clear();},update(input,now){
  const seen=new Set();
  for(const p of input||[]){if(p.phase!=='flight')continue;seen.add(p.id);const old=entries.get(p.id);
   if(old&&old.event.flightSample===p.flightSample&&old.event.flightFinished===p.flightFinished&&dist(old.event.position,p.position)<.001&&dist(old.event.tail,p.tail)<.001)continue;
   const prior=old?position(old,now):p.tail,span=dist(p.tail,p.position);
   const onSegment=dist(prior,p.tail)+dist(prior,p.position)<=span+.12;
   const from=onSegment?prior:p.tail,interval=old?now-old.at:20;
   const duration=p.flightFinished?clamp(dist(from,p.position)*30,40,130):clamp(interval,16,50);
   entries.set(p.id,{event:p,from,at:now,duration,until:now+Math.max(0,PLAY_FLIGHT_LINGER_MS-(p.age||0)*1000)});
  }
  for(const id of entries.keys())if(!seen.has(id))entries.delete(id);
 },sample(now){
  const out=[];for(const e of entries.values()){
   if(now>e.until||e.event.flightFinished&&now-e.at>e.duration+75)continue;
   out.push({...e.event,position:position(e,now),age:0});
  }return out;
 }};
}
