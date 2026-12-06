// Rendering distance for a spherical window, separate from plane portals.
// The guest limit comes from its filtered projection, never the raw MJ map.
export const SPHERE_GUEST_MAX=256;
export function sphereGuestDistance(actorLimit){
 const n=Number(actorLimit);
 return Math.max(64,Math.min(SPHERE_GUEST_MAX,Number.isFinite(n)&&n>0?n:SPHERE_GUEST_MAX));
}
export function sphereHorizon(map,opts){
 if(Math.max(map.width,map.height)<=64)return 0;
 const level=Number(opts.localVideo?.horizon);
 const preferred=Number.isFinite(level)&&level>0?Math.max(128,Math.min(512,level*16)):256;
 const limit=opts.mode==='mj'?512:Math.max(64,Math.min(SPHERE_GUEST_MAX,Number(map.portalSphereViewDistance)||64));
 return Math.min(preferred,limit,Math.ceil(Math.hypot(map.width,map.height)));
}
export function sphereDetailDistance(map,opts,radius){
 const horizon=sphereHorizon(map,opts),limit=opts.mode==='mj'?96:64;
 return Math.max(32,Math.min(limit,Math.max(64,Number(radius)+16),horizon||limit));
}
export function sphereCaptureFar(sourceFar,distance,horizon){
 return horizon>0?Math.max(sourceFar,Math.max(0,distance)+horizon*Math.SQRT2+64):sourceFar;
}
