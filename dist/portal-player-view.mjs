// Shared local/online player projection. Never render the unrestricted
// destination scene in a controlled-character camera.
import * as W from './world.mjs';
import {sphereGuestDistance} from './rift-view-distance.mjs';
import {DEFAULT_PLAYER_VIEW_DISTANCE,normalizePlayerViewDistance} from './render-detail.mjs';
import {portalViewAllowed,portalActive,normalizePortalConfig,resolvePortalDestination,resolvePortalObservation,portalFrame,portalDestinationFrame} from './portals.mjs';
import {publicGeometry,publicActor,actorVisible,allowedPoint,playSettings} from './play-protocol.mjs';

export const PORTAL_PLAYER_DISTANCE=DEFAULT_PLAYER_VIEW_DISTANCE,PORTAL_PLAYER_FAR=64,PORTAL_PLAYER_LIMIT=2;
const revision=m=>[m.blockRevision||0,m.buildRevision||0,m.forestRevision||0,m.width,m.height].join(':');
const fogged=(m,p)=>m.fog?.includes(W.cellKey(p.x,p.y));
function regionFor(frame,terrainDistance=PORTAL_PLAYER_FAR){
 const inRange=(x,y,d)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-frame.x)<=d+16&&Math.abs(y-frame.z)<=d+16;
 return {cell:(x,y)=>inRange(x,y,terrainDistance),object:o=>{const p=W.center(o);return inRange(p.x,p.y,PORTAL_PLAYER_FAR);}};
}
function permittedNear(source,actor,o,walls){
 if(!portalViewAllowed(source,o,actor)||W.levelOf(actor)!==W.levelOf(o))return false;
 const p=W.center(o),a=W.center(actor),range=normalizePlayerViewDistance(actor.vision?.renderDistance);
 if(Math.hypot(p.x-a.x,p.y-a.y)>range+(o.portalConfig?.riftSphere?.radius||o.portalConfig?.sphereRadius||0)||fogged(source,p))return false;
 const frame=portalFrame(source,o,W);
 const r=o.portalConfig?.riftSphere?.radius||o.portalConfig?.sphereRadius;
 if(r){const eye={x:a.x,y:W.elevation(actor,source)+W.eyeHeight(actor),z:a.y},dx=eye.x-frame.x,dy=eye.y-frame.y,dz=eye.z-frame.z,len=Math.hypot(dx,dy,dz);if(len<=r)return true;const t=r/len;const p={x:frame.x+dx*t,y:frame.z+dz*t,z:frame.y+dy*t};return allowedPoint(source,actor,p,range,walls);}
 return allowedPoint(source,actor,{x:frame.x,y:frame.z,z:frame.y},range,walls);
}
function remoteActors(target,frame,level,actor,settings){
 // An observer at the destination plane, not the source character's
 // coordinates, determines which characters are included in publication.
 const eye={id:'__portal_eye__',type:'hero',x:frame.x-.5,y:frame.z-.5,w:1,d:1,travelZ:frame.y-1,level,vision:{eye:1,range:actor.vision?.range||12,far:Math.min(PORTAL_PLAYER_FAR,actor.vision?.far??64)}};
 const walls=W.obstacles(target,'blocksSight',level);
 return target.objects.filter(o=>W.character(o)&&actorVisible(target,eye,o,walls)).map(o=>publicActor(o,settings,false));
}
function makeProjection(source,o,dest,frame,actor,settings,anchor=frame){
 const target=dest.target,distance=o.portalConfig?.sphereRadius||dest.sphere?sphereGuestDistance(normalizePlayerViewDistance(actor.vision?.renderDistance)):PORTAL_PLAYER_FAR,region=regionFor(anchor,distance),map=publicGeometry(target,{region,portalLinks:false});
 if(o.portalConfig?.sphereRadius||dest.sphere)map.portalSphereViewDistance=distance;
 map.id='portal-view:'+JSON.stringify([source.id,o.id,actor.id]);
 map.name='Vue du portail';map.editLevel=dest.level;map.showUpper=false;map.effectsVisible=false;
 map.environment=target.environment?structuredClone(target.environment):undefined;map.lighting=target.lighting?structuredClone(target.lighting):undefined;
 // Static objects in manual fog are omitted. Physical terrain uses the
 // same manual fog shader as normal player exploration.
 const objects=map.objects.filter(o=>!o.portalConfig?.riftSphere&&!o.portalConfig?.sphereRadius&&!fogged(target,W.center(o)));
 map.objects=objects;
 return {map,objects};
}
// One cache per local observer / guest. The caller supplies stable map
// revisions, and the dynamic actor list is sampled at a separate cadence.
// A permission revocation never depends on the cadence or cache version.
export function createPortalPlayerViews(){
 let serial=0,entries=new Map(),sourceMap=null,viewer=null,sourceObjects=null,sourceRevision='',portals=[];
 function clear(){entries.clear();sourceMap=null;viewer=null;sourceObjects=null;portals=[];}
 function collect(world,source,actor,{now=Date.now(),epochFor=()=>0,settings=playSettings({}),sourcePortals=null,walls=null}={}){
  if(!actor||!source){clear();return new Map();}
  if(sourceMap!==source||viewer!==actor.id){clear();sourceMap=source;viewer=actor.id;}
  const rev=revision(source);
  if(sourcePortals)portals=sourcePortals;
  else if(sourceObjects!==source.objects||sourceRevision!==rev){sourceObjects=source.objects;sourceRevision=rev;portals=source.objects.filter(o=>o.type==='portal');}
  const a=W.center(actor),selected=[];
  for(const o of portals){
   if(!permittedNear(source,actor,o,walls))continue;
   const observation=resolvePortalObservation(world,source,o,W,{publicOnly:true}),dest=observation||resolvePortalDestination(world,source,o,W,{publicOnly:true});if(!dest)continue;
   const frame=observation?observation.frame:portalDestinationFrame(dest,o,W);
   if(fogged(dest.target,{x:frame.x,y:frame.z}))continue;
   selected.push({o,dest,frame,distance:Math.max(0,Math.hypot(W.center(o).x-a.x,W.center(o).y-a.y)-(o.portalConfig?.riftSphere?.radius||o.portalConfig?.sphereRadius||0))});
  }
  selected.sort((a,b)=>a.distance-b.distance||String(a.o.id).localeCompare(String(b.o.id)));
  const result=new Map();
  for(const {o,dest,frame} of selected.slice(0,PORTAL_PLAYER_LIMIT)){
   const target=dest.target,settingsKey=JSON.stringify(settings);let entry=entries.get(o.id);
   // Match the resident-region hysteresis: walking across a chunk edge
   // alone must not replace the public map and restart GPU preparation.
   const oldAnchor=entry?.target===target?entry.anchor:null,keep=frame.observation&&oldAnchor?.observation&&Math.abs(frame.x-oldAnchor.x)<=20&&Math.abs(frame.z-oldAnchor.z)<=20;
   const anchor=frame.observation?{x:keep?oldAnchor.x:Math.floor(frame.x/16)*16+8,z:keep?oldAnchor.z:Math.floor(frame.z/16)*16+8,observation:frame.observation}:frame;
   const key=JSON.stringify([revision(target),epochFor(target),anchor,dest.level,target.fog,target.groups?.map(g=>[g.id,g.visible]),target.blockLighting,target.renderSettings,settingsKey,o.portalConfig?.sphereRadius||dest.sphere?sphereGuestDistance(normalizePlayerViewDistance(actor.vision?.renderDistance)):null]);
   if(!entry||entry.target!==target||entry.key!==key){
    const projection=makeProjection(source,o,dest,frame,actor,settings,anchor);
    entry={...projection,target,key,anchor,frame,version:String(++serial),actorVersion:0,actorKey:'',actors:[],at:-Infinity};
    entries.set(o.id,entry);
   }
   const followMoved=!!frame.observation&&JSON.stringify(entry.frame)!==JSON.stringify(frame);entry.frame=frame;
   if(followMoved||now-entry.at>=250||target!==source&&entry.actorObjects!==target.objects){
    entry.actorObjects=target.objects;
    // Lighting/weather are presentation updates, not a new resident map.
    entry.map.environment=target.environment?structuredClone(target.environment):undefined;entry.map.lighting=target.lighting?structuredClone(target.lighting):undefined;
    const actors=remoteActors(target,frame,dest.level,actor,settings);if(frame.observation&&dest.actor&&!actors.some(a=>a.id===dest.actor.id))actors.push(publicActor(dest.actor,settings,false));const actorKey=JSON.stringify(actors);
    if(actorKey!==entry.actorKey){
     const oldIds=entry.actors.map(o=>o.id),newIds=actors.map(o=>o.id),newSet=new Set(newIds);
     entry.actorKey=actorKey;entry.actors=actors;entry.actorVersion++;
     // New actors require a model refresh, not a new optical window.
     // Removed actors invalidate the old texture immediately for privacy.
     if(oldIds.some(id=>!newSet.has(id)))entry.map.portalViewVisibilityVersion=entry.actorVersion;
     entry.map.objects=entry.objects.concat(actors);entry.map.portalViewActorVersion=oldIds.join('|')!==newIds.join('|')?entry.actorVersion:entry.map.portalViewActorVersion||0;
    }
    entry.at=now;
   }
   result.set(o.id,{map:entry.map,frame:entry.frame,version:entry.version,actorVersion:entry.actorVersion,actors:entry.actors,objects:entry.objects});
  }
  for(const id of entries.keys())if(!result.has(id))entries.delete(id);
  return result;
 }
 return {collect,clear};
}
// Only targets referenced by a view-enabled public aperture are synced
// to the authenticated session server, never the entire campaign.
export function portalHostTargets(source,maps){
 const ids=new Set();
 for(const o of source.objects||[]){
  if(o.type!=='portal')continue;
  const c=normalizePortalConfig(o.portalConfig);
  if(!portalActive(source,o,true)||!c.liveView||!(c.viewAccess==='all'||c.viewAccess==='selected'&&c.viewActors.length))continue;
  if(c.viewMode==='observe'){const observed=resolvePortalObservation({maps:[source,...maps.filter(m=>m!==source&&m.id!==source.id)]},source,o,W,{publicOnly:true});if(observed&&observed.target.id!==source.id)ids.add(observed.target.id);}
  else if(o.target!==source.id&&o.target)ids.add(o.target);
 }
 return maps.filter(m=>ids.has(m.id)).slice(0,8);
}
export function portalHostStamp(maps){
 return JSON.stringify(maps.map(m=>[m.id,revision(m),m.blockLighting,m.renderSettings,m.fog,m.groups?.map(g=>[g.id,g.visible])]));
}
export function portalHostActors(maps){
 return maps.map(m=>({mapId:m.id,actors:m.objects.filter(W.character),environment:m.environment,lighting:m.lighting}));
}
