// Presentation-only limits: no changes to damage, duration, recipes or network.
export const VFX_LEVELS=Object.freeze(['minimal','low','balanced','high','ultra']);
export const VFX_QUALITY_OPTIONS=Object.freeze(['auto','adaptive',...VFX_LEVELS]);
export const VFX_PROFILES=Object.freeze({
 minimal:Object.freeze({density:.18,particles:220,systems:24,layers:1,segments:12,vertical:4,bolts:0,self:5}),
 low:Object.freeze({density:.40,particles:600,systems:48,layers:2,segments:20,vertical:8,bolts:1,self:10}),
 balanced:Object.freeze({density:.70,particles:1400,systems:96,layers:3,segments:32,vertical:12,bolts:2,self:16}),
 high:Object.freeze({density:1,particles:2400,systems:144,layers:4,segments:48,vertical:18,bolts:3,self:24}),
 ultra:Object.freeze({density:1.35,particles:3600,systems:192,layers:5,segments:64,vertical:24,bolts:4,self:32})
});
export function normalizeVfxQuality(q,fallback='balanced'){return VFX_LEVELS.includes(q)?q:fallback;}
export function vfxProfile(q){return VFX_PROFILES[normalizeVfxQuality(q)];}
export function localVfxQuality(local,map){return VFX_QUALITY_OPTIONS.includes(local)&&local!=='auto'?local:map==='adaptive'?'adaptive':normalizeVfxQuality(map);}
export function distanceVfxQuality(q,relativeDistance){
 const level=VFX_LEVELS.indexOf(normalizeVfxQuality(q)),drop=relativeDistance>120?3:relativeDistance>60?2:relativeDistance>28?1:0;
 return VFX_LEVELS[Math.max(0,level-drop)];
}
// Hysteresis prevents rebuilding emitters on every frame of a short spike.
// Ignore gaps between idle frames and browser tab suspension.
export function createVfxQualityController(){
 let level=2,slow=0,fast=0,last=null,requested=null;
 return {select(wanted,now,cpuMs=0){
  if(wanted!==requested){requested=wanted;level=2;slow=fast=0;last=now;}
  const elapsed=last===null?0:now-last;last=now;
  if(wanted!=='adaptive')return normalizeVfxQuality(wanted);
  if(elapsed>0&&elapsed<250){
   const cost=Math.max(elapsed,cpuMs);
   if(cost>22){slow++;fast=0;}else if(cost<15.5){fast++;slow=Math.max(0,slow-1);}else{slow=Math.max(0,slow-1);fast=0;}
   if(slow>=10){level=Math.max(0,level-1);slow=fast=0;}
   else if(fast>=150){level=Math.min(4,level+1);slow=fast=0;}
  }else if(elapsed>=250)slow=fast=0;
  return VFX_LEVELS[level];
 }};
}
