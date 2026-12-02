// Persistent portals reuse the legacy passage object and target map fields.
export const PORTAL_SHAPES=Object.freeze(['circle','arch','gate','rift']);
export const PORTAL_QUALITIES=Object.freeze(['minimal','low','balanced','high','ultra']);
export const PORTAL_QUALITY_OPTIONS=Object.freeze([['minimal','Minimal (surface seule)'],['low','Basse'],['balanced','Equilibree'],['high','Haute'],['ultra','Ultra']]);
export const PORTAL_PROFILES=Object.freeze({
 minimal:{pixels:0,detail:0},low:{pixels:256,detail:1},
 balanced:{pixels:384,detail:2},high:{pixels:640,detail:3},ultra:{pixels:896,detail:4}
});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function normalizePortalConfig(raw={}){
 raw=raw&&typeof raw==='object'?raw:{};
 return {shape:PORTAL_SHAPES.includes(raw.shape)?raw.shape:'circle',enabled:raw.enabled!==false,automatic:raw.automatic!==false,
  color:typeof raw.color==='string'&&/^#[a-f0-9]{6}$/i.test(raw.color)?raw.color:'#b5e6ff',
  distortion:Number.isFinite(raw.distortion)?clamp(raw.distortion,0,1.5):.72,
  intensity:Number.isFinite(raw.intensity)?clamp(raw.intensity,.1,2):1,
  animation:Number.isFinite(raw.animation)?clamp(raw.animation,0,3):1,
  liveView:raw.liveView!==false};
}
export function normalizePortalVideo(v={}){
 v=v&&typeof v==='object'?v:{};
 return {portalQuality:PORTAL_QUALITIES.includes(v.portalQuality)?v.portalQuality:'high',portalAdaptive:v.portalAdaptive!==false,portalTargetFps:[30,50,60].includes(v.portalTargetFps)?v.portalTargetFps:50};
}
export function configureNewPortal(o){
 Object.assign(o,{name:'Portail',w:2.4,d:.24,height:3,shadow:false,blocking:false,blocksSight:false,portalConfig:normalizePortalConfig()});return o;
}
export function portalActive(map,o,publicOnly=false){
 return o?.type==='portal'&&normalizePortalConfig(o.portalConfig).enabled&&o.visible!==false&&
  !map.groups?.some(g=>g.id===o.group&&g.visible===false)&&(!publicOnly||!o.secret);
}
export function resolvePortalDestination(world,from,portal,W,{publicOnly=false}={}){
 if(!portalActive(from,portal,publicOnly)||!portal.target)return null;
 const target=world.maps.find(m=>m.id===portal.target);if(!target)return null;
 let x,y,z,heading,linked=null,level=portal.spawnLevel||0;
 if(portal.targetPortal){
  linked=target.objects.find(o=>o.id===portal.targetPortal);
  if(target===from&&linked?.id===portal.id||!portalActive(target,linked,publicOnly))return null;
  const c=W.center(linked),a=linked.facing||0,exit=Math.max(.85,(linked.d||.24)/2+.7);
  // Return on the outward side of the linked opening, not inside its plane.
  x=Math.floor(c.x+Math.sin(a)*exit);y=Math.floor(c.y-Math.cos(a)*exit);
  z=target.blocks?W.elevation(linked,target):undefined;
  heading=a;level=W.levelOf(linked);
 }else{
  const origin=W.mapSpawn(target);
  x=portal.spawnX??origin.x;y=portal.spawnY??origin.y;
  z=Number.isFinite(portal.spawnZ)&&target.blocks?portal.spawnZ:undefined;
  heading=Number.isFinite(portal.spawnFacing)?portal.spawnFacing:(portal.facing||0);
 }
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=target.width||y>=target.height)return null;
 if((portal.portalConfig||portal.targetPortal||Number.isFinite(portal.spawnZ))&&!W.activeCell(target,x,y))return null;
 if(publicOnly&&(target.fog?.includes(W.cellKey(x,y))||linked&&target.fog?.includes(W.cellKey(W.center(linked).x,W.center(linked).y))))return null;
 if(z!==undefined&&(!Number.isFinite(z)||z<W.minBlockHeight(target)||z>W.maxBlockHeight(target)))return null;
 return {target,x,y,z,level,heading,linked};
}
// Camera-space frame shared by the rendered window and free-flight transit.
// The map's second horizontal coordinate is Three's Z; Y is altitude.
export function portalFrame(map,o,W){
 const p=W.center(o);
 return {x:p.x,y:W.elevation(o,map)+(o.height||1)/2,z:p.y,heading:o.facing||0};
}
export function portalDestinationFrame(dest,source,W){
 if(dest.linked)return portalFrame(dest.target,dest.linked,W);
 const base=dest.z??W.blockHeight(dest.target,dest.x,dest.y);
 return {x:dest.x+.5,y:base+(source.height||1)/2,z:dest.y+.5,heading:dest.heading};
}
// Rigid transform shared by the virtual perspective, free flight and shots.
// Only a microscopic normal bias resolves the exact-on-plane numerical case.
export function portalSegmentCrossing(world,map,from,to,W,{publicOnly=false}={}){
 if(!from||!to||![from.x,from.y,from.z,to.x,to.y,to.z].every(Number.isFinite)||Math.hypot(to.x-from.x,to.z-from.z)<1e-8)return null;
 let best=null,first=Infinity;
 for(const o of portalIndex(map)){
  const c=normalizePortalConfig(o.portalConfig);
  if(!o.portalConfig||!c.automatic||!portalActive(map,o,publicOnly)||!o.target)continue;
  const src=portalFrame(map,o,W),a=src.heading,nx=Math.sin(a),nz=-Math.cos(a);
  const d0=(from.x-src.x)*nx+(from.z-src.z)*nz,d1=(to.x-src.x)*nx+(to.z-src.z)*nz;
  if(Math.abs(d0)<1e-8||d0*d1>0||Math.abs(d0-d1)<1e-8)continue;
  const t=d0/(d0-d1);if(t<0||t>1||t>=first)continue;
  const hit={x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t};
  const u=((hit.x-src.x)*Math.cos(a)+(hit.z-src.z)*Math.sin(a))/Math.max(.1,(o.w||1)/2),v=(hit.y-src.y)/Math.max(.1,(o.height||1)/2);
  if(!insidePortal(c.shape,u,v))continue;
  const dest=resolvePortalDestination(world,map,o,W,{publicOnly});if(!dest)continue;
  const dst=portalDestinationFrame(dest,o,W),delta=a-dst.heading+Math.PI,cos=Math.cos(delta),sin=Math.sin(delta),side=Math.sign(d0);
  const ex=Math.sin(dst.heading)*side,ez=-Math.cos(dst.heading)*side;
  const transform=q=>({x:dst.x+(q.x-src.x)*cos+(q.z-src.z)*sin,y:dst.y+q.y-src.y,z:dst.z-(q.x-src.x)*sin+(q.z-src.z)*cos});
  const bias=q=>{const clearance=(q.x-dst.x)*ex+(q.z-dst.z)*ez;if(clearance<1e-5){q.x+=ex*(1e-5-clearance);q.z+=ez*(1e-5-clearance);}return q;};
  const entry=bias(transform(hit)),position=bias(transform(to));
  first=t;best={portal:o,target:dest.target,position,entry,hit,t,rotation:delta,cos,sin,linked:dest.linked,level:dest.level,dst,src};
 }
 return best;
}
// Stay on the source side while the destination is cold.
export function portalWaitingPosition(from,hit){
 const length=Math.hypot(hit.x-from.x,hit.y-from.y,hit.z-from.z);
 // Leave enough clearance to avoid pinning the virtual eye against the exit plane.
 if(length<=.01)return {...from};
 const t=1-.01/length;
 return {x:from.x+(hit.x-from.x)*t,y:from.y+(hit.y-from.y)*t,z:from.z+(hit.z-from.z)*t};
}
// Waiting is scoped to the current source, portal and target. A cold
// destination eventually uses the normal world-loading path.
export function portalHandoffWait(previous,source,exit,now){
 const id=exit.portal.id,target=exit.target;
 const startedAt=previous?.source===source&&previous.id===id&&previous.target===target?previous.startedAt:now;
 return {source,id,target,startedAt,expired:now-startedAt>=2000};
}
export function flyPortalCrossing(world,map,from,to,angle,W){
 if(!Number.isFinite(angle))return null;
 const exit=portalSegmentCrossing(world,map,from,to,W);if(!exit)return null;
 // An explicit coordinate also defines a virtual exit plane. Apply the
 // same isometry as a linked gate; no camera snap at the threshold.
 const a=angle+exit.rotation;
 return {...exit,angle:((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI)};
}
export function portalLanding(world,from,actor,portal,W,options={}){
 const dest=resolvePortalDestination(world,from,portal,W,options);if(!dest)return {error:'Portail inactif ou destination indisponible.'};
 const {target,x,y,z,level}=dest,precise=!!portal.portalConfig||!!portal.targetPortal||Number.isFinite(portal.spawnZ);
 let landing;
 if(z!==undefined){
  const candidate={...actor,x,y,level,voxelZ:z};
  const occupied=target.objects.some(o=>o.id!==actor.id&&W.character(o)&&W.levelOf(o)===level&&Math.hypot(W.center(o).x-(x+.5),W.center(o).y-(y+.5))<.7&&Math.abs(W.elevation(o,target)-z)<Math.max(1,o.bodyHeight||o.height||1.8));
  if(W.validObject(target,candidate)&&W.cellFree(target,x,y,candidate)&&!occupied&&z+(actor.bodyHeight||actor.height||1.8)<=W.maxBlockHeight(target))landing={x,y,z,level};
 }else landing=W.landingAt(target,actor,x,y,level,precise?0:4);
 if(!landing)return {error:'Arrivee occupee ou inaccessible. Modifiez la destination du portail.'};
 return {...dest,landing,adjusted:landing.x!==x||landing.y!==y};
}
export function applyPortalLanding(actor,result){
 const {landing,target}=result;Object.assign(actor,{x:landing.x,y:landing.y,level:landing.level});
 delete actor.travelZ;if(target.blocks)actor.voxelZ=landing.z??0;else delete actor.voxelZ;
 return actor;
}
export function clearPortalLink(o){
 o.target='';delete o.targetPortal;delete o.spawnX;delete o.spawnY;delete o.spawnZ;delete o.spawnFacing;o.spawnLevel=0;
}
export function disconnectPortal(world,mapId,id){
 let count=0;for(const m of world.maps){let changed=false;for(const o of m.objects)if(o.type==='portal'&&o.target===mapId&&o.targetPortal===id){clearPortalLink(o);count++;changed=true;}if(changed)m.buildRevision=(m.buildRevision||0)+1;}return count;
}
export function portalPose(map,actor,W){const p=W.center(actor);return {x:p.x,y:p.y,z:W.elevation(actor,map)+(actor.bodyHeight||actor.height||1.8)*.5};}
// The same aperture equation drives rendering and collision. Coordinates
// are normalized to the half-width and half-height of the vertical plane.
export function insidePortal(shape,x,y){
 if(shape==='gate')return Math.max(Math.abs(x),Math.abs(y))<1;
 if(shape==='arch')return Math.abs(x)<1&&y>-1&&(y<0||x*x+y*y<1);
 return x*x+y*y<1;
}
const portalIndexes=new WeakMap();
function portalIndex(map){
 const old=portalIndexes.get(map),rev=map.buildRevision||0;
 if(old?.objects===map.objects&&old.rev===rev&&old.length===map.objects?.length)return old.portals;
 const portals=(map.objects||[]).filter(o=>o.type==='portal');portalIndexes.set(map,{objects:map.objects,rev,length:map.objects?.length,portals});return portals;
}
// Swept plane crossing, not a radius trigger. Standing still in an exit
// never activates it. Hidden, unconfigured and legacy click-only passages
// do not automatically transport actors.
export function crossedPortal(map,actor,from,W,{otherMap=false}={}){
 if(!from||map.combat?.active||!actor||actor.locked)return null;
 const to=portalPose(map,actor,W);if(Math.hypot(to.x-from.x,to.y-from.y)<1e-6)return null;
 let winner=null,first=Infinity;
 for(const o of portalIndex(map)){
  if(!o.portalConfig||!portalActive(map,o,true)||!normalizePortalConfig(o.portalConfig).automatic||!o.target||(otherMap?o.target===map.id:o.target!==map.id)||W.levelOf(actor)!==W.levelOf(o))continue;
  const p=W.center(o),a=o.facing||0,nx=Math.sin(a),ny=-Math.cos(a),d0=(from.x-p.x)*nx+(from.y-p.y)*ny,d1=(to.x-p.x)*nx+(to.y-p.y)*ny;
  if(d0*d1>0||Math.abs(d0-d1)<1e-7||Math.abs(d0)<1e-7)continue;
  const t=d0/(d0-d1);if(t<0||t>1||t>=first)continue;
  const x=from.x+(to.x-from.x)*t,y=from.y+(to.y-from.y)*t,z=from.z+(to.z-from.z)*t;
  const halfW=Math.max(.1,(o.w||1)/2),halfH=Math.max(.1,(o.height||1)/2),u=((x-p.x)*Math.cos(a)+(y-p.y)*Math.sin(a))/halfW,v=(z-W.elevation(o,map)-halfH)/halfH;
  if(!insidePortal(normalizePortalConfig(o.portalConfig).shape,u,v))continue;
  if(map.fog?.includes(W.cellKey(p.x,p.y)))continue;
  first=t;winner=o;
 }
 return winner;
}
export function walkThroughPortal(map,actor,from,state,W){
 if(state.portalCooldown>0)return false;
 const portal=crossedPortal(map,actor,from,W);if(!portal)return false;
 const result=portalLanding({maps:[map]},map,actor,portal,W,{publicOnly:true});if(result.error)return false;
 applyPortalLanding(actor,result);state.portalCooldown=.75;state.vy=0;state.grounded=false;return true;
}
// User quality is a ceiling in adaptive mode. Slow frames lower it after
// a sustained interval; recovery requires several seconds of headroom.
export function createPortalQualityController(){
 let key='',level=3,last=null,slow=0,fast=0,changedAt=-Infinity;
 return {select(raw,now,cpuMs=0,active=true){
  const v=normalizePortalVideo(raw),max=PORTAL_QUALITIES.indexOf(v.portalQuality),nextKey=JSON.stringify(v);
  if(key!==nextKey){key=nextKey;level=max;last=now;slow=fast=0;changedAt=now;}
  const elapsed=last===null?0:now-last;last=now;
  if(!v.portalAdaptive){level=max;return PORTAL_QUALITIES[level];}
  if(!active||elapsed<=0||elapsed>1000&&cpuMs<100){slow=fast=0;return PORTAL_QUALITIES[level];}
  const dt=Math.min(250,elapsed),cost=Math.max(elapsed,cpuMs),budget=1000/v.portalTargetFps;
  if(cost>budget*1.12){slow+=dt;fast=0;}else if(cost<budget*.76){fast+=dt;slow=Math.max(0,slow-dt);}else{slow=Math.max(0,slow-dt);fast=0;}
  if(slow>=550&&now-changedAt>=750&&level>0){level--;slow=fast=0;changedAt=now;}
  else if(fast>=4200&&now-changedAt>=4000&&level<max){level++;slow=fast=0;changedAt=now;}
  return PORTAL_QUALITIES[level];
 }};
}
