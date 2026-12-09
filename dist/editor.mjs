import {makeSharedSphere} from './rift-shared-sphere.mjs';
import {screenWaterStatusLabel} from './water-screen-reflection.mjs';
import {FOREST_LOD_LEVELS,normalizePlayerViewDistance,playerViewDistance} from './render-detail.mjs';
import {createPerformanceTrace} from './performance-trace.mjs';
import {mountPerformancePanel} from './performance-panel.mjs';
import {advanceNaturalForest,breakNaturalTreeBlock} from './natural-forest.mjs';
import {naturalBlockResidencyStats} from './natural-block-residency.mjs';
import {usesBlockTrees} from './voxel-tree.mjs';
import {placeTreeBlocks} from './tree-block-placement.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {ensureTreeTypes,saveTreeType,makeTreeItem,advanceTreeSequence} from './tree-types.mjs';
import {applyTreePlanting,treePlantingPlan} from './tree-neighbors.mjs';
import {createTreePreviewCache} from './tree-preview-cache.mjs';
import {rayTreeBox} from './tree-construction-collision.mjs';
import {removeUnsupportedTrees} from './tree-support.mjs';
import {aimedDoor,doorAccess} from './door-interaction.mjs';
import {activationSettings,activationLibrary,chooseActivationRecipe,activationRecipe,blockRef,activationKey,resolveActivationBlock,setActivation,canActivateBlock,createActivationQueue,applyRecoil,passagePose,crossedActivations,activationVisualPoint} from './block-activation.mjs';
import {MONEY_ICONS,moneyAmount,walletValues,monitorConfig} from './character-ledger.mjs';
import {BODY_PARTS,bodyCondition,conditionColor,setBodyPart} from './body-condition.mjs';
import {lightKind,nextCarriedLight} from './carried-light.mjs';
import {playerCameraMode,headingFromCamera,cameraFromHeading,walkPlayer,createPlayerMotion} from './player-control.mjs';
import {mountCanvasHUD} from './canvas-hud.mjs';
import {mountPlayHost} from './play-host.mjs';
import {canControlHero,PLAY_PING_MS,validPoint,allowedPoint} from './play-protocol.mjs';
import {applyWalkFrame,walkMotion} from './play-motion.mjs';
import {createWalkCollisionIndex,portalCameraPathClear,clipPortalCameraPath,portalSupportHeight} from './navigation.mjs';
import {openRiftShield,activeRiftShield,shieldStopsShot,updateRiftShieldOwner,clearRiftShield} from './rift-shield.mjs';
import {createRiftTransfer,createRiftWarp} from './rift-transfer.mjs';
import {makeRiftPortal,expireRiftPortals,riftPortalChoices,riftMapChoices,riftDestinationMode} from './rift-portals.mjs';
import {rotationDelta,snapPortalAngle} from './portal-gizmo.mjs';
import {actorRenderPose,createRemotePresentation,createLiveImpactFeed} from './play-presentation.mjs';
import {mergePings} from './play-overlay.mjs';
import {mountTreeGenerator} from './tree-generator-ui.mjs';
import {createThrowComposer} from './throw-composer.mjs';
import {captureUndoWorld as capture,restoreUndoWorld} from './history.mjs';
import {enableSparseHistory,resetSparseHistory,sparseHistoryStats} from './sparse-history.mjs';
import {projectileCollisionStats} from './projectile-collision.mjs';
import {createSaveQueue} from './save-schedule.mjs';
import {createForestSaveJournal,forestSaveStamp} from './forest-save-journal.mjs';
import {surfaceDefinition} from './surface-textures.mjs';
import {LIQUID_PRESETS,normalizeLiquidStyle,applyLiquidStyle} from './liquid-style.mjs';
import {mountLiquidControls} from './liquid-controls.mjs';
import * as CT from './creative-tools.mjs';
import {syncEnvironmentUI} from './environment-ui.mjs';
import {createPartyVisionCache} from './party-vision.mjs';
import {spriteRects} from './sprite-sheet.mjs';
import {NPC_PRESETS,applyNpcPreset,clearNpcPreset,ensureNpcPreset,currentNpcPreset,npcImageURL,npcFrameId} from './npc-presets.mjs';
import {createLocalImageStorage,downloadCampaign} from './campaign-transfer.mjs';
import {createAppearanceViewer,angleFrame,wrapAngle} from './appearance-preview.mjs';
import * as C from './construction.mjs';
import {BLOCK_FORMS,formAllowed,isForm,slotShape,hasBlockForm,orientForm} from './block-forms.mjs';
import {rebuildConnections,updateConnections} from './connected-blocks.mjs';
import {createBlockFormMenu,variantMenuAllowed} from './block-form-menu.mjs';
import * as BT from './block-tools.mjs';
import * as W from './world.mjs';
import {sphereTranslate} from './rift-shared-sphere.mjs';
import {configureNewPortal,normalizePortalConfig,resolvePortalDestination,portalApproachPath,portalEntryNear,portalLanding,portalFrame,portalApproachVisible,disconnectPortal,crossedPortal,flyPortalCrossing,portalWaitingPosition,portalHandoffWait,portalPitch,activeRiftPortals,createPortalCameraLeveler,PORTAL_QUALITY_OPTIONS} from './portals.mjs';
import {mountPortalInspector} from './portal-inspector.mjs';
import {createPortalPlayerViews} from './portal-player-view.mjs';
import {breakPortalTarget,planPortalPlacement,placePortalTarget,portalPlacementBounds,portalBrushBounds,paintPortalTarget} from './portal-edit.mjs';
import {createPortalEpochs} from './portal-stream.mjs';
import {createPathSync,collisionObject} from './path-sync.mjs';
import {movementTarget,stepAltitude,planPortalContinuation,portalContinuationPath} from './movement-target.mjs';
import {advancePortalFall,createPortalFall} from './portal-fall.mjs';
import {createFrameMeter} from './frame-meter.mjs';
import {formatMemoryHud} from './voxel-memory.mjs';
import {setText,setHidden,setValue,setData,setAttr} from './ui-values.mjs';
import {expireEffects,launchEffect,effectEnvelope} from './effect-layer.mjs';
import {THROW_ITEMS,throwConfig,impactRemovalLimit,materialHardness,applyImpact,planImpact,applyImpactBatch,createThrowQueue,createImpactFrameQueue} from './throw-effects.mjs';
import {audioPreferences,listenerPose} from './impact-feedback.mjs';
import {createGameAudio,materialSound} from './game-audio.mjs';
import {createSettingsStore,ACTIONS,controlAction,controlLabel,historyShortcut} from './settings-store.mjs';
import {localGraphicsPatch,writeStressGraphics} from './local-graphics-presets.mjs';
import {mountSettings} from './canvas-settings.mjs';
import {RESOLUTION_OPTIONS} from './render-size.mjs';
import {renderer,requireWebGLScene} from './scene.mjs';
import {rememberInspector,organizeInspector} from './interface.mjs';
import {mountWorkspace,syncDockState,organizeSceneSettings,applyGraphicsProfile,cameraSnapshot,normalizeSearch} from './workspace-ui.mjs';
import {environmentLight,environmentSettings} from './environment.mjs';
import {createWorldClock,weatherAction,formatWorldHour} from './world-clock.mjs';
import {createWorldLoading} from './world-loading.mjs';
import {mountWorldCreator,generationLabel} from './world-creator.mjs';
import {mountSaveIndicator} from './save-indicator.mjs';
var workspaceUI,canvasHUD;
let inventoryOpen=false,inventoryQuery='',inventoryFamily='all',contextState=null;
function closeContext(){if(contextState){contextState=null;canvasHUD?.schedule()}}
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s),canvas=$('#map'),scene=requireWebGLScene(renderer(canvas)),uid=()=>crypto.randomUUID();
const pendingThrownImpacts=createImpactFrameQueue(),throwQueue=createThrowQueue(),blockEffectQueue=createThrowQueue('block-impact'),blockActivations=createActivationQueue();
const rift=createRiftTransfer({clear:portalCameraPathClear,clip:clipPortalCameraPath,surface:portalSupportHeight});const riftWarp=createRiftWarp();let shieldExpiryTimer=null;let riftHud=null,riftExpiry=0,riftExpiryTimer=null,riftExpiryWorld=null,stressRiftShot=null,sharedSphereRecord=null;
const stress=globalThis.brumesStress||null,preferences=createSettingsStore(stress?.settingsStorage||localStorage);
const stressFrameMaps=new WeakMap();let stressFrameSerial=0;// Legacy diagnostic links select the same local preference once. The
// normal settings menu is authoritative after that, even on reload.
const forestLODLink=new URLSearchParams(window.location.search).get('forestLOD');
if(FOREST_LOD_LEVELS.includes(forestLODLink)||forestLODLink==='off'){
 preferences.set('video',{forestLOD:forestLODLink});
 const url=new URL(window.location.href);url.searchParams.delete('forestLOD');
 window.history.replaceState(window.history.state,'',url);
}
const renderVideo=()=>preferences.get().video;const performanceTrace=createPerformanceTrace();const performancePanel=mountPerformancePanel(document,performanceTrace,{settings:()=>preferences.get().video,metadata:()=>({revision:new URL(import.meta.url).searchParams.get('v')||document.querySelector('meta[name="brume-revision"]')?.content||'local',profileBuild:'v36-progressive-memory',nexus:scene.nexusMode,nexusBuild:scene.nexusBuild,logicalProcessors:navigator.hardwareConcurrency??null,devicePixelRatio:window.devicePixelRatio||1,video:renderVideo(),renderSettings:{...map().renderSettings},generation:map().terrainGenerator?.version??null,generationDebug:map().terrainGenerator?.debug??{},treeMode:map().terrainGenerator?.treeMode??'organic'}),setCapture:on=>{preferences.set('video',{profiler:!!on});applyLocal();if(on)performancePanel.show(true);else toast('Capture arrêtée : export JSON disponible.')},notify:toast,onChange:()=>{scene.setProfilerEnabled?.(preferences.get().video.profiler&&preferences.get().video.profilerGPU&&!performanceTrace.paused());schedule()}});let feedbackPreferences=preferences.get().audio,settingsMenu=null;
const gameAudio=createGameAudio({settings:feedbackPreferences});
const unlockAudio=e=>{if(e.isTrusted&&!document.hidden)gameAudio.unlock()};document.addEventListener('pointerdown',unlockAudio,{capture:true,passive:true});document.addEventListener('keydown',unlockAudio,{capture:true,passive:true});
function playWorldSound(kind,point,settings){return gameAudio.play(kind,point,listenerPose(scene.debug?.().camera),settings)}
function playDoorSound(o){const p=W.center(o);playWorldSound(o.open?'door-open':'door-close',{...p,z:W.elevation(o,map())+.8},{range:24,volume:.8})}
function syncFeedbackControls(){for(const [id,key]of [['gameSound','sound'],['gameAmbience','ambience'],['gameShake','shake']])if($('#'+id))$('#'+id).checked=feedbackPreferences[key];setValue($('#gameVolume'),feedbackPreferences.volume);setText($('#gameVolumeValue'),Math.round(feedbackPreferences.volume*100)+' %')}
function changeFeedback(key,value){feedbackPreferences=gameAudio.setSettings(preferences.set('audio',{[key]:value}).audio);if(!feedbackPreferences.shake)scene.resetFeedback?.();syncFeedbackControls();schedule()}
for(const [id,key]of [['gameSound','sound'],['gameAmbience','ambience'],['gameShake','shake']])$('#'+id).onchange=e=>{changeFeedback(key,e.target.checked);if(key==='sound'&&e.target.checked)gameAudio.unlock()};$('#gameVolume').oninput=e=>changeFeedback('volume',Number(e.target.value));syncFeedbackControls();let throwComposer=null,activationTimer=null,inspectedVoxel=null,portalInspected=null,portalBrush=null;
const treePreviewCache=createTreePreviewCache();
let creativeReady=false,creativeStroke=null,creativeTimer=null,creativePreviewTime=0,creativeCategory='blocks',creativeZoneA=null,creativeZoneB=null,creativeZone=null,creativeLastEvent=null;
let loaded;try{loaded=globalThis.brumesLoadedWorld||W.readSavedWorld(localStorage)}catch{loaded={world:W.defaultWorld(),canSave:false,recovered:true}}
let world=loaded.world;
if(!world.playerVisionRevision){for(const m of world.maps)for(const o of m.objects)if(W.character(o)){o.vision??={range:12,dark:2};if(o.vision.angle==null||o.vision.angle===150)o.vision.angle=180;if(o.vision.far==null||o.vision.far===(o.vision.range||12)+6)o.vision.far=64}world.playerVisionRevision=1}
C.initBuilder(world);expireEffects(world);W.upgradePhysics(world);W.upgradePresentation(world);W.upgradeBlockWorld(world);for(const m of world.maps)rebuildConnections(m);const recoverySnapshot=capture(enableSparseHistory(world)),recoveredActors=W.repairEmbeddedActors(world),recoveredTrees=world.maps.reduce((n,m)=>n+removeUnsupportedTrees(m,W).length,0);
const map=()=>world.maps.find(m=>m.id===world.active)||world.maps[0];
const worldClock=createWorldClock();let clockSavedAt=0,clockVisionMap=null,clockVisionAmbient=null;
let livePlay=null,livePings=[],livePingMap=null,pingArmed=false,liveImpactMap=null;
 const liveImpactFeed=createLiveImpactFeed();
 const remotePresentation=createRemotePresentation();
let selection=map().objects.find(W.character)?.id||null,lastActor=selection,mode='play',tool='select',adding=null,viewMode='mj',group='decor',drag=null,aim=null,hover=null,drawBrush=null,route=[],routeFor=null,moving=null,portalPreviewRoute=null,portalArrivalRoute=null,portalHoverId=null,portalArrivalHighlight=null,dirty=true,lights=null,vision=new Set(),lightCache=new Map(),pendingDraw=false,panelZ=25,notesTimer,nextEffectClockCheck=0,addingVariant='oak',placementYaw=0,paletteDrag=null,terrainEpoch=0,visionEpoch=0,visibilityKey='',previewTimer=null,previewCell=null,heldArrows=new Set(),sight=new Map(),sightDisplay=new Map(),sightAllowed=new Set(),sightContext='',sightTime=0;
const images=new Map(),imageLoading=new Map(),undo=[],redo=[],explorations=new Map(),collapsed=new Set();if(recoveredActors||recoveredTrees)undo.push(recoverySnapshot);for(let g of map().groups)if((map().objects.filter(o=>o.group===g.id).length+Object.values(map().blockGroups||{}).filter(id=>id===g.id).length)>12)collapsed.add(g.id);
const selected=()=>map().objects.find(o=>o.id===selection),actor=()=>{let a=selected();return a&&W.character(a)?a:map().objects.find(o=>o.id===lastActor&&W.character(o))};
const groupOf=o=>map().groups.find(g=>g.id===o.group),locked=o=>o.locked||groupOf(o)?.locked;
const portalEpochs=createPortalEpochs(),portalTerrainEpoch=target=>portalEpochs.forMap(target,map(),terrainEpoch);
let effectListWorld=null,effectListKey='';
let creativeAimDirty=false,creativeResume=false;
let buildTab='catalog',effectClock=null,zoneStart=null,zoneEnd=null,blockClipboard=null,skipBlockContext=false;
const pathSync=createPathSync();let pathRevision=0,pathWorker=null,pathRequest=0,pathCallback=null,pathPending=false;try{if(typeof Worker!=='undefined')pathWorker=new Worker(moduleWorkerURL('path-worker.mjs'),{type:'module'})}catch{}
function cancelPath(){portalPreviewRoute=null;portalArrivalRoute=null;portalHoverId=null;pathRequest++;pathCallback=null;pathPending=false;pathWorker?.postMessage({cancel:true})}
function pathKey(id,p){return id+':'+W.cellKey(p.x,p.y)+':'+(p.z??'auto')}
function requestPath(o,dest,callback){let id=++pathRequest;pathCallback=callback;if(!pathWorker){callback(W.findPath(map(),o,dest));return}const state=pathSync.prepare(map());pathRevision=state.revision;pathWorker.postMessage({...state,id,actor:collisionObject(o),destination:dest})}
if(pathWorker){pathWorker.onmessage=({data})=>{if(data.id!==pathRequest||data.revision!==pathRevision)return;if(data.error)pathSync.reset();let cb=pathCallback;pathCallback=null;cb?.(data.path)};pathWorker.onerror=()=>{pathWorker.terminate();pathWorker=null;pathPending=false;pathCallback=null;toast('Calcul du trajet interrompu. Cliquez à nouveau pour réessayer.')};}
function combatants(){let ids=map().combat?.active?new Set(map().combat.ids):null;return map().objects.filter(o=>W.character(o)&&(!ids||ids.has(o.id))).sort((a,b)=>b.init-a.init)}
function openCombat(){$('#startCombat').textContent=map().combat?.active?'Appliquer les participants':'Démarrer le combat';$('#stopCombat').hidden=!map().combat?.active;let root=$('#combatChoices');root.replaceChildren();for(let o of map().objects.filter(W.character)){let label=document.createElement('label');label.className='check';let cb=document.createElement('input');cb.type='checkbox';cb.value=o.id;cb.checked=map().combat?.ids?.includes(o.id)||o.id===selection;let name=document.createElement('span');name.textContent=o.name+' · '+W.TYPES[o.type];let initiative=document.createElement('input');initiative.type='number';initiative.value=o.init||0;initiative.min=-100;initiative.max=1000;initiative.dataset.initiative=o.id;initiative.setAttribute('aria-label','Initiative de '+o.name);label.classList.add('combat-choice');label.append(cb,name,initiative);root.append(label)}$('#combatDialog').showModal()}
function extensionStep(){return Number($('#extensionStep')?.value)||16}
function renderMapActions(){
 const m=map(),root=$('#mapActions');setHidden(root,W.isInfiniteMap(m)||tool!=='extend'||mode!=='build'||viewMode!=='mj');if(root.hidden)return;
 const step=extensionStep(),east=Math.min(step,W.MAX_MAP-m.width),south=Math.min(step,W.MAX_MAP-m.height);
 setText($('#mapActionSummary'),m.width+' × '+m.height+' cases · '+m.chunks.length+' secteurs actifs');
 for(const [dir,n]of [['east',east],['south',south]]){const b=$('#mapAction-'+dir);setText(b,(dir==='east'?'→ Est +':'↓ Sud +')+n);if(b.disabled!==(n<=0))b.disabled=n<=0}
 setHidden($('#mapAction-remove'),!m.extensions?.length);
}
function preserveMapScale(){if(tool==='extend')return;let m=map(),v=scene.view(),r=canvas.getBoundingClientRect(),base=Math.max(8,Math.min((r.width-250)/(m.width+m.height),(r.height-140)/((m.width+m.height)*.5)));m.camera.zoom=v.scale/base;let old=W.project(0,0,0,v),next=W.project(0,0,0,{...v,cx:m.width/2,cy:m.height/2});m.camera.panX+=old.x-next.x;m.camera.panY+=old.y-next.y;}
function extendScene(direction,step=extensionStep()){const m=map();if(W.isInfiniteMap(m))return;if(direction==='east'&&m.width>=W.MAX_MAP||direction==='south'&&m.height>=W.MAX_MAP){toast('Limite atteinte : 4096 cases par côté.');return}change(()=>{if(W.extendMap(m,direction,step)){preserveMapScale();toast('Carte étendue : '+m.width+' × '+m.height+' cases.')}});if($('#mapsDialog').open)renderMaps()}
function askRemoveExtension(){let m=map();if(W.isInfiniteMap(m))return;let last=m.extensions?.at(-1);if(!last)return;let candidate={...m,width:last.width,height:last.height,chunks:last.chunks};if(world.maps.some(other=>other.objects.some(o=>o.type==='portal'&&o.target===m.id&&!W.activeCell(candidate,o.spawnX??1,o.spawnY??1)))){toast('Un passage arrive dans cette extension. Déplacez sa destination avant de la retirer.');return}let removed=W.extensionImpact(m);$('#removeExtensionText').textContent=`Retirer la dernière extension et revenir à ${last.width} × ${last.height} cases ? ${removed.length} élément(s), ainsi que le relief, les effets, le sol et le brouillard de cette zone, seront supprimés. Annuler restera disponible.`;$('#removeExtensionDialog').showModal()}
function toast(text){$('#toast').textContent=text;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),3000)}
let projectLeaving=false,saveRequest=0,fullSavePending=0,partialSavePending=0,lastFullSaveAt=-Infinity,lastSavedWorld=null,lastSavedMap=null,fullSaveRequests=0,cameraSaveRequests=0,forestSaveRequests=0;const forestSaveJournal=createForestSaveJournal();
 const canSaveCamera=()=>viewMode==='mj'&&map().camera.mode==='fly'&&!!globalThis.brumesWorldStorage?.saveCamera&&fullSavePending===0&&partialSavePending===0&&forestSaveJournal.canPatch(map())&&lastSavedWorld===world&&lastSavedMap===map()&&performance.now()-lastFullSaveAt<5000;
 const saveQueue=createSaveQueue(partial=>save(partial),{canPatch:canSaveCamera,canPatchQuiet:()=>usesBlockTrees(map())&&forestSaveJournal.patch(map())===null});
 function queueSave(cameraOnly=false){if(cameraOnly!==true)forestSaveJournal.clear();saveQueue.queue(cameraOnly===true)}
function save(cameraOnly=false){let partial=cameraOnly===true&&canSaveCamera(),patch=partial?forestSaveJournal.patch(map()):null;if(patch===false||patch&&!globalThis.brumesWorldStorage?.saveForest){partial=false;patch=null;}if(!performanceTrace.enabled()||performanceTrace.paused())return saveWorld(partial,patch);const start=performance.now();try{return saveWorld(partial,patch)}finally{performanceTrace.addEvent({type:partial?(patch?'sauvegarde forêt · préparation CPU':'sauvegarde caméra · préparation CPU'):'sauvegarde · préparation CPU',start,duration:performance.now()-start})}}
function saveWorld(partial=false,patch=null){
 if(projectLeaving)return false;saveQueue.cancel();forestSaveJournal.clear();if(!loaded.canSave){$('#saveStatus').textContent='Ancienne sauvegarde protégée · écriture suspendue';return false}
 try{
  const storage=globalThis.brumesWorldStorage;
  if(storage){
   $('#saveStatus').textContent='Enregistrement…';const request=++saveRequest;
   const savingWorld=world,savingMap=map();if(!partial)fullSaveRequests++;else if(patch)forestSaveRequests++;else cameraSaveRequests++;
   const job=partial?(patch?storage.saveForest(savingMap.id,patch):storage.saveCamera(savingMap.id,savingMap.camera)):storage.save(savingWorld);
   if(partial)partialSavePending++;else fullSavePending++;
   Promise.resolve(job).then(()=>{
    if(partial)partialSavePending--;else{fullSavePending--;lastFullSaveAt=performance.now();lastSavedWorld=savingWorld;lastSavedMap=savingMap}
    if(request===saveRequest)$('#saveStatus').textContent=storage.kind==='server'?'Enregistré sur le serveur SQLite':'Enregistré sur ce navigateur';
   },error=>{
    if(partial)partialSavePending--;else fullSavePending--;lastFullSaveAt=-Infinity;
    if(partial&&request===saveRequest){save();return}
    if(request===saveRequest)$('#saveStatus').textContent=storage.kind==='server'?'Serveur : sauvegarde impossible · exportez la campagne puis rechargez':'Sauvegarde impossible · exportez votre monde';
   });return true;
  }
  if(stress)throw Error('Stockage de test indisponible');
  fullSaveRequests++;localStorage.setItem('brumes-v4',JSON.stringify(world));$('#saveStatus').textContent='Enregistré sur ce navigateur';return true;
 }catch{lastFullSaveAt=-Infinity;if(partial)return saveWorld(false);$('#saveStatus').textContent='Stockage plein · sauvegarde impossible';return false}
}
function remember(){flushPendingThrownImpacts();undo.push(capture(world));if(undo.length>35)undo.shift();redo.length=0;updateHistory()}
function updateHistory(){$('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length}
function restore(from,to){riftWarp.reset();cancelRift();riftExpiry=0;flushPendingThrownImpacts();if(!from.length)return;throwQueue.clear();clearBlockActivations();inspectedVoxel=null;clearNavigationInput();effectListWorld=null;stopMovement();to.push(capture(world));world=restoreUndoWorld(from.pop());pruneRifts(true);worldLoading.begin(map());for(const m of world.maps)rebuildConnections(m);pathSync.reset();expireEffects(world);ensureEffectClock();selection=map().objects.some(o=>o.id===selection)?selection:null;dirty=true;lights=null;lightCache.clear();save();refresh();if($('#mapsDialog').open)renderMaps();preload()}
function invalidate(connectionDelta=null,preserveSparseHistory=false){if(!preserveSparseHistory)resetSparseHistory(world);if(connectionDelta)updateConnections(map(),connectionDelta);else rebuildConnections(map());map().buildRevision=(map().buildRevision||0)+1;cancelPath();dirty=true;lights=null;visibilityKey='';terrainEpoch++;lightCache.clear();route=[];routeFor=null;clearTimeout(previewTimer);schedule()}
function change(fn,rebuild=true){stopMovement();remember();fn();for(const o of map().objects){ensureNpcPreset(o);loadNpcAppearance(o)}invalidate();save();if(rebuild)refresh()}
function log(text){world.log.unshift({text,time:new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})});world.log=world.log.slice(0,60);save();renderJournal()}
var partyVisionCache,visionPending=false;
function visibleState(){if(!dirty)return;let m=map();if(!lights){lights=W.buildLights(m,m.editLevel||0,scene.verifiedImpactEdit(m,terrainEpoch));lightCache.clear();visibilityKey=''}let observers=viewMode==='party'?m.objects.filter(o=>o.type==='hero'&&W.levelOf(o)===(m.editLevel||0)):actor()&&W.levelOf(actor())===(m.editLevel||0)?[actor()]:[],context=m.id+':'+viewMode+':'+observers.map(a=>a.id).join(',')+':'+(m.editLevel||0);// Eye-level rendering uses actual depth, not a tactical tile visibility mask.
 if(m.camera.mode==='first'&&viewMode==='selected'){
  const key=context+':first:'+terrainEpoch;
  if(visibilityKey!==key){visibilityKey=key;partyVisionCache?.clear();sight=new Map();sightDisplay=new Map();sightAllowed=new Set();vision=new Set();sightContext=context+':first';visionEpoch++}
  visionPending=false;dirty=false;return
 }
 const signature=context+':'+(m.editLevel||0)+':'+observers.map(a=>[Math.round(a.x),Math.round(a.y),Math.round(a.facing*12/Math.PI),Math.round(W.elevation(a,m)*2),W.eyeHeight(a),JSON.stringify(a.vision)].join(',')).join(';');if(signature===visibilityKey&&!visionPending){dirty=false;return}visibilityKey=signature;if(context!==sightContext){partyVisionCache?.clear();sightDisplay=new Map();sightContext=context;sightTime=0}vision=new Set();sight=new Map();sightAllowed=new Set();visionPending=false;if(viewMode!=='mj'){partyVisionCache??=createPartyVisionCache();let result=partyVisionCache.collect(m,observers,lights,terrainEpoch,{budgetMs:2,maxRays:96});visionPending=result.pending;sight=result.sight;sightAllowed=result.allowed;vision=result.vision;sightDisplay=result.display;for(const [a,tiles]of result.newlyExplored){const key=m.id+':'+a;let visited=explorations.get(key);if(!visited){visited=new Set();explorations.set(key,visited)}for(const t of tiles)visited.add(t)}}visionEpoch++;dirty=visionPending}
// The progressive presentation cache updates confirmed cells in place.
// Never replace it with the incomplete live mask.
function advanceSight(){return false}

function schedule(){if(pendingDraw)return;const requestedAt=performance.now();pendingDraw=true;requestAnimationFrame(()=>{pendingDraw=false;paint(requestedAt)})}
const frameMeter=createFrameMeter();let latestProfileStats=null;
 function updateFrameMeter(){const el=$('#performanceHud');if(!el||document.hidden)return;const s=frameMeter.read(performance.now());const fps=s.idle?'Repos':s.fps===null?'— FPS':Math.round(s.fps)+' FPS';setText(el.querySelector('strong'),fps);if(!el.hidden){const memory=formatMemoryHud(performance.memory?.usedJSHeapSize,scene.hudBufferBytes());setText(el.querySelector('#performanceRam'),memory.heap);setText(el.querySelector('#performanceBuffers'),memory.buffers);}setData(el,'rate',s.idle?'idle':s.fps===null?'idle':s.fps>=50?'good':s.fps>=25?'medium':'slow');const k=n=>n>=1000?(n/1000).toFixed(n>=10000?0:1)+'k':String(n);setText(el.querySelector('small'),s.cpu===null?'En attente de rendu':s.cpu.toFixed(1)+' ms CPU · '+(s.worst==null?'—':Math.round(s.worst))+' ms max · 1 % bas '+(s.low1==null?'—':s.low1.toFixed(1))+' FPS · '+k(s.triangles)+' tri.'+(s.peakPhaseMs>=4? ' · '+s.peakPhase+' '+s.peakPhaseMs.toFixed(1)+' ms':''));const stats=latestProfileStats||scene.stats?.()||{};const reflectStatus=screenWaterStatusLabel(stats.waterSSRStatus,renderVideo().waterReflectionMethod);const small=el.querySelector('small');if(s.cpu!==null&&renderVideo().waterDecor!=='off')setText(small,small.textContent+' · '+reflectStatus);setAttr(el,'title','RAM JS : tas JavaScript utilisé, disponible selon le navigateur. Buffers : allocations des tableaux de géométrie de la scène, sans double comptage des buffers partagés. Ces valeurs ne représentent ni la RAM totale du processus ni la VRAM réelle et ne doivent pas être additionnées. Reflets : '+reflectStatus+' ; '+(stats.waterSSPRSamples||0)+' pixels source SSPR ; '+(stats.waterMirrorPasses||0)+' vues miroir ; '+(stats.waterSSRWorldRenders||0)+' rendu principal. Images réellement rendues par seconde ; CPU moyen, hors temps GPU ; '+s.calls+' appels de dessin. Tampon : '+(stats.bufferWidth||0)+' × '+(stats.bufferHeight||0)+' ; redimensionnements : '+(stats.bufferResizes||0)+' ; ombres locales : '+(stats.pointShadows||0)+' ; passes d’ombres : '+(stats.shadowUpdates||0)+' ; prétransferts GPU estimés : '+(stats.surfacePreflightSectors||0)+' lots / '+Math.round((stats.surfacePreflightEstimatedBytes||0)/1024)+' Kio ; échecs prétransfert : '+(stats.surfacePreflightFailures||0)+' ; workers chunks : '+(stats.chunkWorkers||0)+' actifs / '+(stats.chunkWorkerLimit||0)+' autorisés, concurrence max : '+(stats.chunkWorkerPeak||0)+' ; chunks calculés : '+(stats.chunkWorkerCompleted||0)+' ; installés : '+(stats.chunkWorkerApplied||0)+' ; erreurs : '+(stats.chunkWorkerFailures||0)+' ; secteurs construits : '+(stats.terrainBuilds||0)+' ; secteurs en cache : '+(stats.terrainChunks||0)+' ; sol : '+(stats.groundCells||0)+' cases / '+(stats.groundPlanes||0)+' rectangles ; transferts textures : '+(stats.spriteUploads||0)+' ; relief : '+(stats.reliefBuilds||0)+' ; occlusion : '+(stats.occlusionBuilds||0)+' ; liquides : '+(stats.liquidBuilds||0)+' ; pic CPU : '+(s.cpuPeak?.toFixed(1)||'—')+' ms ; étape la plus lente : '+(s.peakPhase||'—')+' '+(s.peakPhaseMs?.toFixed(1)||'—')+' ms ; p95 : '+(s.p95?.toFixed(1)||'—')+' ms ; p99 : '+(s.p99?.toFixed(1)||'—')+' ms. Repos : rendu à la demande. 1 % bas : inverse du temps moyen des images les plus lentes.')}
 setInterval(()=>{updateFrameMeter();performancePanel.draw()},400);
 const blockForestNextPromotion=new WeakMap(),forestMotion=new WeakMap();
 const worldLoading=createWorldLoading({requestFrame:callback=>requestAnimationFrame(callback),schedule,setLoading(loading,m,portal=false){
  const el=$('#worldLoading');if(!el)return;
  el.classList.toggle('portal-loading',loading&&portal);
  if(loading){if(document.pointerLockElement===canvas)document.exitPointerLock?.();clearNavigationInput();}
  document.body.dataset.worldLoading=String(loading);el.hidden=!loading;$('#app').inert=loading;
  setText($('#worldLoadingName'),m.name||'');setText($('#worldLoadingAnnouncement'),loading?'Préparation du monde : '+(m.name||''):'Monde prêt : '+(m.name||''));
 }});
 function forestStationary(m,now){const followed=m.camera.mode==='third'?m.objects.find(o=>o.id===m.camera.followId&&W.character(o)):null,center=followed?W.center(followed):null,p=followed?{x:center.x,y:W.elevation(followed,m),z:center.y}:m.camera.fly,old=forestMotion.get(m),x=p?.x,y=p?.y,z=p?.z,moved=!old||Math.hypot(x-old.x,y-old.y,z-old.z)>.05||flyKeys.size>0;if(moved){forestMotion.set(m,{x,y,z,at:now});return false;}return now-old.at>=300;}
 const portalCameraLeveler=createPortalCameraLeveler(),playerPortalViews=createPortalPlayerViews();
 let impactVisualSubmissions=0,impactVisualOver20ms=0,impactVisualSubmitMaxMs=0;
 function paint(requestedAt=performance.now()){pruneRifts();const shieldCamera=map().camera;if(updateRiftShieldOwner(map(),map().editLevel||0,viewMode==='mj'&&shieldCamera.mode==='fly'&&shieldCamera.fly?{x:shieldCamera.fly.x,y:shieldCamera.fly.z,z:shieldCamera.fly.y}:null))closeArrivalShield();if(!worldLoading.beforeRender(map()))return;ensurePortalFalls();const frameStart=performance.now(),impactPhases={},committedImpact=flushPendingThrownImpacts(impactPhases),beforeCollision=performance.now(),impacts=[],throwFeedback=[],blockFeedback=[],flightEnds=[],portalThrownEffects=new Map(),portalBlockEffects=new Map(),thrownEffects=throwQueue.advance(map(),mode==='build'&&viewMode==='mj',frameStart,(point,item,level,target)=>{if(item.portalTransfer)startRiftImpact(point,item,target,frameStart);else impacts.push({point,item,level,target});},{world,remoteVisuals:portalThrownEffects,deferTrails:true,presentFreshLayers:!document.hidden,onFeedback:e=>throwFeedback.push(e),onFlightEnd:e=>flightEnds.push(e)}),blockEffects=[...blockEffectQueue.advance(map(),true,frameStart,()=>{},{world,remoteVisuals:portalBlockEffects,presentFreshLayers:!document.hidden,onFeedback:e=>blockFeedback.push(e)}),...blockActivations.visuals(map(),frameStart,W,world)];updateRift(frameStart);if(livePlay?.running)captureLiveImpacts(map(),[...thrownEffects,...blockEffects,...flightEnds],[...throwFeedback,...blockFeedback],frameStart);const beforeImpacts=performance.now();impactPhases['projectiles / collision']=beforeImpacts-beforeCollision;const afterImpacts=performance.now();impactPhases['transaction / autres']=Math.max(0,afterImpacts-frameStart-Object.values(impactPhases).reduce((sum,ms)=>sum+ms,0));if(viewMode!=='mj'&&actor()){const c=map().camera,next=playerCameraMode(map(),viewMode);if(c.mode!==next){c.angle=cameraFromHeading(actor().facing||0);c.tilt=next==='first'?0:.45;c.scout={x:0,y:0,z:0};delete c.firstEye}c.mode=next;c.followId=actor().id}else if(!(viewMode==='mj'&&map().camera.mode==='third'&&map().objects.some(o=>o.id===map().camera.followId&&W.character(o)))&&(map().camera.mode!=='fly'||!map().camera.fly)){map().camera.mode='fly';map().camera.followId=null;map().camera.tilt=.6;recenterPlayer();if(!map().camera.fly)map().camera.fly={x:map().width/2,y:12,z:map().height/2}}if(viewMode==='mj'&&map().camera.mode==='fly'){const leveling=portalCameraLeveler.advance(map().camera,frameStart);if(leveling.changed)creativeAimDirty=true;if(leveling.settled)queueSave(true);if(leveling.active&&!document.hidden)schedule();}else portalCameraLeveler.reset();let immersive=['third','fly','first'].includes(map().camera.mode);setHidden($('#captureCamera'),!immersive);setHidden($('#playerCameraHud'),viewMode==='mj');if(viewMode!=='mj'){let o=actor();setText($('#playerCameraHud'),o?o.name+' · '+o.hp+' / '+(o.max||20)+' PV'+(map().combat?.active?' · Vision '+(o.vision?.range||12)+' cases · au-delà : malus RP':' · Exploration'+(map().camera.mode==='first'?' · Horizon '+playerViewDistance(map(),renderVideo(),o)+' cases':'')):'')}setValue($('#cameraMode'),map().camera.mode||'fly');setText($('#cameraModeLabel'),map().camera.mode==='first'?'PERSONNAGE · 1re PERSONNE':map().camera.mode==='third'?(viewMode==='mj'?'MJ · SUIVI 3e PERSONNE':'PERSONNAGE · VUE TACTIQUE'):'MJ · VOL LIBRE');const forestMap=map(),forestCenters=[],blockForest=usesBlockTrees(forestMap);if(forestMap.terrainGenerator?.version===5){const camera=forestMap.camera.fly;if(viewMode==='mj'&&forestMap.camera.mode==='fly'&&camera&&(!blockForest||camera.y-W.groundAt(forestMap,camera.x,camera.z)<=38))forestCenters.push({x:camera.x,y:camera.z});const followed=forestMap.camera.mode==='third'?forestMap.objects.find(o=>o.id===forestMap.camera.followId&&W.character(o)):null;if(followed)forestCenters.push(W.center(followed));else if(viewMode!=='mj'&&actor())forestCenters.push(W.center(actor()));}const residencyCenters=blockForest?[...forestCenters,...forestMap.objects.filter(W.character).map(W.center),...(forestMap.camera.fly?[{x:forestMap.camera.fly.x,y:forestMap.camera.fly.z}]:[])]:forestCenters;const beforeForest=performance.now(),forestObjects=forestMap.objects,forestStamp=viewMode==='mj'&&forestCenters.length&&globalThis.brumesWorldStorage?.saveForest?forestSaveStamp(forestMap):null;const promotionDue=!rift.busy()&&!impacts.length&&!committedImpact&&(!blockForest||forestStationary(forestMap,beforeForest)&&scene.forestStreamingReady(forestMap)&&beforeForest>=(blockForestNextPromotion.get(forestMap)||0));if(blockForest&&promotionDue)blockForestNextPromotion.set(forestMap,beforeForest+350);const forestToken=blockForest&&promotionDue&&residencyCenters.length?scene.beginRemovalEdit(forestMap,terrainEpoch):null;const forestUpdate=promotionDue?advanceNaturalForest(forestMap,forestCenters,{...(blockForest?{radius:16,maxTrees:1,maxChunks:3,residencyCenters,canRelease:(x,y)=>!scene.canPromoteNaturalSite(forestMap,x,y)}:{}),canPromote:s=>scene.canPromoteNaturalSite(forestMap,s.x,s.y)}):{added:0,changed:false,pending:forestCenters.length>0};if(forestUpdate.changed){const appendOnly=!blockForest&&!!forestStamp&&forestSaveJournal.record(forestMap,forestStamp,forestObjects,forestUpdate);queueSave(appendOnly);if(forestUpdate.added||forestUpdate.removed){if(blockForest){terrainEpoch++;if(forestUpdate.removedVoxels?.length)scene.finishRemovalEdit(forestMap,terrainEpoch,forestToken,{voxels:forestUpdate.removedVoxels,objects:[],ground:0,groundColumns:[]});else if(forestUpdate.addedVoxels?.length)scene.finishRemovalEdit(forestMap,terrainEpoch,forestToken,{voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels:forestUpdate.addedVoxels,voxelPlacement:true});}dirty=true;lights=null;visibilityKey='';lightCache.clear();cancelPath();}}const beforeVisibility=performance.now(),forestMs=beforeVisibility-beforeForest;visibleState();const afterVisibility=performance.now();let transitioning=advanceSight();let explored=new Set();if(viewMode!=='mj'&&map().camera.mode!=='first'){if(viewMode==='selected'&&actor())explored=explorations.get(map().id+':'+actor().id)||explored;else if(viewMode==='party')for(const a of map().objects.filter(o=>o.type==='hero'))for(const k of explorations.get(map().id+':'+a.id)||[])explored.add(k)}const beforeScene=performance.now(),remotePoses=remotePresentation.sample(map(),beforeScene);const portalViews=viewMode==='mj'?(playerPortalViews.clear(),null):playerPortalViews.collect(world,map(),actor(),{now:frameStart,epochFor:portalTerrainEpoch,walls:lights?.walls});renderRiftFrame({map:map(),portalWorldMaps:world.maps,portalViews,portalTerrainEpoch,portalCrossingId:pendingFlyPortal?.source===map()?pendingFlyPortal.id:null,portalRoute:moving?.continuation||(routeFor?.startsWith('portal:')?portalPreviewRoute:null),portalHighlightId:moving?.portal?.id||portalHoverId,portalHighlightIds:portalArrivalHighlight?.map===map()&&frameStart<portalArrivalHighlight.until?portalArrivalHighlight.ids:[],portalSelection:portalInspected?.source===map()?portalInspected.selection:null,portalBrush:mode==='build'&&viewMode==='mj'&&document.pointerLockElement===canvas&&!inventoryOpen&&portalBrush?.source===map()?portalBrush:null,portalRotation:mode==='build'&&viewMode==='mj'&&document.pointerLockElement!==canvas&&!inventoryOpen&&selected()?.type==='portal'&&!locked(selected()),remotePoses,sessionPings:livePingMap===map().id?livePings:[],staticForestIndex:true,selection,images,lights,vision,explored,thrownEffects,blockEffects,portalThrownEffects,portalBlockEffects,throwFeedback,blockFeedback,feedbackTime:frameStart,feedbackPreferences,audio:gameAudio,localVideo:renderVideo(),profileCapture:performanceTrace.enabled()&&!performanceTrace.paused(),mode:viewMode,showGrid:$('#grid').checked,showNames:$('#names').checked,showChunks:$('#chunksVisible').checked,showExtensions:tool==='extend'&&!W.isInfiniteMap(map()),extensionStep:extensionStep(),building:mode==='build',blockSlice:tool==='relief'?Number($('#blockSlice').value):W.maxBlockHeight(map()),blockHeight:Number($('#blockHeight').value)||1,observers:(viewMode==='party'?map().objects.filter(o=>o.type==='hero'):[actor()].filter(Boolean)),path:moving?.path?[{x:moving.actor.x,y:moving.actor.y,z:W.elevation(moving.actor,map())},...moving.path.slice(moving.index)]:route,pathKind:tool==='measure'?'measure':'move',pathMoving:!!moving,brush:drawBrush,cutaway:map().camera.mode!=='first'&&$('#cutaway').checked,lightCache,terrainEpoch,visionEpoch,visionKey:visibilityKey,visionPending,visionTransition:transitioning,sight,sightDisplay,sightAllowed,onAssetReady:schedule});const impactSubmittedAt=performance.now(),firstVisuals=[...thrownEffects,...blockEffects].filter(e=>Number.isFinite(e.firstVisualDueAt)&&(e.level??0)===(map().editLevel||0));let impactVisualSubmitMs=0;for(const e of firstVisuals){const elapsed=Math.max(0,impactSubmittedAt-e.firstVisualDueAt);impactVisualSubmissions++;impactVisualSubmitMs=Math.max(impactVisualSubmitMs,elapsed);impactVisualSubmitMaxMs=Math.max(impactVisualSubmitMaxMs,elapsed);if(elapsed>20)impactVisualOver20ms++;}pendingThrownImpacts.stage(map(),impacts);if(!rift.busy()&&scene.foregroundTerrainWaiting?.()&&!worldLoading.pending())worldLoading.begin(map(),false,true);worldLoading.afterRender(map(),scene.worldReady(map()),worldLoading.pending()?scene.portalWorldReady?.(map()):undefined);if(portalArrivalRoute&&!worldLoading.pending())resumePortalRoute();const beforePreview=performance.now();if(creativeAimDirty&&creativeActive()&&!rift.busy()){creativeAimDirty=false;creativePreview();}const beforeHud=performance.now();setText($('#angleLabel'),Math.round(W.mod(map().camera.angle,W.TAU)*180/Math.PI)+'°');setText($('#zoomLabel'),map().camera.mode==='third'?(map().camera.distance||5).toFixed(1)+' m':map().camera.mode==='fly'?'Alt. '+(map().camera.fly?.y||0).toFixed(1):Math.round(map().camera.zoom*100)+' %');const activeMap=map();if(W.isInfiniteMap(activeMap)){const origin=W.mapSpawn(activeMap),pos=viewMode==='mj'?activeMap.camera.fly:actor()?{x:actor().x,z:actor().y}:activeMap.camera.fly;setText($('#mapSize'),'∞ · X '+Math.floor((pos?.x??origin.x)-origin.x)+' / Y '+Math.floor((pos?.z??origin.y)-origin.y));}else setText($('#mapSize'),`${activeMap.width} × ${activeMap.height} cases`);setText($('#sceneStatus'),viewMode==='mj'?(mode==='build'?'CONSTRUCTION MJ':'VUE MJ'):viewMode==='party'?'VISION DU GROUPE':'VISION · '+(actor()?.name||'aucun personnage'));renderMapActions();syncPlayerHud();refreshInteraction();const hudEnd=performance.now(),captureFrame=performanceTrace.enabled()&&!performanceTrace.paused(),frameStats=(captureFrame?scene.stats?.():scene.frameStats?.()||scene.stats?.())||{},frameEnd=performance.now();latestProfileStats=captureFrame?frameStats:null;const timingStats={...frameStats,impactVisualTargetMs:20,impactVisualSubmissions,impactVisualSubmitMs,impactVisualSubmitMaxMs,impactVisualOver20ms,phaseMs:{...(frameStats.phaseMs||{}),...impactPhases,'matérialisation arbres':forestMs,'émetteurs / vision':afterVisibility-beforeVisibility,logique:Math.max(0,beforeScene-afterImpacts-(afterVisibility-beforeVisibility)-forestMs),visée:beforeHud-beforePreview,interface:hudEnd-beforeHud,diagnostics:frameEnd-hudEnd}};if(captureFrame){const recordStart=performance.now(),video=renderVideo(),saveStats=globalThis.brumesWorldStorage?.stats?.()||{};timingStats.saveBackend=saveStats.worker?2:globalThis.brumesWorldStorage?1:0;timingStats.saveWorkerFallback=Number(!!saveStats.fallback);timingStats.saveFullRequests=fullSaveRequests;timingStats.saveCameraRequests=cameraSaveRequests;timingStats.saveForestRequests=forestSaveRequests;timingStats.savePending=fullSavePending+partialSavePending;timingStats.saveFullSends=saveStats.fullSends||0;timingStats.saveDeltaSends=saveStats.deltaSends||0;timingStats.saveDeltaFallbacks=saveStats.deltaFallbacks||0;timingStats.savePackedGraphs=saveStats.packedGraphs||0;timingStats.savePackedGraphBytes=saveStats.packedGraphBytes||0;timingStats.savePagedSends=saveStats.pagedSends||0;timingStats.saveCaptureMs=saveStats.captureMs||0;timingStats.saveCaptureMaxMs=saveStats.captureMaxMs||0;timingStats.saveDeltaMs=saveStats.deltaMs||0;timingStats.saveDeltaMaxMs=saveStats.deltaMaxMs||0;timingStats.savePostMs=saveStats.postMs||0;timingStats.savePostMaxMs=saveStats.postMaxMs||0;timingStats.saveQueueDepth=saveStats.queueDepth||0;timingStats.saveQueuePeak=saveStats.queuePeak||0;timingStats.saveQueuedFullSaves=saveStats.queuedFullSaves||0;timingStats.saveQueueWaitMaxMs=saveStats.queueWaitMaxMs||0;Object.assign(timingStats,sparseHistoryStats(),projectileCollisionStats(activeMap),naturalBlockResidencyStats(activeMap));let stressFrames=null;if(stress){const core=scene.debug().scene;stressFrames=stressFrameMaps.get(core);if(!stressFrames)stressFrameMaps.set(core,stressFrames=new Map());const nativeFrame=timingStats.profileFrame;timingStats.stressNativeFrame=nativeFrame;timingStats.profileFrame=++stressFrameSerial;stressFrames.set(nativeFrame,stressFrameSerial);while(stressFrames.size>7200)stressFrames.delete(stressFrames.keys().next().value);}const sample=performanceTrace.record(frameEnd,frameEnd-frameStart,timingStats,{...(stress?{stressStage:stress.stage,stressMap:activeMap.id}:{}),objects:activeMap.objects.length,forestAdded:forestUpdate.added,version:activeMap.terrainGenerator?.version,mode:viewMode,forestLOD:video.forestLOD,forestClusters:video.forestClusters,blockMesh:video.blockMesh,terrainMesh:video.terrainMesh,terrainOcclusion:video.terrainOcclusion,horizon:video.horizon,waterReflection:video.waterReflection,waterDecor:video.waterDecor,waterReflectionRate:video.waterReflectionRate,waterReflectionCrop:video.waterReflectionCrop,waterReflectionSharpness:video.waterReflectionSharpness,waterReflectionMethod:video.waterReflectionMethod},requestedAt);const gpuSamples=scene.takeGpuSamples?.();performanceTrace.gpuSamples(stressFrames?(gpuSamples||[]).filter(s=>stressFrames.has(s.frame)).map(s=>({...s,frame:stressFrames.get(s.frame)})):gpuSamples);const end=performance.now(),cost=end-recordStart;timingStats.phaseMs['capture profileur']=cost;if(sample){if(stress?.running)stress.frames++;sample.phases['capture profileur']=cost;sample.cpu+=cost;}}frameMeter.record(frameEnd,performance.now()-frameStart,timingStats,requestedAt);if(!document.hidden&&(worldLoading.pending()||!scene.worldReady(map())||forestUpdate.pending||transitioning||visionPending||throwQueue.size||pendingThrownImpacts.size||blockEffectQueue.size||rift.active||riftWarp.active||Number.isFinite(blockActivations.next(map()))||remotePoses.size||scene.hasAnimation?.()||livePings.some(p=>frameStart-p.localAt<PLAY_PING_MS))){if(frameStart>=nextEffectClockCheck){nextEffectClockCheck=frameStart+250;ensureEffectClock()}schedule();}}
function setMode(next){cancelRift(true);if(next!=='build')closeArrivalShield();if(mjFollowing()){toast('Quittez le suivi MJ pour modifier le mode.');return;}flushPendingThrownImpacts();if(next!=='build'&&typeof throwQueue!=='undefined')throwQueue.clear();stopCreativeStroke();clearNavigationInput();stopMovement();if(document.pointerLockElement===canvas)document.exitPointerLock?.();mode=next;for(let p of $$('.panel'))p.hidden=true;if(next==='build'){viewMode='mj';$('#viewMode').value='mj';map().camera.mode='fly';if(!map().camera.fly)recenterPlayer();document.body.classList.remove('preview')}inventoryOpen=false;$('#playMode').classList.toggle('active',next==='play');$('#buildMode').classList.toggle('active',next==='build');setTool(next==='build'?'creative':'select');refresh();renderCreative()}
function setView(value){cancelRift(true);if(value!=='mj')closeArrivalShield();if(mjFollowing()){ $('#viewMode').value='mj';toast('Quittez le suivi MJ avant de contrôler un personnage.');return;}flushPendingThrownImpacts();if(value!=='mj'&&typeof throwQueue!=='undefined')throwQueue.clear();stopCreativeStroke();clearNavigationInput();if(value==='selected'&&!actor()){toast('Sélectionnez un personnage pour utiliser sa vision.');$('#viewMode').value='mj';return}let c=map().camera;if(value!=='mj'&&viewMode==='mj')c.mjView={angle:c.angle,tilt:c.tilt,roll:c.roll||0,fly:structuredClone(c.fly||{x:map().width/2,y:10,z:map().height/2})};viewMode=value;if(value!=='mj'){c.mode=playerCameraMode(map(),value);c.followId=actor()?.id;c.distance=5;c.tilt=c.mode==='first'?0:.45;c.angle=cameraFromHeading(actor()?.facing||0);c.scout={x:0,y:0,z:0}}else{c.mode='fly';c.followId=null;if(c.mjView)Object.assign(c,c.mjView)}if(value!=='mj'){stopMovement();for(const p of document.querySelectorAll('.panel'))p.hidden=true;mode='play';$('#playMode').classList.add('active');$('#buildMode').classList.remove('active');tool='select';adding=null;drawBrush=null}$('#viewMode').value=value;document.body.classList.toggle('preview',value!=='mj');dirty=true;refresh();renderCreative();}
function setTool(value){if(mjFollowing())return;if(value==='extend'&&W.isInfiniteMap(map())){toast('Monde infini : les chunks sont chargés automatiquement.');return;}if(creativeReady&&mode==='build'&&value==='select'){stopMovement();cancelAim();assignSlot({kind:'inspect',name:'Inspecteur'});syncWorkspace();return}if(creativeReady&&['wall','room','relief','floor','erasefloor','zone','surface','fog','reveal'].includes(value)){if(mode!=='build')setMode('build');const item=value==='wall'?{kind:'block',material:'stonebrick',w:3,d:.2,h:2,yaw:0,step:.1}:value==='room'||value==='zone'?{kind:'selection',name:'Baguette de zone'}:value==='surface'?{kind:'frame',name:'Cadre à image'}:value==='fog'||value==='reveal'?{kind:'fogbrush',name:'Brouillard manuel',size:3}:structuredClone(CT.TOOL_ITEMS.find(t=>t.kind==='brush'&&t.operation===(value==='floor'||value==='erasefloor'?'terrain':'fill')));assignSlot(item);return}stopMovement();if(value==='zone'||value==='paste'){setBuildTab('zones');showPanel('buildPanel')}if(value==='surface'){setBuildTab('blocks');showPanel('buildPanel')}if(value==='relief'){map().editLevel=0;lights=null;visibilityKey='';renderLevels();setBuildTab('blocks');showPanel('buildPanel')} heldArrows.clear();cancelAim();tool=value;adding=null;drawBrush=null;route=[];if(!['select','measure','cast'].includes(value)){mode='build';viewMode='mj';$('#viewMode').value='mj';document.body.classList.remove('preview');$('#playMode').classList.remove('active');$('#buildMode').classList.add('active')}$$('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===value));$('#hint').textContent={creative:'Gauche : casser · Droit : poser · E : inventaire · R : réglages · T : rotation',zone:'Cliquez deux coins · Ajustez les altitudes dans Zones · Appliquer pour construire',paste:'Cliquez pour coller la zone copiée · Échap annule',surface:'Cliquez une face de bloc pour y fixer un cadre',relief:'Clic : poser sur une face · Clic droit : retirer · Alt + clic : pipette · Ctrl + Z : annuler',extend:'Zones vertes : extensions possibles · Cliquez dans une zone ou sur son bouton pour l’ajouter.',select:mode==='play'?'Clic : destination · Flèches : caméra · F : porte · Clic droit : actions, maintenir pour regarder':'Construire : glisser un élément déverrouillé · Clic droit : propriétés',wall:'Glissez pour tracer un mur · Maj : diagonale · Échap : annuler',room:'Glissez un rectangle pour créer une pièce avec une entrée au sud.',floor:'Peignez les cases avec la couleur choisie.',erasefloor:'Peignez pour retrouver le terrain naturel.',fog:'Peignez les zones à cacher : elles sont opaques pour les personnages.',reveal:'Peignez les zones à révéler. La vision et la lumière restent prises en compte.',cast:'Cliquez pour déclencher l’effet · Échap annule · Aucun déplacement du personnage.',measure:'Glissez pour mesurer une distance.'}[value];if(['wall','room','floor','erasefloor','fog','reveal'].includes(value)){setBuildTab(['fog','reveal'].includes(value)?'fog':'draw');showPanel('buildPanel')}syncWorkspace();dirty=true;schedule()}
function deselectObject(){if(viewMode!=='mj'||mjFollowing())return;clearNavigationInput();cancelAim();stopMovement();closeContext();lastActor=null;map().camera.followId=null;selectObject(null);canvasHUD?.schedule()}
function selectObject(id){if(mjFollowing())return;portalInspected=null;inspectedVoxel=null;cancelPath();route=[];routeFor=null;selection=id;let o=selected();if(o&&W.character(o)){lastActor=o.id;if(map().camera.mode==='third')map().camera.followId=o.id;if(map().editLevel!==W.levelOf(o)){map().editLevel=W.levelOf(o);lights=null;renderLevels()}}dirty=true;renderInspector();renderLayers();renderRoster();syncWorkspace();schedule()}
function syncPanels(){canvasHUD?.schedule();for(const b of document.querySelectorAll('[data-panel]')){let open=!$('#'+b.dataset.panel).hidden;b.classList.toggle('active',open);b.setAttribute('aria-expanded',String(open))}syncDockState(document);workspaceUI?.refresh()}
function showPanel(id){if(viewMode!=='mj')return;if(creativeReady&&id==='buildPanel'){toggleInventory(true);return}workspaceUI?.setFocus(false);if(id==='effectsPanel')renderEffectLayer();for(const p of document.querySelectorAll('.panel'))if(p.id!==id&&(id!=='inspectorPanel'&&p.id!=='inspectorPanel'||innerWidth<=1120))p.hidden=true;let p=$('#'+id);p.hidden=false;syncPanels();schedule()}
function closePanel(id){$('#'+id).hidden=true;syncPanels();schedule()}
function setBuildTab(value){buildTab=value;for(let p of $$('[data-build-page]'))p.hidden=p.dataset.buildPage!==value;for(let b of $$('[data-build-tab]')){b.setAttribute('aria-selected',String(b.dataset.buildTab===value));b.tabIndex=b.dataset.buildTab===value?0:-1}$('#buildHelp').textContent={blocks:'Pose, retrait, pipette et cadres fixés aux faces.',zones:'Volumes, motifs pondérés, filtres et copier / coller.',catalog:'Glissez un élément sur la carte, ou cliquez pour préparer sa pose.',draw:'Choisissez Mur, Pièce ou Sol, puis tracez directement sur la carte.',fog:'Peignez les zones que les personnages peuvent découvrir.'}[value];$('#brushSettings').hidden=!['draw','fog'].includes(value);let groupField=$('#buildGroup').closest('label');if(groupField)groupField.hidden=['fog','blocks','zones'].includes(value);$('#wallHeightField').hidden=value!=='draw'||!['wall','room'].includes(tool);$('#brushColorField').hidden=value!=='draw';$('#brushSizeField').hidden=value!=='fog'&&!['floor','erasefloor'].includes(tool);}
function syncWorkspace(){const infinite=W.isInfiniteMap(map());for(const b of $$('[data-tool="extend"]')){b.hidden=infinite;b.disabled=infinite;}if(infinite&&tool==='extend'){tool=mode==='build'&&creativeReady?'creative':'select';adding=null;drawBrush=null;}document.body.dataset.mode=mode;document.body.classList.toggle('preview',viewMode!=='mj');if(viewMode!=='mj')for(const p of document.querySelectorAll('.panel'))p.hidden=true;$('#playMode').setAttribute('aria-pressed',String(mode==='play'));$('#buildMode').setAttribute('aria-pressed',String(mode==='build'));$('#focus').disabled=!selected();$('#viewButton').disabled=mjFollowing()||!actor();$('#activeTask').hidden=tool==='creative'||!adding&&tool==='select';$('#taskName').textContent=adding?(adding==='tree'?{oak:'Chêne',pine:'Sapin',birch:'Bouleau',willow:'Saule'}[addingVariant]:W.TYPES[adding]):({creative:'Construction créative',zone:'Sélectionner une zone',paste:'Coller une zone',surface:'Poser un cadre',relief:'Construire en blocs',extend:'Étendre la carte',wall:'Tracer un mur',room:'Tracer une pièce',floor:'Peindre le sol',erasefloor:'Effacer le sol',fog:'Masquer une zone',reveal:'Révéler une zone',measure:'Mesurer une distance',cast:'Lancer : '+(W.FX[$('#castKind').value]?.name||'effet')}[tool]||'Sélection');$('#taskLabel').textContent=adding?'PLACEMENT · R POUR TOURNER':'OUTIL ACTIF';setBuildTab(buildTab);syncPanels();}
function resetLayout(){workspaceUI?.setFocus(false);for(const p of document.querySelectorAll('.panel')){p.dataset.docked='true';p.style.left='';p.style.right='';p.style.top='';p.hidden=true}try{(stress?.settingsStorage||localStorage).removeItem('brumes-panels')}catch{}syncPanels();schedule();toast('Disposition réinitialisée. La carte et ses éléments sont conservés.')}

function clampPanel(p){p.dataset.docked='true'}
$$('[data-panel]').forEach(b=>b.onclick=()=>{let id=b.dataset.panel,p=$('#'+id);if(p.hidden){if(id==='buildPanel')setMode('build');else showPanel(id)}else closePanel(id)});$$('[data-close]').forEach(b=>b.onclick=()=>closePanel(b.dataset.close));
for(const p of $$('.panel')){p.dataset.docked='true';p.setAttribute('aria-label',p.querySelector('.panelhead span')?.textContent||'Panneau')}
function icon(o){return{hero:'♙',enemy:'♟',npc:'♧',wall:'▥',door:'▯',tree:'♠',column:'▤',rock:'◆',chest:'▣',light:'☼',image:'▧',portal:'↗',altar:'▰'}[o.type]||'◇'}
function renderLayers(){let list=$('#layers');list.replaceChildren();let query=$('#layerSearch').value.toLocaleLowerCase();for(let g of map().groups){let wrapper=document.createElement('div');wrapper.className='group'+(group===g.id?' selectedgroup':'');let head=document.createElement('div');head.className='grouphead';let collapse=document.createElement('button');collapse.textContent=collapsed.has(g.id)?'▸':'▾';collapse.title='Replier le groupe';collapse.onclick=()=>{collapsed.has(g.id)?collapsed.delete(g.id):collapsed.add(g.id);renderLayers()};let name=document.createElement('span');name.className='groupname';name.textContent=g.name+' · '+(map().objects.filter(o=>o.group===g.id).length+Object.values(map().blockGroups||{}).filter(id=>id===g.id).length);name.title='Double-cliquer pour renommer';name.ondblclick=()=>{let input=document.createElement('input');input.value=g.name;name.replaceWith(input);input.focus();input.select();input.onchange=()=>change(()=>{g.name=input.value.trim()||g.name});input.onblur=()=>renderLayers()};head.onclick=e=>{if(e.target===head||e.target===name){group=g.id;renderLayers();renderBuildGroups()}};let color=document.createElement('input');color.type='color';color.value=g.color;color.title='Couleur du groupe';color.onchange=e=>change(()=>{g.color=e.target.value});let eye=document.createElement('button');eye.textContent=g.visible?'◉':'○';eye.title='Afficher / masquer le groupe';eye.onclick=()=>change(()=>{g.visible=!g.visible});let lock=document.createElement('button');lock.textContent=g.locked?'▣':'□';lock.title='Verrouiller / déverrouiller';lock.onclick=()=>change(()=>{g.locked=!g.locked});let up=document.createElement('button');up.textContent='↑';up.title='Monter le groupe dans la liste';up.onclick=()=>{let i=map().groups.indexOf(g);if(i>0)change(()=>{map().groups.splice(i,1);map().groups.splice(i-1,0,g)})};head.append(collapse,name,color,eye,lock,up);wrapper.append(head);if(query||!collapsed.has(g.id))for(let o of map().objects.filter(o=>o.group===g.id&&o.name.toLocaleLowerCase().includes(query))){let row=document.createElement('div');row.className='layerrow'+(o.id===selection?' chosen':'');row.tabIndex=0;let sym=document.createElement('span');sym.className='layericon';sym.textContent=icon(o);let text=document.createElement('span');text.className='layername';text.textContent=o.name;let meta=document.createElement('small');meta.textContent=o.locked?'▣':'';let e=document.createElement('button');e.textContent=o.visible===false?'○':'◉';e.title='Afficher / masquer cet élément';e.onclick=ev=>{ev.stopPropagation();change(()=>{o.visible=o.visible===false})};row.append(sym,text,meta,e);row.onclick=()=>selectObject(o.id);row.onkeydown=e=>{if(e.key==='Enter')selectObject(o.id)};wrapper.append(row)}list.append(wrapper)}}
function renderBuildGroups(){let sel=$('#buildGroup');sel.replaceChildren();for(let g of map().groups){let op=document.createElement('option');op.value=g.id;op.textContent=g.name;sel.append(op)}if(!map().groups.some(g=>g.id===group))group=map().groups[0].id;sel.value=group}
function field(label,id,type='number',attrs=''){return`<label>${label}<input id="${id}" type="${type}" ${attrs}></label>`}
function check(label,id){return`<label class="check"><input id="${id}" type="checkbox">${label}</label>`}
function numeric(id,obj,key,min,max,callback){$('#'+id).value=obj[key]??0;$('#'+id).onchange=e=>{let n=Number(e.target.value);if(!Number.isFinite(n)||n<min||n>max){toast(`Valeur attendue : ${min} à ${max}.`);renderInspector();return}change(()=>{obj[key]=n;callback?.()})}}
function bool(id,obj,key){$('#'+id).checked=!!obj[key];$('#'+id).onchange=e=>change(()=>{obj[key]=e.target.checked})}
function renderInspector(){let o=selected(),root=$('#inspector');rememberInspector(root);root.replaceChildren();if(mjFollowing()){const followed=map().objects.find(a=>a.id===map().camera.followId),title=document.createElement('h3'),note=document.createElement('p'),leave=document.createElement('button');title.textContent='Observation MJ · '+(followed?.name||'Personnage');note.textContent='Suivi en lecture seule. Déplacement, orientation et téléportation du personnage désactivés.';note.className='micro';leave.textContent='Quitter le suivi';leave.type='button';leave.onclick=()=>chooseCamera();root.append(title,note,leave);return;}if(renderPortalTargetInspector(root))return;if(!o&&viewMode==='mj'&&inspectedVoxel?.map===map()){const b=resolveActivationBlock(map(),inspectedVoxel.ref,W);if(b){const title=document.createElement('div');title.className='objecttitle';title.textContent=(W.BLOCKS[b.material]?.name||'Bloc')+' · '+[b.ref.x,b.ref.y,b.ref.z].join(', ');root.append(title);const form=document.createElement('div');renderBlockActivation(b.ref,form);root.append(form);return}inspectedVoxel=null}if(!o){root.innerHTML='<div class="empty">Sélectionnez un personnage ou un décor.<br><br>Clic droit sur un personnage → <b>Orienter</b>.<br><br>Les murs se construisent par tracé, les personnages se déplacent par chemin.</div>';return}
 let actorType=W.character(o);let title=document.createElement('div');title.className='objecttitle';title.textContent=o.name;root.append(title);let form=document.createElement('div');form.innerHTML=`<span class="pill">${W.TYPES[o.type]} · ${actorType?'personnage':'élément de scène'}</span>${field('Nom','objectName','text','maxlength="60"')}<label>Groupe<select id="objectGroup"></select></label><div class="row">${field('Couleur','objectColor','color')}${check('Hériter du groupe','inheritColor')}</div>${actorType?`<div class="row"><button id="orientActor">➤ Orienter</button><button id="seeActor">◉ Voir avec lui</button></div><p class="micro">Clic droit → Orienter. Le regard est continu et indépendant de la caméra.</p><div class="row">${field('PV','actorHP')}${field('Initiative','actorInit')}</div><details open><summary>VISION ET LUMIÈRE PORTÉE</summary>${field('Cercle proche permanent (cases)','visionNear','number','min="1" max="8" step="0.5"')}${field('Horizon tactique (cases)','visionFar','number','min="12" max="96"')}<p class="micro">Portée de perception tactique. Les obstacles et la lumière restent pris en compte. Au-delà de la portée de combat : malus RP à gérer manuellement.</p>${field('Distance d’affichage 3D (cases)','visionRenderDistance','number','min="64" max="2048" step="1"')}<p class="micro">Paysage visible en première personne hors combat (64 à 2 048 cases). Le réglage Horizon du PC peut réduire cette distance. Les règles de perception des personnages ne changent pas.</p>${field('Hauteur des yeux (cases)','visionEye','number','min="0.25" max="12" step="0.1"')}${field('Portée de vision en combat (cases)','visionRange','number','min="1" max="40"')}${field('Direction du regard horizontal (°)','visionHeading','number','min="0" max="359.999" step="0.01"')}${field('Champ de vision horizontal (°)','visionAngle','number','min="30" max="360"')}${field('Vision dans le noir (cases)','visionDark','number','min="0" max="40"')}${check('Porte une lumière','carryLight')}</details>`:W.isSegment(o)?`<h3>Segment ${W.isDoor(o)?'de porte':'de mur'}</h3><p class="micro">Les extrémités définissent le mur. Aucun regard ni jeu d’images directionnelles.</p><div class="row">${field('Début X','wallX')}${field('Début Y','wallY')}</div><div class="row">${field('Fin X','wallX2')}${field('Fin Y','wallY2')}</div>`:`<div class="row">${field('Largeur au sol','objectW','number','min="0.2" max="12" step="0.1"')}${field('Profondeur','objectD','number','min="0.2" max="12" step="0.1"')}</div>${field('Rotation du décor (°)','objectYaw','number','step="1"')}<div class="row"><button id="objectRotateLeft">↶ −45°</button><button id="objectRotateRight">+45° ↷</button></div><p class="micro">R : +45° · Maj + R : −45°. Fonctionne aussi pendant le placement. Empreinte et collisions suivent la rotation.</p>`}${!actorType?field('Hauteur (cases)','objectHeight','number','min="0.1" max="10" step="0.1"'):''}<details><summary>BARRE DE VIE · MJ</summary>${check('Afficher les PV sur la carte','showHealth')}<label>Étiquettes sur la carte<select id="labelMode"><option value="compact">Compactes</option><option value="selected">Seulement à la sélection</option><option value="hidden">Masquées</option></select></label>${field('PV maximum','healthMax' ,'number','min="1" max="99999"')}${!actorType?field('PV actuels','healthCurrent'):''}<p class="micro">Visible en vue MJ. En vue personnage, uniquement si l’élément est clairement visible.</p></details>${check('Verrouiller l’édition','objectLocked')}${check('Bloque les déplacements','objectBlocking')}${check('Bloque la vue et la lumière','objectSight')}${check('Projette une ombre simple','objectShadow')}${check('Secret pour les personnages','objectSecret')}<div class="row"><button id="deselectObject" type="button">Désélectionner</button></div><div class="row"><button id="focusObject">⌖ Centrer</button><button id="duplicateObject">Dupliquer</button><button id="deleteObject" class="danger">Supprimer</button></div><div id="lightProperties"></div><div id="portalProperties"></div><div id="imageProperties"></div>`;root.append(form);
 $('#deselectObject').onclick=deselectObject;$('#objectName').value=o.name;$('#objectName').onchange=e=>change(()=>{o.name=e.target.value.trim()||W.TYPES[o.type]});for(let g of map().groups){let op=document.createElement('option');op.value=g.id;op.textContent=g.name;$('#objectGroup').append(op)}$('#objectGroup').value=o.group;$('#objectGroup').onchange=e=>change(()=>{o.group=e.target.value});$('#objectColor').value=o.color||groupOf(o)?.color||'#8b9c82';$('#objectColor').onchange=e=>change(()=>{o.color=e.target.value});$('#inheritColor').checked=!o.color;$('#inheritColor').onchange=e=>change(()=>{o.color=e.target.checked?null:$('#objectColor').value});
 o.max??=20;o.hp??=o.max;bool('showHealth',o,'showHealth');numeric('healthMax',o,'max',1,99999);if(!actorType)numeric('healthCurrent',o,'hp',0,99999);if(actorType){$('#orientActor').onclick=()=>startAim(o);$('#seeActor').onclick=()=>{lastActor=o.id;setView('selected');focusObject(o)};numeric('actorHP',o,'hp',0,9999);numeric('actorInit',o,'init',-100,1000);o.vision??={range:12,angle:180,dark:0};o.vision.near??=3.5;o.vision.far??=64;o.vision.renderDistance=normalizePlayerViewDistance(o.vision.renderDistance);$('#visionHeading').value=Math.round(W.mod(o.facing||0,W.TAU)*180/Math.PI);$('#visionHeading').onchange=e=>{let v=Number(e.target.value);if(Number.isFinite(v))change(()=>{o.facing=W.mod(v,360)*Math.PI/180})};$('#visionEye').value=W.eyeHeight(o);$('#visionEye').onchange=e=>{let n=Number(e.target.value);if(Number.isFinite(n)&&n>=.25&&n<=12)change(()=>{o.vision.eye=n})};numeric('visionNear',o.vision,'near',1,8);numeric('visionFar',o.vision,'far',12,96);numeric('visionRenderDistance',o.vision,'renderDistance',64,2048,()=>{o.vision.renderDistance=normalizePlayerViewDistance(o.vision.renderDistance)});numeric('visionRange',o.vision,'range',1,40);numeric('visionAngle',o.vision,'angle',30,360);numeric('visionDark',o.vision,'dark',0,40);$('#carryLight').checked=lightKind(o.light)!=='off';$('#carryLight').onchange=e=>change(()=>{o.light=e.target.checked?{...(o.light||{radius:5,power:.8,color:'#ffda9e'}),enabled:true}:o.light?{...o.light,enabled:false}:null})}
 else if(W.isSegment(o)){for(let[id,key,max]of [['wallX','x',map().width],['wallY','y',map().height],['wallX2','x2',map().width],['wallY2','y2',map().height]]){$('#'+id).value=o[key];$('#'+id).onchange=e=>{if(locked(o)){toast('Déverrouillez le mur avant de modifier son tracé.');renderInspector();return}let n=Number(e.target.value),candidate={...o,[key]:n};if(!Number.isFinite(n)||n<0||n>max||Math.hypot(candidate.x2-candidate.x,candidate.y2-candidate.y)<.2||W.placementError(map(),candidate)){toast('Segment invalide.');renderInspector();return}change(()=>{o[key]=n})}}}
 else{for(let[id,key]of [['objectW','w'],['objectD','d']]){$('#'+id).value=o[key];$('#'+id).onchange=e=>{let n=Number(e.target.value),next={...o,[key]:n};if(locked(o)||!Number.isFinite(n)||n<.2||n>12||W.placementError(map(),next)){toast('Déverrouillez l’élément et conservez son emprise dans la carte.');renderInspector();return}change(()=>{o[key]=n})}}$('#objectYaw').value=Math.round(W.mod(o.facing||0,W.TAU)*180/Math.PI);$('#objectYaw').onchange=e=>{let n=Number(e.target.value);if(Number.isFinite(n))rotateObject(o,n*Math.PI/180)};$('#objectRotateLeft').onclick=()=>rotateObject(o,(o.facing||0)-Math.PI/4);$('#objectRotateRight').onclick=()=>rotateObject(o,(o.facing||0)+Math.PI/4)}
 if(!actorType)numeric('objectHeight',o,'height',.1,10);bool('objectLocked',o,'locked');bool('objectBlocking',o,'blocking');bool('objectSight',o,'blocksSight');bool('objectShadow',o,'shadow');bool('objectSecret',o,'secret');$('#focusObject').onclick=()=>focusObject(o);$('#deleteObject').onclick=()=>deleteObject(o);$('#duplicateObject').onclick=()=>duplicate(o);
 if(o.light){$('#lightProperties').innerHTML=`<h3>Source lumineuse</h3>${actorType?'<label>Type de lumière<select id="carriedKind"><option value="lantern">Lanterne diffuse</option><option value="flashlight">Lampe torche</option></select></label>':''}${field('Couleur de la lumière','lightColor','color')}${field('Rayon (cases)','lightRadius','number','min="1" max="25" step="1"')}${field('Puissance','lightPower','number','min="0" max="3" step="0.1"')}`;if(actorType){$('#carriedKind').value=o.light.kind==='flashlight'?'flashlight':'lantern';$('#carriedKind').onchange=e=>change(()=>{o.light.kind=e.target.value})}$('#lightColor').value=o.light.color;$('#lightColor').onchange=e=>change(()=>{o.light.color=e.target.value});numeric('lightRadius',o.light,'radius',1,25);numeric('lightPower',o.light,'power',0,3)}
 if(o.type==='portal'){
  const p=$('#portalProperties');mountPortalInspector(p,{world,map:map(),portal:o,W,change,locked:locked(o)||viewMode!=='mj',notify:toast,remove:deleteObject,visit:visitPortal,uid});
  form.prepend(p);
  for(const id of ['objectBlocking','objectSight','objectShadow'])$('#'+id).disabled=true;
 }
 if(o.type==='block'&&['water','lava'].includes(o.material)){const colorRow=$('#objectColor')?.closest('.row');if(colorRow)colorRow.hidden=true;mountLiquidControls($('#imageProperties'),o.material,o.liquidStyle,style=>change(()=>applyLiquidStyle(o,style)),{disabled:locked(o),mode:o.liquidMode==='volume'?'volume':'source',onModeChange:mode=>change(()=>{o.liquidMode=mode;map().buildRevision=(map().buildRevision||0)+1;})});}else renderImageProperties(o);renderActorFootprint(o);renderExtraProperties(o);renderEffectsProperties(o);renderResourceBars(o,form);if(o.type==='block')renderBlockActivation({kind:'object',id:o.id},form);if(actorType){renderBodyCondition(o,form);renderWallet(o,form);const pin=document.createElement('button');pin.type='button';pin.textContent=monitorConfig(map()).ids.includes(o.id)?'Retirer du suivi':'Épingler au suivi';pin.onclick=()=>toggleMonitor(o.id);form.append(pin)}organizeInspector(root,o);
}
function renderLevels(){let select=$('#sceneMapSelect');select.replaceChildren();for(let m of world.maps){let op=document.createElement('option');op.value=m.id;op.textContent=m.name;select.append(op)}select.value=map().id;$('#hideRoofs').checked=!!map().hideRoofs;}
const worldCreator=mountWorldCreator(document);
function createMap(){
 clearNavigationInput();stopCreativeStroke();if(document.pointerLockElement===canvas)document.exitPointerLock?.();
 $('#newWorldName').value='Nouveau monde '+(world.maps.length+1);
 $('#newWorldType').value='limited';$('#newWorldWidth').value=32;$('#newWorldHeight').value=24;
 worldCreator.reset();syncNewWorldType();$('#newWorldDialog').showModal();$('#newWorldName').focus();
}
function syncNewWorldType(){const infinite=$('#newWorldType').value==='infinite';setHidden($('#newWorldDimensions'),infinite);setHidden($('#newWorldInfiniteNote'),!infinite);for(const id of ['newWorldWidth','newWorldHeight'])$('#'+id).disabled=infinite;worldCreator.refresh();}
$('#newWorldType').onchange=syncNewWorldType;
$('#cancelNewWorld').onclick=()=>$('#newWorldDialog').close();
$('#newWorldForm').onsubmit=e=>{
 e.preventDefault();if(viewMode!=='mj')return;
 const name=$('#newWorldName').value.trim()||'Nouveau monde',infinite=$('#newWorldType').value==='infinite',w=Number($('#newWorldWidth').value),h=Number($('#newWorldHeight').value);
 if(!infinite&&(!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w>W.MAX_MAP||h>W.MAX_MAP)){toast('Dimensions entières entre 8 et 4096 cases.');return;}
 const m=worldCreator.apply(infinite?W.newInfiniteMap(uid(),name):W.newMap(uid(),name,w,h));
 $('#newWorldDialog').close();cancelRift();riftExpiry=0;flushPendingThrownImpacts();throwQueue.clear();clearBlockActivations();clearNavigationInput();cancelAim();stopCreativeStroke();
 change(()=>{world.maps.push(m);world.active=m.id;worldLoading.begin(map());selection=lastActor=null;creativeZone=creativeZoneA=creativeZoneB=zoneStart=zoneEnd=null;drawBrush=null;adding=null;tool=mode==='build'?'creative':'select';viewMode='mj';$('#viewMode').value='mj';});
 renderMaps();if(!$('#mapsDialog').open)$('#mapsDialog').showModal();
};
function returnWorldHome(){
 if(viewMode!=='mj')return;const m=map();stopMovement();clearNavigationInput();stopCreativeStroke();
 Object.assign(m.camera,{mode:'fly',followId:null,fly:W.homeCamera(m),panX:0,panY:0,zoom:1,tilt:.6});
 drawBrush=null;creativeAimDirty=true;$('#mapsDialog').close();schedule();queueSave();
}
$('#worldHome').onclick=returnWorldHome;
function renderEffectsProperties(o){let area=document.createElement('div');area.innerHTML=`<details open><summary>POSITION VERTICALE</summary>${field('Décalage au-dessus des blocs','objectAltitude','number','min="0" max="32" step="0.1"')}<p class="micro">La carte est indépendante. La hauteur vient des cubes construits et de ce décalage.</p></details><details><summary>EFFET ANIMÉ</summary><label>Effet<select id="objectEffect"><option value="">Aucun</option>${Object.entries(W.FX).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join('')}</select></label>${field('Couleur','effectColor','color')}${field('Taille générale','effectSize','number','min="0.2" max="12" step="0.2"')}${field('Largeur ×','effectWidth','number','min="0.1" max="8" step="0.1"')}${field('Hauteur ×','effectHeight','number','min="0.1" max="8" step="0.1"')}${field('Élévation de l’effet (cases)','effectLift','number','min="0" max="32" step="0.1"')}${field('Vitesse','effectSpeed','number','min="0.1" max="3" step="0.1"')}${field('Densité','effectDensity','number','min="0.2" max="3" step="0.2"')}</details><details><summary>AURA</summary>${check('Activer l’aura','auraEnabled')}<label>Style<select id="auraKind">${Object.entries(W.AURAS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>${field('Couleur de l’aura','auraColor','color')}${field('Rayon de l’aura','auraRadius','number','min="0.2" max="12" step="0.2"')}${field('Hauteur de l’énergie × personnage','auraHeight','number','min="0.5" max="4" step="0.1"')}${field('Vitesse de l’énergie','auraSpeed','number','min="0.2" max="3" step="0.1"')}${check('Éclairs autour de l’énergie','auraLightning')}<p class="micro">Énergie : enveloppe verticale et particules ascendantes. La couleur reste personnalisable. Anneaux et runes sont des effets au sol.</p>${field('Intensité','auraIntensity','number','min="0.1" max="1" step="0.1"')}</details>`;$('#inspector').append(area);o.level??=0;o.offsetZ??=0;o.aura??={enabled:false,kind:'energy',color:'#ffe071',radius:.8,intensity:.7,height:1.55,speed:1,lightning:true};o.effect??={kind:'',color:'#ffac43',size:1,speed:1,density:1};numeric('objectAltitude',o,'offsetZ',0,32);$('#objectEffect').value=o.effect.kind;$('#objectEffect').onchange=e=>change(()=>{o.effect.kind=e.target.value;if(W.FX[e.target.value])o.effect.color=W.FX[e.target.value].color});$('#effectColor').value=o.effect.color;$('#effectColor').onchange=e=>change(()=>{o.effect.color=e.target.value});o.effect.widthScale??=1;o.effect.heightScale??=1;o.effect.lift??=0;numeric('effectSize',o.effect,'size',.2,12);numeric('effectWidth',o.effect,'widthScale',.1,8);numeric('effectHeight',o.effect,'heightScale',.1,8);numeric('effectLift',o.effect,'lift',0,32);numeric('effectSpeed',o.effect,'speed',.1,3);numeric('effectDensity',o.effect,'density',.2,3);bool('auraEnabled',o.aura,'enabled');$('#auraKind').value=o.aura.kind;$('#auraKind').onchange=e=>change(()=>{o.aura.kind=e.target.value;const preset={energy:'#ffe071',azure:'#65dfff',crimson:'#ff526c'}[o.aura.kind];if(preset)o.aura.color=preset});$('#auraColor').value=o.aura.color;$('#auraColor').onchange=e=>change(()=>{o.aura.color=e.target.value});numeric('auraRadius',o.aura,'radius',.2,12);numeric('auraIntensity',o.aura,'intensity',.1,1);o.aura.height??=1.55;o.aura.speed??=1;o.aura.lightning??=true;numeric('auraHeight',o.aura,'height',.5,4);numeric('auraSpeed',o.aura,'speed',.2,3);bool('auraLightning',o.aura,'lightning');}
function renderExtraProperties(o){if(o.type==='tree'){let area=document.createElement('div');area.innerHTML='<h3>Arbre et feuillage</h3><label>Variété<select id="treeVariant"><option value="oak">Chêne</option><option value="pine">Sapin</option><option value="birch">Bouleau</option><option value="willow">Saule</option></select></label>'+field('Largeur du feuillage','treeCanopy','number','min="0.5" max="3" step="0.1"')+field('Rayon du tronc (collision)','treeTrunk','number','min="0.05" max="0.4" step="0.01"')+'<p class="micro">Le feuillage ne bloque pas la vue. Seul le tronc intervient dans les collisions et, si activé, dans la visibilité.</p>';$('#inspector').append(area);$('#treeVariant').value=o.variant||'oak';$('#treeVariant').onchange=e=>change(()=>{o.variant=e.target.value});numeric('treeCanopy',o,'canopy',.5,3);numeric('treeTrunk',o,'trunkRadius',.05,.4)}if(W.isSegment(o)||W.isDoor(o)){let b=document.createElement('button');b.className='wide primary';b.textContent=W.isDoor(o)?(o.open?'Fermer la porte':'Ouvrir la porte'):'Transformer ce segment en porte';b.onclick=()=>W.isDoor(o)?toggleDoor(o):convertToDoor(o);$('#inspector').append(b)}}
function convertToDoor(o){if(locked(o)){toast('Déverrouillez le segment avant de le transformer.');return}change(()=>{o.type='door';o.name='Porte';o.color='#a58b61';o.open=false;o.blocking=true;o.blocksSight=true})}
function toggleDoor(o,point=null){if(!map().objects.includes(o)||!W.isDoor(o))return false;if(viewMode!=='mj'){const reason=doorAccess(map(),o,actor(),W,point);if(reason){toast(reason);return false}}if(o.open&&!W.canCloseDoor(map(),o)){toast('Un personnage occupe le passage.');return false}change(()=>{o.open=!o.open});playDoorSound(o);toast(o.open?'Porte ouverte.':'Porte fermée.');return true}
function nearestDoor(){let a=actor();if(!a)return;let p=W.center(a);return map().objects.filter(o=>W.isDoor(o)&&W.levelOf(o)===W.levelOf(a)).map(o=>({o,d:Math.hypot(W.center(o).x-p.x,W.center(o).y-p.y)})).filter(t=>t.d<=2).sort((a,b)=>a.d-b.d)[0]?.o}
function renderBodyCondition(o,form){
 const section=document.createElement('details');section.id='bodyConditionProperties';section.open=true;
 const title=document.createElement('summary');title.textContent='ÉTAT DU CORPS (RP)';section.append(title);
 const note=document.createElement('p');note.className='micro';note.textContent='Le MJ définit l’intégrité de chaque membre. 100 % : intact ; 0 % : état critique. Aucun dégât ou malus automatique.';section.append(note);
 const fields=document.createElement('div');fields.className='body-condition-fields';section.append(fields);
 const body=bodyCondition(o);
 for(const [id,label]of BODY_PARTS){
  const row=document.createElement('label');row.textContent=label;const input=document.createElement('input');input.type='number';input.min='0';input.max='100';input.step='1';input.value=body[id];input.style.borderLeft='4px solid '+conditionColor(body[id]);input.setAttribute('aria-label',label+' : intégrité en pourcentage');input.disabled=viewMode!=='mj';
  input.onchange=()=>{if(viewMode!=='mj')return;const value=Number(input.value);if(input.value===''||!Number.isFinite(value)||value<0||value>100){input.value=bodyCondition(o)[id];return}remember();setBodyPart(o,id,value);save();renderInspector();canvasHUD?.schedule();schedule()};row.append(input);fields.append(row);
 }
 const reset=document.createElement('button');reset.type='button';reset.textContent='Remettre tous les membres à 100 %';reset.disabled=viewMode!=='mj';reset.onclick=()=>{if(viewMode!=='mj')return;remember();o.bodyCondition=Object.fromEntries(BODY_PARTS.map(([id])=>[id,100]));save();renderInspector();canvasHUD?.schedule();schedule()};section.append(reset);form.append(section);
}
// Block activation is configured by the MJ, but its gameplay action is
// independent from construction mode. Timers never run an idle render loop.
function clearBlockActivations(){clearTimeout(activationTimer);activationTimer=null;blockActivations.clear();blockEffectQueue.clear();scene.resetFeedback?.();gameAudio.stop()}
function scheduleBlockActivations(){
 clearTimeout(activationTimer);activationTimer=null;const at=blockActivations.next(map());
 if(Number.isFinite(at)){schedule();activationTimer=setTimeout(()=>{activationTimer=null;blockActivations.advance(map(),performance.now(),W,fireBlockActivation);scheduleBlockActivations()},Math.max(0,at-performance.now()));}
}
function fireBlockActivation(block,settings){
 const m=map(),point=block.point,item=activationRecipe(settings,world);
 if(settings.kind!=='explosion'||item.destroy!==false)stopMovement(true);remember();
 if(settings.once)setActivation(m,block.ref,{...settings,used:true},W);
 let removed=0,moved=0;
 if(settings.kind!=='recoil'&&item.destroy!==false){removed=applyImpact(m,planImpact(m,point,item,W),W);if(selection&&!m.objects.some(o=>o.id===selection))selection=null;settleBlockActors(false)}
 if(settings.kind!=='explosion')moved=applyRecoil(m,point,settings,W);
 const visualPoint=activationVisualPoint(block,!!resolveActivationBlock(m,block.ref,W),m);
 const now=performance.now();blockEffectQueue.impact(m,visualPoint,item,W,now,block.level);blockEffectQueue.debris(m,visualPoint,item,removed,now,block.level);
 if(removed||moved){Object.assign(playerMotion,createPlayerMotion());invalidate()}
 save();refresh();toast(settings.name+' · '+removed+' élément(s) retiré(s) · '+moved+' personnage(s) repoussé(s)');
}
function triggerPassage(actor,from){
 if(viewMode==='mj'||mode!=='play'||!actor||!from)return;
 const m=map(),refs=crossedActivations(m,actor,from,passagePose(m,actor,W),W);if(!refs.length)return;
 const now=performance.now();let armed=false;
 for(const ref of refs){const b=resolveActivationBlock(m,ref,W);if(!b||!blockActivations.arm(m,ref,now,W))continue;armed=true;const cfg=activationSettings(b.raw);toast(cfg.name+(cfg.delay?' · départ dans '+cfg.delay+' s':' · activation immédiate'))}
 if(armed)scheduleBlockActivations();
}
function armBlockActivation(ref,hit){
 if(viewMode==='mj'||mode!=='play')return false;
 const reason=canActivateBlock(map(),ref,hit,actor(),W);if(reason){toast(reason);return true}
 const b=resolveActivationBlock(map(),ref,W),settings=activationSettings(b.raw);
 if(!blockActivations.arm(map(),ref,performance.now(),W)){toast('Bloc déjà activé ou trop d’activations en attente.');return true}
 scheduleBlockActivations();toast(settings.name+(settings.delay?' · départ dans '+settings.delay+' s':' · activation immédiate'));return true;
}
// Interaction probes are independent of the render loop. A resting camera
// has no repeating raycast, except a visible activation countdown.
let interactionHint=null,interactionPointer=null,interactionTimer=null,lastInteractionProbe=-Infinity;
function playerInteractionAt(x,y){
 if(viewMode==='mj'||mode!=='play'||!actor()||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const m=map(),a=actor(),ray=scene.interactionRay(x,y);if(!ray||ray.map!==m)return null;
 const door=aimedDoor(m,a,ray,W),p=W.center(a);
 // Skip expensive terrain picking on maps with no nearby interactive blocks.
 let blockNearby=m.objects.some(o=>o.type==='block'&&o.activation?.enabled&&Math.hypot(W.center(o).x-p.x,W.center(o).y-p.y)<=6+Math.hypot(o.w||1,o.d||1)/2);
 if(!blockNearby&&m.blockActivations)for(let yy=Math.floor(p.y)-7;yy<=Math.floor(p.y)+7&&!blockNearby;yy++)for(let xx=Math.floor(p.x)-7;xx<=Math.floor(p.x)+7&&!blockNearby;xx++)for(const zz of Object.keys(m.blocks?.[xx+','+yy]||{}))if(m.blockActivations[xx+','+yy+','+zz]?.enabled){blockNearby=true;break}
 if(!door&&!blockNearby)return null;
 const hit=scene.world(x,y),depth=[hit.x,hit.y,hit.z].every(Number.isFinite)?Math.hypot(hit.x-ray.origin.x,hit.y-ray.origin.y,hit.z-ray.origin.z):Infinity;
 if(door&&door.distance<=depth+.035){
  if(doorAccess(m,door.door,a,W,door.point))return null;
  const o=door.door,occupied=o.open&&!W.canCloseDoor(m,o);
  return {kind:'door',door:o,point:door.point,label:o.open?'Fermer la porte':'Ouvrir la porte',name:o.name||'Porte',status:occupied?'Passage occupé':'',available:!occupied,x,y};
 }
 const ref=blockRef(hit),block=resolveActivationBlock(m,ref,W);if(!block?.raw||!activationSettings(block.raw).enabled||canActivateBlock(m,ref,hit,a,W,{ignoreState:true}))return null;
 const cfg=activationSettings(block.raw),remaining=blockActivations.remaining(m,ref,performance.now(),W),waiting=remaining!==null;
 return {kind:'block',ref,hit,label:cfg.name,name:W.BLOCKS[block.material]?.name||'Bloc',status:waiting?'Déclenchement dans '+Math.ceil(remaining/1000)+' s':cfg.used?'À réarmer par le MJ':cfg.delay?'Délai : '+cfg.delay+' s':'',available:!waiting&&!cfg.used,countdown:waiting,x,y};
}
function currentPlayerInteraction(){
 const r=canvas.getBoundingClientRect(),centered=map().camera.mode==='first'||document.pointerLockElement===canvas;
 if(centered)return playerInteractionAt(r.width/2,r.height/2);
 return interactionPointer?playerInteractionAt(interactionPointer.x,interactionPointer.y):null;
}
function refreshInteraction(force=false){
 const active=viewMode!=='mj'&&mode==='play'&&!document.hidden&&!contextState&&(map().camera.mode==='first'||document.pointerLockElement===canvas||interactionPointer);
 if(!active){clearTimeout(interactionTimer);interactionTimer=null;if(interactionHint){interactionHint=null;canvasHUD?.schedule()}return}
 const now=performance.now(),wait=100-(now-lastInteractionProbe);
 if(!force&&wait>0){if(interactionTimer===null)interactionTimer=setTimeout(()=>{interactionTimer=null;refreshInteraction()},wait);return}
 clearTimeout(interactionTimer);interactionTimer=null;lastInteractionProbe=now;
 const target=currentPlayerInteraction(),next=target?{kind:target.kind,label:target.label,name:target.name,status:target.status,available:target.available,x:Math.round(target.x),y:Math.round(target.y),centered:map().camera.mode==='first'||document.pointerLockElement===canvas}:null;
 if(JSON.stringify(next)!==JSON.stringify(interactionHint)){interactionHint=next;canvasHUD?.schedule()}
 if(target?.countdown)interactionTimer=setTimeout(()=>{interactionTimer=null;refreshInteraction()},250);
}
function performPlayerInteraction(t){
 if(mjFollowing())return false;
 if(!t)return false;
 if(!t.available){toast(t.status);return true}
 if(t.kind==='door')toggleDoor(t.door,t.point);else armBlockActivation(t.ref,t.hit);
 refreshInteraction(true);return true;
}

// A remote selection has its own identity. Do not bind the ordinary
// active-map inspector's destructive actions to an object on another map.
function inspectPortalTarget(aim){
 if(!aim?.throughPortal||aim.source!==map())return false;
 if(aim.blocked){toast('Destination du portail en cours de chargement.');return true;}
 const p=aim.point||{},target=aim.map,id=aim.id||p.objectId||p.placedBlock?.id;
 if(!world.maps.includes(target)||!id&&!p.block&&!p.ground){selectObject(null);return true;}
 selectObject(null);portalInspected={source:map(),selection:{map:target,id,block:p.block?{...p.block}:null,point:{x:p.x,y:p.y,z:p.z}}};
 if(document.pointerLockElement===canvas)document.exitPointerLock?.();renderInspector();openWorkspacePanel('inspectorPanel');schedule();return true;
}
function renderPortalTargetInspector(root){
 if(!portalInspected)return false;
 const {source,selection:s}=portalInspected;
 if(viewMode!=='mj'||source!==map()||!world.maps.includes(s.map)){portalInspected=null;return false;}
 const o=s.id?s.map.objects.find(o=>o.id===s.id):null;
 if(s.id&&!o){portalInspected=null;return false;}
 const material=s.block?W.blockAt(s.map,s.block.x,s.block.y,s.block.z):null;
 if(s.block&&!material&&!o){portalInspected=null;return false;}
 const title=document.createElement('div');title.className='objecttitle';title.textContent=o?.name||W.BLOCKS[material]?.name||'Terrain';root.append(title);
 const line=document.createElement('p');line.className='micro';line.textContent='Sélection à travers le portail · '+s.map.name;root.append(line);
 const pos=document.createElement('p'),p=o?{...W.center(o),z:W.elevation(o,s.map)}:s.point;pos.textContent='Position : '+[p.x,p.y,p.z].map(n=>Number.isFinite(n)?Number(n.toFixed(2)):'—').join(' / ');root.append(pos);
 if(o){const label=document.createElement('label'),input=document.createElement('input');label.textContent='Nom';input.value=o.name||'';input.disabled=!!(o.locked||s.map.groups?.find(g=>g.id===o.group)?.locked);input.onchange=()=>{if(!world.maps.includes(s.map)||!s.map.objects.includes(o)||o.locked||s.map.groups?.find(g=>g.id===o.group)?.locked)return;remember();o.name=input.value.trim()||o.name;queueSave();renderInspector();schedule();};label.append(input);root.append(label);}
 const note=document.createElement('p');note.className='micro';note.textContent='Inspection distante. La casse utilise la carte sélectionnée ; les autres propriétés restent accessibles dans leur carte.';root.append(note);
 return true;
}
function inspectActivationVoxel(ref){
 if(viewMode!=='mj'||!resolveActivationBlock(map(),ref,W))return;
 selectObject(null);inspectedVoxel={map:map(),ref};renderInspector();openWorkspacePanel('inspectorPanel');canvasHUD?.schedule();
}
function renderBlockActivation(ref,form){
 if(viewMode!=='mj')return;
 const b=resolveActivationBlock(map(),ref,W);if(!b)return;
 const cfg=activationSettings(b.raw),section=document.createElement('details');section.open=ref.kind==='voxel'||cfg.enabled;
 const title=document.createElement('summary');title.textContent='ACTIVATION DU BLOC';section.append(title);
 const note=document.createElement('p');note.className='micro';note.textContent='Choisissez une interaction avec F, un déclenchement au passage sur le bloc, ou les deux. Le délai et les effets enregistrés s’appliquent dans tous les cas. Aucun dégât aux PV automatique.';section.append(note);
 function update(patch){if(viewMode!=='mj'||!resolveActivationBlock(map(),ref,W))return;remember();setActivation(map(),ref,{...activationSettings(resolveActivationBlock(map(),ref,W).raw),...patch},W);save();renderInspector();canvasHUD?.schedule();schedule()}
 function input(label,key,type,lo,hi,step){
  const row=document.createElement('label'),node=document.createElement('input');node.type=type;row.textContent=label;node.value=cfg[key];
  if(type==='checkbox'){node.checked=cfg[key];node.onchange=()=>update({[key]:node.checked})}
  else if(type==='number'){node.min=lo;node.max=hi;node.step=step;node.onchange=()=>{const n=Number(node.value);if(node.value!==''&&Number.isFinite(n)&&n>=lo&&n<=hi)update({[key]:n});else node.value=cfg[key]}}
  else{node.maxLength=60;node.onchange=()=>update({[key]:node.value.trim()||'Activer le bloc'})}
  row.append(node);section.append(row);
 }
 function select(label,options,value,run){const row=document.createElement('label'),node=document.createElement('select');row.textContent=label;for(const [id,name]of options){const op=document.createElement('option');op.value=id;op.textContent=name;node.append(op)}node.value=value;node.onchange=()=>run(node.value);row.append(node);section.append(row)}
 input('Activable par les joueurs','enabled','checkbox');input('Nom de l’action','name','text');
 select('Déclenchement',[['manual','Interaction (F / clic)'],['passage','Au passage sur le bloc'],['both','Interaction ou passage']],cfg.trigger,trigger=>update({trigger}));
 input('Délai avant effet (secondes)','delay','number',0,3600,.1);if(cfg.trigger!=='passage')input('Distance d’activation (cases)','reach','number',1,6,.5);
 select('Action',[['explosion','Explosion / effet enregistré'],['recoil','Recul'],['both','Explosion et recul']],cfg.kind,kind=>update({kind}));
 if(cfg.kind!=='recoil'){
  const options=activationLibrary(world).map(p=>[p.id,p.name]);if(!options.some(([id])=>id===cfg.recipeId))options.push([cfg.recipeId,(cfg.recipe?.name||'Preset')+' · copie conservée']);
  select('Effet préenregistré',options,cfg.recipeId,id=>{const recipe=chooseActivationRecipe(id,world);if(recipe)update(recipe)});
  const recipe=activationRecipe(cfg,world),row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=recipe.destroy!==false;row.textContent='Affecter les blocs (selon leur dureté)';check.onchange=()=>update({recipe:{...recipe,destroy:check.checked}});row.append(check);section.append(row);
  const blast=throwConfig(recipe);for(const [label,key,min,max,step]of [['Rayon destructeur (cases)','power',1,24,1],['Force destructrice ×','damageStrength',.25,8,.25],['Amplitude visuelle ×','visualScale',.75,8,.05]]){const wrap=document.createElement('label'),n=document.createElement('input');wrap.textContent=label;n.type='number';n.min=min;n.max=max;n.step=step;n.value=blast[key];n.onchange=()=>{const v=Number(n.value);if(!Number.isFinite(v)||v<min||v>max){n.value=blast[key];return;}update({recipe:{...recipe,[key]:throwConfig({...recipe,[key]:v})[key]}})};wrap.append(n);section.append(wrap);}
 }
 if(cfg.kind!=='explosion'){input('Rayon du recul (cases)','radius','number',1,12,.5);input('Recul maximal (cases)','push','number',0,8,.5)}
 input('Activation unique','once','checkbox');
 if(cfg.used){const reset=document.createElement('button');reset.type='button';reset.textContent='Réarmer le bloc';reset.onclick=()=>update({used:false});section.append(reset)}
 if(blockActivations.has(map(),ref)){const status=document.createElement('p');status.className='micro';status.textContent='Activation en attente. Modifier la configuration annule le départ en cours.';section.append(status)}
 form.append(section);
}
// Bookkeeping changes must not invalidate terrain, pathfinding or lighting.
function updateLedger(fn){if(viewMode!=='mj')return;remember();fn();save();renderInspector();canvasHUD?.schedule();schedule()}
function renderWallet(o,form){
 const section=document.createElement('details');section.open=false;
 const summary=document.createElement('summary');summary.textContent='BOURSE · ÉCONOMIE';section.append(summary);
 const note=document.createElement('p');note.className='micro';note.textContent='Monnaies et ressources économiques sans maximum. Le MJ définit leur nom, leur quantité et leur symbole.';section.append(note);
 for(const item of walletValues(o,true)){
  const heading=document.createElement('h3');heading.textContent=item.name;section.append(heading);
  const raw=o.wallet.find(b=>b.id===item.id);if(!raw)continue;
  for(const [key,label,type]of [['name','Nom de la monnaie','text'],['value','Quantité','number'],['color','Couleur','color']]){
   const wrap=document.createElement('label'),input=document.createElement('input');wrap.textContent=label;input.type=type;input.value=item[key];if(type==='number'){input.min='0';input.max='1000000000000';input.step='0.001'}else if(type==='text')input.maxLength=48;
   input.onchange=()=>{const value=key==='value'?moneyAmount(input.value):key==='name'?input.value.trim().slice(0,48):input.value;if(value===null||value===''){input.value=item[key];return}updateLedger(()=>{raw[key]=value})};wrap.append(input);section.append(wrap)
  }
  const wrap=document.createElement('label'),icons=document.createElement('select');wrap.textContent='Symbole';for(const [id,label]of Object.entries(MONEY_ICONS)){const option=document.createElement('option');option.value=id;option.textContent=label;icons.append(option)}icons.value=item.icon;icons.onchange=()=>{if(Object.hasOwn(MONEY_ICONS,icons.value))updateLedger(()=>{raw.icon=icons.value})};wrap.append(icons);section.append(wrap);
  const visible=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=item.visible;visible.append(check,document.createTextNode('Visible par le joueur'));check.onchange=()=>updateLedger(()=>{raw.visible=check.checked});section.append(visible);
  const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent='Retirer '+item.name;remove.onclick=()=>updateLedger(()=>{o.wallet=o.wallet.filter(b=>b.id!==item.id)});section.append(remove);
 }
 const add=document.createElement('button');add.type='button';add.textContent='Ajouter une monnaie';add.onclick=()=>updateLedger(()=>{if(!Array.isArray(o.wallet))o.wallet=[];o.wallet.push({id:uid(),name:o.wallet.length?'Monnaie '+(o.wallet.length+1):'Pièces d’or',value:0,icon:'coin',color:'#e2c477',visible:true})});section.append(add);form.append(section);
}
function monitoredActors(){
 if(viewMode!=='mj')return null;const config=monitorConfig(map());if(!config.ids.length)return null;
 const actors=config.ids.map(id=>map().objects.find(o=>o.id===id&&W.character(o))).filter(Boolean).map(o=>({id:o.id,name:o.name,portrait:npcImageURL(o.imageId)||null,imageId:o.imageId||null,bars:W.displayBars({...o,showHealth:true})}));
 return actors.length?{...config,actors}:null;
}
function toggleMonitor(id){
 if(viewMode!=='mj')return;const m=map(),o=m.objects.find(a=>a.id===id&&W.character(a));if(!o)return;
 const config=monitorConfig(m);config.ids=config.ids.filter(k=>m.objects.some(a=>a.id===k&&W.character(a)));
 if(config.ids.includes(id))config.ids=config.ids.filter(k=>k!==id);else{if(config.ids.length>=12){toast('12 personnages maximum dans le suivi.');return}config.ids.push(id)}
 m.hudMonitor=config;queueSave();renderInspector();canvasHUD?.schedule();
}
function moveMonitor(position){if(viewMode!=='mj')return;map().hudMonitor={...monitorConfig(map()),...position};queueSave();canvasHUD?.schedule()}
function collapseMonitor(){if(viewMode!=='mj')return;const m=map(),c=monitorConfig(m);m.hudMonitor={...c,collapsed:!c.collapsed};queueSave();canvasHUD?.schedule()}
function playerHudData(){const o=viewMode!=='mj'?actor():null;return o?{id:o.id,name:o.name,light:lightKind(o.light),hasLight:!!o.light,bars:W.displayBars({...o,showHealth:true}),body:bodyCondition(o),wallet:walletValues(o)}:null}
let playerHudKey='';
function syncPlayerHud(){const data=playerHudData(),key=JSON.stringify([data,monitoredActors(),map().camera.mode,viewMode==='mj'&&selected()?W.displayBars({...selected(),showHealth:true}):null]);if(key!==playerHudKey){playerHudKey=key;canvasHUD?.schedule()}}
function renderResourceBars(o,form){let section=document.createElement('details');section.open=true;let title=document.createElement('summary');title.textContent='BARRES PERSONNALISÉES';section.append(title);let list=document.createElement('div');list.id='resourceBars';section.append(list);for(let b of o.bars||[]){let row=document.createElement('div');row.className='resource-editor';for(let [key,label,type]of [['name','Nom','text'],['value','Valeur','number'],['max','Maximum','number'],['color','Couleur','color']]){let wrap=document.createElement('label');wrap.textContent=label;let input=document.createElement('input');input.type=type;input.value=b[key];input.setAttribute('aria-label',label+' de la barre');if(key==='max')input.min='1';input.onchange=e=>{let value=type==='number'?Number(e.target.value):e.target.value;if(type==='number'&&!Number.isFinite(value))return;change(()=>{b[key]=key==='max'?Math.max(1,value):value})};wrap.append(input);row.append(wrap)}let visible=document.createElement('label');visible.className='check';let toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=b.visible!==false;toggle.onchange=e=>change(()=>{b.visible=e.target.checked});visible.append(toggle);let caption=document.createElement('span');caption.textContent='Visible';visible.append(caption);let remove=document.createElement('button');remove.textContent='Supprimer';remove.onclick=()=>change(()=>{o.bars=o.bars.filter(r=>r!==b)});row.append(visible,remove);list.append(row)}let add=document.createElement('button');add.id='addResourceBar';add.textContent='Ajouter une barre';add.onclick=()=>change(()=>{o.bars??=[];o.bars.push({id:uid(),name:'Ressource '+(o.bars.length+1),value:10,max:10,color:'#78b7db',visible:true})});section.append(add);form.append(section)}
function focusObject(o){if(map().camera.mode==='fly'){recenterPlayer(o);schedule();return}if(['first','third'].includes(map().camera.mode)){map().camera.followId=o.id;schedule();return}if(map().camera.mode==='fly'){let p=W.center(o);map().camera.fly={x:p.x+4,y:W.elevation(o,map())+5,z:p.y+4};schedule();return}let p=W.center(o),screen=scene.screen(p.x,p.y,W.elevation(o,map()));map().camera.panX+=canvas.clientWidth/2-screen.x;map().camera.panY+=canvas.clientHeight/2-screen.y;schedule()}
function deleteObject(o){if(mjFollowing())return;if(locked(o)){toast('Déverrouillez l’élément ou son groupe avant de le supprimer.');return}change(()=>{const m=map();m.objects=m.objects.filter(a=>a.id!==o.id);if(o.type==='portal')disconnectPortal(world,m.id,o.id);if(o.type==='block')removeUnsupportedTrees(m,W,{columns:new Set(),areas:[W.bounds(o)]});selection=null});toast('Élément supprimé · Échap puis Ctrl+Z pour restaurer.')}
function duplicate(o){let copy=structuredClone(o);copy.id=uid();copy.name+=' · copie';copy.locked=false;copy.x+=1;copy.y+=1;if(W.isSegment(copy)){copy.x2+=1;copy.y2+=1}if(copy.surface){copy.surface.block.x+=1;copy.surface.block.y+=1;if(!W.blockAt(map(),copy.surface.block.x,copy.surface.block.y,copy.surface.block.z)){toast('Aucun bloc pour soutenir le cadre copié.');return}}let error=W.placementError(map(),copy);if(error){toast(error);return}change(()=>{map().objects.push(copy);selection=copy.id})}
// Environment-only changes must not invalidate terrain, paths or geometry.
function syncClockLighting(m,force=false){
 const e=environmentSettings(m);
 if(!e.enabled||!e.syncLight)return;
 const l=environmentLight(e);
 Object.assign(m.lighting,{ambient:l.ambient,sunAngle:l.angle,sunPower:l.sun*.65});
 if(force||clockVisionMap!==m||Math.abs(l.ambient-(clockVisionAmbient??-1))>=.025){
  clockVisionMap=m;clockVisionAmbient=l.ambient;
  if(lights)lights={...lights,samples:new Map()};
  lightCache.clear();visibilityKey='';dirty=true;
 }
}
function editWeather(action,value){
 if(viewMode!=='mj')return;
 const m=map(),next=environmentSettings(m);
 if(!weatherAction(next,action,value))return;
 remember();m.environment=next;worldClock.reset();syncClockLighting(m,true);
 // The season participates in the existing terrain and horizon cache keys.
 // No global terrain revision is needed for weather or clock controls.
 save();renderLighting();canvasHUD?.schedule();schedule();
}
function tickWorldClock(){
 pruneRifts();const m=map(),now=performance.now();
 if(!worldClock.tick(m,now,!document.hidden))return;
 syncClockLighting(m);
 const field=$('#env-hour');if(field&&document.activeElement!==field)setValue(field,m.environment.hour);
 const label=$('#env-clockReadout');if(label)setText(label,formatWorldHour(m.environment.hour));
 canvasHUD?.schedule();schedule();
 if(now-clockSavedAt>=10000){clockSavedAt=now;save()}
}
function renderLighting(){syncEnvironmentUI(map(),change,editWeather);organizeSceneSettings(document);let l=map().lighting;$('#ambient').value=l.ambient;$('#ambientLabel').textContent=Math.round(l.ambient*100)+' %';$('#sunAngle').value=l.sunAngle*180/Math.PI;$('#sunPower').value=l.sunPower;$('#shadows').checked=l.shadows;$('#bounce').checked=l.bounce}
function renderRoster(){$('.encounter').hidden=!map().combat?.active;let list=combatants();world.turn=W.mod(world.turn||0,Math.max(1,list.length));$('#roster').replaceChildren();for(let[o,i]of list.map((o,i)=>[o,i])){let b=document.createElement('button');b.textContent=o.name+' · '+o.hp+' PV';b.classList.toggle('turn',i===world.turn);b.onclick=()=>selectObject(o.id);$('#roster').append(b)}$('#roundLabel').textContent=map().combat?.active?'COMBAT · TOUR '+world.round:'HORS COMBAT';$('#nextTurn').disabled=!map().combat?.active;$('#combatMode').textContent=map().combat?.active?'⚔ Participants':'⚔ Combat'}
function renderJournal(){$('#notes').value=map().notes||'';$('#log').replaceChildren();for(let e of world.log.slice(0,30)){let d=document.createElement('div');d.className='entry';d.textContent=e.text;let s=document.createElement('small');s.textContent=e.time;d.append(s);$('#log').append(d)}}
function syncVerticalLimits(){const m=map(),lo=W.minBlockHeight(m),hi=W.maxBlockHeight(m);for(const id of ['blockSlice','zoneMin','zoneMax','creativeZoneZ']){const input=$('#'+id),max=id==='zoneMin'||id==='zoneMax'?hi-.5:hi;if(id==='blockSlice'&&Number(input.value)===Number(input.max))input.value=hi;input.min=lo;input.max=max;input.value=W.clamp(Number(input.value)||0,lo,max)}}
function refresh(){const profile=performanceTrace.enabled()&&!performanceTrace.paused(),start=profile?performance.now():0;try{worldLoading.begin(map());syncVerticalLimits();for(const o of map().objects){ensureNpcPreset(o);loadNpcAppearance(o)}if(creativeReady)renderCreative();syncBlockLighting();renderLevels();$('#mapName').textContent=map().name;renderLayers();renderBuildGroups();renderInspector();renderLighting();renderRoster();renderJournal();renderEffectLayer();updateHistory();syncWorkspace();schedule()}finally{if(profile)performanceTrace.addEvent({type:'interface · actualisation',start,duration:performance.now()-start});}}
const imageStore=globalThis.brumesImageStorage||createLocalImageStorage(indexedDB);
async function storeImage(id,data){return imageStore.put(id,data)}
async function loadImage(id){if(!id||images.has(id))return images.get(id);if(imageLoading.has(id))return imageLoading.get(id);let promise=(async()=>{try{let data=npcImageURL(id);if(!data)data=await imageStore.get(id);if(!data)return;let im=await decodeImage(data),buffer=document.createElement('canvas');buffer.width=im.width;buffer.height=im.height;let c=buffer.getContext('2d');c.drawImage(im,0,0);im.pixels=c.getImageData(0,0,im.width,im.height).data;images.set(id,im);schedule();const o=selected(),slot=$('#imageSlot')?.value||'base',index=Math.max(0,Number($('#frameNumber')?.value||1)-1);if(o&&$('#imagePreview')&&(id===o.imageId||id===o.sheetId||slot==='direction'&&id===o.frames?.[index]))updateImagePreview();return im}catch{toast('Une image ne peut pas être chargée.')}})();imageLoading.set(id,promise);try{return await promise}finally{imageLoading.delete(id)}}
function decodeImage(src){return new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src})}
function loadNpcAppearance(o){for(const id of new Set([o.imageId,...Object.values(o.frames||{})]))if(npcImageURL(id))loadImage(id)}
function preload(){for(let m of world.maps)for(let o of m.objects){ensureNpcPreset(o);for(let id of[o.sheetId,o.imageId,...Object.values(o.frames||{}),...Object.values(o.frameSets||{}).flatMap(Object.values)])loadImage(id)}}
let imageEdit={id:null,slot:'base',frame:1},portraitViewer=null,portraitAngle=0;
function updateImagePreview(){let o=selected(),target=$('#imagePreview');if(!o||!target)return;let count=o.frameCount||1,index=Math.max(0,Number($('#frameNumber')?.value||1)-1),slot=$('#imageSlot')?.value||'base';imageEdit={id:o.id,slot,frame:index+1};let chosen=images.get(slot==='base'?o.imageId:o.frames?.[index]),im=chosen||images.get(o.imageId);if(!portraitViewer)portraitViewer=createAppearanceViewer();portraitViewer.mount(target);portraitViewer.update({o,image:im,angle:portraitAngle});let label=count===1?'Image unique · tous les angles':W.frameLabel(index,count);$('#currentFrame').textContent=slot==='base'?'Image de secours':label;$('#portraitStatus').textContent=chosen?'Vue enregistrée':im?'Image de secours affichée':'Aucune image pour cet angle';$('#portraitAngle').value=wrapAngle(portraitAngle);$('#portraitDegrees').textContent=wrapAngle(portraitAngle).toFixed(1)+'°';drawSheetPreview(o);$('#portraitUploadLabel').textContent=count===1?'Choisir l’image':`Choisir l’image · ${label.split(' · ')[1]}`;}
function turnPortrait(angle){let o=selected();if(!o)return;portraitAngle=wrapAngle(angle);$('#imageSlot').value=(o.frameCount||1)===1?'base':'direction';$('#frameNumber').value=angleFrame(portraitAngle,o.frameCount||1)+1;updateImagePreview()}
function bindPortrait(){let area=$('#imagePreview'),start=null;area.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();area.setPointerCapture?.(e.pointerId);start={x:e.clientX,angle:portraitAngle};area.classList.add('rotating')};area.onpointermove=e=>{if(start)turnPortrait(start.angle+(e.clientX-start.x)*1.2)};area.onpointerup=area.onpointercancel=()=>{start=null;area.classList.remove('rotating')};area.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home'].includes(e.key)){e.preventDefault();turnPortrait(e.key==='Home'?0:portraitAngle+(e.key==='ArrowLeft'?-1:1)*360/(selected().frameCount>1?selected().frameCount:8))}};$('#portraitAngle').oninput=e=>turnPortrait(Number(e.target.value));$('#portraitFront').onclick=()=>turnPortrait(0);area.ondragover=e=>e.preventDefault();area.ondrop=e=>{e.preventDefault();selected().appearanceSource&&selected().appearanceSource!=='files'?importSheet(e.dataTransfer.files[0],selected()):importFiles([...e.dataTransfer.files],selected(),$('#imageSlot').value,Number($('#frameNumber').value)-1)}}
function renderImageProperties(o){let root=$('#imageProperties');root.innerHTML=`${W.character(o)?'<section class="npc-presets"><h3>Apparences intégrées · 16 directions</h3><div id="npcPresetGrid" class="npc-preset-grid"></div><div class="row"><button id="npcPresetRandom" type="button">Apparence aléatoire</button><button id="npcPresetClear" type="button">Sans preset</button></div><p class="micro">Choisissez une apparence pour ce personnage. Les images personnelles sont conservées tant que vous ne choisissez pas un autre preset ; Annuler restaure le choix précédent.</p></section>':''}<details open><summary>${W.isSegment(o)?'TEXTURE DU MUR / DE LA PORTE':'IMAGES ET VUES DIRECTIONNELLES'}</summary>${W.isSegment(o)?'<p class="micro">L’image est appliquée sur les faces du volume. La géométrie et les collisions sont conservées.</p>'+field('Taille du motif (cases)','textureScale','number','min="0.2" max="12" step="0.1"'):''}${W.character(o)?check('Jeton debout fixe · ne suit pas la caméra','tokenFixed')+check('Jeton posé à plat au sol','imageFlat'):''}${field('Décalage des vues (°)','frameOffset','number','min="-360" max="360" step="1"')}<label>Source des apparences<select id="appearanceSource"><option value="files">Plusieurs images · une par direction</option><option value="single">Une image · cadrage et zoom</option><option value="sheet">Planche de sprites · grille</option></select></label><div id="individualSettings">${check('Adapter les directions au lot importé','autoImageCount')}<label>Nombre de directions<input id="frameCount" type="number" min="1" max="4096" value="${o.frameCount||1}"></label><p class="micro">2 images = 2 directions. 256 images = 256 directions. De 1 à 4096, sans obligation de puissance de deux.</p></div><div id="spriteSettings"><label class="upload">Charger l’image source<input id="uploadSheet" type="file" accept="image/png,image/webp,image/jpeg"></label><div class="row">${field('Colonnes','sheetCols','number','min="1" max="256"')}${field('Lignes','sheetRows','number','min="1" max="256"')}</div><div class="row">${field('Directions à extraire','sheetCount','number','min="1" max="4096"')}${field('Première case (1…)','sheetStart','number','min="1"')}</div>${field('Zoom du cadrage','sheetZoom','number','min="1" max="8" step="0.1"')}<div class="row">${field('Centre horizontal (%)','sheetX','number','min="0" max="100"')}${field('Centre vertical (%)','sheetY','number','min="0" max="100"')}</div><div id="sheetPreview" class="sheet-preview"></div><p class="micro">Lecture de gauche à droite, puis de haut en bas. Le cadrage reste à l’intérieur de chaque case.</p><button id="applySheet" class="wide primary">Appliquer le cadrage</button><p id="sheetStatus" class="micro"></p></div><p class="micro">Tournez l’aperçu, puis ajoutez l’image de cet angle. Les angles sans image utilisent l’image de secours.</p><section class="portrait-studio"><header><span id="currentFrame"></span><span id="portraitDegrees">0°</span></header><div id="imagePreview" class="portrait-stage" tabindex="0" role="group" aria-label="Aperçu 3D rotatif : glisser ou utiliser les flèches gauche et droite"></div><p class="portrait-hint">Glissez pour tourner · déposez une image pour cet angle</p><div class="portrait-orbit"><input id="portraitAngle" aria-label="Rotation de l’aperçu" type="range" min="0" max="359.999" step="0.01"><button id="portraitFront" type="button">Face</button></div><p id="portraitStatus" class="micro"></p><label class="upload portrait-upload"><span id="portraitUploadLabel">Choisir l’image</span><input id="uploadImages" type="file" accept="image/png,image/webp,image/jpeg" multiple></label></section><details class="portrait-advanced"><summary>Réglages des images</summary><label>Source à modifier<select id="imageSlot"><option value="base">Image de secours</option><option value="direction">Angle de l’aperçu</option></select></label><div class="row"><button id="previousFrame">Précédente</button><label>Vue<input id="frameNumber" type="number" min="1" max="${o.frameCount||1}" value="1"></label><button id="nextFrame">Suivante</button></div><p class="micro">Import multiple : tri par nom, à partir de l’angle choisi. PNG, WebP ou JPG, 10 Mo par image.</p><div class="row"><button id="clearImage">Retirer cette image</button><button id="flipImage">Miroir</button></div></details>${field('Échelle de l’image','imageScale','number','min="0.2" max="5" step="0.1"')}${field('Opacité','imageOpacity','number','min="0.1" max="1" step="0.05"')}${!W.character(o)&&!W.isSegment(o)?check('Image posée à plat au sol','imageFlat'):''}</details>`;
 if($('#labelMode')){$('#labelMode').value=o.labelMode||'compact';$('#labelMode').onchange=e=>change(()=>{o.labelMode=e.target.value})}if($('#tokenFixed'))bool('tokenFixed',o,'tokenFixed');if($('#frameOffset'))numeric('frameOffset',o,'frameOffset',-360,360);if(W.isSegment(o)){o.textureScale??=1;numeric('textureScale',o,'textureScale',.2,12)}$('#frameCount').onchange=e=>{let count=Number(e.target.value);if(!W.validFrameCount(count)){toast('Choisissez entre 1 et 4096 directions.');renderInspector();return}change(()=>{o.frameSets??={};o.frameSets[o.frameCount||1]={...o.frames};let next=o.frameSets[count];if(!next){next={};for(let[k,v]of Object.entries(o.frames||{})){let index=W.mod(Math.round(Number(k)*count/(o.frameCount||1)),count);if(!next[index])next[index]=v}}o.frames={...next};o.frameCount=count;imageEdit.frame=angleFrame(portraitAngle,count)+1;imageEdit.slot=count===1?'base':'direction'})};$('#imageSlot').onchange=updateImagePreview;$('#frameNumber').onchange=()=>{$('#frameNumber').value=W.clamp(Math.floor(Number($('#frameNumber').value)||1),1,o.frameCount||1);portraitAngle=(Number($('#frameNumber').value)-1)*360/(o.frameCount||1);updateImagePreview()};$('#previousFrame').onclick=()=>{$('#frameNumber').value=W.mod(Number($('#frameNumber').value)-2,o.frameCount||1)+1;$('#imageSlot').value='direction';portraitAngle=(Number($('#frameNumber').value)-1)*360/(o.frameCount||1);updateImagePreview()};$('#nextFrame').onclick=()=>{$('#frameNumber').value=W.mod(Number($('#frameNumber').value),o.frameCount||1)+1;$('#imageSlot').value='direction';portraitAngle=(Number($('#frameNumber').value)-1)*360/(o.frameCount||1);updateImagePreview()};$('#clearImage').onclick=()=>{let slot=$('#imageSlot').value,index=Number($('#frameNumber').value)-1;change(()=>{if(slot==='base')delete o.imageId;else if(o.frames)delete o.frames[index]})};$('#flipImage').onclick=()=>change(()=>{o.flip=!o.flip});numeric('imageScale',o,'scale',.2,5);numeric('imageOpacity',o,'opacity',.1,1);if($('#imageFlat'))bool('imageFlat',o,'flat');$('#uploadImages').onchange=e=>importFiles([...e.target.files],o,$('#imageSlot').value,Number($('#frameNumber').value)-1);if(imageEdit.id===o.id){$('#imageSlot').value=imageEdit.slot;$('#frameNumber').value=Math.min(imageEdit.frame,o.frameCount||1)}else{portraitAngle=0;$('#imageSlot').value=(o.frameCount||1)>1?'direction':'base'}bindPortrait();bindSpriteSettings(o);bindNpcPresets(o);updateImagePreview();}
function bindNpcPresets(o){const grid=$('#npcPresetGrid');if(!grid)return;const current=currentNpcPreset(o);function choose(id){change(()=>{applyNpcPreset(o,id);portraitAngle=0;imageEdit={id:o.id,slot:'direction',frame:1}});loadNpcAppearance(o)}for(const p of NPC_PRESETS){const b=document.createElement('button');b.type='button';b.className='npc-preset'+(current===p.id?' chosen':'');b.setAttribute('aria-pressed',String(current===p.id));const im=document.createElement('img');im.src=npcImageURL(npcFrameId(p.id,0));im.alt='';im.loading='lazy';const name=document.createElement('span');name.textContent=p.name;b.append(im,name);b.onclick=()=>choose(p.id);grid.append(b)}$('#npcPresetRandom').onclick=()=>{const choices=NPC_PRESETS.filter(p=>p.id!==current);choose(choices[Math.floor(Math.random()*choices.length)].id)};$('#npcPresetClear').onclick=()=>change(()=>{clearNpcPreset(o);portraitAngle=0;imageEdit={id:o.id,slot:'base',frame:1}})}
async function importFiles(files,o,slot,start){if(!files.length)return;if(files.length>4096){toast('Maximum 4096 images par lot.');return}let autoFit=o.autoImageCount!==false&&files.length>1&&!W.isSegment(o)&&!o.surface;if(autoFit)start=0;files.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));if(files.some(f=>!['image/png','image/webp','image/jpeg'].includes(f.type)||f.size>10*1024*1024)){toast('PNG, WebP ou JPG, maximum 10 Mo par image.');return}if(W.isSegment(o)||o.surface){files=files.slice(0,1);slot='base'}else if(files.length>1)slot='direction';if(!autoFit&&slot==='direction'&&start+files.length>(o.frameCount||1)){toast('Augmentez le nombre de vues ou réduisez le nombre de fichiers.');return}toast('Import et préparation des images…');let prepared=[];try{for(let file of files){let url=URL.createObjectURL(file);try{let im=await decodeImage(url);if(im.width*im.height>40000000)throw Error('Image trop grande');let ratio=Math.min(1,Math.min(768,Math.floor(Math.sqrt(16000000/files.length)))/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*ratio));c.height=Math.max(1,Math.round(im.height*ratio));let g=c.getContext('2d');g.drawImage(im,0,0,c.width,c.height);let data=g.getImageData(0,0,c.width,c.height).data,minX=c.width,minY=c.height,maxX=-1,maxY=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[(y*c.width+x)*4+3]){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}if(maxX<0)throw Error('Image entièrement transparente');let crop=document.createElement('canvas');crop.width=maxX-minX+1;crop.height=maxY-minY+1;crop.getContext('2d').drawImage(c,minX,minY,crop.width,crop.height,0,0,crop.width,crop.height);let id=uid();await storeImage(id,crop.toDataURL('image/png'));prepared.push(id);await loadImage(id)}finally{URL.revokeObjectURL(url)}}let live=world.maps.flatMap(m=>m.objects).find(t=>t.id===o.id);if(!live)return;change(()=>{if(autoFit){live.frameSets??={};live.frameSets[live.frameCount||1]={...live.frames};live.frameCount=prepared.length;live.frames={};imageEdit.frame=1;imageEdit.slot='direction';portraitAngle=0}if(slot==='base')live.imageId=prepared[0];else{live.frames??={};prepared.forEach((id,i)=>live.frames[start+i]=id);if(!live.imageId)live.imageId=prepared[0]}});toast(`${prepared.length} image(s) importée(s), transparence conservée.`)}catch(e){toast('Import annulé : '+(e.message||'image ou stockage indisponible'))}}
function sheetDraft(o){let single=o.appearanceSource==='single';return{cols:single?1:Number($('#sheetCols').value),rows:single?1:Number($('#sheetRows').value),count:single?1:Number($('#sheetCount').value),start:single?0:Number($('#sheetStart').value)-1,zoom:Number($('#sheetZoom').value),x:Number($('#sheetX').value),y:Number($('#sheetY').value)}}
function drawSheetPreview(o){let el=$('#sheetPreview');if(!el||!o.sheetId)return;let im=images.get(o.sheetId);if(!im)return;try{let d=sheetDraft(o),rects=spriteRects(im.width,im.height,d),r=rects[angleFrame(portraitAngle,d.count)];el.replaceChildren();let pic=document.createElement('img');pic.src=im.src;pic.alt='Image source et cadre de la direction sélectionnée';let box=document.createElement('span');box.style.cssText=`left:${r.x/im.width*100}%;top:${r.y/im.height*100}%;width:${r.w/im.width*100}%;height:${r.h/im.height*100}%`;el.append(pic,box);$('#sheetStatus').textContent=`${d.count} direction(s) · case ${d.start+angleFrame(portraitAngle,d.count)+1} · ${Math.round(r.w)} × ${Math.round(r.h)} px`;}catch(e){$('#sheetStatus').textContent=e.message}}
function bindSpriteSettings(o){let mode=o.appearanceSource||'files';$('#appearanceSource').value=mode;$('#appearanceSource').onchange=e=>change(()=>{o.appearanceSource=e.target.value});$('#individualSettings').hidden=mode!=='files';$('#spriteSettings').hidden=mode==='files';{let label=$('#uploadImages').closest('label');if(label)label.hidden=mode!=='files'};o.autoImageCount??=true;bool('autoImageCount',o,'autoImageCount');let conf=o.spriteConfigs?.[mode]||{cols:4,rows:2,count:8,start:0,zoom:1,x:50,y:50};for(let[id,key]of [['sheetCols','cols'],['sheetRows','rows'],['sheetCount','count'],['sheetStart','start'],['sheetZoom','zoom'],['sheetX','x'],['sheetY','y']]){let input=$('#'+id);input.value=key==='start'?conf[key]+1:conf[key];{let label=input.closest('label');if(label)label.hidden=mode==='single'&&['cols','rows','count','start'].includes(key)};input.oninput=()=>drawSheetPreview(o);input.onchange=()=>{try{let d=sheetDraft(o),im=images.get(o.sheetId);spriteRects(im?.width||4096,im?.height||4096,d);change(()=>{o.spriteConfigs??={};o.spriteConfigs[mode]=d})}catch(e){toast(e.message);renderInspector()}}}$('#uploadSheet').onchange=e=>importSheet(e.target.files[0],o);$('#applySheet').onclick=()=>applySpriteSheet(o);$('#applySheet').disabled=!o.sheetId;drawSheetPreview(o)}
async function importSheet(file,o){if(!file)return;if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>10*1024*1024){toast('PNG, WebP ou JPG, maximum 10 Mo.');return}let url=URL.createObjectURL(file);try{let im=await decodeImage(url);if(im.width*im.height>40000000)throw Error('Image trop grande (40 mégapixels maximum).');let c=document.createElement('canvas'),ratio=Math.min(1,4096/Math.max(im.width,im.height));c.width=Math.round(im.width*ratio);c.height=Math.round(im.height*ratio);c.getContext('2d').drawImage(im,0,0,c.width,c.height);let id=uid();await storeImage(id,c.toDataURL('image/png'));await loadImage(id);if(!world.maps.some(m=>m.objects.includes(o)))return;change(()=>{o.sheetId=id});toast('Source chargée. Réglez le cadre puis appliquez.')}catch(e){toast('Import impossible : '+e.message)}finally{URL.revokeObjectURL(url)}}
let sheetApplying=false;
async function applySpriteSheet(o){if(sheetApplying)return;let im=images.get(o.sheetId);if(!im){toast('Chargez d’abord une image source.');return}let conf;try{conf=sheetDraft(o);spriteRects(im.width,im.height,conf)}catch(e){toast(e.message);return}sheetApplying=true;$('#applySheet').disabled=true;let sourceMode=o.appearanceSource,sourceId=o.sheetId;try{let rects=spriteRects(im.width,im.height,conf),ids=[],limit=Math.min(768,Math.floor(Math.sqrt(16000000/rects.length)));for(let i=0;i<rects.length;i++){let r=rects[i],c=document.createElement('canvas'),scale=Math.min(1,limit/Math.max(r.w,r.h));c.width=Math.max(1,Math.round(r.w*scale));c.height=Math.max(1,Math.round(r.h*scale));c.getContext('2d').drawImage(im,r.x,r.y,r.w,r.h,0,0,c.width,c.height);let id=uid();await storeImage(id,c.toDataURL('image/png'));ids.push(id);await loadImage(id);if(i%8===0)await new Promise(resolve=>setTimeout(resolve,0))}if(!world.maps.some(m=>m.objects.includes(o))||o.sheetId!==sourceId||o.appearanceSource!==sourceMode)throw Error('La sélection source a changé. Relancez le découpage.');change(()=>{o.frameSets??={};o.frameSets[o.frameCount||1]={...o.frames};o.frames=Object.fromEntries(ids.map((id,i)=>[i,id]));o.frameCount=ids.length;o.imageId=ids[0];o.spriteConfigs??={};o.spriteConfigs[sourceMode]=conf;imageEdit={id:o.id,slot:ids.length===1?'base':'direction',frame:1};portraitAngle=0});toast(`${ids.length} direction(s) appliquée(s).`)}catch(e){toast('Découpage annulé : '+e.message)}finally{sheetApplying=false;if($('#applySheet'))$('#applySheet').disabled=false}}
function openMaps(){renderMaps();const project=globalThis.brumesProject;$('#campaignStorageMode').textContent=(project?project.name+' · ':'')+(globalThis.brumesWorldStorage?.kind==='server'?'Stockage serveur SQLite':'Stockage navigateur autonome');$('#campaignImportServer').hidden=!!project||globalThis.brumesWorldStorage?.kind!=='server';$('#mapsDialog').showModal()}
function switchMap(id,arrival=null,{allowCold=false,forceCold=false,diagnostic=null}={}){
 riftWarp.reset();cancelRift();
 const target=world.maps.find(m=>m.id===id);if(!target)return false;
 flushPendingThrownImpacts();if(!arrival)throwQueue.clear();
 clearBlockActivations();inspectedVoxel=null;creativeZone=creativeZoneA=creativeZoneB=null;stopMovement();cancelAim();
 portalEpochs.remember(map(),terrainEpoch);
 const destinationEpoch=portalTerrainEpoch(target);
 const seamless=!!arrival&&!forceCold&&scene.promotePortalDestination?.(target,arrival.position,destinationEpoch);
 // Never consume the crossing during the warm wait. Once that bounded
 // wait expires, use the normal loading cover at the transformed pose.
 if(arrival&&!seamless&&!allowCold)return false;
 if(diagnostic)diagnostic.handoff=seamless?'warm':'cold';
 if(!seamless)clearNavigationInput();
 world.active=id;if(arrival)applyFlyPortalCamera(map().camera,arrival);
 terrainEpoch=destinationEpoch;
 if(seamless)worldLoading.adopt(target);
 else worldLoading.begin(target,!!arrival);
 if(arrival){
  // Moving the camera between charts leaves both terrain revisions intact.
  dirty=true;lights=null;visibilityKey='';lightCache.clear();cancelPath();route=[];routeFor=null;clearTimeout(previewTimer);
 }
 zoneStart=zoneEnd=null;drawBrush=null;$('#zoneInfo').textContent='Aucune zone sélectionnée.';selection=map().objects.find(W.character)?.id||null;lastActor=selection;viewMode='mj';$('#viewMode').value='mj';document.body.classList.remove('preview');
 if(arrival)queueSave();else{invalidate(null,true);save();}
 refresh();if(!seamless)paint();else schedule();
 return true;
}
let pendingMapDeletion=null;
function askRemoveMap(){
 if(viewMode!=='mj')return;
 if(world.maps.length<=1){toast('La dernière carte de la campagne ne peut pas être supprimée.');return}
 const m=map(),incoming=world.maps.filter(a=>a.id!==m.id).reduce((n,a)=>n+a.objects.filter(o=>o.type==='portal'&&o.target===m.id).length,0);
 pendingMapDeletion=m.id;prepareWorkspaceAction();
 $('#removeMapText').textContent='Supprimer « '+m.name+' » et ses '+m.objects.length+' élément(s), constructions, relief et effets ? '+(incoming?incoming+' passage(s) depuis les autres cartes seront déconnectés. ':'')+'Vous pourrez annuler cette opération avec Ctrl+Z pendant la session.';
 $('#removeMapDialog').showModal();
}
function confirmMapDeletion(){
 const id=pendingMapDeletion;pendingMapDeletion=null;$('#removeMapDialog').close();
 if(viewMode!=='mj'||!id||!world.maps.some(m=>m.id===id))return;
 if(world.maps.length<=1){toast('La dernière carte de la campagne ne peut pas être supprimée.');return}
 prepareWorkspaceAction();endDrag(true);stopMovement();cancelAim();remember();
 const result=W.removeMap(world,id);if(!result)return;
 pathSync.reset();adding=null;tool=mode==='build'?'creative':'select';switchMap(result.active);renderMaps();
 toast('Carte supprimée. Ctrl+Z (hors capture) pour annuler'+(result.disconnected?' · '+result.disconnected+' passage(s) déconnecté(s).':'.'));
}
function renderMaps(){let m=map();$('#deleteMap').disabled=world.maps.length<=1;setHidden($('#deleteMapHint'),world.maps.length>1);$('#mapList').replaceChildren();for(let a of world.maps){let b=document.createElement('button');b.className='mapcard'+(a.id===m.id?' current':'');let wrap=document.createElement('div'),name=document.createElement('span'),meta=document.createElement('small');name.textContent=a.name;meta.textContent=(W.isInfiniteMap(a)?'Infini':a.width+' × '+a.height+' · limité')+' · '+generationLabel(a)+' · '+a.objects.length+' éléments';wrap.append(name,meta);b.append(wrap);b.onclick=()=>{switchMap(a.id);renderMaps()};$('#mapList').append(b)}$('#editMapName').value=m.name;const infinite=W.isInfiniteMap(m);setText($('#worldTypeLabel'),(infinite?'Monde infini':'Monde limité · extensible')+' · '+generationLabel(m));setHidden($('#worldGenerationLabel'),!m.terrainGenerator);setText($('#worldGenerationLabel'),m.terrainGenerator?'Seed : '+m.terrainGenerator.seed+' · Génération v'+m.terrainGenerator.version+' (fixée à la création)':'');setHidden($('#limitedWorldSettings'),infinite);setHidden($('#infiniteWorldSettings'),!infinite);$('#mapWidth').value=infinite?'':m.width;$('#mapHeight').value=infinite?'':m.height;$('#connectionList').replaceChildren();for(let p of m.objects.filter(o=>o.type==='portal')){let e=document.createElement('button');e.type='button';e.className='connection wide';const dest=resolvePortalDestination(world,m,p,W);e.textContent=p.name+' → '+(dest?dest.target.name+(dest.linked?' / '+dest.linked.name:''):'destination à définir');e.onclick=()=>{$('#mapsDialog').close();selectObject(p.id);showPanel('inspectorPanel')};$('#connectionList').append(e)}if(!m.objects.some(o=>o.type==='portal'))$('#connectionList').textContent='Aucun portail.';let grid=$('#chunkGrid');if(infinite){grid.replaceChildren();return;}let cols=Math.min(16,Math.ceil(m.width/16)+1),rows=Math.min(16,Math.ceil(m.height/16)+1);grid.replaceChildren();grid.style.gridTemplateColumns=`repeat(${cols}, minmax(30px, 1fr))`;for(let cy=0;cy<rows;cy++)for(let cx=0;cx<cols;cx++){let b=document.createElement('button'),key=`${cx},${cy}`;b.textContent=`${cx+1} · ${cy+1}`;b.classList.toggle('loaded',W.activeCell(m,cx*16,cy*16));b.title=`Activer le chunk ${cx+1}, ${cy+1}`;b.onclick=()=>{if(W.activeCell(m,cx*16,cy*16)&&m.width>=(cx+1)*16&&m.height>=(cy+1)*16)return;change(()=>W.addChunk(m,cx,cy));renderMaps()};grid.append(b)}}
function resizeMap(){let m=map();if(W.isInfiniteMap(m))return;let w=Number($('#mapWidth').value),h=Number($('#mapHeight').value);if(!Number.isInteger(w)||!Number.isInteger(h)||w<8||h<8||w>W.MAX_MAP||h>W.MAX_MAP){toast('Dimensions entières entre 8 et 4096 cases.');return}let candidate={...m,width:w,height:h,chunks:W.allChunks(w,h)};if(m.objects.some(o=>!W.validObject(candidate,o))||world.maps.some(other=>other.objects.some(p=>p.type==='portal'&&p.target===m.id&&!W.activeCell(candidate,p.spawnX??1,p.spawnY??1)))){toast('Des éléments dépasseraient les nouvelles dimensions. Déplacez-les d’abord.');return}change(()=>{m.width=w;m.height=h;m.chunks=W.allChunks(w,h);m.fog=m.fog.filter(k=>{let[x,y]=k.split(',').map(Number);return x<w&&y<h});m.terrain=Object.fromEntries(Object.entries(m.terrain||{}).filter(([k])=>{let[x,y]=k.split(',').map(Number);return x<w&&y<h}));m.effects=(m.effects||[]).filter(e=>e.x<w&&e.y<h);if(m.blocks)m.blocks=Object.fromEntries(Object.entries(m.blocks).filter(([k])=>{let[x,y]=k.split(',').map(Number);return x<w&&y<h}));for(let field of ['ground','blockHeights','blockGroups'])if(m[field])m[field]=Object.fromEntries(Object.entries(m[field]).filter(([k])=>{let[x,y]=k.split(',').map(Number);return x<w&&y<h}));m.blockRevision=(m.blockRevision||0)+1;m.extensions=[];m.camera.panX=0;m.camera.panY=0;m.camera.zoom=1});renderMaps()}
function visitPortal(portal){
 if(viewMode!=='mj')return;const dest=resolvePortalDestination(world,map(),portal,W);if(!dest){toast('Destination indisponible.');return;}
 let point=null;
 if(dest.sphere){
  const d=dest.sphere.destination,r=dest.sphere.radius,source=map().camera.fly,center=dest.sphere.center;
  const relative=source?sphereTranslate(dest.sphere,source):null;
  const candidates=[d];if(relative&&Math.hypot(relative.x-d.x,relative.y-d.y,relative.z-d.z)<=r)candidates.push(relative);
  for(const amount of [.5,.9,1.05])for(const axis of ['y','x','z'])for(const sign of [1,-1])candidates.push({...d,[axis]:d[axis]+sign*r*amount});
  point=candidates.find(p=>portalCameraPathClear(dest.target,p,p));if(!point){toast('Sphère : aucune arrivée dégagée à proximité du centre.');return;}
 }
 if(dest.target!==map()&&!switchMap(dest.target.id))return;
 const m=map(),c=m.camera,z=dest.z??W.blockHeight(m,dest.x,dest.y);c.mode='fly';c.followId=null;c.fly=point?{...point}:{x:dest.x+.5,y:z+2,z:dest.y+.5};c.anchor={...c.fly};c.angle=W.mod(-dest.heading-Math.PI/4,W.TAU);c.tilt=.25;c.roll=0;queueSave(true);schedule();toast('Caméra placée à la destination.');
}
// Unlike the walking controller, this descent runs in tactical combat,
 // without input, and is authoritative for local and invited characters.
const portalFalls=new Map();let portalFallFrame=0,resumedFallMap=null,resumedFallWorld=null,fallCheck=null;
function queuePortalFalls(){if(!portalFallFrame&&portalFalls.size)portalFallFrame=requestAnimationFrame(tickPortalFalls);}
function tickPortalFalls(now){
 portalFallFrame=0;let changed=false,finished=false;
 for(const [o,fall]of portalFalls){
  if(!world.maps.includes(fall.map)||!fall.map.objects.includes(o)){portalFalls.delete(o);continue;}
  if(fall.map===map()&&worldLoading.pending()){fall.at=now;continue;}
  const dt=fall.at===null?1/60:Math.min(.05,Math.max(0,(now-fall.at)/1000));fall.at=now;
  const moved=advancePortalFall(fall.map,o,fall.motion,dt);
  if(moved){changed=true;remotePresentation.remove(o.id);}
  if(fall.motion.done){portalFalls.delete(o);delete o.portalFalling;finished=true;if(fall.map===map()&&actor()===o)Object.assign(playerMotion,createPlayerMotion(),{id:o.id,grounded:true,portalCooldown:.75});}
 }
 if(changed||finished){dirty=true;lights=null;visibilityKey='';lightCache.clear();queueSave();schedule();if(finished){save();renderRoster();}}
 queuePortalFalls();
}
function startPortalFall(o,result){
 if(!result.airborne||portalFalls.has(o))return;
 o.portalFalling=true;portalFalls.set(o,{map:result.target,motion:createPortalFall(),at:null});queuePortalFalls();
}
function ensurePortalFalls(){
 const m=map();
 if(resumedFallWorld!==world||resumedFallMap!==m){
  resumedFallWorld=world;resumedFallMap=m;fallCheck=null;
  for(const o of m.objects)if(W.character(o)&&o.portalFalling)startPortalFall(o,{target:m,airborne:true});
 }
 // Recover a controlled hero left suspended by an older version. Do
 // not impose gravity on actors deliberately placed by the MJ in edit
 // or observation mode, nor on an active tactical/stair animation.
 if(mode!=='play'||viewMode==='mj'||m.camera.mode!=='third'||moving||!m.blocks)return;
 const o=actor();if(!o||o.locked||W.levelOf(o)!==0||!Number.isFinite(o.voxelZ)||portalFalls.has(o))return;
 const key=[o.x,o.y,o.voxelZ,m.blockRevision||0,m.buildRevision||0].join(':');
 if(fallCheck?.actor===o&&fallCheck.key===key)return;fallCheck={actor:o,key};
 if(W.actorSpaceFree(m,o.x,o.y,o)&&W.actorSpaceFree(m,o.x,o.y,{...o,voxelZ:o.voxelZ-.025}))startPortalFall(o,{target:m,airborne:true});
}
function transit(o,portal,{remote=false,planned=false,continuation=null,fromPose=null}={}){
 if(mjFollowing()&&!remote)return false;
 if(portalFalls.has(o))return false;
 const before=map(),angle=before.camera.angle,publicOnly=remote||viewMode!=='mj';
 if(publicOnly&&(o.locked||before.groups?.some(g=>g.id===o.group&&(g.locked||g.visible===false))||remote&&!canControlHero(before,o,before.combat?.active?combatants()[world.turn]?.id:null)))return false;
 if(!before.objects.includes(o)||!before.objects.includes(portal)||planned&&!portalEntryNear(before,o,portal,W,{publicOnly})){toast('Le personnage doit atteindre l’ouverture du portail.');return false;}
 const checked=portalLanding(world,before,o,portal,W,{publicOnly,fromPose});if(checked.error){toast(checked.error);return false;}
 // Online sessions currently have one active chart. Do not move the
 // whole party or reassign a guest as a side effect of a remote click.
 if((remote||portal.portalConfig?.sphereRadius&&livePlay?.running)&&checked.target!==before){toast('Traversée inter-cartes indisponible pendant une session Joueurs active.');return false;}
 const destinationEpoch=portalTerrainEpoch(checked.target),oldLevel=before.editLevel;
 const result=W.transferActor(world,before,o,portal,{publicOnly,fromPose});if(result.error){toast(result.error);return false;}
 dirty=true;lights=null;visibilityKey='';lightCache.clear();moving=null;route=[];routeFor=null;$('#pathBadge').hidden=true;cancelPath();
 portalArrivalHighlight={map:result.target,ids:[...(result.target===before?[portal.id]:[]),...(result.linked?[result.linked.id]:[])],until:performance.now()+1200};
 startPortalFall(o,result);
 if(remote){before.editLevel=oldLevel;remotePresentation.remove(o.id);save();renderRoster();schedule();return true;}
 if(result.rift&&viewMode!=='mj')riftWarp.start();
 clearNavigationInput();heldArrows.clear();selection=o.id;lastActor=o.id;
 Object.assign(playerMotion,createPlayerMotion(),{id:o.id,grounded:!result.airborne,portalCooldown:.75});
 const position={x:result.landing.x+.5,y:result.landing.z??W.elevation(o,result.target),z:result.landing.y+.5},live=normalizePortalConfig(portal.portalConfig).liveView;
 const seamless=live&&scene.promotePortalDestination?.(result.target,position,destinationEpoch);
 if(result.target!==before){throwQueue.clear();clearBlockActivations();terrainEpoch=destinationEpoch;portalEpochs.remember(result.target,terrainEpoch);if(seamless)worldLoading.adopt(result.target);else worldLoading.begin(result.target,true);}
 else if(!seamless)worldLoading.begin(result.target,true,true);
 if(viewMode!=='mj'){const c=map().camera;c.mode=playerCameraMode(map(),viewMode);c.followId=o.id;c.angle=W.mod(angle+(result.rotation||0),W.TAU);c.scout={x:0,y:0,z:0};}
 // log() below saves the complete transfer, camera and journal together.
 refresh();focusObject(o);if(!remote&&!result.airborne&&continuation?.target===result.target&&continuation.portalId===portal.id)portalArrivalRoute={...continuation,actor:o,arrival:{x:o.x,y:o.y,z:o.voxelZ}};log(o.name+' rejoint '+result.target.name+'.');if(result.adjusted)toast('Arrivée occupée : personnage placé sur une case libre proche.');schedule();return true;
}
function resumePortalRoute(){
 const next=portalArrivalRoute;portalArrivalRoute=null;if(!next||moving||mjFollowing()||next.target!==map()||!map().objects.includes(next.actor)||next.actor.x!==next.arrival.x||next.actor.y!==next.arrival.y||next.actor.voxelZ!==next.arrival.z)return;
 const path=portalContinuationPath(map(),next.actor,next.destination,{publicOnly:viewMode!=='mj'});
 if(path.length>1)beginMove(next.actor,next.destination,null,false,path);
}
function beginPortalMove(o,portal,{remote=false,aim=null}={}){
 if(moving||mjFollowing()&&!remote)return false;
 if(!o||!portal||portalFalls.has(o))return false;
 const m=map(),publicOnly=remote||viewMode!=='mj';
 if(publicOnly){if(o.locked||o.secret||o.visible===false||m.groups?.some(g=>g.id===o.group&&(g.locked||g.visible===false))||m.combat?.active&&combatants()[world.turn]?.id!==o.id){toast('Ce personnage ne peut pas se déplacer maintenant.');return false;}const frame=portalFrame(m,portal,W),center=W.center(o);if(remote?!portalApproachVisible(m,o,portal,W,allowedPoint,16):Math.hypot(frame.x-center.x,frame.z-center.y,frame.y-W.elevation(o,m))>64){toast('Cette ouverture est hors de portée ou masquée.');return false;}}
 const plan=portalApproachPath(remote?{maps:[map()]}:world,map(),o,portal,W,{publicOnly:remote||viewMode!=='mj',maxSteps:remote?24:Infinity});
 if(plan.error){toast(plan.error);return false;}
 cancelPath();clearTimeout(previewTimer);
 const continuation=remote?null:planPortalContinuation(world,m,o,portal,aim,{publicOnly});
 beginMove(o,plan.destination,portal,false,plan.path,remote,continuation);return true;
}
function autoPortal(actor,previousFoot,{otherMap=false}={}){
 if(mode!=='play'||!actor||!previousFoot)return false;
 const from={...previousFoot,z:previousFoot.z+(actor.bodyHeight||actor.height||1.8)*.5};
 const portal=crossedPortal(map(),actor,from,W,{otherMap,publicOnly:viewMode!=='mj',spheresOnly:viewMode==='mj'});if(!portal)return false;
 if(portal.portalConfig?.sphereRadius){
  if(transit(actor,portal,{fromPose:from}))return true;
  // Refused destination: keep the character on its previous clear side,
  // rather than silently walking through the entrance in the source map.
  actor.x=previousFoot.x-(actor.w||1)/2;actor.y=previousFoot.y-(actor.d||1)/2;
  if(map().blocks)actor.voxelZ=previousFoot.z;
  stopMovement(true);dirty=true;queueSave();schedule();return true;
 }
 return transit(actor,portal);
}
function stopMovement(preservePosition=false){cancelPath();clearTimeout(previewTimer);routeFor=null;if(moving){const stairs=moving.kind==='stairs';if(!preservePosition||moving.kind==='stairs'){moving.actor.x=moving.last.x;moving.actor.y=moving.last.y;if(moving.last.z!==undefined)moving.actor.voxelZ=moving.last.z}if(moving.kind==='stairs'){moving.actor.level=moving.last.level;delete moving.actor.travelZ;delete map().transitionLevel}moving=null;if(stairs)invalidate();else{dirty=true;lights=null;visibilityKey='';lightCache.clear();schedule()}save()}route=[];$('#pathBadge').hidden=true;}
function beginMove(o,dest,portal,keyboard=false,computed=null,remote=false,continuation=null){if(mjFollowing()&&!remote||moving)return;if(!W.character(o)||!map().objects.includes(o)||portalFalls.has(o))return;if(W.levelOf(o)!==(map().editLevel||0)){toast('Sélectionnez un personnage de cette carte pour le déplacer.');return;}clearTimeout(previewTimer);if(!computed&&pathWorker){let cached=routeFor===pathKey(o.id,dest)&&route.length&&route[0].x===Math.floor(o.x)&&route[0].y===Math.floor(o.y)&&(dest.z===undefined||route.at(-1).z===dest.z)?route:null;if(cached)computed=cached;else{pathPending=true;$('#pathBadge').hidden=false;$('#pathBadge').textContent='Calcul du trajet…';requestPath(o,dest,path=>{pathPending=false;beginMove(o,dest,portal,keyboard,path,remote,continuation)});return}}let path=computed||W.findPath(map(),o,dest);if(!path.length){$('#pathBadge').hidden=true;toast('Aucun chemin praticable. Les murs et les obstacles bloquent ce trajet.');return}remember();route=path;if(!remote){selection=o.id;lastActor=o.id;}if(path.length===1){if(portal)transit(o,portal,{remote,planned:true,continuation});return}moving={actor:o,path,index:1,last:path[0],time:0,portal,mapId:map().id,keyboard,remote,continuation,lightCell:W.cellKey(o.x,o.y)};$('#pathBadge').hidden=false;$('#pathBadge').textContent=`${path.length-1} pas · ${(path.length-1)*1.5} m environ`;queueMovementFrame()}
function queueMovementFrame(){const expected=moving;requestAnimationFrame(time=>{if(moving===expected)animateMove(time)})}
function animateMove(time){let move=moving;if(!move||world.active!==move.mapId)return;if(!move.time)move.time=time;let from=move.path[move.index-1],to=move.path[move.index],duration=180*Math.hypot(to.x-from.x,to.y-from.y),t=W.clamp((time-move.time)/duration,0,1);if(t===0&&!W.stepFree(map(),from,to,move.actor)){stopMovement();toast('Le trajet est désormais bloqué.');return}const previousFoot=passagePose(map(),move.actor,W);move.actor.x=from.x+(to.x-from.x)*t;move.actor.y=from.y+(to.y-from.y)*t;if(from.z!==undefined&&to.z!==undefined)move.actor.voxelZ=stepAltitude(from,to,t);if(!move.remote&&!move.portal&&(autoPortal(move.actor,previousFoot)||autoPortal(move.actor,previousFoot,{otherMap:true})))return;triggerPassage(move.actor,previousFoot);move.actor.facing=W.bearing(to.x-from.x,to.y-from.y);if(!move.remote&&viewMode!=='mj')recenterPlayer(move.actor);dirty=true;if(move.actor.light||move.actor.blocksSight){let key=Math.round(move.actor.x*2)+','+Math.round(move.actor.y*2);if(key!==move.lightCell){move.lightCell=key;lights=null;lightCache.clear()}}schedule();if(t<1){queueMovementFrame();return}move.actor.x=to.x;move.actor.y=to.y;move.last=to;move.index++;move.time=time;if(move.index<move.path.length){queueMovementFrame();return}moving=null;route=[];$('#pathBadge').hidden=true;if(move.portal){if(!transit(move.actor,move.portal,{remote:move.remote,planned:true,continuation:move.continuation})){save();renderRoster();schedule();}}else{save();renderRoster();schedule();}}
function startAim(o){if(mjFollowing()||!W.character(o))return;stopMovement();selection=o.id;lastActor=o.id;remember();aim={id:o.id,initial:o.facing};closeContext();$('#hint').textContent='ORIENTATION · Bougez la souris, cliquez pour valider · Échap pour annuler';canvas.style.cursor='crosshair';renderInspector();schedule()}
function cancelAim(){if(aim){let o=map().objects.find(t=>t.id===aim.id);if(o)o.facing=aim.initial;aim=null;dirty=true;canvas.style.cursor='default';schedule()}}
function context(e){e.preventDefault();if(creativeActive()&&heldItem()?.kind!=='inspect')return;if(document.pointerLockElement===canvas)return;if(drag?.contextStart){drag.contextRequested=true;return}if(skipBlockContext){skipBlockContext=false;return}if(mjFollowing()){const r=canvas.getBoundingClientRect();contextState={name:'Observation MJ',x:e.clientX-r.left,y:e.clientY-r.top,actions:[{label:$('#cutaway').checked?'Rétablir les obstacles':'Dégager les blocs',run:()=>{closeContext();$('#cutaway').checked=!$('#cutaway').checked;schedule()}},{label:'Quitter le suivi',run:()=>{closeContext();chooseCamera()}}]};canvasHUD?.schedule();return;}if(tool==='relief'&&viewMode==='mj'){let p=coords(e);remember();paintBlocks(p,'remove',new Set());save();return;}let r=canvas.getBoundingClientRect(),p=coords(e),ref=blockRef(p),block=resolveActivationBlock(map(),ref,W);if(viewMode!=='mj'){const t=playerInteractionAt(e.clientX-r.left,e.clientY-r.top);if(t){contextState={name:t.name,x:e.clientX-r.left,y:e.clientY-r.top,actions:[{label:t.available?t.label:t.status,run:()=>{closeContext();performPlayerInteraction(playerInteractionAt(e.clientX-r.left,e.clientY-r.top))}}]};refreshInteraction(true);canvasHUD?.schedule();return}if(block&&activationSettings(block.raw).enabled){closeContext();return}}if(block&&viewMode==='mj'&&ref.kind==='voxel'&&!scene.pick(e.clientX-r.left,e.clientY-r.top,null,true)){contextState={name:W.BLOCKS[block.material]?.name||'Bloc',x:e.clientX-r.left,y:e.clientY-r.top,actions:[{label:'☷ Propriétés du bloc',run:()=>{closeContext();inspectActivationVoxel(ref)}}]};canvasHUD?.schedule();return}let id=scene.pick(e.clientX-r.left,e.clientY-r.top),o=map().objects.find(t=>t.id===id);if(!o){closeContext();return}if(W.character(o))lastActor=o.id;selection=o.id;renderInspector();renderLayers();const actions=[];const action=(label,fn)=>actions.push({label,run:()=>{closeContext();fn()}});action('☷ Propriétés',()=>showPanel('inspectorPanel'));if(W.character(o)){action('➤ Orienter',()=>startAim(o));action('◉ Voir avec ce personnage',()=>{lastActor=o.id;setView('selected')});action('⌖ Centrer la caméra',()=>focusObject(o));if(viewMode==='mj'){const following=map().camera.mode==='third'&&map().camera.followId===o.id;action(following?'Arrêter le suivi caméra':'Suivre en 3e personne (MJ)',()=>following?chooseCamera():followMjActor(o));if(following)action($('#cutaway').checked?'Rétablir les obstacles':'Dégager les blocs devant la caméra',()=>{$('#cutaway').checked=!$('#cutaway').checked;schedule()});}if(viewMode==='mj')action(monitorConfig(map()).ids.includes(o.id)?'Retirer du suivi':'Épingler au suivi',()=>toggleMonitor(o.id))}else{if(W.isDoor(o)&&viewMode==='mj')action(o.open?'▯ Fermer la porte':'▯ Ouvrir la porte',()=>toggleDoor(o));if(o.type==='wall'&&viewMode==='mj')action('▯ Transformer en porte',()=>convertToDoor(o));if(viewMode==='mj'&&!W.isSegment(o)){action('↷ Tourner de 45°',()=>rotateObject(o,(o.facing||0)+Math.PI/4));action('↶ Tourner de −45°',()=>rotateObject(o,(o.facing||0)-Math.PI/4))}if(o.type==='portal'){if(viewMode==='mj'){action('Configurer le portail',()=>showPanel('inspectorPanel'));action('Voir la destination',()=>visitPortal(o));}if(actor())action('↗ Rejoindre ce portail',()=>beginPortalMove(actor(),o))}}if(viewMode==='mj'){action(locked(o)?'□ Déverrouiller':'▣ Verrouiller',()=>{if(groupOf(o)?.locked){toast('Le groupe est verrouillé : déverrouillez-le dans les calques.');return}change(()=>{o.locked=!o.locked})});action('＋ Dupliquer',()=>duplicate(o));action('Supprimer',()=>deleteObject(o))}contextState={name:o.name,x:e.clientX-r.left,y:e.clientY-r.top,actions};canvasHUD?.schedule();dirty=true;schedule()}
canvas.oncontextmenu=context;document.addEventListener('pointerdown',e=>{if(!canvasHUD?.containsEvent(e))closeContext()});
function coords(e){let r=canvas.getBoundingClientRect();return scene.world(e.clientX-r.left,e.clientY-r.top)}
function rotateObject(o,angle){if(viewMode!=='mj'||W.character(o)||W.isSegment(o))return;if(locked(o)){toast('Déverrouillez le décor avant de le tourner.');renderInspector();return}let next={...o,facing:W.mod(angle,W.TAU)},error=W.placementError(map(),next);if(error){toast(error);renderInspector();return}change(()=>{o.facing=next.facing})}
function rotatePlacement(delta){if(adding&&!W.character({type:adding})&&!W.isSegment({type:adding})){placementYaw=W.mod(placementYaw+delta,W.TAU);if(drawBrush?.object){let p={x:drawBrush.object.x,y:drawBrush.object.y};previewPlacement(placementObject(adding,p,'placement-preview'))}return true}if(drag?.kind==='object'&&!W.character(drag.object)&&!W.isSegment(drag.object)){drag.yaw=W.mod((drag.yaw??drag.initial.facing??0)+delta,W.TAU);drag.preview={...(drag.preview||drag.initial),facing:drag.yaw};previewPlacement(drag.preview,drag.object.id);return true}if(selected()&&!W.character(selected())&&!W.isSegment(selected())){rotateObject(selected(),(selected().facing||0)+delta);return true}return false}
function placementObject(type,p,id=uid()){let o=W.applyProp(W.newObject(type,Math.floor(p.x),Math.floor(p.y),id));if(type==='portal'){configureNewPortal(o,addingVariant==='sphere'?{sphereRadius:5}:null);o.x=p.x-o.w/2;o.y=p.y-o.d/2;if(Number.isFinite(p.z))o.baseZ=p.z;}o.level=0;if(W.character(o)&&map().blocks)o.voxelZ=W.surfaceNear(map(),o.x,o.y,p.z??W.blockHeight(map(),o.x,o.y))??0;if(W.ROOFS.includes(type))o.offsetZ=map().levelHeight||W.LEVEL_HEIGHT;if(type==='tree'){o.variant=addingVariant;o.height=addingVariant==='birch'?3.6:3.2;o.canopy=addingVariant==='willow'?1.55:addingVariant==='birch'?.9:1.1;o.name={oak:'Chêne',pine:'Sapin',birch:'Bouleau',willow:'Saule'}[addingVariant]}if(!W.character(o)&&!W.isSegment(o))o.facing=placementYaw;o.group=W.character(o)?'actors':group;if(!map().groups.some(g=>g.id===o.group))o.group=map().groups[0].id;o.color=W.character(o)||W.PROPS[type]||type==='portal'?o.color:type==='door'?'#a58b61':$('#brushColor').value;return o;}
function previewPlacement(o,sourceId=null){let error=W.placementError(map(),o);drawBrush={x:o.x,y:o.y,w:o.w||1,d:o.d||1,object:o,sourceId,valid:!error};$('#hint').textContent=error?'Placement impossible · '+error:`${o.name} · ${o.w||1} × ${o.d||1} cases · R : tourner · relâchez ou cliquez pour poser · Échap annule`;schedule();return !error}
function addAt(type,p){let o=placementObject(type,p),error=W.placementError(map(),o);if(error){toast(error);return false}change(()=>{map().objects.push(o);selection=o.id;if(W.character(o))lastActor=o.id});adding=null;drawBrush=null;syncWorkspace();showPanel('inspectorPanel');toast('Élément ajouté.');return true;}
function paintCells(p){if(tool==='relief'){paintBlocks(p,drag?.operation||$('#reliefOperation').value,drag?.painted||new Set());return}let size=Number($('#brushSize').value),radius=Math.floor(size/2),fog=new Set(map().fog);for(let x=Math.floor(p.x)-radius;x<Math.floor(p.x)-radius+size;x++)for(let y=Math.floor(p.y)-radius;y<Math.floor(p.y)-radius+size;y++){if(!W.activeCell(map(),x,y))continue;let key=W.cellKey(x,y);if(tool==='floor')map().floor[key]=$('#brushColor').value;else if(tool==='erasefloor')delete map().floor[key];else if(tool==='fog')fog.add(key);else if(tool==='reveal')fog.delete(key)}map().fog=[...fog];invalidate()}
function wallEnd(start,p,diagonal){let end={x:Math.round(p.x),y:Math.round(p.y)};if(!diagonal){if(Math.abs(end.x-start.x)>=Math.abs(end.y-start.y))end.y=start.y;else end.x=start.x}return end}
function wallObject(start,end,destinationGroup=group){
 let o=W.newObject('wall',start.x,start.y,uid());o.level=0;o.x2=end.x;o.y2=end.y;
 o.height=W.clamp(Number($('#wallHeight').value)||2.6,.3,6);o.group=destinationGroup;o.color=$('#brushColor').value;return o;
}
function addWall(start,end){
 let o=wallObject(start,end,map().groups.some(g=>g.id===group)?group:'architecture');
 if(Math.hypot(o.x2-o.x,o.y2-o.y)<.2||W.placementError(map(),o))return false;
 map().objects.push(o);selection=o.id;return true;
}
function buildRoom(a,b){
 const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);
 if(w<2||h<2||x<0||y<0||x+w>map().width||y+h>map().height){toast('Une pièce doit faire au moins 2 × 2 cases et rester dans la carte.');return false}
 for(let xx=x;xx<x+w;xx++)for(let yy=y;yy<y+h;yy++)if(!W.activeCell(map(),xx,yy)){toast('Activez les chunks de la pièce avant de construire.');return false}
 const gid=uid(),door=x+Math.floor(w/2),walls=[];
 for(let xx=x;xx<x+w;xx++){walls.push(wallObject({x:xx,y},{x:xx+1,y},gid));if(xx!==door)walls.push(wallObject({x:xx,y:y+h},{x:xx+1,y:y+h},gid))}
 for(let yy=y;yy<y+h;yy++){walls.push(wallObject({x,y:yy},{x,y:yy+1},gid),wallObject({x:x+w,y:yy},{x:x+w,y:yy+1},gid))}
 const error=walls.map(o=>W.placementError(map(),o)).find(Boolean);if(error){toast(error+' · Pièce non créée.');return false}
 map().groups.push({id:gid,name:'Pièce '+(map().groups.length-2),color:$('#brushColor').value,visible:true,locked:false});
 map().objects.push(...walls);selection=walls.at(-1).id;
 for(let xx=x;xx<x+w;xx++)for(let yy=y;yy<y+h;yy++)map().floor[W.cellKey(xx,yy)]=$('#brushColor').value;
 toast('Pièce créée · entrée d’une case au sud.');return true;
}
const flyKeys=new Set(),pressedActions=new Map();let flyFrame=0,flyTime=0,flyPortalNoticeAt=-Infinity,pendingFlyPortal=null;const playerMotion=createPlayerMotion();
function navigationAction(e){const id=controlAction(e,preferences.get().controls);return ACTIONS.slice(0,7).some(a=>a[0]===id)?id:null}
$('#keyboardLayout').value=preferences.get().controls.layout;
$('#keyboardLayout').onchange=()=>{clearNavigationInput();preferences.set('controls',{layout:$('#keyboardLayout').value});settingsMenu?.draw();canvas.focus({preventScroll:true})};
$('#captureCamera').onclick=()=>{canvas.focus({preventScroll:true});if(canvas.requestPointerLock){try{let p=canvas.requestPointerLock();p?.catch?.(()=>toast('Capture de souris refusée : utilisez le clic droit maintenu.'))}catch{toast('Capture de souris indisponible : utilisez le clic droit maintenu.')}}else toast('Utilisez le clic droit maintenu pour regarder.')};
function lookCamera(dx,dy){queueSave(viewMode==='mj'&&map().camera.mode==='fly');let c=map().camera;const controls=preferences.get().controls,speed=.0025*controls.sensitivity;c.angle=W.mod(c.angle-dx*speed,W.TAU);let pitch=Math.asin(W.clamp(c.tilt,-1,1));c.tilt=Math.sin(W.clamp(pitch+dy*speed*(controls.invertY?-1:1),c.mode==='fly'?-Math.PI/2:c.mode!=='third'?-1.48:.08,c.mode==='fly'?Math.PI/2:c.mode!=='third'?1.48:1.28));if(c.mode==='first'&&actor()){actor().facing=headingFromCamera(c.angle);dirty=true}schedule()}
document.addEventListener('mousemove',e=>{if(rift.busy())return;if(document.pointerLockElement===canvas&&['fly','third','first'].includes(map().camera.mode)){lookCamera(e.movementX,e.movementY);if(creativeActive())creativeAimDirty=true}});
document.addEventListener('pointerlockchange',()=>{let locked=document.pointerLockElement===canvas;if(!locked&&rift.active&&!(rift.persistent&&rift.opened()))cancelRift();$('#cameraReticle').hidden=!locked;$('#captureCamera').textContent=locked?'Échap : libérer la souris':'Contrôler la caméra';heldArrows.clear();flyKeys.clear();pressedActions.clear();setPendingFlyPortal(null);stopCreativeStroke();if(creativeReady){creativeAimDirty=locked;renderCreative();schedule()}});
function recenterPlayer(o=actor()){if(!o)return;if(map().camera.mode==='first')return;if(map().camera.mode==='third'){map().camera.scout={x:0,y:0,z:0};return}let c=map().camera,p=W.center(o),distance=10,pitch=Math.asin(W.clamp(c.tilt,.35,.85));c.tilt=Math.sin(pitch);c.fly={x:p.x+(Math.cos(c.angle)+Math.sin(c.angle))/Math.SQRT2*Math.cos(pitch)*distance,y:W.elevation(o,map())+1+Math.sin(pitch)*distance,z:p.y+(Math.cos(c.angle)-Math.sin(c.angle))/Math.SQRT2*Math.cos(pitch)*distance};c.anchor={...c.fly};}
function limitPlayerCamera(previous=null){let c=map().camera;if(viewMode==='mj'){const m=map();if(W.isInfiniteMap(m)&&c.fly){c.fly.x=W.clamp(c.fly.x,.5,m.width-.5);c.fly.z=W.clamp(c.fly.z,.5,m.height-.5);}if(previous&&c.mode==='fly'&&c.fly&&scene.clipFlyMovement)Object.assign(c.fly,scene.clipFlyMovement(m,previous,c.fly));return;}if(c.mode==='third'){let p=c.scout;if(p){let n=Math.hypot(p.x,p.z);if(n>6){p.x*=6/n;p.z*=6/n}p.y=W.clamp(p.y,-1,3)}return}if(!c.anchor)recenterPlayer();if(!c.fly||!c.anchor)return;let dx=c.fly.x-c.anchor.x,dz=c.fly.z-c.anchor.z,len=Math.hypot(dx,dz),max=6;if(len>max){c.fly.x=c.anchor.x+dx/len*max;c.fly.z=c.anchor.z+dz/len*max}c.fly.y=W.clamp(c.fly.y,c.anchor.y-3,c.anchor.y+5)}
function mjFollowing(){return viewMode==='mj'&&map().camera.mode==='third';}
function followMjActor(o){
 if(viewMode!=='mj'||!W.character(o)||!map().objects.includes(o))return;
 if(moving){toast('Un déplacement MJ est en cours. Terminez-le avant de démarrer le suivi.');return;}
 cancelAim();endDrag(true);stopMovement(true);clearNavigationInput();closeContext();inventoryOpen=false;selection=o.id;if(document.pointerLockElement===canvas)document.exitPointerLock?.();
 const c=map().camera;c.mode='third';c.followId=o.id;c.distance=7;c.tilt=.78;c.roll=0;c.scout={x:0,y:0,z:0};delete c.firstEye;lastActor=o.id;$('#cutaway').checked=true;$('#hint').textContent='Suivi MJ · observation seule · clic droit pour orbiter · Échap pour quitter';renderCreative();renderInspector();syncWorkspace();canvasHUD?.schedule();schedule();queueSave();
}
function chooseCamera(){cancelRift(true);if(viewMode!=='mj'){map().camera.mode=playerCameraMode(map(),viewMode);$('#cameraMode').value=map().camera.mode;map().camera.followId=actor()?.id;map().camera.distance||=5;map().camera.scout={x:0,y:0,z:0};schedule();save();return}if(document.pointerLockElement===canvas)document.exitPointerLock?.();if(!mjFollowing())stopMovement();clearNavigationInput();map().camera.mode='fly';map().camera.followId=null;map().camera.tilt=.6;map().camera.roll=0;recenterPlayer();if(creativeReady)renderCreative();$('#cameraMode').value='fly';$('#hint').textContent='Clic : déplacer le personnage · Clic droit maintenu : regarder · Maj + clic molette : décaler · Déplacement du personnage : recentrer.';canvas.focus({preventScroll:true});renderInspector();syncWorkspace();canvasHUD?.schedule();schedule();save()}
$('#cameraMode').onchange=e=>chooseCamera(e.target.value);
function applyFlyPortalCamera(c,arrival){
 c.mode='fly';c.followId=null;c.fly={...arrival.position};c.anchor={...c.fly};c.angle=arrival.angle;c.tilt=arrival.tilt;c.roll=arrival.roll||0;portalCameraLeveler.reset();delete c.firstEye;
}
function setPendingFlyPortal(wait){
 const changed=!!pendingFlyPortal!==!!wait;pendingFlyPortal=wait;
 if(!changed)return;
 const overlay=$('#portalPreparation');
 if(overlay){overlay.classList.toggle('active',!!wait);overlay.setAttribute('aria-hidden',String(!wait));}
}
function closeArrivalShield(){clearRiftShield();if(shieldExpiryTimer!==null){clearTimeout(shieldExpiryTimer);shieldExpiryTimer=null;}}
function activateArrivalShield(target,position,portal){
 if(!portal?.portalConfig?.riftShield)return;
 const shield=openRiftShield(target,target.editLevel||0,{x:position.x,y:position.z,z:position.y},portal.portalConfig);
 if(!shield)return;
 if(shieldExpiryTimer!==null)clearTimeout(shieldExpiryTimer);
 shieldExpiryTimer=setTimeout(()=>{shieldExpiryTimer=null;schedule();},Math.max(1,shield.until-Date.now()+1));
 toast('Sphère de protection ouverte.');schedule();
}
function tryFlyPortal(previous,p,c,time,diagnostic=null){
 if(viewMode!=='mj'||c.mode!=='fly'||!previous)return false;
 const source=map(),exit=flyPortalCrossing(world,source,previous,p,c.angle,W,{tilt:c.tilt,roll:c.roll});
 if(!exit){setPendingFlyPortal(null);return false;}
 const wait=portalHandoffWait(pendingFlyPortal,source,exit,time,{warming:scene.portalDestinationWarming?.(exit.target)===true});
 const hold=()=>{Object.assign(p,portalWaitingPosition(previous,exit.hit));setPendingFlyPortal(wait);schedule();
  return 'waiting';
 };
 // The movement segment belongs to TWO charts. Collision behind the
 // source opening must not consume the destination-side remainder.
 if(!portalCameraPathClear(source,previous,exit.hit)){Object.assign(p,previous);setPendingFlyPortal(null);if(exit.spherical&&time-flyPortalNoticeAt>1200){flyPortalNoticeAt=time;toast('Sphère : obstacle avant la membrane de départ.');}if(diagnostic)diagnostic.blocked='source';return 'blocked';}
 const position=clipPortalCameraPath(exit.target,exit.entry,exit.position);
 if(!position){
  if(diagnostic)diagnostic.blocked='destination';
  Object.assign(p,previous);setPendingFlyPortal(null);
  if(time-flyPortalNoticeAt>1200){flyPortalNoticeAt=time;toast(exit.spherical?'Sphère : le point correspondant à destination est dans un obstacle ou hors carte.':'Sortie du portail bloquée.');}
  return 'blocked';
 }
 if(diagnostic&&exit.spherical)diagnostic.spherical=true;
 const arrival={...exit,position},teleportOnly=!normalizePortalConfig(exit.portal.portalConfig).liveView;
 if(!teleportOnly&&exit.target!==source&&!scene.canPromotePortalDestination?.(exit.target,position,portalTerrainEpoch(exit.target))&&!wait.expired)return hold();
 stopCreativeStroke();closeContext();drawBrush=null;creativeAimDirty=true;
 if(exit.target!==source){
  const switched=switchMap(exit.target.id,arrival,{allowCold:teleportOnly||wait.expired,forceCold:teleportOnly,diagnostic});
  if(!switched)return hold();
  activateArrivalShield(exit.target,position,exit.portal);
  if(exit.portal.portalConfig?.riftUntil){riftWarp.start();schedule();}
  setPendingFlyPortal(null);
  if(flyKeys.size&&!flyFrame)flyFrame=requestAnimationFrame(flyTick);
  return 'switched';
 }
 setPendingFlyPortal(null);if(!teleportOnly){const warm=scene.promotePortalDestination?.(source,position,terrainEpoch);if(diagnostic)diagnostic.handoff=warm?'warm-local':'local';}else if(diagnostic)diagnostic.handoff='cold-local';
 if(teleportOnly)worldLoading.begin(source,true,true);
 Object.assign(p,position);activateArrivalShield(source,position,exit.portal);c.anchor={...p};c.angle=arrival.angle;c.tilt=arrival.tilt;c.roll=arrival.roll;portalCameraLeveler.reset();if(exit.portal.portalConfig?.riftUntil)riftWarp.start();queueSave(true);schedule();return 'crossed';
}
function flyTick(time){flyFrame=0;if(rift.busy()){flyTime=0;return;}if(document.hidden||editingTarget(document.activeElement)||$('dialog[open]')){clearNavigationInput();return}if(!['fly','third','first'].includes(map().camera.mode)||(!flyKeys.size&&map().camera.mode!=='first')){flyTime=0;return}let dt=flyTime?Math.min(.05,(time-flyTime)/1000):.016;flyTime=time;let c=map().camera;if(c.mode==='first'){const o=actor();if(portalFalls.has(o)){flyTime=0;if(flyKeys.size)flyFrame=requestAnimationFrame(flyTick);return;}const forward=Number(flyKeys.has('forward'))-Number(flyKeys.has('back')),side=Number(flyKeys.has('right'))-Number(flyKeys.has('left'));const previousEye=c.firstEye,previousFoot=o?passagePose(map(),o,W):null,previousRift=o?.riftTransit;if(walkPlayer(map(),o,c.angle,forward,side,dt,3.5,playerMotion,{jump:flyKeys.has('up'),crouch:flyKeys.has('down'),sprint:flyKeys.has('boost'),publicOnly:viewMode!=='mj'})){if(playerMotion.portalCooldown===.75){if(Number.isFinite(playerMotion.portalRotation)){c.angle=W.mod(c.angle+playerMotion.portalRotation,W.TAU);playerMotion.portalRotation=0;}if(o?.riftTransit!==previousRift&&o?.riftTransit)riftWarp.start();dirty=true;lights=null;visibilityKey='';lightCache.clear();toast('Portail traversé.');}else{if(!playerMotion.portalCooldown&&autoPortal(o,previousFoot,{otherMap:true})){playerMotion.portalCooldown=.75;playerMotion.vy=0;playerMotion.grounded=false;return;}triggerPassage(o,previousFoot);}dirty=true;if(o.light){const key=W.cellKey(W.center(o).x,W.center(o).y)+':'+Math.round(W.elevation(o,map())*2);if(playerMotion.lightCell!==key){playerMotion.lightCell=key;lights=null;lightCache.clear()}}queueSave();schedule()}if(o){c.firstEye=W.eyeHeight(o)*(playerMotion.crouched?.68:1);if(previousEye!==c.firstEye)schedule()}if(o&&!o.locked&&(flyKeys.size||!playerMotion.grounded))flyFrame=requestAnimationFrame(flyTick);else flyTime=0;return}let p=c.mode==='third'?(c.scout??={x:0,y:0,z:0}):c.fly;if(!p)return;const previous=c.mode==='fly'?{...p}:null;let a=c.angle,fx=-(Math.cos(a)+Math.sin(a))/Math.SQRT2,fz=-(Math.cos(a)-Math.sin(a))/Math.SQRT2,forward=(flyKeys.has('forward')?1:0)-(flyKeys.has('back')?1:0),side=(flyKeys.has('right')?1:0)-(flyKeys.has('left')?1:0),up=(flyKeys.has('up')?1:0)-(flyKeys.has('down')?1:0),speed=dt*(flyKeys.has('boost')?24:8)/Math.max(1,Math.hypot(forward,side,up));p.x+=speed*(fx*forward-fz*side);p.z+=speed*(fz*forward+fx*side);p.y=W.clamp(p.y+speed*up,W.minFlyHeight(map()),W.maxFlyHeight(map()));const riftPass=previous&&rift.tryMove(map(),previous,p,time,c);if(riftPass){if(riftPass.seamless&&riftPass.camera){finishRift(riftPass);return;}Object.assign(p,riftPass.position);c.anchor={...p};if(riftPass.crossing){portalCameraLeveler.reset();flyTime=0;}queueSave(true);schedule();if(flyKeys.size&&!rift.busy())flyFrame=requestAnimationFrame(flyTick);return;}const passage=tryFlyPortal(previous,p,c,time);if(passage==='switched')return;if(!passage)limitPlayerCamera(previous);if(creativeActive())creativeAimDirty=true;queueSave(viewMode==='mj'&&c.mode==='fly');schedule();flyFrame=requestAnimationFrame(flyTick)}
canvas.onpointerdown=e=>{
 if(rift.busy()||rift.opened()&&!(rift.persistent&&!rift.contains(map(),map().camera.fly))){e.preventDefault();if(e.button===2)cancelRift();else if(e.button===0&&!rift.busy()&&rift.opened()&&rift.spherical&&rift.outgoing&&heldItem()?.kind==='throw'&&!throwConfig(heldItem()).portalTransfer)launchThrownEffect(e,heldItem());return;}
 if(mjFollowing()){e.preventDefault();if(e.button===2||e.button===1){canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);skipBlockContext=false;drag={kind:'camera',x:e.clientX,y:e.clientY,contextStart:{x:e.clientX,y:e.clientY},moved:false};}return;}
 if(e.button===0&&document.pointerLockElement!==canvas&&viewMode==='mj'&&mode==='build'&&!inventoryOpen){
  const o=selected(),r=canvas.getBoundingClientRect(),hit=scene.portalRotationHit?.(e.clientX-r.left,e.clientY-r.top);
  if(o?.type==='portal'&&!locked(o)&&hit?.id===o.id){
   e.preventDefault();stopCreativeStroke();closeContext();cancelAim();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
   const axis=hit.axis||'yaw',initial=axis==='pitch'?portalPitch(o.portalConfig?.pitch):o.facing||0;
   drag={kind:'portalYaw',axis,object:o,map:map(),initial,last:hit.angle,angle:initial};canvas.style.cursor='grabbing';return;
  }
 }
 if(pingArmed&&e.button===0){pingArmed=false;$('#playPingButton').classList.remove('active');const p=coords(e);if(validPoint(p)&&W.activeCell(map(),p.x,p.y)){const point={x:p.x,y:p.y,z:p.z};if(!livePlay?.ping(point))toast('Ouvrez d’abord la session Joueurs.');}schedule();return;}
 if(map().camera.mode==='first'&&e.button===0){canvas.focus({preventScroll:true});if(document.pointerLockElement!==canvas)$('#captureCamera').click();return}
 if(creativeActive()&&creativePointerDown(e))return;
 if(document.pointerLockElement===canvas)return;

 if(e.button===2&&tool==='relief'&&viewMode==='mj'){canvas.setPointerCapture(e.pointerId);remember();drag={kind:'paint',painted:new Set(),operation:'remove'};skipBlockContext=true;paintCells(coords(e));return}
 if(e.button===2&&['fly','third','first'].includes(map().camera.mode)){canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);skipBlockContext=false;drag={kind:'camera',x:e.clientX,y:e.clientY,contextStart:{x:e.clientX,y:e.clientY},moved:false};return}
 if(e.button===2)return;if(e.button!==0&&e.button!==1)return;closeContext();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
 if(e.button===1){stopCreativeStroke();drag={kind:e.shiftKey?'pan':'camera',x:e.clientX,y:e.clientY,angle:map().camera.angle,tilt:map().camera.tilt,panX:map().camera.panX,panY:map().camera.panY};canvas.style.cursor='grabbing';return}
 if(aim){aim=null;canvas.style.cursor='default';save();renderInspector();$('#hint').textContent='Orientation enregistrée · Clic droit → Orienter pour la modifier.';return}
 let r=canvas.getBoundingClientRect();if(viewMode==='mj'&&mode==='build'&&tool==='select'&&e.button===0){const portal=scene.pickPortalEditor(e.clientX-r.left,e.clientY-r.top);if(portal&&!e.altKey){selectObject(portal);showPanel('inspectorPanel');return}if(e.altKey&&inspectPortalTarget(scene.portalAimAt(e.clientX-r.left,e.clientY-r.top)))return;}if(viewMode!=='mj'&&mode==='play'&&map().camera.mode==='third'&&tool==='select'&&actor()){const portalId=scene.pickPortalPassage?.(e.clientX-r.left,e.clientY-r.top);if(portalId){const portal=map().objects.find(o=>o.id===portalId);if(portal)beginPortalMove(actor(),portal,{aim:scene.portalAimAt(e.clientX-r.left,e.clientY-r.top,96,{remoteOnly:true,movementOnly:true})});return;}}if(viewMode!=='mj'&&mode==='play'&&performPlayerInteraction(playerInteractionAt(e.clientX-r.left,e.clientY-r.top)))return;let p=coords(e),id=scene.pick(e.clientX-r.left,e.clientY-r.top),o=map().objects.find(t=>t.id===id);
 if(tool==='extend'){let region=W.extensionRegions(map(),extensionStep()).find(r=>p.x>=r.x&&p.x<r.x+r.w&&p.y>=r.y&&p.y<r.y+r.h);if(region)extendScene(region.direction);return}if(tool==='zone'){selectZonePoint(p);return}if(tool==='paste'){pasteBlocks(p);return}if(tool==='surface'){placeSurface(p);return}if(tool==='cast'){castAt(p);return}if(tool==='relief'&&(e.altKey||$('#reliefOperation').value==='sample')){sampleBlock(p);return}if(adding){addAt(adding,p);return}
 if(['relief','floor','erasefloor','fog','reveal'].includes(tool)){remember();drag={kind:'paint',painted:new Set(),operation:tool==='relief'?$('#reliefOperation').value:null};paintCells(p);return}
 if(tool==='wall'||tool==='room'){let start={x:Math.round(p.x),y:Math.round(p.y)};if(start.x<0||start.y<0||start.x>map().width||start.y>map().height)return;drag={kind:tool,start,end:start};drawBrush=tool==='wall'?{type:'wall',...start,x2:start.x,y2:start.y,height:Number($('#wallHeight').value)||1.6}:{...start,w:1,d:1};return}
 if(tool==='measure'){drag={kind:'measure',start:p};route=[{x:p.x-.5,y:p.y-.5}];return}
 if(mode==='play'&&actor()&&o&&!W.character(o)&&!['door','build_door','portal','stairs'].includes(o.type))o=null;if(o){if(W.isDoor(o)&&mode==='play'){if(viewMode==='mj')toggleDoor(o);return}if(o.type==='portal'&&mode==='play'&&actor()){beginPortalMove(actor(),o);return}selectObject(o.id);if(mode==='build'&&viewMode==='mj'&&!locked(o)){drag={kind:'object',object:o,start:p,initial:structuredClone(o),preview:null}}return}
 if(mode==='play'&&selected()&&W.character(selected())){let destination=movementTarget(map(),selected(),p);if(!destination){toast('Choisissez une surface accessible.');return}if(viewMode!=='mj'&&!vision.has(W.cellKey(destination.x,destination.y))){toast('Cette destination n’est pas visible.');return}beginMove(selected(),destination);return}
 selectObject(null);
};
canvas.onpointermove=e=>{
 if(drag?.kind==='portalYaw'){
  const r=canvas.getBoundingClientRect(),angle=scene.portalRotationAngle?.(e.clientX-r.left,e.clientY-r.top,drag.last,drag.axis);
  if(Number.isFinite(angle)){drag.angle+=rotationDelta(drag.last,angle);drag.last=angle;if(drag.axis==='pitch'){drag.angle=portalPitch(drag.angle);drag.object.portalConfig.pitch=portalPitch(e.shiftKey?Math.round(drag.angle/(Math.PI/12))*Math.PI/12:drag.angle);}else drag.object.facing=snapPortalAngle(drag.angle,e.shiftKey);dirty=true;schedule();}
  return;
 }
 if(viewMode!=='mj'&&!drag&&map().camera.mode==='third'&&document.pointerLockElement!==canvas){const rect=canvas.getBoundingClientRect();interactionPointer={x:e.clientX-rect.left,y:e.clientY-rect.top};refreshInteraction()}
 if(creativeActive()&&!drag){if(document.pointerLockElement===canvas){creativeAimDirty=true;schedule()}else creativePreview(e);return}
 if(document.pointerLockElement===canvas)return;
 if(drag?.kind==='camera'&&['fly','third','first'].includes(map().camera.mode)){if(drag.contextStart&&!drag.moved){if(Math.hypot(e.clientX-drag.contextStart.x,e.clientY-drag.contextStart.y)<4)return;drag.moved=true;skipBlockContext=true;closeContext()}lookCamera(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;return}
 if(mjFollowing())return;
 if(drag?.kind==='camera'){map().camera.angle=W.mod(drag.angle-(e.clientX-drag.x)*.008*preferences.get().controls.sensitivity,W.TAU);map().camera.tilt=Math.sin(W.clamp(Math.asin(W.clamp(drag.tilt,-.995,.995))+(e.clientY-drag.y)*.004*preferences.get().controls.sensitivity*(preferences.get().controls.invertY?-1:1),map().camera.mode==='fly'?-1.48:.08,map().camera.mode==='fly'?1.48:1.28));schedule();return}
 if(drag?.kind==='pan'&&map().camera.mode==='third'){let c=map().camera,p=c.scout??={x:0,y:0,z:0},dx=e.clientX-drag.x,dy=e.clientY-drag.y,a=c.angle;p.x+=(-dx*(Math.cos(a)-Math.sin(a))+dy*(Math.cos(a)+Math.sin(a)))*.025;p.z+=(dx*(Math.cos(a)+Math.sin(a))+dy*(Math.cos(a)-Math.sin(a)))*.025;drag.x=e.clientX;drag.y=e.clientY;limitPlayerCamera();queueSave();schedule();return}
 if(drag?.kind==='pan'&&map().camera.mode==='fly'){let c=map().camera,previous={...c.fly},dx=e.clientX-drag.x,dy=e.clientY-drag.y,a=c.angle;c.fly.x+=(-dx*(Math.cos(a)-Math.sin(a))+dy*(Math.cos(a)+Math.sin(a)))*.025;c.fly.z+=(dx*(Math.cos(a)+Math.sin(a))+dy*(Math.cos(a)-Math.sin(a)))*.025;drag.x=e.clientX;drag.y=e.clientY;const passage=tryFlyPortal(previous,c.fly,c,performance.now());if(passage==='switched')return;if(!passage)limitPlayerCamera(previous);queueSave(viewMode==='mj');schedule();return}
 if(drag?.kind==='pan'){map().camera.panX=drag.panX+e.clientX-drag.x;map().camera.panY=drag.panY+e.clientY-drag.y;schedule();return}
 if(!drag&&viewMode!=='mj'&&mode==='play'&&tool==='select'&&map().camera.mode==='third'&&actor()&&!moving){
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,id=scene.pickPortalPassage?.(x,y);
  if(id){const m=map(),o=actor(),gate=m.objects.find(p=>p.id===id),aim=scene.portalAimAt(x,y,96,{remoteOnly:true,movementOnly:true}),p=aim?.point;
   const hitKey=p&&[p.x,p.y,p.z].every(Number.isFinite)?[Math.floor(p.x),Math.floor(p.y),Math.round(p.z*10)].join(':'):'threshold',key='portal:'+id+':'+o.id+':'+o.x+':'+o.y+':'+terrainEpoch+':'+hitKey;
   if(routeFor===key&&portalHoverId===id)return;cancelPath();clearTimeout(previewTimer);route=[];routeFor=key;portalHoverId=id;$('#pathBadge').hidden=true;schedule();
   previewTimer=setTimeout(()=>{if(routeFor!==key||moving||map()!==m||actor()!==o||!gate||portalFalls.has(o))return;const plan=portalApproachPath(world,m,o,gate,W,{publicOnly:true});route=plan.path||[];portalPreviewRoute=plan.error?null:planPortalContinuation(world,m,o,gate,aim,{publicOnly:true});$('#pathBadge').hidden=false;$('#pathBadge').textContent=plan.error||(portalPreviewRoute?'Cliquer pour traverser et poursuivre le trajet':route.length>1?`${route.length-1} pas · franchir le portail`:'Cliquer pour traverser');schedule();},80);return;
  }
  if(portalHoverId){cancelPath();clearTimeout(previewTimer);route=[];routeFor=null;$('#pathBadge').hidden=true;schedule();}
 }
 let p=coords(e);hover=p;if(!W.activeCell(map(),p.x,p.y)){drawBrush=null;cancelPath();route=[];$('#pathBadge').hidden=true;schedule();return}if(tool==='surface'){drawBrush=p.block&&p.normal?{face:true,...p.block,normal:p.normal}:null;schedule();return}if(tool==='zone'&&zoneStart){previewZoneBounds(zoneStart,voxelPoint(p));return}if(tool==='paste'&&blockClipboard){let b=voxelPoint(p);drawBrush={...b,w:Number($('#pasteRotation').value)%2?blockClipboard.d:blockClipboard.w,d:Number($('#pasteRotation').value)%2?blockClipboard.w:blockClipboard.d,h:blockClipboard.h,zone:true};schedule();return}if(tool==='relief'&&!drag){previewBlock(p);return}if(tool==='cast'&&!drag){drawBrush={fx:true,x:p.x,y:p.y,radius:Number($('#castSize').value)||1,valid:W.activeCell(map(),Math.floor(p.x),Math.floor(p.y))};schedule();return}
 if(aim){let o=map().objects.find(t=>t.id===aim.id);if(o){let c=W.center(o);o.facing=W.bearing(p.x-c.x,p.y-c.y);dirty=true;schedule()}return}
 if(drag?.kind==='paint'){paintCells(p);return}
 if(drag?.kind==='wall'){drag.end=wallEnd(drag.start,p,e.shiftKey);drawBrush={type:'wall',...drag.start,x2:drag.end.x,y2:drag.end.y,height:Number($('#wallHeight').value)||1.6};schedule();return}
 if(drag?.kind==='room'){drag.end={x:Math.round(p.x),y:Math.round(p.y)};drawBrush={x:Math.min(drag.start.x,drag.end.x),y:Math.min(drag.start.y,drag.end.y),w:Math.abs(drag.end.x-drag.start.x),d:Math.abs(drag.end.y-drag.start.y)};schedule();return}
 if(drag?.kind==='object'){let dx=Math.round(p.x-drag.start.x),dy=Math.round(p.y-drag.start.y),next={...drag.initial,x:drag.initial.x+dx,y:drag.initial.y+dy};if(W.isSegment(next)){next.x2=drag.initial.x2+dx;next.y2=drag.initial.y2+dy}next.facing=drag.yaw??next.facing;if(next.surface){if(!p.block||!p.normal){drag.preview=null;drawBrush=null;schedule();return}next.x=p.block.x;next.y=p.block.y;next.surface={block:{...p.block},normal:{...p.normal}};}if(W.character(next)&&map().blocks)next.voxelZ=W.surfaceNear(map(),next.x,next.y,p.z??0)??0;drag.preview=next;previewPlacement(next,drag.object.id);return}
 if(drag?.kind==='measure'){route=[{x:drag.start.x-.5,y:drag.start.y-.5},{x:p.x-.5,y:p.y-.5}];$('#pathBadge').hidden=false;$('#pathBadge').textContent=(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)*1.5).toFixed(1)+' m';schedule();return}
 if(adding){previewPlacement(placementObject(adding,p,'placement-preview'));return}if(['relief','floor','erasefloor','fog','reveal'].includes(tool)){let size=tool==='relief'?(Number($('#reliefSize').value)||1):adding?1:Number($('#brushSize').value);drawBrush={x:Math.floor(p.x)-Math.floor(size/2),y:Math.floor(p.y)-Math.floor(size/2),w:size,d:size};schedule();return}
 if(mode==='play'&&tool==='select'&&W.character(selected()||{})&&!moving&&!pathPending){let cell=movementTarget(map(),selected(),p);if(!cell){cancelPath();clearTimeout(previewTimer);route=[];routeFor=null;$('#pathBadge').hidden=true;schedule();return}let key=pathKey(selection,cell);if(routeFor===key)return;cancelPath();route=[];routeFor=key;if(viewMode!=='mj'&&!vision.has(W.cellKey(cell.x,cell.y))){route=[];$('#pathBadge').hidden=true;schedule();return}clearTimeout(previewTimer);previewCell=cell;previewTimer=setTimeout(()=>{if(moving||mode!=='play'||tool!=='select'||!W.character(selected()||{})||routeFor!==key)return;requestPath(selected(),cell,path=>{if(routeFor!==key||moving)return;route=path;$('#pathBadge').hidden=!route.length;$('#pathBadge').textContent=route.length>1?`${route.length-1} pas · cliquer pour se déplacer`:'Position actuelle';schedule()})},60)}
};
function endDrag(cancel=false){if(!drag)return;let d=drag;drag=null;canvas.style.cursor='default';
 if(d.kind==='portalYaw'){
  const o=d.object,pitch=d.axis==='pitch',final=pitch?o.portalConfig.pitch:o.facing;
  if(pitch)o.portalConfig.pitch=d.initial;else o.facing=d.initial;
  if(!cancel&&map()===d.map&&map().objects.includes(o)&&!locked(o)&&Math.abs(rotationDelta(d.initial,final))>.00001){
   const next=pitch?{...o,portalConfig:{...o.portalConfig,pitch:final}}:{...o,facing:final},error=W.placementError(map(),next);if(error)toast(error);else{remember();Object.assign(o,next);invalidate();queueSave();refresh();}
  }
  dirty=true;schedule();return;
 }
 if(d.contextStart){if(cancel||d.moved)skipBlockContext=true;else{skipBlockContext=false;context({preventDefault(){},clientX:d.contextStart.x,clientY:d.contextStart.y});skipBlockContext=true}save();schedule();return}if(d.kind==='wall'&&!cancel){remember();if(!addWall(d.start,d.end))toast('Tracez un segment dans les limites de la carte.');invalidate();refresh()}if(d.kind==='room'&&!cancel){remember();buildRoom(d.start,d.end);invalidate();refresh()}if(d.kind==='object'&&!cancel&&d.preview){let error=W.placementError(map(),d.preview);if(error)toast(error);else if(d.preview.x!==d.initial.x||d.preview.y!==d.initial.y||d.preview.facing!==d.initial.facing||d.preview.voxelZ!==d.initial.voxelZ||JSON.stringify(d.preview.surface)!==JSON.stringify(d.initial.surface)){remember();Object.assign(d.object,d.preview);invalidate();refresh()}}drawBrush=null;save();schedule()}
document.addEventListener('mouseup',()=>stopCreativeStroke());
canvas.onpointerup=()=>{stopCreativeStroke();endDrag()};canvas.onpointercancel=()=>{stopCreativeStroke();endDrag(true)};canvas.onlostpointercapture=()=>{if(drag)endDrag(true)};canvas.onpointerleave=()=>{interactionPointer=null;refreshInteraction(true);if(!drag&&!aim&&!moving&&!pathPending){cancelPath();clearTimeout(previewTimer);route=[];routeFor=null;drawBrush=null;$('#pathBadge').hidden=true;schedule()}};
canvas.addEventListener('wheel',e=>{e.preventDefault();if(creativeActive()&&!e.ctrlKey){if(blockFormMenu.wheel(e))return;blockFormMenu.hide();equipSlot((C.initBuilder(world).active+(e.deltaY>0?1:8))%9);return}if(map().camera.mode==='first')return;if(map().camera.mode==='third'){map().camera.distance=W.clamp((map().camera.distance||5)*Math.exp(e.deltaY*.001),1.2,14);schedule();save();return}if(map().camera.mode==='fly'){let c=map().camera,d=e.deltaY*.008,previous=c.fly?{...c.fly}:null;if(c.fly){c.fly.x+=d*(Math.cos(c.angle)+Math.sin(c.angle))/Math.SQRT2;c.fly.z+=d*(Math.cos(c.angle)-Math.sin(c.angle))/Math.SQRT2;}limitPlayerCamera(previous);queueSave(viewMode==='mj');schedule();return}let r=canvas.getBoundingClientRect(),before=scene.world(e.clientX-r.left,e.clientY-r.top);map().camera.zoom=W.clamp(map().camera.zoom*Math.exp(-e.deltaY*.001),.45,4);paint();let after=scene.screen(before.x,before.y);map().camera.panX+=e.clientX-r.left-after.x;map().camera.panY+=e.clientY-r.top-after.y;schedule();save()},{passive:false});
$$('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
function chooseAdd(type,variant='oak'){if(creativeReady){setMode('build');assignSlot({kind:'object',type,variant,yaw:0,step:1,...(type==='portal'&&variant==='sphere'?{sphereRadius:5}:{})});$('#mapsDialog').close();return}addingVariant=variant;placementYaw=0;setMode('build');adding=type;tool='select';setBuildTab('catalog');syncWorkspace();$('#hint').textContent=`Placer : ${W.TYPES[type]} · cliquez dans la carte · Échap annule.`;$('#mapsDialog').close();}
function renderPalette(){let q=$('#paletteSearch').value.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),category=$('#paletteCategory').value,root=$('#palette'),count=0;root.replaceChildren();for(let cat of W.CATEGORIES){if(category&&category!=='all'&&category!==cat.id)continue;let entries=cat.types.flatMap(type=>type==='tree'?[['tree','oak','Chêne'],['tree','pine','Sapin'],['tree','birch','Bouleau'],['tree','willow','Saule']]:type==='portal'?[['portal','oak','Portail'],['portal','sphere','Portail sphérique']]:[[type,'oak',W.TYPES[type]]]).filter(([, ,label])=>label.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(q));if(!entries.length)continue;let section=document.createElement('section'),title=document.createElement('h3'),grid=document.createElement('div');title.textContent=cat.name+' · '+entries.length;grid.className='toolgrid';for(let [type,variant,label]of entries){let b=document.createElement('button');b.type='button';b.draggable=true;b.title='Glisser sur la carte ou cliquer pour placer';let sym=document.createElement('b'),name=document.createElement('span');sym.textContent=icon({type});name.textContent=label;if(W.ASSETS[type]?.thumbnail){let img=document.createElement('img');img.src='./assets/kenney/'+type+'.png';img.alt='';img.loading='lazy';img.className='asset-thumb';b.append(img)}else b.append(sym);b.append(name);b.onclick=()=>chooseAdd(type,variant);b.ondragstart=e=>{chooseAdd(type,variant);paletteDrag={type,variant};e.dataTransfer.setData('text/plain',label);e.dataTransfer.effectAllowed='copy';b.classList.add('dragging')};b.ondragend=()=>{b.classList.remove('dragging');paletteDrag=null;adding=null;drawBrush=null;syncWorkspace();schedule()};grid.append(b);count++}section.append(title,grid);root.append(section)}if(!count){let empty=document.createElement('p');empty.className='micro';empty.textContent='Aucun élément dans cette catégorie pour cette recherche.';root.append(empty)}$('#paletteCount').textContent=count+' éléments · glisser-déposer ou cliquer';}
for(let cat of W.CATEGORIES){let op=document.createElement('option');op.value=cat.id;op.textContent=cat.name;$('#paletteCategory').append(op)}renderPalette();$('#paletteCategory').onchange=renderPalette;
canvas.ondragover=e=>{if(!paletteDrag||viewMode!=='mj')return;e.preventDefault();e.dataTransfer.dropEffect='copy';previewPlacement(placementObject(paletteDrag.type,coords(e),'placement-preview'))};
canvas.ondragleave=()=>{if(paletteDrag){drawBrush=null;schedule()}};
canvas.ondrop=e=>{if(!paletteDrag||viewMode!=='mj')return;e.preventDefault();let type=paletteDrag.type;addAt(type,coords(e));paletteDrag=null;adding=null;drawBrush=null;syncWorkspace();schedule()};
$$('[data-add]').forEach(b=>b.onclick=()=>chooseAdd(b.dataset.add));
$('#mapAction-east').onclick=()=>extendScene('east');$('#mapAction-south').onclick=()=>extendScene('south');$('#mapAction-remove').onclick=askRemoveExtension;$('#extensionStep').onchange=schedule;
$('#confirmRemoveExtension').onclick=()=>{if(W.isInfiniteMap(map())){$('#removeExtensionDialog').close();return;}change(()=>{let m=map(),sum=m.width+m.height;W.removeExtension(m);preserveMapScale();selection=m.objects.some(o=>o.id===selection)?selection:null;});$('#removeExtensionDialog').close()};
$('#combatMode').onclick=openCombat;$('#startCombat').onclick=()=>{let ids=[...$('#combatChoices').querySelectorAll('input:checked')].map(e=>e.value);if(!ids.length){toast('Sélectionnez au moins un participant.');return}change(()=>{for(let input of $$('#combatChoices [data-initiative]')){let o=map().objects.find(o=>o.id===input.dataset.initiative),n=Number(input.value);if(o&&Number.isFinite(n))o.init=W.clamp(n,-100,1000)}let wasActive=map().combat?.active,current=combatants()[world.turn]?.id;map().combat={active:true,ids};let list=combatants();world.turn=wasActive?Math.max(0,list.findIndex(o=>o.id===current)):0;if(!wasActive)world.round=1;selection=list[world.turn].id;lastActor=selection;map().editLevel=W.levelOf(list[world.turn])});setMode('play');$('#combatDialog').close()};$('#stopCombat').onclick=()=>{change(()=>{if(map().combat)map().combat.active=false});$('#combatDialog').close()};$('#selectAllCombat').onclick=()=>{for(let cb of $('#combatChoices').querySelectorAll('input'))cb.checked=true};
$('#paletteSearch').oninput=renderPalette;
$('#sceneMapSelect').onchange=e=>switchMap(e.target.value);$('#createMapQuick').onclick=createMap;$('#hideRoofs').onchange=e=>change(()=>{map().hideRoofs=e.target.checked});document.addEventListener('visibilitychange',()=>{frameMeter.reset();performanceTrace.breakFrame();if(!document.hidden){ensureEffectClock();schedule()}});
$('#resetLayout').onclick=resetLayout;$('#cancelTool').onclick=()=>{endDrag(true);setTool('select')};for(let b of $$('[data-build-tab]')){b.onclick=()=>{setTool(b.dataset.buildTab==='blocks'?'relief':b.dataset.buildTab==='zones'?'zone':'select');setBuildTab(b.dataset.buildTab)};b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();let list=[...$$('[data-build-tab]')],i=list.indexOf(b),next=list[(i+(e.key==='ArrowRight'?1:list.length-1))%list.length];next.click();next.focus()}}
$('#playMode').onclick=()=>setMode('play');$('#buildMode').onclick=()=>setMode('build');$('#viewButton').onclick=()=>setView(viewMode==='mj'?'selected':'mj');$('#viewMode').onchange=e=>setView(e.target.value);$('#save').onclick=()=>{if(save())toast('Enregistrement demandé. Vérifiez le statut de sauvegarde.')};$('#undo').onclick=()=>restore(undo,redo);$('#redo').onclick=()=>restore(redo,undo);$('#layerSearch').oninput=renderLayers;$('#buildGroup').onchange=e=>{group=e.target.value;renderLayers()};$('#addGroup').onclick=()=>change(()=>{let g={id:uid(),name:'Nouveau groupe',color:$('#brushColor').value,visible:true,locked:false};map().groups.push(g);group=g.id});$('#brushSize').oninput=e=>$('#brushSizeLabel').textContent=e.target.value+' case(s)';
$('#projectBack').onclick=async()=>{if(projectLeaving)return;const b=$('#projectBack');b.disabled=true;try{flushPendingThrownImpacts();clearNavigationInput();stopMovement();saveQueue.cancel();forestSaveJournal.clear();projectLeaving=true;document.getElementById('app').inert=true;if(!loaded.canSave)throw Error('Écriture suspendue : exportez la campagne avant de quitter.');const storage=globalThis.brumesWorldStorage;if(storage)await storage.save(world);else localStorage.setItem('brumes-v4',JSON.stringify(world));location.assign('./projects.html');}catch(error){projectLeaving=false;document.getElementById('app').inert=false;toast('Retour annulé : '+error.message+' · Exportez vos modifications.');b.disabled=false;}};mountSaveIndicator(document,{onExport:()=>$('#campaignExport').click()});$('#campaignExport').onclick=async()=>{const b=$('#campaignExport');b.disabled=true;try{flushPendingThrownImpacts();await downloadCampaign(world,id=>imageStore.get(id));toast('Campagne exportée avec ses images personnelles.')}catch(error){toast('Export impossible : '+error.message)}finally{b.disabled=false;}};$('#campaignImportServer').onclick=()=>{if(confirm('Ouvrir l’import serveur ? Exportez d’abord toute modification non sauvegardée.')){const url=new URL(location.href);url.searchParams.set('importCampaign','1');location.assign(url);}};$('#mapsButton').onclick=openMaps;$('#newMap').onclick=createMap;$('#deleteMap').onclick=askRemoveMap;$('#confirmRemoveMap').onclick=confirmMapDeletion;$('#removeMapDialog').addEventListener('close',()=>{pendingMapDeletion=null});$('#editMapName').onchange=e=>{change(()=>{map().name=e.target.value.trim()||map().name});renderMaps()};$('#resizeMap').onclick=resizeMap;$('#addPortal').onclick=()=>chooseAdd('portal');$('#extendEast').onclick=()=>extendScene('east',16);$('#extendSouth').onclick=()=>extendScene('south',16);
for(let id of ['ambient','sunAngle','sunPower']){$('#'+id).onpointerdown=remember;$('#'+id).oninput=e=>{let value=Number(e.target.value);if(id==='ambient'){map().lighting.ambient=value;$('#ambientLabel').textContent=Math.round(value*100)+' %'}else if(id==='sunAngle')map().lighting.sunAngle=value*Math.PI/180;else map().lighting.sunPower=value;invalidate();queueSave()}}
for(let id of ['shadows','bounce'])$('#'+id).onchange=e=>change(()=>{map().lighting[id]=e.target.checked});for(let id of ['grid','names','chunksVisible','cutaway'])$('#'+id).onchange=schedule;function setSceneTime(hour){change(()=>{const m=map();if(m.environment?.enabled&&m.environment.syncLight){m.environment.hour=hour;const l=environmentLight(m.environment);Object.assign(m.lighting,{ambient:l.ambient,sunAngle:l.angle,sunPower:l.sun*.65})}else m.lighting.ambient=hour===12?.85:.04})}$('#day').onclick=()=>setSceneTime(12);$('#night').onclick=()=>setSceneTime(0);
$('#rotateLeft').onclick=()=>{map().camera.angle-=Math.PI/8;schedule();updateImagePreview();save()};$('#rotateRight').onclick=()=>{map().camera.angle+=Math.PI/8;schedule();updateImagePreview();save()};$('#zoomIn').onclick=()=>{if(map().camera.mode==='fly'){let c=map().camera,previous={...c.fly};c.fly.x-=(Math.cos(c.angle)+Math.sin(c.angle))*.7;c.fly.z-=(Math.cos(c.angle)-Math.sin(c.angle))*.7;limitPlayerCamera(previous);queueSave();schedule();return}if(map().camera.mode==='third'){map().camera.distance=W.clamp((map().camera.distance||5)/1.15,1.2,14);schedule();return}map().camera.zoom=W.clamp(map().camera.zoom*1.15,.45,4);schedule()};$('#zoomOut').onclick=()=>{if(map().camera.mode==='fly'){let c=map().camera,previous={...c.fly};c.fly.x+=(Math.cos(c.angle)+Math.sin(c.angle))*.7;c.fly.z+=(Math.cos(c.angle)-Math.sin(c.angle))*.7;limitPlayerCamera(previous);queueSave();schedule();return}if(map().camera.mode==='third'){map().camera.distance=W.clamp((map().camera.distance||5)*1.15,1.2,14);schedule();return}map().camera.zoom=W.clamp(map().camera.zoom/1.15,.45,4);schedule()};$('#fit').onclick=()=>{chooseCamera('tactical');Object.assign(map().camera,{panX:0,panY:0,zoom:1});schedule()};$('#focus').onclick=()=>{if(selected())focusObject(selected())};$('#helpButton').onclick=()=>$('#helpDialog').showModal();$('#combatToggle').onclick=()=>$('.encounter').classList.toggle('compact');$('#nextTurn').onclick=()=>{let list=combatants();if(!list.length)return;change(()=>{world.turn=(world.turn+1)%list.length;if(!world.turn)world.round++;selection=list[world.turn].id;lastActor=selection;map().editLevel=W.levelOf(list[world.turn])});log('À '+selected().name+' de jouer.')};
$('#notes').oninput=e=>{map().notes=e.target.value;clearTimeout(notesTimer);notesTimer=setTimeout(save,350)};$('#diceForm').onsubmit=e=>{e.preventDefault();let f=$('#diceFormula').value.replace(/\s/g,'').toLowerCase(),m=f.match(/^(\d{1,2})d(\d{1,4})([+-]\d{1,4})?$/);if(!m||+m[1]<1||+m[1]>50||+m[2]<2||+m[2]>1000){toast('Formule attendue : 1d20+3, jusqu’à 50 dés.');return}let faces=+m[2],cap=Math.floor(4294967296/faces)*faces,values=Array.from({length:+m[1]},()=>{let a=new Uint32Array(1);do{crypto.getRandomValues(a)}while(a[0]>=cap);return a[0]%faces+1}),sum=values.reduce((a,b)=>a+b,0)+Number(m[3]||0);$('#diceResult').textContent=`${sum} · [${values.join(', ')}] ${m[3]||''}`;log(`${f} → ${sum}`)};

function cyclePlayerLight(){const o=actor();if(viewMode==='mj'||!o?.light)return; o.light=nextCarriedLight(o.light);lights=null;dirty=true;queueSave();canvasHUD?.schedule();schedule()}
function keyDown(e){
 if(rift.busy()){e.preventDefault();if(e.key==='Escape')cancelRift();return;}if((rift.opened()||viewMode==='mj'&&sharedSphereRecord?.map===map())&&e.key==='Escape'){e.preventDefault();cancelRift();return;}
 if(document.body.dataset.worldLoading==='true'||settingsMenu?.open)return;
 if(e.key==='F8'&&!e.repeat&&!$('dialog[open]')){e.preventDefault();performancePanel.togglePanel();return}
 if(e.key==='F10'&&!e.repeat&&!$('dialog[open]')){e.preventDefault();settingsMenu?.show();return}
 if(mjFollowing()){if($('dialog[open]'))return;if(e.key==='Escape'){e.preventDefault();if(!e.repeat)chooseCamera();}else if(!editingTarget(e.target)&&(navigationAction(e)||controlAction(e,preferences.get().controls)||['Delete','Backspace'].includes(e.key)))e.preventDefault();return;}
 const captured=document.pointerLockElement===canvas||map().camera.mode==='first';
 // Game input owns the keyboard during mouse capture / first-person play.
 // In particular Ctrl+S must not reach the workspace save handler.
 if(!(captured&&e.ctrlKey)&&canvasHUD?.handleKey(e))return;
 if(!captured&&workspaceUI?.handleKey(e))return;
 const key=e.key.toLowerCase(),command=controlAction(e,preferences.get().controls);
 if((editingTarget(e.target)&&e.target.tagName!=='BUTTON'&&!(key==='escape'&&mode==='build'))||$('dialog[open]')){clearNavigationInput();return}
 const history=historyShortcut(e,{isMJ:viewMode==='mj',captured});
 if(history){
  e.preventDefault();clearNavigationInput();
  if(!e.repeat){if(history==='redo')restore(redo,undo);else restore(undo,redo)}
  return;
 }
 const action=navigationAction(e);
 // Modifiers must not leak into inventory, hotbar, rotate or spell actions.
 // Ctrl is still the sprint modifier in captured navigation.
 if(key!=='escape'&&(e.metaKey||e.altKey))return;
 if(key!=='escape'&&e.ctrlKey&&(!captured||!action)){if(captured)e.preventDefault();return}
 if(viewMode==='mj'&&command==='inventory'){e.preventDefault();if(!e.repeat)toggleInventory();return}
 if(creativeActive()&&(/^[1-9]$/.test(key)||/^Digit[1-9]$/.test(e.code||''))){e.preventDefault();equipSlot(Number(/^Digit/.test(e.code||'')?e.code.slice(5):key)-1);return}
 if(creativeActive()&&command==='recipe'){e.preventDefault();if(!e.repeat)openCreativeSettings();return}
 if(creativeActive()&&command==='rotate'){e.preventDefault();if(!e.repeat){heldItem().yaw=W.mod((isForm(heldItem().shape)&&heldItem().align!==false?orientForm(heldItem(),creativePoint()).angle*180/Math.PI:heldItem().yaw||0)+(e.shiftKey?-1:1)*(isForm(heldItem().shape)?90:45),360);heldItem().align=false;renderCreative();queueSave();creativePreview()}return}
 if(key==='escape'){
  stopCreativeStroke();if(inventoryOpen){toggleInventory(false);return}if(creativeActive()){clearNavigationInput();if(document.pointerLockElement===canvas)document.exitPointerLock?.();renderCreative();return}if(document.pointerLockElement!==canvas&&viewMode!=='mj'){setView('mj');return}
  clearNavigationInput();if(document.pointerLockElement===canvas)document.exitPointerLock?.();
  paletteDrag=null;cancelAim();endDrag(true);stopMovement();setTool('select');closeContext();return;
 }
 if(creativeActive()&&(inventoryOpen||document.pointerLockElement!==canvas))return;
 if(action&&['fly','third','first'].includes(map().camera.mode)){if(map().camera.mode==='first'){if(!['forward','back','left','right','up','down','boost'].includes(action))return;if(!flyKeys.size&&!e.repeat){stopMovement();remember()}}
  e.preventDefault();flyKeys.add(action);pressedActions.set(e.code||key,action);
  if(!flyFrame)flyFrame=requestAnimationFrame(flyTick);return;
 }
 if(e.repeat)return;
 if(command==='light'&&viewMode!=='mj'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();cyclePlayerLight();return}
 if(command==='interact'){e.preventDefault();if(viewMode!=='mj'){if(!performPlayerInteraction(currentPlayerInteraction()))toast('Visez une porte ou un bloc activable à portée.');return}let door=nearestDoor();if(door)toggleDoor(door);else toast('Aucune porte à portée.');return}
 if(command==='recipe'&&viewMode==='mj'){e.preventDefault();rotatePlacement((e.shiftKey?-1:1)*Math.PI/4);return}
 if(command==='select')setTool('select');
}
function keyUp(e){
 const code=e.code||e.key.toLowerCase(),action=pressedActions.get(code);pressedActions.delete(code);
 if(action&&![...pressedActions.values()].includes(action))flyKeys.delete(action);
 if(action&&!flyKeys.size){flyTime=0;setPendingFlyPortal(null);queueSave(viewMode==='mj'&&map().camera.mode==='fly')}
}
function editingTarget(target){return !!target&&(['INPUT','SELECT','TEXTAREA','BUTTON'].includes(target.tagName)||target.isContentEditable)}
function clearNavigationInput(){rift.keys.clear();stopCreativeStroke();heldArrows.clear();flyKeys.clear();pressedActions.clear();flyTime=0;setPendingFlyPortal(null);}
document.addEventListener('keydown',keyDown);document.addEventListener('keyup',keyUp);
document.addEventListener('focusin',e=>{if(editingTarget(e.target))clearNavigationInput()});
document.addEventListener('visibilitychange',()=>{worldClock.reset();if(document.hidden){cancelRift(!!sharedSphereRecord);flushPendingThrownImpacts();gameAudio.pause();scene.resetFeedback?.();clearNavigationInput();save()}});
window.addEventListener('blur',()=>{if(!(rift.persistent&&rift.opened()))cancelRift(!!sharedSphereRecord);clearNavigationInput();endDrag(true)});
window.addEventListener('resize',()=>{if(innerWidth<=1120){const open=Array.from(document.querySelectorAll('.panel:not([hidden]):not(.legacy-build-data)'));for(const p of open.slice(1))p.hidden=true}syncPanels();schedule()});window.addEventListener('pagehide',()=>{if(stress)projectLeaving=true;else flushPendingThrownImpacts();gameAudio.pause();scene.resetFeedback?.();clearNavigationInput();stopMovement();if(!stress)save()});new ResizeObserver(schedule).observe(canvas);preload();save();refresh();window.setInterval(tickWorldClock,1000);if(loaded.recovered)toast(loaded.canSave?'Sauvegarde illisible : copie de récupération conservée, monde de démonstration chargé.':'Sauvegarde illisible ou inaccessible : écriture suspendue pour préserver vos données.');else if(recoveredActors||recoveredTrees)toast([recoveredActors?recoveredActors+' personnage(s) replacé(s)':'',recoveredTrees?recoveredTrees+' arbre(s) sans appui retiré(s)':''].filter(Boolean).join(' · ')+' · Annuler disponible.');

function effectConfig(){return{kind:$('#castKind').value,color:$('#castColor').value,size:Number($('#castSize').value),widthScale:Number($('#castWidth').value),heightScale:Number($('#castHeight').value),lift:Number($('#castLift').value),speed:Number($('#castSpeed').value),density:Number($('#castDensity').value),duration:Number($('#castDuration').value),permanent:$('#castPermanent').checked}}
function castAt(point){const config=effectConfig();if(!config.permanent&&(!Number.isFinite(config.duration)||config.duration<1||config.duration>300)){toast('Durée attendue : 1 à 300 secondes.');return false}let candidate={...map(),effects:[...(map().effects||[])]},result=launchEffect(candidate,config,point,uid());if(result.error){toast(result.error);return false}change(()=>{map().effects=candidate.effects;map().effectsVisible=true});setTool('select');showPanel('effectsPanel');ensureEffectClock();toast(W.FX[config.kind].name+(config.permanent?' · persistant':' · '+config.duration+' secondes'));return true}
function ensureEffectClock(){if(effectClock||!world.maps.some(m=>m.effects?.some(e=>e.endsAt)))return;effectClock=setTimeout(()=>{effectClock=null;let removed=expireEffects(world);if(removed){save();schedule()}if(!document.hidden){renderEffectLayer();schedule()}ensureEffectClock()},250)}
function renderEffectLayer(){const root=$('#effectList');if(!root)return;$('#effectsVisible').checked=map().effectsVisible!==false;const effects=(map().effects||[]).filter(e=>!e.endsAt||e.endsAt>Date.now()),attached=map().objects.filter(o=>o.effect?.kind);const key=JSON.stringify([map().id,map().effectsVisible,effects.map(e=>[e.id,e.kind,e.visible,e.endsAt||null]),attached.map(o=>[o.id,o.name,o.effect.kind,o.effect.muted])]);if(effectListWorld===world&&effectListKey===key){for(const node of root.querySelectorAll('[data-effect-until]'))node.textContent=Math.max(0,Math.ceil((Number(node.dataset.effectUntil)-Date.now())/1000))+' s restantes · Carte active';return;}effectListWorld=world;effectListKey=key;root.replaceChildren();$('#effectCount').textContent='· '+(effects.length+attached.length);$('#stopTimedEffects').disabled=!effects.some(e=>e.endsAt);
 const row=(name,meta,visible,toggle,remove,select)=>{let item=document.createElement('div');item.className='effect-row';let text=document.createElement('div'),title=document.createElement('strong'),sub=document.createElement('small');title.textContent=name;sub.textContent=meta;text.append(title,sub);let eye=document.createElement('button');eye.textContent=visible?'◉':'○';eye.title=visible?'Masquer cet effet':'Afficher cet effet';eye.onclick=toggle;item.append(eye,text);let action=document.createElement('button');action.textContent=remove?'Arrêter':'Régler';action.onclick=remove||select;item.append(action);root.append(item);return sub;};
 for(const e of effects){const meta=row(W.FX[e.kind]?.name||e.kind,(e.endsAt?Math.max(0,Math.ceil((e.endsAt-Date.now())/1000))+' s restantes':'Persistant')+' · Carte active',e.visible!==false,()=>change(()=>{e.visible=e.visible===false}),()=>change(()=>{map().effects=map().effects.filter(t=>t.id!==e.id)}));if(e.endsAt)meta.dataset.effectUntil=String(e.endsAt);const settings=document.createElement('details');const heading=document.createElement('summary');heading.textContent='Dimensions · '+(W.FX[e.kind]?.name||e.kind);settings.append(heading);for(const [label,key,initial,min,max]of [['Taille générale','size',1,.2,12],['Largeur ×','widthScale',1,.1,8],['Hauteur ×','heightScale',1,.1,8],['Élévation (cases)','lift',0,0,32]]){const field=document.createElement('label'),input=document.createElement('input');field.textContent=label;input.type='number';input.min=min;input.max=max;input.step=.1;input.value=e[key]??initial;input.onchange=()=>{const n=Number(input.value);if(!Number.isFinite(n)||n<min||n>max){input.value=e[key]??initial;return;}change(()=>{e[key]=n});};field.append(input);settings.append(field);}root.append(settings);}
 for(const o of attached)row(W.FX[o.effect.kind]?.name||o.effect.kind,'Attaché à '+o.name,!o.effect.muted,()=>change(()=>{o.effect.muted=!o.effect.muted}),null,()=>{selectObject(o.id);showPanel('inspectorPanel');$('#inspector-tab-effects')?.click?.()});
 if(!effects.length&&!attached.length)root.innerHTML='<p class="empty">Aucun effet. Choisissez un style puis visez un point sur la carte.</p>';
}
for(const[k,v]of Object.entries(W.FX)){let op=document.createElement('option');op.value=k;op.textContent=v.name;$('#castKind').append(op)}$('#castKind').value='lightning';$('#castKind').onchange=()=>{$('#castColor').value=W.FX[$('#castKind').value].color;if(tool==='cast')syncWorkspace()};$('#castPermanent').onchange=()=>{$('#castDuration').disabled=$('#castPermanent').checked};$('#castEffect').onclick=()=>{stopMovement();setView('mj');setTool('cast');showPanel('effectsPanel');canvas.focus({preventScroll:true})};$('#effectsVisible').onchange=e=>change(()=>{map().effectsVisible=e.target.checked});$('#stopTimedEffects').onclick=()=>change(()=>{map().effects=(map().effects||[]).filter(e=>!e.endsAt)});ensureEffectClock();renderEffectLayer();



function blockTarget(p,operation=$('#reliefOperation').value){if(operation==='dig')return{x:Math.floor(p.x),y:Math.floor(p.y),z:W.groundAt(map(),p.x,p.y)};if(operation==='place')return p.adjacent||{x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor((p.z||0)*2)/2};return p.block||null}
function sampleBlock(p){if(!p.block)return;let b=p.block,kind=W.blockAt(map(),b.x,b.y,b.z);if(kind){$('#reliefMaterial').value=kind;$('#blockHeight').value=String(W.blockSize(map(),b.x,b.y,b.z));$('#reliefOperation').value='place';renderBlockPalette();toast(W.BLOCKS[kind].name+' sélectionné.')}}
function previewBlock(p){let b=blockTarget(p);if(!b){drawBrush=null;schedule();return}let material=$('#reliefMaterial').value,remove=$('#reliefOperation').value==='remove';drawBrush={...b,h:Number($('#blockHeight').value)||1,voxel:true,material,valid:!W.blockPlacementError(map(),b.x,b.y,b.z,remove?null:material,Number($('#blockHeight').value)||1)&&($('#reliefOperation').value!=='place'||!W.blockAt(map(),b.x,b.y,b.z))};schedule()}
function paintBlocks(p,operation,visited){
 if(operation==='dig'){
  let x=Math.floor(p.x),y=Math.floor(p.y),key=x+','+y;if(visited.has(key))return;visited.add(key);
  if(W.digGround(map(),x,y,Number($('#blockHeight').value)||1)){settleBlockActors();invalidate()}previewBlock(p);return;
 }
 const target=blockTarget(p,operation);if(!target)return;
 const material=$('#reliefMaterial').value||'grass',size=Number($('#reliefSize').value)||1,radius=Math.floor(size/2),height=Number($('#blockHeight').value)||1,normal=p.normal||{x:0,y:0,z:1};let changed=false;
 for(let u=-radius;u<=radius;u++)for(let v=-radius;v<=radius;v++){
  let x=target.x+(normal.x?0:u),y=target.y+(normal.x?u:normal.y?0:v),z=target.z+(normal.z?0:v*height);
  const base=W.blockBase(map(),x,y,z);if(operation!=='place'&&base!==null)z=base;
  const key=x+','+y+','+z;if(visited.has(key))continue;visited.add(key);
  const old=W.blockAt(map(),x,y,z);if(operation==='place'&&old||operation!=='place'&&!old)continue;
  const next=operation==='remove'?null:material,blockHeight=operation==='replace'?W.blockSize(map(),x,y,z):height,error=W.blockPlacementError(map(),x,y,z,next,blockHeight);
  if(error){if(size===1)toast(error);continue}
  changed=W.setBlock(map(),x,y,z,next,blockHeight)||changed;
 }
 if(changed){settleBlockActors();invalidate()}previewBlock(p);
}
function decorateBlockSwatch(swatch,kind){const block=W.BLOCKS[kind]||W.BLOCKS.grass,surface=surfaceDefinition(kind,'top');swatch.style.setProperty('--block-color',block.top);swatch.style.setProperty('--block-top',block.top);swatch.style.setProperty('--block-side',block.side);swatch.style.setProperty('--block-texture',kind==='glass'?'linear-gradient(135deg,rgba(190,225,238,.85),rgba(93,155,180,.14) 44%,rgba(190,225,238,.55))':kind==='ice'?'linear-gradient(135deg,#e1f4fc,#8bb4c9 60%,#b8dce8)':'url("./assets/materials/'+surface.asset+'.jpg")');swatch.setAttribute('aria-hidden','true')}
function renderBlockPalette(){let root=$('#blockPalette');root.replaceChildren();let category=$('#blockCategory').value||'all',q=($('#blockSearch').value||'').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),current=$('#reliefMaterial').value;for(let[k,b]of Object.entries(W.BLOCKS)){if(category!=='all'&&category!==b.category||!b.name.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(q))continue;let button=document.createElement('button');button.className='block-choice'+(k===current?' active':'');button.title=b.name;button.setAttribute('aria-pressed',String(k===current));let swatch=document.createElement('span');swatch.className='block-swatch';decorateBlockSwatch(swatch,k);let label=document.createElement('span');label.textContent=b.name;button.append(swatch,label);button.onclick=()=>{$('#reliefMaterial').value=k;renderBlockPalette()};root.append(button)}if(!root.children.length){let p=document.createElement('p');p.textContent='Aucun bloc trouvé.';root.append(p)}}
for(let[k,label]of Object.entries(W.BLOCK_CATEGORIES)){let option=document.createElement('option');option.value=k;option.textContent=label;$('#blockCategory').append(option);let group=document.createElement('optgroup');group.label=label;for(let[id,b]of Object.entries(W.BLOCKS))if(b.category===k){let op=document.createElement('option');op.value=id;op.textContent=b.name;group.append(op)}$('#reliefMaterial').append(group)}$('#reliefMaterial').value='grass';$('#blockCategory').onchange=renderBlockPalette;$('#blockSearch').oninput=renderBlockPalette;$('#reliefMaterial').onchange=renderBlockPalette;$('#blockSlice').onchange=()=>{$('#blockSlice').value=W.clamp(Math.round(Number($('#blockSlice').value)*2)/2,W.minBlockHeight(map()),W.maxBlockHeight(map()));drawBrush=null;schedule()};renderBlockPalette();

function voxelPoint(p){return p.block||{x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor((p.z||0)*2)/2}}
function currentZone(){if(!zoneStart||!zoneEnd)throw Error('Sélectionnez les deux coins de la zone.');let box=BT.zoneBounds(zoneStart,zoneEnd),a=Number($('#zoneMin').value),b=Number($('#zoneMax').value);if(!Number.isInteger(a*2)||!Number.isInteger(b*2)||a<W.minBlockHeight(map())||b<a||b>W.maxBlockHeight(map())-.5)throw Error('Altitudes par pas de 0,5 dans les limites de la carte ; minimum avant maximum.');return{...box,z:a,h:b-a+(Number($('#blockHeight').value)||1)}}
function previewZoneBounds(a,b){drawBrush={...BT.zoneBounds(a,b),zone:true};schedule()}
function selectZonePoint(p){let b=voxelPoint(p);if(!W.activeCell(map(),b.x,b.y)){toast('Choisissez un point dans la carte.');return}if(!zoneStart||zoneEnd){zoneStart=b;zoneEnd=null;$('#zoneInfo').textContent='Premier coin posé. Cliquez le second.'}else{zoneEnd=b;let box=BT.zoneBounds(zoneStart,zoneEnd);$('#zoneMin').value=box.z;$('#zoneMax').value=box.z+box.h-1;$('#zoneInfo').textContent=box.w+' × '+box.d+' × '+box.h+' cubes';previewZoneBounds(zoneStart,zoneEnd)} }
function patternRows(){return [...$('#patternRows').children].map(row=>({material:row.querySelector('select').value,weight:Number(row.querySelector('input').value)}))}
function addPatternRow(material='air',weight=0){let row=document.createElement('div');row.className='row pattern-row';let select=document.createElement('select'),air=document.createElement('option');air.value='air';air.textContent='Air · retirer';select.append(air);for(let[k,b]of Object.entries(W.BLOCKS)){let op=document.createElement('option');op.value=k;op.textContent=b.name;select.append(op)}select.value=material;select.setAttribute('aria-label','Matériau du motif');let input=document.createElement('input');input.type='number';input.min=0;input.max=100;input.value=weight;input.setAttribute('aria-label','Pourcentage');let button=document.createElement('button');button.textContent='×';button.title='Retirer ce matériau';button.onclick=()=>row.remove();row.append(select,input,button);$('#patternRows').append(row)}
function zonePlan(){return BT.planZone(map(),currentZone(),{shape:$('#zoneShape').value,operation:$('#zoneOperation').value,mask:$('#zoneMask').value,material:$('#reliefMaterial').value,pattern:$('#patternEnabled').checked?patternRows():null,seed:Number($('#patternSeed').value)||1,height:Number($('#blockHeight').value)||1})}
function commitBlockPlan(plan){let allowed=plan.filter(p=>!W.blockPlacementError(map(),p.x,p.y,p.z,p.material,p.height));if(!allowed.length){toast('Aucun changement applicable.');return 0}let changed=0;change(()=>{changed=BT.applyBlockPlan(map(),allowed);settleBlockActors()});return changed}
function settleBlockActors(checkTrees=true){for(let o of map().objects.filter(W.character)){if(o.portalFalling&&W.actorSpaceFree(map(),o.x,o.y,o))continue;let z=W.surfaceNear(map(),o.x,o.y,o.voxelZ??0);if(z!==undefined)o.voxelZ=z}if(checkTrees){const fallen=removeUnsupportedTrees(map(),W);if(fallen.includes(selection))selection=null}}
function pasteBlocks(p){let at=p.adjacent||voxelPoint(p),plan=BT.pastePlan(blockClipboard,at,Number($('#pasteRotation').value),$('#pasteAir').checked);let n=commitBlockPlan(plan);toast(n+' cubes collés.');setTool('select')}
function placeSurface(p){if(!p.block||!p.normal){toast('Visez une face de bloc.');return}let o=W.newObject('image',p.block.x,p.block.y,uid());Object.assign(o,{name:'Cadre · image à importer',w:.85,d:.85,height:.85,color:'#8c6842',blocking:false,blocksSight:false,surface:{block:{...p.block},normal:{...p.normal}},group:map().groups.find(g=>g.id==='decor')?.id||map().groups[0].id});change(()=>{map().objects.push(o);selection=o.id});if(!creativeActive())setTool('select');showPanel('inspectorPanel');$('#inspector-tab-appearance')?.click();toast('Cadre posé. Importez son image dans Apparence.')}
function syncBlockLighting(){let v=map().blockLighting||{};for(let[id,key,fallback]of [['blockLightPower','power',1],['blockLightRadius','radius',5],['blockGlow','glow',1.2],['blockShadowSoftness','softness',2],['blockShadowQuality','quality',2],['blockCutOpacity','cutOpacity',.12],['blockCutRadius','cutRadius',1.8]])$('#'+id).value=v[key]??fallback;$('#blockLightEnabled').checked=v.enabled!==false;}
for(let[id,key,min,max]of [['blockLightPower','power',0,3],['blockLightRadius','radius',1,12],['blockGlow','glow',0,4],['blockShadowSoftness','softness',0,4],['blockShadowQuality','quality',1,2],['blockCutOpacity','cutOpacity',.05,.7],['blockCutRadius','cutRadius',.6,2.5]])$('#'+id).onchange=e=>{let n=Number(e.target.value);if(Number.isFinite(n))change(()=>{map().blockLighting??={};map().blockLighting[key]=W.clamp(n,min,max)})};$('#blockLightEnabled').onchange=e=>change(()=>{map().blockLighting??={};map().blockLighting.enabled=e.target.checked});
$('#addPatternRow').onclick=()=>addPatternRow();$('#patternExample').onclick=()=>{$('#patternRows').replaceChildren();addPatternRow('dirt',20);addPatternRow('planks',10);addPatternRow('air',70);$('#patternEnabled').checked=true};$('#savePattern').onclick=()=>{try{let pattern=BT.validatePattern(patternRows());change(()=>{map().savedBlockPattern=pattern});toast('Motif mémorisé sur cette carte.')}catch(e){toast(e.message)}};$('#loadPattern').onclick=()=>{let rows=map().savedBlockPattern;if(!rows){toast('Aucun motif mémorisé sur cette carte.');return}$('#patternRows').replaceChildren();for(let row of rows)addPatternRow(row.material,row.weight);$('#patternEnabled').checked=true};
$('#previewZone').onclick=()=>{try{let plan=zonePlan(),removals=plan.filter(p=>!p.material).length;let protectedCount=plan.filter(p=>W.blockPlacementError(map(),p.x,p.y,p.z,p.material,p.height)).length;$('#zoneResult').textContent=plan.length+' changements, dont '+removals+' retraits. '+protectedCount+' positions protégées seront ignorées.';drawBrush={...currentZone(),zone:true};schedule()}catch(e){toast(e.message)}};$('#applyZone').onclick=()=>{try{let n=commitBlockPlan(zonePlan());$('#zoneResult').textContent=n+' cubes modifiés · Ctrl + Z pour annuler.';drawBrush={...currentZone(),zone:true};schedule()}catch(e){toast(e.message)}};$('#copyZone').onclick=()=>{try{blockClipboard=BT.copyZone(map(),currentZone());toast(blockClipboard.cells.length+' positions copiées.')}catch(e){toast(e.message)}};$('#pasteZone').onclick=()=>{if(!blockClipboard){toast('Copiez d’abord une zone.');return}setTool('paste')};for(let[id,b]of Object.entries(W.BLOCKS)){let op=document.createElement('option');op.value=id;op.textContent=b.name;$('#zoneMask').append(op)}addPatternRow('dirt',20);addPatternRow('planks',10);addPatternRow('air',70);

// Creative MJ workspace. Scene data and schematic math live in construction.mjs.
function heldItem(){return C.initBuilder(world).slots[C.initBuilder(world).active]}
function creativeActive(){return creativeReady&&!aim&&mode==='build'&&viewMode==='mj'&&map().camera.mode==='fly'&&tool==='creative'}
 const blockFormMenu=createBlockFormMenu({getItem:heldItem,active:()=>creativeActive()&&!inventoryOpen,materialName:item=>W.BLOCKS[item.material]?.name||'Bloc',materialColor:item=>W.BLOCKS[item.material]?.top||'#bca779',onChange:()=>{stopCreativeStroke();renderCreative();queueSave();creativePreview()}});
 const formSelect=$('#heldShape');formSelect.replaceChildren(...BLOCK_FORMS.map(f=>{const opt=document.createElement('option');opt.value=slotShape(f.id);opt.textContent=f.name;return opt}));
 document.addEventListener('keydown',e=>{if(e.key==='Alt'&&creativeActive()&&!inventoryOpen&&variantMenuAllowed(heldItem())){e.preventDefault();if(!e.repeat)blockFormMenu.show()}},{capture:true});
 document.addEventListener('keyup',e=>{if(e.key==='Alt'){if(creativeActive()&&variantMenuAllowed(heldItem()))e.preventDefault();blockFormMenu.hide()}},{capture:true});document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==canvas)blockFormMenu.hide()});window.addEventListener('blur',()=>blockFormMenu.hide());
 function withFormAim(p,x,y){if(heldItem()?.kind==='treeType')return {...p,treeMap:map()};if(!formAllowed(heldItem())||!isForm(heldItem().shape))return p;const ray=scene.interactionRay(x,y);return {...p,aimDirection:ray?.direction,formMap:map()}}
function creativeCoordinates(e=creativeLastEvent){const r=canvas.getBoundingClientRect(),center=document.pointerLockElement===canvas||!e;return{x:center?r.width/2:e.clientX-r.left,y:center?r.height/2:e.clientY-r.top}}
function creativePoint(e=creativeLastEvent){const {x,y}=creativeCoordinates(e),item=heldItem(),range=item?.kind==='throw'?(throwConfig(item).range||Infinity):(world.builder?.reach||12);return withFormAim(scene.world(x,y,range),x,y)}
function creativePick(e=creativeLastEvent){const {x,y}=creativeCoordinates(e);return scene.pick(x,y,null,true,world.builder?.reach||12)}
function equipSlot(index){blockFormMenu.hide();stopCreativeStroke();C.initBuilder(world).active=W.mod(index,9);tool='creative';adding=null;drawBrush=null;renderCreative();queueSave();creativePreview();}
function captureCreative(){if(!creativeActive())return;inventoryOpen=false;canvas.focus({preventScroll:true});try{const result=canvas.requestPointerLock?.();result?.catch?.(()=>toast('La capture de souris a été refusée. Réessayez avec Entrer en construction.'));if(!canvas.requestPointerLock)toast('Ce navigateur ne permet pas la capture de souris.')}catch{toast('Capture de souris indisponible.')}renderCreative()}
function toggleInventory(force){if(!(rift.persistent&&rift.opened()))cancelRift();if(viewMode!=='mj')return;stopCreativeStroke();const open=force??!inventoryOpen;if(open){for(let p of $$('.panel'))p.hidden=true;creativeResume=document.pointerLockElement===canvas;if(document.pointerLockElement===canvas)document.exitPointerLock?.();clearNavigationInput();if(mode!=='build')setMode('build');tool='creative'}inventoryOpen=open;renderCreative();if(!open){renderInventory();canvas.focus({preventScroll:true});if(creativeResume)captureCreative()}}
function renderHeldLiquid(){const item=heldItem(),root=$('#heldLiquidSettings');if(!root)return;mountLiquidControls(root,item?.kind==='block'?item.material:null,item?.liquidStyle,style=>{item.liquidStyle=style;queueSave();renderCreative();creativePreview()},{mode:item?.liquidMode==='volume'?'volume':'source',onModeChange:mode=>{item.liquidMode=mode;queueSave();renderCreative();creativePreview()}});}
function openCreativeSettings(){creativeCategory='settings';inventoryKey='';toggleInventory(true);renderHeldLiquid()}
function itemSymbol(item){if(item.kind==='treeType')return'♧';if(item.kind==='block')return'▦';if(item.kind==='door')return'▥';if(item.kind==='schema')return'▧';if(item.kind==='selection')return'⌗';if(item.kind==='inspect')return'⌖';if(item.kind==='brush')return'▧';if(item.kind==='pipette')return'◈';if(item.kind==='frame')return'▣';if(item.kind==='fogbrush')return'◌';if(item.kind==='throw')return throwConfig(item).symbol;return icon({type:item.type})}
function canvasItem(item){const block=item.kind==='block',material=block?W.BLOCKS[item.material]:null,liquid=block&&['water','lava'].includes(item.material)?normalizeLiquidStyle(item.material,item.liquidStyle):null;return {item,name:item.type==='tree'?({oak:'Chêne',pine:'Pin',birch:'Bouleau',willow:'Saule'}[item.variant]||C.itemName(item,world)):C.itemName(item,world),symbol:itemSymbol(item),color:item.kind==='throw'?throwConfig(item).color:material?.top||null,block,material,liquid,hardness:block?materialHardness(item.material):null,topTexture:block?surfaceDefinition(item.material,'top'):null,sideTexture:block?surfaceDefinition(item.material,'side'):null,thumbnail:W.ASSETS?.[item.type]?.thumbnail?'./assets/kenney/'+item.type+'.png':null}}
function assignSlot(item,index=C.initBuilder(world).active){world.builder.slots[index]=structuredClone(item);world.builder.active=index;tool='creative';adding=null;drawBrush=null;renderCreative();queueSave();creativePreview();}
function inventoryEntries(){
 if(creativeCategory==='blocks'){const entries=Object.entries(W.BLOCKS).filter(([id,b])=>inventoryFamily==='all'||b.category===inventoryFamily).map(([material])=>({kind:'block',material,w:1,d:1,h:1,yaw:0,step:1,shape:'box'}));return entries.flatMap(item=>['water','lava'].includes(item.material)?LIQUID_PRESETS.filter(p=>p.kind===item.material).map(p=>({...item,liquidMode:'source',liquidStyle:normalizeLiquidStyle(p.kind,p)})):[item]);}
 if(creativeCategory==='movement')return C.PORTAL_ITEMS.map(item=>({...item}));
 if(creativeCategory==='doors')return Object.keys(C.DOORS).map(variant=>({kind:'door',variant,w:1,d:.15,h:2,yaw:0,step:1}));
 if(creativeCategory==='actors')return['hero','npc','enemy'].map(type=>({kind:'object',type,yaw:0,step:1}));
 if(creativeCategory==='schemas')return world.schematics.filter(s=>!s.builtin||!s.treeConfig).map(s=>s.treeConfig&&s.objects?.length===1&&s.objects[0].treeGraph?makeTreeItem({...s.treeConfig,name:s.name}):({kind:'schema',id:s.id,yaw:0,step:.1}));
 if(['zone','settings','trees'].includes(creativeCategory))return[];if(creativeCategory==='tools')return CT.TOOL_ITEMS;if(creativeCategory==='throws')return [...THROW_ITEMS,...(world.throwPresets||[]).map(p=>({kind:'throw',preset:'blast',recipeId:p.id,name:p.name,layers:structuredClone(p.layers),power:3,destroy:false,...p.settings}))];if(creativeCategory==='effects')return Object.keys(W.FX).map(k=>({kind:'object',type:'fx_'+k,yaw:0,step:1}));
 const cats=creativeCategory==='natural-decor'?W.CATEGORIES.filter(c=>c.id==='nature'):creativeCategory==='decor-architecture'?W.CATEGORIES.filter(c=>c.id==='architecture'):creativeCategory==='decor-furniture'?W.CATEGORIES.filter(c=>c.id==='furniture'):creativeCategory==='decor-camp'?W.CATEGORIES.filter(c=>c.id==='camp'):creativeCategory==='decor-utilities'?W.CATEGORIES.filter(c=>c.id==='tools'):W.CATEGORIES.filter(c=>c.id!=='nature');const types=[...new Set(cats.flatMap(c=>c.types))].filter(type=>!['wall','door','block','build_door','hero','npc','enemy','portal'].includes(type)&&!type.startsWith('fx_'));
 return types.flatMap(type=>type==='tree'?['oak','pine','birch','willow'].map(variant=>({kind:'object',type,variant,yaw:0,step:1})):[{kind:'object',type,yaw:0,step:1}]);
}
let inventoryKey='',treeGenerator=null;
function filteredInventory(){const q=normalizeSearch(inventoryQuery);return inventoryEntries().filter(item=>normalizeSearch(C.itemName(item,world)+' '+(item.variant||'')).includes(q)).map(canvasItem)}
function renderInventory(){
 const forms=$('#creativeForms');forms.hidden=!inventoryOpen||!['zone','settings','trees'].includes(creativeCategory);
 $('#creativeSettings').hidden=creativeCategory!=='settings';$('#zoneTools').hidden=creativeCategory!=='zone';$('#treeGenerator').hidden=creativeCategory!=='trees';if(inventoryOpen&&creativeCategory==='trees')treeGenerator??=mountTreeGenerator($('#treeGenerator'),{materials:W.BLOCKS,getSaved:()=>ensureTreeTypes(world),onEquip:config=>{assignSlot(makeTreeItem(config));toggleInventory(false);toast('Type équipé : '+config.name+' · clic droit pour planter')},onSave:(config,id)=>{remember();const preset=saveTreeType(world,config,id||uid());queueSave();toast('Type enregistré : '+config.name);return preset.id}});
 if(inventoryOpen&&creativeCategory==='settings')renderHeldLiquid();
 canvasHUD?.schedule();
}
function renderCreative(){
 if(!creativeReady)return;const building=mode==='build'&&viewMode==='mj'&&!mjFollowing();document.body.classList.toggle('creative-building',building&&tool==='creative');$('#returnToMJ').hidden=viewMode==='mj';if(!building)inventoryOpen=false;syncDockState(document);
 const builder=C.initBuilder(world),item=heldItem();if(!creativeActive()||inventoryOpen||!variantMenuAllowed(item))blockFormMenu.hide();
 $('#heldName').textContent=C.itemName(item,world);$('#creativeCapture').hidden=!building||document.pointerLockElement===canvas||inventoryOpen||(selected()?.type==='portal'&&!$('#inspectorPanel').hidden);$('#brushItemSettings').hidden=!['brush','fogbrush'].includes(item.kind);syncThrowSettings(item);syncCreativeSettings();const measured=['block','door'].includes(item?.kind),orientable=['block','door','object','schema','treeType'].includes(item?.kind);
 for(const[id,key]of [['heldWidth','w'],['heldDepth','d'],['heldHeight','h'],['heldYaw','yaw']]){const e=$('#'+id);e.value=item?.[key]??(key==='yaw'?0:1);if(e.closest('label'))e.closest('label').hidden=key==='yaw'?!orientable:!measured}
 for(const id of ['heldShape','heldSnap','heldAlign'])if($('#'+id).closest('label'))$('#'+id).closest('label').hidden=id==='heldShape'?item?.kind!=='block':!measured;
 for(const opt of $('#heldShape').options)opt.disabled=isForm(opt.value)&&!formAllowed(item);$('#heldShape').value=item?.shape||'box';$('#heldSnap').value=String(item?.step||1);$('#heldAlign').checked=item?.align!==false;
 if(!$('#creativeSettings').hidden)renderHeldLiquid();
 renderInventory();
}
function creativePreview(e){
 if(!creativeActive()){portalBrush=null;return;}if(e)creativeLastEvent={clientX:e.clientX,clientY:e.clientY};const item=heldItem();
 if(inventoryOpen||document.pointerLockElement!==canvas){portalBrush=null;drawBrush=null;schedule();return}
 if(item?.kind==='throw'){const had=!!(drawBrush||portalBrush);portalBrush=null;drawBrush=null;if(had)schedule();return}
 const now=Date.now();if(e&&now-creativePreviewTime<45)return;creativePreviewTime=now;portalBrush=null;
 const {x:portalX,y:portalY}=creativeCoordinates(),portalReach=world.builder?.reach||12;
 const routed=scene.portalAimAt(portalX,portalY,portalReach,{remoteOnly:true});
 if(routed?.throughPortal){
  drawBrush=null;
  if(!routed.blocked&&world.maps.includes(routed.map)){
   const breaking=creativeStroke?.button===0;
   if(item?.kind==='brush'){const bounds=portalBrushBounds(routed.map,routed,item,breaking);if(bounds)portalBrush={source:map(),map:routed.map,bounds,valid:true};}
   else if(breaking){const p=routed.point;portalBrush={source:map(),map:routed.map,id:routed.id||p.objectId,block:p.block,valid:true};}
   else if(['block','door','object','treeType','schema'].includes(item?.kind)){
    let n=0;const plan=planPortalPlacement(routed.map,routed,item,world,()=> 'portal-preview-'+n++);
    const bounds=portalPlacementBounds(routed.map,plan.parts);
    if(bounds)portalBrush={source:map(),map:routed.map,bounds,valid:!plan.error};
    $('#hint').textContent=plan.error||'Clic droit : poser dans '+routed.map.name;
   }
  }
  schedule();return;
 }
 if(['brush','fogbrush'].includes(item?.kind)){let p=creativePoint(),box=CT.brushBox(p,item,false);drawBrush=box?{...box,zone:true}:null;schedule();return}if(['frame','pipette'].includes(item?.kind)){drawBrush=null;schedule();return}
 if(item?.kind==='selection'){if(creativeZone)drawBrush={...creativeZone,zone:true};schedule();return}if(item?.kind==='inspect'){drawBrush=null;schedule();return}
 const {x,y}=creativeCoordinates(),reach=world.builder?.reach||12,isTree=item?.kind==='treeType',breaking=creativeStroke?.button===0;
 // Trees only need the terrain/support hit; never raycast every leaf of
 // nearby trees just to retrieve an unused object id.
 const {point:p,id}=isTree&&!breaking?{point:scene.world(x,y,reach),id:null}:scene.aimAt(x,y,reach);
 const targetBox=isTree&&!breaking?null:creativeTargetBox(p,id,x,y),point=withFormAim(p,x,y);
 // A left-button stroke is destroying, not placing. Avoid collision,
 // geometry and placement validation for a ghost that cannot be used.
 if(breaking){drawBrush=targetBox?{target:targetBox}:null;schedule();return;}
 const build=()=>{let i=0;const parts=C.placement(item,point,world,()=> 'preview-'+i++);return {parts,error:parts.length?C.placementError(map(),parts):''}};
 const {parts,error}=isTree?treePreviewCache.get(map(),world,item,point,terrainEpoch,build):build();
 if(!parts.length){const had=!!drawBrush;drawBrush=targetBox?{target:targetBox}:null;if(had||drawBrush||!isTree)schedule();return}
 if(isTree&&drawBrush?.object===parts[0]&&drawBrush.valid===!error)return;
 drawBrush={object:parts[0],companions:parts.slice(1,96),valid:!error};if(targetBox)drawBrush.target=targetBox;if(item.kind==='schema'){const boxes=parts.map(W.bounds),x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y)),z=Math.min(...parts.map(o=>W.elevation(o,map())));drawBrush.volume={x,y,z,w:Math.max(...boxes.map(b=>b.x+b.w))-x,d:Math.max(...boxes.map(b=>b.y+b.h))-y,h:Math.max(...parts.map(o=>W.elevation(o,map())+o.height))-z}}$('#hint').textContent=error||C.itemName(item,world)+(item.kind==='treeType'?' · Clic droit pour planter'+(treePlantingPlan(parts[0])?.adapted?' · croissance adaptée aux obstacles':''):' · Clic droit pour poser')+(parts.length>96?' · aperçu limité à 96 éléments':'');schedule();
}
function updateCreativeZone(p,second=false){
 if(![p.x,p.y,p.z].every(Number.isFinite)||p.x<0||p.y<0||p.x>map().width||p.y>map().height)return;
 const point=p.block||p.placedBlock?CT.targetCell(p):{x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor(p.z)};if(second)creativeZoneB=point;else creativeZoneA=point;
 if(creativeZoneA&&creativeZoneB){creativeZone=BT.zoneBounds(creativeZoneA,creativeZoneB);creativeZone.h=Math.max(1,Math.ceil(creativeZone.h));creativeZone.z=Math.floor(creativeZone.z);$('#creativeZoneZ').value=creativeZone.z;$('#creativeZoneH').value=creativeZone.h;drawBrush={...creativeZone,zone:true};$('#creativeZoneInfo').textContent=`${creativeZone.w} × ${creativeZone.d} · base ${creativeZone.z} · hauteur ${creativeZone.h}`}
 else $('#creativeZoneInfo').textContent=(creativeZoneA?'Coin A':'Coin B')+' défini. Cliquez l’autre coin.';
 schedule();
}
function syncThrowSettings(item){
 const panel=$('#heldThrowSettings');if(!panel)return;panel.hidden=item?.kind!=='throw';if(panel.hidden)return;
 const cfg=throwConfig(item);$('#throwPower').value=String(cfg.power);$('#throwDamageStrength').value=String(cfg.damageStrength);$('#throwImpactDelay').value=String(cfg.impactDelay);$('#throwDebris').checked=cfg.debrisEnabled;setText($('#throwDamageBudget'),'Budget : '+impactRemovalLimit(cfg.radius).toLocaleString('fr-FR')+' éléments maximum par impact.');$('#throwDestroy').checked=cfg.destroy;$('#throwVisualScale').value=String(cfg.visualScale);$('#throwVisualQuality').value=cfg.visualQuality;setText($('#throwVisualScaleValue'),Math.round(cfg.visualScale*100)+' %');setText($('#throwRadius'),cfg.radius+' cases de rayon');setText($('#throwName'),cfg.name);$('#throwRange').value=cfg.range;$('#throwSpeed').value=cfg.speed;renderThrowComposer();
}
function renderThrowComposer(){
 throwComposer??=createThrowComposer($('#throwComposer'),{getItem:heldItem,getSaved:()=>world.throwPresets||[],getRiftPortals:shared=>riftPortalChoices(world,W,shared),getRiftMaps:()=>riftMapChoices(world,W),onChange(){queueSave();creativePreview();renderCreative()},onSave(p){remember();world.throwPresets??=[];const id=p.id||uid(),preset={id,name:p.name,layers:structuredClone(p.layers),settings:{...p.settings}},index=world.throwPresets.findIndex(v=>v.id===id);if(index<0)world.throwPresets.push(preset);else world.throwPresets[index]=preset;heldItem().recipeId=id;heldItem().name=p.name;queueSave();inventoryKey='';renderCreative();toast('Preset enregistré dans votre monde.')},onDelete(id){if(!confirm('Supprimer ce preset ? Les créneaux équipés gardent leur copie.'))return;remember();world.throwPresets=(world.throwPresets||[]).filter(p=>p.id!==id);heldItem().recipeId=null;queueSave();inventoryKey='';renderCreative()},onSoundPreview(layer,cfg){gameAudio.unlock();gameAudio.previewImpact({...cfg,...layer,id:layer.kind,radius:cfg.radius*layer.size,soundVisualRadius:cfg.radius*layer.size*cfg.visualScale})},onPreview(){if(throwConfig(heldItem()).portalTransfer){toast('Équipez la faille et tirez au viseur pour ouvrir son aperçu.');return;}const rect=canvas.getBoundingClientRect();fireFromView(rect.width/2,rect.height/2,{...heldItem(),destroy:false})}});throwComposer.render();
}
// The temporary source-side approach does not move the canonical camera.
// A real aperture capture prepares the destination in the spare portal core.
function riftOverlay(now){
 const shared=activeTemporaryRift(map()),show=rift.opened()||rift.busy()||!!shared;
 if(!show){if(riftHud){riftHud.hidden=true;riftHud.style.display='none';}return;}
 if(!riftHud){
  riftHud=document.createElement('div');riftHud.setAttribute('role','status');
  Object.assign(riftHud.style,{position:'fixed',zIndex:'90',pointerEvents:'none',boxSizing:'border-box',background:'transparent',color:'#f4ecff',display:'flex',justifyContent:'center',alignItems:'flex-start',padding:'18px',font:'600 14px system-ui',textShadow:'0 2px 6px #000'});
  const label=document.createElement('span');Object.assign(label.style,{background:'rgba(18,9,38,.85)',padding:'9px 14px',borderRadius:'8px',border:'1px solid #9473d8',textAlign:'center'});riftHud.append(label);document.body.append(riftHud);
 }
 const rect=canvas.getBoundingClientRect();Object.assign(riftHud.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',display:'flex'});riftHud.hidden=false;
 const boundary=rift.distanceToBoundary(map(),map().camera.fly),distance=boundary===null?'':' · Paroi à '+boundary.toFixed(1)+' cases',outside=rift.spherical&&!rift.contains(map(),map().camera.fly);
 const label=rift.busy()?'Traversée…':rift.opened()?(rift.ready||rift.persistent&&rift.detached?(rift.spherical?'Sphère ouverte · ':'Faille ouverte · ')+(rift.remaining(now)/1000).toFixed(1)+(rift.spherical?(outside?' s · Sphère à distance · Échap : fermer':' s'+distance+' · Franchissez la paroi · Clic droit / Échap : fermer'):' s · Avancez librement · Clic droit / Échap : fermer'):'Préparation de la destination…'):shared?'Faille '+(!shared.target?'visuelle':shared.portalConfig.passCharacters===false?'privée':'partagée')+' · '+Math.max(0,(shared.portalConfig.riftUntil-Date.now())/1000).toFixed(1)+' s'+(shared.target?' · Traversez avant la fermeture':' · Sans destination'):'';
 setText(riftHud.firstElementChild,label);
}
function cancelRift(keepShared=false){const active=rift.active;rift.reset();if(sharedSphereRecord&&!keepShared){const {map:m,id}=sharedSphereRecord;sharedSphereRecord=null;m.objects=m.objects.filter(o=>o.id!==id);temporaryRiftChanged(m);pruneRifts(true);}if(!active)return;if(riftHud){riftHud.hidden=true;riftHud.style.display='none';}creativeAimDirty=true;schedule();}
function openRift(options,point=null,direction=null){
 if(activeTemporaryRift(map())){cancelRift();toast('Une faille temporaire est déjà ouverte sur cette carte.');return false;}
 const result=makeRiftPortal(world,map(),map().camera,point,direction,options,uid(),Date.now(),W,portalCameraPathClear);
 rift.reset();
 if(result.error){toast(result.error);schedule();return false;}
 map().objects=[...map().objects,result.portal];temporaryRiftChanged(map());pruneRifts(true);queueSave();
 toast(!result.portal.target?'Faille visuelle ouverte.':'Faille '+(options.riftShared?'partagée':'privée')+' ouverte.');schedule();return true;
}
function stressRiftAuthorized(){return !!(stressRiftShot&&globalThis.brumesStress?.running&&globalThis.brumesWorldStorage?.kind==='stress'&&stressRiftShot.map===map()&&mode==='build'&&viewMode==='mj'&&!document.hidden);}
function startRiftImpact(point,item,target,now){
 const automated=stressRiftAuthorized()&&stressRiftShot.id===item.transferId;
 if(target!==map()||document.hidden||!automated&&(!creativeActive()||document.pointerLockElement!==canvas)||!rift.acceptsImpact(map(),item.transferId))return;
 if(item.riftVolume){closeArrivalShield();if(!rift.impact(map(),item.transferId,point,item.transferDirection,map().camera,now)){cancelRift();toast('Destination sphérique bloquée.');}else schedule();return;}
 openRift(item,point,item.transferDirection);
}
function finishRift(result){
 if(!result)return;
 if(result.cancelled||result.expired){cancelRift();creativeAimDirty=true;toast(result.expired?'La faille s’est refermée.':'Faille annulée : destination indisponible.');return;}
 if(result.camera){const warm=scene.promotePortalDestination?.(map(),result.camera.fly,terrainEpoch);Object.assign(map().camera,result.camera);if(!warm&&!result.seamless)worldLoading.begin(map(),true,true);portalCameraLeveler.reset();creativeAimDirty=true;queueSave(true);toast('Faille traversée.');if(flyKeys.size&&!flyFrame)flyFrame=requestAnimationFrame(flyTick);schedule();}
}
function updateRift(now){
 if(rift.active){if(!stressRiftAuthorized()&&(!creativeActive()||inventoryOpen||document.hidden||$('dialog[open]')||settingsMenu?.open)&&!(rift.persistent&&rift.opened()&&mode==='build'&&viewMode==='mj'&&map().camera.mode==='fly')){cancelRift();return;}finishRift(rift.tick(map(),now));}
 riftOverlay(now);
}
// Temporary portal objects participate in ordinary scene, path, save
// and player-publication revision tracking, without rebuilding terrain.
function temporaryRiftChanged(m,alreadyBumped=false){
 if(!alreadyBumped)m.buildRevision=(m.buildRevision||0)+1;
 if(m===map()){dirty=true;lights=null;visibilityKey='';lightCache.clear();creativeAimDirty=true;cancelPath();schedule();}
}
function activeTemporaryRift(m){
 return activeRiftPortals(m)[0]||null;
}
function pruneRifts(force=false){
 const now=Date.now();if(riftExpiryWorld!==world){riftExpiryWorld=world;force=true;}if(!force&&now<riftExpiry)return;
 if(riftExpiryTimer!==null){clearTimeout(riftExpiryTimer);riftExpiryTimer=null;}
 const changed=expireRiftPortals(world,now);
 if(sharedSphereRecord&&!sharedSphereRecord.map.objects.some(o=>o.id===sharedSphereRecord.id))sharedSphereRecord=null;
 for(const m of changed)temporaryRiftChanged(m,true);
 if(changed.length)queueSave();
 riftExpiry=Infinity;
 for(const m of world.maps)for(const o of activeRiftPortals(m,now))riftExpiry=Math.min(riftExpiry,o.portalConfig.riftUntil);
 if(Number.isFinite(riftExpiry))riftExpiryTimer=setTimeout(()=>{riftExpiryTimer=null;pruneRifts(true);schedule();},Math.max(1,riftExpiry-now));
}
function publishSharedSphere(m,now){
 const visual=rift.visual(m,now);if(!visual?.shared||!rift.ready||sharedSphereRecord)return;
 const id='rift-sphere-'+Date.now()+'-'+visual.id,remaining=rift.remaining(now),o=makeSharedSphere(m,visual,id,Date.now()+remaining,{duration:remaining/1000,external:true,internal:true,obstacles:'dark'});
 if(!o){cancelRift();toast('Aucun groupe visible disponible pour partager la sphère.');return;}sharedSphereRecord={map:m,id};m.objects.push(o);temporaryRiftChanged(m);pruneRifts(true);
}
function renderRiftFrame(opts){
 const now=opts.feedbackTime??performance.now(),visual=rift.visual(opts.map,now)||riftWarp.sample(now);
 if(!visual){scene.render(opts);return;}
 scene.render({...opts,riftTransferVisual:visual,onRiftCapture:ready=>{const at=performance.now();rift.markReady(opts.map,at,ready);if(ready)publishSharedSphere(opts.map,at);}});
}
function fireFromView(x,y,item){
 const cfg=throwConfig(item),now=performance.now();
 if(rift.active&&!(rift.opened()&&rift.spherical&&!cfg.portalTransfer&&(rift.outgoing||rift.persistent&&!rift.contains(map(),map().camera.fly))))return false;
 if(cfg.portalTransfer){
  if(!creativeActive()||map().camera.mode!=='fly'||document.hidden)return false;
  if(activeTemporaryRift(map()))return false;
  // Fixed destinations are configuration, not a fictitious collision on
  // the source chart. An unconfigured gate is a purely optical effect.
  if(riftDestinationMode(cfg)!=='impact')return openRift(cfg);
 }
 const ray=scene.interactionRay(x,y);return fireThrowRay(ray,item,cfg,now);
}
function fireThrowRay(ray,item,cfg=throwConfig(item),now=performance.now(),automated=false){
 if(!ray||ray.map!==map())return false;
 if(automated&&!(globalThis.brumesStress?.running&&globalThis.brumesWorldStorage?.kind==='stress'&&mode==='build'&&viewMode==='mj'&&!document.hidden))return false;
 if(cfg.portalTransfer){
  const id=rift.arm(map(),ray.direction,now,cfg.range?cfg.range/cfg.speed*1000+1800:30000,cfg);if(id===null)return false;item={...item,transferId:id};if(automated)stressRiftShot={map:map(),id};
 }
 if(!throwQueue.fire(map(),true,ray.origin,ray.direction,item,W,now)){if(cfg.portalTransfer)cancelRift();return false;}
if(cfg.soundEnabled&&cfg.flightSound)playWorldSound('launch',ray.origin,{volume:cfg.soundVolume*.7,range:cfg.soundRange||48});
 schedule();return true;
}
function launchThrownEffect(e,item){
 if(!creativeActive()||document.pointerLockElement!==canvas||inventoryOpen)return false;
 const {x,y}=creativeCoordinates(e);return fireFromView(x,y,item);
}
// Visual networking must not depend on WebGL rendering in a hidden MJ tab.
function captureLiveImpacts(m,visual,feedback,now){
 if(liveImpactMap!==m){liveImpactMap=m;liveImpactFeed.clear();}
 const pack=e=>({...e,level:e.level??m.editLevel??0});
 // A sub-frame recipe layer still gets a short visual lifetime over the LAN.
 const starts=feedback.map(e=>pack({...e,age:Math.min(e.age||0,Math.max(0,(e.config.duration||.25)-.1))}));
 liveImpactFeed.update([...starts,...visual.map(pack)],now);
}
function liveImpactsForSync(){
 const m=map(),now=performance.now();
 if(liveImpactMap!==m){liveImpactMap=m;liveImpactFeed.clear();}
 if(document.hidden&&document.body.dataset.worldLoading!=='true'&&(throwQueue.size||blockEffectQueue.size||pendingThrownImpacts.size||Number.isFinite(blockActivations.next(m)))){
  flushPendingThrownImpacts();const hits=[],feedback=[],flightEnds=[],onFeedback=e=>feedback.push(e);
  const thrown=throwQueue.advance(m,mode==='build'&&viewMode==='mj',now,(point,item,level,target)=>{if(!item.portalTransfer)hits.push({point,item,level,target});},{world,deferTrails:true,onFeedback,onFlightEnd:e=>flightEnds.push(e)}),blocks=[...blockEffectQueue.advance(m,true,now,()=>{},{onFeedback}),...blockActivations.visuals(m,now,W,world)];
  captureLiveImpacts(m,[...thrown,...blocks,...flightEnds],feedback,now);
  pendingThrownImpacts.stage(m,hits);flushPendingThrownImpacts();
 }
 return liveImpactFeed.snapshot(now);
}
function flushPendingThrownImpacts(metrics={}){return pendingThrownImpacts.flush(map(),impacts=>commitThrownImpacts(impacts,metrics));}
function commitThrownImpacts(impacts,metrics={}){
 if(mode!=='build'||viewMode!=='mj')return;
 const m=map(),remote=new Map();
 for(const hit of impacts)if(!hit.item.portalTransfer&&hit.target&&hit.target!==m&&world.maps.includes(hit.target)){if(!remote.has(hit.target))remote.set(hit.target,[]);remote.get(hit.target).push(hit);}
 impacts=impacts.filter(hit=>!hit.item.portalTransfer&&(!hit.target||hit.target===m));
 // Do not change the active map or borrow its render journal for an
 // offscreen impact. Persist the target's own revisions and undo state.
 for(const [target,hits]of remote){
  const result=applyImpactBatch(target,hits,W,()=>{stopCreativeStroke();remember();},metrics);
  if(result.changed){const now=performance.now();for(const edit of result.impactEdits)blockEffectQueue.debris(target,edit.point,edit.item,edit.count,now,edit.level);rebuildConnections(target);target.buildRevision=(target.buildRevision||0)+1;for(const o of target.objects.filter(W.character)){const z=W.surfaceNear(target,o.x,o.y,o.voxelZ??0);if(z!==undefined)o.voxelZ=z;}queueSave();schedule();}
 }
 let token=null;const result=applyImpactBatch(m,impacts,W,()=>{const t=performance.now();stopCreativeStroke();stopMovement();remember();token=scene.beginImpactEdit(m,terrainEpoch);metrics['historique impacts']=performance.now()-t},metrics);
 if(result.changed){
  const now=performance.now();for(const edit of result.impactEdits)blockEffectQueue.debris(m,edit.point,edit.item,edit.count,now,edit.level);
  if(selection&&!m.objects.some(o=>o.id===selection))selection=null;
  const t=performance.now();invalidate({removed:result.changes.objects},true);settleBlockActors(false);if(!scene.finishImpactEdit(m,terrainEpoch,token,result.changes)&&!scene.hasVerifiedImpactEdit(m,terrainEpoch))resetSparseHistory(world,m);metrics['invalidation impacts']=performance.now()-t;const s=performance.now();queueSave();metrics['sauvegarde impacts']=performance.now()-s;const u=performance.now();refresh();metrics['interface impacts']=performance.now()-u;
 }
 if(result.destructive)toast((result.destructive>1?result.destructive+' impacts · ':'')+(result.count-result.changes.treesCut.length-result.changes.treesRemoved.length)+' bloc(s) ou couches de sol retirés'+(result.changes.treesCut.length?' · '+result.changes.treesCut.length+' arbre(s) sectionné(s)':'')+(result.changes.treesRemoved.length?' · '+result.changes.treesRemoved.length+' arbre(s) détruit(s)':'')+' · '+result.protectedCount+' protégé(s) · '+result.resistedCount+' résistant(s)'+(result.limited?' · budget maximal de destruction atteint':''));
}
function creativePointerDown(e){
 if(inventoryOpen)return true;if(document.pointerLockElement!==canvas){e.preventDefault?.();captureCreative();return true}const item=heldItem();if(e.button===1){sampleCreative();return true}
 if(e.button!==0&&e.button!==2)return true;e.preventDefault?.();canvas.focus({preventScroll:true});creativeLastEvent={clientX:e.clientX,clientY:e.clientY};
 if(item?.kind==='inspect'){const {x,y}=creativeCoordinates(e);const portal=scene.pickPortalEditor(x,y,world.builder?.reach||12);if(portal&&!e.altKey){selectObject(portal);if(document.pointerLockElement===canvas)document.exitPointerLock?.();showPanel('inspectorPanel');return true}if(e.altKey&&inspectPortalTarget(scene.portalAimAt(x,y,world.builder?.reach||12)))return true;const p=creativePoint(e);if(p.block&&!p.placedBlock){if(document.pointerLockElement===canvas)document.exitPointerLock?.();inspectActivationVoxel(blockRef(p));return true}selectObject(p.placedBlock?.id||creativePick(e));if(document.pointerLockElement===canvas)document.exitPointerLock?.();showPanel('inspectorPanel');return true}if(['pipette','frame','selection'].includes(item?.kind)){const {x,y}=creativeCoordinates(e);if(scene.portalAimAt(x,y,world.builder?.reach||12).throughPortal){toast('Cet outil reste limité à la carte active.');return true;}}if(item?.kind==='pipette'){sampleCreative();return true}if(item?.kind==='frame'){if(e.button===2){placeCreativeFrame(creativePoint(e));if(document.pointerLockElement===canvas)document.exitPointerLock?.();showPanel('inspectorPanel')}return true}
 if(item?.kind==='selection'){updateCreativeZone(creativePoint(e),e.button===2);return true}
 if(item?.kind==='throw'){
  if(throwConfig(item).portalTransfer&&e.button===2){
   const o=activeTemporaryRift(map());
   if(o){map().objects=map().objects.filter(v=>v!==o);temporaryRiftChanged(map());pruneRifts(true);queueSave();toast('Faille refermée.');}
   else cancelRift();
   return true;
  }
  launchThrownEffect(e,item);return true;
 }
 stopMovement();const historyStart=performance.now(),snapshot=capture(world);performanceTrace.addEvent({type:'construction · historique',start:historyStart,duration:performance.now()-historyStart});creativeStroke={snapshot,button:e.button,interact:false,seen:new Set(),changed:false};creativeUse();
 creativeTimer=setTimeout(creativeRepeat,150);return true;
}
function creativeRepeat(){creativeTimer=null;if(!creativeStroke||!creativeActive()||document.hidden)return;creativeUse();creativeTimer=setTimeout(creativeRepeat,150)}
function stopCreativeStroke(){if(creativeTimer){clearTimeout(creativeTimer);creativeTimer=null}if(creativeStroke){const changed=creativeStroke.changed,snapshot=creativeStroke.snapshot;creativeStroke=null;creativeAimDirty=true;if(changed){undo.push(snapshot);if(undo.length>35)undo.shift();redo.length=0;queueSave();refresh()}else schedule()}}
function creativeUse(){
  if(!performanceTrace.enabled()||performanceTrace.paused())return applyCreativeUse();
  const start=performance.now(),type=creativeStroke?.button===0?'construction · destruction':'construction · placement';
  try{return applyCreativeUse()}finally{performanceTrace.addEvent({type,start,duration:performance.now()-start})}
 }
 function applyCreativeUse(){
  if(!creativeStroke||document.pointerLockElement!==canvas||inventoryOpen)return;
  const item=heldItem(),{x,y}=creativeCoordinates(),reach=world.builder?.reach||12,brush=['brush','fogbrush'].includes(item.kind);
  const routed=scene.portalAimAt(x,y,reach,{remoteOnly:true});
  if(routed?.throughPortal){
   if(routed.source!==map()||routed.blocked||!world.maps.includes(routed.map))return;
   let result;
   try{
    if(item.kind==='brush')result=paintPortalTarget(routed.map,routed,item,creativeStroke.button===0,creativeStroke.seen);
    else if(item.kind==='fogbrush'){toast('Le brouillard manuel reste limité à la carte active.');return;}
    else if(creativeStroke.button===0)result=breakPortalTarget(routed.map,routed,creativeStroke.seen);
    else result=placePortalTarget(routed.map,routed,item,world,creativeStroke.seen,uid);
   }catch(error){toast(error.message);return;}
   if(result.error){toast(result.error);return;}if(!result.changed)return;
   creativeStroke.changed=true;creativeAimDirty=true;resetSparseHistory(world,routed.map);
   if(routed.map===map()){if(result.removed.includes(selection))selection=null;invalidate(null,true);}else{portalTerrainEpoch(routed.map);schedule();}
   if(portalInspected?.selection.map===routed.map&&result.removed.includes(portalInspected.selection.id)){portalInspected=null;renderInspector();}
   return;
  }
  const aim=brush?{point:scene.world(x,y,reach),id:null}:scene.aimAt(x,y,reach),p=withFormAim(aim.point,x,y);let changed=false,placementToken=null,placed=null,removalToken=null,removed=null,soundMaterial=item.material;const supportColumns=new Set(),supportAreas=[];if(['brush','fogbrush'].includes(item.kind)){useCreativeBrush(p,item,creativeStroke.button===0);return}
 if(creativeStroke.button===0){
  const id=aim.id||p.objectId||p.placedBlock?.id,o=map().objects.find(o=>o.id===id);
  if(o){if(locked(o)){toast('Cet élément ou son groupe est verrouillé.');return}if(creativeStroke.seen.has(o.id))return;creativeStroke.seen.add(o.id);soundMaterial=o.material||'stone';if(o.type==='block'){supportAreas.push(W.bounds(o));removalToken=scene.beginRemovalEdit(map(),terrainEpoch);removed={voxels:[],objects:[o.id],ground:0,groundColumns:[]}}map().objects=map().objects.filter(t=>t.id!==o.id);if(selection===o.id)selection=null;changed=true}
  else if(p.naturalTree){const b=p.block,key=b.x+','+b.y+','+b.z;if(creativeStroke.seen.has(key))return;
   const broken=breakNaturalTreeBlock(map(),p);if(!broken)return;
   creativeStroke.seen.add(broken.id);supportColumns.add(W.cellKey(broken.block.x,broken.block.y));soundMaterial=broken.material;changed=true;
   // This is a materialization plus removal, not a removal-only edit.
   // Leave the incremental proof unset and publish exact live geometry.
  }
  else if(p.block){const b=p.block,base=W.blockBase(map(),b.x,b.y,b.z);if(base===null)return;const key=b.x+','+b.y+','+base,gid=map().blockGroups?.[key];if(map().groups.find(g=>g.id===gid)?.locked){toast('Ce groupe est verrouillé.');return}if(creativeStroke.seen.has(key))return;creativeStroke.seen.add(key);
   removalToken=scene.beginRemovalEdit(map(),terrainEpoch);removed={voxels:[key],objects:[],ground:0,groundColumns:[]};
   supportColumns.add(W.cellKey(b.x,b.y));soundMaterial=W.blockAt(map(),b.x,b.y,base);changed=W.setBlock(map(),b.x,b.y,base,null);if(changed&&map().blockGroups)delete map().blockGroups[key]}else{const b=CT.targetCell(p);if(b&&W.activeCell(map(),b.x,b.y)){const key='ground:'+b.x+','+b.y+','+b.z;if(!creativeStroke.seen.has(key)){creativeStroke.seen.add(key);
   // Journal deep cuts as well as surface removal.
    removalToken=scene.beginRemovalEdit(map(),terrainEpoch);removed={voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels:[]};
    supportColumns.add(W.cellKey(b.x,b.y));soundMaterial='dirt';changed=CT.excavate(map(),b.x,b.y,b.z,removed)}}}
 }else{
  const targetId=aim.id,door=map().objects.find(o=>o.id===targetId&&W.isDoor(o));if(door&&creativeStroke.interact){if(creativeStroke.seen.has(door.id))return;creativeStroke.seen.add(door.id);if(door.open&&!W.canCloseDoor(map(),door)){toast('Le passage est occupé.');return}door.open=!door.open;playDoorSound(door);creativeStroke.changed=true;invalidate();return}
  const parts=C.placement(item,p,world,uid),error=C.placementError(map(),parts);if(error){$('#hint').textContent=error;return}
  const key=item.kind==='treeType'?'tree:'+Math.floor(p.x)+','+Math.floor(p.y)+','+parts[0].baseZ:parts.map(o=>[o.type,o.x,o.y,o.baseZ,o.facing].join(',')).join(';');if(creativeStroke.seen.has(key))return;creativeStroke.seen.add(key);
  if(item.kind==='schema'){const schema=world.schematics.find(s=>s.id===item.id),id=uid();map().groups.push({id,name:schema.name,color:'#93b7a0',visible:true,locked:false,kind:'schematic',schemaId:schema.id});for(const o of parts)o.group=id;collapsed.add(id)}
  if(item.kind==='block'&&parts.every(o=>o.type==='block'&&Number.isFinite(o.baseZ))){placementToken=scene.beginPlacementEdit(map(),terrainEpoch);placed=parts}
  if(item.kind==='treeType'&&usesBlockTrees(map())){if(!placeTreeBlocks(map(),parts[0],{partial:true})){$('#hint').textContent='Aucun bloc disponible pour cet arbre.';return}}else{if(item.kind==='treeType')applyTreePlanting(map(),parts);map().objects.push(...parts)}if(item.kind==='treeType')advanceTreeSequence(world);soundMaterial=parts[0]?.material||soundMaterial;changed=true;
 }
 if(changed){const fallen=removeUnsupportedTrees(map(),W,{columns:supportColumns,areas:supportAreas});if(fallen.includes(selection))selection=null;if(removed)removed.objects.push(...fallen);playWorldSound(materialSound(soundMaterial,W.BLOCKS[soundMaterial]?.category,creativeStroke.button===0),p,{range:20,volume:.7});creativeStroke.changed=true;// Exact manual placement/removal uses markSparseKey in setBlock/excavate. Preserve undo pages; unknown edits still reset them.
  invalidate(placed||removed?{added:placed||[],removed:removed?.objects||[]}:null,!!(placed||removed));settleBlockActors(false);if(placementToken)scene.finishPlacementEdit(map(),terrainEpoch,placementToken,placed);else if(removalToken)scene.finishRemovalEdit(map(),terrainEpoch,removalToken,removed);creativeAimDirty=true;}
}
function saveCreativeSchema(){try{if(!creativeZone)throw Error('Définissez les deux coins de la zone.');const schema=C.captureSchema(map(),creativeZone,$('#schemaName').value,uid(),$('#schemaActors').checked);change(()=>world.schematics.push(schema));assignSlot({kind:'schema',id:schema.id,yaw:0,step:.1});creativeCategory='schemas';inventoryKey='';renderInventory();toast('Schéma enregistré : '+schema.objects.length+' éléments.')}catch(error){toast(error.message)}}
function groupCreativeZone(){try{if(!creativeZone)throw Error('Définissez une zone.');C.zoneContents(map(),creativeZone,$('#schemaActors').checked);const id=uid();change(()=>C.groupZone(map(),creativeZone,$('#schemaName').value,id,$('#schemaActors').checked));collapsed.add(id);renderLayers();toast('Zone regroupée dans les calques.')}catch(error){toast(error.message)}}
for(const[id,key]of [['heldWidth','w'],['heldDepth','d'],['heldHeight','h'],['heldYaw','yaw']])$('#'+id).onchange=e=>{const value=Number(e.target.value);if(!Number.isFinite(value)||key!=='yaw'&&(value<.1||value>32)){toast('Dimensions : 0,1 à 32 par pas de 0,1.');renderCreative();return}heldItem()[key]=key==='yaw'?W.mod(value,360):C.snap(value);if(key==='yaw')heldItem().align=false;renderCreative();queueSave();creativePreview()};
$('#heldShape').onchange=e=>{heldItem().shape=e.target.value;renderCreative();queueSave();creativePreview()};$('#heldSnap').onchange=e=>{heldItem().step=Number(e.target.value);queueSave();creativePreview()};$('#heldAlign').onchange=e=>{heldItem().align=e.target.checked;queueSave();creativePreview()};
$('#throwImpactDelay').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.impactDelay=throwConfig({...item,impactDelay:Number(e.target.value)}).impactDelay;e.target.value=item.impactDelay;queueSave();renderThrowComposer();}};$('#throwDebris').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.debrisEnabled=e.target.checked;queueSave();renderThrowComposer();}};
 $('#throwPower').oninput=e=>{setText($('#throwRadius'),e.target.value+' cases de rayon');setText($('#throwDamageBudget'),'Budget : '+impactRemovalLimit(Number(e.target.value)).toLocaleString('fr-FR')+' éléments maximum par impact.');};$('#throwDamageStrength').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.damageStrength=throwConfig({...item,damageStrength:Number(e.target.value)}).damageStrength;e.target.value=item.damageStrength;queueSave()}};$('#throwPower').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.power=throwConfig({...item,power:Number(e.target.value)}).power;queueSave();creativePreview()}};$('#throwDestroy').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.destroy=e.target.checked;queueSave()}};$('#throwVisualScale').oninput=e=>setText($('#throwVisualScaleValue'),Math.round(Number(e.target.value)*100)+' %');$('#throwVisualScale').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.visualScale=throwConfig({...item,visualScale:Number(e.target.value)}).visualScale;queueSave()}};$('#throwVisualQuality').onchange=e=>{const item=heldItem();if(item?.kind==='throw'){item.visualQuality=e.target.value==='high'?'high':'auto';queueSave()}};
$('#returnToMJ').onclick=()=>setView('mj');
function equipZone(){assignSlot({kind:'selection',name:'Baguette de zone'});creativeCategory='zone';toggleInventory(false);inventoryKey='';renderInventory();captureCreative()}
$('#equipZone').onclick=equipZone;$('#saveSchema').onclick=saveCreativeSchema;$('#groupSelection').onclick=groupCreativeZone;
$('#clearCreativeZone').onclick=()=>{creativeZone=creativeZoneA=creativeZoneB=null;drawBrush=null;$('#creativeZoneInfo').textContent='Aucune zone sélectionnée.';schedule()};
for(const[id,key]of [['creativeZoneZ','z'],['creativeZoneH','h']])$('#'+id).onchange=e=>{const value=Number(e.target.value);if(!creativeZone||!Number.isFinite(value)||key==='h'&&(value<.1||value>48)||key==='z'&&(value<W.minBlockHeight(map())||value>W.maxBlockHeight(map())))return;creativeZone[key]=C.snap(value);drawBrush={...creativeZone,zone:true};$('#creativeZoneInfo').textContent=`${creativeZone.w} × ${creativeZone.d} · base ${creativeZone.z} · hauteur ${creativeZone.h}`;schedule()};

initCreativeWorkbench();creativeReady=true;renderCreative();

function renderActorFootprint(o){if(!W.character(o))return;let area=document.createElement('div');area.innerHTML=`<details open><summary>TAILLE ET OCCUPATION AU SOL</summary><div class="row">${field('Largeur en cases','actorWidth','number','min="1" max="12" step="1"')}${field('Profondeur en cases','actorDepth','number','min="1" max="12" step="1"')}</div><div class="row">${field('Hauteur du monstre','actorBodyHeight','number','min="0.5" max="32" step="0.1"')}${field('Passage sous le corps','actorClearance','number','min="0" max="30" step="0.1"')}</div><p class="micro">Cliquez une case : pleine → passage dessous → vide. La grille reste alignée sur la carte, indépendamment du regard.</p><div id="actorFootprint" class="actor-footprint" role="group" aria-label="Grille d’occupation du personnage"></div><div class="row"><button id="footprintSolid">Tout occuper</button><button id="footprintUnder">Passage dessous</button></div><p class="micro">Plein : bloque depuis le sol. Passage : bloque seulement au-dessus de la hauteur libre. Vide : aucune collision. Dimensions de 1 à 12 cases.</p></details>`;$('#inspector').append(area);let w=Math.round(o.w||1),d=Math.round(o.d||1);$('#actorWidth').value=w;$('#actorDepth').value=d;$('#actorBodyHeight').value=o.bodyHeight||o.height||1.8;$('#actorClearance').value=o.underClearance??2.5;const apply=updates=>{let next={...o,...updates};if(!W.validObject(map(),next)||!W.cellFree(map(),next.x,next.y,next)){toast('Cette occupation rencontre un obstacle ou dépasse la carte.');renderInspector();return}change(()=>Object.assign(o,updates))};for(let[id,key]of [['actorWidth','w'],['actorDepth','d']])$('#'+id).onchange=e=>{let n=Number(e.target.value);if(!Number.isInteger(n)||n<1||n>12){toast('Choisissez de 1 à 12 cases.');renderInspector();return}let nw=key==='w'?n:w,nd=key==='d'?n:d,cells=Array.from({length:nw*nd},(_,i)=>{let x=i%nw,y=Math.floor(i/nw);return x<w&&y<d?(o.occupancy?.[y*w+x]??1):1});apply({w:nw,d:nd,occupancy:cells})};$('#actorBodyHeight').onchange=e=>{let n=Number(e.target.value);if(!Number.isFinite(n)||n<.5||n>32){renderInspector();return}apply({height:n,bodyHeight:n})};$('#actorClearance').onchange=e=>{let n=Number(e.target.value);if(!Number.isFinite(n)||n<0||n>30){renderInspector();return}apply({underClearance:n})};let grid=$('#actorFootprint');grid.style.setProperty('--footprint-cols',w);for(let y=0;y<d;y++)for(let x=0;x<w;x++){let i=y*w+x,kind=o.occupancy?.[i]??1,b=document.createElement('button');b.type='button';b.className='footprint-cell kind-'+kind;b.textContent=['·','■','⌒'][kind];b.setAttribute('aria-label',`Case ${x+1}, ${y+1} : ${['vide','pleine','passage dessous'][kind]}`);b.onclick=()=>{let cells=o.occupancy?[...o.occupancy]:Array(w*d).fill(1);cells[i]=(kind+1)%3;apply({occupancy:cells})};grid.append(b)}$('#footprintSolid').onclick=()=>apply({occupancy:Array(w*d).fill(1)});$('#footprintUnder').onclick=()=>apply({occupancy:Array(w*d).fill(2)});}

function creativeConfig(){const item=heldItem();if(['brush','fogbrush'].includes(item?.kind))return item;world.builder.zoneTool??=CT.defaultToolConfig();return world.builder.zoneTool}
function syncCreativeSettings(){if(!$('#editMaterial'))return;$('#creativeReach').value=world.builder?.reach||12;const conf=creativeConfig();for(const[id,key]of [['editSize','size'],['editHeight','height'],['editMaterial','material'],['editShape','shape'],['editMask','mask'],['editSeed','seed']])$('#'+id).value=conf[key]??CT.defaultToolConfig()[key];$('#editPatternEnabled').checked=!!conf.patternEnabled;$('#volumeSettings').hidden=!['brush','selection'].includes(heldItem()?.kind);renderCreativePattern();}
function renderCreativePattern(){const conf=creativeConfig();conf.pattern??=CT.defaultToolConfig().pattern;const root=$('#editPatternRows');if(!root)return;root.replaceChildren();root.hidden=!conf.patternEnabled;for(const [index,row]of conf.pattern.entries()){let wrap=document.createElement('div');wrap.className='edit-pattern-row';let select=document.createElement('select');select.setAttribute('aria-label','Matériau du motif '+(index+1));for(let[id,label]of [['air','Air (retirer)'],...Object.entries(W.BLOCKS).map(([id,b])=>[id,b.name])]){let op=document.createElement('option');op.value=id;op.textContent=label;select.append(op)}select.value=row.material;select.onchange=e=>{row.material=e.target.value;queueSave()};let weight=document.createElement('input');weight.type='number';weight.min=0;weight.max=100;weight.step=1;weight.value=row.weight;weight.setAttribute('aria-label','Pourcentage '+(index+1));weight.onchange=e=>{row.weight=Number(e.target.value);queueSave();renderCreativePattern()};let remove=document.createElement('button');remove.textContent='×';remove.setAttribute('aria-label','Retirer le matériau '+(index+1));remove.onclick=()=>{conf.pattern.splice(index,1);queueSave();renderCreativePattern()};wrap.append(select,weight,remove);root.append(wrap)}const sum=conf.pattern.reduce((s,r)=>s+Number(r.weight||0),0);$('#editPatternTotal').textContent=conf.patternEnabled?'Total : '+sum+' %'+(sum===100?'':' · attendu : 100 %'):'';}
function sampleCreative(){const p=creativePoint(),{x,y}=creativeCoordinates(),portal=scene.pickPortalEditor(x,y,world.builder?.reach||12),id=portal||creativePick(),o=portal?map().objects.find(o=>o.id===portal):p.placedBlock||map().objects.find(o=>o.id===id),material=o?o.material:p.material??(p.block?W.blockAt(map(),p.block.x,p.block.y,p.block.z):(p.ground?'grass':null));if(o?.type==='portal'){assignSlot({kind:'object',type:'portal',portalShape:o.portalConfig?.shape||'circle',...(o.portalConfig?.sphereRadius?{sphereRadius:o.portalConfig.sphereRadius}:{}),yaw:(o.facing||0)*180/Math.PI,step:1});toast('Forme du portail équipée');return}if(o?.treeConfig&&o.treeGraph){assignSlot(makeTreeItem(o.treeConfig));toast('Type d’arbre équipé');return}if(material){assignSlot({kind:'block',material,w:o?.w||1,d:o?.d||1,h:o?.height||p.blockHeight||(p.block?W.blockSize(map(),p.block.x,p.block.y,p.block.z):1),yaw:(o?.facing||0)*180/Math.PI,step:1,shape:o?.blockForm||'box',...(['water','lava'].includes(material)?{liquidMode:o?.liquidMode==='volume'?'volume':'source',liquidStyle:normalizeLiquidStyle(material,o?.liquidStyle)}:{})});toast('Matériau équipé : '+W.BLOCKS[material].name)}else if(o){assignSlot({kind:'object',type:o.type,variant:o.variant,yaw:(o.facing||0)*180/Math.PI,step:1});toast('Élément équipé : '+o.name)}}
function useCreativeBrush(p,item,remove){if(![p.x,p.y,p.z].every(Number.isFinite)||!W.activeCell(map(),p.x,p.y))return;let box=CT.brushBox(p,item,remove);if(!box)return;const key=[box.x,box.y,box.z,remove].join(',');if(creativeStroke.seen.has(key))return;creativeStroke.seen.add(key);try{let changed=0;if(item.kind==='fogbrush'){const fog=new Set(map().fog);for(let y=box.y;y<box.y+box.d;y++)for(let x=box.x;x<box.x+box.w;x++){if(!W.activeCell(map(),x,y))continue;let k=W.cellKey(x,y);if(remove&&fog.delete(k))changed++;else if(!remove&&!fog.has(k)){fog.add(k);changed++}}if(changed)map().fog=[...fog]}else{if(item.operation==='terrain'){box.h=1;box.z=Math.floor(p.z)-(remove?1:0)}let plan=CT.planEdit(map(),box,item,remove);changed=CT.applyEdit(map(),plan);if(plan.skipped)$('#hint').textContent=plan.skipped+' positions protégées.'}if(changed){creativeStroke.changed=true;settleBlockActors();invalidate();creativeAimDirty=true;}}catch(error){toast(error.message)}}
function creativeZonePlan(remove=false){if(!creativeZone)throw Error('Définissez les coins A et B avec la baguette.');let box={...creativeZone,z:Math.floor(creativeZone.z),h:Math.max(1,Math.ceil(creativeZone.h))};return CT.planEdit(map(),box,world.builder.zoneTool||CT.defaultToolConfig(),remove)}
function editCreativeZone(apply=false,remove=false){try{const plan=creativeZonePlan(remove);$('#creativeEditReport').textContent=plan.count+' modifications prévues · '+plan.skipped+' éléments / positions protégés.';drawBrush={...plan.box,zone:true};schedule();if(apply&&plan.count){change(()=>{CT.applyEdit(map(),plan);settleBlockActors()});$('#creativeEditReport').textContent='Opération appliquée · Ctrl + Z pour annuler.'}}catch(error){$('#creativeEditReport').textContent=error.message;toast(error.message)}}
function initCreativeWorkbench(){
 $('#creativeReach').onchange=e=>{const n=Number(e.target.value);if(Number.isFinite(n)&&n>=3&&n<=32){world.builder.reach=n;queueSave();creativeAimDirty=true}};$('#inventoryLauncher').onclick=()=>toggleInventory(true);$('#enterCreative').onclick=captureCreative;$('#captureInventory').onclick=()=>toggleInventory(true);$('#resumeCreative').onclick=captureCreative;$('#zoneConfigure').onclick=()=>{assignSlot({kind:'selection',name:'Baguette de zone'});openCreativeSettings()};$('#settingsZone').onclick=()=>{if(heldItem()?.kind==='brush'){world.builder.zoneTool=structuredClone(creativeConfig());assignSlot({kind:'selection',name:'Baguette de zone'});queueSave()}creativeCategory='zone';inventoryKey='';renderInventory()};
 for(const [id,key]of [['editSize','size'],['editHeight','height'],['editMaterial','material'],['editShape','shape'],['editMask','mask'],['editSeed','seed']])$('#'+id).onchange=e=>{const conf=creativeConfig();let value=['size','height','seed'].includes(key)?Number(e.target.value):e.target.value;if(typeof value==='number'&&(!Number.isFinite(value)||value<1||value>(key==='seed'?999999:9))){syncCreativeSettings();return}conf[key]=value;queueSave();creativeAimDirty=true;};
 for(const id of ['editMaterial','editMask'])for(const [key,def]of Object.entries(W.BLOCKS)){let op=document.createElement('option');op.value=key;op.textContent=def.name;$('#'+id).append(op)}
 $('#editPatternEnabled').onchange=e=>{creativeConfig().patternEnabled=e.target.checked;queueSave();renderCreativePattern()};$('#editPatternAdd').onclick=()=>{const c=creativeConfig();c.pattern??=[];c.pattern.push({material:'stone',weight:0});queueSave();renderCreativePattern()};$('#editPatternExample').onclick=()=>{const c=creativeConfig();c.pattern=CT.defaultToolConfig().pattern;c.patternEnabled=true;syncCreativeSettings();queueSave()};
 $('#previewCreativeZone').onclick=()=>editCreativeZone();$('#applyCreativeZone').onclick=()=>editCreativeZone(true);$('#eraseCreativeZone').onclick=()=>editCreativeZone(true,true);
}

function placeCreativeFrame(p){if(!p.placedBlock){placeSurface(p);return}const n=p.normal;if(!n)return;let o=W.newObject('image',p.x-.425+n.x*.03,p.y-.425+n.y*.03,uid());Object.assign(o,{name:'Cadre · image à importer',w:.85,d:.85,height:.85,baseZ:p.z+n.z*.03,mountNormal:n,blocking:false,blocksSight:false});change(()=>{map().objects.push(o);selection=o.id});showPanel('inspectorPanel');$('#inspector-tab-appearance')?.click();}

function creativeTargetBox(p,id,x,y){
 const o=(id?map().objects.find(o=>o.id===id):null)||p.placedBlock;
 if(o){if(o.type==='tree'){const b=rayTreeBox(o,W.elevation(o,map()),scene.interactionRay(x,y),world.builder?.reach||12);return b?{x:b.x,y:b.y,z:b.baseZ,w:b.w,d:b.d,h:b.height,angle:0}:null}if(W.isSegment(o)){const b=W.bounds(o);return{x:b.x,y:b.y,z:W.elevation(o,map()),w:b.w,d:b.h,h:o.height||1,angle:0}}return{x:o.x,y:o.y,z:W.elevation(o,map()),w:o.w||1,d:o.d||1,h:o.height||1,angle:o.facing||0}}
 const b=CT.targetCell(p);return b&&W.activeCell(map(),b.x,b.y)?{...b,w:1,d:1,h:p.blockHeight??(p.block?W.blockSize(map(),b.x,b.y,b.z):1),angle:0}:null;
}

/* Command palette and MJ scene bookmarks. All actions use the live editor API. */
function prepareWorkspaceAction(){clearNavigationInput();if(document.pointerLockElement===canvas)document.exitPointerLock?.();closeContext()}
function openWorkspacePanel(id){
 if(viewMode!=='mj')return;
 prepareWorkspaceAction();
 if(inventoryOpen){creativeResume=false;inventoryOpen=false;renderCreative()}
 showPanel(id);
 if(id==='bookmarksPanel')workspaceUI?.renderBookmarks();
}
function openInventoryCategory(category){
 if(viewMode!=='mj')return;
 creativeCategory=category;inventoryKey='';toggleInventory(true);renderInventory();
}
function equipFromPalette(item){
 if(viewMode!=='mj')return;
 if(mode!=='build')setMode('build');
 creativeResume=false;inventoryOpen=false;
 assignSlot(item);
 toast('Équipé : '+C.itemName(item,world)+' · créneau '+(C.initBuilder(world).active+1));
}
function recallWorkspaceBookmark(item){
 if(viewMode!=='mj')return;
 const camera=cameraSnapshot(item.camera);if(!camera||!world.maps.some(m=>m.id===item.mapId)){toast('Cette carte ou cette vue n’est plus disponible.');return}
 prepareWorkspaceAction();stopMovement();if(mode!=='play')setMode('play');if(world.active!==item.mapId)switchMap(item.mapId);
 Object.assign(map().camera,camera,{followId:null,scout:{x:0,y:0,z:0},anchor:{...camera.fly}});
 queueSave();schedule();toast('Repère : '+item.name);
}
function workspaceCommands(bookmarks){
 const mj=viewMode==='mj',o=selected(),a=actor(),entries=[];
 const add=(label,group,run,shortcut='',detail='',keywords='',disabled=false)=>entries.push({label,group,run,shortcut,detail,keywords,disabled});
 const panel=(id,label,shortcut,keywords='')=>add(label,'Panneaux',()=>openWorkspacePanel(id),shortcut,'Ouvrir le panneau',keywords);
 const click=id=>()=>$('#'+id)?.click();
 add('Agrandir / réduire le plateau','Affichage',click('focusWorkspace'),'Alt M','Masquer les panneaux et les outils','plein écran focus');
 add('Recentrer la caméra','Caméra',click('fit'),'','Revenir au cadrage de référence','zoom position');
 add('Centrer sur la sélection','Caméra',click('focus'),'','Retrouver l’élément actif','focus',!o);
 add('Aide et raccourcis','Aide',click('helpButton'),'','Commandes du plateau','clavier');
 if(!mj){add('Revenir à la vue MJ','Vision',()=>setView('mj'),'Échap','Quitter la prévisualisation joueur');return entries}
 add('Sauvegarder la campagne','Campagne',click('save'),'Ctrl S','Enregistrement local','sauver enregistrer');
 add('Jouer','Plateau',()=>setMode('play'),'','Espace de jeu','déplacement');
 add('Construire','Atelier',()=>setMode('build'),'','Mode créatif','éditeur construire');
 add('Inventaire','Atelier',()=>openInventoryCategory('blocks'),'E','Blocs et objets','bibliothèque');
 panel('inspectorPanel','Propriétés de la sélection','Alt 1','inspecteur personnage décor');
 panel('layersPanel','Calques et groupes','Alt 2','objets architecture');
 panel('lightPanel','Réglages de scène','Alt 3','lumière météo lune soleil étoiles ombre graphismes');
 panel('effectsPanel','Effets de scène','Alt 4','sort magie');
 panel('journalPanel','Notes et jets de dés','Alt 5','journal d20');
 panel('bookmarksPanel','Repères de caméra','Alt 6','signet mémoriser lieu');
 add('Graphismes et performances','Affichage',()=>{openWorkspacePanel('lightPanel');$('#scene-tab-graphics')?.click()},'','FPS, textures et distance','lag qualité');
 add('Ciel, étoiles et lunes','Scène',()=>{openWorkspacePanel('lightPanel');$('#scene-tab-sky')?.click()},'','Ciel astral et anneaux','soleil nuit');
 add('Météo et saisons','Scène',()=>{openWorkspacePanel('lightPanel');$('#scene-tab-weather')?.click()},'','Pluie, neige et ambiance','vent');
 add('Gérer les cartes','Campagne',click('mapsButton'),'','Passages et dimensions','monde');
 add('Créer une carte','Campagne',click('createMapQuick'));
 add('Gérer le combat','Jeu',click('combatMode'),'','Initiative et participants','tour');
 add('Tour suivant','Jeu',click('nextTurn'),'','Combat en cours','initiative',!map().combat?.active);
 add('Voir avec le personnage actif','Vision',()=>{setView('selected');if(a)focusObject(a)},'','Prévisualisation joueur','contrôler',!a);
 add('Vision du groupe','Vision',()=>setView('party'),'','Prévisualisation du groupe','joueurs');
 add('Mesurer une distance','Plateau',()=>{if(mode!=='play')setMode('play');setTool('measure')});
 add('Afficher / masquer la grille','Affichage',()=>$('#grid').click(),'','Bascule de la grille');
 add('Afficher / masquer les noms','Affichage',()=>$('#names').click());
 add('Jour','Scène',click('day'),'','Éclairage de jour','midi soleil');
 add('Nuit','Scène',click('night'),'','Éclairage de nuit','minuit lune');
 add('Pinceau de brouillard','Atelier',()=>setTool('fog'),'','Gauche révèle · droit masque','fog révéler cacher');
 add('Étendre le terrain','Atelier',()=>setTool('extend'),'','Ajouter des chunks','carte agrandir');
 for(const [id,label]of [['doors','Portes'],['movement','Déplacement'],['decor','Décors'],['actors','Personnages'],['effects','Effets à placer'],['schemas','Schémas'],['tools','Outils'],['zone','Sélection de zone'],['settings','Réglages de l’outil']])add('Inventaire · '+label,'Atelier',()=>openInventoryCategory(id),'','Bibliothèque de construction');
 for(const m of world.maps)add(m.name,'Carte',()=>{if(world.active!==m.id)switchMap(m.id);else schedule()},'',m.width+' × '+m.height+' cases','ouvrir changer carte');
 for(const obj of map().objects.filter(W.character))add(obj.name,'Personnage',()=>{if(mode!=='play')setMode('play');selectObject(obj.id);focusObject(obj);showPanel('inspectorPanel')},'',W.TYPES[obj.type]+' · '+(obj.hp??0)+' PV','retrouver sélectionner');
 for(const obj of map().objects.filter(obj=>!W.character(obj)))add(obj.name||W.TYPES[obj.type]||'Décor','Élément de scène',()=>{selectObject(obj.id);focusObject(obj);showPanel('inspectorPanel')},'',W.TYPES[obj.type]||obj.type,'retrouver sélectionner');
 for(const b of bookmarks.filter(b=>world.maps.some(m=>m.id===b.mapId)))add(b.name,'Repère',()=>recallWorkspaceBookmark(b),'',world.maps.find(m=>m.id===b.mapId)?.name,'caméra signet lieu');
 for(const [material,def]of Object.entries(W.BLOCKS))add('Équiper : '+def.name,'Matériau',()=>equipFromPalette({kind:'block',material,w:1,d:1,h:1,yaw:0,step:1,shape:'box'}),'','Créneau actif',material+' bloc');
 return entries;
}
workspaceUI=mountWorkspace(document,{
 commands:workspaceCommands,prepare:prepareWorkspaceAction,isMJ:()=>viewMode==='mj',mode:()=>mode,bookmarkStorage:stress?.settingsStorage,
 maps:()=>world.maps,map,selection:selected,isCharacter:W.character,uid,toast,schedule,
 save:()=>$('#save').click(),panel:openWorkspacePanel,recall:recallWorkspaceBookmark,
 profile:id=>{if(viewMode!=='mj')return;change(()=>applyGraphicsProfile(map(),id));toast('Profil graphique appliqué.')},
 selectionLabel:o=>W.character(o)?(W.TYPES[o.type]+' · '+(o.hp??0)+' / '+(o.max??20)+' PV'):(W.TYPES[o.type]||o.type),
 focusSelection:()=>{const o=selected();if(o)focusObject(o)},
 controlSelection:()=>{const o=selected();if(W.character(o||{})){selectObject(o.id);setView('selected');focusObject(o)}}
});
if(innerWidth<=1120)$('#inspectorPanel').hidden=true;
syncPanels();
canvasHUD=mountCanvasHUD(document,{
 state:()=>({building:mode==='build'&&viewMode==='mj'&&!mjFollowing(),weather:viewMode==='mj'?environmentSettings(map()):null,player:playerHudData(),interaction:interactionHint,monitor:monitoredActors(),propertiesOpen:viewMode==='mj'&&!$('#inspectorPanel').hidden&&!document.body.classList.contains('workspace-focus'),propertiesId:inspectedVoxel?.map===map()?activationKey(inspectedVoxel.ref):selection,camera:{mode:map().camera.mode,follow:viewMode==='mj'&&map().camera.mode==='third',keyboard:$('#keyboardLayout').value||'auto',locked:document.pointerLockElement===canvas,angle:Math.round(W.mod(map().camera.angle,W.TAU)*180/Math.PI)},open:viewMode==='mj'&&inventoryOpen,category:creativeCategory,query:inventoryQuery,family:inventoryFamily,families:W.BLOCK_CATEGORIES,items:inventoryOpen&&!['zone','settings','trees'].includes(creativeCategory)?filteredInventory():[],slots:viewMode==='mj'?C.initBuilder(world).slots.map(canvasItem):[],active:C.initBuilder(world).active,canControl:!mjFollowing()&&!!actor(),selection:viewMode==='mj'&&!mjFollowing()&&mode==='play'&&!document.body.classList.contains('workspace-focus')&&selected()?{name:selected().name,meta:W.character(selected())?(W.TYPES[selected().type]+' · '+(selected().hp??0)+' PV'):(W.TYPES[selected().type]||selected().type),character:W.character(selected()),id:selected().id,pinned:monitorConfig(map()).ids.includes(selected().id),bars:W.character(selected())?W.displayBars({...selected(),showHealth:true}):[],body:bodyCondition(selected())}:null,context:contextState}),
 weatherAction:editWeather,weatherAdvanced:()=>{if(viewMode!=='mj')return;openWorkspacePanel('lightPanel');$('#scene-tab-weather')?.click()},
 closeProperties:()=>closePanel('inspectorPanel'),toggleMonitor,moveMonitor,collapseMonitor,selectMonitored:id=>{if(viewMode==='mj')selectObject(id)},portrait:id=>images.get(id),rotatePortrait:delta=>{if(viewMode==='mj'&&selected())turnPortrait(portraitAngle+delta)},
 cameraAction:id=>{if(id==='keyboard'){const e=$('#keyboardLayout'),m=['auto','azerty','qwerty'];e.value=m[(m.indexOf(e.value)+1)%3];e.onchange()}else if(id==='light')cyclePlayerLight();else if(id==='stopFollow'&&viewMode==='mj')chooseCamera();else if(id==='captureCamera'&&document.pointerLockElement===canvas)document.exitPointerLock?.();else if(['captureCamera','rotateLeft','rotateRight','zoomIn','zoomOut','fit','focus'].includes(id))$('#'+id).click();canvasHUD?.schedule()},
 toggle:()=>toggleInventory(),close:()=>toggleInventory(false),category:id=>{creativeCategory=id;inventoryQuery='';inventoryKey='';renderInventory()},search:q=>{inventoryQuery=q;renderInventory()},family:id=>{inventoryFamily=id;renderInventory()},equip:(item,index)=>assignSlot(item,index),slot:equipSlot,settings:openCreativeSettings,zone:equipZone,
 control:()=>{if(actor()){stopCreativeStroke();setView('selected');focusObject(actor())}},focus:()=>{if(selected())focusObject(selected())},inspect:()=>openWorkspacePanel('inspectorPanel'),deselect:deselectObject,controlSelection:()=>{const o=selected();if(W.character(o||{})){selectObject(o.id);setView('selected');focusObject(o)}},closeContext
});
syncDockState(document);
function applyLocal(){const s=preferences.get();$('#keyboardLayout').value=s.controls.layout;$('#performanceHud').hidden=!s.video.fps;performancePanel.configure(s.video);scene.setProfilerEnabled?.(s.video.profiler&&s.video.profilerGPU&&!performanceTrace.paused());canvasHUD?.schedule();schedule()}
function menuRows(tab){const s=preferences.get(),pct=v=>Math.round(v*100)+' %',set=(section,key,v)=>{if(section==='audio'){changeFeedback(key,v);if(key==='sound'&&v)gameAudio.unlock()}else{preferences.set(section,{[key]:v});applyLocal()}},toggle=(section,key,label)=>({id:key,label,type:'toggle',value:s[section][key],set:v=>set(section,key,v)}),range=(section,key,label,min,max,step,format=pct)=>({id:key,label,type:'range',value:s[section][key],min,max,step,format,set:v=>set(section,key,v)}),choice=(section,key,label,options)=>({id:key,label,type:'choice',value:s[section][key],options,set:v=>set(section,key,v)}),action=(id,label,value,run)=>({id,label,value,run,type:'action'});
if(tab===1)return [toggle('audio','sound','Son du jeu'),range('audio','volume','Volume général',0,1,.05),range('audio','effectsVolume','Volume des effets',0,1,.05),toggle('audio','ambience','Ambiances'),range('audio','ambienceVolume','Volume des ambiances',0,1,.05),range('audio','hearingScale','Distance d’audition',.5,2,.1,v=>v.toFixed(1)+' ×'),toggle('audio','soundTravel','Propagation sonore à distance'),action('test','Écouter une explosion','Tester',()=>{gameAudio.unlock();gameAudio.previewImpact({id:'blast',soundSize:'large'})})];
if(tab===2)return [choice('controls','layout','Disposition',[['auto','Auto'],['azerty','AZERTY'],['qwerty','QWERTY']]),range('controls','sensitivity','Sensibilité souris',.25,3,.05,v=>v.toFixed(2)+' ×'),toggle('controls','invertY','Inverser la souris verticale'),...ACTIONS.filter(([id])=>viewMode==='mj'||!['inventory','recipe','rotate','select'].includes(id)).map(([id,label])=>({id,label,type:'binding',value:controlLabel(id,s.controls)})),action('reset','Raccourcis par défaut','Réinitialiser',()=>{preferences.set('controls',{bindings:{}});clearNavigationInput();applyLocal()})];
if(tab===3)return [action('stressLab','Banc de stress isolé','Ouvrir',()=>{const u=new URL(location.href);u.search='?stress=1&run=0';writeStressGraphics(u.searchParams,'custom',s.video);window.open(u.href,'_blank','noopener')}),...['low','medium','high'].map((id,i)=>action('local-graphics-'+id,'Profil graphique personnel',['Faible','Moyen','Élevé'][i],()=>{preferences.set('video',localGraphicsPatch(id));applyLocal();toast('Réglages graphiques personnels appliqués.');})),toggle('video','shadowPacing','Ombres progressives au chargement'),toggle('video','profiler','Capture performances avancée'),action('profilerOpen','Panneau des graphiques','Afficher',()=>{performancePanel.show(true);$('#generalSettingsDialog').close()}),action('profilerExport','Export des diagnostics','JSON local',performancePanel.download),choice('video','resolution','Résolution du rendu 3D',RESOLUTION_OPTIONS),choice('video','effects','Qualité personnelle des effets',[['auto','Selon la carte'],['adaptive','Adaptative'],['minimal','Minimum'],['low','Basse'],['balanced','Équilibrée'],['high','Haute'],['ultra','Ultra']]),choice('video','portalQuality','Qualité maximale des portails',PORTAL_QUALITY_OPTIONS),toggle('video','portalAdaptive','Adaptation automatique des portails'),choice('video','portalTargetFps','FPS cibles des portails',[[30,'30 FPS'],[50,'50 FPS'],[60,'60 FPS']]),choice('video','waterReflection','Intensité des reflets (visuel)',[['0','0 % · Désactivés'],['25','25 % · Très faibles'],['50','50 % · Faibles'],['75','75 % · Modérés'],['100','100 % · V4 actuelle'],['150','150 % · Renforcés'],['200','200 % · Très forts']]),choice('video','waterReflectionMethod','Technique des reflets (MJ)',[['planar','Miroir · décor hors champ (coût supplémentaire)'],['ssr-ray','SSR · un rendu, limité à l’écran'],['sspr','SSPR · reprojection écran']]),choice('video','waterDecor','Qualité / coût des reflets (MJ)',[['off','Désactivés · ciel seul'],['soft','Doux · économique'],['balanced','Équilibrés · recommandé'],['mirror','Miroir · haute qualité'],['extreme','Extrême · benchmark']]),choice('video','waterReflectionSharpness','Netteté des reflets',[['auto','Selon le mode'],['soft','Floue'],['standard','Standard'],['sharp','Nette'],['crisp','Très nette']]),choice('video','lod','Distance des LOD automatiques',[['0.5','Économie · 50 %'],['1','Normale · 100 %'],['1.5','Élevée · 150 %'],['2','Très élevée · 200 %'],['3','Ultra · 300 %'],['max','Sans réduction automatique']]),choice('video','forestLOD','LOD végétation',[['extreme','Extrême · 2 volumes fixes'],['low','Bas · 4 volumes fixes'],['normal','Normal · progressif / voxels mixtes au loin'],['high','Élevé · détail renforcé'],['max','Maximal · LOD désactivé (voxels exacts)']]),choice('video','forestClusters','Rendu forêt distante (exp.)',[['off','Classique'],['256','Clusters · 256 cases'],['128','Clusters · 128 cases'],['64','Clusters · 64 cases'],['hierarchical','Hiérarchique · 128 à 1024 cases'],['adaptive','Adaptatif · LOD écran (remplace qualité distante)']]),choice('video','blockMesh','Rendu des blocs (exp.)',[['classic','Classique · faces individuelles'],['greedy','Fusion · faces coplanaires']]),choice('video','terrainMesh','Terrain naturel distant (exp.)',[['classic','Classique'],['greedy','Fusion · surfaces coplanaires']]),choice('video','terrainOcclusion','Occlusion du relief (exp.)',[['off','Désactivée'],['on','Activée · surfaces opaques']]),choice('video','horizon','Horizon LOD (vue MJ)',[['off','Désactivé'],['16','16 chunks · 256 cases'],['32','32 chunks · 512 cases'],['64','64 chunks · 1 024 cases'],['128','128 chunks · 2 048 cases']]),choice('video','shadowDistance','Distance des ombres du soleil',[['near','Proche uniquement'],['128','128 cases'],['256','256 cases'],['512','512 cases'],['1024','1 024 cases'],['2048','2 048 cases'],['visible','Toute la distance visible']]),choice('video','treePreview','Aperçu de plantation',[['light','Léger (recommandé)'],['full','Comme le rendu final']]),toggle('video','fps','Compteur FPS'),toggle('video','profilerGPU','Mesures GPU (si disponibles)'),toggle('video','profilerPhases','Graphiques et phases CPU'),toggle('video','profilerStreaming','Graphiques chunks / workers / LOD'),toggle('video','profilerRendering','Graphiques rendu / ombres / transferts'),toggle('video','profilerResources','Graphiques mémoire / ressources'),toggle('video','profilerSpikes','Journal des pics et tâches longues'),choice('video','profilerHistory','Fenêtre des graphiques',[['15','15 secondes'],['30','30 secondes'],['60','60 secondes']]),choice('video','profilerSpike','Seuil des frames lentes',[['16.7','16,7 ms · 60 Hz'],['25','25 ms'],['33.3','33,3 ms · 30 Hz'],['50','50 ms'],['100','100 ms']]),action('profilerPause','Capture du profiler',performanceTrace.paused()?'Reprendre':'Mettre en pause',()=>{if(s.video.profiler)performancePanel.pause()}),action('profilerReset','Historique du profiler','Effacer',performancePanel.reset)];
if(tab===4)return [toggle('audio','shake','Secousses caméra'),range('audio','shakeScale','Intensité des secousses',0,1,.05)];
if(tab===5)return viewMode==='mj'?[...['fast','balanced','high'].map((id,i)=>action(id,'Profil graphique partagé',['Rapide','Équilibré','Haute qualité'][i],()=>{if(viewMode==='mj')change(()=>applyGraphicsProfile(map(),id))}))]:[action('light','Lampe personnelle','Changer',cyclePlayerLight)];
return [toggle('audio','sound','Son du jeu'),toggle('video','fps','Compteur FPS'),...(viewMode==='mj'&&!stress?[action('stressMain','Stress test isolé','Lancer',()=>window.open(new URL('./index.html?stress=1&run=0&graphics=medium',location.href).href,'_blank','noopener'))]:[]),action('resume','Retour au jeu','Reprendre',()=>$('#generalSettingsDialog').close())]}
settingsMenu=mountSettings($('#generalSettingsDialog'),{mj:()=>viewMode==='mj',rows:menuRows,bind:(id,code)=>{clearNavigationInput();return preferences.bind(id,code)},open(){clearNavigationInput();endDrag(true);if(document.pointerLockElement===canvas)document.exitPointerLock?.()},close(){clearNavigationInput();canvas.focus({preventScroll:true});schedule()}});
$('#generalSettingsButton').onclick=()=>settingsMenu.show();applyLocal();

for(const [id,key]of [['throwRange','range'],['throwSpeed','speed']])$('#'+id).onchange=e=>{const item=heldItem(),n=Number(e.target.value);if(item?.kind==='throw'&&Number.isFinite(n)){item[key]=key==='range'?Math.max(0,n):W.clamp(n,.1,300);queueSave();creativePreview()}};


// The MJ editor remains the only persistent writer. Replay numbered fixed
// input ticks during network sync, independent of the MJ's render/visibility.
{
 const walkAcks=new Map(),remoteCollision=createWalkCollisionIndex();let changed=false,batchCursor=0,lastMotionAt=-Infinity,dirtySince=0,lastMotionSave=-Infinity,lightsPending=false,lastLightRefresh=-Infinity;
 const current=()=>map().combat?.active?combatants()[world.turn]?.id:null;
 const permitted=(c,m=map())=>c.mapId===m.id?remoteCollision.actors(m).find(o=>o.id===c.actorId&&canControlHero(m,o,current())):null;
 function finishWalks(){remotePresentation.reset();liveImpactMap=null;liveImpactFeed.clear();if(lightsPending){lightsPending=false;lights=null;dirty=true;lightCache.clear();}if(changed||lastMotionSave>lastFullSaveAt){changed=false;lastMotionSave=-Infinity;save();}}
 function commands(list,invites,batches){
  const m=map(),assignments=new Map(invites.filter(g=>g.map_id===m.id&&g.actor_id).map(g=>[g.id,g.actor_id]));
  for(const [id,a]of walkAcks)if(assignments.get(id)!==a.actorId||a.mapId!==m.id||m.combat?.active){walkAcks.delete(id);remotePresentation.remove(a.actorId);}
  let mutated=false;
  const deadline=performance.now()+4;let processed=0;
  const incoming=batches||[],offset=incoming.length?batchCursor++%incoming.length:0;
  for(let i=0;i<incoming.length;i++){
   const c=incoming[(i+offset)%incoming.length];
   if(assignments.get(c.guestId)!==c.actorId)continue;
   const o=permitted(c,m),before=o?actorRenderPose(o,m):null,poses=[];let a=walkAcks.get(c.guestId);
   if(!a||a.stream!==c.stream){a={guestId:c.guestId,actorId:c.actorId,mapId:c.mapId,stream:c.stream,ack:c.ack||0,motion:walkMotion(c.motion,c.actorId)};walkAcks.set(c.guestId,a);}
   for(const frame of c.frames){
    if(frame.seq<=a.ack)continue;if(frame.seq!==a.ack+1||processed&&performance.now()>=deadline)break;processed++;
    if(o&&!m.combat?.active&&document.body.dataset.worldLoading!=='true'&&moving?.actor!==o&&!portalFalls.has(o)){
     if(applyWalkFrame(m,o,frame,a.motion,remoteCollision)){mutated=true;if(o.light||o.blocksSight)lightsPending=true;}poses.push(actorRenderPose(o,m));
    }else a.motion=walkMotion({},c.actorId);
    a.ack=frame.seq;
   }
   if(o&&before&&poses.length)remotePresentation.pushBatch(m,o.id,before,poses,performance.now());
  }
  for(const c of list||[]){if(assignments.get(c.guestId)!==c.actorId||document.body.dataset.worldLoading==='true')continue;const o=permitted(c,m);if(!o)continue;
   if(c.kind==='portal'&&m.combat?.active&&!moving&&!pathPending&&W.levelOf(o)===(m.editLevel||0)){
    const portal=m.objects.find(p=>p.id===c.portalId&&p.type==='portal'&&p.target===m.id);if(portal)beginPortalMove(o,portal,{remote:true});
   }else if(c.kind==='move'&&m.combat?.active&&!moving&&!pathPending&&W.levelOf(o)===(m.editLevel||0)&&validPoint(c.point)&&Math.hypot(c.point.x-o.x,c.point.y-o.y)<17){
    const dest={x:Math.floor(c.point.x),y:Math.floor(c.point.y),z:c.point.z},path=W.findPath(m,o,dest);if(path.length>1&&path.length<=24)beginMove(o,dest,null,false,path,true);
   }
  }
  const now=performance.now();if(mutated){if(!changed)dirtySince=now;changed=true;lastMotionAt=now;if(viewMode!=='mj'||!lights)dirty=true;schedule();}
  if(lightsPending&&(viewMode!=='mj'||now-lastLightRefresh>=100||now-lastMotionAt>=100)){lastLightRefresh=now;lightsPending=false;lights=null;dirty=true;lightCache.clear();schedule();}
  // Avoid serializing a huge world several times per second while walking.
  // A quiet stop saves promptly; continuous motion has a bounded checkpoint.
  if(changed&&(now-lastMotionAt>=250||now-dirtySince>=2500)){lastMotionSave=now;changed=false;queueSave();}
 }
 livePlay=mountPlayHost({project:globalThis.brumesProject,getState:()=>({map:map(),maps:world.maps,actors:remoteCollision.actors(map()),stamp:[terrainEpoch,map().blockRevision||0,map().buildRevision||0,map().forestRevision||0].join(':'),current:current(),round:world.round||1,walkAcks:[...walkAcks.values()],impacts:liveImpactsForSync()}),onCommands:commands,onStop:()=>{finishWalks();livePings=[];pingArmed=false;$('#playPingButton').classList.remove('active');schedule();},onPings:(pings,id)=>{if(livePingMap!==id)livePings=[];livePingMap=id;livePings=mergePings(livePings,pings);if(livePings.length)schedule();}});
 if(livePlay){$('#playPingButton').hidden=false;$('#playPingButton').onclick=()=>{if(!livePlay.running){toast('Ouvrez la session Joueurs pour partager des pings.');return;}if(document.pointerLockElement===canvas)document.exitPointerLock?.();pingArmed=!pingArmed;$('#playPingButton').classList.toggle('active',pingArmed);toast(pingArmed?'Cliquez un point du monde pour le signaler.':'Ping annulé.');};window.addEventListener('keydown',e=>{if(e.code==='Escape'&&pingArmed){pingArmed=false;$('#playPingButton').classList.remove('active');}});}
}


// The macro adapter is opt-in. It drives the real editor transactions,
// portal handoff, render loop, impact queue, undo and worker storage.
// It never obtains a reference to a normal campaign.
if(stress){
 const {mountStressMacro,playStressPath}=await import('./stress-macro.mjs');
 const {sampleGeneratedTerrain}=await import('./terrain-generator.mjs');
 const {portalBasis}=await import('./portals.mjs');
 const {applyWeatherPreset}=await import('./weather-presets.mjs');
 const requireStress=()=>{if(!globalThis.brumesStress||globalThis.brumesWorldStorage?.kind!=='stress')throw Error('Banc de stress non isolé');};
 const checkAbort=signal=>{requireStress();if(signal?.aborted||document.hidden)throw Error('Stress test arrêté ou onglet masqué');};
 function frame(signal){
  checkAbort(signal);schedule();
  return new Promise((resolve,reject)=>{
   let raf=0;const cleanup=()=>signal?.removeEventListener('abort',cancel);
   const cancel=()=>{cancelAnimationFrame(raf);cleanup();reject(Error('Stress test arrêté'));};
   signal?.addEventListener('abort',cancel,{once:true});raf=requestAnimationFrame(()=>{cleanup();try{checkAbort(signal);resolve();}catch(e){reject(e);}});
  });
 }
 async function waitFor(test,timeout,signal,message){const end=performance.now()+timeout;while(!test()){checkAbort(signal);if(performance.now()>=end)throw Error(message);await frame(signal);}}
 const waitReady=signal=>waitFor(()=>!worldLoading.pending()&&scene.worldReady(map()),90000,signal,'Carte non prête après 90 s : '+map().name);
 function pose(position,target){
  requireStress();const c=map().camera,dx=target.x-position.x,dy=target.y-position.y,dz=target.z-position.z,length=Math.hypot(dx,dy,dz)||1;
  c.mode='fly';c.followId=null;c.fly={...position};c.anchor={...position};c.angle=Math.atan2(-dx,-dz)-Math.PI/4;c.tilt=W.clamp(-dy/length,-.995,.995);c.roll=0;creativeAimDirty=true;schedule();
 }
 async function cross(id,signal){
  requireStress();const source=map(),o=source.objects.find(p=>p.id===id&&p.type==='portal'),dest=o&&resolvePortalDestination(world,source,o,W);
  if(!dest?.target)throw Error('Destination de portail invalide : '+id);
  const f=portalFrame(source,o,W),back=portalBasis(f).back,at=d=>({x:f.x+back.x*d,y:f.y+back.y*d,z:f.z+back.z*d});
  const temporary=!!o.portalConfig?.riftUntil,approachFrames=temporary?8:stress.profile==='quick'?8:60,approachStart=temporary?1.3:8;
  await playStressPath({now:()=>performance.now(),frame},approachFrames,temporary||stress.profile==='quick'?400:2000,signal,(i,n)=>pose(at(approachStart-(approachStart-.5)*i/(n-1)),f));
  const start=performance.now(),diagnostic={handoff:null};let result,waitingFrames=0;
  do{
   checkAbort(signal);if(map()!==source)throw Error('Carte source modifiée pendant l’approche');
   const c=source.camera,previous={...c.fly};Object.assign(c.fly,at(-.5));
   result=tryFlyPortal(previous,c.fly,c,performance.now(),diagnostic);if(result==='blocked'||!result)throw Error('Franchissement refusé : '+id);
   if(result==='waiting'){waitingFrames++;if(performance.now()-start>15000){setPendingFlyPortal(null);throw Error('Portail bloqué en attente : '+id);}await frame(signal);}
  }while(result==='waiting');
  if(map()!==dest.target)throw Error('Mauvaise destination : '+id);
  const exit=dest.linked?portalFrame(dest.target,dest.linked,W):null,p=map().camera.fly;
  if(!p||![p.x,p.y,p.z].every(Number.isFinite)||exit&&Math.hypot(p.x-exit.x,p.y-exit.y,p.z-exit.z)>4)throw Error('Position d’arrivée invalide : '+id);
  const waitMs=performance.now()-start;await frame(signal);await waitReady(signal);return {portal:id,source:source.id,target:dest.target.id,result,handoff:diagnostic.handoff,waitingFrames,waitMs,readyMs:performance.now()-start};
 }
 function edit(kind,p,material){
  requireStress();const m=map();remember();const token=kind==='place'?null:scene.beginRemovalEdit(m,terrainEpoch);
  const changes={voxels:[],objects:[],ground:0,groundColumns:[],addedVoxels:[]};let changed=false;
  if(kind==='dig'){
   changed=W.digGround(m,p.x,p.y);if(changed){changes.ground=1;changes.groundColumns=[W.cellKey(p.x,p.y)];}
  }else if(kind==='remove'){
   const base=W.blockBase(m,p.x,p.y,p.z);if(base!==null){changes.voxels=[W.cellKey(p.x,p.y)+','+base];changed=W.setBlock(m,p.x,p.y,base,null);}
  }else changed=W.setBlock(m,p.x,p.y,p.z,material);
  if(!changed)throw Error('Modification de test refusée : '+kind+' '+JSON.stringify(p));
  invalidate({added:[],removed:[]},true);settleBlockActors(false);
  if(token)scene.finishRemovalEdit(m,terrainEpoch,token,changes);
  queueSave();refresh();
 }
 function firePortal(id){
  const m=map(),o=m.objects.find(p=>p.id===id);if(!o)throw Error('Portail projectile absent');const f=portalFrame(m,o,W),b=portalBasis(f).back;
  pose({x:f.x+b.x*6,y:f.y+b.y*6,z:f.z+b.z*6},f);
  const from={x:f.x+b.x*5,y:f.z+b.z*5,z:f.y+b.y*5},direction={x:-b.x,y:-b.z,z:-b.y};
  if(!throwQueue.fire(m,true,from,direction,{...THROW_ITEMS[0],destroy:true,damageStrength:8,power:4,range:32,speed:45,impactDelay:0},W,performance.now()))throw Error('Tir de test refusé');schedule();
 }
 // Exercise the real ray/impact queue with the catalog's own settings.
 async function fireCatalog(preset,signal){
  requireStress();checkAbort(signal);const m=map();if(m.id!=='stress-arena')throw Error('Catalogue hors arène');
  const item=THROW_ITEMS.find(i=>i.preset===preset);if(!item||throwConfig(item).portalTransfer)throw Error('Recette de test invalide : '+preset);
  await api.waitEffects(signal);const marker={x:6,y:70,z:0},before=W.blockAt(m,marker.x,marker.y,marker.z),visuals=impactVisualSubmissions,revision=m.blockRevision||0,ground=W.groundAt(m,32,72);
  pose({x:32.5,y:8,z:72.5},{x:32.5,y:0,z:72.5});await frame(signal);
  const at=performance.now(),ray={map:m,origin:{x:32.5,y:72.5,z:8},direction:{x:0,y:0,z:-1}};
  if(!fireThrowRay(ray,{...item,destroy:false,debrisEnabled:false},undefined,at,true))throw Error('Lancer catalogue refusé : '+preset);
  await api.waitEffects(signal);await frame(signal);
  if(impactVisualSubmissions<=visuals||W.blockAt(m,marker.x,marker.y,marker.z)!==before||(m.blockRevision||0)!==revision||W.groundAt(m,32,72)!==ground)throw Error('Effet absent ou terrain modifié : '+preset);
  return {preset,at,confirmedAt:performance.now(),visualSubmissions:impactVisualSubmissions-visuals};
 }
 async function castStressVolume(signal){
  requireStress();checkAbort(signal);const source=map();if(source.id!=='stress-arena'||activeTemporaryRift(source))throw Error('Sphère hors arène');
  const item={...THROW_ITEMS.find(i=>i.preset==='rift-transfer'),riftVolume:true,riftVolumeShared:false,riftVolumeRadius:10,riftVolumeDuration:25,riftVolumeOutgoing:true,riftVolumeProtect:true};
  pose({x:32.5,y:12,z:68.5},{x:32.5,y:0,z:76.5});await frame(signal);
  const at=performance.now();try{
   if(!fireThrowRay({map:source,origin:{x:32.5,y:68.5,z:12},direction:{x:0,y:8,z:-12}},item,undefined,at,true))throw Error('Projectile sphérique refusé');
   await waitFor(()=>rift.ready&&rift.spherical,20000,signal,'Capture sphérique non prête');
   const v=rift.visual(source,performance.now()),c=v.center,d=v.target.fly,r=v.radius;
   if(r!==10||!(scene.stats().riftVolumeCaptures>0))throw Error('Capture sphérique absente');
   const mid={x:c.x,y:c.y+1,z:c.z},near={x:c.x,y:c.y+r-.2,z:c.z},outside={x:c.x,y:c.y+r+.2,z:c.z};
   // Stress-only camera probe: observe the exterior without triggering transit.
   pose(outside,c);await frame(signal);const exterior=scene.debug().scene.getObjectByName('Surface dimensionnelle sphérique');if(!exterior?.visible)throw Error('Vue extérieure absente');
   pose({x:c.x,y:c.y+r*2,z:c.z},c);await frame(signal);
   const corona=scene.debug().scene.getObjectByName('Halo gravitationnel sphérique');
   if(!corona?.visible||!corona.material.depthTest||corona.material.depthWrite)throw Error('Halo gravitationnel absent ou profondeur incorrecte');
   pose(mid,{x:mid.x+1,y:mid.y,z:mid.z});await frame(signal);if(corona.visible)throw Error('Halo extérieur visible depuis intérieur');const interior=scene.debug().scene.getObjectByName('Vue intérieure sphérique');if(!interior?.visible||!interior.material.depthTest||!interior.material.depthWrite)throw Error('Vue intérieure sans profondeur');if(!rift.opened())throw Error('Sphère fermée avant la sortie');
   pose(near,{x:near.x+1,y:near.y,z:near.z});await frame(signal);await waitFor(()=>rift.ready,5000,signal,'Capture perdue');
   const optical=scene.stats(),captures=optical.riftVolumeCaptures;
   if(!(optical.riftVolumeRemoteFar>0)||Math.max(source.width,source.height)>64&&!(optical.riftVolumeHorizon>64))throw Error('Horizon sphérique distant absent');
   if(optical.riftVolumeSpatialReady!==1||!(optical.riftVolumePixels>0)||!Number.isFinite(optical.riftVolumeCaptureCpuMs))throw Error('Télémétrie sphérique absente');
   const crossing=rift.tryMove(source,near,outside,performance.now(),source.camera);if(!crossing?.crossing)throw Error('Sortie sphérique refusée');
   if(!crossing.seamless||rift.busy()||rift.active)throw Error('Franchissement non continu');finishRift(crossing);await frame(signal);await waitReady(signal);
   const p=source.camera.fly;if(Math.hypot(p.x-d.x,p.y-(d.y+r+.2),p.z-d.z)>.1)throw Error('Translation de la paroi incorrecte');
   if(scene.debug().scene.getObjectByName('Portail sphérique immersif')?.visible)throw Error('Sphère encore visible après translation');
   // A second, airborne cast exercises the optional retained aperture.
   const airAt=performance.now(),air={x:32.5,y:60,z:68.5};
   pose(air,{x:air.x+1,y:air.y,z:air.z});await frame(signal);
   const persistentItem={...item,range:12,speed:100,riftVolumeRadius:5,riftVolumePersist:true,riftVolumeIncoming:true,riftVolumeShared:true};
   if(!fireThrowRay({map:source,origin:{x:air.x,y:air.z,z:air.y},direction:{x:1,y:0,z:0}},persistentItem,undefined,airAt,true))throw Error('Projectile aérien refusé');
   await waitFor(()=>rift.ready&&rift.persistent&&rift.phase==='preview',20000,signal,'Sphère aérienne non prête');
   const av=rift.visual(source,performance.now());if(av.target.fly.y<59||av.center.y!==60)throw Error('Destination aérienne incorrecte');
   const airNear={x:air.x,y:air.y+4.8,z:air.z},airOut={x:air.x,y:air.y+5.2,z:air.z};
   pose(airNear,{x:airNear.x+1,y:airNear.y,z:airNear.z});await frame(signal);await waitFor(()=>rift.ready,5000,signal,'Capture aérienne perdue');
   const before=rift.remaining(performance.now()),pass=rift.tryMove(source,airNear,airOut,performance.now(),source.camera);
   if(!pass?.seamless||!pass.persistent||!rift.active||!rift.detached)throw Error('Sphère persistante détruite');
   finishRift(pass);await frame(signal);await waitReady(signal);
   const shared=activeTemporaryRift(source);if(!shared?.portalConfig?.riftSphere||shared.portalConfig.viewAccess!=='all')throw Error('Sphère non publiée');
   const viewer=(id,dx)=>Object.assign(W.newObject('hero',air.x-.5+dx,air.z-.5,id),{voxelZ:air.y-1.6,level:source.editLevel||0});
   const va=createPortalPlayerViews().collect(world,source,viewer('stress-sphere-a',-1)).get(shared.id),vb=createPortalPlayerViews().collect(world,source,viewer('stress-sphere-b',1)).get(shared.id);
   if(!va||!vb||va.map===source||vb.map===source||va.map===vb.map)throw Error('Vues joueurs non isolées');
   const retained=rift.visual(source,performance.now());if(!retained||retained.center.x!==air.x||retained.center.y!==air.y||retained.center.z!==air.z||rift.remaining(performance.now())>before)throw Error('Ancrage ou durée de la sphère modifié');
   pose(airOut,air);await frame(signal);await waitFor(()=>rift.ready,5000,signal,'Sphère persistante non visible');
   if(!scene.debug().scene.getObjectByName('Surface dimensionnelle sphérique')?.visible)throw Error('Surface persistante absente');
   const airWaitMs=performance.now()-airAt;cancelRift();await frame(signal);
   const pairItem=C.PORTAL_ITEMS.find(i=>i.sphereRadius),pair=(id,x)=>{const o=configureNewPortal(W.newObject('portal',x-.5,68,id),pairItem);o.baseZ=55;o.group=source.groups.find(g=>g.visible!==false&&!g.locked)?.id||source.groups[0].id;o.level=source.editLevel||0;o.target=source.id;return o;};
   const pa=pair('stress-linked-sphere-a',32.5),pb=pair('stress-linked-sphere-b',48.5);pa.targetPortal=pb.id;pb.targetPortal=pa.id;
   source.objects.push(pa,pb);temporaryRiftChanged(source);
   try{
    const ca={x:32.5,y:60,z:68.5},cb={x:48.5,y:60,z:68.5};
    const start={...ca,x:ca.x-6},end={...ca,x:ca.x-4};
    pose(start,ca);await frame(signal);await waitFor(()=>scene.stats().riftVolumeSpatialReady===1,20000,signal,'Sphère permanente non prête');
    const exit=flyPortalCrossing(world,source,start,end,0,W);if(exit?.linked!==pb||Math.abs(exit.position.x-(cb.x-4))>.01)throw Error('Liaison sphérique permanente incorrecte');
    const actual=source.camera.fly;Object.assign(actual,end);if(tryFlyPortal(start,actual,source.camera,performance.now())!=='crossed'||Math.abs(actual.x-(cb.x-4))>.01)throw Error('Franchissement réel caméra sphérique refusé');await frame(signal);
    const back=flyPortalCrossing(world,source,{...cb,x:cb.x-4},{...cb,x:cb.x-6},0,W);if(back?.linked!==pa)throw Error('Retour sphérique permanent incorrect');
    const backStart={...cb,x:cb.x-4},backEnd={...cb,x:cb.x-6};Object.assign(source.camera.fly,backEnd);if(tryFlyPortal(backStart,source.camera.fly,source.camera,performance.now())!=='crossed'||Math.abs(source.camera.fly.x-(ca.x-6))>.01)throw Error('Retour réel caméra sphérique refusé');
    pa.portalConfig.sphereCrossingMode='exit';temporaryRiftChanged(source);
    pose(start,ca);await frame(signal);Object.assign(source.camera.fly,end);
    if(tryFlyPortal(start,source.camera.fly,source.camera,performance.now())!==false||Math.abs(source.camera.fly.x-end.x)>.01)throw Error('Entrée libre V7.2 refusée');
    Object.assign(source.camera.fly,start);
    if(tryFlyPortal(end,source.camera.fly,source.camera,performance.now())!=='crossed'||Math.abs(source.camera.fly.x-(cb.x-6))>.01)throw Error('Sortie V7.2 refusée');
    pa.portalConfig.sphereCrossingMode='both';delete pa.targetPortal;pa.spawnX=Math.floor(cb.x);pa.spawnY=Math.floor(cb.z);pa.spawnZ=cb.y;temporaryRiftChanged(source);
    pose(start,ca);await frame(signal);await waitFor(()=>scene.stats().riftVolumeSpatialReady===1,20000,signal,'Sphère à coordonnées non prête');
    Object.assign(source.camera.fly,end);
    if(tryFlyPortal(start,source.camera.fly,source.camera,performance.now())!=='crossed'||Math.abs(source.camera.fly.x-(cb.x-4))>.01)throw Error('TP sphérique à coordonnées refusé');
    pa.spawnFacing=Math.PI/2;temporaryRiftChanged(source);
    pose(start,ca);await frame(signal);await waitFor(()=>scene.stats().riftVolumeSpatialReady===1,20000,signal,'Sphère orientée non prête');
    const stableAt=performance.now();while(performance.now()-stableAt<1500){await frame(signal);if(scene.stats().riftVolumeSpatialReady!==1)throw Error('Vue sphérique disparue après publication');}
    const originalAngle=source.camera.angle;Object.assign(source.camera.fly,end);
    if(tryFlyPortal(start,source.camera.fly,source.camera,performance.now())!=='crossed'||Math.hypot(source.camera.fly.x-cb.x,source.camera.fly.z-(cb.z-4))>.01||Math.abs(Math.sin(source.camera.angle-originalAngle+Math.PI/2))>.01)throw Error('TP sphérique orienté refusé');
    pa.targetPortal=pb.id;delete pa.spawnX;delete pa.spawnY;delete pa.spawnZ;delete pa.spawnFacing;temporaryRiftChanged(source);
    pose({...cb,x:cb.x+6},cb);await frame(signal);await waitFor(()=>scene.stats().riftVolumeSpatialReady===1,20000,signal,'Retour sphérique non rendu');
    // Isolated simulation queue on the live stress terrain: no permanent
    // destruction, no changes to the main throw queue or campaign.
    const shots=createThrowQueue('stress-sphere'),shotFrom={x:start.x,y:start.z,z:start.y},shotDirection={x:1,y:0,z:0};
    const shotItem={...THROW_ITEMS.find(i=>!i.portalTransfer),speed:100,range:8,impactDelay:0,destroy:false};
    for(const kind of ['projectile','spell'])for(const allowed of [false,true]){
     pa.portalConfig.passProjectiles=kind==='projectile'&&allowed;pa.portalConfig.passOffensiveSpells=kind==='spell'&&allowed;
     if(!shots.fire(source,true,shotFrom,shotDirection,{...shotItem,portalTravelKind:kind},W,0))throw Error('Tir sphérique refusé au départ');
     const events=shots.advance(source,true,20,()=>{throw Error('Impact inattendu pendant la traversée de stress');},{world});
     if(allowed){const flight=events.find(e=>e.phase==='flight');if(!flight?.id.includes(':portal1')||Math.abs(flight.position.x-(cb.x-4))>.01)throw Error('Tir sphérique non téléporté : '+kind);}
     else if(shots.size||events.length)throw Error('Autorisation de tir sphérique contournée : '+kind);
     shots.clear();
    }
    const observedActor=W.newObject('npc',cb.x-.5,cb.z-.5,'stress-sphere-observed');observedActor.voxelZ=Math.min(cb.y-.9,W.maxBlockHeight(source)-2);observedActor.level=source.editLevel||0;observedActor.group=pa.group;source.objects.push(observedActor);
    try{
     Object.assign(pa.portalConfig,{viewMode:'observe',followActorId:observedActor.id,followActorMap:source.id,followCutaway:true});delete pa.targetPortal;delete pa.target;pb.portalConfig.enabled=false;temporaryRiftChanged(source);
     pose(start,ca);await frame(signal);await waitFor(()=>scene.stats().riftVolumeSpatialReady===1,20000,signal,'Sphère d’observation non prête');
     observedActor.x+=1;await frame(signal);await waitFor(()=>scene.stats().riftVolumeSpatialReady===1,20000,signal,'Personnage suivi non rendu après mouvement');
     const actorCenter=W.center(observedActor),point={x:actorCenter.x,y:actorCenter.y,z:W.elevation(observedActor,source)+.9};
     if(!blockEffectQueue.impact(source,point,{...shotItem,preset:'fire',layers:[{kind:'fire',duration:3,color:'#ff6600'}],soundEnabled:false,shakeEnabled:false},W,performance.now()))throw Error('Effet visuel de stress refusé');
     await waitFor(()=>scene.stats().riftVolumeEffectEvents>0&&scene.stats().riftVolumeEffectEntries>0,2500,signal,'Effet absent de la capture sphérique');
    }finally{source.objects=source.objects.filter(o=>o!==observedActor);temporaryRiftChanged(source);}
   }finally{source.objects=source.objects.filter(o=>o!==pa&&o!==pb);temporaryRiftChanged(source);await frame(signal);}
   return {linkedSpheres:true,linkedSphereActualTransit:true,linkedSphereFreeEntry:true,linkedSphereCoordinates:true,linkedSphereOrientation:true,linkedSphereStable1500:true,linkedSphereProjectiles:true,linkedSphereObservation:true,linkedSphereEffects:true,radius:r,crossed:true,removedOnExit:true,interior:true,exterior:true,seamless:true,localDepth:true,corona:true,airborne:true,persistent:true,retainedAtOrigin:true,sharedPublished:true,sharedPlayerViews:2,airWaitMs,captures,spatialReady:optical.riftVolumeSpatialReady,cached:optical.riftVolumeCached,capturePixels:optical.riftVolumePixels,remoteFar:optical.riftVolumeRemoteFar,sphereHorizon:optical.riftVolumeHorizon,boundaryBuilds:optical.riftVolumeBoundaryBuilds,boundaryBlocked:optical.riftVolumeBoundaryBlocked,boundaryCpuMs:optical.riftVolumeBoundaryCpuMs,boundaryCpuMaxMs:optical.riftVolumeBoundaryCpuMaxMs,captureCpuMs:optical.riftVolumeCaptureCpuMs,captureCpuMaxMs:optical.riftVolumeCaptureCpuMaxMs,waitMs:performance.now()-at};
  }finally{stressRiftShot=null;cancelRift();}
 }
 async function castStressRift(kind,signal){
  requireStress();checkAbort(signal);const source=map();if(source.id!=='stress-arena'||activeTemporaryRift(source))throw Error('Faille de test hors arène ou déjà ouverte');
  const base=THROW_ITEMS.find(i=>i.preset==='rift-transfer'),target=kind==='linked'||kind==='map'?'stress-hub':source.id;
  const protectedRift=kind==='shield';
  const item={...base,riftTargetMode:protectedRift?'impact':kind,riftShield:protectedRift,riftShieldRadius:10,riftShieldDuration:25,riftShieldOutgoing:true,riftShared:true,riftDuration:kind==='none'?3:45,riftTargetMap:target,riftTargetPortal:'hub-arena',riftTargetX:33,riftTargetY:69,riftTargetZ:0};
  pose({x:32.5,y:2,z:68.5},{x:32.5,y:0,z:76.5});await frame(signal);
  let gate=null;const at=performance.now();
  try{
   if(kind==='impact'||protectedRift){
    const ray={map:source,origin:{x:32.5,y:68.5,z:2},direction:{x:0,y:8,z:-2}};
    if(!fireThrowRay(ray,item,undefined,at,true))throw Error('Projectile de faille refusé');
    await waitFor(()=>!!activeTemporaryRift(source),15000,signal,'Impact sans ouverture de faille');
   }else if(!openRift(throwConfig(item)))throw Error('Ouverture de faille refusée : '+kind);
   gate=activeTemporaryRift(source);if(!gate)throw Error('Faille absente');await frame(signal);
   if(kind==='none'){
    if(gate.target||gate.portalConfig.automatic||gate.portalConfig.liveView)throw Error('Faille visuelle traversable');
    await waitFor(()=>!source.objects.some(o=>o.id===gate.id),10000,signal,'Expiration naturelle absente');
    return {kind,created:true,expired:true,waitMs:performance.now()-at};
   }
   if(gate.target!==target||!gate.portalConfig.automatic||gate.portalConfig.passProjectiles||gate.portalConfig.passOffensiveSpells)throw Error('Destination ou permissions de faille incohérentes');
   const trip=await cross(gate.id,signal);await waitReady(signal);
   if(map().id!==target)throw Error('Arrivée de faille incohérente');
   if(protectedRift){
    const shield=activeRiftShield(map());if(!shield||shield.radius!==10||!shield.outgoing||!scene.debug().scene.getObjectByName('Sphère de protection TP'))throw Error('Sphère de protection absente');
    const c=shield.center,out={x:c.x+12,y:c.y,z:c.z};if(shieldStopsShot(shield,out,c)===null||shieldStopsShot(shield,c,out)!==null)throw Error('Permissions de tir incorrectes');
    pose({x:c.x+1,y:c.z,z:c.y},{x:c.x+2,y:c.z,z:c.y});await frame(signal);if(!activeRiftShield(map()))throw Error('Sphère disparue dans sa zone');
    pose({x:out.x,y:out.z,z:out.y},{x:out.x+1,y:out.z,z:out.y});await frame(signal);if(activeRiftShield(map())||scene.debug().scene.getObjectByName('Sphère de protection TP'))throw Error('Sphère conservée après sortie');
    return {kind,created:true,crossed:true,trip,radius:10,outgoing:true,removedOnExit:true,waitMs:performance.now()-at};
   }
   return {kind,created:true,crossed:true,trip,waitMs:performance.now()-at};
  }finally{
   stressRiftShot=null;cancelRift();if(protectedRift)closeArrivalShield();
   // Only the isolated fixture clock is advanced for cleanup of long gates.
   // The visual-only case above tests real wall-clock expiration.
   gate??=activeTemporaryRift(source);
   if(gate&&source.objects.some(o=>o.id===gate.id)){
    for(const m of expireRiftPortals(world,gate.portalConfig.riftUntil))temporaryRiftChanged(m,true);
    pruneRifts(true);queueSave();
   }
  }
 }
 function blast(p,power,preset=null,destroy=true){
  requireStress();const from={x:p.x,y:p.y,z:p.z+6},item=THROW_ITEMS.find(x=>x.preset===preset)||THROW_ITEMS[0];
  if(!throwQueue.launch(map(),true,from,p,{...item,destroy,damageShape:'sphere',damageStrength:8,power,range:32,speed:40,impactDelay:0},W,performance.now()))throw Error('Impact de test refusé');schedule();
 }
 // Normal history and revision path, once per rebuilt target rather than
 // once per voxel. Nothing is repaired by changing the renderer directly.
 function rebuildRepeat(points){
  requireStress();const m=map();if(m.id!=='stress-arena')throw Error('Reconstruction hors arène');
  if(!points.length||points.some(p=>W.blockAt(m,p.x,p.y,p.z)!==null))throw Error('Cible à reconstruire non vide');
  remember();let count=0;for(const p of points)if(W.setBlock(m,p.x,p.y,p.z,'stone'))count++;
  invalidate(null,true);settleBlockActors(false);queueSave();refresh();
  if(count!==points.length)throw Error('Reconstruction partielle : '+count+'/'+points.length);
  return count;
 }
 const generatedChecks=new Map();
 function recordGeneratedCheck(id,target,marker){
  requireStress();const m=map();if(m.id!==id||!m.terrainGenerator||W.blockAt(m,target.x,target.y,target.z)!==null||W.blockAt(m,marker.x,marker.y,marker.z)!=='glass')throw Error('Contrôle généré incohérent');
  generatedChecks.set(id,{target:{...target},marker:{...marker},ground:W.groundAt(m,target.x,target.y),seed:m.terrainGenerator.seed,version:m.terrainGenerator.version});
 }
 const graph=w=>w.maps.map(m=>[m.id,m.objects.filter(o=>o.type==='portal').map(o=>[o.id,o.target,o.targetPortal])]);
 async function saveCheck(signal){
  requireStress();checkAbort(signal);const m=world.maps.find(m=>m.id==='stress-quarry'),water=world.maps.find(m=>m.id==='stress-water');
  const expected={active:world.active,graph:stress.manifest.maps.map(m=>[m.id,m.portals.map(o=>[o.id,o.target,o.targetPortal])]),marker:W.blockAt(m,28,28,0),dam:W.blockAt(water,42,40,-1)};
  if(JSON.stringify(graph(world))!==JSON.stringify(expected.graph))throw Error('Liens de portails modifiés pendant le stress test');
  if(!save())throw Error('Sauvegarde de test refusée');
  let timer,cancel;const stored=await Promise.race([globalThis.brumesWorldStorage.load(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Lecture de sauvegarde expirée')),90000);cancel=()=>reject(Error('Stress test arrêté'));signal?.addEventListener('abort',cancel,{once:true});})]).finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);});checkAbort(signal);
  const sm=stored?.maps?.find(m=>m.id==='stress-quarry'),sw=stored?.maps?.find(m=>m.id==='stress-water');
  if(!sm||!sw||stored.active!==expected.active||JSON.stringify(graph(stored))!==JSON.stringify(expected.graph)||W.blockAt(sm,28,28,0)!==expected.marker||W.blockAt(sw,42,40,-1)!==expected.dam)throw Error('Sauvegarde de test incohérente');
  const generated=stress.manifest.maps.filter(m=>m.route);
  if(generatedChecks.size!==generated.length)throw Error('Contrôles de sauvegarde procédurale incomplets');
  for(const [id,p] of generatedChecks){const gm=stored.maps.find(m=>m.id===id);if(!gm||gm.terrainGenerator?.seed!==p.seed||gm.terrainGenerator?.version!==p.version||W.groundAt(gm,p.target.x,p.target.y)!==p.ground||W.blockAt(gm,p.target.x,p.target.y,p.target.z)!==null||W.blockAt(gm,p.marker.x,p.marker.y,p.marker.z)!=='glass')throw Error('Sauvegarde générée incohérente : '+id);}
  return {maps:stored.maps.length,active:stored.active,marker:expected.marker,dam:expected.dam,portalLinks:true,generated:[...generatedChecks.entries()].map(([id,p])=>({id,...p}))};
 }
 const api={now:()=>performance.now(),mapId:()=>map().id,frame,waitFor,waitReady,pose,cross,buildMode:()=>setMode('build'),switchMap:id=>{if(!switchMap(id))throw Error('Carte inconnue '+id);},ground:(x,y)=>W.groundAt(map(),x,y),sampleTerrain:(x,y)=>sampleGeneratedTerrain(map().terrainGenerator,x,y),generatedPlan:id=>{const p=stress.manifest.maps.find(m=>m.id===id)?.route;if(!p)throw Error('Parcours généré absent : '+id);return p;},streamProbe:p=>scene.stressStreamProbe(map(),p.x,p.y),recordGeneratedCheck,block:p=>W.blockAt(map(),p.x,p.y,p.z),placementError:(p,material)=>W.blockPlacementError(map(),p.x,p.y,p.z,material),dig:(x,y)=>edit('dig',{x,y}),place:(p,m)=>edit('place',p,m),remove:p=>edit('remove',p),undo:()=>restore(undo,redo),redo:()=>restore(redo,undo),firePortal,fireCatalog,castStressRift,castStressVolume,blast,rebuildRepeat,
  waitEffects:signal=>waitFor(()=>!throwQueue.size&&!pendingThrownImpacts.size&&!blockEffectQueue.size,20000,signal,'Effets ou impacts non terminés'),
  weather:id=>change(()=>{const env=environmentSettings(map());env.enabled=true;env.clockRunning=false;applyWeatherPreset(env,id);map().environment=env;}),
  saveBurst:async()=>{for(let i=0;i<3;i++){if(!save())throw Error('Demande de sauvegarde refusée');await frame(stress.signal);}},
  saveCheck,stopCapture:()=>{stressRiftShot=null;cancelRift();setPendingFlyPortal(null);scene.setProfilerEnabled?.(false);},stats:()=>({...scene.stats(),impactVisualSubmissions,impactVisualSubmitMaxMs,impactVisualOver20ms}),errors:()=>stress.errors.slice(),storageStats:()=>globalThis.brumesWorldStorage.stats()};
 mountStressMacro({stress,trace:performanceTrace,api,metadata:()=>({revision:new URL(import.meta.url).searchParams.get('v')||document.querySelector('meta[name="brume-revision"]')?.content||'local',profileBuild:'v36-progressive-memory',nexus:scene.nexusMode,nexusBuild:scene.nexusBuild,logicalProcessors:navigator.hardwareConcurrency??null,devicePixelRatio:window.devicePixelRatio||1,video:renderVideo()}),configure:()=>{preferences.set('video',{...stress.graphics.video,profiler:true});applyLocal();}});
}
