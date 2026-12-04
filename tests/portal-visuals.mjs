import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {configureNewPortal,PORTAL_SHAPES,insidePortal} from '../dist/portals.mjs';
import {portalShapeRadius,portalShapeIndex,portalHalfWidth,portalHalfHeight} from '../dist/portal-shapes.mjs';
import {createPortalModel,createPortalRenderer,portalFragment,portalViewMatrix,clipPortalProjection,portalScreenRect,cropPortalProjection,portalApproach,portalRegionCoversExit,sampleObservationPose,observationPlane} from '../dist/portal-visuals.mjs';
const map=W.newMap('m','Map',32,32);W.prepareBlocks(map);
const o=configureNewPortal(W.newObject('portal',8,8,'p'));o.target=map.id;o.spawnX=18;o.spawnY=18;map.objects.push(o);
for(const shape of PORTAL_SHAPES){
 o.portalConfig.shape=shape;const model=createPortalModel(o),surface=model.userData.portalSurface;
 assert(surface.material.uniforms.shape.value>=0);assert(surface.geometry.attributes.position.array.every(Number.isFinite));
 assert.deepEqual(model.children,[surface]);
 assert.equal(surface.material.uniforms.shape.value,portalShapeIndex(shape));
 model.updateMatrixWorld(true);const raycaster=new T.Raycaster();
 for(const x of [-1.04,-.85,-.35,0,.35,.85,1.04])for(const y of [-.93,-.5,0,.5,.93]){
  const local=new T.Vector3(x*portalHalfWidth(o.w),y*portalHalfHeight(o.height),0),point=surface.localToWorld(local.clone()),normal=new T.Vector3(0,0,1).transformDirection(surface.matrixWorld);
  raycaster.set(point.clone().addScaledVector(normal,2),normal.clone().negate());
  if(Math.abs(portalShapeRadius(shape,x,y)-1)>.0001)assert.equal(raycaster.intersectObject(surface).length>0,insidePortal(shape,x,y),shape+' '+x+','+y);
 }
 raycaster.portalEditPick=true;const point=surface.localToWorld(new T.Vector3(.98*portalHalfWidth(o.w),.98*portalHalfHeight(o.height),0)),normal=new T.Vector3(0,0,1).transformDirection(surface.matrixWorld);raycaster.set(point.clone().addScaledVector(normal,2),normal.clone().negate());assert(raycaster.intersectObject(surface).length>0,'editor envelope '+shape);raycaster.portalEditPick=false;assert.equal(raycaster.intersectObject(surface).length>0,insidePortal(shape,.98,.98));
 model.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
}
o.portalConfig.shape='circle';
const world=new T.Scene(),root=createPortalModel(o);root.position.set(9.2,0,8.12);root.userData.object=o;root.userData.alpha=1;world.add(root);
const camera=new T.PerspectiveCamera(60,4/3,.1,100);camera.position.set(9.2,1.5,13);camera.lookAt(9.2,1.5,8.12);camera.updateMatrixWorld(true);
const src=new T.Matrix4().makeTranslation(0,0,0),dst=new T.Matrix4().makeTranslation(10,0,20),c=new T.Matrix4().makeTranslation(0,0,5);
const out=new T.Vector3().setFromMatrixPosition(portalViewMatrix(src,dst,c));
assert(Math.abs(out.x-10)<1e-8&&Math.abs(out.z-15)<1e-8);
const clipped=camera.clone();clipped.updateMatrixWorld(true);assert(clipPortalProjection(clipped,new T.Matrix4().makeTranslation(9.2,1.5,8.12)));assert(clipped.projectionMatrix.elements.every(Number.isFinite));
const cache=new Map([[o.id,{root}]]);let now=0,current=null,renders=0,fail=false;
const gpu={isWebGLRenderer:true,autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},info:{autoReset:true},getDrawingBufferSize(v){v.set(800,600);},getRenderTarget(){return current;},setRenderTarget(v){current=v;},render(s,cam){renders++;assert(!root.visible,'recursion excluded');assert(cam!==camera);if(fail)throw Error('preview unavailable');}};
const render=createPortalRenderer({clock:()=>now}),opts={map,mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:false}};
const surface=root.userData.portalSurface;
assert(render.prepare(gpu,world,camera,opts,cache,null,W));assert.equal(renders,1);assert.equal(surface.material.uniforms.hasView.value,1);assert.equal(surface.material.uniforms.loading.value,0);assert(root.visible&&gpu.shadowMap.autoUpdate&&gpu.shadowMap.needsUpdate&&gpu.info.autoReset&&!gpu.autoClear);assert.equal(current,null);
now=10;camera.position.x+=.1;camera.updateMatrixWorld(true);
const before=surface.material.uniforms.captureViewProjection.value.elements.slice();
const indexedCache={get:id=>cache.get(id),values(){throw Error('indexed portal preparation must not scan the full cache')}};
render.prepare(gpu,world,camera,opts,indexedCache,null,W,{portalEntries:[cache.get(o.id)]});assert.equal(render.stats().portalRootVisits,1);assert.equal(renders,2);assert.notDeepEqual(surface.material.uniforms.captureViewProjection.value.elements,before,'every moving frame uses its own projection');
now=60;fail=true;render.prepare(gpu,world,camera,opts,cache,null,W);assert.equal(surface.material.uniforms.hasView.value,0);assert.equal(surface.material.uniforms.loading.value,1,'failed capture returns to pending mist');assert.equal(render.stats().portalViewFailures,1);assert(root.visible);assert.equal(current,null);
now=1100;fail=false;render.prepare(gpu,world,camera,{...opts,mode:'selected'},cache,null,W);assert.equal(surface.material.uniforms.hasView.value,0);assert.equal(surface.material.uniforms.loading.value,0,'no loading indicator without a grant');assert.equal(renders,3,'guest cannot draw destination preview');
render.prepare(gpu,world,camera,{...opts,localVideo:{portalQuality:'minimal',portalAdaptive:false}},cache,null,W);assert.equal(renders,3);
render.dispose();root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: four 3D portal contours, transformed camera, oblique clipping, bounded render, state restoration, failure fallback and guest protection.');

// Both visible openings get a current-frame crop with independent targets.
const pairMap=W.newMap('pair','Pair',32,32);W.prepareBlocks(pairMap);
const a=configureNewPortal(W.newObject('portal',8,8,'a')),b=configureNewPortal(W.newObject('portal',12,8,'b'));
a.target=b.target=pairMap.id;a.targetPortal=b.id;b.targetPortal=a.id;pairMap.objects.push(a,b);
const pairScene=new T.Scene(),pairCache=new Map();
for(const p of [a,b]){const m=createPortalModel(p),c=W.center(p);m.position.set(c.x,W.elevation(p,pairMap),c.y);m.userData.object=p;m.userData.alpha=1;pairScene.add(m);pairCache.set(p.id,{root:m});}
const pairCamera=new T.PerspectiveCamera(60,4/3,.1,100);pairCamera.position.set(11.2,1.5,16);pairCamera.lookAt(11.2,1.5,8.12);pairCamera.updateMatrixWorld(true);
let pairTime=0,pairDraws=0,target=null;
const pairGpu={isWebGLRenderer:true,autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},info:{autoReset:true},getDrawingBufferSize(v){v.set(800,600);},getRenderTarget(){return target;},setRenderTarget(v){target=v;},render(s,cam){pairDraws++;assert(cam!==pairCamera);for(const {root}of pairCache.values())assert(!root.visible);}};
const pairRender=createPortalRenderer({clock:()=>pairTime}),pairOpts={map:pairMap,mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:false}};
const u=id=>pairCache.get(id).root.userData.portalSurface.material.uniforms;
pairRender.prepare(pairGpu,pairScene,pairCamera,pairOpts,pairCache,null,W);
assert.equal(pairDraws,2);assert.equal(pairRender.stats().portalViewsReady,2);
assert.equal(u('a').hasView.value,1);assert.equal(u('b').hasView.value,1);assert.notEqual(u('a').destination.value,u('b').destination.value);
const stable=u('a').captureViewProjection.value.elements.slice();
const crop=u('a').captureRect.value;assert(crop.z<1&&crop.w<1);
pairCamera.position.x+=.1;pairCamera.updateMatrixWorld(true);pairTime=10;
pairRender.prepare(pairGpu,pairScene,pairCamera,pairOpts,pairCache,null,W);
assert.equal(pairDraws,4);assert.notDeepEqual(u('a').captureViewProjection.value.elements,stable);
assert.equal(pairRender.stats().portalFrameRenders,2);assert(pairRender.stats().portalViewPixels<2*640*480);
pairTime=20;pairRender.prepare(pairGpu,pairScene,pairCamera,pairOpts,pairCache,null,W,{priority:true});
assert.equal(pairDraws,6);assert.equal(pairRender.stats().portalViewsReady,2,'impacts do not freeze an opening');
const center=W.center(a);
pairCamera.position.set(center.x,1.5,center.y+.02);pairCamera.lookAt(center.x,1.5,center.y);pairCamera.updateMatrixWorld(true);
const nearSurface=pairCache.get(a.id).root.userData.portalSurface;nearSurface.updateWorldMatrix(true,false);
const rect=portalScreenRect(nearSurface,pairCamera);assert(rect&&rect.w>.99&&rect.h>.99,'aperture survives the ordinary near plane');
pairTime=30;pairRender.prepare(pairGpu,pairScene,pairCamera,pairOpts,pairCache,null,W);
assert.equal(u('a').hasView.value,1);assert.equal(u('a').proximity.value,1);
assert.equal(portalApproach({x:0,y:0,z:.02},2.4,3,'circle'),1);
assert.equal(portalApproach({x:0,y:0,z:2},2.4,3,'circle'),0);
assert.equal(portalApproach({x:3,y:0,z:.02},2.4,3,'circle'),0);
const beforeManual=pairDraws;
pairRender.prepare(pairGpu,pairScene,pairCamera,{...pairOpts,localVideo:{portalQuality:'minimal',portalAdaptive:false}},pairCache,null,W);
assert.equal(pairDraws,beforeManual);assert.equal(pairRender.stats().portalViewsReady,0);assert.equal(u('a').hasView.value,0);assert.equal(u('b').hasView.value,0);assert.equal(u('a').loading.value,0);assert.equal(u('b').loading.value,0);
// The cropped projection must sample exactly the same ray as the original.
const projectionCamera=new T.PerspectiveCamera(60,4/3,.1,100);projectionCamera.updateMatrixWorld(true);
const point=new T.Vector3(.2,.3,-4),ndc=point.clone().project(projectionCamera),region={x:.25,y:.2,w:.5,h:.6};
cropPortalProjection(projectionCamera,region);const projected=point.clone().project(projectionCamera);
assert(Math.abs(projected.x-(((ndc.x*.5+.5-region.x)/region.w)*2-1))<1e-8);
assert(Math.abs(projected.y-(((ndc.y*.5+.5-region.y)/region.h)*2-1))<1e-8);
// Sustained CPU overload lowers the effective tier without disabling the
// primary aperture, including the adaptive minimal floor.
pairCamera.position.set(11.2,1.5,16);pairCamera.lookAt(11.2,1.5,8.12);pairCamera.updateMatrixWorld(true);
const autoOpts={...pairOpts,localVideo:{portalQuality:'high',portalAdaptive:true,portalTargetFps:50}};
for(let i=0;i<80;i++){pairTime+=50;pairRender.prepare(pairGpu,pairScene,pairCamera,autoOpts,pairCache,null,W,{previousCpu:45});}
assert.equal(pairRender.stats().portalQuality,'minimal');assert.equal(pairRender.stats().portalViewsReady,2);assert.equal(pairRender.stats().portalCachedViews,1);assert.equal(pairRender.stats().portalFrameRenders,1);assert(pairRender.stats().portalViewPixels<=128*128);
// One expensive first aperture must stop additional automatic captures.
let budgetTime=0,budgetDraws=0;
const budgetGpu={...pairGpu,render(){budgetDraws++;budgetTime+=8;}};
const budgetRender=createPortalRenderer({clock:()=>budgetTime});
budgetRender.prepare(budgetGpu,pairScene,pairCamera,{...pairOpts,localVideo:{portalQuality:'ultra',portalAdaptive:true,portalTargetFps:60}},pairCache,null,W);
assert.equal(budgetDraws,1);assert.equal(budgetRender.stats().portalBudgetStops,1);
assert.equal(budgetRender.stats().portalViewsReady,1);
const firstId=['a','b'].find(id=>u(id).hasView.value===1),secondId=firstId==='a'?'b':'a',firstTexture=u(firstId).destination.value;
assert.equal(u(firstId).loading.value,0);assert.equal(u(secondId).loading.value,1,'a deferred first capture shows pending mist');
budgetTime+=16;budgetRender.prepare(budgetGpu,pairScene,pairCamera,{...pairOpts,localVideo:{portalQuality:'ultra',portalAdaptive:true,portalTargetFps:60}},pairCache,null,W);
assert.equal(budgetRender.stats().portalViewsReady,2);assert.equal(budgetRender.stats().portalCachedViews,1);assert.equal(u(firstId).destination.value,firstTexture);assert.equal(u(firstId).captureCached.value,1);assert.equal(u(firstId).loading.value,0,'a valid cached view must not look pending');assert.equal(u(secondId).loading.value,0);assert(!budgetRender.interactionWindow(firstId).ready,'cached image cannot authorize edits');assert(budgetRender.interactionWindow(secondId).ready);
const saved=u(firstId).captureViewProjection.value.elements.slice();pairCamera.position.x+=.1;pairCamera.updateMatrixWorld(true);
budgetTime+=16;budgetRender.prepare(budgetGpu,pairScene,pairCamera,{...pairOpts,localVideo:{portalQuality:'ultra',portalAdaptive:true,portalTargetFps:60}},pairCache,null,W);assert.equal(budgetRender.stats().portalViewsReady,2,'a single deferred frame must not erase the second established opening');assert.notDeepEqual(u(firstId).captureViewProjection.value.elements,saved,'main opening gets a current projection while moving');assert.equal(u(secondId).hasView.value,1);assert.equal(u(secondId).captureCached.value,1);assert.equal(u(secondId).loading.value,0);assert(!budgetRender.interactionWindow(secondId).ready);
b.portalConfig.liveView=false;budgetRender.prepare(budgetGpu,pairScene,pairCamera,{...pairOpts,localVideo:{portalQuality:'ultra',portalAdaptive:true}},pairCache,null,W);assert.equal(u('b').hasView.value,0);assert.equal(u('b').destination.value,null);assert.equal(u('b').loading.value,0);b.portalConfig.liveView=true;
budgetRender.dispose();
pairRender.dispose();for(const {root}of pairCache.values())root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: current-frame cropped views, distinct targets, near-plane passage, continuous projection, impact priority, manual minimal.');

// A remote world is prepared and rendered as real resident geometry on
// the same renderer. No primary scene nodes are moved into that context.
const ma=W.newMap('portal-source','Source',32,32),mb=W.newMap('portal-other','Other',32,32);W.prepareBlocks(ma);W.prepareBlocks(mb);
const pa=configureNewPortal(W.newObject('portal',8,8,'pa')),pb=configureNewPortal(W.newObject('portal',12,12,'pb'));pa.target=mb.id;pa.targetPortal=pb.id;ma.objects.push(pa);mb.objects.push(pb);
const sa=new T.Scene(),sb=new T.Scene(),ra=createPortalModel(pa),rb=createPortalModel(pb);
for(const [m,o,root,s]of [[ma,pa,ra,sa],[mb,pb,rb,sb]]){const p=W.center(o);root.position.set(p.x,W.elevation(o,m),p.y);root.userData.object=o;root.userData.alpha=1;s.add(root);}
const ca=new T.PerspectiveCamera(60,4/3,.05,100);const cp=W.center(pa);ca.position.set(cp.x,1.5,cp.y+6);ca.lookAt(cp.x,1.5,cp.y);ca.updateMatrixWorld(true);
let remoteTarget=null,remoteDraws=0,prepares=0,expectShadows=false,remoteTime=0;
const remoteGpu={isWebGLRenderer:true,autoClear:false,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},info:{autoReset:true},getDrawingBufferSize(v){v.set(800,600);},getRenderTarget(){return remoteTarget;},setRenderTarget(v){remoteTarget=v;},render(s,cam){assert.equal(s,sb);assert(ra.visible&&!rb.visible);assert.equal(this.shadowMap.enabled,expectShadows);assert(cam!==ca);remoteDraws++;}};
const remoteCache=new Map([[pa.id,{root:ra}]]),remoteRenderer=createPortalRenderer({clock:()=>remoteTime}),remoteOpts={map:ma,portalWorldMaps:[ma,mb],mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:false}};
const prepareDestination=({map,eye,exit})=>{assert.equal(map,mb);assert(eye.isPerspectiveCamera);assert.equal(exit.x,W.center(pb).x);prepares++;return {map:mb,scene:sb,cache:{get:id=>id===pb.id?{root:rb}:undefined,values(){throw Error('indexed destination must not scan the full cache')}},portalEntries:[{root:rb}],region:{cell:()=>true},ready:true,exclude:[]};};
const remoteUniforms=ra.userData.portalSurface.material.uniforms;
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:()=>({map:mb,ready:false})});
assert.equal(remoteDraws,0);assert.equal(remoteUniforms.hasView.value,0);assert.equal(remoteUniforms.loading.value,1,'cold destination shows pending mist');
// Capture and foreground readiness are separate. A real complete
// capture can appear before the final foreground variants warm up.
const earlyRenderer=createPortalRenderer({clock:()=>remoteTime});let earlyDraws=0;
const earlyGpu={...remoteGpu,render(scene){assert.equal(scene,sb);earlyDraws++;}};
earlyRenderer.prepare(earlyGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:()=>({map:mb,scene:sb,cache:new Map(),ready:true,handoffReady:false,region:{cell:()=>true}})});
assert.equal(earlyDraws,1);assert.equal(remoteUniforms.hasView.value,1);assert.equal(remoteUniforms.viewBlend.value,0);assert(!earlyRenderer.interactionWindow(pa.id).ready);earlyRenderer.dispose();
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination});assert.equal(remoteDraws,1);assert.equal(remoteUniforms.loading.value,1,'mist starts fading only when a real capture is published');assert.equal(prepares,1);assert(ra.userData.portalSurface.material.uniforms.hasView.value===1);assert.equal(ra.userData.portalSurface.material.uniforms.viewBlend.value,0,'first live capture fades in');assert(rb.visible&&remoteGpu.shadowMap.enabled&&remoteGpu.shadowMap.autoUpdate&&remoteGpu.shadowMap.needsUpdate);
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,localVideo:{portalQuality:'minimal',portalAdaptive:false}},remoteCache,null,W,{prepareDestination});assert.equal(remoteDraws,1);assert.equal(prepares,2,'preload remains enabled for seamless movement in manual minimal');assert.equal(remoteUniforms.loading.value,0);
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,mode:'selected'},remoteCache,null,W,{prepareDestination});assert.equal(prepares,2,'no guest access to remote geometry');
// A previously drawn foreground keeps its own baked shadow variant;
 // shadow updates still remain disabled in a portal render.
expectShadows=true;
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:args=>({...prepareDestination(args),retained:true,shadowsEnabled:true})});
assert.equal(remoteDraws,2);assert(remoteGpu.shadowMap.enabled&&remoteGpu.shadowMap.autoUpdate&&remoteGpu.shadowMap.needsUpdate);
remoteTime=90;
const retainedDestination=args=>({...prepareDestination(args),retained:true,shadowsEnabled:true});
const incompleteDestination=args=>({...prepareDestination(args),ready:false});
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:retainedDestination});
assert.equal(remoteDraws,3);assert.equal(remoteUniforms.loading.value,.5,'only a new valid capture advances the initial fade');
remoteTime=120;
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:incompleteDestination});
assert.equal(remoteDraws,3,'never publish an incomplete remote scene');assert.equal(remoteUniforms.hasView.value,1,'stationary camera can retain the valid capture');assert.equal(remoteUniforms.captureCached.value,1);assert.equal(remoteRenderer.interactionWindow(pa.id).ready,false);
assert.equal(remoteUniforms.loading.value,.5,'cached frame cannot advance the fade');
const startX=ca.position.x;ca.position.x+=.1;ca.updateMatrixWorld(true);
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:incompleteDestination});
assert.equal(remoteUniforms.hasView.value,0,'moving camera cannot reveal a cached initial projection');assert.equal(remoteUniforms.loading.value,1);assert.equal(remoteUniforms.destination.value,null);
ca.position.x=startX;ca.updateMatrixWorld(true);
remoteTime=180;remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:retainedDestination});
assert.equal(remoteUniforms.loading.value,0,'a fresh capture completes the fade');assert.equal(remoteDraws,4);
remoteTime=190;
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,portalCrossingId:pa.id},remoteCache,null,W,{prepareDestination:incompleteDestination});
assert.equal(remoteUniforms.hasView.value,0,'never show the old image while waiting at the crossing');assert.equal(remoteUniforms.loading.value,1);assert.equal(remoteUniforms.destination.value,null);
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,portalCrossingId:pa.id},remoteCache,null,W,{prepareDestination:retainedDestination});
assert.equal(remoteDraws,5);assert.equal(remoteUniforms.hasView.value,0,'do not flash a fresh image just before the waiting crossing completes');
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:incompleteDestination});
assert.equal(remoteUniforms.hasView.value,1,'cancelling the crossing restores the established view');assert.equal(remoteUniforms.loading.value,0);
// Looking away never allocates or resets an authorized recent view.
let turnTime=0,turnDraws=0,turnReady=true,turnRequests=0;
const turnRenderer=createPortalRenderer({clock:()=>turnTime});
const turnGpu={...remoteGpu,render(s){assert.equal(s,sb);turnDraws++;}};
const turnRequest=()=>{turnRequests++;return {...retainedDestination({map:mb,eye:ca,exit:{x:W.center(pb).x}}),ready:turnReady};};
const turn=()=>turnRenderer.prepare(turnGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:turnRequest});
turn();turnTime=200;turn();const heldTexture=remoteUniforms.destination.value;
assert(heldTexture);assert.equal(remoteUniforms.viewBlend.value,1);assert.equal(turnDraws,2);
ca.lookAt(cp.x,1.5,cp.y+12);ca.updateMatrixWorld(true);turnTime=4000;turn();
assert.equal(turnRenderer.stats().portalVisible,0);assert.equal(turnRenderer.stats().portalResidentViewTargets,1);assert.equal(turnDraws,2,'no offscreen portal draw');assert.equal(turnRequests,3,'near destination stays prepared while turned away');
ca.lookAt(cp.x,1.5,cp.y);ca.updateMatrixWorld(true);turnReady=false;turnTime=4016;turn();
assert.equal(remoteUniforms.destination.value,heldTexture,'same eye immediately reuses its authorized capture');assert.equal(remoteUniforms.viewBlend.value,1,'turning does not restart the fade');assert.equal(remoteUniforms.captureCached.value,1);
ca.position.z-=.1;ca.updateMatrixWorld(true);turnTime=4032;turn();
assert.equal(remoteUniforms.hasView.value,1,'one deferred moving frame must not erase a fully revealed view');assert.equal(remoteUniforms.loading.value,0);assert.equal(remoteUniforms.captureCached.value,1);
turnTime=4232;turn();assert(remoteUniforms.viewBlend.value>0&&remoteUniforms.viewBlend.value<1,'prolonged gap fades rather than blinking');
turnTime=4332;turn();assert.equal(remoteUniforms.hasView.value,0,'a stale photograph cannot be held indefinitely');assert.equal(remoteUniforms.loading.value,1);
turnReady=true;turnTime=4348;turn();
assert.equal(remoteUniforms.destination.value,heldTexture);assert.equal(remoteUniforms.viewBlend.value,1,'fresh parallax resumes without another load animation');assert.equal(turnDraws,3);
// The destination has been fully validated earlier; a periodic
// maintenance slice cannot stop fresh captures or permit interaction.
turnReady=false;
const maintained=()=>turnRenderer.prepare(turnGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:()=>({...turnRequest(),captureAvailable:true,handoffReady:false})});
for(let i=0;i<20;i++){ca.position.x+=.025;ca.updateMatrixWorld(true);turnTime+=16;maintained();assert.equal(remoteUniforms.hasView.value,1);assert.equal(remoteUniforms.captureCached.value,0);assert.equal(remoteUniforms.loading.value,0);assert(!turnRenderer.interactionWindow(pa.id).ready);}
assert.equal(turnDraws,23,'real 3D capture on every moving frame during background maintenance');
ca.position.x-=.5;ca.position.z+=.1;ca.updateMatrixWorld(true);turnRenderer.dispose();
// A teleport-only portal does not allocate a destination or show a pending window.
pa.portalConfig.liveView=false;let teleportRequests=0;
const teleportRenderer=createPortalRenderer();teleportRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:()=>{teleportRequests++;return null;}});
assert.equal(teleportRequests,0);assert.equal(remoteUniforms.hasView.value,0);assert.equal(remoteUniforms.loading.value,0);teleportRenderer.dispose();pa.portalConfig.liveView=true;
assert(!portalRegionCoversExit({cell:(x,z)=>x>=100&&x<132&&z>=100&&z<132},{width:4096,height:4096},130,115));
assert(portalRegionCoversExit({cell:(x,z)=>x>=80&&x<160&&z>=80&&z<160},{width:4096,height:4096},120,120));
// A guest grant deliberately carries a separate filtered map, even if the
// source portal does not expose its remote link in the public map payload.
const filtered=W.newMap('filtered','Vue du portail',32,32),frame={x:W.center(pb).x,y:1.5,z:W.center(pb).y,heading:pb.facing||0,pitch:0};
const grant=new Map([[pa.id,{map:filtered,frame}]]),playerOpts={...remoteOpts,mode:'selected',portalViews:grant};
expectShadows=false;delete pa.target;
let playerPrepares=0;
const preparePlayer=({map,eye})=>{playerPrepares++;assert.equal(map,filtered);assert(eye.far<=64);return {map:filtered,scene:sb,cache:new Map([[pb.id,{root:rb}]]),region:{cell:()=>true},ready:true,exclude:[]};};
remoteRenderer.prepare(remoteGpu,sa,ca,playerOpts,remoteCache,null,W,{prepareDestination:preparePlayer});
assert.equal(playerPrepares,1);assert.equal(remoteDraws,6);assert.equal(ra.userData.portalSurface.material.uniforms.hasView.value,1);
grant.clear();remoteRenderer.prepare(remoteGpu,sa,ca,playerOpts,remoteCache,null,W,{prepareDestination:preparePlayer});assert.equal(playerPrepares,1);assert.equal(remoteDraws,6);assert.equal(ra.userData.portalSurface.material.uniforms.hasView.value,0);assert.equal(remoteUniforms.loading.value,0);
remoteRenderer.dispose();for(const root of [ra,rb])root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: cross-world capture, target scene state restoration, prewarm independent of view quality and guest privacy.');


// Different destinations share a single resident scene, but each retains
// its own valid texture. Preparation cannot switch maps every frame.
const crossA=W.newMap('cross-a','A',32,32),crossB=W.newMap('cross-b','B',32,32),crossC=W.newMap('cross-c','C',32,32);
for(const m of [crossA,crossB,crossC])W.prepareBlocks(m);
const one=configureNewPortal(W.newObject('portal',8,8,'one')),two=configureNewPortal(W.newObject('portal',12,8,'two'));
one.target=crossB.id;two.target=crossC.id;for(const p of [one,two]){p.spawnX=16;p.spawnY=16;p.spawnZ=0;}crossA.objects.push(one,two);
const cs=new T.Scene(),cc=new Map(),bs=new T.Scene(),ds=new T.Scene();
for(const p of [one,two]){const r=createPortalModel(p),c=W.center(p);r.position.set(c.x,W.elevation(p,crossA),c.y);r.userData.object=p;r.userData.alpha=1;cs.add(r);cc.set(p.id,{root:r});}
const cam=new T.PerspectiveCamera(60,4/3,.1,100);cam.position.set(11.2,1.5,16);cam.lookAt(11.2,1.5,8.12);cam.updateMatrixWorld(true);
let time=0,rt=null,previousMap=null,streak=0,switches=0;
const g={...pairGpu,getRenderTarget:()=>rt,setRenderTarget:t=>{rt=t;},render(scene){assert(scene===bs||scene===ds);}};
const r=createPortalRenderer({clock:()=>time}),op={map:crossA,portalWorldMaps:[crossA,crossB,crossC],mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:true}};
const request=({map})=>{if(map!==previousMap){previousMap=map;streak=0;switches++;}streak++;return {map,scene:map===crossB?bs:ds,cache:new Map(),ready:streak>=3,handoffReady:streak>=4,region:{cell:()=>true},exclude:[]};};
const uniforms=id=>cc.get(id).root.userData.portalSurface.material.uniforms;
for(let i=0;i<5;i++){time+=16;r.prepare(g,cs,cam,op,cc,null,W,{prepareDestination:request});}
assert.equal(switches,1,'a cold scene keeps its preparation slot');assert.equal(r.stats().portalViewsReady,1);
time+=1000;r.prepare(g,cs,cam,op,cc,null,W,{prepareDestination:request});assert.equal(switches,1,'ready opening keeps its secondary scene beyond the old 900ms dwell');
time+=4000;r.prepare(g,cs,cam,op,cc,null,W,{prepareDestination:request});assert.equal(switches,2);assert.equal(r.stats().portalViewsReady,1,'first view survives while second loads');
for(let i=0;i<4;i++){time+=16;r.prepare(g,cs,cam,op,cc,null,W,{prepareDestination:request});}
assert.equal(r.stats().portalViewsReady,2);assert.notEqual(uniforms('one').destination.value,uniforms('two').destination.value);
const cached=['one','two'].find(id=>uniforms(id).captureCached.value===1);
assert(cached);const changed=cached==='one'?crossB:crossC;changed.buildRevision=(changed.buildRevision||0)+1;
time+=16;r.prepare(g,cs,cam,op,cc,null,W,{prepareDestination:request});assert.equal(uniforms(cached).hasView.value,0,'old revision cannot be displayed');
r.dispose();for(const {root}of cc.values())root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: independent cached views across destinations, stable warmup ownership and revision invalidation.');

// Observation has a genuine moving destination plane with optical parallax.
{
 const source=W.newMap('obs-source','Source',64,64),dest=W.newMap('obs-dest','Dest',64,64);W.prepareBlocks(source);W.prepareBlocks(dest);
 const targetActor=W.newObject('npc',20,20,'observer-target'),gate=configureNewPortal(W.newObject('portal',8,8,'observer-gate'));
 gate.portalConfig={...gate.portalConfig,viewMode:'observe',followActorId:targetActor.id,followActorMap:dest.id,followCutaway:true};source.objects.push(gate);dest.objects.push(targetActor);
 const front=new T.Scene(),back=new T.Scene(),model=createPortalModel(gate);model.userData.object=gate;model.position.set(W.center(gate).x,0,W.center(gate).y);front.add(model);
 const cam=new T.PerspectiveCamera(60,4/3,.1,100);cam.position.set(model.position.x,1.5,model.position.z+5);cam.lookAt(model.position.x,1.5,model.position.z);cam.updateMatrixWorld(true);
 let clock=0,rt=null;const eyes=[];const gpu={isWebGLRenderer:true,autoClear:false,getDrawingBufferSize(v){v.set(800,600)},getRenderTarget(){return rt},setRenderTarget(v){rt=v},render(s,eye){assert.equal(s,back);const saved=eye.clone();saved.updateMatrixWorld(true);eyes.push(saved)}};
 const renderer=createPortalRenderer({clock:()=>clock}),cache=new Map([[gate.id,{root:model}]]),opts={map:source,portalWorldMaps:[source,dest],mode:'mj',localVideo:{portalQuality:'high',portalAdaptive:false}};
 const prep=({map,observation})=>({map,scene:back,cache:new Map(),ready:true,observationKey:JSON.stringify([observation.actorId,observation.level,!!observation.cutaway]),region:{cell:()=>true}});
 const frame=()=>renderer.prepare(gpu,front,cam,opts,cache,null,W,{prepareDestination:prep});
 frame();const u=model.userData.portalSurface.material.uniforms;assert.equal(u.hasView.value,1);assert.equal(renderer.hasInteractionWindows(),false);
 const tex=u.destination.value;clock=200;frame();assert.equal(u.viewBlend.value,1);
 const firstEye=eyes.at(-1),axis=firstEye.getWorldDirection(new T.Vector3()),near=firstEye.position.clone().addScaledVector(axis,6),far=firstEye.position.clone().addScaledVector(axis,12);
 cam.position.x+=.2;cam.updateMatrixWorld(true);clock=216;frame();
 const shifted=eyes.at(-1);assert(Math.abs(shifted.position.distanceTo(firstEye.position)-.2)<1e-6,'real viewer translation through the moving plane');
 assert(Math.abs(near.clone().project(shifted).x-far.clone().project(shifted).x)>.015,'different depths move by different amounts');
 assert.equal(u.destination.value,tex);assert.equal(u.viewBlend.value,1);
 targetActor.x+=.2;targetActor.facing=Math.PI;clock=232;frame();const movingEye=eyes.at(-1),shift=movingEye.position.x-shifted.position.x;
 assert(shift>.01&&shift<.15,'target movement is smoothed');assert(movingEye.quaternion.angleTo(shifted.quaternion)<1e-6,'character turn does not spin the observation camera');
 for(let i=0;i<20;i++){clock+=16;frame();}
 assert(Math.abs(eyes.at(-1).position.x-shifted.position.x-.2)<.01,'camera catches up without resetting the reveal');assert.equal(u.viewBlend.value,1);
 renderer.prepare(gpu,front,cam,{...opts,mode:'selected'},cache,null,W,{prepareDestination:prep});assert.equal(u.hasView.value,0,'no authorized grant, no observation');
 renderer.dispose();model.userData.portalSurface.geometry.dispose();model.userData.portalSurface.material.dispose();
 console.log('PASS: observation follows a smoothed target, preserves true parallax and has no remote edit window.');
}

// Pure presentation smoothing is independent of native refresh cadence.
{
 const start={x:0,y:0,z:0,facing:0,eyeHeight:1.3},next={...start,x:1,facing:Math.PI};
 const initial=sampleObservationPose(null,start,0),a=sampleObservationPose(initial,next,100);
 let b=initial;for(let i=1;i<=10;i++)b=sampleObservationPose(b,next,i*10);
 assert(Math.abs(a.x-b.x)<1e-10);assert.equal(a.heading,initial.heading);assert(Math.abs(a.facing-b.facing)<1e-10);
 assert.equal(sampleObservationPose(a,{...next,x:20},116).x,20,'teleport snaps instead of flying through intervening terrain');
 const plane=observationPlane(a),pos=new T.Vector3().setFromMatrixPosition(plane),target=new T.Vector3(a.x,a.z+a.eyeHeight,a.y);
 assert(Math.abs(pos.distanceTo(target)-3.5)<1e-8);
}

// Presentation only: a tilted opening intersecting the followed actor
// fades its membrane, keeps the golden rim and restores normal depth
// after the actor moves away. No destination view is needed to highlight.
{
 const m=W.newMap('highlight','Highlight',32,32);W.prepareBlocks(m);
 const gate=configureNewPortal(W.newObject('portal',8,8,'flat-gate')),hero=W.newObject('hero',8.7,7.62,'followed');
 hero.voxelZ=0;hero.bodyHeight=1.8;gate.portalConfig.pitch=Math.PI/2;gate.portalConfig.liveView=false;
 m.objects.push(gate,hero);m.camera.mode='third';m.camera.followId=hero.id;
 const s=new T.Scene(),r=createPortalModel(gate),c=W.center(gate);r.position.set(c.x,W.elevation(gate,m),c.y);r.userData.object=gate;r.userData.alpha=1;s.add(r);
 const eye=new T.PerspectiveCamera(60,4/3,.1,100);eye.position.set(c.x,8,c.y+5);eye.lookAt(c.x,0,c.y);
 const u=r.userData.portalSurface.material.uniforms,renderer=createPortalRenderer(),cached=new Map([[gate.id,{root:r}]]);
 renderer.prepare(gpu,s,eye,{map:m,mode:'selected',portalHighlightId:gate.id,localVideo:{portalQuality:'minimal',portalAdaptive:false}},cached,null,W);
 assert.equal(u.highlight.value,1);assert.equal(u.bodyOverlap.value,1);assert.equal(r.userData.portalSurface.material.depthWrite,false);assert.equal(u.hasView.value,0);
 renderer.prepare(gpu,s,eye,{map:m,mode:'selected',localVideo:{portalQuality:'minimal',portalAdaptive:false}},cached,null,W);assert.equal(u.highlight.value,1,'contact highlights without hover or live view');
 hero.x+=6;renderer.prepare(gpu,s,eye,{map:m,mode:'selected',localVideo:{portalQuality:'minimal',portalAdaptive:false}},cached,null,W);
 assert.equal(u.highlight.value,0);assert.equal(u.bodyOverlap.value,0);assert(r.userData.portalSurface.material.depthWrite);
 renderer.prepare(gpu,s,eye,{map:m,mode:'selected',portalHighlightIds:[gate.id],localVideo:{portalQuality:'minimal',portalAdaptive:false}},cached,null,W);assert.equal(u.highlight.value,1,'arrival flash highlights linked exit independently of hover');renderer.dispose();r.userData.portalSurface.geometry.dispose();r.userData.portalSurface.material.dispose();
}
console.log('PASS: tactical highlight and no opaque horizontal membrane over the controlled actor.');

// Regression: the natural-water capture is drawn after the portal. The
// spiral aperture must publish its actual depth, not just its color.
// Verify both the procedural-only and live-view configurations, while
// preserving normal fog fades and the expired-gate visibility contract.
{
 const m=W.newMap('rift-water','Rift water',32,32);W.prepareBlocks(m);
 const gate=configureNewPortal(W.newObject('portal',8,8,'rift-water-gate'));
 gate.w=gate.height=2;gate.portalConfig.riftUntil=Date.now()+9000;gate.portalConfig.riftDuration=10;gate.portalConfig.liveView=false;
 const s=new T.Scene(),r=createPortalModel(gate),c=W.center(gate);r.position.set(c.x,W.elevation(gate,m),c.y);r.userData.object=gate;r.userData.alpha=1;s.add(r);m.objects.push(gate);
 const eye=new T.PerspectiveCamera(60,4/3,.1,100);eye.position.set(c.x,1,c.y+5);eye.lookAt(c.x,1,c.y);eye.updateMatrixWorld(true);
 const mesh=r.userData.portalSurface,material=mesh.material,renderer=createPortalRenderer(),cached=new Map([[gate.id,{root:r}]]);
 const op={map:m,mode:'mj',localVideo:{portalQuality:'minimal',portalAdaptive:false}};
 const frame=()=>renderer.prepare(gpu,s,eye,op,cached,null,W);
 // Use the real preparation path, not just the material constructor.
 material.depthWrite=false;frame();
 assert(material.depthTest&&material.depthWrite,'visible rift writes depth so later ocean cannot cover it');
 assert.equal(material.uniforms.riftStyle.value,1);
 assert.equal(material.uniforms.riftProgress.value,1);
 // The opaque interior still has depth even if a remote view is pending.
 gate.target=m.id;gate.spawnX=18;gate.spawnY=18;gate.portalConfig.liveView=true;frame();
 assert(material.depthTest&&material.depthWrite,'depth independent of destination texture readiness');
 r.userData.alpha=.17;frame();assert(!material.depthWrite,'fog-faded gate must not invisibly occlude the world');
 r.userData.alpha=1;frame();assert(material.depthWrite,'depth restored after fade');
 gate.portalConfig.riftUntil=Date.now()-1;frame();assert(!mesh.visible,'expired gate writes neither color nor depth');
 assert(portalFragment.includes('if(alpha<.005)discard;'),'transparent edge cannot write an invisible depth disk');
 renderer.dispose();mesh.geometry.dispose();material.dispose();
}
console.log('PASS: spiral portal depth protects the aperture from later water draws, while transparent edges and faded gates preserve occlusion.');

const {shouldPreloadPortal}=await import('../dist/portal-visuals.mjs');
assert(shouldPreloadPortal(15,false));assert(!shouldPreloadPortal(16,false));assert(!shouldPreloadPortal(40,false));assert(shouldPreloadPortal(40,true));assert(shouldPreloadPortal(40,false,true));assert(!shouldPreloadPortal(64,true));assert(!shouldPreloadPortal(NaN,true));

const {portalWarmCandidates}=await import('../dist/portal-visuals.mjs');
const distant={o:{id:'far'}},near={o:{id:'near'}},routeGate={o:{id:'route'}};
assert.deepEqual(portalWarmCandidates([near],[distant,routeGate],null,'route'),[near,routeGate]);
assert.deepEqual(portalWarmCandidates([near],[distant,routeGate],'far','route'),[near,distant,routeGate]);
assert.deepEqual(portalWarmCandidates([near],[distant,near],null,null),[near]);
assert.deepEqual(portalWarmCandidates([],[distant,near],null,null),[distant,near]);
assert.deepEqual(portalWarmCandidates([near],[],'revoked','revoked'),[near]);
