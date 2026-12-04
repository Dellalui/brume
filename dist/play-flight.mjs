import {PLAY_FLIGHT_LINGER_MS,PLAY_FLIGHT_TERMINAL_MS} from './play-protocol.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function position(e,now){return e.at===null?e.from:mix(e.from,e.event.position,clamp((now-e.at)/e.duration,0,1));}
// Terminal samples are reliable for a short network window, but their
// local animation begins on the first actual render, not packet receipt.
// Slow GPU frames cannot consume the entire animation before it is drawn.
export function createLiveFlightPresentation(){
 const entries=new Map(),played=new Map();
 return {clear(){entries.clear();played.clear();},update(input,now){
  for(const [id,until]of played)if(now>until)played.delete(id);
  const seen=new Set();
  for(const p of input||[]){if(p.phase!=='flight')continue;seen.add(p.id);const old=entries.get(p.id),terminal=p.flightFinished===true;
   const key=p.id+':'+p.flightSample;
   if(terminal&&played.has(key)&&!old)continue;
   if(old&&old.event.flightSample===p.flightSample&&old.event.flightFinished===p.flightFinished&&dist(old.event.position,p.position)<.001&&dist(old.event.tail,p.tail)<.001)continue;
   const prior=old?position(old,now):p.tail,span=dist(p.tail,p.position);
   const from=dist(prior,p.tail)+dist(prior,p.position)<=span+.12?prior:p.tail,interval=old&&old.at!==null?now-old.at:20;
   const duration=terminal?clamp(dist(from,p.position)*30,40,130):clamp(interval,16,50);
   const sameTerminal=terminal&&old?.event.flightFinished&&old.event.flightSample===p.flightSample;
   const until=now+Math.max(0,(terminal?PLAY_FLIGHT_TERMINAL_MS:PLAY_FLIGHT_LINGER_MS)-(p.age||0)*1000);
   entries.set(p.id,{event:p,from,at:sameTerminal?old.at:terminal?null:now,duration,until:sameTerminal?old.until:until,key});
  }
  for(const id of entries.keys())if(!seen.has(id))entries.delete(id);
 },sample(now){
  const out=[];for(const e of entries.values()){
   if(now>e.until)continue;
   if(e.event.flightFinished){
    if(e.at===null){e.at=now;played.set(e.key,e.until);}
    if(e.event.config.id==='rift-transfer'?now-e.at>=e.duration:now-e.at>e.duration+75)continue;
   }
   out.push({...e.event,position:position(e,now),age:0});
  }return out;
 }};
}
