import {normalizePortalConfig,portalActive,portalPassageAllowed,resolvePortalDestination} from './portals.mjs';
import {riftPlaneAt,findRiftLanding,riftDuration,RIFT_RADIUS} from './rift-transfer.mjs';
export function riftOptions(item={}){
 return {riftDuration:riftDuration(item.riftDuration),riftTargetMode:item.riftTargetMode==='linked'?'linked':'impact',
  riftTargetMap:typeof item.riftTargetMap==='string'?item.riftTargetMap.slice(0,200):'',
  riftTargetPortal:typeof item.riftTargetPortal==='string'?item.riftTargetPortal.slice(0,200):'',
  riftShared:item.riftShared!==false};
}
const publicExit=o=>portalPassageAllowed(o,'character')&&normalizePortalConfig(o.portalConfig).viewAccess==='all';
export function riftPortalChoices(world,W,shared=false){
 return (world.maps||[]).flatMap(m=>(m.objects||[]).filter(o=>!o.portalConfig?.riftUntil&&portalActive(m,o,shared)&&(!shared||publicExit(o))&&normalizePortalConfig(o.portalConfig).viewMode==='spatial').map(o=>({mapId:m.id,portalId:o.id,label:m.name+' · '+o.name})));
}
// These are real, one-way portal objects, not a local camera shortcut.
// The same portal permissions, landing checks and network snapshots apply.
export function makeRiftPortal(world,map,camera,point,direction,options,id,now,W,clear){
 const cfg=riftOptions(options),plane=riftPlaneAt(map,camera,clear);
 if(!plane||!point||![point.x,point.y,point.z,now].every(Number.isFinite))return {error:'Ouverture de la faille bloquée.'};
 const target=cfg.riftTargetMode==='linked'?world.maps.find(m=>m.id===cfg.riftTargetMap):map;
 if(!target)return {error:'Carte de destination introuvable.'};
 const linked=cfg.riftTargetMode==='linked'?target.objects.find(o=>o.id===cfg.riftTargetPortal):null;
 if(cfg.riftTargetMode==='linked'&&(!linked||linked.portalConfig?.riftUntil||!portalActive(target,linked,cfg.riftShared)||cfg.riftShared&&!publicExit(linked)||normalizePortalConfig(linked.portalConfig).viewMode==='observe'))return {error:'Portail cible indisponible ou masqué.'};
 const land=linked?null:findRiftLanding(map,point,direction,clear);
 if(!linked&&!land)return {error:'Aucune destination libre.'};
 const width=RIFT_RADIUS*2,height=width,heading=-(camera.angle||0)-Math.PI/4,pitch=-Math.asin(Math.max(-.995,Math.min(.995,camera.tilt||0)));
 const group=map.groups.find(g=>g.visible!==false&&!g.locked);if(!group)return {error:'Aucun groupe visible et déverrouillé pour la faille.'};
 const o=W.newObject('portal',plane.center.x-width/2,plane.center.z-.12,id);
 Object.assign(o,{name:'Faille temporaire',w:width,d:.24,height,baseZ:plane.center.y-height/2,facing:heading,level:map.editLevel||0,
  group:group.id,secret:false,shadow:false,blocking:false,blocksSight:false,
  target:target.id,portalConfig:normalizePortalConfig({shape:'circle',enabled:true,automatic:true,liveView:true,viewAccess:cfg.riftShared?'all':'mj',passCharacters:cfg.riftShared,passProjectiles:false,passOffensiveSpells:false,color:'#b9a2ff',distortion:1.5,intensity:1.3,frameWidth:.10,pitch,riftUntil:now+cfg.riftDuration*1000,riftDuration:cfg.riftDuration})});
 if(linked)o.targetPortal=linked.id;
 else{
  // Use the ordinary character landing contract (a foot position, not
  // a camera eye). Free flight still uses the optical portal transform.
  o.spawnX=Math.floor(land.x);o.spawnY=Math.floor(land.z);o.spawnLevel=map.editLevel||0;
  const foot=W.surfaceNear?.(map,o.spawnX,o.spawnY,land.y-1.6);
  o.spawnZ=Number.isFinite(foot)?foot:Math.max(W.minBlockHeight(map),land.y-1.6);
  o.spawnFacing=heading+Math.PI;o.portalConfig.exitPitch=0;
 }
 if(!W.validObject(map,o)||!resolvePortalDestination(world,map,o,W,{publicOnly:cfg.riftShared}))return {error:'Destination inaccessible ou non publique.'};
 return {portal:o};
}
export function expireRiftPortals(world,now=Date.now()){
 const changed=[];
 for(const m of world.maps||[]){
  if(!m.objects?.some(o=>o.type==='portal'&&Number.isFinite(o.portalConfig?.riftUntil)&&o.portalConfig.riftUntil<=now))continue;
  m.objects=m.objects.filter(o=>!(o.type==='portal'&&Number.isFinite(o.portalConfig?.riftUntil)&&o.portalConfig.riftUntil<=now));m.buildRevision=(m.buildRevision||0)+1;changed.push(m);
 }
 return changed;
}

// Apply only to a freshly received map, never to the live host map or
// a repeated cached snapshot. The host, server and guest may have
// different wall clocks; a ten-second gate must not expire on receipt.
export function rebaseRiftExpiries(map,sourceNow,targetNow){
 if(!Number.isFinite(sourceNow)||!Number.isFinite(targetNow))return map;
 for(const o of map.objects||[]){
  const until=o.portalConfig?.riftUntil;
  if(o.type==='portal'&&Number.isFinite(until))o.portalConfig={...o.portalConfig,riftUntil:targetNow+Math.min(120000,until-sourceNow)};
 }
 return map;
}
