import {sharedSphereVisual} from './rift-shared-sphere.mjs';
import {beginImpactJournal,finishImpactJournal,finishManualRemovalJournal,mergeManualRemovalJournals} from './impact-edit-journal.mjs';
import {retainProjectileIndex} from './projectile-collision.mjs';
import {sealedNaturalGraph} from './history.mjs';
import {createGpuTimer} from './gpu-timer.mjs';
import {createFrameObjectIndex} from './frame-object-index.mjs';
import {createChunkWorkerPool,createChunkWorkMetrics,chunkWorkerCount as recommendedChunkWorkers} from './chunk-worker-pool.mjs';
import {createNexusChunkCache} from './nexus-chunk-cache.mjs';
import {createNexusFrameBudget} from './nexus-frame-budget.mjs';
import {resolveNexusMode,resolveTrinityMode,resolveFlowMode} from './nexus-mode.mjs';
import {canRetainChunkPreparation,installNaturalChunk} from './chunk-worker-data.mjs';
import {createSurfacePreflight} from './surface-preflight.mjs';
import {createSurfaceSectors,createNearSurfacePlanner,surfaceSetKey} from './surface-sectors.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
import {createTreeLODQueue} from './tree-lod-queue.mjs';
import {moduleWorkerURL} from './module-worker-url.mjs';
import {isUnifiedTree,validTreeGraph,unifiedTreeGeometry} from './unified-trees.mjs';
import {blockTreeGeometry,usesBlockTrees,treeLeafMaterialKind} from './voxel-tree.mjs';
import {treeFoliage,foliageGeometry,foliageLOD,foliageMaterial,installFoliagePicking} from './tree-foliage.mjs';
import {lodDistance,normalizeTreePreview,normalizeForestLOD,horizonRadius,playerExplorationDistance,shadowCoverage,waterReflectionStrength} from './render-detail.mjs';
import {createHorizonLayer} from './horizon-lod.mjs';
import {createFarFogLookup,farFogGLSL} from './far-manual-fog.mjs';
import {createDistantSun,configureDistantSun,installSceneSunCascades,setShadowProjection} from './sun-cascades.mjs';
import {hasBlockForm,formGeometry,isSpatialForm} from './block-forms.mjs';
import {renderableImpacts} from './throw-effects.mjs';
import {createCameraShake,listenerPose,withCameraShake,nuclearFlash} from './impact-feedback.mjs';
import {doorSlabs} from './door-interaction.mjs';
import {createSurfaceLibrary,surfaceDefinition} from './surface-textures.mjs';
import {isVoxelFoliage,createVoxelFoliageShadows} from './voxel-foliage-texture.mjs';
import {paintPlayOverlay} from './play-overlay.mjs';
import {createSelfEffectPainter,selfEffects} from './play-self-effects.mjs';
import {createChunkOcclusionCache} from './block-occlusion.mjs';
import {createEnvironment,environmentSettings,environmentLight,seasonColor} from './environment.mjs';
import {ASSETS} from './asset-catalog.mjs';
import {createAssetLibrary} from './asset-models.mjs';
import {createRenderRegion} from './render-region.mjs';
import {createReliefStream} from './relief-stream.mjs';
import {createReliefSectorPlans} from './relief-sector-plans.mjs';
import {createReliefWorkerClient} from './relief-worker-client.mjs';
import {createGroundEditIndexCache,groundChunkDescriptor} from './ground-rectangles.mjs';
import * as T from './vendor/three.module.min.js';
import {createPortalModel,createPortalRenderer,portalRegionCoversExit} from './portal-visuals.mjs';
import {portalRayInteraction,portalViewAllowed,resolvePortalDestination,resolvePortalObservation,portalPassageAllowed,portalApertureRay,portalActive,activeRiftPortals,spherePortals,linkedSphereSource} from './portals.mjs';
import {portalArrivalReady,createPortalScenePool} from './portal-stream.mjs';
import {createPortalGpuWarmup} from './portal-gpu-warmup.mjs';
import {createPortalRotationGizmo} from './portal-gizmo.mjs';
import {perspectiveCamera,sweepCameraMotion} from './navigation.mjs';
import * as W from './world.mjs';
import {makeCarriedSource} from './carried-light.mjs';
import {buildVisionOutline} from './combat-vision-outline.mjs';
import {makeModel,disposeModel} from './models.mjs';
import {effectEnvelope} from './effect-layer.mjs';
import {createEffects} from './effects.mjs';
import {createVfxQualityController,localVfxQuality,distanceVfxQuality} from './vfx-quality.mjs';
import {vfxDimensions,vfxExtent} from './vfx-dimensions.mjs';
import {createThrowVisuals} from './throw-visuals.mjs';
import {activeRiftShield} from './rift-shield.mjs';
import {createRiftVisual} from './rift-visuals.mjs';
import {blockCutAlpha,blockCutShader} from './block-visibility.mjs';
import {liquidMediumAt} from './liquid-medium.mjs';
import {isLiquid,deriveLiquids,liquidMeshData,liquidMeshSectors,createLiquidCache,liquidVolumeStats,outsideRemovalDependencies} from './liquid-flow.mjs';
import {createDeferredReservoirCache} from './deferred-reservoir-cache.mjs';
import {createLiquidPublication} from './liquid-publication.mjs';
import {hasGeneratedTerrain} from './terrain-generator.mjs';
import {wallCoverAt,wallCoverColor} from './terrain-wall-cover.mjs';
import {createDetachedMeshCache} from './detached-mesh-cache.mjs';
import {blockEmitterStats} from './block-tools.mjs';
import {createBiomeVegetation,forestFoliageLOD,registerNearVegetationChunks} from './biome-vegetation.mjs';
import {createNearVoxelPlanCache} from './voxel-sector-renderer.mjs';
import {naturalWaterMesh,createNaturalOceanMaterial,registerWaterSurfaces} from './natural-water.mjs';
import {naturalWaterOccupancy,clipNaturalWaterRects,waterOccupancyStats} from './natural-water-occupancy.mjs';
import {horizonKeyStats} from './horizon-revisions.mjs';
import {createScreenWaterPass} from './water-screen-reflection.mjs';
import {createHorizonScheduler,advanceChunkPreparation,orderChunkWaves} from './horizon-scheduler.mjs';
import {advancePlan} from './cooperative-plan.mjs';
import {earthWallGeometry,localSurfacePositions,reliefBatchOrigin,setReliefInstanceTransform} from './local-surface-geometry.mjs';
import {normalizeLiquidStyle} from './liquid-style.mjs';
import {liquidVertexHeader,liquidFragmentHeader,liquidVertexAssign,liquidColorShader,liquidEmissionShader} from './liquid-shader.mjs';
import {createGroundMarkers} from './ground-markers.mjs';
import {createBufferSizer,resolveRenderRatios} from './render-size.mjs';
import {createSpriteResidency,createSpriteTextureCache} from './sprite-residency.mjs';
import {accelerateInstancePicking,acceleratePlanePicking} from './instance-picking.mjs';
import {traceGroundAim} from './ground-aim.mjs';
import {traceConstructionVoxelAim} from './construction-voxel-aim.mjs';
import {routeMarkers,routeMarkerGeometry} from './path-markers.mjs';
import {reliefPlan,reliefSignature,reliefHitCell} from './relief-batches.mjs';
import {forestDrawTriangles} from './forest-clusters.mjs';
import {createTerrainOcclusion} from './terrain-occlusion.mjs';
import {createVoxelVisibility} from './voxel-visibility.mjs';
import {createVoxelFaceCulling} from './voxel-face-culling.mjs';
import {measureSceneBuffers,countWorldVoxels,createMemoryHudSampler} from './voxel-memory.mjs';
import {createVoxelGpuOcclusion,voxelOpaqueSort,createOcclusionObjectStamp} from './voxel-gpu-occlusion.mjs';
import {isCrystal,transparentShell} from './transparent-shell.mjs';
import {makeShadowVolume,shadowVolumeGeometry,contactShadowTexture,lightingAnchor,selectRenderLights,stableRenderLightFocus,POINT_LIGHT_LIMIT,pointShadowBudget,pointShadowResolution,createLocalShadowQueue} from './shadow-system.mjs';
import {createSpatialLights} from './spatial-lights.mjs';
import {createEmitterShadowMaterials} from './emitter-shadow.mjs';
const fogColor=new T.Color('#101b19');
export function createTacticalCamera(view,width,height){let camera=new T.OrthographicCamera(),pixels=Math.SQRT2*view.scale;camera.left=-view.ox/pixels;camera.right=(width-view.ox)/pixels;camera.top=view.oy/pixels;camera.bottom=-(height-view.oy)/pixels;let distance=Math.max(600,Math.max(view.cx,view.cy)*4+100);camera.near=.1;camera.far=distance*3;let a=view.angle,elevation=Math.asin(view.tilt),fx=(Math.cos(a)+Math.sin(a))/Math.SQRT2,fz=(Math.cos(a)-Math.sin(a))/Math.SQRT2;camera.position.set(view.cx+fx*Math.cos(elevation)*distance,Math.sin(elevation)*distance,view.cy+fz*Math.cos(elevation)*distance);camera.lookAt(view.cx,0,view.cy);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);return camera}
// Visibility of the map's groups as a short string, for cache keys. Same
// information as JSON.stringify(map.groups.map(g=>[g.id,g.visible])).
// Per-object transform signature compared field by field (it was a joined
// string per object and frame). Same fields and the same String() equality:
// numbers, booleans and undefined compare exactly as their joined text did.
const transformValues=[];
function transformChanged(previous,a,b,c,d,e,f,g){transformValues[0]=a??'';transformValues[1]=b??'';transformValues[2]=c??'';transformValues[3]=d??'';transformValues[4]=e??'';transformValues[5]=f??'';transformValues[6]=g??'';if(!previous||previous.length!==7)return true;for(let i=0;i<7;i++)if(previous[i]!==transformValues[i]&&String(previous[i])!==String(transformValues[i]))return true;return false}
function groupVisibilityKey(map){let k='';for(const g of map.groups||[])k+=g.id+(g.visible===false?':0;':g.visible===undefined?':u;':':1;');return k}
function sceneRenderer(canvas,{sharedGpu=null,managedGpu=false,detached=false,nexusChunkCache=null,chunkWorkMetrics=null,flow=false,groundIndexes=createGroundEditIndexCache(),nearVoxelPlans=createNearVoxelPlanCache(),createRenderer=p=>new T.WebGLRenderer(p),createCanvas=()=>document.createElement('canvas'),reliefWorkerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('relief-worker.mjs'),{type:'module'}),liquidWorkerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('liquid-worker.mjs'),{type:'module'}),shadowClock=()=>performance.now(),horizonWorkerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('horizon-worker.mjs'),{type:'module'}),chunkWorkerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('chunk-worker.mjs'),{type:'module'}),chunkWorkerCount=undefined,foregroundChunkWorkerCount=chunkWorkerCount??recommendedChunkWorkers(),asyncForegroundHorizon=typeof Worker!=='undefined',horizonFoliageWorkerFactory=()=>typeof Worker==='undefined'?null:new Worker(moduleWorkerURL('horizon-foliage-worker.mjs'),{type:'module'})}={}){
 let gpu;try{gpu=sharedGpu||createRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})}catch(error){let notice=document.createElement('div');notice.className='webgl-error';notice.setAttribute('role','alert');notice.textContent='La scène 3D nécessite WebGL 2. Activez l’accélération graphique de votre navigateur puis rechargez cette page.';canvas.parentElement.append(notice);let view={cx:0,cy:0,ox:0,oy:0,scale:16,angle:0,tilt:.5};return{render:()=>{},pick:()=>null,world:(x,y)=>W.unproject(x,y,view),screen:(x,y,z=0)=>W.project(x,y,z,view),view:()=>view,error};}
 const gpuTimer=createGpuTimer(gpu);let profiling=false,profileHeapBytes,profileHeapAt=-Infinity,nearVegetationMs=0,profileMemory={};
 if(!sharedGpu){gpu.setClearColor(fogColor);gpu.outputColorSpace=T.SRGBColorSpace;gpu.toneMapping=T.ACESFilmicToneMapping;gpu.toneMappingExposure=1;gpu.shadowMap.enabled=true;gpu.shadowMap.type=T.PCFShadowMap;gpu.shadowMap.autoUpdate=false;}
 const scene=new T.Scene(),objects=new T.Group(),overlays=new T.Group(),ray=new T.Raycaster(),floorPlane=new T.Plane(new T.Vector3(0,1,0),0),pointer=new T.Vector2();scene.background=fogColor;ray.layers.enable(1);scene.add(objects,overlays);const environment=createEnvironment(scene);const groundMarkers=createGroundMarkers(createCanvas);scene.add(groundMarkers.group);
 const hemi=new T.HemisphereLight('#d6e0bf','#4a5747',1),sun=new T.DirectionalLight('#ffedcc',1),fill=new T.DirectionalLight('#bdd1ea',.26),farSun=createDistantSun();scene.add(hemi,sun,sun.target,farSun,farSun.target,fill,fill.target);sun.castShadow=true;sun.shadow.autoUpdate=false;fill.castShadow=false;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0005;sun.shadow.normalBias=.04;
 const cutUniforms={blockViewEye:{value:1.5},blockPlayerView:{value:0},blockCutEnabled:{value:0},blockCutOrigin:{value:new T.Vector3()},blockCutDistance:{value:0},blockCutDirection:{value:new T.Vector3()},blockCutOpacity:{value:.22},blockCutRadius:{value:1.1}};
 const pointLights=Array.from({length:POINT_LIGHT_LIMIT},()=>{let l=new T.PointLight('#ffd594',0,8,2);l.shadow.autoUpdate=false;l.shadow.mapSize.set(256,256);scene.add(l);return l});
 let arrivalShieldMesh=null;
 function syncArrivalShield(map,visible){
  const shield=visible?activeRiftShield(map):null;
  if(!shield){if(arrivalShieldMesh){arrivalShieldMesh.removeFromParent();arrivalShieldMesh.geometry.dispose();arrivalShieldMesh.material.dispose();arrivalShieldMesh=null;}return;}
  if(!arrivalShieldMesh){arrivalShieldMesh=new T.Mesh(new T.SphereGeometry(1,32,20),new T.MeshBasicMaterial({color:0x8dbdff,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide}));arrivalShieldMesh.name='Sphère de protection TP';scene.add(arrivalShieldMesh);}
  arrivalShieldMesh.position.set(shield.center.x,shield.center.z,shield.center.y);arrivalShieldMesh.scale.setScalar(shield.radius);
 }
 const effectsLayer=new T.Group();effectsLayer.name='Calque des effets';scene.add(effectsLayer);const fxFactory=createEffects(createCanvas,{shared:true}),fxCache=new Map(),vfxQualityController=createVfxQualityController();let frameVfxQuality='balanced',vfxAdaptive=false,lastVfxFrameMs=0;const thrownVisuals=createThrowVisuals(fxFactory),cameraShake=createCameraShake();let feedbackMap=null,feedbackLevel=null,lastShakeMagnitude=0,lastBlastFlash=0;scene.add(thrownVisuals.group);const riftVisual=createRiftVisual();scene.add(riftVisual.group);fxFactory.mount(scene);let animations=false,activeMapId=null,maskKey='',maskWasTransition=false;const cache=new Map(),portalEntries=[],portalRenderer=createPortalRenderer(),textures=createSpriteTextureCache(),tokenTextures=new Map(),floorGeo=new T.PlaneGeometry(1,1),floorMaterial=new T.MeshStandardMaterial({roughness:1}),floorMatrix=new T.Matrix4(),dummy=new T.Object3D();floorGeo.rotateX(-Math.PI/2);const terrainGeo=floorGeo.clone(),terrainChunks=new Map(),terrainGroup=new T.Group();terrainGroup.name='Terrain par secteurs';scene.add(terrainGroup);
 const spriteResidency=createSpriteResidency(textures,im=>textureFor(im),gpu);
 const proxyGeometry=shadowVolumeGeometry(),contactTexture=contactShadowTexture();
 const ghostExtras=new Map(),assetLibrary=createAssetLibrary(()=>last.onAssetReady?.());let renderRegion=null,cameraKey='',cameraMap=null,portalWarmUntil=0,portalShadowUntil=0,portalShadowPaced=false,portalWarmRegion=null,portalWarmHorizon=0,portalSceneMap=null,portalSceneEpoch=-1,portalSceneRevision='',portalSceneShadows=false,portalSceneWantsShadows=false,portalSceneHorizon=0,portalInitialWaiting=false,foregroundInitialWaiting=false;const regionCache=new WeakMap(),portalGizmo=createPortalRotationGizmo();
 const carriedPoint=new T.PointLight('#ffda9e',0,5,2),carriedSpot=new T.SpotLight('#ffda9e',0,5,Math.PI/6,.35,2);scene.add(carriedPoint,carriedSpot,carriedSpot.target);carriedPoint.castShadow=false;carriedSpot.castShadow=false;
 const frameObjects=createFrameObjectIndex({character:W.character,hasBlockForm,isLiquid});
 const groupById=new Map(),groupRefs=[],groupIds=[],objectById=frameObjects.byId;let fogSet=W.fogCells(null),groupsMap=null;const portalFrustum=new T.Frustum(),portalMatrix=new T.Matrix4(),portalSphere=new T.Sphere();let localLights=[],lightWindow=null,lightSelection=null,lightFocus=null;const spatialLights=createSpatialLights(gpu.capabilities?.maxTextureSize||2048),emitterShadows=createEmitterShadowMaterials();
 const localShadows=createLocalShadowQueue(),changedShadowBounds=[],coldShadowLights=new Set();let localShadowPass=false,publishedReliefThisFrame=false,immediateShadowThisFrame=false;let lastShadowRefresh=0,remoteShadowUntil=-Infinity,remoteShadowMap=null,remoteShadowMarks=0,selfFxCount=0;let sightTexture=null,sightData=null,terrain=null,terrainKey='',terrainEpoch=-1,terrainMap=null,dimensions='',view,camera,width=1,height=1,last={},ghost=null,ghostKey='',frame=0,lightKey='',shadowDirty=true,shadowUpdates=0,terrainGeneration=0,terrainBuilds=0,terrainReuses=0,groundEditIndex=null,terrainChunksRef=null,groundDataKey='',groundBatch=null,groundPickBatch=null,groundBatchKey='',groundPlanes=0,terrainPreloads=0,groundWarmHandle=null;
 const surfaces=createSurfaceLibrary({createCanvas,anisotropy:Math.min(8,gpu.capabilities?.getMaxAnisotropy?.()||4),onReady:()=>{shadowDirty=true;last.onAssetReady?.()}});
 const voxelLeafShadows=createVoxelFoliageShadows(T);
 const farFog=createFarFogLookup(gpu.capabilities?.maxTextureSize);const fogUniforms={...farFog.uniforms,tacticalSight:{value:null},tacticalSize:{value:new T.Vector2(1,1)},tacticalOrigin:{value:new T.Vector2(0,0)},tacticalMode:{value:0},tacticalGrid:{value:1},cloudShadowEnabled:{value:0},cloudShadowStrength:{value:0},cloudCoverage:{value:0},cloudTime:{value:0},cloudWind:{value:.25},cloudDirection:{value:new T.Vector2(.9,.4)}};
 const applyTacticalFog=(shader,block=false)=>{Object.assign(shader.uniforms,fogUniforms);shader.vertexShader='varying vec2 tacticalWorld;\nvarying vec2 tacticalLocal;\nvarying vec2 tacticalPatternLocal;\nflat varying vec2 tacticalPatternAnchor;\nuniform vec2 tacticalOrigin;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
vec4 tacticalP=vec4(transformed,1.0);
#ifdef USE_INSTANCING
 tacticalP=instanceMatrix*tacticalP;
#endif
 mat4 tacticalMatrix=modelMatrix;
#ifdef USE_INSTANCING
 tacticalMatrix=modelMatrix*instanceMatrix;
#endif
tacticalLocal=(tacticalMatrix[3].xz-tacticalOrigin)+(mat3(tacticalMatrix)*transformed).xz;
tacticalPatternAnchor=floor(tacticalMatrix[3].xz/1000.0)*1000.0;
tacticalPatternLocal=(tacticalMatrix[3].xz-tacticalPatternAnchor)+(mat3(tacticalMatrix)*transformed).xz;
tacticalWorld=(modelMatrix*tacticalP).xz;`);shader.fragmentShader='varying vec2 tacticalWorld;\nvarying vec2 tacticalLocal;\nvarying vec2 tacticalPatternLocal;\nflat varying vec2 tacticalPatternAnchor;\nuniform sampler2D tacticalSight;\nuniform vec2 tacticalSize;\nuniform vec2 tacticalOrigin;\nuniform float tacticalMode;\nuniform float tacticalGrid;\nuniform float cloudShadowEnabled;\nuniform float cloudShadowStrength;\nuniform float cloudCoverage;\nuniform float cloudTime;\nuniform float cloudWind;\nuniform vec2 cloudDirection;\n'+farFogGLSL+'\nfloat tacticalHash(vec2 p){ivec2 q=ivec2(p);uint h=uint(q.x)*0x8da6b343u^uint(q.y)*0xd8163841u^0xcb1ab31fu;h=(h^(h>>16u))*0x7feb352du;h=(h^(h>>15u))*0x846ca68bu;return float((h^(h>>16u))&65535u)/65535.0;}\nfloat tacticalNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(tacticalHash(i),tacticalHash(i+vec2(1.0,0.0)),f.x),mix(tacticalHash(i+vec2(0.0,1.0)),tacticalHash(i+vec2(1.0,1.0)),f.x),f.y);}\nfloat tacticalNoiseSplit(vec2 p,vec2 anchor){vec2 f=fract(p),i=floor(p)+anchor;f=f*f*(3.0-2.0*f);return mix(mix(tacticalHash(i),tacticalHash(i+vec2(1.0,0.0)),f.x),mix(tacticalHash(i+vec2(0.0,1.0)),tacticalHash(i+vec2(1.0,1.0)),f.x),f.y);}\nfloat tacticalNoiseAnchored(vec2 p,vec2 a){vec2 i=floor(a);return tacticalNoiseSplit(p+(a-i),i);}\nfloat tacticalFbm(vec2 p){float n=0.0,a=0.55;for(int i=0;i<4;i++){n+=tacticalNoise(p)*a;p=p*2.03+vec2(17.3,9.1);a*=0.5;}return n;}\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`#include <opaque_fragment>
vec4 tacticalSample=texture2D(tacticalSight,tacticalLocal/tacticalSize);
float manualFog=tacticalManualFog(floor(tacticalLocal));
float tacticalInWindow=step(0.0,tacticalLocal.x)*step(0.0,tacticalLocal.y)*step(tacticalLocal.x,tacticalSize.x)*step(tacticalLocal.y,tacticalSize.y);
if(tacticalMode>0.5&&tacticalMode<1.5&&tacticalInWindow<0.5)manualFog=0.0;
float visibility=tacticalMode>1.5?mix(1.0,0.035,manualFog):tacticalMode>0.5?mix(1.0,0.16,manualFog):tacticalSample.r*(1.0-manualFog);
vec2 cellEdge=min(fract(tacticalLocal),1.0-fract(tacticalLocal));
vec2 gridFootprint=fwidth(tacticalLocal);
vec2 gridLines=(1.0-smoothstep(vec2(0.0),max(vec2(0.025),gridFootprint*0.65),cellEdge))*(1.0-smoothstep(vec2(0.18),vec2(0.7),gridFootprint));
float gridLine=max(gridLines.x,gridLines.y)*tacticalInWindow;
gl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*1.28,gridLine*tacticalGrid*0.35);
if(cloudShadowEnabled>0.5&&cloudShadowStrength>0.001&&cloudCoverage>0.05){vec2 cloudUv=(tacticalPatternLocal+cloudDirection*28.0)*0.035+cloudDirection*(cloudTime*cloudWind*0.03);vec2 cloudAnchor=tacticalPatternAnchor*0.035;float cloud=0.0,cloudAmp=0.55;for(int i=0;i<4;i++){cloud+=tacticalNoiseAnchored(cloudUv,cloudAnchor)*cloudAmp;cloudUv=cloudUv*2.0+vec2(17.3,9.1);cloudAnchor*=2.0;cloudAmp*=0.5;}float shadow=smoothstep(.52-cloudCoverage*.23,.62-cloudCoverage*.18,cloud)*cloudShadowStrength;gl_FragColor.rgb*=1.0-shadow;}
gl_FragColor.rgb=mix(vec3(0.0052,0.0110,0.0097),gl_FragColor.rgb,visibility);`);if(block===true){shader.vertexShader='varying vec3 tacticalFaceNormal;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('tacticalWorld=(modelMatrix*tacticalP).xz;',`tacticalWorld=(modelMatrix*tacticalP).xz;\nvec3 tacticalN=normal;\n#ifdef USE_INSTANCING\n tacticalN=mat3(instanceMatrix)*tacticalN;\n#endif\n tacticalFaceNormal=normalize(mat3(modelMatrix)*tacticalN);`);shader.fragmentShader='varying vec3 tacticalFaceNormal;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('vec4 tacticalSample=texture2D(tacticalSight,tacticalLocal/tacticalSize);',`vec2 tacticalOutside=floor(tacticalLocal+normalize(tacticalFaceNormal).xz*.035);\nvec2 tacticalInside=floor(tacticalLocal-normalize(tacticalFaceNormal).xz*.035);\nvec4 tacticalSample=texture2D(tacticalSight,(tacticalOutside+.5)/tacticalSize);`);shader.fragmentShader=shader.fragmentShader.replace('float manualFog=tacticalManualFog(floor(tacticalLocal));',`float manualFog=max(tacticalManualFog(tacticalOutside),tacticalManualFog(tacticalInside));`);}};
 floorMaterial.onBeforeCompile=applyTacticalFog;surfaces.apply(floorMaterial,{kind:'grass',face:'ground',projection:'ground',terrain:true,grassCap:false});spatialLights.apply(floorMaterial);
 // Distant terrain is always opaque, independent of the near cutaway pass.
 const horizonWallMaterial=new T.MeshStandardMaterial({roughness:1,side:T.DoubleSide,shadowSide:T.DoubleSide});
 horizonWallMaterial.onBeforeCompile=shader=>applyTacticalFog(shader,true);
 surfaces.apply(horizonWallMaterial,{kind:'dirt',face:'side',projection:'box',farTexture:true,wallCover:true});spatialLights.apply(horizonWallMaterial);
 let reliefCameraTriangles=0,reliefCameraCalls=0;
 function reliefMetrics(){let resident=0,source=0,batches=0;for(const {mesh}of reliefBatches.values())if(mesh.parent===reliefGroup){resident+=forestDrawTriangles(mesh,mesh.geometry);source+=mesh.userData.reliefSourceTriangles||forestDrawTriangles(mesh,mesh.geometry);batches++;}return {reliefResidentTriangles:resident,reliefSourceTriangles:source,reliefCameraTriangles,reliefCameraCalls,reliefActiveBatches:batches};}
 const reliefGroup=new T.Group(),farLiquidGroup=new T.Group();reliefGroup.name='Relief en blocs';farLiquidGroup.name='Liquides distants';scene.add(reliefGroup,farLiquidGroup);let reliefKey='',reliefMap=null;const blockGeo=new T.BoxGeometry(1,1,1),reliefBatches=new Map(),faceGeometries=new Map(),earthWallGeometries=new Map(),transparentBatches=new Map(),earthBatches=new Map(),crystalPlans=new Map();const blockMaterials=new Map(),liquidMaterials=new Map(),liquidPickMaterial=new T.MeshBasicMaterial({visible:false}),syncLiquidCache=createLiquidCache(),liquidCache=createDeferredReservoirCache({solve:syncLiquidCache,generated:hasGeneratedTerrain,isLiquid,canReuseRemoval:outsideRemovalDependencies,workerFactory:liquidWorkerFactory,notify:()=>last.onAssetReady?.()});
 const naturalWaterMaterial=createNaturalOceanMaterial(fogUniforms.cloudTime,applyTacticalFog),smoothHorizonMaterial=new T.MeshStandardMaterial({roughness:1}),screenWaterPass=createScreenWaterPass(naturalWaterMaterial);
 // A portal is a separate camera and framebuffer, not another simulation tick.
 // Keep view-dependent particles, billboards and lens buffers apart from the foreground.
 let portalVfx=null;
 function disposePortalVfx(){if(!portalVfx)return;portalVfx.visuals.group.removeFromParent();portalVfx.visuals.dispose();portalVfx.factory.dispose();portalVfx.depth?.dispose();portalVfx=null;}
 function updateObservation(eye,observation,pose,viewer){
  if(!last.portalObservation||last.portalObservation.actorId!==observation.actorId||!pose||viewer?.id!==observation.actorId)return;
  // The target, its moving optical plane and its cutaway share a single
  // render-time pose. Static geometry preparation stays at its own rate.
  camera.copy(eye,false);camera.updateMatrixWorld(true);
  if(observation.cutaway){const origin=cutUniforms.blockCutOrigin.value,direction=cutUniforms.blockCutDirection.value;origin.set(pose.x,pose.z+.9,pose.y);direction.copy(eye.position).sub(origin);cutUniforms.blockCutDistance.value=direction.length();direction.normalize();}
  const item=cache.get(viewer.id);if(item?.root)updateObject(item.root,viewer,{...last,remotePoses:new Map([[viewer.id,pose]])});
 }
 function renderPortalCapture(renderer,eye,events,quality,{lightweight=false,spherical=false,renderScene=(r,s,c)=>r.render(s,c)}={}){
  const time=performance.now()/1000;
  if(!events?.length){if(portalVfx&&time-portalVfx.usedAt>15)disposePortalVfx();renderScene(renderer,scene,eye);return;}
  if(!portalVfx){const factory=createEffects(createCanvas);portalVfx={factory,visuals:createThrowVisuals(factory),depth:null,usedAt:time};}
  const v=portalVfx;v.usedAt=time;
  const tier=['high','ultra'].includes(quality)?'high':'low';
  v.factory.beginFrame(tier);try{v.visuals.update(events,time,eye,tier,true);}finally{v.factory.endFrame();}
  scene.add(v.visuals.group);
  try{
   // Retain real impact particles/geometry, but avoid the extra scene
   // color/depth copy for a secondary window during an overloaded frame.
   if(spherical){v.visuals.render(renderer,scene,eye,()=>{renderScene(renderer,scene,eye);return null;},(r,s,c)=>renderScene(r,s,c));const stats=v.visuals.stats();return stats.active+stats.simplified;}
   if(lightweight){renderScene(renderer,scene,eye);return;}
   v.visuals.render(renderer,scene,eye,({needSceneDepth=false}={})=>{
    if(!needSceneDepth){renderer.render(scene,eye);return null;}
    v.depth??=createScreenWaterPass(naturalWaterMaterial);
    v.depth.render(renderer,scene,eye,{mode:'off',needSceneDepth:true});
    return v.depth.sceneDepth();
   });
  }finally{v.visuals.group.removeFromParent();}
 }
 function portalEffectsFor(opts,map){
  if(map===opts.map)return renderableImpacts(opts);
  return renderableImpacts({map,mode:'mj',building:opts.building,thrownEffects:opts.portalThrownEffects?.get(map),blockEffects:opts.portalBlockEffects?.get(map)});
 }
 smoothHorizonMaterial.onBeforeCompile=applyTacticalFog;surfaces.apply(smoothHorizonMaterial,{kind:'grass',face:'ground',projection:'ground',terrain:true,farTexture:true});spatialLights.apply(smoothHorizonMaterial);
 const setupBiomeMaterial=(m,spec)=>{const original=m.onBeforeCompile;m.onBeforeCompile=(shader,renderer)=>{original?.call(m,shader,renderer);applyTacticalFog(shader,true)};if(spec)surfaces.apply(m,spec);spatialLights.apply(m)};
 const treeLODQueue=createTreeLODQueue();let treeLODShadowPending=false,lastTreeLODShadowRefresh=-Infinity;
 const surfacePreflight=createSurfacePreflight(gpu),terrainOcclusion=createTerrainOcclusion(),voxelVisibility=createVoxelVisibility(),voxelFaces=createVoxelFaceCulling(),voxelGpuOcclusion=createVoxelGpuOcclusion();
 const naturalVegetation=createBiomeVegetation(terrainGroup,setupBiomeMaterial,{onReady:()=>last.onAssetReady?.(),stageNear:true,preflight:surfacePreflight,nearPlanCache:nearVoxelPlans});
 let mirrorSceneRevision=0,voxelSortActive=false,initialReadyMap=null;const occlusionObjectStamp=createOcclusionObjectStamp();
 const horizon=createHorizonLayer(scene,floorMaterial,horizonWallMaterial,naturalWaterMaterial,smoothHorizonMaterial,setupBiomeMaterial,surfacePreflight,{workerFactory:horizonFoliageWorkerFactory,onReady:typeof Worker==='undefined'?null:()=>last.onAssetReady?.()}),horizonScheduler=createHorizonScheduler(horizonWorkerFactory,()=>last.onAssetReady?.(),{progressive:typeof Worker!=='undefined',asyncForeground:asyncForegroundHorizon,onObsolete:cancelIncomingPreparation,paletteWire:flow});let naturalWaterBatch=null,vegetationGround=null;
 const nearSurfacePlanner=createNearSurfacePlanner(),nearSurfaces=createSurfaceSectors(terrainGroup,{floorMaterial,waterMaterial:naturalWaterMaterial,depthAt:(map,x,y)=>-W.groundAt(map,x-.001,y-.001),preflight:surfacePreflight,retainPrepared:12,patchLive:true});
 let committedGround=null,groundIndexState=null,groundJournalReuses=0,groundJournalBuilds=0,groundIndexPublishMs=0,groundDescriptorMs=0,groundWaterMaskMs=0,groundSurfacePlanMs=0,groundSurfaceCommitMs=0;
 let liquidCount=0,liquidBuilds=0,liquidResult=null,liquidRenderKey='',nearLiquidContext='',nearLiquidWork=null,farLiquidWork=null,reliefBuilds=0,reliefRestoreReuses=0,occlusionBuilds=0,reliefScope=null,phaseMs={};const reliefStream=createReliefStream(),chunkOcclusion=createChunkOcclusionCache(),sectorPlans=createReliefSectorPlans();let localReliefEdit=null,impactSemanticEdit=null,impactJournalAccepted=0,impactJournalRejected=0,manualJournalAccepted=0,manualJournalRejected=0,manualJournalMerged=0,asyncRelief=null,pendingReliefUploads=[],reliefUploadSectors=0,reliefWorkerFallbacks=0;const reliefWorker=createReliefWorkerClient(reliefWorkerFactory);
 function requestShadow(light,paced,now){
  if(!gpu.shadowMap.enabled||!light.castShadow||light.userData.idle)return;
  // New or resized shadow textures must be initialized immediately. Existing
  // textures remain valid while the queued refresh is spread across frames.
  if(paced&&(light.shadow.map||portalShadowPaced)){localShadows.request(light,now);return}
  light.shadow.needsUpdate=true;gpu.shadowMap.needsUpdate=true;localShadows.satisfy(light,now);immediateShadowThisFrame=true;
 }
 function markReliefShadow(mesh){
  if(!gpu.shadowMap.enabled)return;
  if(!localShadowPass){shadowDirty=true;return}
  if(!mesh.castShadow)return;
  if(!mesh.boundingSphere)mesh.computeBoundingSphere?.();
  if(!mesh.boundingSphere||!Number.isFinite(mesh.boundingSphere.radius)){shadowDirty=true;return}
  // Sector-local meshes may have a translated root. The lighting queue
  // always consumes world-space bounds, even before the next scene traversal.
  mesh.updateWorldMatrix(true,false);changedShadowBounds.push(mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld));
 }
 function removeReliefMesh(m){if(localShadowPass&&m.parent===reliefGroup&&m.castShadow)markReliefShadow(m);reliefGroup.remove(m);if(m.userData.liquidSurface||m.userData.transparentShell)m.geometry.dispose();else m.dispose()}
 function clearRelief(keepBatches=false){impactSemanticEdit=null;discardPreparedEarthMeshes();localShadows.clear();changedShadowBounds.length=0;nearLiquidPublication.clear();nearLiquidWork=null;liquidCount=0;liquidResult=null;liquidRenderKey='';nearLiquidContext='';const retained=new Set();
 // Undo/redo creates a new editable map object with the same map id.
 // Retain only the ordinary instance buffers; the next synchronous
 // exact plan rebinds every live pick record before anything can draw.
 for(const [key,entry]of reliefBatches){
  if(!keepBatches){dropBatch(key,entry);continue;}
  entry.restored=true;entry.mesh.userData.blocks=[];retained.add(entry.mesh);
  if(entry.fade){entry.fade.userData.blocks=[];retained.add(entry.fade);}
 }
 for(let m of [...reliefGroup.children])if(!retained.has(m))removeReliefMesh(m);
 transparentBatches.clear();earthBatches.clear();crystalPlans.clear();sectorPlans.reset();localReliefEdit=null;asyncRelief=null;pendingReliefUploads=[];reliefWorker.cancel()}
 function beginRelief(){for(const m of [...reliefGroup.children])if(!m.userData.reliefBatch&&!m.userData.transparentShell&&!m.userData.liquidSurface&&!m.userData.liquidSource&&!m.userData.earth)removeReliefMesh(m)}
 function clearLiquidMeshes(){nearLiquidPublication.clear();nearLiquidWork=null;for(const m of [...reliefGroup.children])if(m.userData.liquidSource)removeReliefMesh(m);liquidCount=0;liquidResult=null;liquidRenderKey='';nearLiquidContext=''}
 function faceGeometry(face){let g=faceGeometries.get(face);if(g)return g;const group=blockGeo.groups[face];g=blockGeo.clone();g.clearGroups();g.setIndex(Array.from(blockGeo.index.array.slice(group.start,group.start+group.count)));faceGeometries.set(face,g);return g}
 function dropBatch(key,entry){removeReliefMesh(entry.mesh);if(entry.fade)removeReliefMesh(entry.fade);reliefBatches.delete(key)}
 function applyReliefPlan(plan){
  const cut=!!cutUniforms.blockCutEnabled.value;
   const {key,kind,face,cells}=plan,signature=plan.signature??reliefSignature(cells);
   let entry=reliefBatches.get(key);
   if(!entry||entry.mesh.instanceMatrix.count<cells.length){
    if(entry)dropBatch(key,entry);
    const material=blockMaterial(kind),geometry=face===null?blockGeo:faceGeometry(face),capacity=Math.max(1,2**Math.ceil(Math.log2(cells.length)));
    const mesh=new T.InstancedMesh(geometry,face===null?material.mats:material.mats[face],capacity);
    accelerateInstancePicking(mesh);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.userData.reliefBatch=key;mesh.onBeforeRender=function(renderer,scene,drawCamera,geometry,material,group){if(profiling&&drawCamera===camera){reliefCameraTriangles+=forestDrawTriangles(this,geometry,group);reliefCameraCalls++;}};mesh.castShadow=W.BLOCKS[kind].opacity>.8;mesh.receiveShadow=true;if(W.BLOCKS[kind].emissive)mesh.customDistanceMaterial=emitterShadows.get();if(isVoxelFoliage(kind))voxelLeafShadows.attach(mesh);mesh.count=cells.length;reliefGroup.add(mesh);
    entry={mesh,fade:null,signature:null};reliefBatches.set(key,entry);
    if(cut&&face===null){entry.fade=addBlockFade(mesh,kind);entry.fade.userData.reliefBatch=key}
   }
   const {mesh,fade}=entry;entry.lastUsed=frame;if(mesh.parent!==reliefGroup){reliefGroup.add(mesh);if(fade)reliefGroup.add(fade);markReliefShadow(mesh)}mesh.userData.blocks=cells;mesh.userData.reliefSourceTriangles=(plan.sourceFaces??cells.length)*(face===null?12:2);if(fade)fade.userData.blocks=cells;
   if(entry.restored){entry.restored=false;if(entry.signature===signature)reliefRestoreReuses++;}
   if(entry.signature===signature)return;
   if(entry.signature!==null)markReliefShadow(mesh);
   const anchor=reliefBatchOrigin(key,cells);mesh.position.fromArray(anchor);if(fade)fade.position.copy(mesh.position);
   mesh.count=cells.length;if(plan.matrices){mesh.instanceMatrix.array.set(plan.matrices);mesh.boundingSphere=new T.Sphere(new T.Vector3(...plan.sphere.slice(0,3)),plan.sphere[3])}else{for(let i=0;i<cells.length;i++){const b=cells[i];setReliefInstanceTransform(dummy,b,anchor);mesh.setMatrixAt(i,dummy.matrix)}
   mesh.computeBoundingSphere()}mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;if(fade){fade.count=mesh.count;fade.boundingSphere=mesh.boundingSphere}
   entry.signature=signature;markReliefShadow(mesh);
  dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);
 }
 function parkReliefBatches(wanted,sector=null){
  // Park offscreen batches outside the scene graph: no draw calls, picking,
  // matrix traversal or shadow passes. Bound the retained instance buffers.
  const parked=[];let parkedCapacity=0;
  for(const [key,entry]of reliefBatches)if(entry.mesh.parent!==reliefGroup||(!wanted.has(key)&&(sector===null||key.split('|')[1]===sector))){if(entry.mesh.parent===reliefGroup){markReliefShadow(entry.mesh);reliefGroup.remove(entry.mesh);if(entry.fade)reliefGroup.remove(entry.fade)}parked.push([key,entry]);parkedCapacity+=entry.mesh.instanceMatrix.count}
  parked.sort((a,b)=>a[1].lastUsed-b[1].lastUsed);let remaining=parked.length;
  for(const [key,entry]of parked){if(remaining<=256&&parkedCapacity<=16384)break;parkedCapacity-=entry.mesh.instanceMatrix.count;remaining--;dropBatch(key,entry)}
 }
 function syncReliefBatches(groups,planned=null){
  const cut=!!cutUniforms.blockCutEnabled.value,full=occlusion.fullUnits||new Set();
  const plans=planned||reliefPlan(groups,full,cut,k=>W.BLOCKS[k]?.opaque&&W.BLOCKS[k]?.opacity===1,Math.max(last.map.width,last.map.height)>64,last.localVideo?.blockMesh==='greedy',false,occlusion.cutoutUnits);
  const wanted=new Set();for(const plan of plans){wanted.add(plan.key);applyReliefPlan(plan)}parkReliefBatches(wanted);
 }
 function queueReliefUploads(plans){
  const bySector=new Map(),get=k=>{if(!bySector.has(k))bySector.set(k,{sector:k,plans:[],wanted:new Set(),changed:false,bytes:0});return bySector.get(k)};
  for(const plan of plans){
   const job=get(plan.key.split('|')[1]);job.plans.push(plan);job.wanted.add(plan.key);
   const entry=reliefBatches.get(plan.key);if(!entry||entry.signature!==plan.signature||entry.mesh.parent!==reliefGroup){job.changed=true;job.bytes+=plan.cells.length*64}
  }
  for(const [key,entry]of reliefBatches)if(entry.mesh.parent===reliefGroup){const job=get(key.split('|')[1]);if(!job.wanted.has(key))job.changed=true}
  pendingReliefUploads=[];
  for(const job of bySector.values())if(job.changed)pendingReliefUploads.push(job);else for(const plan of job.plans)applyReliefPlan(plan);
  const distance=job=>{const [x,y,z]=job.sector.split(',').map(Number);return (x*16+8-camera.position.x)**2+(y*16+8-camera.position.z)**2+(Number.isFinite(z)?(z*16+8-camera.position.y)**2:0)};
  pendingReliefUploads.sort((a,b)=>distance(a)-distance(b));
 }
 function drainReliefUploads(){
  if(!pendingReliefUploads.length)return;
  const start=performance.now(),previousLocal=localShadowPass;let bytes=0,processed=0;localShadowPass=true;publishedReliefThisFrame=true;
  try{
  // A sector is atomic. Check the CPU/transfer budget between sectors;
  // exceptionally large individual sectors can exceed it.
  while(pendingReliefUploads.length&&(!processed||performance.now()-start<2&&bytes+pendingReliefUploads[0].bytes<=256*1024)){
   const job=pendingReliefUploads.shift();for(const plan of job.plans)applyReliefPlan(plan);
   parkReliefBatches(job.wanted,job.sector);reliefUploadSectors++;processed++;bytes+=job.bytes;
  }
  }finally{localShadowPass=previousLocal}
 }
 function liquidMaterial(kind){
  if(liquidMaterials.has(kind))return liquidMaterials.get(kind);
  const water=kind==='water',m=new T.MeshStandardMaterial({color:'#ffffff',roughness:water?.30:.84,metalness:water?.02:0,transparent:water,opacity:1,depthWrite:!water,side:T.FrontSide,emissive:'#ffffff',emissiveIntensity:1});
  m.onBeforeCompile=shader=>{
   applyTacticalFog(shader,true);shader.uniforms.liquidTime=fogUniforms.cloudTime;
   shader.vertexShader=liquidVertexHeader+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('tacticalWorld=(modelMatrix*tacticalP).xz;','tacticalWorld=(modelMatrix*tacticalP).xz;'+liquidVertexAssign);
   shader.fragmentShader=liquidFragmentHeader+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('gridLine*tacticalGrid*0.35','0.0');
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+liquidColorShader(water));
   shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+liquidEmissionShader(water));
   if(water)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    float liquidFresnel=pow(1.0-clamp(dot(normalize(vViewPosition),normal),0.0,1.0),3.0);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vLiquidA,vec3(1.0),.3),liquidFresnel*.22);
    diffuseColor.a=mix(diffuseColor.a,.92,liquidFresnel*.45);
   `);
   shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor.rgb=mix(vec3(0.0052,0.0110,0.0097),gl_FragColor.rgb,visibility);','if(tacticalMode<.5 && visibility<.025)discard;\ngl_FragColor.rgb=mix(vec3(0.0052,0.0110,0.0097),gl_FragColor.rgb,visibility);');
  };
  m.customProgramCacheKey=()=> 'brumes-liquid-v3-procedural-'+kind;spatialLights.apply(m);liquidMaterials.set(kind,m);return m;
 }
 let farLiquidResult=null,farLiquidMap=null,farLiquidKey='',farLiquidTriangles=0;
 function clearFarLiquidMeshes(){
  farLiquidPublication.clear();farLiquidWork=null;
  farLiquidResult=null;farLiquidMap=null;farLiquidKey='';farLiquidTriangles=0;
 }
 function makeLiquidSurface(batch){
  const local=localSurfacePositions(batch.positions),geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(local.positions,3));geo.setAttribute('normal',new T.Float32BufferAttribute(batch.normals,3));
  if(batch.natural)geo.setAttribute('oceanDepth',new T.Float32BufferAttribute(batch.oceanDepth,1));
  else{geo.setAttribute('liquidColorA',new T.Float32BufferAttribute(batch.colorA,3));geo.setAttribute('liquidColorB',new T.Float32BufferAttribute(batch.colorB,3));geo.setAttribute('liquidStyleParams',new T.Float32BufferAttribute(batch.styleParams,3));}
  geo.computeBoundingSphere();
  const mesh=new T.Mesh(geo,batch.natural?naturalWaterMaterial:liquidMaterial(batch.kind));mesh.position.fromArray(local.origin);if(batch.natural)registerWaterSurfaces(mesh);
  mesh.userData.liquidSurface=true;mesh.userData.liquidKind=batch.kind;mesh.castShadow=false;mesh.receiveShadow=true;mesh.raycast=()=>{};
  return mesh;
 }
 // Small edits stay immediate; large floods publish complete sectors
 // nearest to the camera first. Edits discard superseded iterators.
 const LARGE_LIQUID_RESULT=512,LIQUID_UPLOAD_BUDGET_MS=2;
 const nearLiquidPublication=createLiquidPublication({
  make:makeLiquidSurface,add:m=>{reliefGroup.add(m);liquidCount++},
  remove:m=>{removeReliefMesh(m);liquidCount--},dispose:m=>m.geometry.dispose()
 });
 const farLiquidPublication=createLiquidPublication({
  make:batch=>{const m=makeLiquidSurface(batch);m.userData.farLiquid=true;return m},
  add:m=>{farLiquidGroup.add(m);farLiquidTriangles+=m.geometry.attributes.position.count/3},
  remove:m=>{farLiquidGroup.remove(m);farLiquidTriangles-=m.geometry.attributes.position.count/3;m.geometry.dispose()},dispose:m=>m.geometry.dispose()
 });
 function startLiquidWork(result,include,slice,sectorSize,far,retain=false){
  const publication=far?farLiquidPublication:nearLiquidPublication;
  if(result.cells.length+(result.irregular?.length||0)<=LARGE_LIQUID_RESULT){
   publication.start([liquidMeshData(result,include,slice,sectorSize)][Symbol.iterator](),retain);
   publication.drain(Infinity);return null;
  }
  const focus=camera.isPerspectiveCamera?{x:camera.position.x,y:camera.position.z}:{x:view.cx,y:view.cy};
  publication.start(liquidMeshSectors(result,include,slice,sectorSize,focus),retain);return true;
 }
 function drainLiquidWork(work,far){
  if(!work)return null;
  return (far?farLiquidPublication:nearLiquidPublication).drain(LIQUID_UPLOAD_BUDGET_MS)||null;
 }
 function syncFarLiquidMeshes(opts,radius){
  const result=reliefScope?.liquids;
  if((opts.mode!=='mj'&&!(opts.map.camera.mode==='first'&&!opts.map.combat?.active))||!renderRegion||!radius||!result||!result.cells.length&&!result.irregular.length){if(farLiquidResult)clearFarLiquidMeshes();return;}
  const slice=opts.blockSlice??32,key=JSON.stringify([renderRegion.key,renderRegion.origin.x,renderRegion.origin.y,radius,slice,W.fogRevision(opts.map),groupVisibilityKey(opts.map)]);
  if(result===farLiquidResult&&key===farLiquidKey&&farLiquidMap===opts.map)return;
  const retain=farLiquidMap===opts.map&&key===farLiquidKey;
  farLiquidResult=result;farLiquidMap=opts.map;farLiquidKey=key;
  const fog=new Set(opts.map.fog||[]),{x:ox,y:oy}=renderRegion.origin;
  // Render the same fluid shell outside the resident region. Larger
  // sectors merge compatible faces and avoid one proxy cube per source.
  const include=b=>!reliefScope.includeLiquid(b)&&Math.abs(b.x+.5-ox)<=radius&&Math.abs(b.y+.5-oy)<=radius&&!fog.has(Math.floor(b.x)+','+Math.floor(b.y))&&!b.object?.secret;
  farLiquidWork=startLiquidWork(result,include,slice,64,true,retain);
 }
 function renderLiquids(opts,groups,origin,size){
  const result=reliefScope?.liquids||liquidCache(opts.map,W,opts.mode),slice=opts.blockSlice??32;
  const key=JSON.stringify([slice,reliefScope?.liquidKey,reliefSignature(groups.get('water')||[]),reliefSignature(groups.get('lava')||[])]);
  if(result===liquidResult&&key===liquidRenderKey){groups.delete('water');groups.delete('lava');return}
  const context=JSON.stringify([opts.mode,slice,renderRegion?.key,renderRegion?.origin,origin.x,origin.y,size.x,size.y,opts.map.groups.map(g=>[g.id,g.visible])]);
  const retain=opts.mode==='mj'&&nearLiquidContext===context;
  // Source picking follows the current simulation immediately. The visible
  // surface is swapped only after the complete replacement is prepared.
  for(const m of [...reliefGroup.children])if(m.userData.liquidSource)removeReliefMesh(m);
  liquidResult=result;liquidRenderKey=key;nearLiquidContext=context;liquidBuilds++;
  const include=b=>b.object?(!renderRegion||renderRegion.object(b.object)):(!renderRegion||renderRegion.cell(b.x,b.y))&&b.x>=origin.x&&b.y>=origin.y&&b.x<origin.x+size.x&&b.y<origin.y+size.y;
  nearLiquidWork=startLiquidWork(result,include,slice,16,false,retain);
  // Picking retains only the original editable source volume. Flow meshes
  // cannot be mined, selected or stored as thousands of extra blocks.
  for(const kind of ['water','lava']){
   const cells=groups.get(kind)||[];groups.delete(kind);if(!cells.length)continue;
   const mesh=accelerateInstancePicking(new T.InstancedMesh(blockGeo,liquidPickMaterial,cells.length));mesh.userData.blocks=cells;mesh.userData.liquidSource=true;
   for(let i=0;i<cells.length;i++){const b=cells[i];dummy.position.set(b.x+.5,b.z+b.h/2,b.y+.5);dummy.scale.set(b.w||1,b.h,b.d||1);dummy.rotation.y=-(b.angle||0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)}
   mesh.computeBoundingSphere();reliefGroup.add(mesh);
  }
  dummy.scale.set(1,1,1);dummy.rotation.set(0,0,0);
 }
 function crystalMaterial(kind){
  const glass=kind==='glass';
  // A single front-facing exterior surface, never a stack of ice-textured
  // glass cube faces. Standard alpha blending, not screen-door dithering.
  const m=new T.MeshStandardMaterial({color:glass?'#c1dbe4':'#b8dce8',map:null,roughness:glass?.13:.36,metalness:0,transparent:true,opacity:glass?.14:.66,depthWrite:false,side:T.FrontSide});
  m.onBeforeCompile=shader=>{
   applyTacticalFog(shader,true);
   shader.vertexShader='varying float crystalY;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('tacticalWorld=(modelMatrix*tacticalP).xz;','tacticalWorld=(modelMatrix*tacticalP).xz; crystalY=(modelMatrix*tacticalP).y;');
   shader.fragmentShader='varying float crystalY;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('gridLine*tacticalGrid*0.35','0.0');
   if(!glass)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    // Subtle world-space density variation in solid ice, no tiled image.
    vec2 iceP=tacticalPatternLocal+vec2(.37,-.29)*crystalY;
    float frost=.72*tacticalNoiseAnchored(iceP*2.3,round(tacticalPatternAnchor*2.3))+.28*tacticalNoiseAnchored(iceP*7.0+vec2(13.0,5.0),tacticalPatternAnchor*7.0);
    diffuseColor.rgb*=.86+.20*frost;
   `);
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float crystalEdge=pow(1.0-clamp(abs(dot(normalize(vViewPosition),normal)),0.0,1.0),3.0);
    diffuseColor.a=mix(diffuseColor.a,${glass?'.39':'.82'},crystalEdge);
    outgoingLight+=vec3(.012,.021,.028)*(.20+.80*crystalEdge);
    #include <opaque_fragment>
   `);
   shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor.rgb=mix(vec3(0.0052,0.0110,0.0097),gl_FragColor.rgb,visibility);','if(tacticalMode<.5 && visibility<.025)discard;\ngl_FragColor.rgb=mix(vec3(0.0052,0.0110,0.0097),gl_FragColor.rgb,visibility);');
  };
  m.customProgramCacheKey=()=> 'brumes-clear-crystal-v1-'+kind;spatialLights.apply(m);
  return m;
 }
 function renderTransparentBlocks(groups){
  const wanted=new Set();
  for(const kind of ['glass','ice']){
   const cells=groups.get(kind)||[];groups.delete(kind);
   const oldPlan=crystalPlans.get(kind);const batches=oldPlan?.cells===cells?oldPlan.batches:transparentShell(cells);crystalPlans.set(kind,{cells,batches});
   for(const batch of batches){
    const key=kind+'|'+batch.key;wanted.add(key);
    let entry=transparentBatches.get(key);
    const unchanged=entry&&(entry.positions===batch.positions||entry.positions.length===batch.positions.length&&entry.positions.every((v,i)=>v===batch.positions[i]));
    if(!unchanged){
     if(entry)removeReliefMesh(entry.mesh);
     const local=localSurfacePositions(batch.positions),geo=new T.BufferGeometry();
     geo.setAttribute('position',new T.BufferAttribute(local.positions,3));
     geo.setAttribute('normal',new T.Float32BufferAttribute(batch.normals,3));
     geo.computeBoundingSphere();
     // Center before Float32 packing, not after precision has been lost.
     const mesh=new T.Mesh(geo,blockMaterial(kind).side);mesh.position.fromArray(local.origin);
     mesh.userData.transparentShell=true;mesh.userData.crystalKind=kind;
     mesh.castShadow=false;mesh.receiveShadow=true;
     const raycast=mesh.raycast;
     mesh.raycast=function(raycaster,hits){const first=hits.length;raycast.call(this,raycaster,hits);for(let i=first;i<hits.length;i++)hits[i].instanceId=hits[i].faceIndex};
     reliefGroup.add(mesh);entry={mesh,positions:batch.positions};transparentBatches.set(key,entry);
    }
    // Each exterior triangle keeps its original editable source identity.
    entry.mesh.userData.blocks=batch.faceBlocks;entry.positions=batch.positions;
   }
  }
  for(const [key,entry]of transparentBatches)if(!wanted.has(key)){removeReliefMesh(entry.mesh);transparentBatches.delete(key)}
 }
 function blockMaterial(kind){if(blockMaterials.has(kind))return blockMaterials.get(kind);let def=W.BLOCKS[kind]||W.BLOCKS.grass;
 if(isCrystal(kind)){const m=crystalMaterial(kind),mats=Array(6).fill(m),entry={mats,fadeMats:mats,tex:null,topTex:null,side:m,top:m,bottom:m,fadeSide:m,fadeTop:m,fadeBottom:m};blockMaterials.set(kind,entry);return entry}
 let tex=surfaces.texture(surfaceDefinition(kind,'side').asset),topTex=surfaces.texture(surfaceDefinition(kind,'top').asset);let make=(texture,isTop=false,pass=0,face=isTop?'top':'side')=>{let m=new T.MeshStandardMaterial({color:'#ffffff',map:texture,shadowSide:def.opaque?T.DoubleSide:null,roughness:def.pattern==='glass'?.2:1,transparent:pass===1||(def.opacity??1)<1,opacity:def.opacity??1,depthWrite:pass===0&&(def.opacity??1)>.9,emissive:def.emissive?def.top:'#000000',emissiveIntensity:def.emissive?.3:0});m.onBeforeCompile=shader=>{applyTacticalFog(shader,true);Object.assign(shader.uniforms,cutUniforms,{blockCutPass:{value:pass},blockTop:{value:isTop?1:0}});shader.vertexShader='varying vec3 blockCenter;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('tacticalWorld=(modelMatrix*tacticalP).xz;',`tacticalWorld=(modelMatrix*tacticalP).xz;\nvec4 blockMid=vec4(0.,0.,0.,1.);\n#ifdef USE_INSTANCING\n blockMid=instanceMatrix*blockMid;\n#endif\n blockCenter=(modelMatrix*blockMid).xyz;`);shader.fragmentShader='varying vec3 blockCenter; uniform float blockCutEnabled; uniform vec3 blockCutOrigin; uniform float blockCutDistance; uniform vec3 blockCutDirection; uniform float blockCutRadius; uniform float blockCutOpacity; uniform float blockCutPass;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
${blockCutShader}
`);shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>',`#include <dithering_fragment>
if(blockCutPass>0.5)gl_FragColor.a*=cutAlpha;`)};m.customProgramCacheKey=()=> 'block-view-'+isTop+'-'+pass;surfaces.apply(m,{kind,face,projection:'box',grassCap:kind==='grass'&&face==='side',wallCover:face==='wall'});spatialLights.apply(m);return m};let side=make(tex),top=make(topTex,true),fadeSide=make(tex,false,1),fadeTop=make(topTex,true,1),bottom=kind==='grass'?make(surfaces.texture('dirt'),false,0,'bottom'):surfaceDefinition(kind,'bottom').endGrain?top:side,fadeBottom=kind==='grass'?make(surfaces.texture('dirt'),false,1,'bottom'):surfaceDefinition(kind,'bottom').endGrain?fadeTop:fadeSide,mats=[side,side,top,bottom,side,side],fadeMats=[fadeSide,fadeSide,fadeTop,fadeBottom,fadeSide,fadeSide];const wall=kind==='dirt'?make(tex,false,0,'wall'):side,fadeWall=kind==='dirt'?make(tex,false,1,'wall'):fadeSide;blockMaterials.set(kind,{mats,fadeMats,tex,topTex,side,top,bottom,fadeSide,fadeTop,fadeBottom,wall,fadeWall});return blockMaterials.get(kind)}
 function addBlockFade(mesh,kind){if(!cutUniforms.blockCutEnabled.value)return null;let fade=new T.InstancedMesh(mesh.geometry,mesh.userData.earth?blockMaterial(kind).fadeWall:Array.isArray(mesh.material)?blockMaterial(kind).fadeMats:blockMaterial(kind).fadeSide,mesh.instanceMatrix.count);fade.position.copy(mesh.position);fade.quaternion.copy(mesh.quaternion);fade.scale.copy(mesh.scale);fade.count=mesh.count;fade.instanceMatrix=mesh.instanceMatrix;if(mesh.userData.earth)fade.instanceColor=mesh.instanceColor;fade.boundingSphere=mesh.boundingSphere;fade.userData={...mesh.userData,cutOverlay:true};fade.raycast=()=>{};fade.receiveShadow=true;fade.renderOrder=2;reliefGroup.add(fade);return fade}
 let occlusion={hiddenObjects:new Set(),hiddenVoxels:new Set(),candidates:0},occlusionKey='',occlusionMap=null;
 function updateOcclusion(opts,phase){
 const m=opts.map,origin=fogUniforms.tacticalOrigin.value,size=fogUniforms.tacticalSize.value;
  const liquids=liquidCache(m,W,opts.mode,opts.impactEdit||localReliefEdit,opts.building&&opts.mode==='mj'&&m.camera.mode==='fly');phase('flux liquides');
  reliefScope=reliefStream(m,renderRegion,opts.terrainEpoch,[origin.x,origin.y,origin.x+size.x,origin.y+size.y],W,liquids,opts.impactEdit||localReliefEdit);phase('index relief');
  const key=JSON.stringify([m.blockRevision,structuralBuildRevision(m),opts.terrainEpoch,m.width,m.height,m.chunks.length,reliefScope.occlusionKey,opts.blockSlice,opts.mode,!!cutUniforms.blockCutEnabled.value,m.groups.map(g=>[g.id,g.visible])]);
 if(occlusionMap===m&&occlusionKey===key)return;occlusionMap=m;occlusionKey=key;occlusionBuilds++;
 // A cutaway deliberately exposes the interior: do not discard its hidden geometry.
 occlusion=cutUniforms.blockCutEnabled.value?{hiddenObjects:new Set(),hiddenVoxels:new Set(),candidates:0}:chunkOcclusion.collect(m,{region:renderRegion,objects:reliefScope.objects,slice:opts.blockSlice??32,mode:opts.mode,epoch:opts.terrainEpoch});
 }
 const earthDirectionPlans=new WeakMap(),preparedEarthMeshes=createDetachedMeshCache();let earthMeshesPrepared=0,earthMeshesReused=0,earthMeshesParked=0;
 function discardPreparedEarthMeshes(){preparedEarthMeshes.clear();}
 function earthDirections(all,map,epoch){const season=map.environment?.season,prior=earthDirectionPlans.get(all);if(prior?.map===map&&prior.epoch===epoch&&prior.season===season)return prior.directions;const bins=new Map();for(const cell of all){const dir=cell.dx+','+cell.dy,cover=wallCoverAt(map,Math.floor(cell.x+cell.dx*.25),Math.floor(cell.y+cell.dy*.25));if(!bins.has(dir))bins.set(dir,[]);bins.get(dir).push({...cell,cover});}const directions=[...bins].map(([dir,cells])=>({dir,cells,signature:JSON.stringify(cells.map(b=>[b.x,b.y,b.z,b.h,b.cover]))}));earthDirectionPlans.set(all,{map,epoch,season,directions});return directions;}
 function makeEarthMesh(ox,oy,dir,cells){
  let geometry=earthWallGeometries.get(dir);if(!geometry){geometry=earthWallGeometry(cells[0].dx,cells[0].dy);earthWallGeometries.set(dir,geometry)}
  const mesh=acceleratePlanePicking(new T.InstancedMesh(geometry,blockMaterial('dirt').wall,cells.length));mesh.userData.earth=true;mesh.position.set(ox,0,oy);
  dummy.rotation.set(0,0,0);for(let i=0;i<cells.length;i++){const b=cells[i];dummy.position.set(b.x-ox,b.z,b.y-oy);dummy.scale.set(1,b.h,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,wallCoverColor(b.cover))}
  dummy.scale.set(1,1,1);mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;mesh.receiveShadow=true;mesh.castShadow=true;mesh.computeBoundingSphere();return mesh;
 }
 function prepareIncomingEarth(opts,job){
  preparedEarthMeshes.select(opts.map);
  if(job.earthCursor===undefined)job.earthCursor=0;
  const cut=!!cutUniforms.blockCutEnabled.value,start=performance.now();let count=0;
  while(job.earthCursor<job.ids.length&&count<2&&(count===0||performance.now()-start<1.5)){
   const sector=job.ids[job.earthCursor++],all=reliefStream.prewarmWalls(opts.map,opts.terrainEpoch,sector,W);count++;if(!all?.length)continue;
   const [cx,cy]=sector.split(',').map(Number),meshes=[];
   for(const {dir,cells,signature}of earthDirections(all,opts.map,opts.terrainEpoch)){
    const key=sector+'|'+Number(cut)+'|'+dir;if(earthBatches.get(key)?.signature===signature||preparedEarthMeshes.matches(key,signature))continue;
    const mesh=makeEarthMesh(cx*16,cy*16,dir,cells);mesh.userData.earthPrepared=true;if(preparedEarthMeshes.put(key,signature,mesh)){meshes.push(mesh);earthMeshesPrepared++;}
   }
   if(meshes.length)surfacePreflight.warm(meshes);
  }
  return job.earthCursor===job.ids.length;
 }
 function syncEarthBatches(earth,cut,map,epoch){
  if(map)preparedEarthMeshes.select(map);
  const wanted=new Set();
  for(const [sector,all]of earth){
   const [cx,cy]=sector.split(',').map(Number),ox=cx*16,oy=cy*16;
   const directions=earthDirections(all,map,epoch);
    for(const {dir,cells,signature}of directions){
     const key=sector+'|'+Number(cut)+'|'+dir;wanted.add(key);let entry=earthBatches.get(key);
    if(entry?.signature===signature)continue;
    if(entry){removeReliefMesh(entry.mesh);if(entry.fade)removeReliefMesh(entry.fade)}
    let mesh=preparedEarthMeshes.take(key,signature);
    if(mesh){if(mesh.userData.earthPrepared)earthMeshesReused++;}else mesh=makeEarthMesh(ox,oy,dir,cells);reliefGroup.add(mesh);
    const fade=addBlockFade(mesh,'dirt');earthBatches.set(key,{signature,mesh,fade});markReliefShadow(mesh);
   }
  }
  for(const [key,entry]of earthBatches)if(!wanted.has(key)){
   // Only park ordinary meshes: cut overlays share instance attributes.
   // Detach first, and invalidate shadows exactly as on normal removal.
   if(map&&!entry.fade&&key.split('|')[1]==='0'){
    if(localShadowPass&&entry.mesh.castShadow)markReliefShadow(entry.mesh);reliefGroup.remove(entry.mesh);entry.mesh.userData.earthPrepared=false;if(preparedEarthMeshes.put(key,entry.signature,entry.mesh))earthMeshesParked++;
   }else{removeReliefMesh(entry.mesh);if(entry.fade)removeReliefMesh(entry.fade);}
   earthBatches.delete(key);if(!localShadowPass)shadowDirty=true;
  }
 }
 function updateRelief(opts){
  const imageKey=reliefScope.visibleObjects.filter(o=>opts.images.get(o.imageId)).map(o=>o.id+o.imageId).join(',');
  let key=opts.map.id+'|'+occlusionKey+'|'+(opts.map.blocks?(liquidCache.waterOnly(opts.map)?reliefScope.solidReliefKey:reliefScope.reliefKey):terrainGeneration)+'|'+(opts.map.blockRevision||0)+'|'+structuralBuildRevision(opts.map)+'|'+opts.mode+'|'+(opts.blockSlice??32)+'|'+imageKey+'|'+opts.map.environment?.season+'|'+(opts.localVideo?.blockMesh==='greedy'?'greedy':'classic');
  if(reliefMap===opts.map&&key===reliefKey){
   // A background reservoir result can change without a new solid revision.
   // Source-free water does not require re-indexing or rebuilding solid meshes.
   if(liquidCache.waterOnly(opts.map))renderLiquids(opts,new Map(),fogUniforms.tacticalOrigin.value,fogUniforms.tacticalSize.value);
   drainReliefUploads();return
  }
  if(reliefMap!==opts.map)clearRelief(!!(reliefMap?.id===opts.map.id&&reliefMap.blocks&&opts.map.blocks));
  const groups=new Map(),origin=fogUniforms.tacticalOrigin.value,size=fogUniforms.tacticalSize.value,cut=!!cutUniforms.blockCutEnabled.value;
  if(opts.map.blocks){
   let prepared=null,progressive=false,verifiedConstruction=false,job=null;
   // Only explicit, verified impact edits in the MJ construction view use
   // asynchronous geometry. Normal edits and unsupported browsers are exact
   // synchronous fallbacks. Keep rendering the last complete sector meanwhile.
   if(reliefWorker.available&&opts.building&&opts.mode==='mj'&&!cut&&localReliefEdit&&!localReliefEdit.placementOnly&&!localReliefEdit.manualRemoval&&Math.max(opts.map.width,opts.map.height)>64){
    if(asyncRelief?.map===opts.map&&asyncRelief.key===key){
     if(!asyncRelief.done)return;
     const request=asyncRelief;asyncRelief=null;
     if(request.results){try{prepared=sectorPlans.finish(request.job,request.results);progressive=true}catch{reliefWorkerFallbacks++}}
     else reliefWorkerFallbacks++;
    }else{
     job=sectorPlans.prepare(opts,reliefScope,occlusion,renderRegion,origin,size,cut,localReliefEdit,imageKey);
     if(job.useLocal&&job.pending.length){
      const request={map:opts.map,key,job,done:false,results:null};asyncRelief=request;pendingReliefUploads=[];
      try{
       const payload=sectorPlans.workerPayload(job,chunkOcclusion.sectorResults());
       if(reliefWorker.submit(payload,results=>{if(asyncRelief!==request)return;request.results=results;request.done=true;last.onAssetReady?.()}))return;
      }catch{reliefWorkerFallbacks++}
      asyncRelief=null;
     }
    }
   }
   if(!prepared){
    reliefWorker.cancel();asyncRelief=null;pendingReliefUploads=[];
    job=sectorPlans.prepare(opts,reliefScope,occlusion,renderRegion,origin,size,cut,localReliefEdit,imageKey);
    verifiedConstruction=!!(job.useLocal&&(localReliefEdit?.placementOnly||localReliefEdit?.manualRemoval));
    prepared=sectorPlans.buildPrepared(job);
   }
   reliefMap=opts.map;reliefKey=key;reliefBuilds++;beginRelief();localReliefEdit=null;
   localShadowPass=progressive||verifiedConstruction;if(verifiedConstruction)publishedReliefThisFrame=true;
   try{
    syncEarthBatches(prepared.earth,cut,opts.map,opts.terrainEpoch);renderLiquids(opts,prepared.groups,origin,size);renderTransparentBlocks(prepared.groups);
    if(progressive){queueReliefUploads(prepared.plans);drainReliefUploads()}else syncReliefBatches(prepared.groups,prepared.plans);
   }finally{localShadowPass=false}
   if(!progressive&&!verifiedConstruction)shadowDirty=true;return;
  }
  reliefWorker.cancel();asyncRelief=null;pendingReliefUploads=[];reliefMap=opts.map;reliefKey=key;reliefBuilds++;beginRelief();
  localReliefEdit=null;sectorPlans.reset();syncEarthBatches(new Map(),false);clearLiquidMeshes();renderTransparentBlocks(new Map());syncReliefBatches(new Map());for(let[k,b]of Object.entries(opts.map.terrain||{})){let[x,y]=k.split(',').map(Number),h=W.terrainHeight(opts.map,x,y);if(!h||!W.activeCell(opts.map,x,y)||x<origin.x||y<origin.y||x>=origin.x+size.x||y>=origin.y+size.y)continue;let kind=W.BLOCKS[b.material]?b.material:'grass';if(!groups.has(kind))groups.set(kind,[]);groups.get(kind).push({x,y,h})}for(let[k,cells]of groups){let mesh=new T.InstancedMesh(blockGeo,blockMaterial(k).mats,cells.length);for(let i=0;i<cells.length;i++){let b=cells[i];dummy.position.set(b.x+.5,b.h/2,b.y+.5);dummy.scale.set(b.w||1,b.h,b.d||1);dummy.rotation.y=-(b.angle||0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)}dummy.scale.set(1,1,1);mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();reliefGroup.add(mesh)}shadowDirty=true}
 const overlayCanvas=createCanvas(),ctx=overlayCanvas.getContext('2d'),bufferSizer=createBufferSizer(),selfFxPainter=createSelfEffectPainter(createCanvas);overlayCanvas.className='scene-labels';overlayCanvas.style.cssText='position:absolute;inset:0;pointer-events:none;width:100%;height:100%';if(!detached)canvas.parentElement?.append(overlayCanvas);
 function textureFor(im){if(!textures.has(im)){let texture=new T.Texture(im);texture.colorSpace=T.SRGBColorSpace;texture.onUpdate=()=>spriteResidency.note(texture);texture.needsUpdate=true;textures.set(im,texture)}return textures.touch(im)}
 function avatar(o,color){let key=o.type+color;if(tokenTextures.has(key))return tokenTextures.get(key);let c=createCanvas();c.width=128;c.height=256;let g=c.getContext('2d');g.clearRect(0,0,128,256);g.fillStyle='#182923';g.beginPath();g.ellipse(64,241,35,10,0,0,Math.PI*2);g.fill();g.fillStyle=color;g.beginPath();g.moveTo(26,236);g.lineTo(37,110);g.lineTo(64,89);g.lineTo(91,110);g.lineTo(102,236);g.closePath();g.fill();g.fillStyle='#00000027';g.beginPath();g.moveTo(64,90);g.lineTo(92,110);g.lineTo(102,236);g.lineTo(73,236);g.fill();g.fillStyle=o.type==='enemy'?'#a8b38b':'#e6caa5';g.beginPath();g.arc(64,68,22,0,Math.PI*2);g.fill();g.fillStyle='#35483a';g.beginPath();g.arc(64,62,24,Math.PI,Math.PI*2);g.fill();g.fillStyle='#d5ba7a';g.fillRect(35,171,57,7);g.strokeStyle='#ccd4c1';g.lineWidth=5;g.beginPath();g.moveTo(105,236);g.lineTo(112,111);g.stroke();let texture=new T.CanvasTexture(c);let pixels=g.getImageData?.(0,0,128,256)?.data;if(pixels)texture.userData.alphaImage={width:128,height:256,pixels};texture.colorSpace=T.SRGBColorSpace;tokenTextures.set(key,texture);return texture}
 function objectColor(o,map){return o.color||groupById.get(o.group)?.color||'#829875'}
 function sceneImage(o){return W.viewerImage(o,{x:camera.position.x,y:camera.position.z})}
 function tokenBack(o){let p=W.center(o);return Math.cos(W.bearing(camera.position.x-p.x,camera.position.z-p.y)-(o.facing||0))<0}
 function foliageQuality(o,opts,isPreview=false,previous='high'){
  if(isPreview&&normalizeTreePreview(opts.localVideo?.treePreview)==='light')return 'low';
  if(!isPreview&&normalizeForestLOD(opts.localVideo?.forestLOD)==='max')return 'high';
  const p=W.center(o),distance=camera.isPerspectiveCamera?Math.hypot(camera.position.x-p.x,camera.position.y-W.elevation(o,opts.map),camera.position.z-p.y):Math.max(0,50-view.scale);
  if(o.naturalTreeSite&&!isPreview&&o.treeConfig?.foliageDetail==='auto')return forestFoliageLOD(lodDistance(distance,opts.localVideo?.lod),previous,o.naturalTreeSite);
  return foliageLOD(lodDistance(distance,opts.localVideo?.lod),o.treeConfig?.foliageDetail,previous);
 }
 function previewModelKey(o,map,images){return modelKey(o,map,images)+(isUnifiedTree(o)?'|preview:'+normalizeTreePreview(last.localVideo?.treePreview):'')}
 function makeObject(o,map,images,isPreview=false){let root=new T.Group(),color=objectColor(o,map),im=images.get(sceneImage(o))||images.get(o.imageId),visual;if(o.type==='portal'&&o.portalConfig){root=createPortalModel(o);}else if(isUnifiedTree(o)&&validTreeGraph(o.treeGraph)&&usesBlockTrees(map)){const {wood,leaves}=blockTreeGeometry(T,o.treeGraph,treeFoliage(o),o.treeConfig,o.treeVariantSeed??o.treeConfig?.seed??0);const material=new T.MeshStandardMaterial({color:'#ffffff',roughness:.92});surfaces.apply(material,{kind:o.material||'oak',face:'side',projection:'uv'});const trunk=new T.Mesh(wood,material);trunk.receiveShadow=!isPreview;trunk.userData.ownedGeometry=true;root.add(trunk);if(leaves.index.count){const leafMat=new T.MeshStandardMaterial({color:o.treeConfig?.foliageColor||'#52763a',roughness:1});surfaces.apply(leafMat,{kind:treeLeafMaterialKind(o.treeConfig),face:'side',projection:'box'});const leaf=new T.Mesh(leaves,leafMat);voxelLeafShadows.attach(leaf);leaf.receiveShadow=!isPreview;leaf.userData.ownedGeometry=true;leaf.userData.noShadow=isPreview||o.treeConfig?.foliageShadow==='off';root.add(leaf);}else leaves.dispose();}else if(isUnifiedTree(o)&&validTreeGraph(o.treeGraph)){const material=['side','top'].map(face=>{const m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.92});surfaces.apply(m,{kind:o.material||'oak',face,projection:'uv'});return m});const mesh=new T.Mesh(unifiedTreeGeometry(T,o.treeGraph,isPreview&&normalizeTreePreview(last.localVideo?.treePreview)==='light'?'low':'high'),material);mesh.receiveShadow=!isPreview;mesh.userData.ownedGeometry=true;root.add(mesh);
 // Real alpha-cutout foliage casts shadows at the active visual LOD.
 const clusters=treeFoliage(o);
 if(clusters.length){
  const quality=foliageQuality(o,last,isPreview),foliage=new T.Mesh(foliageGeometry(T,clusters,o.treeConfig,quality),foliageMaterial(T,o.treeConfig));
  if(isPreview){foliage.material.forceSinglePass=true;foliage.material.alphaTest*=.46;}installFoliagePicking(foliage);foliage.userData.ownedGeometry=true;foliage.userData.noShadow=isPreview||o.treeConfig.foliageShadow==='off';foliage.receiveShadow=!isPreview;root.add(foliage);root.userData.foliage={mesh:foliage,clusters,quality};root.userData.releaseLOD=()=>treeLODQueue.release(root.userData.foliage);
 }
 }else if(o.type==='block'){if(isPreview||im||hasBlockForm(o)){let material=isLiquid(o.material)?new T.MeshStandardMaterial({color:normalizeLiquidStyle(o.material,o.liquidStyle).colorA,roughness:.5,transparent:true,opacity:.7}):im?new T.MeshStandardMaterial({map:textureFor(im),color:'#ffffff',roughness:.9}):isCrystal(o.material)?crystalMaterial(o.material):blockMaterial(o.material||'stone').mats.map((m,i)=>{let c=m.clone();surfaces.apply(c,{kind:o.material||'stone',face:i===2?'top':i===3?'bottom':'side',projection:isSpatialForm(o.blockForm)?'uv':'box',grassCap:!isSpatialForm(o.blockForm)&&o.material==='grass'&&i!==2&&i!==3});return c}),mesh=new T.Mesh(hasBlockForm(o)?formGeometry(T,o):new T.BoxGeometry(o.w,o.height,o.d),material);mesh.position.y=hasBlockForm(o)?0:o.height/2;mesh.receiveShadow=true;mesh.userData.ownedGeometry=true;root.add(mesh)}}else if(o.surface||o.mountNormal){let backing=new T.Mesh(new T.BoxGeometry(o.w||.85,o.height||.85,.045),new T.MeshStandardMaterial({color:o.color||'#8c6842',roughness:.85}));backing.userData.ownedGeometry=true;root.add(backing);let w=(o.w||.85)-.1,h=(o.height||.85)-.1;if(im){let ratio=Math.min(w/im.width,h/im.height);w=im.width*ratio;h=im.height*ratio}let face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({color:im?'#ffffff':'#d7c9a1',map:im?textureFor(im):null,roughness:.9,transparent:!!im,alphaTest:.04,side:T.DoubleSide}));face.position.z=.028;face.userData.ownedGeometry=true;root.add(face);root.userData.surface=true;}else if((im&&!W.isSegment(o))||W.character(o)){let material;if(o.flat&&im){material=new T.MeshBasicMaterial({map:textureFor(im),transparent:true,alphaTest:.04,side:T.DoubleSide});visual=new T.Mesh(floorGeo,material);visual.scale.set(o.w||1,1,o.d||1);visual.position.y=.025;root.add(visual)}else{material=new T.MeshBasicMaterial({map:im?textureFor(im):avatar(o,color),transparent:true,alphaTest:.04,depthWrite:true,side:T.DoubleSide});let geo=new T.PlaneGeometry(1,1);geo.translate(0,.5,0);visual=new T.Mesh(geo,material);visual.userData.ownedGeometry=true;let h=(o.height||1.8)*(o.scale||1)*(im?1:1.16),ratio=im?im.width/im.height:.5;visual.scale.set(h*ratio,h,1);visual.position.y=.025;root.add(visual);let shade=new T.Mesh(new T.CircleGeometry(.44,24),new T.MeshBasicMaterial({map:contactTexture,color:'#07150d',transparent:true,opacity:.24,depthWrite:false}));shade.rotation.x=-Math.PI/2;shade.position.y=.018;shade.userData.contact=true;shade.userData.ownedGeometry=true;root.add(shade);if(!isPreview){const proxy=makeShadowVolume(o,W.character(o),proxyGeometry);root.userData.shadowVolume=proxy;root.add(proxy)}}if((!!o.flip !== !!(o.tokenFixed&&!o.flat&&tokenBack(o)))&&visual.material.map){visual.material.map=visual.material.map.clone();visual.material.map.repeat.x=-1;visual.material.map.offset.x=1;visual.material.userData.ownedMap=true}root.userData.image=im||visual.material.map?.userData.alphaImage;root.userData.sprite=visual;root.userData.isBillboard=!o.flat&&!o.tokenFixed;}else{root=ASSETS[o.type]?assetLibrary.make(o):makeModel(o,color);if(im&&W.isSegment(o)){root.userData.wallTexture=true;let replaced=new Set();root.traverse(child=>{if(!child.isMesh)return;replaced.add(child.material);let material=child.material.clone(),tex=textureFor(im).clone();tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(Math.max(.1,Math.hypot(o.x2-o.x,o.y2-o.y))/(o.textureScale||1),Math.max(.1,o.height)/(o.textureScale||1));material.map=tex;material.color.set('#ffffff');material.userData.ownedMap=true;child.material=material;});for(let material of replaced)material.dispose();}}
 const decorated=new Set();root.traverse(child=>{if(!child.isMesh)return;for(let material of Array.isArray(child.material)?child.material:[child.material]){if(decorated.has(material)||!material.userData.surfaceKind||material.userData.ownedMap)continue;decorated.add(material);surfaces.apply(material,{kind:material.userData.surfaceKind,detailOnly:!!material.userData.surfaceDetailOnly,projection:'box'})}});
 root.traverse(child=>{if(child.isMesh||child.isSprite){for(const m of Array.isArray(child.material)?child.material:[child.material])if(!m.userData.portalSurface)spatialLights.apply(m);if(child.isMesh&&!isPreview&&o.type==='block'&&W.BLOCKS[o.material]?.emissive)child.customDistanceMaterial=emitterShadows.get(o.w||1,o.height||1,o.d||1);if(child.isMesh&&o.type==='block'&&isVoxelFoliage(o.material))voxelLeafShadows.attach(child);child.userData.objectId=o.id;child.userData.type=o.type;child.userData.materialBases=(Array.isArray(child.material)?child.material:[child.material]).map(m=>({opacity:m.opacity,color:m.color.clone()}));child.userData.pickable=!child.userData.contact&&!child.userData.shadowOnly}});return root}
 const naturalModelKeys=new WeakMap(),sealedGraphKeys=new WeakMap();
 function naturalGraphKey(graph){if(!sealedNaturalGraph(graph))return JSON.stringify(graph)??'null';let key=sealedGraphKeys.get(graph);if(key===undefined){key=JSON.stringify(graph);sealedGraphKeys.set(graph,key);}return key;}
 function modelKey(o,map,images){const actor=W.character(o),natural=!!o.naturalTreeSite;const base=JSON.stringify([assetLibrary.version(o.type),o.type,o.type==='portal'&&o.portalConfig?{...o.portalConfig,pitch:0,exitPitch:0}:null,o.type==='tree'&&usesBlockTrees(map),o.w,o.d,o.height,o.scale,o.variant,o.canopy,o.open,W.isSegment(o)?Math.hypot(o.x2-o.x,o.y2-o.y):null,objectColor(o,map),actor?null:sceneImage(o),actor?!!o.flat&&!!(images.get(sceneImage(o))||images.get(o.imageId)):!!images.get(sceneImage(o)),o.flat,o.tokenFixed,actor?null:o.tokenFixed&&!o.flat&&tokenBack(o),actor?null:o.flip,o.shadow,o.textureScale,o.rise,o.surface,o.material,o.mountNormal,o.liquidStyle,o.blockForm,o.formFlip,o.formMirror,o.formConnect,o.formConnections,o.formConnectionSizes,o.formDiagonalLinks,o.formRadius,o.formOffset,o.formRoot,o.formTip,o.formOrganicLinks,natural?null:o.treeGraph,o.treeConfig?.key,o.treeConfig?.architecture,o.treeConfig?.foliageLayout,o.treeConfig?.height,o.treeConfig?.foliageStyle,o.treeConfig?.foliageDensity,o.treeConfig?.foliageSize,o.treeConfig?.foliageIrregularity,o.treeConfig?.foliageStart,o.treeConfig?.foliageColor,o.treeConfig?.foliageDetail,o.treeConfig?.foliageShadow,o.treeVariantSeed,natural?null:o.foliageMask]);
  if(!natural)return base;
  const revision=structuralBuildRevision(map),epoch=last.terrainEpoch,previous=naturalModelKeys.get(o);
  if(previous?.map===map&&previous.base===base&&previous.graph===o.treeGraph&&previous.mask===o.foliageMask&&previous.revision===revision&&previous.epoch===epoch)return previous.key;
  const key=base+'|['+naturalGraphKey(o.treeGraph)+','+(JSON.stringify(o.foliageMask)??'null')+']';naturalModelKeys.set(o,{map,base,graph:o.treeGraph,mask:o.foliageMask,revision,epoch,key});return key;
 }
 const strengthMemo=new WeakMap(),ambientMemo=new WeakMap();
 function memoVisibility(memo,o,opts,fn){if(opts.visionEpoch===undefined)return fn(o,opts);let key=[opts.mode,opts.terrainEpoch,opts.visionEpoch,opts.visionTransition||opts.map.camera.mode==='first'?frame:0,o.x,o.y,W.elevation(o,opts.map),o.height,o.w,o.d,o.secret].join('|'),entry=memo.get(o);if(entry?.key===key&&entry.map===opts.map&&entry.sight===opts.sight&&entry.lights===opts.lights)return entry.value;let value=fn(o,opts);memo.set(o,{key,map:opts.map,sight:opts.sight,lights:opts.lights,value});return value}
 function strength(o,opts){return memoVisibility(strengthMemo,o,opts,rawStrength)}
 function ambientStrength(o,opts){if(opts.map.camera.mode==='first')return firstPersonVisible(o,opts)?1:0;return memoVisibility(ambientMemo,o,opts,W.ambientStrength)}
 function firstPersonVisible(o,opts){
  const a=opts.observers?.[0];if(!a||o.secret)return false;if(a.id===o.id)return true;
  const p=W.center(o),from=W.center(a),d=Math.hypot(p.x-from.x,p.y-from.y);
  if(d>Math.max(a.vision?.range||12,a.vision?.far??64)||fogSet.has(W.cellKey(p.x,p.y)))return false;
  const eye=W.elevation(a,opts.map)+Math.min(W.eyeHeight(a),opts.map.camera.firstEye??Infinity),target=W.elevation(o,opts.map)+Math.min(W.eyeHeight(o),1.4);
  return W.terrainLineClear(opts.map,from,p,eye,target)&&!W.sightHit(opts.map,from,p,opts.lights?.walls||[],a.id,eye,target)
 }
 // Sparse live confirmation for previously displayed characters. Cache by
 // pose/light revision instead of recasting every remembered terrain tile.
 const actorSightMemo=new WeakMap();
 function pendingActorSight(o,opts){
  const p=W.center(o),k=W.cellKey(p.x,p.y),entry=actorSightMemo.get(o);
  if(entry?.map===opts.map&&entry.lights===opts.lights&&entry.key===opts.visionKey&&entry.cell===k&&entry.epoch===opts.terrainEpoch)return entry.value;
  let value=0;
  if(!fogSet.has(k)&&opts.lights)for(const a of opts.observers||[]){
   if(W.levelOf(a)!==(opts.map.editLevel||0))continue;
   const v=W.perception(opts.map,a,Math.floor(p.x),Math.floor(p.y),opts.lights);
   if(v.allowed)value=Math.max(value,v.detail||0,v.haze||0);
  }
  actorSightMemo.set(o,{map:opts.map,lights:opts.lights,key:opts.visionKey,cell:k,epoch:opts.terrainEpoch,value});return value
 }
 function rawStrength(o,opts){if(opts.mode==='mj')return 1;if(W.levelOf(o)!==(opts.map.editLevel||0)&&!(o.type==='stairs'&&W.levelOf(o)+(o.rise||1)===(opts.map.editLevel||0)))return 0;if(o.secret)return 0;if(opts.map.transitionLevel!==undefined&&['platform','balcony','stairs'].includes(o.type)&&W.levelOf(o)<=Math.max(opts.map.editLevel||0,opts.map.transitionLevel))return .7;let p=W.center(o);
 if(opts.map.camera.mode==='first'){
  if(fogSet.has(W.cellKey(p.x,p.y)))return 0;
  // Physical geometry is depth-tested by WebGL. Hidden information still
  // needs a direct eye-to-target ray, including screen-space labels.
  if(!W.character(o))return 1;
  return firstPersonVisible(o,opts)?1:0
 }
 const character=W.character(o),cell=W.cellKey(p.x,p.y);
 if(fogSet.has(cell))return 0;
 if(character&&opts.observers?.some(a=>a.id===o.id))return 1;
 let value=(x,y)=>{const k=W.cellKey(x,y);
  if(!character)return opts.sightDisplay?.get(k)??(opts.vision?.has(k)?1:0);
  const v=opts.sight?.get(k);return Math.max(v?.detail||0,v?.haze||0);
 };if(W.isSegment(o)){let dx=o.x2-o.x,dy=o.y2-o.y,len=Math.hypot(dx,dy)||1;let visible=0,steps=Math.min(32,Math.max(1,Math.ceil(len)));for(let i=0;i<=steps;i++){let x=o.x+dx*i/steps,y=o.y+dy*i/steps;visible=Math.max(visible,value(x-dy/len*.55,y+dx/len*.55),value(x+dy/len*.55,y-dx/len*.55))}return visible}
 // A closed built door must be visible from its exposed sides, even if its
 // own opaque footprint prevents a ground ray from reaching its centre.
 if(W.isDoor(o)){
  const b=doorSlabs(opts.map,o,W)[0],c=Math.cos(b.angle),s=Math.sin(b.angle),n=Math.min(32,Math.max(1,Math.ceil(b.w))),offset=b.d/2+.4;let v=value(p.x,p.y);
  for(let i=0;i<=n;i++){const k=(i/n-.5)*b.w;v=Math.max(v,value(b.x+k*c-offset*s,b.y+k*s+offset*c),value(b.x+k*c+offset*s,b.y+k*s-offset*c))}
  return v;
 }
 let visibility=value(p.x,p.y);
 if(character&&visibility<.55&&opts.visionPending&&(opts.sightDisplay?.get(cell)||0)>.38)visibility=Math.max(visibility,pendingActorSight(o,opts));
 // A visible ground tile does not reveal an actor above a solid ceiling.
 if(visibility>0&&W.character(o)&&opts.observers?.length&&!opts.observers.some(a=>{
  if(a.id===o.id)return true;
  let from=W.center(a),eye=W.elevation(a,opts.map)+W.eyeHeight(a),target=W.elevation(o,opts.map)+W.eyeHeight(o);
  return W.terrainLineClear(opts.map,from,p,eye,target)&&!W.sightHit(opts.map,from,p,opts.lights?.walls||[],a.id,eye,target);
 }))return 0;
 return visibility}
 function updateActorImage(root,o,images){
 if(!W.character(o)||!root.userData.sprite)return;const sprite=root.userData.sprite,im=images.get(sceneImage(o))||images.get(o.imageId),flipped=!!o.flip!==!!(o.tokenFixed&&!o.flat&&tokenBack(o));
 if(root.userData.directionImage===im&&root.userData.directionFlip===flipped&&root.userData.directionReady)return;
 const material=sprite.material,source=im?textureFor(im):avatar(o,objectColor(o,last.map)),hadMap=!!material.map;
 if(material.userData.ownedMap)material.map?.dispose();material.userData.ownedMap=false;
 material.map=source;
 // Mirror the geometry, not the GPU texture.
 if(hadMap!==!!material.map)material.needsUpdate=true;
 if(!o.flat){const h=(o.height||1.8)*(o.scale||1)*(im?1:1.16);sprite.scale.set(h*(im?im.width/im.height:.5),h,1)}
 sprite.scale.x=(flipped?-1:1)*Math.abs(sprite.scale.x);root.userData.image=im||source.userData.alphaImage;root.userData.directionImage=im;root.userData.directionFlip=flipped;root.userData.directionReady=true;
 }
 function markObjectShadow(root,o){
  if(!gpu.shadowMap.enabled)return;
  if(!localObjectShadowPass||!hasBlockForm(o)){shadowDirty=true;return}
  const p=W.center(o),h=o.height||1,r=Math.hypot(o.w||1,o.d||1,h)/2;
  changedShadowBounds.push(new T.Sphere(new T.Vector3(p.x,W.elevation(o,last.map)+h/2,p.y),r));
 }
 let localObjectShadowPass=false;
 function updateObject(root,o,opts,isGhost=false){const visual=!isGhost&&opts.mode==='mj'&&W.character(o)?opts.remotePoses?.get(o.id):null;updateActorImage(root,visual?{...o,facing:visual.facing}:o,opts.images);let p=W.center(o),angle=W.isSegment(o)?Math.atan2(o.y2-o.y,o.x2-o.x):(visual?.facing??o.facing??0);root.position.set(visual?.x??p.x,visual?.z??W.elevation(o,opts.map),visual?.y??p.y);root.rotation.y=o.tokenFixed?Math.PI-angle:-angle;if(root.userData.isBillboard)root.userData.sprite.rotation.y=Math.atan2(camera.matrixWorld.elements[8],camera.matrixWorld.elements[10])-root.rotation.y;if(o.mountNormal){const n=o.mountNormal;root.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(n.x,n.z,n.y));root.rotateZ(-angle);}else if(o.surface){let b=o.surface.block,n=o.surface.normal;root.position.set(b.x+.5+n.x*.525,b.z+W.blockSize(opts.map,b.x,b.y,b.z)/2+n.z*(W.blockSize(opts.map,b.x,b.y,b.z)/2+.025),b.y+.5+n.y*.525);root.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(n.x,n.z,n.y));root.rotateZ(-angle);}if(o.type==='portal'&&o.portalConfig){root.position.set(p.x,W.elevation(o,opts.map),p.y);root.rotation.set(0,-angle,0);const pitch=o.portalConfig.pitch||0;if(root.userData.portalSurface)root.userData.portalSurface.rotation.x=pitch;}let s=strength(o,opts),fogged=fogSet.has(W.cellKey(p.x,p.y));let supportVisible=!o.surface||!!W.blockAt(opts.map,o.surface.block.x,o.surface.block.y,o.surface.block.z);let levelVisible=supportVisible&&!!(W.levelOf(o)<=Math.max(opts.portalObservation?.level??opts.map.editLevel??0,opts.map.transitionLevel||0)||(opts.mode==='mj'&&opts.map.showUpper));if(W.ROOFS.includes(o.type)&&opts.map.hideRoofs)levelVisible=false;const wasVisible=root.visible;root.visible=isGhost||(levelVisible&&o.visible!==false&&groupById.get(o.group)?.visible!==false&&s>(W.character(o)?.38:.025));let alpha=(o.opacity??1)*(isGhost?.46:opts.mode==='mj'&&(o.secret||fogged)?.17:s);if(!isGhost&&!opts.portalPreview&&opts.map.camera.mode==='first'&&o.id===opts.map.camera.followId){root.visible=false;alpha=0}const physicalAlpha=alpha;if(!isGhost&&wasVisible!==root.visible)markObjectShadow(root,o);if(opts.brush?.sourceId===o.id)alpha*=.22;if(o.surface&&cutUniforms.blockCutEnabled.value&&cutAlphaAt(root.position)<.999)alpha*=cutUniforms.blockCutOpacity.value;
 if(!isGhost&&opts.cutaway&&W.ROOFS.includes(o.type)){let selected=objectById.get(opts.selection);if(selected&&W.character(selected)){let c=W.center(selected),b=W.bounds(o);if(c.x>=b.x&&c.x<=b.x+b.w&&c.y>=b.y&&c.y<=b.y+b.h&&W.levelOf(selected)<=W.levelOf(o))alpha*=.12}}
 if(!camera.isPerspectiveCamera&&!isGhost&&opts.cutaway&&opts.selection!==o.id&&['wall','door','tree','column','house','tent','shelf'].includes(o.type)){let selected=objectById.get(opts.selection);if(selected){let p1=screen(p.x,p.y),q=W.center(selected),p2=screen(q.x,q.y);if(W.depth(o,view)>W.depth(selected,view)&&Math.abs(p1.x-p2.x)<view.scale*(W.isSegment(o)?Math.hypot(o.x2-o.x,o.y2-o.y):Math.max(o.w||1,o.canopy||1.35))*1.5&&p1.y>p2.y-view.scale&&p1.y-p2.y<view.scale*(o.height||1))alpha*=.22}}
 if(!W.character(o)&&!o.surface&&cutUniforms.blockCutEnabled.value&&o.type!=='floor'){let sample=root.position.clone();sample.y+=(o.height||1)*.6;if(cutAlphaAt(sample)<.999)alpha*=opts.portalObservation?.cutaway?0:.18;}if(opts.map.camera.mode==='third'&&o.id===(opts.map.camera.followId||opts.selection)){let eye=root.position.clone();eye.y+=1;alpha*=W.clamp((camera.position.distanceTo(eye)-.35)/1.2,0,1);}root.userData.alpha=alpha;root.userData.object=o;
 // Keep the current geometry while a small native-refresh queue services
 // changed LODs. Reversing direction can reuse the cached previous mesh.
 const leaf=root.userData.foliage;if(leaf&&root.visible){const quality=foliageQuality(o,opts,isGhost,leaf.quality);treeLODQueue.request(leaf,quality,q=>foliageGeometry(T,leaf.clusters,o.treeConfig,q),()=>{if(leaf.mesh.castShadow&&!isGhost)treeLODShadowPending=true},root.position.distanceTo(camera.position));}
 // Camera position and sprites can change without changing any mesh material.
 const materialState=[alpha,physicalAlpha>.55,root.visible,o.shadow!==false,opts.map.lighting.shadows!==false,isGhost,isGhost?!!opts.brush?.valid:true].join('|');
 if(root.userData.materialState===materialState)return root.visible;
 root.userData.materialState=materialState;root.traverse(child=>{if(!child.material)return;const casts=!child.userData.noShadow&&!isGhost&&o.shadow!==false&&root.visible&&physicalAlpha>.55&&!child.userData.contact&&(!root.userData.sprite||child.userData.shadowOnly);if(child.castShadow!==casts&&!isGhost)markObjectShadow(root,o);child.castShadow=casts;if(child.userData.shadowOnly)return;const mats=Array.isArray(child.material)?child.material:[child.material];mats.forEach((material,i)=>{const base=child.userData.materialBases[i];if(material.userData.portalSurface){material.uniforms.opacity.value=alpha;material.depthWrite=!isGhost&&alpha>.55;return;}material.opacity=alpha*(base.opacity??1);let transparent=!!root.userData.sprite||!!child.isSprite||isGhost||material.opacity<.995;if(material.transparent!==transparent){material.transparent=transparent;material.needsUpdate=true}material.depthWrite=!isGhost&&!child.userData.contact&&material.opacity>.55;material.color.copy(base.color);if(isGhost&&!opts.brush.valid)material.color.lerp(new T.Color('#f08c7a'),.7)});if(child.userData.contact)child.visible=!isGhost&&o.shadow!==false&&opts.map.lighting.shadows!==false;});return root.visible;}
 // Prepare incoming ground descriptors while the old coherent horizon is
 // still displayed. The regular update validates descriptors again on commit.
 let incomingGround=null,streamPrepared=0,streamFrameMs=0,streamThrottled=0,streamImpactRetained=0,streamImpactDeferred=0,streamSurfaceSlices=0,streamSurfaceSliceMs=0,streamGroundIndexReuses=0,streamGroundIndexBuilds=0,streamGroundIndexMs=0,streamGroundIndexMaxMs=0;
 const chunkWorkers=createChunkWorkerPool(chunkWorkerFactory,{count:chunkWorkerCount,onReady:()=>last.onAssetReady?.(),remote:globalThis.brumesWorldStorage?.chunkServer||null,nexus:nexusChunkCache,workMetrics:chunkWorkMetrics,flow});
 // Keep incoming real trees detached until the associated terrain is ready.
 // Only one complete tree model is prepared per rendered frame. Its mesh
 // buffers are preflighted without changing the existing visible forest.
 const preparedForestModels=new Map();let preparedForestMap=null,forestModelsPrepared=0,forestModelsReused=0,forestModelsCold=0;
 function discardPreparedForestModels(){for(const {root}of preparedForestModels.values())disposeModel(root);preparedForestModels.clear();preparedForestMap=null;}
 function prepareIncomingForest(opts,region,job){
  const map=opts.map;
  if(!job.forestModels){job.forestModels=map.objects.filter(o=>o.type==='tree'&&o.naturalTreeSite&&region.object(o)&&(portalInitialWaiting||!renderRegion?.object(o)));job.forestCursor=0;}
  while(job.forestCursor<job.forestModels.length){
   const o=job.forestModels[job.forestCursor++];if(cache.has(o.id)||preparedForestModels.has(o.id))continue;
   const key=modelKey(o,map,opts.images),root=makeObject(o,map,opts.images);
   const meshes=root.children.filter(m=>m.isMesh);
   for(const mesh of meshes)root.remove(mesh);
   try{surfacePreflight.warm(meshes)}finally{for(const mesh of meshes)root.add(mesh)}
   preparedForestMap=map;preparedForestModels.set(o.id,{key,root,transform:''});forestModelsPrepared++;
   break;
  }
  return job.forestCursor===job.forestModels.length;
 }
 function cancelIncomingPreparation(){
  // Obsolete destinations must not keep an expensive packed forest worker
  // busy. Only detached work is retired; live geometry/collision stays put.
  incomingGround=null;chunkWorkers.cancel();cancelGroundWarm();discardPreparedForestModels();
  nearSurfaces.cancel();naturalVegetation.cancelPreparation(true);horizon.cancelPreparation(true);
 }
 function prepareIncomingGround(opts,region,plan,key,stageRadius){
  const map=opts.map,revision=JSON.stringify([opts.terrainEpoch,map.blockRevision,structuralBuildRevision(map),map.width,map.height,map.environment?.season,map.terrainGenerator]),
   context=JSON.stringify([map.width,map.height,map.environment?.season,map.terrainGenerator]);
  const sameWindow=incomingGround?.map===map&&incomingGround.region===region&&incomingGround.chunks===map.chunks&&incomingGround.ground===map.ground&&incomingGround.floor===map.floor&&incomingGround.generator===map.terrainGenerator&&incomingGround.context===context;
  const edit=opts.impactEdit||localReliefEdit,editing=edit?.map===map&&edit.to===opts.terrainEpoch&&(edit.manualRemoval||edit.impactOnly);
  // A wider visual ring does not invalidate already sampled nearby chunks.
  // Reuse the installed database/worker results and detached near surfaces.
  if(sameWindow&&incomingGround.revision===revision)incomingGround.key=key;
  const same=sameWindow&&incomingGround.key===key;
  let retained=false;
  if(sameWindow&&(same||edit?.impactOnly)&&incomingGround.revision!==revision&&canRetainChunkPreparation(incomingGround,map,opts.terrainEpoch,edit)){
   // Keep submitted/ready worker results. Their sampled halo is unchanged.
   const {snapshot:indexState}=groundIndexes.read(map,opts.terrainEpoch,incomingGround.indexState,edit);
   Object.assign(incomingGround,{indexState,edits:indexState.index,key,revision,epoch:opts.terrainEpoch,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0,surfaceSpecs:null,surfaceDraft:null,nearForest:null,forestModels:null,forestCursor:0});
   retained=true;if(edit.impactOnly)streamImpactRetained++;
   // Staged mesh and vegetation plans include current solids; revalidate
   // them later, without throwing away the already sampled terrain.
  }
  // Never spend the destructive frame creating a replacement prefetch.
  // Exact local terrain publication below remains immediate; obsolete
  // background work is revalidated or canceled on the next ordinary frame.
  if(editing&&!foregroundInitialWaiting&&!portalInitialWaiting){if(edit.impactOnly)streamImpactDeferred++;return false;}
  if(!retained&&(!same||incomingGround.revision!==revision)){
   const candidates=[...region.chunks].filter(id=>terrainMap!==map||!renderRegion?.chunks.has(id)||!terrainChunks.has(id));
   const forward=camera.getWorldDirection(new T.Vector3());
   const ids=orderChunkWaves(candidates,camera.position.x,camera.position.z,forward.x,forward.z);
   cancelGroundWarm();chunkWorkers.cancel();discardPreparedForestModels();preparedEarthMeshes.select(map);
   // The committed index is already the exact set of sparse edit keys
   // for this map revision. The camera window is not a terrain mutation.
   const indexStart=performance.now(),indexKey=[opts.terrainEpoch,map.blockRevision,map.width,map.height].join('|');
   const {snapshot:indexState,reused:reuseIndex}=groundIndexes.read(map,opts.terrainEpoch,groundIndexState,edit);
   const edits=indexState.index;
   // The secondary is hidden while this initial job is pending. Adopt
   // its descriptor/index ownership now so the eventual exact commit
   // does not clear and recompute the chunks that were just prepared.
   if(opts.portalPreview&&portalInitialWaiting||!opts.portalPreview&&foregroundInitialWaiting){
    if(terrainMap!==map)terrainChunks.clear();
    terrainMap=map;terrainEpoch=opts.terrainEpoch;terrainChunksRef=map.chunks;groundIndexState=indexState;groundEditIndex=edits;groundDataKey=indexKey;committedGround=null;terrainKey='';groundBatchKey='';
   }
   if(reuseIndex)streamGroundIndexReuses++;else streamGroundIndexBuilds++;
   streamGroundIndexMs=performance.now()-indexStart;streamGroundIndexMaxMs=Math.max(streamGroundIndexMaxMs,streamGroundIndexMs);
   incomingGround={map,key,revision,context,epoch:opts.terrainEpoch,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0,region,chunks:map.chunks,ground:map.ground,floor:map.floor,generator:map.terrainGenerator,ids,cursor:0,edits,indexState,parallelDone:new Set()};
  }
  const job=incomingGround;
  if(job.cursor>=job.ids.length)return finishIncomingSurfaces(opts,region,plan,key,job,stageRadius);
  // A single 16x16 chunk is the smallest preparation unit. If the previous
  // render was expensive, leave one or two frames free before doing more.
  const period=streamFrameMs>=20?3:streamFrameMs>=12?2:1;
  if(frame%period!==0){streamThrottled++;return false;}
  // Far and near workers own independent plans. Start the far preparation
  // as soon as the exact horizon result exists, not after every near chunk.
  if(plan&&map.terrainGenerator?.version===5)horizon.prepare(opts,region,plan,key,stageRadius??horizonRadius(map,opts,camera));
  if(map.terrainGenerator?.version===5&&!job.parallelDisabled){
   const status=chunkWorkers.advance(job,result=>{
    installNaturalChunk(map,result);
    if(result.entry){terrainChunks.set(result.id,result.entry);streamPrepared++}
    reliefStream.acceptPrewarm(map,opts.terrainEpoch,result.id,result.earth,result.earthWalls);
    job.parallelDone.add(result.id);job.cursor++;
   });
   if(status!=='unavailable')return false;
   // Completed jobs may arrive out of order: preserve installed chunks
   // and resume the exact synchronous path only for remaining IDs.
   job.ids=job.ids.filter(id=>!job.parallelDone.has(id));job.cursor=0;job.parallelDisabled=true;
   if(!job.ids.length)return false;
  }
  const prepared=advanceChunkPreparation(job,id=>{
   const [cx,cy]=id.split(',').map(Number),entry=groundChunkDescriptor(map,cx,cy,job.edits,terrainChunks.get(id));
   if(entry){terrainChunks.set(id,entry);streamPrepared++}
   // Prepare the actual natural wall descriptors rather than merely warming
   // the noise cache. They are reused by the relief stream on publication.
   reliefStream.prewarm(map,opts.terrainEpoch,id,W);
  },()=>performance.now(),1,1);
  return prepared&&map.terrainGenerator?.version!==5;
 }
 // Exactly the same clamped chunk window and traversal order are used
 // for preparation and for publication. A mismatch must never consume
 // an incoming plan for the wrong set of source rectangles.
 function perspectiveGroundWindow(map,region){
  const b=region.bounds,x0=Math.max(0,Math.min(map.width-1,Math.floor(b.x0/16)*16)),y0=Math.max(0,Math.min(map.height-1,Math.floor(b.y0/16)*16));
  return {x0,y0,x1:Math.max(x0+1,Math.min(map.width,Math.ceil(b.x1/16)*16)),y1:Math.max(y0+1,Math.min(map.height,Math.ceil(b.y1/16)*16))};
 }
 const groundSignature=(x0,y0,region,signatures)=>x0+','+y0+'|'+(region?.terrainView?region.key:'exact')+'|'+signatures.join(';');
 const nearForestSignature=(map,signature)=>signature+'|'+structuralBuildRevision(map)+'|'+(map.blockRevision||0);
 // Prepare the same exact descriptors as updateTerrain, one chunk at a
 // time, followed by one surface bin per cooperative slice. No incomplete
 // draft can publish; a changed map/epoch cancels the draft above.
 function* incomingSurfaceSteps(opts,region,job){
  const map=opts.map,entries=[],rects=[],signatures=[],{x0,y0,x1,y1}=perspectiveGroundWindow(map,region);
  for(let cy=Math.floor(y0/16);cy<Math.ceil(y1/16);cy++)for(let cx=Math.floor(x0/16);cx<Math.ceil(x1/16);cx++){
   const id=cx+','+cy;if(!region.chunks.has(id))continue;
   const entry=groundChunkDescriptor(map,cx,cy,job.edits,terrainChunks.get(id));
   if(entry){terrainChunks.set(id,entry);entries.push([id,entry]);signatures.push(entry.signature);
    if(!region.terrainView||region.terrainView.chunks.has(id))rects.push(...entry.rects);}
   yield;
  }
  const specs=yield* nearSurfacePlanner.steps(map,entries,region,naturalWaterOccupancy(map,opts.impactEdit||localReliefEdit));
  return {surfaceSpecs:specs,surfaceKey:surfaceSetKey(specs),nearForest:{rects:registerNearVegetationChunks(rects,entries,region),origin:region.origin,radius:Math.max(opts.portalPreview?48:96,Math.hypot(x1-x0,y1-y0)/2),signature:groundSignature(x0,y0,region,signatures)}};
 }
 function finishIncomingSurfaces(opts,region,plan,key,job,stageRadius){
  const map=opts.map;if(map.terrainGenerator?.version!==5)return true;
  const farReady=!plan||horizon.prepare(opts,region,plan,key,stageRadius??horizonRadius(map,opts,camera));
  if(!job.surfaceSpecs){
   const draft=job.surfaceDraft??=( {iterator:incomingSurfaceSteps(opts,region,job),done:false} );
   const before=draft.slices||0,done=advancePlan(draft,()=>performance.now(),1.5,12);streamSurfaceSlices+=(draft.slices||0)-before;streamSurfaceSliceMs=draft.lastMs||0;
   if(!done)return false;
   Object.assign(job,draft.result);job.surfaceDraft=null;
  }
  if(!nearSurfaces.prepare(map,job.surfaceKey,job.surfaceSpecs)){nearSurfaces.advance(1,1.5);return false}
  const v=job.nearForest;
  if(!naturalVegetation.prepare(map,v.rects,v.origin,v.radius,1000,nearForestSignature(map,v.signature),true,null,false,normalizeForestLOD(opts.localVideo?.forestLOD)))return false;
  if(!prepareIncomingForest(opts,region,job))return false;
  if(!prepareIncomingEarth(opts,job))return false;
  return farReady;
 }
 function cancelGroundWarm(){if(groundWarmHandle!==null)globalThis.cancelIdleCallback?.(groundWarmHandle);groundWarmHandle=null}
 function warmGround(map,region,key){
  cancelGroundWarm();if(!region?.prefetch?.length||!globalThis.requestIdleCallback||incomingGround&&incomingGround.cursor<incomingGround.ids.length)return;
  const f=camera.getWorldDirection(new T.Vector3());
  const pending=orderChunkWaves(region.prefetch.filter(id=>!terrainChunks.has(id)),camera.position.x,camera.position.z,f.x,f.z);
  const run=deadline=>{groundWarmHandle=null;if(terrainMap!==map||terrainKey!==key||!pending.length)return;let n=0;
   while(pending.length&&deadline.timeRemaining()>=2&&n++<1&&terrainChunks.size<128){const id=pending.shift(),[cx,cy]=id.split(',').map(Number);if(terrainChunks.has(id))continue;const entry=groundChunkDescriptor(map,cx,cy,groundEditIndex);if(entry){terrainChunks.set(id,entry);terrainPreloads++;reliefStream.prewarm(map,terrainEpoch,id,W)}}
   if(pending.length&&terrainChunks.size<128)groundWarmHandle=globalThis.requestIdleCallback(run);
  };
  if(pending.length&&terrainChunks.size<128)groundWarmHandle=globalThis.requestIdleCallback(run);
 }
 function updateTerrain(opts){groundIndexPublishMs=groundDescriptorMs=groundWaterMaskMs=groundSurfacePlanMs=groundSurfaceCommitMs=0;let map=opts.map,corners=[W.unproject(-150,-150,view),W.unproject(width+150,-150,view),W.unproject(width+150,height+150,view),W.unproject(-150,height+150,view)],extra=camera.isPerspectiveCamera?0:24;if(camera.isPerspectiveCamera){let f=new T.Vector3();camera.getWorldDirection(f);let b=renderRegion.bounds;corners=[{x:b.x0,y:b.y0},{x:b.x1,y:b.y1}]}let x0=Math.max(0,Math.min(map.width-1,Math.floor((Math.min(...corners.map(p=>p.x))-extra)/16)*16)),y0=Math.max(0,Math.min(map.height-1,Math.floor((Math.min(...corners.map(p=>p.y))-extra)/16)*16)),x1=Math.min(map.width,Math.ceil((Math.max(...corners.map(p=>p.x))+extra)/16)*16),y1=Math.min(map.height,Math.ceil((Math.max(...corners.map(p=>p.y))+extra)/16)*16);x1=Math.max(x0+1,x1);y1=Math.max(y0+1,y1);let tw=x1-x0,th=y1-y0,dim=[tw,th].join(',');if(dim!==dimensions){dimensions=dim;sightTexture?.dispose();sightData=new Uint8Array(tw*th*4);sightTexture=new T.DataTexture(sightData,tw,th,T.RGBAFormat);sightTexture.minFilter=sightTexture.magFilter=T.LinearFilter;sightTexture.generateMipmaps=false;fogUniforms.tacticalSight.value=sightTexture;fogUniforms.tacticalSize.value.set(tw,th)}fogUniforms.tacticalOrigin.value.set(x0,y0);
 // A verified block append or pure removal changes neither ground nor paint.
 const groundEdit=opts.impactEdit||localReliefEdit;
 const verifiedIndexEdit=groundIndexes.canPatch(groundIndexState,map,opts.terrainEpoch,groundEdit);
 const preserveGround=verifiedIndexEdit&&(groundEdit?.placementOnly||(groundEdit?.manualRemoval||groundEdit?.impactOnly)&&!groundEdit.changes.ground)&&groundEdit.map===map&&groundEdit.from===terrainEpoch&&groundEdit.to===opts.terrainEpoch&&terrainMap===map&&terrainChunksRef===map.chunks&&groundEditIndex;
 const dataKey=preserveGround?groundDataKey:[opts.terrainEpoch,map.blockRevision,map.width,map.height].join('|');
 const patchGround=verifiedIndexEdit&&groundEdit?.impactOnly&&groundEdit.map===map&&groundEdit.from===terrainEpoch&&groundEdit.to===opts.terrainEpoch&&terrainMap===map&&terrainChunksRef===map.chunks&&!!groundEditIndex&&groundDataKey.split('|').slice(-2).join('|')===map.width+'|'+map.height;
 const maskStart=profiling?performance.now():0,waterMask=naturalWaterOccupancy(map,groundEdit);if(profiling)groundWaterMaskMs=performance.now()-maskStart;
 const descriptorContext=JSON.stringify([map.worldType,map.width,map.height,map.chunks.length,map.terrainGenerator,map.environment?.season,x0,y0,x1,y1,renderRegion?.key]);
 const localWindow=patchGround&&committedGround?.map===map&&committedGround.context===descriptorContext&&committedGround.floor===map.floor&&committedGround.chunks===map.chunks&&committedGround.ground===map.ground;
 const dirtyGround=localWindow?new Set(groundEdit.changes.groundColumns.map(k=>{const [x,y]=k.split(',').map(Number);return Math.floor(x/16)+','+Math.floor(y/16)})):null;
 if(preserveGround){
  const start=profiling?performance.now():0,{snapshot}=groundIndexes.read(map,opts.terrainEpoch,groundIndexState,groundEdit);
  groundIndexState=snapshot;groundEditIndex=snapshot.index;terrainEpoch=opts.terrainEpoch;if(profiling)groundIndexPublishMs+=performance.now()-start;
 }
  const windowKey=[map.id,x0,y0,x1,y1,map.chunks.length,renderRegion?.key,map.environment?.season,dataKey,waterMask.key].join('|');
 if(terrainMap!==map||terrainKey!==windowKey||terrainChunksRef!==map.chunks){
  if(terrainMap!==map){terrainChunks.clear();groundBatchKey=''}
  if(terrainMap!==map||groundDataKey!==dataKey||!groundEditIndex||!groundIndexes.matches(groundIndexState,map,opts.terrainEpoch)){const start=profiling?performance.now():0,{snapshot}=groundIndexes.read(map,opts.terrainEpoch,groundIndexState,patchGround?groundEdit:null);groundIndexState=snapshot;groundEditIndex=snapshot.index;groundDataKey=dataKey;if(profiling)groundIndexPublishMs+=performance.now()-start}
  terrainEpoch=opts.terrainEpoch;terrainMap=map;terrainChunksRef=map.chunks;terrainKey=windowKey;terrainGeneration++;
  const descriptorStart=profiling?performance.now():0,wanted=new Set(),rects=[],pickRects=[],signatures=[],entries=[];let logicalCells=0;
  for(let cy=Math.floor(y0/16);cy<Math.ceil(y1/16);cy++)for(let cx=Math.floor(x0/16);cx<Math.ceil(x1/16);cx++){
   const id=cx+','+cy;if(renderRegion&&!renderRegion.chunks.has(id))continue;
   const previous=terrainChunks.get(id),retained=dirtyGround&&!dirtyGround.has(id)?committedGround.entries.get(id):null;
   const entry=retained||groundChunkDescriptor(map,cx,cy,groundEditIndex,previous);if(dirtyGround){if(retained)groundJournalReuses++;else groundJournalBuilds++;}
   if(!entry){terrainChunks.delete(id);continue}
   entries.push([id,entry]);wanted.add(id);if(entry===previous)terrainReuses++;else{terrainChunks.set(id,entry);terrainBuilds++}
   (renderRegion?.terrainView&&!renderRegion.terrainView.chunks.has(id)?pickRects:rects).push(...entry.rects);logicalCells+=entry.cells;signatures.push(entry.signature);
  }
  committedGround={map,context:descriptorContext,floor:map.floor,chunks:map.chunks,ground:map.ground,entries:new Map(entries)};
  for(const id of terrainChunks.keys()){if(terrainChunks.size<=Math.max(128,wanted.size))break;if(!wanted.has(id)&&!incomingGround?.region.chunks.has(id))terrainChunks.delete(id)}
  // One instanced draw for the visible ground, with one rectangle for each
  // untouched chunk. World-space texture projection preserves texel density.
  const anchorX=x0,anchorY=y0,signature=groundSignature(x0,y0,renderRegion,signatures);if(profiling)groundDescriptorMs=performance.now()-descriptorStart;
  if(map.terrainGenerator?.version===5){
   if(groundBatch||groundPickBatch){for(const mesh of [groundBatch,groundPickBatch])if(mesh){terrainGroup.remove(mesh);mesh.geometry.dispose();mesh.dispose()}groundBatch=groundPickBatch=null}
   if(naturalWaterBatch){terrainGroup.remove(naturalWaterBatch);naturalWaterBatch.geometry.dispose();naturalWaterBatch.dispose?.();naturalWaterBatch=null}
   const planStart=profiling?performance.now():0,specs=nearSurfacePlanner.specs(map,entries,renderRegion,waterMask),surfaceKey=surfaceSetKey(specs);if(profiling)groundSurfacePlanMs=performance.now()-planStart;
   const publishStart=profiling?performance.now():0;if(nearSurfaces.sync(map,surfaceKey,specs))shadowDirty=true;if(profiling)groundSurfaceCommitMs=performance.now()-publishStart;
   groundBatchKey=signature;
  }else{
   if(nearSurfaces.entries().size||nearSurfaces.pending())nearSurfaces.clear();
  if(groundBatchKey!==signature+'|'+waterMask.key||!groundBatch){
    groundBatchKey=signature+'|'+waterMask.key;
   function syncGround(mesh,list,pickOnly){
    if(pickOnly&&!list.length){if(mesh){terrainGroup.remove(mesh);mesh.dispose();mesh.geometry.dispose()}return null;}
    const capacity=Math.max(1,2**Math.ceil(Math.log2(Math.max(1,list.length))));
    if(!mesh||mesh.instanceMatrix.count<list.length){
     if(mesh){terrainGroup.remove(mesh);mesh.dispose();mesh.geometry.dispose()}
     const geo=terrainGeo.clone();geo.setAttribute('surfaceGroundType',new T.InstancedBufferAttribute(new Float32Array(capacity),1));
     mesh=acceleratePlanePicking(new T.InstancedMesh(geo,floorMaterial,capacity));mesh.userData.groundChunk=true;mesh.userData.aerialPick=pickOnly;mesh.layers.set(pickOnly?1:0);mesh.receiveShadow=!pickOnly;terrainGroup.add(mesh);
    }
    mesh.position.set(anchorX,0,anchorY);mesh.castShadow=!pickOnly&&hasGeneratedTerrain(map);mesh.count=list.length;const types=mesh.geometry.attributes.surfaceGroundType,white=seasonColor('#ffffff',map.environment?.season),plain=new T.Color('#ffffff');
    for(let i=0;i<list.length;i++){const p=list[i];dummy.position.set(p.x+p.w/2-anchorX,p.height,p.y+p.d/2-anchorY);dummy.scale.set(p.w,1,p.d);dummy.rotation.set(0,0,0);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(!pickOnly)mesh.setColorAt(i,p.biome?new T.Color(p.tint):p.type===1?new T.Color(p.paint):p.type>=2?plain:white);types.setX(i,p.type)}
    dummy.scale.set(1,1,1);types.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere();mesh.visible=list.length>0;return mesh;
   }
   groundBatch=syncGround(groundBatch,rects,false);groundPickBatch=syncGround(groundPickBatch,pickRects,true);
   if(naturalWaterBatch){terrainGroup.remove(naturalWaterBatch);naturalWaterBatch.geometry.dispose();naturalWaterBatch.dispose?.();naturalWaterBatch=null;}
   if(hasGeneratedTerrain(map)){naturalWaterBatch=naturalWaterMesh(clipNaturalWaterRects(rects,waterMask),anchorX,anchorY,naturalWaterMaterial,[],[],(x,y)=>-W.groundAt(map,x-.001,y-.001));if(naturalWaterBatch)terrainGroup.add(naturalWaterBatch);shadowDirty=true;}
  }
  }
  const forestOrigin=renderRegion?.origin||{x:(x0+x1)/2,y:(y0+y1)/2},forestRadius=Math.max(opts.portalPreview?48:96,Math.hypot(tw,th)/2);
  // A water/voxel revision can leave every terrain descriptor untouched.
  // Retain the immutable candidate source in that case.
  if(vegetationGround?.map!==map||vegetationGround.signature!==signature||vegetationGround.origin.x!==forestOrigin.x||vegetationGround.origin.y!==forestOrigin.y||vegetationGround.radius!==forestRadius)vegetationGround={map,rects:registerNearVegetationChunks(rects,entries,renderRegion),origin:forestOrigin,radius:forestRadius,signature};
  terrain=terrainGroup;terrain.count=logicalCells;groundPlanes=rects.length;warmGround(map,renderRegion,windowKey);
 }
 // Object/forest edits must refresh the vegetation independently of the
 // heightfield cache. No obsolete decorative tree after promotion/deletion.
 const vegStart=profiling?performance.now():0;if(map.terrainGenerator?.version===5&&vegetationGround?.map===map){const v=vegetationGround;if(naturalVegetation.rebuild(map,v.rects,v.origin,v.radius,1000,nearForestSignature(map,v.signature),true,null,false,normalizeForestLOD(opts.localVideo?.forestLOD)))shadowDirty=true;}else naturalVegetation.clear();if(profiling)nearVegetationMs=performance.now()-vegStart;
 if(preserveGround)terrainEpoch=opts.terrainEpoch;

 let nextMaskKey=[map.id,x0,y0,tw,th,opts.mode,map.camera.mode,opts.visionEpoch,opts.terrainEpoch,map.editLevel].join('|');if(nextMaskKey!==maskKey||opts.visionTransition||maskWasTransition){maskKey=nextMaskKey;if(opts.mode==='mj'&&!map.fog.length){for(let i=0;i<sightData.length;i+=4){sightData[i]=255;sightData[i+1]=sightData[i+2]=0;sightData[i+3]=255}}else{const fog=fogSet;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){let k=W.cellKey(x,y),i=((y-y0)*tw+x-x0)*4,vis=opts.mode==='mj'?1:opts.sightDisplay?.get(k)??(opts.vision.has(k)?1:0);sightData[i]=Math.round(255*Math.max(vis,opts.explored.has(k)?.07:0));sightData[i+1]=fog.has(k)?255:0;sightData[i+2]=0;sightData[i+3]=255}}sightTexture.needsUpdate=true;}maskWasTransition=!!opts.visionTransition;fogUniforms.tacticalMode.value=opts.portalPublicView?2:opts.mode==='mj'?1:opts.map.camera.mode==='first'?2:0;fogUniforms.tacticalGrid.value=opts.showGrid?1:0;
 }
 function clearOverlays(){for(let child of [...overlays.children]){overlays.remove(child);child.geometry?.dispose();child.material?.dispose()}}
 function line(points,color,closed=false,depthTest=false){let ps=points.map(p=>new T.Vector3(p.x,p.z??((last.map?.editLevel||0)*(last.map?.levelHeight||W.LEVEL_HEIGHT)+(!(last.map?.editLevel)?W.terrainHeight(last.map,p.x,p.y):0)+.04),p.y));if(closed)ps.push(ps[0].clone());let g=new T.BufferGeometry().setFromPoints(ps),m=new T.LineBasicMaterial({color,transparent:true,opacity:.9,depthTest}),l=new T.Line(g,m);l.renderOrder=10;overlays.add(l)}
 function drawRouteMarkers(points,moving){
  const {border,ink}=routeMarkerGeometry(routeMarkers(points));
  for(const [positions,color,opacity,order] of [[border,'#182820',.88,11],[ink,moving?'#c0ddb0':'#efd39b',.96,12]]){
   if(!positions.length)continue;
   const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
   const material=new T.MeshBasicMaterial({color,transparent:true,opacity,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
   const mesh=new T.Mesh(geometry,material);mesh.name='Route '+(order===11?'outline':'markers');mesh.userData.pathMarker=true;mesh.raycast=()=>{};mesh.renderOrder=order;overlays.add(mesh);
  }
 }
 let overlayKey='',overlayMap=null;
 const sightOutline=new T.Group();sightOutline.name='Contour de vision arcanique';scene.add(sightOutline);
 let outlineKey='',outlineMap=null;
 function clearSightOutline(){for(const mesh of [...sightOutline.children]){sightOutline.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}}
 function updateSightOutline(opts){
  const m=opts.map,a=m.combat?.active&&opts.mode!=='mj'&&m.camera.mode==='third'?(opts.observers?.find(o=>o.id===m.camera.followId)||opts.observers?.[0]):null;
  if(!a){sightOutline.visible=false;return}
  sightOutline.visible=true;
  const p=W.center(a),base=W.elevation(a,m),key=JSON.stringify([a.id,Math.round(p.x*4),Math.round(p.y*4),Math.round(base*4),Math.round((a.facing||0)*48/Math.PI),a.vision?.range,a.vision?.angle,m.editLevel,m.blockRevision,m.buildRevision,opts.terrainEpoch]);
  if(outlineMap===m&&outlineKey===key)return;
  outlineMap=m;outlineKey=key;clearSightOutline();
  const {positions,accents}=buildVisionOutline({x:p.x,y:p.y,heading:a.facing||0,range:a.vision?.range||12,angle:a.vision?.angle??180},(x,y)=>{
   if(!W.activeCell(m,x,y)||W.fogged(m,x,y))return undefined;
   return m.editLevel?(W.walkableAt(m,x,y,m.editLevel)?base:undefined):m.blocks?(W.surfaceNear(m,x,y,base,Infinity,.1)??W.groundAt(m,x,y)):W.terrainHeight(m,x,y)
  });
  if(!positions.length)return;
  const colors=[],gold=new T.Color('#e8c47d'),ivory=new T.Color('#fff0cb');
  for(const accent of accents){const color=accent?ivory:gold;colors.push(color.r,color.g,color.b,color.r,color.g,color.b)}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const outline=new T.LineSegments(geometry,new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.76,depthTest:true,depthWrite:false,toneMapped:false}));outline.renderOrder=10;sightOutline.add(outline)
 }

 function drawOverlays(opts){
 const source=objectById.get(opts.selection),pose=opts.mode==='mj'&&source&&opts.remotePoses?.get(source.id),chosen=pose?{...source,x:pose.x-(source.w||1)/2,y:pose.y-(source.d||1)/2,travelZ:pose.z,facing:pose.facing}:source,visiblePath=(opts.path||[]).map(p=>opts.mode==='mj'||opts.vision.has(W.cellKey(p.x,p.y))?p:null);
 const key=JSON.stringify([opts.terrainEpoch,opts.map.blockRevision,opts.mode,opts.map.camera.mode,opts.showExtensions,opts.showChunks,opts.map.width,opts.map.height,(opts.showChunks||opts.showExtensions)?[terrainGeneration,opts.extensionStep,opts.map.chunks.length]:null,chosen?[chosen.id,chosen.x,chosen.y,chosen.x2,chosen.y2,chosen.w,chosen.d,chosen.occupancy,chosen.facing,W.elevation(chosen,opts.map),strength(chosen,opts)>.38]:null,visiblePath,opts.pathKind,opts.pathMoving,opts.brush]);
 if(overlayMap===opts.map&&overlayKey===key)return;overlayKey=key;overlayMap=opts.map;
 clearOverlays();
 if(opts.showExtensions&&opts.mode==='mj'){
  const bounds=renderRegion?.bounds||{x0:0,y0:0,x1:opts.map.width,y1:opts.map.height},margin=32;
  for(const r of W.extensionRegions(opts.map,opts.extensionStep??16)){
   const x=Math.max(r.x,bounds.x0-margin),y=Math.max(r.y,bounds.y0-margin),x1=Math.min(r.x+r.w,bounds.x1+margin),y1=Math.min(r.y+r.h,bounds.y1+margin);
   if(x1<=x||y1<=y)continue;
   const mesh=new T.Mesh(new T.PlaneGeometry(x1-x,y1-y),new T.MeshBasicMaterial({color:'#82c7a1',transparent:true,opacity:.13,side:T.DoubleSide,depthWrite:false}));mesh.rotation.x=-Math.PI/2;mesh.position.set((x+x1)/2,.015,(y+y1)/2);overlays.add(mesh);
   line([{x,y,z:.03},{x:x1,y,z:.03},{x:x1,y:y1,z:.03},{x,y:y1,z:.03}],'#9bd8b6',true,true);
  }
 }
 let selected=chosen;if(selected&&strength(selected,opts)>.38){if(!W.isSegment(selected)&&!W.character(selected))line(W.plantingFootprint(selected).map(p=>({...p,z:W.elevation(selected,opts.map)+.045})),'#e8cc8e',true);if(W.character(selected)){if(selected.occupancy)for(let c of W.actorCells(selected)){let x=selected.x+c.x,y=selected.y+c.y,z=W.elevation(selected,opts.map)+.04;line([{x,y,z},{x:x+1,y,z},{x:x+1,y:y+1,z},{x,y:y+1,z}],c.kind===2?'#85c9de':'#d9c385',true)}let p=W.center(selected),a=selected.facing||0,dx=Math.sin(a),dy=-Math.cos(a);line([{x:p.x+dx*.66,y:p.y+dy*.66,z:W.elevation(selected,opts.map)+.05},{x:p.x+dx*.43-dy*.12,y:p.y+dy*.43+dx*.12,z:W.elevation(selected,opts.map)+.05},{x:p.x+dx*.43+dy*.12,y:p.y+dy*.43-dx*.12,z:W.elevation(selected,opts.map)+.05}],'#efd8a0',true,true)}}if(opts.path?.length){if(opts.pathKind==='measure'){const points=visiblePath.filter(Boolean).map(p=>({x:p.x+.5,y:p.y+.5,...(p.z!==undefined?{z:p.z+.05}:{})}));if(points.length>1)line(points,'#cbd99b');}else drawRouteMarkers(visiblePath.map(p=>p?{x:p.x+.5,y:p.y+.5,z:p.z??((opts.map.editLevel||0)*(opts.map.levelHeight||W.LEVEL_HEIGHT)+(!(opts.map.editLevel)?W.terrainHeight(opts.map,p.x+.5,p.y+.5):0))}:null),opts.pathMoving);}if(opts.brush){let b=opts.brush;if(b.target){let t=b.target,g=new T.BoxGeometry(t.w+.008,t.h+.008,t.d+.008),edges=new T.EdgesGeometry(g),outline=new T.LineSegments(edges,new T.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.9,depthTest:true}));g.dispose();outline.position.set(t.x+t.w/2,t.z+t.h/2,t.y+t.d/2);outline.rotation.y=-(t.angle||0);overlays.add(outline)}if(b.volume){let v=b.volume,g=new T.BoxGeometry(v.w,v.h,v.d),edges=new T.EdgesGeometry(g),mesh=new T.LineSegments(edges,new T.LineBasicMaterial({color:b.valid?'#b0d6b7':'#f39280',transparent:true,opacity:.65,depthTest:false}));g.dispose();mesh.position.set(v.x+v.w/2,v.z+v.h/2,v.y+v.d/2);overlays.add(mesh)}if(b.face){let geo=new T.PlaneGeometry(.85,.85),mat=new T.MeshBasicMaterial({color:'#edd39b',transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false}),mesh=new T.Mesh(geo,mat),n=b.normal;mesh.position.set(b.x+.5+n.x*.53,b.z+.5+n.z*.53,b.y+.5+n.y*.53);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(n.x,n.z,n.y));overlays.add(mesh)}else if(b.zone){let g=new T.BoxGeometry(b.w,b.h,b.d),edges=new T.EdgesGeometry(g),mesh=new T.LineSegments(edges,new T.LineBasicMaterial({color:'#dccc87',depthTest:false}));g.dispose();mesh.position.set(b.x+b.w/2,b.z+b.h/2,b.y+b.d/2);overlays.add(mesh)}else if(b.voxel){let g=new T.BoxGeometry(1.015,(b.h||1)+.015,1.015),mat=new T.MeshBasicMaterial({color:b.valid?(W.BLOCKS[b.material]?.top||'#a8dfa5'):'#ff8074',transparent:true,opacity:.45,depthWrite:false}),mesh=new T.Mesh(g,mat);mesh.position.set(b.x+.5,b.z+(b.h||1)/2,b.y+.5);overlays.add(mesh);let edges=new T.EdgesGeometry(g),outline=new T.LineSegments(edges,new T.LineBasicMaterial({color:b.valid?'#e4f3dc':'#ff8074',depthTest:false}));outline.position.copy(mesh.position);overlays.add(outline)}else if(b.blast){const radius=b.radius,positions=[];for(let axis=0;axis<3;axis++)for(let i=0;i<40;i++){for(const j of [i,i+1]){const a=j*Math.PI/20,p=[0,0,0];p[(axis+1)%3]=radius*Math.cos(a);p[(axis+2)%3]=radius*Math.sin(a);positions.push(...p)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));const ring=new T.LineSegments(g,new T.LineBasicMaterial({color:b.color,transparent:true,opacity:.55,depthTest:true,depthWrite:false}));ring.position.set(b.x,b.z,b.y);overlays.add(ring)}else if(b.fx){let ps=[];for(let i=0;i<=48;i++){let a=i*Math.PI/24;ps.push({x:b.x+Math.cos(a)*b.radius,y:b.y+Math.sin(a)*b.radius})}line(ps,b.valid?'#b7d9ed':'#f39481');}else if(b.object){let o=b.object;if(W.isSegment(o))line([{x:o.x,y:o.y},{x:o.x2,y:o.y2}],b.valid?'#aedabb':'#f39481');else line(W.plantingFootprint(o).map(p=>({...p,z:W.elevation(o,opts.map)+.045})),b.valid?'#aedabb':'#f39481',true)}else if(b.type==='wall')line([{x:b.x,y:b.y},{x:b.x2,y:b.y2},{x:b.x2,y:b.y2,z:b.height},{x:b.x,y:b.y,z:b.height}],'#ead2a1',true);else if(!b.target)line([{x:b.x,y:b.y},{x:b.x+b.w,y:b.y},{x:b.x+b.w,y:b.y+b.d},{x:b.x,y:b.y+b.d}].map(p=>({...p,z:b.z??W.terrainHeight(opts.map,b.x,b.y)+.04})),'#bad2a3',true)}if(opts.showChunks&&opts.mode==='mj'){
 const positions=[],edges=new Set(),origin=fogUniforms.tacticalOrigin.value,size=fogUniforms.tacticalSize.value;
 const edge=(a,b)=>{const k=[a.join(','),b.join(',')].sort().join('|');if(edges.has(k))return;edges.add(k);positions.push(a[0],.04,a[1],b[0],.04,b[1])};
 for(let cy=Math.floor(origin.y/16);cy<Math.ceil((origin.y+size.y)/16);cy++)for(let cx=Math.floor(origin.x/16);cx<Math.ceil((origin.x+size.x)/16);cx++){
  if(renderRegion&&!renderRegion.chunks.has(cx+','+cy)||!W.activeCell(opts.map,cx*16,cy*16))continue;
  const x=cx*16,y=cy*16,x1=Math.min(opts.map.width,x+16),y1=Math.min(opts.map.height,y+16);edge([x,y],[x1,y]);edge([x1,y],[x1,y1]);edge([x1,y1],[x,y1]);edge([x,y1],[x,y]);
 }
 if(positions.length){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));const mesh=new T.LineSegments(geo,new T.LineBasicMaterial({color:'#7ba78b',transparent:true,opacity:.7,depthTest:true,depthWrite:false}));mesh.userData.chunkGrid=true;overlays.add(mesh)}
}}
 function projectPoint(p){if(!camera||!p)return null;const q=new T.Vector3(p.x,p.z+.06,p.y).project(camera);if(q.z< -1||q.z>1||Math.abs(q.x)>1.05||Math.abs(q.y)>1.05)return null;return {x:(q.x+1)*width/2,y:(1-q.y)*height/2};}
 function screen(x,y,z=(last.map?.editLevel||0)*(last.map?.levelHeight||W.LEVEL_HEIGHT)+(!(last.map?.editLevel)?W.terrainHeight(last.map,x,y):0)){let p=new T.Vector3(x,z,y).project(camera);return{x:(p.x+1)*width/2,y:(1-p.y)*height/2}}
 function cutAlphaAt(point){return cutUniforms.blockCutEnabled.value?blockCutAlpha(point,cutUniforms.blockCutOrigin.value,cutUniforms.blockCutDirection.value,cutUniforms.blockCutDistance.value,cutUniforms.blockCutRadius.value,cutUniforms.blockCutOpacity.value):1}
 const cutMatrix=new T.Matrix4(),cutCenter=new T.Vector3();
 let pickBlockRevision=null,pickBuildRevision=null;
 function staleConstructionPick(){return last.building&&last.mode==='mj'&&((last.map.blockRevision||0)!==pickBlockRevision||(last.map.buildRevision||0)!==pickBuildRevision||!!asyncRelief||!!localReliefEdit||pendingReliefUploads.length>0);}
 function solidHit(hit){const mesh=hit.object;if(staleConstructionPick()||asyncRelief||localReliefEdit||pendingReliefUploads.length){const b=reliefHitCell(hit),id=b?.id??(mesh.userData.type==='block'?mesh.userData.objectId:undefined);if(id!==undefined&&!last.map.objects.some(o=>o.id===id))return false;if(b&&b.id===undefined&&!last.map.blocks?.[b.x+','+b.y]?.[b.z])return false;if(mesh.userData.earth&&(asyncRelief||localReliefEdit)&&localReliefEdit?.changes.groundColumns?.length)return false;}if(mesh.userData.liquidSource)return !!last.building;if(mesh.userData.transparentShell)return true;if(!cutUniforms.blockCutEnabled.value)return true;if(mesh.isInstancedMesh&&hit.instanceId!==undefined){mesh.getMatrixAt(hit.instanceId,cutMatrix);cutCenter.setFromMatrixPosition(cutMatrix).applyMatrix4(mesh.matrixWorld)}else cutCenter.setFromMatrixPosition(mesh.matrixWorld);return cutAlphaAt(cutCenter)>=.999}
 function setAimRay(x,y,query){if(query?.ray){ray.ray.set(query.ray.origin,query.ray.direction);ray.camera=query.ray.camera||camera;}else{pointer.set(x/width*2-1,1-y/height*2);ray.setFromCamera(pointer,camera);}}
 function interactionRay(x,y){if(!camera||!last.map||width<=0||height<=0)return null;pointer.set(x/width*2-1,1-y/height*2);ray.setFromCamera(pointer,camera);const a=ray.ray.origin,d=ray.ray.direction;return {origin:{x:a.x,y:a.z,z:a.y},direction:{x:d.x,y:d.z,z:d.y},map:last.map}}
 // The creative cursor is a short segment, not an unlimited ray. Keep the
 // shared raycaster state scoped so ordinary map picking remains unlimited.
 function withPickRange(distance,run){const previous=ray.far;if(camera?.isPerspectiveCamera&&Number.isFinite(distance))ray.far=Math.min(previous,Math.max(0,distance));try{return run()}finally{ray.far=previous}}
 function world(x,y,maxDistance=Infinity,query=null){return withPickRange(maxDistance,()=>{const p=worldAt(x,y,query);if(Number.isFinite(maxDistance)&&camera?.isPerspectiveCamera&&(!Number.isFinite(p.z)||Math.hypot(p.x-(query?.ray?.origin||camera.position).x,p.y-(query?.ray?.origin||camera.position).z,p.z-(query?.ray?.origin||camera.position).y)>maxDistance+1e-7))return{x:-1,y:-1};return p})}
 function exactConstructionGround(){return last.building&&last.mode==='mj'&&!last.map?.editLevel&&!!last.map?.blocks&&camera?.isPerspectiveCamera&&Number.isFinite(ray.far)&&ray.far<=64&&hasGeneratedTerrain(last.map)}
 function exactConstructionVoxels(){return last.building&&last.mode==='mj'&&!last.map?.editLevel&&usesBlockTrees(last.map)&&camera?.isPerspectiveCamera&&Number.isFinite(ray.far)&&ray.far<=64;}
 function worldAt(x,y,query){if(!camera||!last.map||width<=0||height<=0)return{x:-1,y:-1};setAimRay(x,y,query);floorPlane.constant=-(last.map?.editLevel||0)*(last.map?.levelHeight||W.LEVEL_HEIGHT);
  const exactGround=exactConstructionGround(),o=ray.ray.origin,d=ray.ray.direction;
  const ground=exactGround?traceGroundAim(last.map,{x:o.x,y:o.z,z:o.y},{x:d.x,y:d.z,z:d.y},ray.far,W,renderRegion):null;
  const reliefHits=(!(last.map?.editLevel)||query)?ray.intersectObjects([...reliefGroup.children.filter(mesh=>mesh.visible&&!mesh.userData.cutOverlay&&(!exactGround||!mesh.userData.earth)),...[...cache.values()].filter(e=>e.root.visible&&e.root.userData.object?.type==='block'&&e.root.children.length).flatMap(e=>e.root.children)],false):[];
  let hit=!(last.map?.editLevel)&&reliefHits.find(solidHit);let surfaceHit=exactGround?ground:terrain&&ray.intersectObjects(terrainGroup.children.filter(m=>m.visible&&!m.userData.packedVoxelSector),false)[0];
  const voxelAim=exactConstructionVoxels()?traceConstructionVoxelAim(last.map,{x:o.x,y:o.z,z:o.y},{x:d.x,y:d.z,z:d.y},ray.far,W,{slice:last.blockSlice??W.maxBlockHeight(last.map),blockHeight:last.blockHeight||1,region:renderRegion}):null;
  if(voxelAim&&(!hit||voxelAim.distance<hit.distance-1e-6)&&(!surfaceHit||voxelAim.distance<=surfaceHit.distance+1e-6)){if(query)query.front=voxelAim;return voxelAim.point;}
  if(query){const front=reliefHits.find(h=>h.object.parent===reliefGroup&&!h.object.userData.liquidSource&&!h.object.userData.liquidSurface&&solidHit(h));query.front=front&&(!surfaceHit||front.distance<=surfaceHit.distance)?front:surfaceHit}if(hit&&(!surfaceHit||hit.distance<=surfaceHit.distance+.001)){let n=hit.face.normal,b=reliefHitCell(hit);if(!b&&hit.object.userData.type==='block'){const o=cache.get(hit.object.userData.objectId)?.root.userData.object;if(o)b={id:o.id,object:o,angle:o.facing||0}}if(b?.object){let a=hit.object.userData.transparentShell?0:b.angle||0,nx=n.x*Math.cos(a)-n.z*Math.sin(a),ny=n.x*Math.sin(a)+n.z*Math.cos(a);return{x:hit.point.x,y:hit.point.z,z:hit.point.y,normal:{x:nx,y:ny,z:n.y},placedBlock:b.object,objectId:b.id}}return{ground:!!hit.object.userData.earth,x:hit.object.userData.earth&&Math.abs(n.x)>.5?Math.round(hit.point.x):hit.point.x,y:hit.object.userData.earth&&Math.abs(n.z)>.5?Math.round(hit.point.z):hit.point.z,z:hit.point.y,normal:{x:Math.round(n.x),y:Math.round(n.z),z:Math.round(n.y)},block:b?{x:b.x,y:b.y,z:b.z}:null,adjacent:b?{x:b.x+Math.round(n.x),y:b.y+Math.round(n.z),z:n.y>0?b.z+(b.h||1):n.y<0?b.z-(last.blockHeight||1):b.z}:null}}if(ground)return ground.point;let groundHit=!last.map?.editLevel&&surfaceHit;if(hasGeneratedTerrain(last.map)&&!last.map.editLevel&&!groundHit)return{x:-1,y:-1};let p=groundHit?.point||ray.ray.intersectPlane(floorPlane,new T.Vector3());if(p&&!groundHit&&Number.isFinite(ray.far)&&!last.map.editLevel&&W.groundAt(last.map,Math.floor(p.x),Math.floor(p.z))<0)return{x:-1,y:-1};return p&&(!camera.isPerspectiveCamera||p.distanceTo(query?.ray?.origin||camera.position)<180)&&W.activeCell(last.map,p.x,p.z)?{x:p.x,y:p.z,z:p.y,ground:true,adjacent:{x:Math.floor(p.x),y:Math.floor(p.z),z:p.y}}:{x:-1,y:-1}}
 function paintLabels(opts,dpr){
  const self=opts.mode!=='mj'&&opts.selfEffectFeedback!==false?selfEffects(objectById.get(opts.map.camera.followId)||opts.observers?.[0],opts.map):[];
  const charges=renderableImpacts(opts).filter(p=>p.phase==='charge'),labels=['fly','third','first'].includes(opts.map.camera.mode)&&!opts.building,hidden=!opts.portalRotation&&!labels&&!opts.sessionPings?.length&&!self.length&&!charges.length&&!lastBlastFlash;selfFxCount=0;if(overlayCanvas.hidden!==hidden)overlayCanvas.hidden=hidden;if(hidden)return;
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);if(lastBlastFlash>0){ctx.fillStyle='rgba(255,230,184,'+lastBlastFlash+')';ctx.fillRect(0,0,width,height);}const placed=[];
  if(self.length){const quality=frameVfxQuality;selfFxCount=selfFxPainter.paint(ctx,width,height,self,performance.now()/1000,quality);if(selfFxCount)animations=true;}
  if(opts.sessionPings?.length||charges.length)paintPlayOverlay(ctx,width,height,projectPoint,{pings:opts.sessionPings,charges});if(!labels)return;
  // Preserve the selected-first, original map order without sorting the world.
  for(let i=-1;i<frameObjects.resident.length;i++){
   const o=i===-1?objectById.get(opts.selection):frameObjects.resident[i];if(!o||i>=0&&o.id===opts.selection)continue;
   const root=cache.get(o.id)?.root,active=o.id===opts.selection;
   if(!root?.visible||root.userData.alpha<.14||o.labelMode==='hidden'||o.labelMode==='selected'&&!active)continue;
   const p=W.center(o),bars=W.displayBars(o),name=opts.showNames&&(active||W.character(o));
   if((!name&&!bars.length)||opts.mode!=='mj'&&(opts.map.camera.mode==='first'?!firstPersonVisible(o,opts):(W.character(o)?strength(o,opts)<.55:(opts.sight?.get(W.cellKey(p.x,p.y))?.detail??0)<.55)))continue;
   const point=new T.Vector3(root.position.x,root.position.y+.12,root.position.z).project(camera);if(point.z< -1||point.z>1||Math.abs(point.x)>1||Math.abs(point.y)>1)continue;
   // Screen-space scale comes from the projected body, not a fixed nameplate.
   const top=new T.Vector3(root.position.x,root.position.y+W.eyeHeight(o)*1.15,root.position.z).project(camera),size=Math.abs(top.y-point.y)*height/2;
   if(size<9&&!active)continue;
   const shown=opts.mode==='mj'?(active?bars.slice(0,1):[]):bars.slice(0,active?2:1),extra=0;
   const font=Math.max(9,Math.min(12,size*.16)),label=String(o.name||'');
   ctx.font='600 '+font+'px system-ui';const w=Math.min(width-12,Math.max(32,Math.min(112,ctx.measureText(label).width+14,size*1.8+20))),h=font+5+shown.length*6;
   const x=Math.max(6,Math.min(width-w-6,(point.x+1)*width/2-w/2)),y=Math.max(6,Math.min(height-h-6,(1-point.y)*height/2+12));
   if(!active&&placed.some(r=>x<r.x+r.w+5&&x+w+5>r.x&&y<r.y+r.h+5&&y+h+5>r.y))continue;
   placed.push({x,y,w,h});ctx.save();ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='600 '+font+'px system-ui';ctx.lineWidth=3;ctx.strokeStyle='#081311cc';ctx.fillStyle=active?'#f1d795':'#eeeade';if(name){ctx.strokeText(label,x+w/2,y+font/2,w);ctx.fillText(label,x+w/2,y+font/2,w)}let by=y+font+3;for(const bar of shown){ctx.fillStyle='#081311cc';ctx.fillRect(x,by,w,4);ctx.fillStyle=bar.color;ctx.fillRect(x,by,w*bar.value/bar.max,3);by+=6}ctx.restore();continue;

  }
 }

 function render(opts){const preview=opts.portalPreview===true;
if(initialReadyMap!==opts.map)initialReadyMap=null;if(usesBlockTrees(opts.map)&&(opts.localVideo?.blockMesh!=='greedy'||opts.localVideo?.terrainMesh!=='greedy'))opts={...opts,localVideo:{...opts.localVideo,blockMesh:'greedy',terrainMesh:'greedy'}};const renderEntry=performance.now(),semantic=impactSemanticEdit;impactSemanticEdit=null;if(semantic?.map===opts.map&&semantic.to===opts.terrainEpoch&&semantic.blockRevision===(opts.map.blockRevision||0)&&semantic.buildRevision===(opts.map.buildRevision||0))opts={...opts,impactEdit:semantic};if(opts.blockSlice===undefined&&W.hasTallTerrain(opts.map))opts={...opts,blockSlice:W.maxBlockHeight(opts.map)};phaseMs={};nearVegetationMs=0;streamGroundIndexMs=0;profiling=opts.profileCapture===true;if(!preview){gpuTimer.setEnabled(profiling&&opts.localVideo?.profilerGPU!==false);gpuTimer.poll();}publishedReliefThisFrame=false;immediateShadowThisFrame=false;surfacePreflight.beginFrame();const renderStart=performance.now();phaseMs['lecture GPU / début rendu']=renderStart-renderEntry;let phaseStart=renderStart;const phase=name=>{const now=performance.now();phaseMs[name]=now-phaseStart;phaseStart=now};last=opts;pickBlockRevision=opts.map.blockRevision||0;pickBuildRevision=opts.map.buildRevision||0;frame++;let rect=canvas.getBoundingClientRect();width=rect.width;height=rect.height;if(!width||!height)return;const {render:dpr,overlay:overlayDpr}=resolveRenderRatios(width,height,globalThis.devicePixelRatio||1,opts.localVideo?.resolution,opts.map.renderSettings?.pixelRatio,gpu.capabilities?.maxTextureSize);let map=opts.map;syncArrivalShield(map,!preview&&opts.mode==='mj');if(remoteShadowMap!==map){remoteShadowMap=map;remoteShadowUntil=-Infinity;}if(opts.mode==='mj'&&opts.remotePoses?.size)remoteShadowUntil=shadowClock()+200;const remoteMotion=opts.mode==='mj'&&shadowClock()<remoteShadowUntil;const debug=map.terrainGenerator?.debug;// Combat uses direct lighting and cheap contact markers, never shadow-map passes.
 // A cold foreground map must not publish shadow maps from the previous map.
  // Reuse the portal pacing queue; warm promotions already use their own path.
  if(!preview&&activeMapId!==map.id&&opts.localVideo?.shadowPacing===true){portalShadowPaced=true;portalShadowUntil=performance.now()+2500;localShadows.clear();coldShadowLights.clear();for(const l of [sun,farSun,...pointLights]){coldShadowLights.add(l);l.shadow.needsUpdate=false;}gpu.shadowMap.needsUpdate=false;lastShadowRefresh=0;shadowDirty=true;}
  const shadowsEnabled=debug?.shadows!==false&&!map.combat?.active&&(!preview||!opts.portalPublicView),warmShadows=!preview&&portalShadowPaced,restoringShadows=shadowsEnabled&&!gpu.shadowMap.enabled;
 for(const l of [sun,farSun,...pointLights])if(l.userData.portalShadowIntensity!==undefined){l.shadow.intensity=l.userData.portalShadowIntensity;delete l.userData.portalShadowIntensity;}if(!preview)gpu.shadowMap.enabled=shadowsEnabled;if(restoringShadows)shadowDirty=true;if(!shadowsEnabled){gpu.shadowMap.needsUpdate=false;localShadows.clear();coldShadowLights.clear();changedShadowBounds.length=0;}if(preparedForestMap&&preparedForestMap!==map)discardPreparedForestModels();if(feedbackMap!==map||feedbackLevel!==(map.editLevel||0)){cameraShake.reset();opts.audio?.stop();feedbackMap=map;feedbackLevel=map.editLevel||0}// Rebuilt only when the map, the group array or one of its entries changes
  // (visibility is read through the stored group objects).
  if(groupsMap!==map||groupRefs.length!==map.groups.length||map.groups.some((g,i)=>g!==groupRefs[i]||g.id!==groupIds[i])){groupsMap=map;groupById.clear();groupRefs.length=groupIds.length=0;for(const g of map.groups){groupById.set(g.id,g);groupRefs.push(g);groupIds.push(g.id)}}frameObjects.reset(map.objects,opts.images,opts.staticForestIndex===true?{map,epoch:opts.terrainEpoch,impactEdit:opts.impactEdit}:null);fogSet=W.fogCells(map);surfaces.setQuality(map.renderSettings?.surface||'detail');surfaces.setTreeTextureQuality(normalizeForestLOD(opts.localVideo?.forestLOD),usesBlockTrees(map));if(activeMapId!==map.id){localLights=[];lightWindow=lightSelection=lightFocus=null;spriteResidency.reset();for(let {root}of cache.values()){objects.remove(root);disposeModel(root)}cache.clear();portalEntries.length=0;for(let entry of fxCache.values()){effectsLayer.remove(entry.fx.group);entry.fx.dispose()}fxCache.clear();if(ghost){objects.remove(ghost);disposeModel(ghost);ghost=null;ghostKey=''}for(let texture of textures.values())texture.dispose();textures.clear();terrainKey='';activeMapId=map.id;}let scale=Math.max(8,Math.min((width-250)/(map.width+map.height),(height-140)/((map.width+map.height)*.5)))*(map.camera.zoom||1);view={cx:map.width/2,cy:map.height/2,ox:width/2+map.camera.panX,oy:height/2+30+map.camera.panY,scale,angle:map.camera.angle,tilt:map.camera.tilt};if(opts.showExtensions&&opts.mode==='mj'&&Math.max(map.width,map.height)<=128){let regions=W.extensionRegions(map),w=Math.max(map.width,...regions.map(r=>r.x+r.w)),h=Math.max(map.height,...regions.map(r=>r.y+r.h));view.cx=w/2;view.cy=h/2;view.ox=width/2;view.oy=height/2;view.scale=Math.max(.1,Math.min((width-160)/(w+h),(height-180)/((w+h)*Math.max(.35,map.camera.tilt))))}const candidate=objectById.get(opts.portalObservation?.actorId||map.camera.followId||opts.selection),followed=candidate&&W.character(candidate)?candidate:undefined;
 const cameraPose=map.camera.mode!=='fly'&&followed?[followed.id,followed.x,followed.y,followed.w,followed.d,W.elevation(followed,map),W.eyeHeight(followed)]:null;
 let nextCameraKey=JSON.stringify([map.camera,width,height,opts.terrainEpoch,map.blockRevision,map.buildRevision,opts.mode,opts.selection,opts.cutaway,cameraPose]);if(preview){camera=opts.portalCamera.clone();camera.updateMatrixWorld(true);cameraKey='';cameraMap=map;}else if(nextCameraKey!==cameraKey||cameraMap!==map){cameraKey=nextCameraKey;cameraMap=map;camera=(['first','third','fly'].includes(map.camera.mode)?perspectiveCamera(map,followed,width,height,{liquids:map.camera.mode==='third'?liquidCache(map,W,opts.mode,opts.impactEdit||localReliefEdit):null,cutaway:opts.mode==='mj'&&map.camera.mode==='third'&&opts.cutaway===true}):null)||(W.isInfiniteMap(map)?perspectiveCamera({...map,camera:{...map.camera,mode:'fly',fly:map.camera.fly||W.homeCamera(map)}},null,width,height):createTacticalCamera(view,width,height));}const playerDistance=playerExplorationDistance(map,opts,camera);const useVoxelSort=usesBlockTrees(map)&&(opts.mode==='mj'||playerDistance!==null)&&camera.isPerspectiveCamera;if(!preview&&useVoxelSort!==voxelSortActive){gpu.setOpaqueSort?.(useVoxelSort?voxelOpaqueSort:null);voxelSortActive=useVoxelSort;}const warmRegion=!preview&&portalSceneMap===map&&performance.now()<portalWarmUntil&&portalWarmRegion?.cell(camera.position.x,camera.position.z)?portalWarmRegion:null;const horizonDistance=preview?opts.portalHorizon:warmRegion?portalWarmHorizon:horizonRadius(map,opts,camera);if(camera.isPerspectiveCamera){const far=playerDistance??(Math.max(180,horizonDistance*Math.SQRT2+64)+(W.hasTallTerrain(map)?Math.max(0,Math.abs(camera.position.y)+256):0));if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix()}}if(!preview&&camera.isPerspectiveCamera&&!opts.riftTransferVisual?.center){
  const source=opts.map,player=opts.mode!=='mj',universe={maps:opts.portalWorldMaps||[source]},eye=camera.position;
  const frustum=portalFrustum.setFromProjectionMatrix(portalMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let best=null,score=Infinity;
  for(const o of spherePortals(source)){
   if(!portalActive(source,o,player)||o.portalConfig?.liveView===false||W.levelOf(o)!==(source.editLevel||0))continue;
   const grant=player?opts.portalViews?.get(o.id):null;if(player&&!grant)continue;
   let v=sharedSphereVisual(o,grant);
   if(!v&&o.portalConfig?.sphereRadius){
    const s=linkedSphereSource(source,o,W),observed=player?null:resolvePortalObservation(universe,source,o,W),dest=player?null:observed||resolvePortalDestination(universe,source,o,W),anchor=player?grant.frame:observed?.frame||dest?.sphere?.destination,observation=player?grant.frame?.observation:observed?.frame.observation;
    if((o.portalConfig.viewMode==='observe')!==!!observation)continue;
    if(!s||!anchor||![anchor.x,anchor.y,anchor.z].every(Number.isFinite))continue;
    v={id:o.id,spherical:true,center:s.center,radius:s.radius,target:{fly:{x:anchor.x,y:anchor.y,z:anchor.z}},targetMap:dest?.target,observation,sourceHeading:s.sourceHeading,sourcePitch:s.sourcePitch,targetHeading:observation||player?anchor.heading:dest.heading,targetPitch:observation||player?anchor.pitch:dest.pitch,progress:1,warp:0,obstacles:'dark',shared:true,permanent:true,external:s.external,internal:s.internal,distortion:o.portalConfig.distortion??.72,grant};
   }
   if(!v)continue;
   const offset=Math.hypot(eye.x-v.center.x,eye.y-v.center.y,eye.z-v.center.z);if(offset>v.radius&&(portalSphere.center.set(v.center.x,v.center.y,v.center.z),portalSphere.radius=v.radius*1.16,!frustum.intersectsSphere(portalSphere)))continue;
   const d=opts.portalCrossingId===o.id?-1:Math.max(0,offset-v.radius);
   if(d<score){score=d;best=v;}
  }
  if(best){opts={...opts,riftTransferVisual:best};last=opts;}
 }
 farFog.update(map,opts.terrainEpoch,playerDistance!==null);if(!preview)bufferSizer.sync(gpu,overlayCanvas,width,height,dpr,overlayDpr);
 let viewer=followed||opts.observers?.[0];cutUniforms.blockCutEnabled.value=opts.cutaway&&viewer&&(opts.portalObservation?opts.portalObservation.cutaway:((opts.mode==='mj'&&map.camera.mode==='third')||(!opts.building&&opts.mode!=='mj')))?1:0;if(viewer){let c=W.center(viewer);cutUniforms.blockCutOrigin.value.set(c.x,W.elevation(viewer,map)+.9,c.y);cutUniforms.blockCutDirection.value.copy(camera.position).sub(cutUniforms.blockCutOrigin.value);cutUniforms.blockCutDistance.value=cutUniforms.blockCutDirection.value.length();cutUniforms.blockCutDirection.value.normalize()}cutUniforms.blockPlayerView.value=opts.mode==='mj'?0:1;cutUniforms.blockViewEye.value=viewer?W.elevation(viewer,map)+W.eyeHeight(viewer):Math.max(...(opts.observers||[]).map(o=>W.elevation(o,map)+W.eyeHeight(o)),0);cutUniforms.blockCutRadius.value=map.blockLighting?.cutRadius??1.8;cutUniforms.blockCutOpacity.value=opts.portalObservation?.cutaway?0:map.blockLighting?.cutOpacity??.12;phase('caméra');
 // A hidden destination with a large source-free ground journal may need
 // an expensive exact hydraulic solve. Do not start a horizon publication
 // or expose the scene while that cold worker is outstanding.
 // Cold fly-camera arrivals can miss the secondary-scene promotion. Use the same exact worker proof before publishing their foreground, rather than a synchronous global reservoir scan.
 if((preview||opts.mode==='mj'&&map.camera.mode==='fly')&&initialReadyMap!==map&&liquidCache.prepareCold(map,opts.mode)){
  if(preview){portalInitialWaiting=true;portalSceneMap=map;portalSceneEpoch=opts.terrainEpoch;portalSceneRevision=sceneRevision(map);portalSceneHorizon=horizonDistance;}else{foregroundInitialWaiting=true;animations=true;}
  initialReadyMap=null;phase(preview?'préparation liquides portail':'préparation liquides premier plan');streamFrameMs=performance.now()-renderStart;return;
 }
 if(preview)phase('préparation liquides portail');
 if(!opts.impactEdit&&!localReliefEdit)nearSurfaces.drain(1,1.5);phase('libération maillages');horizon.setForestView(camera,opts.mode==='mj'&&opts.localVideo?.waterDecor==='off'&&!cutUniforms.blockCutEnabled.value);const desiredRegion=preview?opts.portalRegion:warmRegion||(camera.isPerspectiveCamera?createRenderRegion(camera,map,{cache:regionCache}):null),prioritizeImpact=opts.building&&opts.mode==='mj'&&[...(opts.thrownEffects||[]),...(opts.blockEffects||[])].some(p=>p.phase==='impact'&&p.age===0),scheduledHorizon=horizonScheduler.select(prioritizeImpact?{...opts,prioritizeImpact:true}:opts,desiredRegion,horizonDistance,(region,plan,key,stageRadius)=>prepareIncomingGround(opts,region,plan,key,stageRadius),(region,key,stageRadius)=>prepareIncomingGround(opts,region,null,key,stageRadius),(region,plan,key,stageRadius)=>horizon.prepare(opts,region,plan,key,stageRadius,true));const streamStatus=horizonScheduler.stats();if(preview&&scheduledHorizon.waitingInitial){portalInitialWaiting=true;initialReadyMap=null;portalSceneMap=map;portalSceneEpoch=opts.terrainEpoch;portalSceneRevision=sceneRevision(map);portalSceneHorizon=horizonDistance;phase('streaming / préparation');streamFrameMs=performance.now()-renderStart;return;}portalInitialWaiting=false;if(!preview&&scheduledHorizon.waitingForeground){foregroundInitialWaiting=true;initialReadyMap=null;animations=true;phase('streaming / préparation');streamFrameMs=performance.now()-renderStart;return;}foregroundInitialWaiting=false;if(!streamStatus.horizonWorkerReady&&!streamStatus.horizonWorkerBusy){incomingGround=null;chunkWorkers.cancel()}renderRegion=scheduledHorizon.region;const displayedHorizon=scheduledHorizon.radius??horizonDistance;phase('streaming / préparation');updateTerrain(opts);phase('sol');if(!scheduledHorizon.foregroundYield&&horizon.update(opts,renderRegion,displayedHorizon,groundEditIndex,camera,scheduledHorizon.plan,scheduledHorizon.terrainKey,opts.impactEdit||localReliefEdit,horizonDistance)){shadowDirty=true;mirrorSceneRevision++;}if(!streamStatus.horizonWorkerReady&&!streamStatus.horizonWorkerBusy){nearSurfaces.cancel();naturalVegetation.cancelPreparation();horizon.cancelPreparation()}phase('horizon');updateOcclusion(opts,phase);phase('occlusion');localObjectShadowPass=!!(localReliefEdit?.map===map&&localReliefEdit.to===opts.terrainEpoch&&(localReliefEdit.placementOnly||localReliefEdit.manualRemoval));updateRelief(opts);syncFarLiquidMeshes(opts,displayedHorizon);nearLiquidWork=drainLiquidWork(nearLiquidWork,false);farLiquidWork=drainLiquidWork(farLiquidWork,true);for(const [key,entry] of earthBatches){const pickOnly=!!renderRegion?.terrainView&&!renderRegion.terrainView.chunks.has(key.split('|')[0]);entry.mesh.layers.set(pickOnly?1:0);if(entry.fade)entry.fade.layers.set(pickOnly?1:0);}phase('relief');for(let mesh of reliefGroup.children)if(mesh.userData.cutOverlay)mesh.visible=!!cutUniforms.blockCutEnabled.value;for(let[k,m]of blockMaterials){let def=W.BLOCKS[k],power=def.emissive&&map.blockLighting?.enabled!==false?(map.blockLighting?.glow??1.2):0;m.side.emissiveIntensity=m.top.emissiveIntensity=m.fadeSide.emissiveIntensity=m.fadeTop.emissiveIntensity=power;}treeLODQueue.beginFrame();let ids=new Set();for(const o of frameObjects.modelsFor(renderRegion)){if(hasBlockForm(o)&&(W.elevation(o,map)>=(opts.blockSlice??32)||opts.mode!=='mj'&&o.secret))continue;if(occlusion.hiddenObjects.has(o.id))continue;if(renderRegion&&!renderRegion.object(o))continue;ids.add(o.id);frameObjects.resident.push(o);let key=modelKey(o,map,opts.images),item=cache.get(o.id);if(!item||item.key!==key){if(item){objects.remove(item.root);disposeModel(item.root)}const staged=preparedForestMap===map?preparedForestModels.get(o.id):null;if(staged)preparedForestModels.delete(o.id);if(staged?.key===key){item=staged;forestModelsReused++;}else{if(staged)disposeModel(staged.root);item={key,root:makeObject(o,map,opts.images),transform:''};if(o.naturalTreeSite)forestModelsCold++;}cache.set(o.id,item);objects.add(item.root);markObjectShadow(item.root,o)}const remotePose=opts.mode==='mj'&&W.character(o)?opts.remotePoses?.get(o.id):null,center=W.center(o),previousTransform=item.transform,changedTransform=transformChanged(previousTransform,remotePose?.x??center.x,remotePose?.y??center.y,remotePose?.z??W.elevation(o,map),remotePose?.facing??o.facing,o.visible,o.opacity,groupById.get(o.group)?.visible),transform=changedTransform?transformValues:previousTransform,localMotion=changedTransform&&previousTransform&&(remotePose||item.remotePose)&&W.character(o);
 if(shadowsEnabled&&localMotion&&item.root.visible&&o.shadow!==false){const h=(o.height||1.8)*(o.scale||1),radius=Math.max(1,Math.hypot(o.w||1,o.d||1,h)/2);const bounds=item.root.position.clone();bounds.y+=h/2;changedShadowBounds.push(new T.Sphere(bounds,radius));}
 if(changedTransform&&!localMotion&&!(['first','third'].includes(map.camera.mode)&&o.id===map.camera.followId))shadowDirty=true;
 item.transform=transform===transformValues?transformValues.slice():transform;item.remotePose=!!remotePose;updateObject(item.root,o,opts);
 if(shadowsEnabled&&localMotion&&item.root.visible&&o.shadow!==false){const h=(o.height||1.8)*(o.scale||1),bounds=item.root.position.clone();bounds.y+=h/2;changedShadowBounds.push(new T.Sphere(bounds,Math.max(1,Math.hypot(o.w||1,o.d||1,h)/2)));remoteShadowMarks++;}}portalEntries.length=0;for(let[id,item]of cache){if(!ids.has(id)){objects.remove(item.root);disposeModel(item.root);cache.delete(id);markObjectShadow(item.root,item.root.userData.object)}else if(item.root.userData.portalSurface)portalEntries.push(item);if(item.root.userData.spherePreview)item.root.userData.spherePreview.visible=!preview&&(!camera.isPerspectiveCamera||id!==opts.riftTransferVisual?.id);}if(!incomingGround&&preparedForestModels.size)discardPreparedForestModels();localObjectShadowPass=false;
 if(opts.brush?.object&&opts.mode==='mj'){let o=opts.brush.object,key=previewModelKey(o,map,opts.images);if(!ghost||ghostKey!==key){if(ghost){objects.remove(ghost);disposeModel(ghost)}ghost=makeObject(o,map,opts.images,true);ghost.userData.ghost=true;ghostKey=key;objects.add(ghost)}updateObject(ghost,o,opts,true)}else if(ghost){objects.remove(ghost);disposeModel(ghost);ghost=null;ghostKey=''}
 const previewParts=opts.mode==='mj'?(opts.brush?.companions||[]):[],previewIds=new Set();for(let i=0;i<previewParts.length;i++){let o=previewParts[i],key=previewModelKey(o,map,opts.images),entry=ghostExtras.get(i);previewIds.add(i);if(!entry||entry.key!==key){if(entry){objects.remove(entry.root);disposeModel(entry.root)}entry={key,root:makeObject(o,map,opts.images,true)};ghostExtras.set(i,entry);objects.add(entry.root)}updateObject(entry.root,o,opts,true)}for(const[id,entry]of ghostExtras)if(!previewIds.has(id)){objects.remove(entry.root);disposeModel(entry.root);ghostExtras.delete(id)}
 phase('objets');treeLODQueue.drain();if(treeLODShadowPending&&(!treeLODQueue.pending()||performance.now()-lastTreeLODShadowRefresh>=120)){shadowDirty=true;treeLODShadowPending=false;lastTreeLODShadowRefresh=performance.now();}phase('LOD arbres');hemi.intensity=Math.max(.5,map.lighting.ambient*2.2);sun.intensity=Math.max(.22,map.lighting.ambient)*1.55;let angle=map.lighting.sunAngle||0,anchor=lightingAnchor(map,camera);sun.color.set('#ffedcc');sun.position.set(anchor.x-Math.cos(angle)*12,18,anchor.y-Math.sin(angle)*12);const solarGround=W.hasTallTerrain(map)?W.groundAt(map,anchor.x,anchor.y):0;sun.target.position.set(anchor.x,solarGround,anchor.y);sun.position.y+=solarGround;fill.position.set(anchor.x+Math.cos(angle)*10,10,anchor.y+Math.sin(angle)*10);fill.target.position.set(anchor.x,solarGround,anchor.y);fill.position.y+=solarGround;fill.intensity=.24+Math.max(0,map.lighting.ambient-.18)*.55;sun.shadow.radius=map.blockLighting?.softness??2;sun.shadow.normalBias=.025;sun.shadow.bias=-.0002;let quality=map.blockLighting?.quality===1?1024:2048;if(sun.shadow.mapSize.x!==quality){sun.shadow.mapSize.set(quality,quality);sun.shadow.map?.dispose();sun.shadow.map=null;shadowDirty=true}sun.shadow.intensity=W.clamp(map.lighting.sunPower??.45,0,1);let radius=Math.min(45,Math.max(16,map.width,map.height)/2);setShadowProjection(sun.shadow.camera,radius,W.hasTallTerrain(map)?512:90);sun.castShadow=shadowsEnabled&&map.lighting.shadows!==false;
 let env=environmentSettings(map),cloudAngle=angle;const envLight=environmentLight(env);if(env.enabled&&env.syncLight){const l=envLight;hemi.intensity=.32+l.ambient*1.5;sun.intensity=l.sun*1.73;sun.color.copy(l.color);const solar=new T.Vector3(Math.cos(l.angle),Math.sin(l.angle),-.25).normalize();sun.position.set(anchor.x+solar.x*48,solarGround+solar.y*48,anchor.y+solar.z*48);sun.castShadow=shadowsEnabled&&map.lighting.shadows!==false&&l.sun>.02;fill.intensity=.20+l.ambient*.65;cloudAngle=l.angle;}fogUniforms.cloudShadowEnabled.value=shadowsEnabled&&env.enabled&&env.quality!=='off'&&env.cloudShadows!==false?1:0;fogUniforms.cloudShadowStrength.value=Math.sqrt(Math.max(0,env.cloudShadowStrength??.42))*.7*(env.weather==='rain'?.85:1)*Math.min(1,envLight.sun*3);fogUniforms.cloudCoverage.value=env.clouds??.45;fogUniforms.cloudWind.value=env.wind??.25;fogUniforms.cloudDirection.value.set(Math.cos(cloudAngle+.85),Math.sin(cloudAngle+.85)).normalize();const ocean=naturalWaterMaterial.userData.oceanUniforms; ocean.oceanZenith.value.set(env.zenith).lerp(new T.Color(env.cloudColor),Math.max(0,Math.min(1,env.clouds))*.55);ocean.oceanHorizon.value.set(env.horizon);ocean.oceanWind.value=env.wind;ocean.oceanDay.value=env.enabled?envLight.day:1;ocean.oceanReflection.value=debug?.reflections===false?0:waterReflectionStrength(opts.localVideo?.waterReflection);
 const useShadows=shadowsEnabled&&map.lighting.shadows!==false,tacticalMotion=map.camera.mode==='third'&&opts.mode!=='mj'&&opts.pathMoving,budget=pointShadowBudget(useShadows,map.blockLighting?.quality);
 // The controlled actor's light uses the live transform, not the cached
 // tactical light map. No moving cube-shadow render on every frame.
 const carrier=opts.mode!=='mj'?viewer:null,cp=carrier?W.center(carrier):null;
 const carried=carrier?makeCarriedSource(carrier.light,carrier.id,{x:cp.x,y:cp.y,z:W.elevation(carrier,map)+Math.min(W.eyeHeight(carrier),map.camera.firstEye??Infinity)*.88},carrier.facing||0):null;
 carriedPoint.intensity=0;carriedSpot.intensity=0;carriedPoint.visible=false;carriedSpot.visible=false;
 if(carried){const l=carried.kind==='flashlight'?carriedSpot:carriedPoint;l.visible=true;l.position.set(carried.x,carried.z,carried.y);l.color.set(carried.color);l.distance=carried.radius;l.intensity=carried.power*12;
 if(l===carriedSpot){l.angle=carried.angle*Math.PI/360;const direction=map.camera.mode==='first'?camera.getWorldDirection(new T.Vector3()):new T.Vector3(Math.sin(carried.heading),-.12,-Math.cos(carried.heading)).normalize();l.target.position.copy(l.position).addScaledVector(direction,carried.radius);}}
 const allSources=opts.lights?.sources||[],carrierId=carrier?.id;
 if(!lightWindow||lightWindow.all!==allSources||lightWindow.region!==renderRegion||lightWindow.carrier!==carrierId||lightWindow.map!==map){
  if(lightWindow?.map!==map){lightFocus=null;localLights=[]}
  lightWindow={all:allSources,region:renderRegion,carrier:carrierId,map,sources:allSources.map(s=>s.renderPosition?{...s,...s.renderPosition}:s).filter(s=>(carrierId===undefined||s.owner!==carrierId)&&(!renderRegion||renderRegion.contains(s.x,s.y,s.radius||0)))};
  lightSelection=null;
 }
 const focus=opts.mode!=='mj'&&viewer?{...W.center(viewer),z:W.elevation(viewer,map)+W.eyeHeight(viewer)}:camera.isPerspectiveCamera?{x:camera.position.x,y:camera.position.z,z:camera.position.y}:anchor;
 // In the MJ perspective view, walking around a room must not turn a
 // lamp's shadow on/off or switch its shading implementation. Recenter
 // only after meaningful translation. Keep actual distance for map LOD.
 const stableMJ=opts.mode==='mj'&&camera.isPerspectiveCamera;
 if(stableMJ)lightFocus=stableRenderLightFocus(lightFocus,focus,anchor,map.camera.mode);
 else lightFocus=null;
 const selectionFocus=lightFocus?.focus??focus,selectionAnchor=lightFocus?.anchor??anchor;
 const shadowLimit=useShadows?budget:0,focusKey=[opts.mode,map.camera.mode,selectionFocus.x,selectionFocus.y,selectionFocus.z,selectionAnchor.x,selectionAnchor.y,shadowLimit].join('|');
 if(!lightSelection||lightSelection.key!==focusKey){
  localLights=selectRenderLights(lightWindow.sources,selectionAnchor,selectionFocus,localLights,shadowLimit,POINT_LIGHT_LIMIT);
  lightSelection={key:focusKey};
 }
 const sources=localLights;phase('sélection lumières');
 spatialLights.update(lightWindow.sources,sources);phase('grille lumineuse');
 pointLights.forEach((l,i)=>{
  const source=sources[i],oldCast=l.castShadow;
  // Constant light layout: every slot stays in the scene and a slot without a
  // source only goes dark (intensity 0, which the shader skips). Toggling
  // visible/castShadow changed the light count and compiled a new program per
  // material for each combination. Shadow slots are fixed by the preset budget.
  l.visible=true;l.userData.idle=!source;l.intensity=source?source.power*12:0;l.userData.sourceId=source?.sourceId??source?.owner??null;
  if(source&&objectById.get(source.owner)?.effect?.kind==='fire'){const t=(globalThis.performance?.now?.()||Date.now())/1000;l.intensity*=.9+.07*Math.sin(t*7)+.03*Math.sin(t*13)}
  l.castShadow=useShadows&&i<shadowLimit;const casting=l.castShadow&&!!source;
  if(source){
   l.color.set(source.color);l.distance=source.radius;
   l.position.set(source.x,source.z??((map.editLevel||0)*(map.levelHeight||W.LEVEL_HEIGHT)+.85),source.y);
  }
  const distance=source?Math.hypot(source.x-focus.x,source.y-focus.y,Number.isFinite(focus.z)?(source.z??.85)-focus.z:0):0;
  const resolution=casting?pointShadowResolution(lodDistance(distance,opts.localVideo?.lod),l.shadow.mapSize.x):l.shadow.mapSize.x;
  if(casting&&l.shadow.mapSize.x!==resolution){l.shadow.mapSize.set(resolution,resolution);l.shadow.map?.dispose();l.shadow.map=null;l.shadow.mapPass?.dispose();l.shadow.mapPass=null}
  const k=casting?JSON.stringify([map.id,source.owner,[l.position.x,l.position.y,l.position.z],l.distance,resolution]):'';
  l.shadow.bias=-.00025;l.shadow.normalBias=.012;l.shadow.radius=map.blockLighting?.softness??2;
  if(k!==l.userData.shadowKey||oldCast!==l.castShadow){
   l.userData.shadowKey=k;
   if(casting){l.shadow.camera.near=.05;l.shadow.camera.far=Math.max(.1,l.distance||8);l.shadow.camera.updateProjectionMatrix();requestShadow(l,map.terrainGenerator?.version===5||remoteMotion||warmShadows,shadowClock())}
  }
 });
 if(W.hasTallTerrain(map)){sun.position.sub(sun.target.position).normalize().multiplyScalar(256).add(sun.target.position);}
 const farRadius=shadowCoverage(map,opts,renderRegion,horizonDistance,radius);
 if(configureDistantSun(farSun,sun,farRadius,map.blockLighting?.quality,gpu.capabilities?.maxTextureSize||4096))shadowDirty=true;
 let lk=JSON.stringify([map.id,[sun.position.x,sun.position.y,sun.position.z],[sun.target.position.x,sun.target.position.y,sun.target.position.z],sun.castShadow,radius,map.blockLighting?.softness,map.blockLighting?.quality,farSun.castShadow,farRadius,farSun.shadow.mapSize.x]);
 if(lk!==lightKey){lightKey=lk;const paced=map.terrainGenerator?.version===5||remoteMotion||warmShadows,now=shadowClock();requestShadow(sun,paced,now);requestShadow(farSun,paced,now)}
 phase('lumières');
 // A destination context runs the real geometry/lighting pipeline but
 // never the main canvas, audio, HUD, optical effects, or nested portals.
 if(preview){
  const time=performance.now()/1000;fogUniforms.cloudTime.value=time;environment.update(map,camera,time,hasGeneratedTerrain(map)?horizonDistance:0);
  portalSceneMap=map;portalSceneEpoch=opts.terrainEpoch;portalSceneRevision=sceneRevision(map);portalSceneShadows=false;portalSceneWantsShadows=shadowsEnabled;portalSceneHorizon=horizonDistance;if(farSun.castShadow)installSceneSunCascades(scene);
  if(!usesBlockTrees(map)||map.terrainGenerator?.version!==5||naturalVegetation.readyFor(map)&&(!horizonDistance||!renderRegion||horizon.readyFor(map)))initialReadyMap=map;
  phase('environnement portail');if(!opts.portalSphereCapture||opts.portalPublicView)return;
 }
 const wantedVfx=localVfxQuality(opts.localVideo?.effects,map.renderSettings?.effects);vfxAdaptive=wantedVfx==='adaptive';frameVfxQuality=vfxQualityController.select(wantedVfx,performance.now(),lastVfxFrameMs);fxFactory.beginFrame(frameVfxQuality);let effectTime=(globalThis.performance?.now?.()||Date.now())/1000;const audio=opts.audio,audioListener=audio||opts.throwFeedback?.length||opts.blockFeedback?.length||opts.liveImpacts?.length||opts.thrownEffects?.length||opts.blockEffects?.length||cameraShake.size?listenerPose(camera):null,ambientSounds=audio?.ambientDue(effectTime*1000)?[]:null;fogUniforms.cloudTime.value=effectTime;animations=environment.update(map,camera,effectTime,hasGeneratedTerrain(map)?horizonDistance:0)||!!nearLiquidWork||!!farLiquidWork||liquidCount>0||farLiquidGroup.children.length>0||!!naturalWaterBatch||terrainGroup.children.some(m=>m.userData.naturalWater)||horizon.group.children.some(m=>m.userData.naturalWater);let activeFx=new Set();const fxPriority=o=>o.id===map.camera.followId?-1:Math.hypot(o.x-camera.position.x,o.y-camera.position.z)+(W.character(o)?0:16),fxObjects=frameObjects.effects.length>8&&camera.isPerspectiveCamera?[...frameObjects.effects].sort((a,b)=>fxPriority(a)-fxPriority(b)):frameObjects.effects;for(const o of fxObjects){if(map.effectsVisible===false||renderRegion&&!renderRegion.object(o))continue;let item=cache.get(o.id),effect=map.effectsVisible===false||o.effect?.muted?null:o.effect;const ownFirst=opts.mode!=='mj'&&map.camera.mode==='first'&&o.id===map.camera.followId&&!o.secret;let ambient=effect&&W.AMBIENT_FX.has(effect.kind),alpha=ownFirst?(o.opacity??1):ambient?ambientStrength(o,opts)*(o.opacity??1):item?.root.userData.alpha;if((!item?.root.visible&&!ambient&&!ownFirst)||!(alpha>=.02)||o.visible===false||groupById.get(o.group)?.visible===false||W.levelOf(o)!==(map.editLevel||0)||(!effect?.kind&&!o.aura?.enabled))continue;const pose=opts.mode==='mj'?opts.remotePoses?.get(o.id):null;let p=pose||W.center(o),altitude=pose?.z??W.elevation(o,map),at=screen(p.x,p.y,altitude);if(ambientSounds&&effect?.kind&&!(opts.mode!=='mj'&&o.secret))ambientSounds.push({id:'object:'+o.id,kind:effect.kind,point:{...p,z:W.elevation(o,map)+.5},range:Math.min(64,16+4*(effect.size||1)),volume:alpha});let margin=150+Math.min(3000,((effect?.size||o.aura?.radius||1)*vfxExtent(effect)+vfxDimensions(effect).lift)*45);if(!ownFirst&&(at.x< -margin||at.x>width+margin||at.y< -margin||at.y>height+margin))continue;activeFx.add(o.id);let quality=ownFirst||!camera.isPerspectiveCamera?frameVfxQuality:distanceVfxQuality(frameVfxQuality,Math.hypot(p.x-camera.position.x,altitude-camera.position.y,p.y-camera.position.z)/Math.max(.5,(effect?.size||o.aura?.radius||1)*vfxExtent(effect))),key=JSON.stringify([effect,o.aura,o.height,o.scale,quality]),entry=fxCache.get(o.id);if(!entry||entry.key!==key){if(entry){effectsLayer.remove(entry.fx.group);entry.fx.dispose()}entry={key,fx:fxFactory.build(effect?{...effect,quality}:effect,o.aura,o,quality)};fxCache.set(o.id,entry);effectsLayer.add(entry.fx.group)}entry.fx.group.position.set(p.x,altitude,p.y);entry.lastSeen=effectTime;entry.fx.group.visible=true;entry.fx.update(effectTime,camera,alpha);animations=true}if(map.effectsVisible!==false)for(let effect of map.effects||[]){let alpha=effectEnvelope(effect),id='layer:'+effect.id;if(renderRegion&&!renderRegion.contains(effect.x,effect.y,(effect.size||1)*vfxExtent(effect))||effect.visible===false||alpha<=0||effect.level!==(map.editLevel||0)||!W.activeCell(map,Math.floor(effect.x),Math.floor(effect.y)))continue;const proxy={x:effect.x-.5,y:effect.y-.5,w:1,d:1,level:effect.level};alpha*=W.AMBIENT_FX.has(effect.kind)?ambientStrength(proxy,opts):strength(proxy,opts);if(opts.mode!=='mj'&&fogSet.has(W.cellKey(effect.x,effect.y)))alpha=0;if(alpha<.02)continue;if(ambientSounds)ambientSounds.push({id,kind:effect.kind,point:{x:effect.x,y:effect.y,z:W.elevation(proxy,map)+.5},range:Math.min(64,16+4*(effect.size||1)),volume:alpha});let at=screen(effect.x,effect.y,W.elevation(proxy,map)+vfxDimensions(effect).lift),margin=200+Math.min(3000,(effect.size||1)*vfxExtent(effect)*45);if(at.x<-margin||at.x>width+margin||at.y<-margin||at.y>height+margin)continue;activeFx.add(id);let quality=!camera.isPerspectiveCamera?frameVfxQuality:distanceVfxQuality(frameVfxQuality,Math.hypot(effect.x-camera.position.x,W.elevation(proxy,map)-camera.position.y,effect.y-camera.position.z)/Math.max(.5,(effect.size||1)*vfxExtent(effect))),key=JSON.stringify([effect.kind,effect.size,effect.speed,effect.density,effect.color,effect.widthScale,effect.heightScale,effect.lift,quality]),entry=fxCache.get(id);if(!entry||entry.key!==key){if(entry){effectsLayer.remove(entry.fx.group);entry.fx.dispose()}entry={key,fx:fxFactory.build({...effect,quality},null)};fxCache.set(id,entry);effectsLayer.add(entry.fx.group)}entry.fx.group.position.set(effect.x,W.elevation(proxy,map),effect.y);entry.lastSeen=effectTime;entry.fx.group.visible=true;entry.fx.update(effectTime,camera,alpha);animations=true;}for(let[id,entry]of fxCache)if(!activeFx.has(id)){entry.fx.group.visible=false;let source=id.startsWith('layer:')?map.effects?.find(e=>'layer:'+e.id===id):objectById.get(id);if(map.effectsVisible===false||!source||(source.endsAt&&source.endsAt<=Date.now())||W.levelOf(source)!==(map.editLevel||0)||effectTime-(entry.lastSeen??0)>30||fxCache.size>128){effectsLayer.remove(entry.fx.group);entry.fx.dispose();fxCache.delete(id)}}phase('effets ambiants');if(preview){fxFactory.endFrame();return;}if(thrownVisuals.update(renderableImpacts(opts),effectTime,camera,frameVfxQuality,vfxAdaptive))animations=true;if(riftVisual.update(preview?null:opts.riftTransferVisual,effectTime))animations=true;fxFactory.endFrame();phase('explosions');
 const feedbackTime=opts.feedbackTime??effectTime*1000,allowShake=opts.feedbackPreferences?.shake!==false;
 if(!allowShake)cameraShake.clear();
 if(ambientSounds)audio.syncAmbient(ambientSounds,audioListener);
 if(opts.throwFeedback?.length||opts.blockFeedback?.length){
  const events=renderableImpacts({...opts,liveImpacts:[],thrownEffects:opts.throwFeedback,blockEffects:opts.blockFeedback});audio?.playImpacts(events,audioListener);
  cameraShake.receive(events,audioListener,feedbackTime,allowShake&&camera.isPerspectiveCamera);
  // The explicit feedback hook also accepts older local, one-shot events
  // without a network id. Snapshot feedback always uses deduplicated IDs.
  if(allowShake&&camera.isPerspectiveCamera)for(const e of events)if(typeof e.id!=='string')cameraShake.add(e,audioListener,feedbackTime);
 }
 const visibleFeedback=renderableImpacts(opts);cameraShake.receive(visibleFeedback,audioListener,feedbackTime,allowShake&&camera.isPerspectiveCamera);lastBlastFlash=allowShake&&camera.isPerspectiveCamera?nuclearFlash(visibleFeedback,audioListener)*(opts.feedbackPreferences?.shakeScale??1):0;
 const shakeOffset=cameraShake.sample(audioListener,feedbackTime);if(shakeOffset){const scale=opts.feedbackPreferences?.shakeScale??1;shakeOffset.x*=scale;shakeOffset.y*=scale;shakeOffset.z*=scale}lastShakeMagnitude=shakeOffset?Math.hypot(shakeOffset.x,shakeOffset.y,shakeOffset.z):0;if(cameraShake.size)animations=true;phase('audio / secousses');
 if(shadowsEnabled){
 const shadowNow=shadowClock();localShadows.mark(changedShadowBounds,sun,pointLights,shadowNow);if(farSun.castShadow)localShadows.mark(changedShadowBounds,farSun,[],shadowNow);changedShadowBounds.length=0;
 const pacedShadows=map.terrainGenerator?.version===5||remoteMotion||warmShadows;
 if(shadowDirty&&(restoringShadows||(!pacedShadows&&!['first','third'].includes(map.camera.mode))||!lastShadowRefresh||performance.now()-lastShadowRefresh>=(tacticalMotion?250:100))){
  lastShadowRefresh=performance.now();const pace=warmShadows||!restoringShadows&&pacedShadows;requestShadow(sun,pace,shadowNow);requestShadow(farSun,pace,shadowNow);for(const l of pointLights)requestShadow(l,pace,shadowNow);
  shadowDirty=false;if(!pacedShadows)localShadows.clear();
 }
 if(pacedShadows?!immediateShadowThisFrame:!shadowDirty){
  const uploading=publishedReliefThisFrame||pendingReliefUploads.length>0||surfacePreflight.stats().surfacePreflightFrameSectors>0;
  const light=localShadows.take(shadowNow,uploading,remoteMotion?120:32);
  if(light){light.shadow.needsUpdate=true;gpu.shadowMap.needsUpdate=true}
 }
 }else{
  // Discard all pending invalidations, including terrain and animated casters.
  // The map's saved lighting preferences stay untouched; rebuild from the
  // final scene once when the fight ends, not once per combat action.
  shadowDirty=false;treeLODShadowPending=false;changedShadowBounds.length=0;localShadows.clear();gpu.shadowMap.needsUpdate=false;
  sun.shadow.needsUpdate=farSun.shadow.needsUpdate=false;for(const l of pointLights)l.shadow.needsUpdate=false;
 }
 // Uninitialized shadow textures do not darken the first frame. Keep the
 // shader's light layout stable and introduce each real shadow as it is built.
 if(warmShadows){
  const shadowLights=[sun,farSun,...pointLights].filter(l=>l.castShadow&&!l.userData.idle);
  for(const l of shadowLights){if((!l.shadow.map||coldShadowLights.has(l))&&!l.shadow.needsUpdate){l.userData.portalShadowIntensity=l.shadow.intensity;l.shadow.intensity=0;}if(l.shadow.needsUpdate)coldShadowLights.delete(l);}
  if(localShadows.size)animations=true;
  // Keep the paced mode until the initial queue has drained, not just
  // until a timer expires during a slow driver's first submission.
  if(performance.now()>=portalShadowUntil&&!localShadows.size&&shadowLights.every(l=>l.shadow.map||!shadowsEnabled)){portalShadowPaced=false;coldShadowLights.clear();}
 }
 if(gpu.shadowMap.needsUpdate)shadowUpdates++;drawOverlays(opts);updateSightOutline(opts);groundMarkers.update(opts,cache,camera,width);/* WebGLRenderer.render already updates scene world matrices. */phase('préparation rendu');if(farSun.castShadow)installSceneSunCascades(scene);const renderingShadows=shadowsEnabled&&!!gpu.shadowMap.needsUpdate&&(sun.castShadow&&sun.shadow.needsUpdate||farSun.castShadow&&farSun.shadow.needsUpdate||pointLights.some(l=>l.castShadow&&l.shadow.needsUpdate));withCameraShake(camera,shakeOffset,()=>{
  reliefCameraTriangles=reliefCameraCalls=0;voxelFaces.startFrame();gpuTimer.begin(frame,renderingShadows);try{
  if(opts.riftTransferVisual?.target){const ready=riftVisual.capture(gpu,camera,opts,initialReadyMap===map||opts.riftTransferVisual.permanent&&renderRegion&&(!hasGeneratedTerrain(map)||committedGround?.map===map&&[...renderRegion.chunks].every(id=>committedGround.entries.has(id)))?opts.preparePortalDestination:null,(opts.riftTransferVisual.permanent&&opts.mode==='mj'&&opts.riftTransferVisual.targetMap?portalEffectsFor(opts,opts.riftTransferVisual.targetMap):renderableImpacts(opts)).filter(e=>opts.riftTransferVisual.spherical||e.id==='rift-impact-'+opts.riftTransferVisual.id));opts.onRiftCapture?.(ready);animations=true;phase('faille / capture');}
  animations=portalRenderer.prepare(gpu,scene,camera,opts,cache,renderRegion,W,{portalEntries,exclude:[overlays,groundMarkers.group,sightOutline,ghost,fxFactory.burstBatch,effectsLayer,thrownVisuals.group,riftVisual.group,environment.weather],renderCapture:renderPortalCapture,effectsFor:target=>portalEffectsFor(opts,target),sky:environment.sky,previousCpu:lastVfxFrameMs,priority:prioritizeImpact||!!opts.impactEdit,prepareDestination:!opts.riftTransferVisual?.target&&initialReadyMap===map?opts.preparePortalDestination:null})||animations;phase('portails');
  terrainOcclusion.begin(camera,[terrainGroup,reliefGroup,horizon.group],opts.mode==='mj'&&(opts.localVideo?.terrainOcclusion==='on'||usesBlockTrees(map))&&!cutUniforms.blockCutEnabled.value,!!(gpu.shadowMap.autoUpdate||gpu.shadowMap.needsUpdate),map,[...nearSurfaces.occluderMeshes(),...horizon.occluderMeshes()]);phase('occlusion relief');horizon.beginForestFrame(camera,canvas.height||height,profiling,terrainOcclusion.hasProof()?terrainOcclusion.hiddenBox:null);phase('clusters forêt');voxelVisibility.begin(camera,[terrainGroup,horizon.group,reliefGroup],usesBlockTrees(map)&&opts.mode==='mj'&&!cutUniforms.blockCutEnabled.value,{skipManagedPacked:horizon.forestViewManaged()});phase('visibilité voxels');const blockFaceCull=usesBlockTrees(map)&&opts.mode==='mj'&&!cutUniforms.blockCutEnabled.value;if(blockFaceCull)voxelFaces.begin(camera,[terrainGroup,horizon.group]);phase('faces voxel arrière');
  const staticDepthKey=blockFaceCull&&!(map.effects||[]).length&&!(opts.thrownEffects||[]).length&&!(opts.blockEffects||[]).length&&!(opts.liveImpacts||[]).length&&!publishedReliefThisFrame?JSON.stringify([map.id,opts.terrainEpoch,map.blockRevision,map.buildRevision,map.forestRevision,mirrorSceneRevision,terrainBuilds,reliefBuilds,shadowUpdates,shadowsEnabled,map.lighting,map.blockLighting,map.environment,map.renderSettings,opts.localVideo?.forestLOD,opts.localVideo?.terrainMesh,opts.localVideo?.blockMesh,opts.mode,map.editLevel,map.transitionLevel,opts.blockSlice,W.fogRevision(map),groupVisibilityKey(map)]):null;
  const mirrorCacheKey=!map.objects.length?staticDepthKey:null;
  // Reflectance needs a different validity contract than depth visibility.
  // A stable object can occlude, but moving/changed depth writers must
  // invalidate all old negative queries. Unknown dynamic shaders fail open.
  const dynamicDepthKey=staticDepthKey!==null&&!renderingShadows?occlusionObjectStamp(objects):null,occlusionKey=dynamicDepthKey===null?null:JSON.stringify([staticDepthKey,dynamicDepthKey]);
  voxelGpuOcclusion.begin(gpu,camera,[horizon.group,terrainGroup],{key:occlusionKey,map,width:canvas.width,height:canvas.height,terrainShadowSafe:!gpu.shadowMap.autoUpdate&&!gpu.shadowMap.needsUpdate,enabled:blockFaceCull&&!renderingShadows&&!opts.brush?.object&&!cameraShake.size&&!thrownVisuals.group.children.length&&!effectsLayer.children.length&&!opts.throwFeedback?.length&&!opts.blockFeedback?.length});phase('occlusion matérielle');
  thrownVisuals.render(gpu,scene,camera,({needSceneDepth=false}={})=>{screenWaterPass.render(gpu,scene,camera,{needSceneDepth,mode:debug?.reflections===false?'off':opts.mode==='mj'?opts.localVideo?.waterDecor:'off',method:opts.localVideo?.waterReflectionMethod,sharpness:opts.localVideo?.waterReflectionSharpness,waterGroups:[terrainGroup,horizon.group,reliefGroup,farLiquidGroup],reflectionExclude:[overlays,groundMarkers.group,sightOutline,ghost,riftVisual.group,...portalRenderer.reflectionExclude()],foregroundEffects:[thrownVisuals.group,fxFactory.burstBatch],auraGroups:[fxFactory.auraBatch,...[...fxCache.values()].filter(e=>e.fx.group.visible&&e.fx.auraGroup).map(e=>e.fx.auraGroup)].filter(Boolean),mirrorCacheKey,mirrorRefreshMs:500,beforeMirror:()=>{voxelGpuOcclusion.restore();voxelFaces.restore();voxelVisibility.restore();terrainOcclusion.restore()},prepareMirror:reflected=>{if(blockFaceCull)voxelFaces.begin(reflected,[terrainGroup,horizon.group],true)},afterMirror:()=>voxelFaces.restore(),medium:camera.isPerspectiveCamera?liquidMediumAt(map,W,reliefScope?.liquids,camera.position.x,camera.position.z,camera.position.y,opts.blockSlice??32,opts.mode):null});return needSceneDepth?screenWaterPass.sceneDepth():null;});if(opts.riftTransferVisual?.warp)riftVisual.renderWarp(gpu);}finally{voxelGpuOcclusion.restore();gpuTimer.end();voxelFaces.restore();voxelVisibility.restore();terrainOcclusion.restore();horizon.endForestFrame()}phase(renderingShadows?'WebGL + ombres':publishedReliefThisFrame?'WebGL + transferts':'rendu WebGL');paintLabels(opts,overlayDpr);const rotating=opts.portalRotation&&cache.get(opts.selection)?.root.visible?objectById.get(opts.selection):null;if(rotating?.type==='portal')portalGizmo.paint(ctx,camera,width,height,rotating,W,map,overlayDpr);else portalGizmo.clear();phase('étiquettes');
 });
 spriteResidency.prepare(map,frameObjects.actors,opts.images);spriteResidency.trim(()=>{const usedImages=new Set();for(const {root}of cache.values())if(root.userData.image)usedImages.add(root.userData.image);const protect=o=>{const im=opts.images.get(sceneImage(o))||opts.images.get(o.imageId);if(im)usedImages.add(im)};for(const o of map.objects)protect(o);if(opts.brush?.object)protect(opts.brush.object);for(const o of opts.brush?.companions||[])protect(o);return usedImages;});spriteResidency.schedule();phase('textures');streamFrameMs=performance.now()-renderStart;lastVfxFrameMs=streamFrameMs;if(profiling&&performance.now()-profileHeapAt>=500){profileHeapAt=performance.now();profileHeapBytes=performance.memory?.usedJSHeapSize;profileMemory={...measureSceneBuffers(scene),...countWorldVoxels(map)};}phase('mesure mémoire');
 // Publish readiness only after a real render of the matching near and
 // far forests. It stays latched during ordinary background streaming.
 if(!usesBlockTrees(map)||map.terrainGenerator?.version!==5||naturalVegetation.readyFor(map)&&(!horizonDistance||!renderRegion||horizon.readyFor(map)))initialReadyMap=map;
 portalSceneMap=map;portalSceneEpoch=opts.terrainEpoch;portalSceneRevision=sceneRevision(map);portalSceneShadows=shadowsEnabled;portalSceneWantsShadows=shadowsEnabled;portalSceneHorizon=horizonDistance;
 }
 function pick(x,y,types,frontmost=false,maxDistance=Infinity,query=null){return withPickRange(maxDistance,()=>pickAt(x,y,types,frontmost,maxDistance,query))}
 function pickPortalPassage(x,y,maxDistance=Infinity){
  if(!camera||!last.map)return null;
  const reach=Math.min(Number.isFinite(maxDistance)?maxDistance:180,camera.far||180),query={};
  query.point=world(x,y,reach,query);setAimRay(x,y,query);
  const a=ray.ray.origin,d=ray.ray.direction,origin={x:a.x,y:a.y,z:a.z},direction={x:d.x,y:d.y,z:d.z};
  // Respect real occluders, but never let the controlled token, its
  // transparent sprite or the clipped render quad swallow an aperture click.
  const blockers=[...cache.values()].map(e=>e.root).filter(r=>{const o=r.userData.object;return r.visible&&o&&!W.character(o)&&o.type!=='portal'&&(o.blocking||o.type==='block'&&W.BLOCKS[o.material]?.solid)&&!(W.isDoor(o)&&o.open);});
  const barrier=withPickRange(reach,()=>ray.intersectObjects(blockers,true).find(h=>h.object.userData.pickable&&solidHit(h)));
  let nearest=Math.min(reach,query.front?.distance??Infinity,barrier?.distance??Infinity)+.01,id=null;
  for(const {root}of cache.values()){
   const o=root.userData.object;
   if(!root.visible||(root.userData.alpha??1)<.25||!portalActive(last.map,o,last.mode!=='mj')||W.levelOf(o)!==(last.map.editLevel||0))continue;
   const hit=portalApertureRay(last.map,o,origin,direction,reach,W);if(hit&&hit.distance<nearest){nearest=hit.distance;id=o.id;}
  }
  return id;
 }
 function pickPortalEditor(x,y,maxDistance=Infinity){if(last.mode!=='mj'||!camera)return null;const prev=ray.portalEditPick;ray.portalEditPick=true;try{return pick(x,y,['portal'],true,maxDistance)}finally{ray.portalEditPick=prev}}
 function pickAt(x,y,types,frontmost,maxDistance,query){if(!camera)return null;
  if(frontmost&&!query&&(exactConstructionGround()||exactConstructionVoxels())){query={};query.point=world(x,y,maxDistance,query)}
  setAimRay(x,y,query);const front=frontmost?(query?query.front:ray.intersectObjects([...reliefGroup.children.filter(m=>m.visible&&!m.userData.cutOverlay&&!m.userData.liquidSource&&!m.userData.liquidSurface),...terrainGroup.children.filter(m=>m.visible)],false).find(hit=>hit.object.userData.groundChunk||solidHit(hit))):null;const objectFar=ray.far;if(front)ray.far=Math.min(ray.far,front.distance+.01);let roots=[...cache.values()].map(i=>i.root).filter(r=>r.visible&&(r.userData.alpha>=.3||r.userData.object.id===last.selection));for(let hit of ray.intersectObjects(roots,true)){if(hit.distance>maxDistance||front&&hit.distance>front.distance+.01)break;let child=hit.object,id=child.userData.objectId;if(W.levelOf(cache.get(id)?.root.userData.object)!==(last.map.editLevel||0)&&child.userData.type!=='stairs')continue;if(child.userData.type==='portal'&&(query?.ignorePortals||query?.ignorePortalId===id))continue;if(query?.ignoreCharacters&&W.character(cache.get(id)?.root.userData.object||{}))continue;if(!child.userData.pickable||!id||types&&!types.includes(child.userData.type)||staleConstructionPick()&&!last.map.objects.some(o=>o.id===id))continue;let item=cache.get(id),o=item.root.userData.object,p=W.center(o);if(last.mode!=='mj'&&(last.sight?.get(W.cellKey(p.x,p.y))?.detail??1)<.4)continue;let im=item.root.userData.image;if(im?.pixels&&hit.uv){let u=W.clamp((!W.character(o)&& (!!o.flip !== !!(o.tokenFixed&&!o.flat&&tokenBack(o))))?1-hit.uv.x:hit.uv.x,0,.999),v=W.clamp(1-hit.uv.y,0,.999),index=(Math.floor(v*im.height)*im.width+Math.floor(u*im.width))*4+3;if(im.pixels[index]<18)continue}if(query)query.objectDistance=hit.distance;return id}ray.far=objectFar;if(ray.portalEditPick)return null;let p=query?query.point:world(x,y,maxDistance);if(!Number.isFinite(p.z)||Math.hypot(p.x-(query?.ray?.origin||camera.position).x,p.y-(query?.ray?.origin||camera.position).z,p.z-(query?.ray?.origin||camera.position).y)>maxDistance)return null;if(p.objectId&&(!types||types.includes('block'))&&(!staleConstructionPick()||last.map.objects.some(o=>o.id===p.objectId)))return p.objectId;if(p.naturalTree)return null;return last.map.objects.filter(o=>o.type.startsWith('fx_')&&W.levelOf(o)===(last.map.editLevel||0)&&cache.get(o.id)?.root.visible).reverse().find(o=>{let b=W.bounds(o);return p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h})?.id||null}
 // Preview reuses the exact same surface intersections for both questions.
 function aimAt(x,y,reach){const query={};query.point=world(x,y,reach,query);return{point:query.point,id:pick(x,y,null,true,reach,query)}}
 // A portal ray starts just beyond the destination plane, not at the
 // virtual eye. Range is measured from that point, and camera is supplied
 // separately for sprite-facing geometry.
 function aimRay(origin,direction,reach,{pickCamera=camera,ignorePortalId=null,ignorePortals=false,ignoreCharacters=false}={}){
  if(!last.map||!camera)return null;
  const query={ray:{origin:new T.Vector3(origin.x,origin.y,origin.z),direction:new T.Vector3(direction.x,direction.y,direction.z),camera:pickCamera},ignorePortalId,ignorePortals,ignoreCharacters};
  query.point=world(0,0,reach,query);const id=pick(0,0,null,true,reach,query),p=query.point;
  const surfaceDistance=[p.x,p.y,p.z].every(Number.isFinite)?Math.hypot(p.x-origin.x,p.y-origin.z,p.z-origin.y):Infinity;
  return {point:p,id,distance:Math.min(query.objectDistance??Infinity,surfaceDistance)};
 }
 function portalAimAt(x,y,reach=Infinity,{remoteOnly=false,movementOnly=false}={}){
  const local=()=>remoteOnly?null:{...aimAt(x,y,reach),map:last.map,source:last.map,throughPortal:false};
  if(last.mode!=='mj'&&!movementOnly||!camera?.isPerspectiveCamera||!portalRenderer.hasInteractionWindows())return local();
  const r=interactionRay(x,y);if(!r)return local();
  const toScene=p=>({x:p.x,y:p.z,z:p.y});
  const result=portalRayInteraction({maps:last.portalWorldMaps||[last.map]},last.map,toScene(r.origin),toScene(r.direction),Math.min(camera.far,reach),W,{
   publicOnly:movementOnly&&last.mode!=='mj',query:(origin,direction,reach,options)=>aimRay(origin,direction,reach,{...options,ignoreCharacters:movementOnly}),windowFor:id=>{
    const win=portalRenderer.interactionWindow(id);if(!win)return null;
    const valid=win.remote&&win.revision!==sceneRevision(win.map)?{...win,ready:false}:win;
    if(!movementOnly||last.mode==='mj')return valid;
    // A player's ray may query only its filtered optical scene. Map the
    // resulting point back to the real chart, never expose an ungranted one.
    const portal=last.map.objects.find(o=>o.id===id),grant=last.portalViews?.get(id),actor=last.observers?.find(o=>o.id===last.map.camera.followId)||last.observers?.[0];
    if(!grant||grant.map!==win.map||!portalViewAllowed(last.map,portal,actor)||!portalPassageAllowed(portal,'character'))return null;
    const dest=resolvePortalDestination({maps:last.portalWorldMaps||[last.map]},last.map,portal,W,{publicOnly:true});
    return dest?{...valid,map:dest.target}:null;
   }
  });
  return result&&(!remoteOnly||result.throughPortal)?result:local();
 }
 const sampleHudBuffers=createMemoryHudSampler(()=>measureSceneBuffers(scene).profileResidentBufferBytes);
 return{render,pick,pickPortalPassage,pickPortalEditor,world,aimAt,portalAimAt,screen,projectPoint,interactionRay,
  portalRotationHit:(x,y)=>portalGizmo.hit(x,y),portalRotationAngle:(x,y,preferred,axis)=>portalGizmo.angle(x,y,preferred,axis),
  portalRegion:(map,position,far)=>createRenderRegion({position},map,{cache:regionCache,farOverride:far}),
  portalSnapshot:()=>{
   const nearGeometryReady=!portalInitialWaiting&&!foregroundInitialWaiting&&!!portalSceneMap&&!pendingReliefUploads.length&&!asyncRelief&&!nearSurfaces.pending()&&(!usesBlockTrees(portalSceneMap)||naturalVegetation.readyFor(portalSceneMap));
   const nearReady=nearGeometryReady&&initialReadyMap===portalSceneMap;
   // The guard band must refer to committed terrain, not a speculative
   // worker result. Organic foreground arrival need not await distant foliage.
   const opticalNearReady=nearGeometryReady&&(!hasGeneratedTerrain(portalSceneMap)||committedGround?.map===portalSceneMap&&renderRegion&&[...renderRegion.chunks].every(id=>committedGround.entries.has(id)));
   const committedNear=nearReady&&opticalNearReady;
   return {aimRay,renderPortalCapture,updateObservation,portalAmbientNodes:last.portalSphereCapture&&!last.portalPublicView?[effectsLayer,fxFactory.ambientBatch,fxFactory.auraBatch].filter(Boolean):[],preparing:portalInitialWaiting,eye:camera?.position,map:portalSceneMap,epoch:portalSceneEpoch,revision:portalSceneRevision,shadowsEnabled:portalSceneShadows,wantsShadows:portalSceneWantsShadows,nearReady:!!committedNear,opticalNearReady:!!opticalNearReady,ready:nearReady&&(!hasGeneratedTerrain(portalSceneMap)||!portalSceneHorizon||horizon.readyFor(portalSceneMap)),region:portalInitialWaiting?null:renderRegion,scene,cache,portalEntries,sky:environment.sky,exclude:[overlays,groundMarkers.group,sightOutline,ghost,fxFactory.burstBatch,fxFactory.ambientBatch,fxFactory.auraBatch,effectsLayer,thrownVisuals.group,riftVisual.group,environment.weather]};
  },
  setPortalActive(on,warm=false){chunkWorkers.setLimit(on?foregroundChunkWorkerCount:1);portalGizmo.clear();if(on){canvas.parentElement?.append(overlayCanvas);cameraKey='';voxelSortActive=null;shadowDirty=true;lightKey='';portalWarmUntil=warm?performance.now()+1500:0;portalShadowUntil=warm?performance.now()+2500:0;portalShadowPaced=warm;localShadows.clear();for(const l of [sun,farSun,...pointLights])l.shadow.needsUpdate=false;gpu.shadowMap.needsUpdate=false;portalWarmRegion=warm?renderRegion:null;portalWarmHorizon=warm?(last.portalHorizon??horizonRadius(last.map,last,camera)):0;}else{riftVisual.update(null,performance.now()/1000);overlayCanvas.remove?.();portalWarmUntil=0;portalShadowUntil=0;portalShadowPaced=false;portalWarmRegion=null;cameraShake.clear();}},
 // Read-only stress probe. Check committed descriptors, not merely the
 // requested camera position or a worker's speculative chunk cache.
 stressStreamProbe:(map,x,z)=>{
  const id=Math.floor(x/16)+','+Math.floor(z/16),matches=!foregroundInitialWaiting&&cameraMap===map&&last.map===map;
  const eye=matches&&camera?camera.position:null,cameraChunk=eye?Math.floor(eye.x/16)+','+Math.floor(eye.z/16):null;
  const centerPublished=!!(matches&&cameraChunk===id&&committedGround?.map===map&&committedGround.entries.has(id)&&renderRegion?.chunks.has(id));
  const pendingChunks=incomingGround?.map===map?Math.max(0,incomingGround.ids.length-incomingGround.cursor):0,nearPending=nearSurfaces.pending();
  const hs=horizonScheduler.stats();
  return {requestedChunk:id,cameraChunk,centerPublished,nearReady:centerPublished&&!nearPending&&pendingChunks===0,pendingChunks,nearPending:!!nearPending,residentChunks:committedGround?.map===map?committedGround.entries.size:0,regionOrigin:matches&&renderRegion?{...renderRegion.origin}:null,horizonPending:!!(horizon.pending()||hs.horizonWorkerBusy||hs.horizonWorkerReady),horizonReady:matches&&horizon.readyFor(map)};
 },
 foregroundTerrainWaiting:()=>foregroundInitialWaiting,
 hudBufferBytes:()=>sampleHudBuffers(profileMemory.profileResidentBufferBytes,profileHeapAt),worldReady:map=>initialReadyMap===map,forestStreamingReady:map=>initialReadyMap===map&&!naturalVegetation.pending()&&!horizon.pending()&&naturalVegetation.readyFor(map)&&(!renderRegion||!horizonRadius(map,last,camera)||horizon.readyFor(map))&&!horizonScheduler.stats().horizonWorkerBusy&&!horizonScheduler.stats().horizonWorkerReady,canPromoteNaturalSite:(map,x,y)=>last.map!==map||!renderRegion||renderRegion.cell(x,y),resetFeedback:()=>cameraShake.reset(),beginImpactEdit:(map,epoch)=>({journal:beginImpactJournal(map,epoch),occlusion:chunkOcclusion.beginRemoval(map,epoch)}),beginPlacementEdit:chunkOcclusion.beginRemoval,finishPlacementEdit:(map,epoch,token,added)=>{
  // Do not merge a placement into an unfinished impact publication.
  // The conservative full rebuild remains valid in that uncommon case.
  if(localReliefEdit||asyncRelief||pendingReliefUploads.length){localReliefEdit=null;return false}
  return chunkOcclusion.finishPlacement(map,epoch,token,added,sectors=>{localReliefEdit={map,from:token.epoch,to:epoch,sectors,placementOnly:true,addedObjects:added,changes:{voxels:[],objects:[],ground:0,groundColumns:[]},previousBlockRevision:token.blockRevision,previousBuildRevision:token.buildRevision,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0}})
 },beginRemovalEdit:(map,epoch)=>({journal:beginImpactJournal(map,epoch),occlusion:chunkOcclusion.beginRemoval(map,epoch)}),finishRemovalEdit:(map,epoch,token,changes)=>{
  // Independent proof for terrain, water and history; the manual mesh path
  // remains synchronous even when the previous impact worker is obsolete.
  const priorSemantic=impactSemanticEdit,priorLocal=localReliefEdit;
  const single=finishManualRemovalJournal(map,epoch,token?.journal,changes);
  const merged=priorSemantic&&single?mergeManualRemovalJournals(priorSemantic,single):null;
  const semantic=priorSemantic?merged:single;
  impactSemanticEdit=semantic;
  if(semantic){manualJournalAccepted++;if(merged)manualJournalMerged++;retainProjectileIndex(map,semantic);}else manualJournalRejected++;
  localReliefEdit=null;
  const occ=token?.occlusion;
  if(!occ||asyncRelief||pendingReliefUploads.length||priorLocal&&!merged)return false;
  return chunkOcclusion.finishRemoval(map,epoch,occ,changes,sectors=>{
   const chain=priorLocal&&merged&&priorLocal.manualRemoval&&priorLocal.from===merged.from&&priorLocal.to===occ.epoch;
   localReliefEdit=chain?{...merged,sectors:new Set([...priorLocal.sectors,...sectors])}:{map,from:occ.epoch,to:epoch,sectors,manualRemoval:true,changes,previousBlockRevision:occ.blockRevision,previousBuildRevision:occ.buildRevision,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0};
  })
 },hasVerifiedImpactEdit:(map,epoch)=>impactSemanticEdit?.map===map&&impactSemanticEdit.to===epoch,verifiedImpactEdit:(map,epoch)=>impactSemanticEdit?.map===map&&impactSemanticEdit.to===epoch?impactSemanticEdit:null,finishImpactEdit:(map,epoch,token,changes)=>{const previous=localReliefEdit;localReliefEdit=null;pendingReliefUploads=[];
 // Tree promotion adds and removes overlapping voxel keys in one transaction.
 // The removal-only proof cannot authorize that publication; rebuild safely.
 if(changes.naturalTreePromotions){impactSemanticEdit=null;impactJournalRejected++;return false;}
 const semantic=finishImpactJournal(map,epoch,token?.journal,changes);impactSemanticEdit=semantic;if(semantic){impactJournalAccepted++;retainProjectileIndex(map,semantic);}else impactJournalRejected++;
 token=token?.occlusion;if(!token)return false;return chunkOcclusion.finishRemoval(map,epoch,token,changes,sectors=>{const chain=previous?.map===map&&previous.to===token.epoch&&previous.blockRevision===token.blockRevision&&previous.buildRevision===token.buildRevision;localReliefEdit={map,from:chain?previous.from:token.epoch,to:epoch,sectors:chain?new Set([...previous.sectors,...sectors]):sectors,changes:chain?{voxels:[...previous.changes.voxels,...changes.voxels],objects:[...previous.changes.objects,...changes.objects],ground:previous.changes.ground+changes.ground,groundColumns:[...previous.changes.groundColumns,...changes.groundColumns],addedVoxels:[...(previous.changes.addedVoxels||[]),...(changes.addedVoxels||[])],treesCut:Array.isArray(previous.changes.treesCut)&&Array.isArray(changes.treesCut)?[...previous.changes.treesCut,...changes.treesCut]:undefined}:changes,impactOnly:!!semantic,previousStructuralBuildRevision:chain?previous.previousStructuralBuildRevision:semantic?.previousStructuralBuildRevision,previousBlockRevision:chain?previous.previousBlockRevision:token.blockRevision,previousBuildRevision:chain?previous.previousBuildRevision:token.buildRevision,blockRevision:map.blockRevision||0,buildRevision:map.buildRevision||0}},!!semantic)},setProfilerEnabled:on=>gpuTimer.setEnabled(on),takeGpuSamples:()=>gpuTimer.take(),frameStats:()=>({triangles:gpu.info?.render?.triangles??0,calls:gpu.info?.render?.calls??0,phaseMs,...liquidCache.stats(),...riftVisual.stats()}),stats:()=>{const nearDetails=naturalVegetation.details(),nearStats=nearSurfaces.stats(),liquidNearStats=nearLiquidPublication.stats(),liquidFarStats=farLiquidPublication.stats();return {...portalRenderer.stats(),...riftVisual.stats(), ...(profiling?{profileFrame:frame,remoteShadowMarks,selfFxCount,vfxQuality:frameVfxQuality,vfxParticles:(fxFactory.stats().ambient?.particles||0)+(fxFactory.stats().bursts?.particles||0),vfxBatches:(fxFactory.stats().ambient?.uploads||0)+(fxFactory.stats().bursts?.uploads||0),profileGpuSupported:Number(gpuTimer.stats().gpuTimerStatus==='ready'),...gpuTimer.stats(),profileGeometries:gpu.info?.memory?.geometries,profileTextures:gpu.info?.memory?.textures,profilePrograms:gpu.info?.programs?.length,profileHeapBytes,...profileMemory,nearForestModelBytes:nearDetails.modelBytes,nearForestIdleModelBytes:nearDetails.idleModelBytes,nearForestModelEvictions:nearDetails.modelEvictions,nearForestInstanceBytes:nearDetails.instanceBytes,nearPackedVoxelSectors:nearDetails.packedVoxelSectors||0,nearPackedVoxelFaces:nearDetails.packedVoxelFaces||0,nearPackedVoxelBytes:nearDetails.packedVoxelBytes||0,nearPackedVoxelCollisionBytes:nearDetails.packedVoxelCollisionBytes||0,nearPackedInputExactReuses:nearDetails.packedInputExactReuses||0,nearPackedInputCandidateBuilds:nearDetails.packedInputCandidateBuilds||0,nearPackedInputCandidateHits:nearDetails.packedInputCandidateHits||0,nearPackedInputCandidateChunkBuilds:nearDetails.packedInputCandidateChunkBuilds||0,nearPackedInputCandidateChunkHits:nearDetails.packedInputCandidateChunkHits||0,nearPackedInputSliceMs:nearDetails.packedInputSliceMs||0,nearPackedVoxelWorkerMs:nearDetails.packedVoxelWorkerMs||0,nearPackedVoxelWorkerCancels:nearDetails.packedVoxelWorkerCancels||0,nearPackedVoxelStageSectors:nearDetails.packedVoxelStageSectors||0,nearPackedVoxelStagePending:nearDetails.packedVoxelStagePending||0,nearPackedVoxelStageMaxMs:nearDetails.packedVoxelStageMaxMs||0,nearPackedVoxelCommitMaxMs:nearDetails.packedVoxelCommitMaxMs||0,nearPackedVoxelSyncPacks:nearDetails.packedVoxelSyncPacks||0,nearPackedVoxelSyncPackMaxMs:nearDetails.packedVoxelSyncPackMaxMs||0,nearPackedVoxelBlueprintAdoptions:nearDetails.packedVoxelBlueprintAdoptions||0,nearPackedVoxelPlanCacheHits:nearVoxelPlans.stats().packedVoxelPlanCacheHits,nearPackedVoxelPlanCacheSectorHits:nearVoxelPlans.stats().packedVoxelPlanCacheSectorHits,nearPackedVoxelPlanCacheMisses:nearVoxelPlans.stats().packedVoxelPlanCacheMisses,nearPackedVoxelPlanCacheEvictions:nearVoxelPlans.stats().packedVoxelPlanCacheEvictions,nearPackedVoxelPlanCacheEntries:nearVoxelPlans.stats().packedVoxelPlanCacheEntries,nearPackedVoxelPlanCacheBytes:nearVoxelPlans.stats().packedVoxelPlanCacheBytes,nearVegetationMs,...reliefMetrics(),...terrainOcclusion.stats(),...voxelVisibility.stats(),...voxelFaces.stats(),...voxelGpuOcclusion.stats(),...thrownVisuals.poolStats()}:{}),triangles:gpu.info?.render?.triangles??0,calls:gpu.info?.render?.calls??0,shadowUpdates,...screenWaterPass.stats(),...localShadows.stats(),...surfacePreflight.stats(),pointIllumination:pointLights.filter(l=>l.visible&&!l.userData.idle).length,...spatialLights.stats(),pointShadows:pointLights.filter(l=>l.castShadow&&!l.userData.idle).length,...bufferSizer.stats(),...spriteResidency.stats(),...frameObjects.stats(),terrainBuilds,terrainReuses,terrainPreloads,groundJournalReuses,groundJournalBuilds,...groundIndexes.stats(),groundIndexPublishMs,groundDescriptorMs,groundWaterMaskMs,groundSurfacePlanMs,groundSurfaceCommitMs,...nearSurfacePlanner.stats(),streamPrepared,streamThrottled,streamFrameMs,streamImpactRetained,streamImpactDeferred,streamSurfaceSlices,streamSurfaceSliceMs,streamGroundIndexReuses,streamGroundIndexBuilds,streamGroundIndexMs,streamGroundIndexMaxMs,...chunkWorkers.stats(),streamPending:incomingGround?incomingGround.ids.length-incomingGround.cursor:0,reliefBuilds,reliefRestoreReuses,...sectorPlans.stats(),...reliefWorker.stats(),reliefWorkerFallbacks,reliefUploadSectors,reliefUploadPending:pendingReliefUploads.length,occlusionBuilds,impactJournalAccepted,impactJournalRejected,manualJournalAccepted,manualJournalRejected,manualJournalMerged,...chunkOcclusion.stats(),...waterOccupancyStats(),...horizonKeyStats(),liquidBuilds,...syncLiquidCache.stats(),...liquidCache.stats(),liquidAtomicSwaps:liquidNearStats.swaps+liquidFarStats.swaps,liquidAtomicCancels:liquidNearStats.cancels+liquidFarStats.cancels,liquidNearPending:Number(!!nearLiquidWork),liquidFarPending:Number(!!farLiquidWork),farLiquidMeshes:farLiquidGroup.children.length,farLiquidTriangles,liquidSources:reliefScope?.liquids?.sourceCount||0,liquidActiveSources:reliefScope?.liquids?.activeSources||0,liquidPassiveSources:reliefScope?.liquids?.passiveSources||0,liquidQueueVisits:reliefScope?.liquids?.queueVisits||0,...(profiling?liquidVolumeStats(reliefScope?.liquids):{}),phaseMs,parkedReliefBatches:[...reliefBatches.values()].filter(e=>e.mesh.parent!==reliefGroup).length,terrainChunks:terrainChunks.size,...Object.fromEntries(Object.entries(nearStats).map(([k,v])=>['near'+k[0].toUpperCase()+k.slice(1),v])),biomeVegetation:naturalVegetation.stats(),nearVegetationPlanSlices:nearDetails.planSlices,nearVegetationPlanCommits:nearDetails.planCommits,nearVegetationPlanFallbacks:nearDetails.planFallbacks,nearVegetationPlanResumes:nearDetails.planResumes||0,nearVegetationPlanResolveMs:nearDetails.planResolveMs||0,nearVegetationPlanPublishMs:nearDetails.planPublishMs||0,nearVegetationCandidateChunkBuilds:nearDetails.candidateChunkBuilds||0,nearVegetationCandidateChunkHits:nearDetails.candidateChunkHits||0,nearVegetationPlanDiscards:nearDetails.planDiscards,nearVegetationPlanPending:Number(nearDetails.planPending),nearVegetationPlanLastSliceMs:nearDetails.planFrameMs,nearVegetationInstanceWrites:nearDetails.instanceWrites,nearVegetationBatchReuses:nearDetails.batchReuses,forestModelsPrepared,forestModelsReused,forestModelsCold,earthMeshesPrepared,earthMeshesReused,earthMeshesParked,...preparedEarthMeshes.stats(),...blockEmitterStats(),...treeLODQueue.stats(),residentChunks:renderRegion?.chunks.size??0,groundPlanes,groundCells:terrain?.count||0,...horizon.stats(),...horizonScheduler.stats(),sunShadowRadius:farSun.castShadow?farSun.shadow.camera.right:sun.shadow.camera.right}},clipFlyMovement:(map,from,to)=>sweepCameraMotion(map,from,to,liquidCache.waterOnly(map)?null:liquidCache(map,W,'mj')),hasAnimation:()=>portalShadowPaced||performance.now()<portalWarmUntil||animations||shadowDirty||treeLODQueue.pending()||treeLODShadowPending||nearSurfaces.pending()||nearSurfaces.pendingDisposal()>0||naturalVegetation.pending()||horizon.pending()||horizonScheduler.stats().horizonWorkerReady||!!(incomingGround&&(incomingGround.cursor<incomingGround.ids.length||incomingGround.forestModels&&incomingGround.forestCursor<incomingGround.forestModels.length))||pendingReliefUploads.length>0||localShadows.size>0,view:()=>view,debug:()=>({scene,camera,environment,renderRegion,terrainChunks,groundBatch:groundBatch||[...nearSurfaces.entries().values()].flatMap(e=>e.value.meshes).find(m=>m.userData.groundChunk&&!m.userData.aerialPick),groundPickBatch,nearSurfaces:nearSurfaces.entries(),horizon:horizon.group,sun,farSun,occlusion,assetLibrary,cache,groundMarkers,fxCache,effectsLayer,thrownVisuals,shakeMagnitude:lastShakeMagnitude,vfxQuality:frameVfxQuality,vfxStats:fxFactory.stats(),selfFxCount,remoteShadowMarks,reliefGroup,farLiquids:farLiquidGroup,overlays,ghost,gpu,terrain,sightTexture,cutUniforms,pointLights,surfaces,liquidCount}),dispose(){portalRenderer.dispose();selfFxPainter.clear();discardPreparedForestModels();cameraShake.clear();gpuTimer.dispose();voxelGpuOcclusion.dispose();voxelFaces.dispose();voxelVisibility.dispose();surfacePreflight.dispose();nearSurfacePlanner.clear();committedGround=null;nearSurfaces.dispose();naturalVegetation.dispose();horizonScheduler.dispose();chunkWorkers.dispose();horizon.dispose();clearFarLiquidMeshes();scene.remove(farLiquidGroup);horizonWallMaterial.dispose();smoothHorizonMaterial.dispose();screenWaterPass.dispose();naturalWaterMaterial.userData.oceanNormalTexture?.dispose();naturalWaterMaterial.dispose();if(naturalWaterBatch){terrainGroup.remove(naturalWaterBatch);naturalWaterBatch.geometry.dispose();naturalWaterBatch.dispose?.();}farSun.shadow.dispose();sun.shadow.dispose();spatialLights.dispose();emitterShadows.dispose();voxelLeafShadows.dispose();reliefWorker.dispose();liquidCache.dispose();chunkOcclusion.reset();cancelGroundWarm();spriteResidency.dispose();environment.dispose();assetLibrary.dispose();groundMarkers.dispose();proxyGeometry.dispose();contactTexture.dispose();clearRelief();liquidPickMaterial.dispose();for(const m of liquidMaterials.values())m.dispose();blockGeo.dispose();for(const g of faceGeometries.values())g.dispose();for(const g of earthWallGeometries.values())g.dispose();for(let m of blockMaterials.values())for(let material of new Set([...m.mats,...m.fadeMats,m.wall,m.fadeWall].filter(Boolean)))material.dispose();surfaces.dispose();for(let entry of fxCache.values()){entry.fx.dispose()}disposePortalVfx();thrownVisuals.dispose();riftVisual.dispose();syncArrivalShield(null,false);fxFactory.dispose();for(let {root}of cache.values())disposeModel(root);if(ghost)disposeModel(ghost);for(let entry of ghostExtras.values())disposeModel(entry.root);clearOverlays();clearSightOutline();farFog.dispose();sightTexture?.dispose();floorGeo.dispose();terrainGeo.dispose();floorMaterial.dispose();for(let t of tokenTextures.values())t.dispose();for(let t of textures.values())t.dispose();for(const mesh of [groundBatch,groundPickBatch])if(mesh){mesh.geometry.dispose();mesh.dispose()}terrainChunks.clear();if(!managedGpu)gpu.dispose();overlayCanvas.remove?.()}};
}

function sceneRevision(m){return [m.blockRevision||0,m.buildRevision||0,m.forestRevision||0,m.editLevel||0,m.width,m.height].join(':');}

// The active renderer facade owns the WebGL context. A second scene core
// can prepare the other side without another canvas/context, then become
// the active core at the exact crossing. The previous core is retained
// briefly for the return path; all editing APIs follow the active core.
export function renderer(canvas,options={}){
 // One exact derived-data cache per renderer, shared only by its scene cores.
 // No persistent data or cross-client cache. Keep explicit OFF for A/B.
 const nexusMode=resolveNexusMode({override:options.nexus,stressMode:globalThis.brumesWorldStorage?.kind==='stress'?globalThis.brumesStress?.nexus:undefined,search:globalThis.location?.search||''});
 const trinityMode=resolveTrinityMode(globalThis.location?.search||'');
 const flow=nexusMode==='on'&&trinityMode==='on'&&resolveFlowMode(globalThis.location?.search||'')==='on';
 const nexusBuild=nexusMode==='off'?'off':trinityMode==='on'?(flow?'trinity-flow-02':'trinity-01'):'nexus-04-budget';
 const chunkWorkMetrics=createChunkWorkMetrics();
 const nexusChunkCache=nexusMode==='on'?createNexusChunkCache({selective:trinityMode==='on'}):null;
 const nexusFrameBudget=nexusChunkCache?createNexusFrameBudget({strictEstimate:flow}):null;
 const groundIndexes=createGroundEditIndexCache(),nearVoxelPlans=createNearVoxelPlanCache(),primary=sceneRenderer(canvas,{...options,nexusChunkCache,chunkWorkMetrics,flow,groundIndexes,nearVoxelPlans,managedGpu:true});
 if(primary.error)return primary;
 if(canvas.dataset)canvas.dataset.nexus=nexusMode;
 const gpu=primary.debug().gpu,lightCache=new WeakMap(),gpuWarmup=createPortalGpuWarmup(gpu,{maxCompile:1,maxUpload:4,maxBytes:1024*1024,onError:(error,map)=>console.warn('[Brume] Préparation GPU du portail impossible : '+map.id,error)});
 const pool=createPortalScenePool(primary,{
  warmGpu:gpuWarmup.step,frameBudget:nexusFrameBudget,
  onError:(error,map)=>console.warn('[Brume] Préchargement du portail impossible : '+(map.name||map.id),error),
  make:()=>sceneRenderer(canvas,{...options,nexusChunkCache,chunkWorkMetrics,flow,groundIndexes,nearVoxelPlans,sharedGpu:gpu,managedGpu:true,detached:true,chunkWorkerCount:1,foregroundChunkWorkerCount:options.chunkWorkerCount??recommendedChunkWorkers()}),
  prepare(core,{map,eye,region,horizon,epoch,opts,observation=null,sphereRadius=0}){
   const prepareStart=performance.now();
   const level=observation?.level??map.editLevel??0,key=JSON.stringify([sceneRevision(map),map.lighting,map.blockLighting,level]),old=lightCache.get(map);
   const lights=old?.key===key?old.lights:W.buildLights(map,level);if(old?.key!==key)lightCache.set(map,{key,lights});
   const lightBuildMs=performance.now()-prepareStart;
   const shadow=gpu.shadowMap,state={enabled:shadow.enabled,needsUpdate:shadow.needsUpdate,autoUpdate:shadow.autoUpdate,infoAuto:gpu.info?.autoReset};
   const renderStart=performance.now();let renderMs=0;
   try{
    // Configure the destination lights for its eventual foreground, but
    // never schedule or render its shadow maps in the preview prepare.
    shadow.enabled=false;shadow.needsUpdate=false;
    core.render({map,mode:'mj',images:opts.images,lights,vision:new Set(),explored:new Set(),localVideo:opts.localVideo,terrainEpoch:epoch,visionEpoch:epoch,
     blockSlice:W.maxBlockHeight(map),building:opts.mode==='mj'&&opts.building,staticForestIndex:true,showGrid:opts.mode==='mj'&&opts.showGrid,portalPublicView:opts.mode!=='mj',portalPreview:true,portalSphereCapture:sphereRadius>0,portalObservation:observation,selection:observation?.actorId,cutaway:!!observation?.cutaway,portalCamera:eye,portalRegion:region,portalHorizon:horizon,onAssetReady:opts.onAssetReady});
    renderMs=performance.now()-renderStart;
   }finally{shadow.enabled=state.enabled;shadow.needsUpdate=state.needsUpdate;shadow.autoUpdate=state.autoUpdate;if(gpu.info)gpu.info.autoReset=state.infoAuto;}
   return {setupMs:renderStart-prepareStart,lightBuildMs,renderMs};
  }
 });
 let disposed=false;
 const api={
  nexusMode,nexusBuild,
  render(opts){if(disposed)return;nexusFrameBudget?.beginFrame(opts.localVideo?.portalTargetFps);gpuWarmup.beginFrame();pool.begin(opts);return pool.active.render({...opts,preparePortalDestination:pool.request});},
  canPromotePortalDestination:(map,position,epoch)=>pool.canPromote(map,position,epoch),
  portalDestinationWarming:map=>pool.warming(map),
  // Cold organic arrivals publish committed near terrain before optional distant detail.
  portalWorldReady:map=>portalArrivalReady(pool.active.portalSnapshot(),map),
  promotePortalDestination:(map,position,epoch)=>pool.promote(map,position,epoch),
  stats:()=>({...pool.active.stats(),...pool.stats(),...gpuWarmup.stats(),...nexusChunkCache?.stats(),...nexusFrameBudget?.stats(),...chunkWorkMetrics.stats()}),
  frameStats:()=>({...pool.active.frameStats(),...pool.stats(),...gpuWarmup.stats(),...nexusChunkCache?.stats(),...nexusFrameBudget?.stats(),...chunkWorkMetrics.stats()}),
  dispose(){if(disposed)return;disposed=true;gpuWarmup.dispose();pool.dispose();nexusChunkCache?.clear();nexusFrameBudget?.clear();groundIndexes.clear();nearVoxelPlans.clear();gpu.dispose();}
 };
 return new Proxy(primary,{get(_target,key){return Object.hasOwn(api,key)?api[key]:pool.active[key];}});
}

// Stop editor bootstrap before it can schedule work or touch a failed renderer.
export function requireWebGLScene(scene){
 if(scene.error){
  const error=new Error('WebGL 2 indisponible : la scène 3D n’a pas pu être initialisée.',{cause:scene.error});
  error.code='BRUME_WEBGL_INIT_FAILED';
  throw error;
 }
 return scene;
}
