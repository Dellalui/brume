// Private live play is separate from project editing and campaign storage.
import * as W from './world.mjs';
import {publicPortalConfig,resolvePortalDestination} from './portals.mjs';
import {bodyCondition} from './body-condition.mjs';
import {walletValues} from './character-ledger.mjs';
// Network requests target the fixed 60 Hz simulation cadence. The host can wake immediately on new input.
export const PLAY_VERSION=8,PLAY_POLL_MS=16,PLAY_HOST_POLL_MS=10,PLAY_WALK_SEND_MS=17,PLAY_IDLE_POLL_MS=250,PLAY_INTERPOLATION_MAX_MS=40,PLAY_FLIGHT_LINGER_MS=300,PLAY_FLIGHT_TERMINAL_MS=2000,PLAY_WALK_REQUESTS_PER_SECOND=60,PLAY_HOST_TTL=10000,PLAY_WALK_TTL=1500,PLAY_PING_MS=3500;
export const WALK_HZ=60,WALK_DT=1/WALK_HZ,WALK_PACKET=12,WALK_WINDOW=90;
export const validWalkStream=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
export const playDefaults=Object.freeze({health:true,bars:true,names:true});
export const playSettings=s=>({health:s?.health!==false,bars:s?.bars!==false,names:s?.names!==false});
export const validPoint=p=>p&&[p.x,p.y,p.z].every(Number.isFinite)&&Math.abs(p.x)<=1e7&&Math.abs(p.y)<=1e7&&Math.abs(p.z)<=1000;
export const measureDistance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,(b.z??0)-(a.z??0));
export const canControlHero=(map,o,current)=>!!o&&o.type==='hero'&&o.visible!==false&&!o.secret&&!o.locked&&!map.groups?.some(g=>g.id===o.group&&(g.locked||g.visible===false))&&(o.hp??1)>0&&(!map.combat?.active||o.id===current&&map.combat.ids?.includes(o.id));
const copyKeys=(o,keys)=>Object.fromEntries(keys.split(' ').filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
export const publicObjectKeys='id type name x y x2 y2 z w d height scale facing frameCount frames frameSets imageId group color opacity visible blocking blocksSight shadow level baseZ offsetZ voxelZ travelZ bodyHeight occupancy flat flip tokenFixed labelMode variant canopy trunkRadius rise open material textureScale blockForm formConnect formConnectionSizes formConnections formDiagonalLinks formFlip formMirror formOffset formOrganicLinks formRadius formRoot formTip mountNormal surface naturalTreeSite treeGraph treeConfig treeVariantSeed foliageMask light effect aura liquidStyle vision';
export function publicActor(o,settings,own=false){
 const out=copyKeys(o,publicObjectKeys);
 // Health visibility affects payload as well as drawing. Do not send sheets,
 // inventory, notes, hidden bars, owner fields or unpublished resources.
 const health=settings.health&&(own?o.showHealth!==false:o.showHealth===true);
 out.showHealth=health;
 if(health){out.hp=Number.isFinite(o.hp)?o.hp:20;out.max=Math.max(1,Number(o.max)||20);}
 out.bars=settings.bars&&Array.isArray(o.bars)?o.bars.filter(b=>b&&b.visible!==false).slice(0,32).map(b=>copyKeys(b,'name value max color visible')):[];
 if(own){if(Number.isSafeInteger(o.riftTransit)&&o.riftTransit>0)out.riftTransit=o.riftTransit;out.wallet=walletValues(o).slice(0,64);if(settings.health)out.bodyCondition=bodyCondition(o);}
 if(!settings.names&&!own)out.name=W.TYPES[o.type]||'Personnage';
 return out;
}
export function publicGeometry(map,{region=null,portalLinks=true}={}){
 const out=copyKeys(map,'id name width height worldType chunks terrainGenerator floor terrain ground fog lighting environment renderSettings blockLighting blockRevision buildRevision forestRevision forestBuildRevision naturalForest levelHeight hideRoofs');
 // A portal snapshot is bounded in world coordinates. Ordinary active
 // map publication keeps its existing contract for movement/prediction.
 if(region){
  const cellKey=k=>{const [x,y]=k.split(',').map(Number);return region.cell(x,y);};
  for(const key of ['floor','terrain','ground'])if(out[key])out[key]=Object.fromEntries(Object.entries(out[key]).filter(([k])=>cellKey(k)));
  if(out.naturalForest)out.naturalForest=Object.fromEntries(Object.entries(out.naturalForest).filter(([k])=>{const [x,y]=k.split(',').map(Number);return region.cell(x*16+8,y*16+8);}));
  out.chunks=(map.chunks||[]).filter(k=>{const [x,y]=k.split(',').map(Number);return region.cell(x*16+8,y*16+8);});
  out.fog=(map.fog||[]).filter(cellKey);
 }
 const groups=(map.groups||[]).filter(g=>g.visible!==false),allowed=new Set(groups.map(g=>g.id)),hidden=new Set((map.groups||[]).filter(g=>g.visible===false).map(g=>g.id));
 out.groups=groups.map(g=>copyKeys(g,'id name color visible'));
 out.objects=(map.objects||[]).filter(o=>!W.character(o)&&o.visible!==false&&!o.secret&&!(Number.isFinite(o.portalConfig?.riftUntil)&&o.portalConfig.riftUntil<=Date.now())&&!hidden.has(o.group)&&(!region||region.object(o))).map(o=>{
   const pub=copyKeys(o,publicObjectKeys);
   if(o.type==='portal'&&o.portalConfig){
    pub.portalConfig=publicPortalConfig(o.portalConfig);
    const publicLink=portalLinks&&(!o.portalConfig.riftSphere||!map.fog?.includes(W.cellKey(W.center(o).x,W.center(o).y)))&&(!o.portalConfig.riftUntil||o.portalConfig.passCharacters!==false&&o.portalConfig.viewAccess==='all')&&o.target===map.id&&resolvePortalDestination({maps:[map]},map,o,W,{publicOnly:true});
    if(publicLink)Object.assign(pub,copyKeys(o,'target targetPortal spawnX spawnY spawnZ spawnLevel spawnFacing'));
    if(o.portalConfig.riftSphere&&!publicLink)return null;
    if(o.portalConfig.sphereRadius&&(map.fog?.includes(W.cellKey(W.center(o).x,W.center(o).y))||!portalLinks))return null;
   }
   return pub;
  }).filter(Boolean);
 out.blocks={};out.blockGroups={};out.blockHeights={};
 for(const [column,values]of Object.entries(map.blocks||{})){
  if(region){const [x,y]=column.split(',').map(Number);if(!region.cell(x,y))continue;}
  for(const [z,kind]of Object.entries(values)){
  const id=column+','+z,g=map.blockGroups?.[id];if(hidden.has(g))continue;
  (out.blocks[column]??={})[z]=kind;if(map.blockHeights?.[id]!==undefined)out.blockHeights[id]=map.blockHeights[id];if(allowed.has(g))out.blockGroups[id]=g;
  }
 }
 out.camera={mode:'first',angle:0,tilt:0,zoom:1,panX:0,panY:0,distance:5};out.notes='';out.extensions=[];out.effects=[];out.fog??=[];out.floor??={};out.editLevel=0;
 return out;
}
export function actorVisible(map,observer,target,walls){
 if(!observer||!target||target.secret||target.visible===false||map.groups?.some(g=>g.id===target.group&&g.visible===false)||W.levelOf(observer)!==W.levelOf(target))return false;
 if(observer.id===target.id)return true;
 const a=W.center(observer),b=W.center(target),d=Math.hypot(b.x-a.x,b.y-a.y),range=Math.max(1,Math.min(96,observer.vision?.far??64));
 if(d>range||map.fog?.includes(W.cellKey(b.x,b.y)))return false;
 const z0=W.elevation(observer,map)+W.eyeHeight(observer),z1=W.elevation(target,map)+Math.min(W.eyeHeight(target),1.4);
 return W.terrainLineClear(map,a,b,z0,z1)&&!W.sightHit(map,a,b,walls,observer.id,z0,z1);
}
export function allowedPoint(map,actor,p,range=64,walls=null){
 if(!validPoint(p)||!W.activeCell(map,p.x,p.y)||map.fog?.includes(W.cellKey(p.x,p.y)))return false;
 const c=W.center(actor),z=W.elevation(actor,map)+W.eyeHeight(actor);
 return Math.hypot(p.x-c.x,p.y-c.y,p.z-z)<=range&&W.terrainLineClear(map,c,p,z,p.z+.05)&&!W.sightHit(map,c,p,walls||W.obstacles(map,'blocksSight',W.levelOf(actor)),actor.id,z,p.z+.05);
}
export function normalizeIntent(input){
 if(!input||typeof input!=='object')return null;
 if(input.kind==='walk'){
  if(!validWalkStream(input.stream)||!Array.isArray(input.frames)||!input.frames.length||input.frames.length>WALK_PACKET)return null;
  const frames=[];
  for(const frame of input.frames){
   if(!frame||!Number.isSafeInteger(frame.seq)||frame.seq<1||frame.seq>1e9||frames.length&&frame.seq!==frames.at(-1).seq+1||![frame.angle,frame.forward,frame.side].every(Number.isFinite)||Math.abs(frame.forward)>1||Math.abs(frame.side)>1||Math.abs(frame.angle)>10000)return null;
   frames.push({seq:frame.seq,angle:W.mod(frame.angle,W.TAU),forward:frame.forward,side:frame.side,jump:frame.jump===true,crouch:frame.crouch===true,sprint:frame.sprint===true});
  }
  return {kind:'walk',stream:input.stream,frames};
 }
 if(input.kind==='portal'){if(typeof input.portalId!=='string'||!input.portalId||input.portalId.length>200)return null;return {kind:'portal',portalId:input.portalId};}
 if(input.kind==='move'||input.kind==='ping'){
  if(!validPoint(input.point))return null;
  return {kind:input.kind,point:copyKeys(input.point,'x y z')};
 }
 return null;
}
export function inviteURL(origin,token){
 const url=new URL(origin);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!/^[a-f0-9]{64}$/.test(token))throw Error('Adresse ou lien invalide');
 url.pathname='/dist/jouer.html';url.hash='invite='+token;return url.href;
}
