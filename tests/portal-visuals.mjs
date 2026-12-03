import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {configureNewPortal,PORTAL_SHAPES,insidePortal} from '../dist/portals.mjs';
import {portalShapeRadius,portalShapeIndex,portalHalfWidth,portalHalfHeight} from '../dist/portal-shapes.mjs';
import {createPortalModel,createPortalRenderer,portalViewMatrix,clipPortalProjection,portalScreenRect,cropPortalProjection,portalApproach,portalRegionCoversExit} from '../dist/portal-visuals.mjs';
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
assert(render.prepare(gpu,world,camera,opts,cache,null,W));assert.equal(renders,1);assert.equal(surface.material.uniforms.hasView.value,1);assert(root.visible&&gpu.shadowMap.autoUpdate&&gpu.shadowMap.needsUpdate&&gpu.info.autoReset&&!gpu.autoClear);assert.equal(current,null);
now=10;camera.position.x+=.1;camera.updateMatrixWorld(true);
const before=surface.material.uniforms.captureViewProjection.value.elements.slice();
render.prepare(gpu,world,camera,opts,cache,null,W);assert.equal(renders,2);assert.notDeepEqual(surface.material.uniforms.captureViewProjection.value.elements,before,'every moving frame uses its own projection');
now=60;fail=true;render.prepare(gpu,world,camera,opts,cache,null,W);assert.equal(surface.material.uniforms.hasView.value,0);assert.equal(render.stats().portalViewFailures,1);assert(root.visible);assert.equal(current,null);
now=1100;fail=false;render.prepare(gpu,world,camera,{...opts,mode:'selected'},cache,null,W);assert.equal(surface.material.uniforms.hasView.value,0);assert.equal(renders,3,'guest cannot draw destination preview');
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
assert.equal(pairDraws,beforeManual);assert.equal(pairRender.stats().portalViewsReady,0);assert.equal(u('a').hasView.value,0);assert.equal(u('b').hasView.value,0);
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
assert.equal(pairRender.stats().portalQuality,'minimal');assert.equal(pairRender.stats().portalViewsReady,1);assert.equal(pairRender.stats().portalFrameRenders,1);assert(pairRender.stats().portalViewPixels<=128*128);
// One expensive first aperture must stop additional automatic captures.
let budgetTime=0,budgetDraws=0;
const budgetGpu={...pairGpu,render(){budgetDraws++;budgetTime+=8;}};
const budgetRender=createPortalRenderer({clock:()=>budgetTime});
budgetRender.prepare(budgetGpu,pairScene,pairCamera,{...pairOpts,localVideo:{portalQuality:'ultra',portalAdaptive:true,portalTargetFps:60}},pairCache,null,W);
assert.equal(budgetDraws,1);assert.equal(budgetRender.stats().portalBudgetStops,1);
assert.equal(budgetRender.stats().portalViewsReady,1);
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
let remoteTarget=null,remoteDraws=0,prepares=0,expectShadows=false;
const remoteGpu={isWebGLRenderer:true,autoClear:false,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},info:{autoReset:true},getDrawingBufferSize(v){v.set(800,600);},getRenderTarget(){return remoteTarget;},setRenderTarget(v){remoteTarget=v;},render(s,cam){assert.equal(s,sb);assert(ra.visible&&!rb.visible);assert.equal(this.shadowMap.enabled,expectShadows);assert(cam!==ca);remoteDraws++;}};
const remoteCache=new Map([[pa.id,{root:ra}]]),remoteRenderer=createPortalRenderer({clock:()=>0}),remoteOpts={map:ma,portalWorldMaps:[ma,mb],mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:false}};
const prepareDestination=({map,eye,exit})=>{assert.equal(map,mb);assert(eye.isPerspectiveCamera);assert.equal(exit.x,W.center(pb).x);prepares++;return {map:mb,scene:sb,cache:new Map([[pb.id,{root:rb}]]),region:{cell:()=>true},ready:true,exclude:[]};};
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination});assert.equal(remoteDraws,1);assert.equal(prepares,1);assert(ra.userData.portalSurface.material.uniforms.hasView.value===1);assert.equal(ra.userData.portalSurface.material.uniforms.viewBlend.value,0,'first live capture fades in');assert(rb.visible&&remoteGpu.shadowMap.enabled&&remoteGpu.shadowMap.autoUpdate&&remoteGpu.shadowMap.needsUpdate);
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,localVideo:{portalQuality:'minimal',portalAdaptive:false}},remoteCache,null,W,{prepareDestination});assert.equal(remoteDraws,1);assert.equal(prepares,2,'preload remains enabled for seamless movement in manual minimal');
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,mode:'selected'},remoteCache,null,W,{prepareDestination});assert.equal(prepares,2,'no guest access to remote geometry');
// A previously drawn foreground keeps its own baked shadow variant;
 // shadow updates still remain disabled in a portal render.
expectShadows=true;
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:args=>({...prepareDestination(args),retained:true,shadowsEnabled:true})});
assert.equal(remoteDraws,2);assert(remoteGpu.shadowMap.enabled&&remoteGpu.shadowMap.autoUpdate&&remoteGpu.shadowMap.needsUpdate);
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination:args=>({...prepareDestination(args),ready:false})});
assert.equal(remoteDraws,2,'never publish an incomplete remote scene');assert.equal(ra.userData.portalSurface.material.uniforms.hasView.value,0);assert.equal(remoteRenderer.interactionWindow(pa.id).ready,false);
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
assert.equal(playerPrepares,1);assert.equal(remoteDraws,3);assert.equal(ra.userData.portalSurface.material.uniforms.hasView.value,1);
grant.clear();remoteRenderer.prepare(remoteGpu,sa,ca,playerOpts,remoteCache,null,W,{prepareDestination:preparePlayer});assert.equal(playerPrepares,1);assert.equal(remoteDraws,3);assert.equal(ra.userData.portalSurface.material.uniforms.hasView.value,0);
remoteRenderer.dispose();for(const root of [ra,rb])root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: cross-world capture, target scene state restoration, prewarm independent of view quality and guest privacy.');
