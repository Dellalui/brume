// Sphere descriptors use renderer coordinates (X, altitude, Z).
const finite=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const point=p=>({x:p.x,y:p.y,z:p.z});
export function normalizeSharedSphere(raw){
 if(!raw||!finite(raw.center)||!finite(raw.destination)||!Number.isFinite(raw.radius)||raw.radius<1||raw.radius>20)return null;
 return {center:point(raw.center),destination:point(raw.destination),radius:raw.radius,external:raw.external!==false,internal:raw.internal!==false,obstacles:['black','dark'].includes(raw.obstacles)?raw.obstacles:'dark',outgoing:raw.outgoing!==false,incoming:raw.incoming===true,protect:raw.protect!==false};
}
export function sphereCrossing(s,from,to){
 if(!s||!finite(from)||!finite(to))return null;
 const a={x:from.x-s.center.x,y:from.y-s.center.y,z:from.z-s.center.z},d={x:to.x-from.x,y:to.y-from.y,z:to.z-from.z},aa=d.x*d.x+d.y*d.y+d.z*d.z,bb=a.x*d.x+a.y*d.y+a.z*d.z,cc=a.x*a.x+a.y*a.y+a.z*a.z-s.radius*s.radius;
 if(aa<1e-12)return null;
 const inside=cc< -1e-7||Math.abs(cc)<=1e-7&&bb>=0;
 if(inside&&!s.internal||!inside&&!s.external&&!s.internal)return null;
 // A long swept segment can enter freely and leave through the opposite
 // membrane in a single frame (particularly a fast projectile).
 const leaving=inside||!s.external;
 const discriminant=bb*bb-aa*cc;if(discriminant<=1e-10)return null;
 const t=(-bb+(leaving?1:-1)*Math.sqrt(discriminant))/aa;
 if(t< -1e-7||t>1+1e-7)return null;
 const u=Math.max(0,Math.min(1,t));
 return {t:u,inside:leaving,hit:{x:from.x+d.x*u,y:from.y+d.y*u,z:from.z+d.z*u}};
}
// A sphere has no privileged plane. Map its oriented frame directly,
// without the half-turn required by a conventional flat portal.
export function sphereRotate(s,v){
 const sh=s.sourceHeading||0,sp=s.sourcePitch||0,dh=s.targetHeading||0,dp=s.targetPitch||0;
 if(sh===dh&&sp===dp)return {...v};
 const basis=(h,p)=>{const c=Math.cos(h),n=Math.sin(h),cp=Math.cos(p),sn=Math.sin(p);return [{x:c,y:0,z:n},{x:-n*sn,y:cp,z:c*sn},{x:-n*cp,y:-sn,z:c*cp}];};
 const a=basis(sh,sp),b=basis(dh,dp),q=a.map(e=>e.x*v.x+e.y*v.y+e.z*v.z);
 return {x:b[0].x*q[0]+b[1].x*q[1]+b[2].x*q[2],y:b[0].y*q[0]+b[1].y*q[1]+b[2].y*q[2],z:b[0].z*q[0]+b[1].z*q[1]+b[2].z*q[2]};
}
export function sphereTranslate(s,p){const v=sphereRotate(s,{x:p.x-s.center.x,y:p.y-s.center.y,z:p.z-s.center.z});return {x:s.destination.x+v.x,y:s.destination.y+v.y,z:s.destination.z+v.z};}
export function sharedSphereVisual(o,grant=null){
 const s=normalizeSharedSphere(o?.portalConfig?.riftSphere);if(!s||!o.target||!Number.isFinite(o.portalConfig.riftUntil)||o.portalConfig.riftUntil<=Date.now())return null;
 return {id:o.id,spherical:true,center:s.center,radius:s.radius,target:{fly:s.destination},progress:1,warp:0,obstacles:s.obstacles,shared:true,grant};
}
export function makeSharedSphere(map,visual,id,until,options={}){
 const s=normalizeSharedSphere({center:visual.center,destination:visual.target?.fly,radius:visual.radius,external:options.external,internal:options.internal,obstacles:options.obstacles,outgoing:visual.outgoing,incoming:visual.incoming,protect:visual.protect});
 if(!s||!Number.isFinite(until))return null;
 const group=(map.groups||[]).find(g=>g.visible!==false&&!g.locked);if(!group)return null;
 return {id,type:'portal',name:'Sphère dimensionnelle',x:s.center.x-.5,y:s.center.z-.5,w:1,d:1,height:1,baseZ:s.center.y-.5,level:map.editLevel||0,group:group.id,visible:true,secret:false,blocking:false,blocksSight:false,shadow:false,scale:1,facing:0,target:map.id,spawnX:Math.floor(s.destination.x),spawnY:Math.floor(s.destination.z),spawnLevel:map.editLevel||0,portalConfig:{shape:'circle',enabled:true,automatic:true,liveView:true,viewAccess:'all',passCharacters:true,passProjectiles:false,passOffensiveSpells:false,riftUntil:until,riftDuration:Math.max(1,Math.min(120,options.duration||25)),riftSphere:s}};
}
