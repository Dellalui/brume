// Transient, renderer-local arrival shield. Map coordinates: x/y horizontal, z altitude.
// The MJ creative camera is the owner; heroes are the provisional ally category.
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
const EPS=1e-8;
let current=null,preview=null;
// A source-side optical volume is separate from the post-arrival shield.
export function setRiftPreviewShield(owner,map,level,center,radius,{outgoing=true,incoming=true,shared=false,transferIncoming=false,destination=null}={}){preview={owner,map,level,center:{...center},radius,outgoing,incoming,shared,transferIncoming,destination:destination&&{...destination},ready:false};}
export function markRiftPreviewShieldReady(owner,ready){if(preview?.owner===owner)preview.ready=!!ready;}
export function clearRiftPreviewShield(owner){if(preview?.owner===owner)preview=null;}
const sharedCache=new WeakMap();
function sharedProtection(map,level){if(!map)return null;let entry=sharedCache.get(map);if(!entry||entry.objects!==map.objects||entry.revision!==map.buildRevision||entry.length!==map.objects?.length){entry={objects:map.objects,revision:map.buildRevision,length:map.objects?.length,portals:(map.objects||[]).filter(o=>o.type==='portal'&&o.portalConfig?.riftSphere)};sharedCache.set(map,entry);}
 const o=entry.portals.find(o=>(o.level||0)===level&&o.visible!==false&&!o.secret&&o.portalConfig.enabled!==false&&o.portalConfig.riftUntil>Date.now()&&!map.groups?.some(g=>g.id===o.group&&g.visible===false));if(!o)return null;const s=o.portalConfig.riftSphere,convert=p=>({x:p.x,y:p.z,z:p.y});if(!finite(s.center)||!finite(s.destination)||!Number.isFinite(s.radius)||s.radius<1||s.radius>20)return null;return {owner:o.id,map,level,shared:true,center:convert(s.center),radius:s.radius,destination:convert(s.destination),outgoing:s.outgoing!==false,incoming:s.protect!==false,transferIncoming:s.incoming===true,ready:true};}
export function activeRiftProtection(map,level=map?.editLevel||0){return preview&&preview.map===map&&preview.level===level?preview:sharedProtection(map,level)||activeRiftShield(map,level);}
export function shieldOptions(raw={}){
 return {riftShield:raw.riftShield===true,riftShieldRadius:Number.isFinite(Number(raw.riftShieldRadius))&&raw.riftShieldRadius!=null?Math.max(1,Math.min(20,Number(raw.riftShieldRadius))):10,riftShieldDuration:Number.isFinite(Number(raw.riftShieldDuration))&&raw.riftShieldDuration!=null?Math.max(1,Math.min(120,Number(raw.riftShieldDuration))):25,riftShieldOutgoing:raw.riftShieldOutgoing!==false};
}
export function clearRiftShield(){current=null;}
export function activeRiftShield(map,level=map?.editLevel||0,now=Date.now()){
 if(current&&now>=current.until)current=null;
 return current&&current.map===map&&current.level===level?current:null;
}
export function openRiftShield(map,level,center,raw,now=Date.now()){
 const cfg=shieldOptions(raw);if(!map||!cfg.riftShield||!finite(center)||!Number.isFinite(now))return null;
 current={map,level,center:{...center},radius:cfg.riftShieldRadius,until:now+cfg.riftShieldDuration*1000,outgoing:cfg.riftShieldOutgoing};return current;
}
export function shieldContains(shield,p){return !!shield&&finite(p)&&distance2(shield.center,p)<=shield.radius**2+EPS;}
export function updateRiftShieldOwner(map,level,position,now=Date.now()){
 if(!current)return false;
 if(now>=current.until||current.map!==map||current.level!==level||!shieldContains(current,position)){clearRiftShield();return true;}return false;
}
// Continuous intersection, including a fast projectile crossing the whole sphere.
export function shieldEntry(shield,from,to){
 if(!shield||!finite(from)||!finite(to))return null;
 const x=from.x-shield.center.x,y=from.y-shield.center.y,z=from.z-shield.center.z,dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
 const a=dx*dx+dy*dy+dz*dz,b=x*dx+y*dy+z*dz,c=x*x+y*y+z*z-shield.radius**2;
 if(a<=EPS||c< -EPS||Math.abs(c)<=EPS&&b>=0)return null;
 const disc=b*b-a*c;if(disc<0)return null;
 const t=(-b-Math.sqrt(disc))/a;return t>=-EPS&&t<=1+EPS?Math.max(0,Math.min(1,t)):null;
}
export function shieldStopsShot(shield,from,to){
 if(!shield)return null;
 if(!shield.outgoing&&shieldContains(shield,from))return 0;
 return shield.incoming===false?null:shieldEntry(shield,from,to);
}
export function shieldProtects(shield,source,target,kind){
 return shield?.incoming!==false&&['projectiles','spells','melee','explosions'].includes(kind)&&shieldContains(shield,target)&&!shieldContains(shield,source);
}
export function shieldAllowsActor(shield,actor,from,to){
 if(!shield||shield.shared||shield.incoming===false||!actor||actor.type==='hero'||!['enemy','npc'].includes(actor.type))return true;
 if(shieldContains(shield,from))return distance2(shield.center,to)>distance2(shield.center,from);
 return shieldEntry(shield,from,to)===null&&!shieldContains(shield,to);
}
