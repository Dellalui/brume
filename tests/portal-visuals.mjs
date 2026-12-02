import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {configureNewPortal,PORTAL_SHAPES} from '../dist/portals.mjs';
import {createPortalModel,createPortalRenderer,portalViewMatrix,clipPortalProjection,portalScreenRect,cropPortalProjection,portalApproach} from '../dist/portal-visuals.mjs';
const map=W.newMap('m','Map',32,32);W.prepareBlocks(map);
const o=configureNewPortal(W.newObject('portal',8,8,'p'));o.target=map.id;o.spawnX=18;o.spawnY=18;map.objects.push(o);
for(const shape of PORTAL_SHAPES){
 o.portalConfig.shape=shape;const model=createPortalModel(o),surface=model.userData.portalSurface;
 assert(surface.material.uniforms.shape.value>=0);assert(surface.geometry.attributes.position.array.every(Number.isFinite));
 assert(model.children[1].geometry.attributes.position.array.every(Number.isFinite));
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
assert.equal(u('a').hasView.value,1);assert(u('a').proximity.value>.95);
assert(!pairCache.get(a.id).root.userData.portalRim.visible);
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
pairRender.dispose();for(const {root}of pairCache.values())root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: current-frame cropped views, distinct targets, near-plane passage, continuous projection, impact priority, manual minimal.');

// A remote world is prepared and rendered as real resident geometry on
// the same renderer. No primary scene nodes are moved into that context.
const ma=W.newMap('portal-source','Source',32,32),mb=W.newMap('portal-other','Other',32,32);W.prepareBlocks(ma);W.prepareBlocks(mb);
const pa=configureNewPortal(W.newObject('portal',8,8,'pa')),pb=configureNewPortal(W.newObject('portal',12,12,'pb'));pa.target=mb.id;pa.targetPortal=pb.id;ma.objects.push(pa);mb.objects.push(pb);
const sa=new T.Scene(),sb=new T.Scene(),ra=createPortalModel(pa),rb=createPortalModel(pb);
for(const [m,o,root,s]of [[ma,pa,ra,sa],[mb,pb,rb,sb]]){const p=W.center(o);root.position.set(p.x,W.elevation(o,m),p.y);root.userData.object=o;root.userData.alpha=1;s.add(root);}
const ca=new T.PerspectiveCamera(60,4/3,.05,100);const cp=W.center(pa);ca.position.set(cp.x,1.5,cp.y+6);ca.lookAt(cp.x,1.5,cp.y);ca.updateMatrixWorld(true);
let remoteTarget=null,remoteDraws=0,prepares=0;
const remoteGpu={isWebGLRenderer:true,autoClear:false,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},info:{autoReset:true},getDrawingBufferSize(v){v.set(800,600);},getRenderTarget(){return remoteTarget;},setRenderTarget(v){remoteTarget=v;},render(s,cam){assert.equal(s,sb);assert(ra.visible&&!rb.visible);assert(!this.shadowMap.enabled);assert(cam!==ca);remoteDraws++;}};
const remoteCache=new Map([[pa.id,{root:ra}]]),remoteRenderer=createPortalRenderer({clock:()=>0}),remoteOpts={map:ma,portalWorldMaps:[ma,mb],mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:false}};
const prepareDestination=({map,eye,exit})=>{assert.equal(map,mb);assert(eye.isPerspectiveCamera);assert.equal(exit.x,W.center(pb).x);prepares++;return {map:mb,scene:sb,cache:new Map([[pb.id,{root:rb}]]),region:{cell:()=>true},exclude:[]};};
remoteRenderer.prepare(remoteGpu,sa,ca,remoteOpts,remoteCache,null,W,{prepareDestination});assert.equal(remoteDraws,1);assert.equal(prepares,1);assert(ra.userData.portalSurface.material.uniforms.hasView.value===1);assert(rb.visible&&remoteGpu.shadowMap.enabled&&remoteGpu.shadowMap.autoUpdate&&remoteGpu.shadowMap.needsUpdate);
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,localVideo:{portalQuality:'minimal',portalAdaptive:false}},remoteCache,null,W,{prepareDestination});assert.equal(remoteDraws,1);assert.equal(prepares,2,'preload remains enabled for seamless movement in manual minimal');
remoteRenderer.prepare(remoteGpu,sa,ca,{...remoteOpts,mode:'selected'},remoteCache,null,W,{prepareDestination});assert.equal(prepares,2,'no guest access to remote geometry');
remoteRenderer.dispose();for(const root of [ra,rb])root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});
console.log('PASS: cross-world capture, target scene state restoration, prewarm independent of view quality and guest privacy.');

// Near a ready inter-world opening, defer the texture and draw the two
// actual scenes on one stencil framebuffer; a rejected pass must still
// have the projected fallback available in the same frame.
const m1=W.newMap('stencil-source','Source',32,32),m2=W.newMap('stencil-target','Target',32,32);W.prepareBlocks(m1);W.prepareBlocks(m2);
const p1=configureNewPortal(W.newObject('portal',8,8,'stencil-a')),p2=configureNewPortal(W.newObject('portal',12,12,'stencil-b'));p1.target=m2.id;p1.targetPortal=p2.id;m1.objects.push(p1);m2.objects.push(p2);
const s1=new T.Scene(),s2=new T.Scene();s1.background=new T.Color(0x224466);s2.background=new T.Color(0x664422);
const roots=[createPortalModel(p1),createPortalModel(p2)];
for(const [m,o,root,s]of [[m1,p1,roots[0],s1],[m2,p2,roots[1],s2]]){const p=W.center(o);root.position.set(p.x,W.elevation(o,m),p.y);root.userData.object=o;s.add(root);}
const opaque=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial()),glass=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({transparent:true,opacity:.5})),remote=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());s1.add(opaque,glass);s2.add(remote);
const eye=new T.PerspectiveCamera(60,4/3,.1,100),c1=W.center(p1);eye.position.set(c1.x,W.elevation(p1,m1)+p1.height/2,c1.y+.03);eye.lookAt(c1.x,eye.position.y,c1.y);eye.updateMatrixWorld(true);
const cache1=new Map([[p1.id,{root:roots[0]}]]),cache2=new Map([[p2.id,{root:roots[1]}]]);
let rt=null,nativeCalls=[],failNative=false;
const ng={isWebGLRenderer:true,autoClear:true,autoClearColor:true,autoClearDepth:true,autoClearStencil:true,capabilities:{},shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},info:{autoReset:true},getContext(){return {getContextAttributes:()=>({stencil:true})};},getDrawingBufferSize(v){v.set(800,600);},getRenderTarget(){return rt;},setRenderTarget(v){rt=v;},render(s,cam){
 nativeCalls.push({scene:s,rt});
 if(s===s1&&!rt){assert(!roots[0].userData.portalSurface.visible);if(this.autoClear){assert(opaque.material.visible&&!glass.material.visible);}else{assert(!opaque.material.visible&&glass.material.visible);assert.equal(s1.background,null);}}
 if(s===s2&&!rt){assert.equal(s2.background,null);assert(!roots[1].visible);assert(remote.material.stencilWrite);assert.equal(remote.material.stencilFunc,T.EqualStencilFunc);assert(!this.shadowMap.enabled);if(failNative)throw Error('native pass failed');}
}};
const nr=createPortalRenderer({clock:()=>0}),nopts={map:m1,portalWorldMaps:[m1,m2],mode:'mj',terrainEpoch:0,localVideo:{portalQuality:'high',portalAdaptive:false}};
const ready=()=>({map:m2,scene:s2,cache:cache2,region:{cell:()=>true},exclude:[],ready:true});
nr.prepare(ng,s1,eye,nopts,cache1,null,W,{prepareDestination:ready});
assert.equal(nativeCalls.length,0,'native capture is deferred, not rendered twice');
assert.equal(roots[0].userData.portalSurface.material.uniforms.rayMask.value,1);
assert(nr.renderNative(ng,s1,eye));assert.equal(nr.stats().portalStencilRenders,1);assert.equal(nr.stats().portalViewPixels,0);assert.equal(nativeCalls.length,6);assert(nativeCalls.every(c=>c.rt===null));
assert(opaque.material.visible&&glass.material.visible&&remote.material.visible&&!remote.material.stencilWrite&&roots[1].visible&&roots[0].userData.portalSurface.visible);assert(s1.background&&s2.background&&ng.autoClear&&ng.shadowMap.enabled);
nativeCalls=[];failNative=true;nr.prepare(ng,s1,eye,nopts,cache1,null,W,{prepareDestination:ready});assert(!nr.renderNative(ng,s1,eye));assert(opaque.material.visible&&glass.material.visible&&!remote.material.stencilWrite&&roots[1].visible);nr.ensureTextures();assert.equal(nr.stats().portalStencilFallbacks,1);assert.equal(nr.stats().portalFrameRenders,1);assert(roots[0].userData.portalSurface.material.uniforms.hasView.value);
nr.dispose();for(const scene of [s1,s2])scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
console.log('PASS: native cross-world stencil pass, near-plane rays, bounded fallback and render-state restoration.');
