import {rebaseRiftExpiries} from '../dist/rift-portals.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {resolve} from 'node:path';
import * as W from '../dist/world.mjs';
import {StorageError} from './storage.mjs';
import {campaignImageIds,safeKey} from '../dist/campaign-transfer.mjs';
import {PLAY_VERSION,PLAY_HOST_TTL,PLAY_WALK_TTL,PLAY_PING_MS,PLAY_WALK_REQUESTS_PER_SECOND,WALK_HZ,WALK_WINDOW,validWalkStream,playSettings,publicGeometry,publicActor,actorVisible,canControlHero,normalizeIntent,validPoint,allowedPoint} from '../dist/play-protocol.mjs';
import {walkMotion} from '../dist/play-motion.mjs';
import {portalApproachVisible,portalLanding,portalActive,portalPassageAllowed} from '../dist/portals.mjs';
import {createPortalPlayerViews,portalHostTargets} from '../dist/portal-player-view.mjs';
import {createLiveSightIndex} from './live-sight-index.mjs';
import {packLiveEffects,createLiveImpactFeed,visibleLiveEffects} from '../dist/play-presentation.mjs';
const fail=(status,message)=>{throw new StorageError(status,message)};
const hash=token=>createHash('sha256').update(token).digest('hex');
const validToken=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validHost=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
const cleanName=s=>typeof s==='string'?s.trim().slice(0,60):'';
export function createPlayService(directory,projects,{now=Date.now}={}){
 const db=new DatabaseSync(resolve(directory,'projects','play.sqlite'));
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS invites(id TEXT PRIMARY KEY,project TEXT NOT NULL,name TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,map_id TEXT,actor_id TEXT,created INTEGER NOT NULL) STRICT; CREATE UNIQUE INDEX IF NOT EXISTS one_player_per_hero ON invites(project,map_id,actor_id) WHERE actor_id IS NOT NULL; CREATE TABLE IF NOT EXISTS play_settings(project TEXT PRIMARY KEY,payload TEXT NOT NULL) STRICT;');
 const rooms=new Map(),presence=new Map(),rates=new Map(),imageAccess=new Map();
 const rows=db.prepare('SELECT id,name,map_id,actor_id,created FROM invites WHERE project=? ORDER BY created,id'),invite=db.prepare('SELECT * FROM invites WHERE token_hash=?'),byId=db.prepare('SELECT * FROM invites WHERE project=? AND id=?');
 const setting=db.prepare('SELECT payload FROM play_settings WHERE project=?');
 function owner(profile,id){const p=projects.get(profile,id);if(p.role!=='owner')fail(403,'Seul le propriétaire MJ gère la session');return p;}
 // A host heartbeat may sleep briefly, but a newly accepted input wakes it.
 function wakeHost(r){r.inputSerial=(r.inputSerial||0)+1;for(const wake of r.waiters||[])wake();}
 function waitForSync(id,input,authToken,delay){
  const r=roomFor(id);if(!r||input.map||r.host!==input.host||r.authToken!==authToken||r.inputSerial!==r.deliveredInputSerial)return Promise.resolve();
  return new Promise(resolve=>{r.waiters??=new Set();let timer;const finish=()=>{clearTimeout(timer);r.waiters.delete(finish);resolve();};r.waiters.add(finish);timer=setTimeout(finish,delay);});
 }
 const settings=id=>playSettings(JSON.parse(setting.get(id)?.payload||'{}'));
 function roomFor(id){const r=rooms.get(id);if(r&&now()-r.at<=PLAY_HOST_TTL)return r;if(r)rooms.delete(id);return null;}
 function list(id){return rows.all(id).map(r=>({...r,online:presence.has(r.id)&&now()-presence.get(r.id)<PLAY_HOST_TTL}));}
 function host(profile,id,input,authToken){
  owner(profile,id);if(!validHost(input.host)||input.version!==PLAY_VERSION)fail(400,'Version ou hôte de session invalide');
  let room=roomFor(id);
  if(room&&(room.host!==input.host||room.authToken!==authToken))fail(409,'Une autre fenêtre MJ pilote déjà cette campagne');
  if(!room){if(!input.map)return {needMap:true};room={id,host:input.host,authToken,at:now(),commands:new Map(),walks:new Map(),pings:[],serial:0,inputSerial:0,deliveredInputSerial:0,map:null,geometry:null,mapVersion:null};rooms.set(id,room);}
  if(input.map){
   const m=input.map;if(typeof m.id!=='string'||!Number.isFinite(m.width)||!Number.isFinite(m.height)||!Array.isArray(m.objects)||!Array.isArray(m.groups)||!Array.isArray(m.chunks)||!Array.isArray(m.fog))fail(400,'Carte live invalide');
   if(room.map?.id!==m.id){room.commands.clear();room.walks.clear();room.pings=[];room.effects=[];room.impactFeed?.clear();room.portalMaps=new Map();room.portalViewCaches=new Map();}
   rebaseRiftExpiries(m,input.effectClock,now());room.map=m;room.staticObjects=m.objects.filter(o=>!W.character(o));room.sourcePortals=room.staticObjects.filter(o=>o.type==='portal');room.sight=createLiveSightIndex(room.staticObjects);room.geometry=publicGeometry(m);room.geometryImages=new Set(campaignImageIds(room.geometry.objects));room.mapVersion=randomBytes(16).toString('hex');
  }
  if(!room.map||input.mapId!==room.map.id)return {needMap:true};
  room.portalMaps??=new Map();room.portalViewCaches??=new Map();
  if(Object.hasOwn(input,'portalMaps')){
   if(!Array.isArray(input.portalMaps)||input.portalMaps.length>8||input.portalMaps.some(m=>!m||typeof m.id!=='string'||!Number.isFinite(m.width)||!Number.isFinite(m.height)||!Array.isArray(m.objects)||!Array.isArray(m.groups)||!Array.isArray(m.chunks)||!Array.isArray(m.fog)))fail(400,'Destinations de portails invalides');
   room.portalMaps=new Map(portalHostTargets(room.map,input.portalMaps).map(m=>{rebaseRiftExpiries(m,input.effectClock,now());return [m.id,{map:m,staticObjects:m.objects.filter(o=>!W.character(o))}];}));
  }
  if(Object.hasOwn(input,'portalActors')){
   if(!Array.isArray(input.portalActors)||input.portalActors.length>8)fail(400,'Personnages de portails invalides');
   for(const update of input.portalActors){const target=room.portalMaps.get(update?.mapId);if(!target)continue;
    if(!Array.isArray(update.actors)||update.actors.length>5000||update.actors.some(o=>!o||!W.character(o)||typeof o.id!=='string'||![o.x,o.y].every(Number.isFinite)))fail(400,'Personnages de portails invalides');
    target.map.objects=target.staticObjects.concat(update.actors);
    if(update.environment&&typeof update.environment==='object')target.map.environment=update.environment;
    if(update.lighting&&typeof update.lighting==='object')target.map.lighting=update.lighting;
   }
  }
  if(!Array.isArray(input.actors)||input.actors.length>5000||input.actors.some(o=>!o||!W.character(o)||typeof o.id!=='string'||![o.x,o.y].every(Number.isFinite)))fail(400,'Personnages live invalides');
  const map=room.map;map.objects=room.staticObjects.concat(input.actors);room.sight.update(input.actors,map.objects);
  map.combat=input.combat?.active?{active:true,ids:Array.isArray(input.combat.ids)?input.combat.ids.filter(id=>typeof id==='string').slice(0,5000):[]}:null;
  room.current=map.combat?.ids.includes(input.current)?input.current:null;room.round=Math.max(1,Math.floor(Number(input.round)||1));room.at=now();
  if(input.environment&&typeof input.environment==='object')map.environment=input.environment;
  if(input.lighting&&typeof input.lighting==='object')map.lighting=input.lighting;
  room.effectsVisible=input.effectsVisible!==false;
  room.effects=packLiveEffects(input.effects,input.effectClock,now());
  room.impactFeed??=createLiveImpactFeed();room.impactFeed.update(input.impacts,now());
  const assigned=list(id),valid=new Map(assigned.filter(a=>a.map_id===map.id&&a.actor_id).map(a=>[a.id,a.actor_id]));
  // Acknowledgements describe the exact actor snapshot submitted by the MJ.
  // Retain unacknowledged ticks until confirmed, including a lost HTTP reply.
  if(input.resetWalks===true)room.walks.clear();
  const acknowledgements=new Map((Array.isArray(input.walkAcks)?input.walkAcks.slice(0,32):[]).filter(a=>a&&typeof a.guestId==='string').map(a=>[a.guestId,a]));
  const walkBatches=[];
  for(const [guestId,w]of room.walks){
   const actor=map.objects.find(o=>o.id===w.actorId);
   if(valid.get(guestId)!==w.actorId||map.combat?.active||!canControlHero(map,actor,room.current)){room.walks.delete(guestId);continue;}
   const a=acknowledgements.get(guestId);
   if(a?.stream===w.stream&&Number.isSafeInteger(a.ack)&&a.ack>=w.ack&&a.ack<=w.accepted){w.ack=a.ack;w.motion=walkMotion(a.motion);w.frames=w.frames.filter(f=>f.seq>w.ack);}
   if(w.frames.length&&now()-w.lastAt>PLAY_WALK_TTL){room.walks.delete(guestId);continue;}
   if(w.frames.length)walkBatches.push({guestId,actorId:w.actorId,mapId:map.id,stream:w.stream,ack:w.ack,motion:w.motion,frames:w.frames.slice(0,30)});
  }
  const commands=[];for(const [key,c]of room.commands){room.commands.delete(key);if(c.mapId===map.id&&valid.get(c.guestId)===c.actorId&&now()-c.at<(c.kind==='walk'?PLAY_WALK_TTL:PLAY_WALK_TTL+1000))commands.push(c);}
  room.pings=room.pings.filter(p=>now()-p.at<PLAY_PING_MS);
  for(const p of (Array.isArray(input.pings)?input.pings.slice(0,8):[]))if(validPoint(p)&&W.activeCell(map,p.x,p.y))addPing(room,p,'MJ');
  room.deliveredInputSerial=room.inputSerial;
  return {needMap:false,invites:assigned,settings:settings(id),commands,walkBatches,pings:room.pings.map(p=>({...p,age:now()-p.at})),mapId:map.id};
 }
 function addPing(room,point,name){room.pings.push({id:room.host+':'+(++room.serial),x:point.x,y:point.y,z:point.z,name,at:now()});if(room.pings.length>32)room.pings.shift();}
 function manage(profile,id,action,input,authToken){
  owner(profile,id);const r=roomFor(id);
  if(action==='sync')return host(profile,id,input,authToken);
  if(action==='list')return {invites:list(id),settings:settings(id)};
  if(!r||r.host!==input.host||r.authToken!==authToken)fail(409,'Ouvrez d’abord la session MJ');
  if(action==='close'){rooms.delete(id);return {ok:true};}
  if(action==='settings'){const value=playSettings(input.settings);db.prepare('INSERT INTO play_settings VALUES(?,?) ON CONFLICT(project) DO UPDATE SET payload=excluded.payload').run(id,JSON.stringify(value));return {settings:value};}
  if(action==='invite'){
   const name=cleanName(input.name);if(!name)fail(400,'Nom du joueur nécessaire');if(rows.all(id).length>=32)fail(400,'Maximum 32 invitations');
   const token=randomBytes(32).toString('hex'),guestId=randomUUID();db.prepare('INSERT INTO invites(id,project,name,token_hash,created) VALUES(?,?,?,?,?)').run(guestId,id,name,hash(token),now());
   return {id:guestId,token,invites:list(id)};
  }
  const guest=typeof input.id==='string'&&byId.get(id,input.id);if(!guest)fail(404,'Invitation inconnue');
  if(action==='revoke'){db.prepare('DELETE FROM invites WHERE project=? AND id=?').run(id,guest.id);presence.delete(guest.id);rates.delete(guest.id);imageAccess.delete(guest.id);r.portalViewCaches?.delete(guest.id);r.walks.delete(guest.id);for(const [key,c]of r.commands)if(c.guestId===guest.id)r.commands.delete(key);return {invites:list(id)};}
  if(action==='rotate'){const token=randomBytes(32).toString('hex');db.prepare('UPDATE invites SET token_hash=? WHERE id=?').run(hash(token),guest.id);presence.delete(guest.id);rates.delete(guest.id);imageAccess.delete(guest.id);r.portalViewCaches?.delete(guest.id);r.walks.delete(guest.id);for(const [key,c]of r.commands)if(c.guestId===guest.id)r.commands.delete(key);return {id:guest.id,token,invites:list(id)};}
  if(action==='assign'){
   if(input.actorId!==null){const o=r.map?.objects.find(o=>o.id===input.actorId);if(!o||o.type!=='hero'||o.secret||o.visible===false||r.map.groups.some(g=>g.id===o.group&&g.visible===false))fail(400,'Choisissez un personnage joueur visible de la carte active');
    if(rows.all(id).some(a=>a.id!==guest.id&&a.map_id===r.map.id&&a.actor_id===o.id))fail(409,'Personnage déjà attribué');
   }
   db.prepare('UPDATE invites SET map_id=?,actor_id=? WHERE id=?').run(input.actorId===null?null:r.map.id,input.actorId,guest.id);
   imageAccess.delete(guest.id);r.portalViewCaches?.delete(guest.id);r.walks.delete(guest.id);for(const [key,c]of r.commands)if(c.guestId===guest.id)r.commands.delete(key);return {invites:list(id)};
  }
  fail(404,'Commande MJ inconnue');
 }
 function guestAuth(token){if(!validToken(token))fail(401,'Invitation invalide');const g=invite.get(hash(token));if(!g)fail(401,'Invitation révoquée ou inconnue');return g;}
 function assigned(g,r){if(!r?.map||g.map_id!==r.map.id||!g.actor_id)return null;return r.map.objects.find(o=>o.id===g.actor_id&&o.type==='hero'&&o.visible!==false&&!o.secret&&!r.map.groups.some(x=>x.id===o.group&&x.visible===false))||null;}
 function walkStream(g,r,actor){
  let w=r.walks.get(g.id);
  if(!w||w.actorId!==actor.id){w={actorId:actor.id,stream:randomBytes(16).toString('hex'),ack:0,accepted:0,frames:[],motion:walkMotion(),lastAt:now()};r.walks.set(g.id,w);}
  return w;
 }
 function sightWalls(r,level){return r.sight?.matches(r.map.objects)?r.sight.walls(level):W.obstacles(r.map,'blocksSight',level);}
 function sightActors(r){return r.sight?.matches(r.map.objects)?r.sight.actors():r.map.objects.filter(W.character);}
 function portalViews(g,r,actor,config,walls){
  let entry=r.portalViewCaches.get(g.id);
  if(!entry){entry={cache:createPortalPlayerViews(),generation:randomUUID()};r.portalViewCaches.set(g.id,entry);}
  return {generation:entry.generation,views:entry.cache.collect({maps:[r.map,...[...r.portalMaps.values()].map(v=>v.map)]},r.map,actor,{now:now(),settings:config,sourcePortals:r.sourcePortals,walls})};
 }
 const portalImageCache=new WeakMap();
 function portalImageIds(views){
  return [...views.values()].flatMap(v=>{const objects=v.map.objects,old=portalImageCache.get(v.map);if(old?.objects===objects)return old.ids;const ids=campaignImageIds(objects);portalImageCache.set(v.map,{objects,ids});return ids;});
 }
 function state(g,input){
  presence.set(g.id,now());const r=roomFor(g.project),actor=assigned(g,r);
  if(!actor){imageAccess.delete(g.id);r?.portalViewCaches?.delete(g.id);return {version:PLAY_VERSION,status:r?'waiting':'offline',name:g.name};}
  const map=r.map,config=settings(g.project),walls=sightWalls(r,W.levelOf(actor)),actors=[];
  for(const o of sightActors(r))if(actorVisible(map,actor,o,walls))actors.push(publicActor(o,config,o.id===actor.id));
  const {generation,views}=portalViews(g,r,actor,config,walls),known=input.knownPortalViews||{},portalSnapshots=[];
  for(const [id,v] of views){const version=generation+':'+v.version;
   const same=input.knownMap===r.mapVersion&&Object.hasOwn(known,id)&&known[id]===version;
   portalSnapshots.push({id,version,frame:v.frame,actorVersion:v.actorVersion,actors:v.actors,environment:v.map.environment,lighting:v.map.lighting,...(same?{}:{map:{...v.map,objects:v.objects}})});
  }
  const images=new Set([...r.geometryImages,...campaignImageIds(actors),...portalImageIds(views)]);imageAccess.set(g.id,{mapVersion:r.mapVersion,actorId:actor.id,ids:images,at:now()});
  const pings=r.pings.filter(p=>now()-p.at<PLAY_PING_MS&&allowedPoint(map,actor,p,96)).map(p=>({...p,age:now()-p.at}));
  const combat=!!map.combat?.active,visibleIds=new Set(actors.map(o=>o.id)),current=visibleIds.has(r.current)?r.current:null;
  const canMove=canControlHero(map,actor,r.current),w=canMove&&!combat?walkStream(g,r,actor):null;
  const effectClock=now(),live=visibleLiveEffects(map,actor,r,effectClock,walls);
  return {version:PLAY_VERSION,status:'ready',name:g.name,actorId:actor.id,walk:w?{stream:w.stream,ack:w.ack,accepted:w.accepted,motion:w.motion}:null,mapVersion:r.mapVersion,...(input.knownMap!==r.mapVersion?{map:r.geometry}:{}),portalViews:portalSnapshots,actors,environment:map.environment,lighting:map.lighting,effectsVisible:r.effectsVisible!==false,effectClock,...live,settings:config,combat:{active:combat,current,round:r.round,ids:combat?map.combat.ids.filter(id=>visibleIds.has(id)):[]},canMove,pings,online:list(g.project).filter(x=>x.online).length};
 }
 function action(g,input){
  const r=roomFor(g.project),actor=assigned(g,r);if(!actor)fail(403,'Attendez l’attribution d’un personnage par le MJ');
  if(input?.kind==='walk'&&(!canControlHero(r.map,actor,r.current)||r.map.combat?.active))fail(403,'Ce personnage ne peut pas se déplacer maintenant');
  const cmd=normalizeIntent(input);if(!cmd)fail(400,'Action joueur invalide');
  let rate=rates.get(g.id);if(!rate||now()-rate.start>=1000){rate={start:now(),count:0,walkCount:0,pingAt:rate?.pingAt??-Infinity,walkBudget:rate?.walkBudget??18,walkAt:rate?.walkAt??now()};rates.set(g.id,rate);}
  // Smaller walk batches need a separate request quota. The fixed-tick
  // budget below still caps the actual movement speed independently.
  if(cmd.kind==='walk'){if(++rate.walkCount>PLAY_WALK_REQUESTS_PER_SECOND)fail(429,'Trop de paquets de mouvement');}else if(++rate.count>12)fail(429,'Trop d’actions');
  if(cmd.kind==='ping'){
   if(now()-rate.pingAt<700)fail(429,'Attendez avant un nouveau ping');
   if(!allowedPoint(r.map,actor,cmd.point,64))fail(403,'Point hors de votre perception');
   rate.pingAt=now();addPing(r,cmd.point,g.name);return {ok:true};
  }
  if(!canControlHero(r.map,actor,r.current)||cmd.kind==='walk'&&r.map.combat?.active)fail(403,'Ce personnage ne peut pas se déplacer maintenant');
  if(cmd.kind==='walk'){
   const w=walkStream(g,r,actor);if(cmd.stream!==w.stream)fail(409,'Flux de mouvement expiré');
   const fresh=cmd.frames.filter(f=>f.seq>w.accepted);
   if(!fresh.length)return {ok:true,stream:w.stream,accepted:w.accepted};
   if(fresh[0].seq!==w.accepted+1||w.frames.length+fresh.length>WALK_WINDOW){r.walks.delete(g.id);fail(409,'Flux de mouvement à resynchroniser');}
   // Real elapsed server time grants at most 60 simulation ticks/s, with
   // a small burst for packet jitter. No client-supplied duration or pose.
   const at=now();rate.walkBudget=Math.min(24,rate.walkBudget+Math.max(0,at-rate.walkAt)*WALK_HZ/1000);rate.walkAt=at;
   if(fresh.length>rate.walkBudget)fail(429,'Mouvement trop rapide');rate.walkBudget-=fresh.length;
   w.frames.push(...fresh);w.lastAt=at;w.accepted=fresh.at(-1).seq;wakeHost(r);return {ok:true,stream:w.stream,accepted:w.accepted};
  }
  if(cmd.kind==='portal'){
   if(!r.map.combat?.active)fail(403,'Utilisez le déplacement libre hors combat');
   const portal=r.sourcePortals.find(p=>p.id===cmd.portalId);
   if(!portal||portal.target!==r.map.id||!portalActive(r.map,portal,true)||!portalPassageAllowed(portal,'character')||W.levelOf(actor)!==W.levelOf(portal))fail(403,'Portail inaccessible pour ce personnage');
   if(!portalApproachVisible(r.map,actor,portal,W,allowedPoint,16)||portalLanding({maps:[r.map]},r.map,actor,portal,W,{publicOnly:true}).error)fail(403,'Portail inaccessible ou arrivée bloquée');
  }
  if(cmd.kind==='move'&&!r.map.combat?.active)fail(403,'Utilisez le déplacement libre hors combat');
  if(cmd.kind==='move'&&!allowedPoint(r.map,actor,cmd.point,16))fail(403,'Destination hors de portée ou masquée');
  r.commands.set(g.id+':'+cmd.kind,{...cmd,guestId:g.id,actorId:actor.id,mapId:r.map.id,at:now()});wakeHost(r);return {ok:true};
 }
 function image(g,id){
  const r=roomFor(g.project),actor=assigned(g,r),allowed=imageAccess.get(g.id);
  if(!actor||!allowed||allowed.actorId!==actor.id||allowed.mapVersion!==r.mapVersion||now()-allowed.at>PLAY_HOST_TTL||!safeKey(id)||!allowed.ids.has(id))fail(404,'Image inaccessible');
  // Recheck currently visible actors; a prior allowed image must not grant
  // general read access after a character disappears or an assignment changes.
  if(!r.geometryImages.has(id)){
   const walls=sightWalls(r,W.levelOf(actor)),objects=sightActors(r).filter(o=>actorVisible(r.map,actor,o,walls)).map(o=>publicActor(o,settings(g.project),o.id===actor.id));
   if(!campaignImageIds(objects).includes(id)&&!portalImageIds(portalViews(g,r,actor,settings(g.project),walls).views).includes(id))fail(404,'Image inaccessible');
  }
  const projectOwner=r.owner;return projects.storage(projectOwner,g.project).getImage(id);
 }
 return {waitForSync,manage(profile,id,action,input,authToken){const result=manage(profile,id,action,input,authToken);const r=rooms.get(id);if(r)r.owner=profile;return result;},guest(token,action,input){const g=guestAuth(token);if(action==='state')return state(g,input);if(action==='action')return actionHandler(g,input);if(action.startsWith('image/'))return {data:image(g,decodeURIComponent(action.slice(6)))};fail(404,'Route joueur inconnue');},close(){rooms.clear();presence.clear();rates.clear();imageAccess.clear();db.close();}};
 function actionHandler(g,input){return action(g,input);}
}
