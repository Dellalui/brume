import {normalizePortalConfig,portalActive,portalPassageAllowed,resolvePortalDestination} from './portals.mjs';
import {shieldOptions} from './rift-shield.mjs';
import {riftPlaneAt,findRiftLanding,riftDuration,riftVolumeOptions} from './rift-transfer.mjs';
export const RIFT_HEIGHT=2;
const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const degrees=v=>((v%360)+360)%360;
export function riftOptions(item={}){
 const volume=riftVolumeOptions(item),shield=shieldOptions(item);if(volume.riftVolume)shield.riftShield=false;
 return {...shield,...volume,riftDuration:riftDuration(item.riftDuration),riftTargetMode:shield.riftShield||volume.riftVolume?'impact':['none','impact','linked','map','coordinates'].includes(item.riftTargetMode)?item.riftTargetMode:'none',
  riftTargetMap:typeof item.riftTargetMap==='string'?item.riftTargetMap.slice(0,200):'',
  riftTargetPortal:typeof item.riftTargetPortal==='string'?item.riftTargetPortal.slice(0,200):'',
  riftTargetX:number(item.riftTargetX),riftTargetY:number(item.riftTargetY),riftTargetZ:number(item.riftTargetZ),
  riftTargetYaw:degrees(number(item.riftTargetYaw)??0),riftTargetPitch:Math.max(-90,Math.min(90,number(item.riftTargetPitch)??0)),
  riftTargetLevel:Math.max(0,Math.min(1000,Math.round(number(item.riftTargetLevel)??0))),
  riftShared:item.riftShared!==false};
}
// An unselected destination is decoration, never an implicit teleport.
export function riftDestinationMode(item){
 const c=riftOptions(item);
 if(c.riftTargetMode==='linked'&&(!c.riftTargetMap||!c.riftTargetPortal)||c.riftTargetMode==='map'&&!c.riftTargetMap||c.riftTargetMode==='coordinates'&&(!c.riftTargetMap||c.riftTargetX===null||c.riftTargetY===null))return 'none';
 return c.riftTargetMode;
}
const publicExit=o=>portalPassageAllowed(o,'character')&&normalizePortalConfig(o.portalConfig).viewAccess==='all';
export function riftPortalChoices(world,W,shared=false){
 return (world.maps||[]).flatMap(m=>(m.objects||[]).filter(o=>!o.portalConfig?.riftUntil&&portalActive(m,o,shared)&&(!shared||publicExit(o))&&normalizePortalConfig(o.portalConfig).viewMode==='spatial').map(o=>({mapId:m.id,portalId:o.id,label:m.name+' · '+o.name})));
}
export function riftMapChoices(world,W){
 return (world.maps||[]).map(m=>{const origin=W.mapSpawn(m),relative=W.isInfiniteMap(m),ox=relative?-origin.x:1,oy=relative?-origin.y:1;
 return {id:m.id,label:m.name,relative,minX:ox,maxX:m.width-1+ox,minY:oy,maxY:m.height-1+oy,minZ:W.minBlockHeight(m),maxZ:W.maxBlockHeight(m),blocks:!!m.blocks};});
}
// Actual permanent-portal destination fields, not another transport path.
// X/Y follow the normal inspector: 1-based finite maps; relative to
// world origin on infinite maps. Missing Z means the ordinary ground exit.
export function makeRiftPortal(world,map,camera,point,direction,options,id,now,W,clear){
 const cfg=riftOptions(options),mode=riftDestinationMode(cfg),plane=riftPlaneAt(map,{...camera,tilt:0,roll:0},clear);
 if(!plane||!Number.isFinite(now))return {error:'Ouverture de la faille bloquée.'};
 const target=mode==='none'?null:mode==='impact'?map:world.maps.find(m=>m.id===cfg.riftTargetMap);
 if(mode!=='none'&&!target)return {error:'Carte de destination introuvable.'};
 const linked=mode==='linked'?target.objects.find(o=>o.id===cfg.riftTargetPortal):null;
 if(mode==='linked'&&(!linked||linked.portalConfig?.riftUntil||!portalActive(target,linked,cfg.riftShared)||cfg.riftShared&&!publicExit(linked)||normalizePortalConfig(linked.portalConfig).viewMode!=='spatial'))return {error:'Portail cible indisponible ou masqué.'};
 const land=mode==='impact'?findRiftLanding(map,point,direction,clear):null;
 if(mode==='impact'&&!land)return {error:'Aucune destination libre.'};
 const width=RIFT_HEIGHT,height=RIFT_HEIGHT,heading=-(camera.angle||0)-Math.PI/4;
 const group=map.groups.find(g=>g.visible!==false&&!g.locked);if(!group)return {error:'Aucun groupe visible et déverrouillé pour la faille.'};
 let base=plane.center.y-height/2;
 // Standing near the floor produces a ground-level doorway. In free
 // flight far above it, preserve the chosen altitude instead.
 if(map.blocks&&W.surfaceNear){const floor=W.surfaceNear(map,plane.center.x,plane.center.z,base,1);
  if(Number.isFinite(floor)&&clear(map,camera.fly,{...plane.center,y:floor+height/2}))base=floor;
 }
 const o=W.newObject('portal',plane.center.x-width/2,plane.center.z-.12,id),travel=mode!=='none';
 Object.assign(o,{name:'Faille temporaire',w:width,d:.24,height,baseZ:base,facing:heading,level:map.editLevel||0,
  group:group.id,secret:false,shadow:false,blocking:false,blocksSight:false,
  target:target?.id||'',portalConfig:normalizePortalConfig({shape:'circle',enabled:true,automatic:travel,liveView:travel,viewAccess:travel&&cfg.riftShared?'all':'mj',passCharacters:travel&&cfg.riftShared,passProjectiles:false,passOffensiveSpells:false,color:'#b9a2ff',distortion:1.5,intensity:1.3,frameWidth:.10,pitch:0,riftUntil:now+cfg.riftDuration*1000,riftDuration:cfg.riftDuration,...(mode==='impact'?shieldOptions(cfg):{})})});
 if(linked)o.targetPortal=linked.id;
 else if(mode==='impact'){
  o.spawnX=Math.floor(land.x);o.spawnY=Math.floor(land.z);o.spawnLevel=map.editLevel||0;
  const foot=W.surfaceNear?.(map,o.spawnX,o.spawnY,land.y-1.6);
  o.spawnZ=Number.isFinite(foot)?foot:Math.max(W.minBlockHeight(map),land.y-1.6);
  o.spawnFacing=heading+Math.PI;
 }else if(mode==='map'||mode==='coordinates'){
  const origin=W.mapSpawn(target),relative=W.isInfiniteMap(target);
  o.spawnX=mode==='map'?origin.x:cfg.riftTargetX+(relative?origin.x:-1);
  o.spawnY=mode==='map'?origin.y:cfg.riftTargetY+(relative?origin.y:-1);
  o.spawnLevel=cfg.riftTargetLevel;
  if(mode==='coordinates'&&cfg.riftTargetZ!==null){
   if(!target.blocks||cfg.riftTargetZ<W.minBlockHeight(target)||cfg.riftTargetZ>W.maxBlockHeight(target))return {error:'Altitude de destination hors limites.'};
   o.spawnZ=cfg.riftTargetZ;
  }
  o.spawnFacing=cfg.riftTargetYaw*Math.PI/180;o.portalConfig.exitPitch=cfg.riftTargetPitch*Math.PI/180;
 }
 if(!W.validObject(map,o)||base<W.minBlockHeight(map)||base+height>W.maxBlockHeight(map))return {error:'Emplacement de la faille hors limites.'};
 if(travel&&!resolvePortalDestination(world,map,o,W,{publicOnly:cfg.riftShared}))return {error:'Destination inaccessible ou non publique.'};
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
