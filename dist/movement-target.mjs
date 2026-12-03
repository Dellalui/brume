import * as W from './world.mjs';
import {portalLanding,normalizePortalConfig,portalViewAllowed} from './portals.mjs';
// A click on the side of a block means the accessible cell in front of it,
// never an arbitrary roof picked from the height of the mouse hit.
export function movementTarget(map,actor,hit){
 if(!hit||![hit.x,hit.y].every(Number.isFinite)||!actor)return null;
 const n=hit.normal,side=!!n&&Math.abs(n.z||0)<.5&&Math.hypot(n.x||0,n.y||0)>.2;
 let x=Math.floor(hit.x+(side?(n.x||0)*.035:0)),y=Math.floor(hit.y+(side?(n.y||0)*.035:0));
 if(!side&&n?.z>.5&&hit.block){x=hit.block.x;y=hit.block.y}
 if(!W.activeCell(map,x,y))return null;
 if(!map.blocks)return {x,y};
 const height=actor.bodyHeight||1.6,ref=side?(actor.voxelZ??W.terrainSurface(actor,map)):(hit.z??W.groundAt(map,x,y));
 const z=W.surfaceNear(map,x,y,ref,side?1:.11,height);
 return z===undefined?null:{x,y,z};
}
// Lift before crossing an ascending step; descend after leaving its edge.
// Actual movement remains governed by the collision-checked path.
export function stepAltitude(from,to,t){
 const delta=to.z-from.z;
 const u=delta>0?Math.min(1,t/.30):delta<0?Math.max(0,(t-.70)/.30):t;
 const smooth=u*u*(3-2*u);
 return from.z+delta*smooth;
}

// A click in a visible aperture is a two-leg route, not a ray to the
// source terrain. An invalid second leg never prevents the first one.
export function portalContinuationPath(map,actor,destination,{publicOnly=true}={}){
 if(!destination||![destination.x,destination.y].every(Number.isFinite)||!W.activeCell(map,destination.x,destination.y)||Math.hypot(destination.x-actor.x,destination.y-actor.y)>48)return [];
 const height=actor.bodyHeight||actor.height||1.8;
 if(map.blocks){
  const z=actor.voxelZ??W.terrainSurface(actor,map);
  if(W.surfaceNear(map,actor.x,actor.y,z,.11,height)===undefined)return [];
  if(!Number.isFinite(destination.z)||W.surfaceNear(map,destination.x,destination.y,destination.z,.11,height)===undefined)return [];
 }
 const path=W.findPath(map,actor,destination);
 if(!path.length||path.length>65||publicOnly&&path.some(p=>map.fog?.includes(W.cellKey(p.x,p.y))))return [];
 return path;
}
export function planPortalContinuation(world,map,actor,portal,aim,{publicOnly=true}={}){
 const c=normalizePortalConfig(portal?.portalConfig);
 if(!c.liveView||c.viewMode==='observe'||!aim?.throughPortal||aim.blocked||aim.portalId!==portal.id||aim.source!==map||publicOnly&&!portalViewAllowed(map,portal,actor))return null;
 const result=portalLanding(world,map,actor,portal,W,{publicOnly});
 if(result.error||result.airborne||result.target!==aim.map)return null;
 const hit=aim.point;
 // Sky, void, water without a walkable surface and vertical faces are
 // not destinations. Cross the aperture anyway, with no second leg.
 if(!hit||!Number.isFinite(hit.z)||!hit.ground&&!(hit.normal?.z>.5))return null;
 const {target,landing}=result,arrival={...actor,x:landing.x,y:landing.y,level:landing.level};
 delete arrival.travelZ;if(target.blocks)arrival.voxelZ=landing.z??0;else delete arrival.voxelZ;
 const destination=movementTarget(target,arrival,hit);
 const path=portalContinuationPath(target,arrival,destination,{publicOnly});
 if(!path.length)return null;
 const points=path.map(p=>({x:p.x+.5,y:p.y+.5,z:p.z??W.elevation({...arrival,x:p.x,y:p.y},target)}));
 if(points.length===1)points.push({...points[0]});
 return {portalId:portal.id,source:map,target,destination,points};
}
