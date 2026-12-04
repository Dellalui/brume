import {createRiftWarp} from './rift-transfer.mjs';
import {rebaseRiftExpiries} from './rift-portals.mjs';
import * as W from './world.mjs';
import {renderer} from './scene.mjs';
import {createPartyVisionCache} from './party-vision.mjs';
import {cameraFromHeading} from './player-control.mjs';
import {createWalkPrediction,putWalkPose} from './play-motion.mjs';
import {normalizeSettings} from './settings-store.mjs';
import {RESOLUTION_OPTIONS,normalizeResolution} from './render-size.mjs';
import {npcImageURL} from './npc-presets.mjs';
import {campaignImageIds} from './campaign-transfer.mjs';
import {createPlayAPI} from './play-api.mjs';
import {PLAY_VERSION,PLAY_POLL_MS,PLAY_WALK_SEND_MS,PLAY_IDLE_POLL_MS,PLAY_INTERPOLATION_MAX_MS,PLAY_PING_MS,validPoint,playSettings} from './play-protocol.mjs';
import {paintPlayOverlay,mergePings} from './play-overlay.mjs';
import {mountCanvasHUD} from './canvas-hud.mjs';
import {ageLiveImpacts} from './play-presentation.mjs';
import {createLiveFlightPresentation} from './play-flight.mjs';
import {selfEffects,nearbyImpactTint} from './play-self-effects.mjs';
const $=id=>document.getElementById(id),canvas=$('guestGame'),hud=$('guestHud'),ctx=hud.getContext('2d'),cover=$('guestCover');
const fragment=new URLSearchParams(location.hash.slice(1));let token=fragment.get('invite');if(!token)try{token=sessionStorage.getItem('brume-guest-token');}catch{}
const server=!!document.querySelector('meta[name="brume-storage"][content="server"]');
const riftWarp=createRiftWarp();
let api,scene=null,map=null,staticObjects=[],actor=null,state=null,knownMap=null,epoch=0,visionEpoch=0,cache=createPartyVisionCache(),lights=null,explored=new Set(),images=new Map(),loadingImages=new Map(),pings=[],measurement=null,tool='move',keys=new Set(),pendingFrame=false,transition=null,drag=null,stopped=false,polling=false,walkBusy=false,lastIntent='',noticeUntil=0,ready=false,visualActors=new Map(),portalViews=new Map(),portalHoverId=null,portalSelectedId=null,portalSelectedUntil=0;
const prediction=createWalkPrediction(),videoDefaults=normalizeSettings({}).video;
const resolutionSelect=$('guestResolution');
for(const [id,label] of RESOLUTION_OPTIONS){const option=document.createElement('option');option.value=id;option.textContent=label;resolutionSelect.append(option)}
try{resolutionSelect.value=normalizeResolution(localStorage.getItem('brume-guest-resolution'))}catch{resolutionSelect.value='auto'}
resolutionSelect.addEventListener('change',()=>{try{localStorage.setItem('brume-guest-resolution',normalizeResolution(resolutionSelect.value))}catch{}schedule()});
let lightKey='',guestHUD=null,remoteImpacts=[],remoteImpactAt=0,lastHudKey='',selfEffectKey='',flightFrames=0;
const remoteFlights=createLiveFlightPresentation();
const walkDiagnostics=new URLSearchParams(location.search).has('walkDiagnostics');
const localVideo=()=>({...videoDefaults,resolution:resolutionSelect.value,horizon:$('guestHorizon').value,lod:$('guestLevel').value,effects:$('guestEffects').value,portalQuality:$('guestPortalQuality').value,portalAdaptive:$('guestPortalAdaptive').checked,portalTargetFps:Number($('guestPortalTarget').value)});
const guestBars=()=>actor?W.displayBars({...actor,showHealth:actor.showHealth&&$('guestHealth').checked,bars:$('guestBars').checked?actor.bars:[]}):[];
const playerHud=()=>ready&&actor?{id:actor.id,name:actor.name,bars:guestBars(),wallet:actor.wallet||[],body:$('guestHealth').checked?actor.bodyCondition:null}:null;
function syncGuestHud(){const key=JSON.stringify(playerHud());if(key!==lastHudKey){lastHudKey=key;guestHUD?.schedule();}}
function syncSelfEffects(impacts=[]){
 const active=$('guestSelfFeedback').checked&&ready?selfEffects(actor,map):[],key=JSON.stringify(active),node=$('guestSelfFx'),label=$('guestSelfFxLabel');
 if(key!==selfEffectKey){selfEffectKey=key;node.hidden=!active.length;label.textContent=active.map(e=>e.label).join(' · ');if(active.length)node.style.setProperty('--self-fx-color',active[0].color);}
 const tint=$('guestSelfImpact'),near=$('guestSelfFeedback').checked&&ready?nearbyImpactTint(actor,map,impacts):null;
 tint.hidden=!near;if(near){tint.style.setProperty('--self-fx-color',near.color);tint.style.opacity=String(near.alpha);}
}
function message(text){$('guestNotice').textContent=text;$('guestNotice').hidden=false;noticeUntil=performance.now()+2400;schedule();}
function clearKeys(){keys.clear();lastIntent='';schedule();}
function waiting(title,detail){document.body.dataset.guestReady='false';delete document.body.dataset.guestMode;delete document.body.dataset.guestTransition;ready=false;riftWarp.reset();prediction.reset();remoteImpacts=[];remoteFlights.clear();remoteImpactAt=0;lastHudKey='';selfEffectKey='';$('guestSelfFx').hidden=$('guestSelfImpact').hidden=true;guestHUD?.schedule();delete canvas.dataset.pose;lightKey='';state=null;actor=null;knownMap=null;map=null;visualActors.clear();portalViews.clear();staticObjects=[];pings=[];measurement=null;transition=null;cache.clear();explored.clear();images.clear();loadingImages.clear();clearKeys();if(document.pointerLockElement===canvas)document.exitPointerLock?.();scene?.dispose();scene=null;$('guestCoverTitle').textContent=title;$('guestCoverText').textContent=detail;cover.hidden=false;$('guestTools').hidden=$('guestHelp').hidden=$('guestCrosshair').hidden=$('guestOptions').hidden=true;ctx.clearRect(0,0,hud.width,hud.height);}
function selectTool(t){tool=t;measurement=null;portalHoverId=portalSelectedId=null;portalSelectedUntil=0;for(const k of ['move','ping','measure'])$('guest'+k[0].toUpperCase()+k.slice(1)).classList.toggle('active',k===t);if(t!=='move'){clearKeys();if(document.pointerLockElement===canvas)document.exitPointerLock?.();}schedule();}
function chooseMode(combat,initial=false){
 const c=map.camera,next=combat?'third':'first';if(c.mode===next)return;
 const from={mode:c.mode,angle:c.angle,tilt:c.tilt,distance:c.distance,scout:c.scout};
 c.mode=next;c.tilt=next==='third'?.65:0;c.distance=5;c.scout={x:0,y:0,z:0};
 if(combat&&document.pointerLockElement===canvas)document.exitPointerLock?.();
 if(!initial){transition={from,start:performance.now()};c.transition={from,progress:0};clearKeys();}else{transition=null;delete c.transition;}
}
async function loadImages(objects,generation,stillAllowed=()=>true){
 for(const id of campaignImageIds(objects)){
  if(images.has(id)||loadingImages.has(id))continue;
  const job=(async()=>{try{const data=npcImageURL(id)||(await api('image/'+encodeURIComponent(id),{},'GET')).data;if(!data||knownMap!==generation||!stillAllowed())return;const im=await new Promise((ok,fail)=>{const a=new Image();a.onload=()=>ok(a);a.onerror=fail;a.src=data;});if(knownMap!==generation||!stillAllowed())return;const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);im.pixels=g.getImageData(0,0,c.width,c.height).data;images.set(id,im);schedule();}catch{}finally{if(loadingImages.get(id)===job)loadingImages.delete(id);}})();loadingImages.set(id,job);
 }
 // Built-in sprites do not occur in campaignImageIds, but the same renderer
 // needs them alongside personal images.
 for(const o of objects)for(const id of [o.imageId,...Object.values(o.frames||{}),...Object.values(o.frameSets||{}).flatMap(Object.values)]){
  const url=npcImageURL(id);if(!url||images.has(id)||loadingImages.has(id))continue;
  const im=new Image();loadingImages.set(id,im);im.onload=()=>{if(knownMap===generation&&stillAllowed()){const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);im.pixels=g.getImageData(0,0,c.width,c.height).data;images.set(id,im);schedule();}if(loadingImages.get(id)===im)loadingImages.delete(id);};im.onerror=()=>loadingImages.delete(id);im.src=url;
 }
}
function acceptPortalViews(next){
 const seen=new Set(),changed=[];
 for(const packet of next.portalViews||[]){
  const {id,version,frame,actorVersion,actors}=packet;
  let entry=portalViews.get(id);
  if(!entry||entry.version!==version){
   if(!packet.map){portalViews.delete(id);continue;}
   rebaseRiftExpiries(packet.map,next.effectClock,Date.now());entry={map:packet.map,objects:packet.map.objects.slice(),frame,version,actorVersion:-1,loadedAt:-Infinity};
   portalViews.set(id,entry);changed.push(id);
  }
  seen.add(id);entry.frame=frame;if(packet.environment)entry.map.environment=packet.environment;if(packet.lighting)entry.map.lighting=packet.lighting;
  if(entry.actorVersion!==actorVersion){
   const old=entry.actorIds||[],ids=(actors||[]).map(o=>o.id),nextIds=new Set(ids);
   entry.actorIds=ids;entry.actorVersion=actorVersion;
   entry.map.objects=entry.objects.concat(actors||[]);
   if(old.some(id=>!nextIds.has(id)))entry.map.portalViewVisibilityVersion=actorVersion;
   if(old.join('|')!==ids.join('|'))entry.map.portalViewActorVersion=actorVersion;
   changed.push(id);
  }
 }
 for(const id of portalViews.keys())if(!seen.has(id))portalViews.delete(id);
 const at=performance.now();
 for(const [id,entry]of portalViews)if(changed.includes(id)||at-entry.loadedAt>1000){
  entry.loadedAt=at;
  loadImages(entry.map.objects,knownMap,()=>portalViews.get(id)===entry);
 }
}
function accept(next){
 if(next.version!==PLAY_VERSION){waiting('Serveur Brume à mettre à jour','Fermez puis redémarrez le serveur sur la dernière version de main, rechargez le MJ et la page joueur. Les effets réseau exigent la même version des deux côtés.');return;}
 if(next.status!=='ready'){if(map||!cover.hidden||ready)waiting(next.status==='offline'?'MJ hors ligne':'En attente de personnage',next.status==='offline'?'Le MJ doit ouvrir la session de la campagne.':'Bonjour '+next.name+'. Le maître du jeu doit vous attribuer un personnage avant de jouer.');return;}
 const self=next.actors.find(o=>o.id===next.actorId);if(!self){waiting('Personnage indisponible','Attendez une attribution valide.');return;}
 const newMap=!map||next.mapVersion!==knownMap||state?.actorId!==next.actorId,oldMap=map,oldCamera=map?.camera,oldActorId=state?.actorId;
 const previousSelf=state?.actors?.find(o=>o.id===next.actorId),riftCrossed=!!previousSelf&&oldActorId===next.actorId&&Number.isSafeInteger(self.riftTransit)&&self.riftTransit>(previousSelf.riftTransit||0);
 if(riftCrossed)riftWarp.start();else if(oldActorId!==next.actorId)riftWarp.reset();
 if(newMap){
  if(!next.map){knownMap=null;portalViews.clear();prediction.reset();schedule();return;}
  rebaseRiftExpiries(next.map,next.effectClock,Date.now());const same=oldMap?.id===next.map.id&&oldActorId===next.actorId;
  knownMap=next.mapVersion;epoch++;cache.clear();if(!same)portalViews.clear();
  if(same){Object.assign(oldMap,next.map);map=oldMap;map.camera=oldCamera;}else{prediction.reset();map=next.map;explored.clear();visualActors.clear();measurement=null;pings=[];ready=false;map.camera={...map.camera,mode:next.combat.active?'third':'first',angle:cameraFromHeading(self.facing||0),tilt:next.combat.active?.65:0,distance:5};transition=null;}
  staticObjects=next.map.objects;remoteImpacts=[];if(!same)remoteFlights.clear();
  if(!scene)scene=renderer(canvas);
 }
 state=next;const timestamp=performance.now(),seen=new Set(),free=!!next.walk&&!next.combat.active&&next.canMove;
 for(const o of next.actors){seen.add(o.id);let v=visualActors.get(o.id);if(!v){v={object:{...o},from:{x:o.x,y:o.y,voxelZ:o.voxelZ,facing:o.facing},to:o,at:timestamp,sampleAt:timestamp};visualActors.set(o.id,v);}else{const old=v.object,source=riftCrossed&&o.id===self.id?o:old,from={x:source.x,y:source.y,voxelZ:source.voxelZ,facing:source.facing};
   // Repeated snapshots must not restart an in-progress interpolation.
   if(['x','y','voxelZ','facing'].some(k=>v.to[k]!==o[k])){v.from=from;v.duration=Math.max(16,Math.min(PLAY_INTERPOLATION_MAX_MS,timestamp-v.sampleAt));v.at=timestamp;}
   v.sampleAt=timestamp;v.to=o;Object.assign(old,o);if(!o.showHealth){delete old.hp;delete old.max;}if(!o.bodyCondition)delete old.bodyCondition;if(!o.wallet)delete old.wallet;old.x=from.x;old.y=from.y;old.facing=from.facing;if(from.voxelZ!==undefined)old.voxelZ=from.voxelZ;else delete old.voxelZ;}}
 for(const id of visualActors.keys())if(!seen.has(id))visualActors.delete(id);
 actor=visualActors.get(self.id).object;const objects=staticObjects.concat([...visualActors.values()].map(v=>v.object));if(!map.objects||map.objects.length!==objects.length||objects.some((o,i)=>map.objects[i]!==o))map.objects=objects;map.editLevel=W.levelOf(actor);map.camera.followId=actor.id;
 map.combat={active:next.combat.active,ids:next.combat.ids};map.environment=next.environment||map.environment;map.lighting=next.lighting||map.lighting;
 const clockOffset=Number.isFinite(next.effectClock)?Date.now()-next.effectClock:0;map.effectsVisible=next.effectsVisible!==false;map.effects=(next.effects||[]).map(e=>({...e,createdAt:e.createdAt+clockOffset,endsAt:e.endsAt===null?null:e.endsAt+clockOffset}));remoteImpacts=(next.impacts||[]).filter(e=>e.phase!=='flight');remoteFlights.update(next.impacts||[],timestamp);remoteImpactAt=timestamp;$('guestActorLevel').textContent=String(W.levelOf(self));
 chooseMode(next.combat.active,newMap&&oldMap?.id!==map.id);if(!next.canMove)clearKeys();
 if(free){prediction.reconcile(map,self,next.walk,newMap||riftCrossed);if(prediction.pose)putWalkPose(actor,prediction.pose);}else{prediction.reset();delete map.camera.firstEye;}
 const nextLightKey=JSON.stringify([knownMap,map.lighting,map.editLevel,next.actors.filter(o=>o.light||o.blocksSight).map(o=>[o.id,Math.round(o.x*2),Math.round(o.y*2),Math.round(W.elevation(o,map)*2),o.light,o.blocksSight])]);
 if(!lights||nextLightKey!==lightKey){lightKey=nextLightKey;lights=W.buildLights(map);}visionEpoch++;pings=mergePings(pings,next.pings);$('guestTools').hidden=$('guestHelp').hidden=false;
 $('guestStatus').textContent=self.name+' · '+(next.combat.active?'Tour '+next.combat.round+(next.canMove?' · À vous':' · Attendez votre tour'):'Exploration')+' · '+next.online+' connecté(s)';
 $('guestMove').disabled=!next.canMove;$('guestCrosshair').hidden=map.camera.mode!=='first';loadImages(newMap?map.objects:next.actors,knownMap);acceptPortalViews(next);syncGuestHud();schedule();
}
async function poll(){if(stopped||polling)return;polling=true;const started=performance.now();try{accept(await api('state',{knownMap,knownPortalViews:Object.fromEntries([...portalViews].map(([id,v])=>[id,v.version]))}));}catch(e){waiting(e.status===401?'Invitation invalide':'Connexion interrompue',e.status===401?'Ce lien a été révoqué ou n’existe plus.':'Reconnexion automatique lorsque le serveur répondra.');if(e.status===401)stopped=true;}finally{polling=false;if(!stopped)setTimeout(poll,Math.max(4,(state?.status==='ready'?PLAY_POLL_MS:PLAY_IDLE_POLL_MS)-(performance.now()-started)));}}
function draw(){
 pendingFrame=false;const now=performance.now();if(noticeUntil&&now>=noticeUntil){$('guestNotice').hidden=true;noticeUntil=0;}
 if(!map||!scene||!actor||!state)return;
 let animating=false;for(const v of visualActors.values()){if(v.object===actor&&prediction.enabled)continue;const t=Math.min(1,(now-v.at)/(v.duration||PLAY_POLL_MS)),a=v.from,b=v.to,o=v.object;for(const k of ['x','y','voxelZ'])if(Number.isFinite(a[k])&&Number.isFinite(b[k]))o[k]=a[k]+(b[k]-a[k])*t;else if(b[k]!==undefined)o[k]=b[k];if(t>=1&&b.voxelZ===undefined)delete o.voxelZ;if(Number.isFinite(a.facing)&&Number.isFinite(b.facing))o.facing=a.facing+W.mod(b.facing-a.facing+Math.PI,W.TAU)*t-Math.PI*t;else if(b.facing!==undefined)o.facing=b.facing;animating||=t<1&&(a.x!==b.x||a.y!==b.y||a.voxelZ!==b.voxelZ||a.facing!==b.facing);}
 if(transition){const t=Math.min(1,(now-transition.start)/650);map.camera.transition={from:transition.from,progress:t};if(t>=1){transition=null;delete map.camera.transition;}else animating=true;}
 if(prediction.enabled&&ready&&!map.combat.active){const controls=walkControls();animating=prediction.advance(map,controls,now)||animating;if(prediction.pose)putWalkPose(actor,prediction.pose);const eye=prediction.motion?.crouched?W.eyeHeight(actor)*.68:undefined;if(eye!==undefined)map.camera.firstEye=eye;else delete map.camera.firstEye;}
 let sight=new Map(),display=new Map(),allowed=new Set(),vision=new Set(),pending=false;
 if(map.combat.active){const v=cache.collect(map,[actor],lights,epoch,{budgetMs:2,maxRays:96});sight=v.sight;display=v.display;allowed=v.allowed;vision=v.vision;pending=v.pending;for(const tiles of v.newlyExplored.values())for(const k of tiles)explored.add(k);visionEpoch++;}
 const liveImpacts=[...ageLiveImpacts(remoteImpacts,now-remoteImpactAt),...remoteFlights.sample(now)],riftTransferVisual=ready?riftWarp.sample(now):null;scene.render({map,portalViews,riftTransferVisual,portalHighlightId:map.camera.mode==='third'&&tool==='move'?(portalHoverId||(now<portalSelectedUntil?portalSelectedId:null)):null,liveImpacts,feedbackPreferences:{shake:$('guestShake').checked},selfEffectFeedback:$('guestSelfFeedback').checked,staticForestIndex:true,mode:'selected',selection:actor.id,observers:[actor],images,lights,vision,explored,sight,sightAllowed:allowed,sightDisplay:display,visionPending:pending,visionEpoch,visionKey:String(visionEpoch),terrainEpoch:epoch,building:false,showGrid:map.combat.active,showNames:state.settings.names,cutaway:map.combat.active,path:[],localVideo:localVideo(),onAssetReady:schedule,blockSlice:W.maxBlockHeight(map)});
 document.body.dataset.guestMode=map.camera.mode;if(walkDiagnostics){document.body.dataset.guestImpacts=String(liveImpacts.length);document.body.dataset.guestCharges=String(liveImpacts.filter(e=>e.phase==='charge').length);document.body.dataset.guestRenderedCharges=String(scene.debug?.().thrownVisuals.group.children.filter(root=>root.getObjectByName('Zone de charge')).length||0);const stats=scene.debug?.().thrownVisuals.stats();document.body.dataset.guestRenderedImpacts=String(stats?.active||0);document.body.dataset.guestRenderedFlights=String(stats?.flights||0);if(stats?.flights)flightFrames++;document.body.dataset.guestFlightFrames=String(flightFrames);document.body.dataset.guestEffects=String(map.effects?.length||0);const vfx=scene.debug?.();document.body.dataset.guestSelfFxCount=String(vfx?.selfFxCount||0);document.body.dataset.guestShakeMagnitude=String(vfx?.shakeMagnitude||0);document.body.dataset.guestVfxQuality=vfx?.vfxQuality||'';document.body.dataset.guestVfxParticles=String(vfx?.vfxStats?.ambient?.particles||0);document.body.dataset.guestVfxBatches=String(vfx?.vfxStats?.ambient?.uploads||0);document.body.dataset.guestTilt=String(map.camera.tilt);document.body.dataset.guestPending=String(prediction.pending);canvas.dataset.pose=JSON.stringify({x:actor.x,y:actor.y,z:actor.voxelZ});}document.body.dataset.guestTransition=String(!!transition);
 if(scene.worldReady(map)){ready=true;document.body.dataset.guestReady='true';cover.hidden=true;}else{ready=false;document.body.dataset.guestReady='false';cover.hidden=false;$('guestCoverTitle').textContent=map.name||'Chargement du monde';$('guestCoverText').textContent='Préparation de votre vue du monde…';}
 const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(hud.width!==w||hud.height!==h){hud.width=w;hud.height=h;}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
 syncGuestHud();syncSelfEffects(liveImpacts);const bars=guestBars();hud.setAttribute('aria-label',actor.name+(bars.length?' · '+bars.map(b=>b.name+' '+b.value+' / '+b.max).join(' · '):''));
 paintPlayOverlay(ctx,r.width,r.height,p=>scene.projectPoint(p),{pings,measurement,now});
 if(animating||pending||!ready||riftWarp.active||liveImpacts.length||scene.hasAnimation?.()||pings.some(p=>now-p.localAt<PLAY_PING_MS)||noticeUntil)schedule();
}
function schedule(){if(!pendingFrame){pendingFrame=true;requestAnimationFrame(draw);}}
async function send(intent){try{await api('action',intent);}catch(e){message(e.message);}}
function point(e){const r=canvas.getBoundingClientRect();return scene?.world(e.clientX-r.left,e.clientY-r.top);}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
 if(!ready||!map||!actor)return;canvas.focus();if(e.button===2||e.button===1){drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 if(tool==='move'&&!map.combat?.active){if(document.pointerLockElement!==canvas){try{const p=canvas.requestPointerLock?.();p?.catch?.(()=>message('Capture souris indisponible : maintenez le clic droit pour regarder.'));}catch{message('Capture souris indisponible : maintenez le clic droit pour regarder.');}}return;}
 if(tool==='move'&&map.camera.mode==='third'&&state.canMove&&!transition){const r=canvas.getBoundingClientRect(),id=scene.pickPortalPassage?.(e.clientX-r.left,e.clientY-r.top);if(id){const portal=map.objects.find(o=>o.id===id);if(portal?.portalConfig?.viewMode==='observe'||portal?.portalConfig?.passCharacters===false){message('Cette ouverture ne peut pas être traversée.');return;}portalSelectedId=id;portalSelectedUntil=performance.now()+2500;schedule();send({kind:'portal',portalId:id});return;}}
 const p=point(e);if(!validPoint(p))return;
 if(tool==='ping'){send({kind:'ping',point:{x:p.x,y:p.y,z:p.z}});return;}
 if(tool==='measure'){if(!measurement||measurement.complete){measurement={a:p,b:p,complete:false};}else{measurement.b=p;measurement.complete=true;}schedule();return;}
 if(state.canMove&&map.combat?.active&&!transition)send({kind:'move',point:{x:p.x,y:p.y,z:p.z}});
};
document.addEventListener('mousemove',e=>{if(!map||document.pointerLockElement!==canvas)return;map.camera.angle=W.mod(map.camera.angle-e.movementX*.003,W.TAU);map.camera.tilt=W.clamp(map.camera.tilt+e.movementY*.003,-.95,.96);schedule();});
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==canvas)clearKeys();});
canvas.onpointermove=e=>{if(!map||document.pointerLockElement===canvas)return;if(drag){map.camera.angle=W.mod(map.camera.angle-(e.clientX-drag.x)*.006,W.TAU);map.camera.tilt=W.clamp(map.camera.tilt+(e.clientY-drag.y)*.005,-.95,.96);drag={x:e.clientX,y:e.clientY};schedule();}else if(tool==='measure'&&measurement&&!measurement.complete){const p=point(e);if(validPoint(p)){measurement.b=p;schedule();}}else if(tool==='move'&&map.camera.mode==='third'&&state?.canMove&&!transition){const r=canvas.getBoundingClientRect(),id=scene.pickPortalPassage?.(e.clientX-r.left,e.clientY-r.top)||null;if(portalHoverId!==id){portalHoverId=id;schedule();}}};
canvas.onpointerleave=()=>{if(portalHoverId){portalHoverId=null;schedule();}};
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};canvas.addEventListener('wheel',e=>{if(!map||map.camera.mode!=='third')return;e.preventDefault();map.camera.distance=W.clamp(map.camera.distance*Math.exp(e.deltaY*.001),1.5,14);schedule();},{passive:false});
const movementKeys=new Set(['KeyW','KeyZ','ArrowUp','KeyS','ArrowDown','KeyA','KeyQ','ArrowLeft','KeyD','ArrowRight','Space','ShiftLeft','ShiftRight','ControlLeft','ControlRight']);
function walkControls(){
 const has=(...codes)=>codes.some(k=>keys.has(k)),active=ready&&state?.canMove&&!map?.combat.active&&!transition&&tool==='move'&&$('guestOptions').hidden&&!document.hidden;
 return {angle:map?.camera.angle||0,forward:active?Number(has('KeyW','KeyZ','ArrowUp'))-Number(has('KeyS','ArrowDown')):0,side:active?Number(has('KeyD','ArrowRight'))-Number(has('KeyA','KeyQ','ArrowLeft')):0,jump:!!active&&has('Space'),crouch:!!active&&has('ShiftLeft','ShiftRight'),sprint:!!active&&has('ControlLeft','ControlRight')};
}
window.addEventListener('keydown',e=>{if(!ready||e.target?.matches?.('input,select,button'))return;if(e.code==='Escape'){clearKeys();selectTool('move');return;}if(e.code==='KeyP'){selectTool('ping');return;}if(e.code==='KeyM'){selectTool('measure');return;}if(movementKeys.has(e.code)&&!map?.combat.active){e.preventDefault();keys.add(e.code);schedule();}});
window.addEventListener('keyup',e=>{keys.delete(e.code);schedule();});window.addEventListener('blur',clearKeys);document.addEventListener('visibilitychange',()=>{if(document.hidden){clearKeys();prediction.pause();}else schedule();});
async function sendWalk(){
 if(stopped)return;
 const started=performance.now();
 if(ready&&state?.canMove&&!map?.combat.active&&!walkBusy){
  const packet=prediction.packet();if(packet){walkBusy=true;
   try{prediction.confirm(await api('action',packet));}
   catch(e){if(e.status===401||e.status===403||e.status===409){if(prediction.stream===packet.stream)prediction.block();clearKeys();}else if(e.status!==429)message('Synchronisation du déplacement…');}
   finally{walkBusy=false;}
  }
 }
 if(!stopped)setTimeout(sendWalk,Math.max(4,PLAY_WALK_SEND_MS-(performance.now()-started)));
}
guestHUD=mountCanvasHUD(document,{state:()=>({player:playerHud(),building:false,open:false,category:'',query:'',family:'',propertiesOpen:false,weather:null,selection:null,monitor:null,context:null})},{guest:true,viewportId:'guestViewport',worldId:'guestGame'});
sendWalk();
for(const k of ['Move','Ping','Measure'])$('guest'+k).onclick=()=>selectTool(k.toLowerCase());$('guestSettings').onclick=()=>{$('guestOptions').hidden=!$('guestOptions').hidden;clearKeys();if(document.pointerLockElement===canvas)document.exitPointerLock?.();};for(const id of ['guestHealth','guestBars','guestHorizon','guestLevel','guestEffects','guestPortalQuality','guestPortalAdaptive','guestPortalTarget','guestSelfFeedback','guestShake'])$(id).onchange=()=>{syncGuestHud();schedule();};window.addEventListener('resize',schedule);window.addEventListener('pagehide',()=>{stopped=true;clearKeys();guestHUD?.dispose();scene?.dispose();});
if(!server){waiting('Serveur de partie nécessaire','Les invitations fonctionnent sur le serveur Brume SQLite, pas sur GitHub Pages.');}
else if(!/^[a-f0-9]{64}$/.test(token||'')){waiting('Lien manquant','Utilisez le lien personnel transmis par le maître du jeu.');}
else{try{sessionStorage.setItem('brume-guest-token',token);history.replaceState(null,'',location.pathname);}catch{}api=createPlayAPI({token});poll();}
