import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {portalCameraPathClear,clipPortalCameraPath} from '../dist/navigation.mjs';
import {throwConfig,createThrowQueue,applyImpactBatch,THROW_ITEMS} from '../dist/throw-effects.mjs';
import {createRiftTransfer,findRiftLanding,riftCrossing,RIFT_OPEN_MS,RIFT_PREVIEW_MS,RIFT_CROSS_MS,RIFT_ARRIVAL_MS} from '../dist/rift-transfer.mjs';
import {createRiftVisual} from '../dist/rift-visuals.mjs';
import {fixture} from '../test-support/three-fixture.mjs';

const map=W.newMap('rift','Rift test',64,64);W.prepareBlocks(map);map.objects=[];
Object.assign(map.camera,{mode:'fly',fly:{x:5.5,y:4.25,z:8.5},angle:-3*Math.PI/4,tilt:0});
W.setBlock(map,20,8,4,'stone');
const item=THROW_ITEMS.find(i=>i.preset==='rift-transfer');assert(item);
const config=throwConfig({...item,destroy:true,debrisEnabled:true,impactDelay:10});
assert(config.portalTransfer);assert.equal(config.destroy,false);assert.equal(config.debrisEnabled,false);assert.equal(config.impactDelay,0);
const before=structuredClone(map.camera),blocksBefore=structuredClone(map.blocks);
const ctrl=createRiftTransfer({clear:portalCameraPathClear,clip:clipPortalCameraPath}),queue=createThrowQueue();
const dir={x:1,y:0,z:0},token=ctrl.arm(map,dir,0,2000);assert(token);
assert.equal(ctrl.arm(map,dir,0),null);
assert(queue.fire(map,true,{x:5.5,y:8.5,z:4.25},dir,{...item,transferId:token,speed:100},W,0));
let hitCount=0;queue.advance(map,true,200,(point,cfg,level,target)=>{
 hitCount++;assert.equal(target,map);assert.equal(cfg.transferId,token);assert.equal(cfg.portalTransfer,true);assert.equal(cfg.destroy,false);
 assert.equal(point.x,20);assert(ctrl.impact(target,cfg.transferId,point,cfg.transferDirection,map.camera,200));
 assert.equal(applyImpactBatch(map,[{point,item:{...item,destroy:true}}],W).changed,false);
});
assert.equal(hitCount,1);assert.deepEqual(map.blocks,blocksBefore);assert.deepEqual(map.camera,before);
const opening=ctrl.visual(map,200+RIFT_OPEN_MS/2);
assert(Math.abs(opening.center.x-before.fly.x-1.65)<1e-8);
assert(Math.abs(opening.center.z-before.fly.z)<1e-8);
assert(!riftCrossing(opening,{x:6,y:4.25,z:11},{x:8,y:4.25,z:11}),'outside aperture is not a crossing');
assert(!riftCrossing(opening,{x:8,y:4.25,z:8.5},{x:6,y:4.25,z:8.5}),'back side is not the entrance');
ctrl.tick(map,200+RIFT_OPEN_MS);assert.equal(ctrl.phase,'preview');assert(!ctrl.ready);
assert.deepEqual(ctrl.camera(map).fly,before.fly,'destination view never replaces the source camera');
ctrl.markReady(map,900);assert.equal(ctrl.remaining(900),RIFT_PREVIEW_MS);
const aperture=ctrl.visual(map,900);ctrl.look(40,20,{sensitivity:1});
assert.deepEqual(ctrl.visual(map,900).center,aperture.center,'world-space aperture stays fixed on camera turn');
ctrl.look(-40,-20,{sensitivity:1});ctrl.keys.add('forward');
let t=900;while(ctrl.phase==='preview'&&t<3000){t+=50;ctrl.markReady(map,t);ctrl.tick(map,t);}
assert.equal(ctrl.phase,'crossing');assert.deepEqual(map.camera,before);
assert(ctrl.visual(map,t+RIFT_CROSS_MS/2).warp>.4);
ctrl.markReady(map,t+RIFT_CROSS_MS);
const transfer=ctrl.tick(map,t+RIFT_CROSS_MS);assert(transfer.camera);
assert(portalCameraPathClear(map,transfer.camera.fly,transfer.camera.fly));assert(transfer.camera.fly.x>17);
assert.deepEqual(map.camera,before,'caller commits only at a physical crossing');
assert.equal(ctrl.phase,'arrival');assert.equal(ctrl.visual(map,t+RIFT_CROSS_MS).arrival,true);
ctrl.tick(map,t+RIFT_CROSS_MS+RIFT_ARRIVAL_MS);assert(!ctrl.active);assert(ctrl.hasReturn(map));
// Right click creates a reciprocal gate, not an instant position change.
const atArrival=transfer.camera,returnAt=t+RIFT_CROSS_MS+RIFT_ARRIVAL_MS+20;
assert(ctrl.openReturn(map,atArrival,returnAt));assert.equal(ctrl.phase,'opening');
assert.deepEqual(ctrl.visual(map,returnAt).target.fly,before.fly);
assert.deepEqual(ctrl.camera(map).fly,atArrival.fly);ctrl.reset(false);
assert(ctrl.hasReturn(map));ctrl.reset();assert(!ctrl.hasReturn(map));

// Five seconds only starts on the first successful optical capture.
// Expiry and cancellation do not teleport.
const token2=ctrl.arm(map,dir,10000);assert(ctrl.impact(map,token2,{x:20,y:8.5,z:4.25},dir,map.camera,10100));
ctrl.tick(map,10100+RIFT_OPEN_MS);ctrl.tick(map,11500);assert(!ctrl.ready);
ctrl.markReady(map,12000);assert.equal(ctrl.tick(map,16999),null);
assert.deepEqual(ctrl.tick(map,17000),{expired:true});assert(!ctrl.active);assert.deepEqual(map.camera,before);
const token3=ctrl.arm(map,dir,18000);assert(!ctrl.impact(map,token2,{x:20,y:8.5,z:4.25},dir,map.camera,18100));
assert(ctrl.impact(map,token3,{x:20,y:8.5,z:4.25},dir,map.camera,18100));ctrl.tick({...map},18200);assert(!ctrl.active);
assert.equal(findRiftLanding(map,{x:20,y:8.5,z:4.25},dir,()=>false),null);
// A lost capture cannot authorize crossing; a blocked endpoint is rejected.
let allowed=true;const guarded=createRiftTransfer({clear:()=>allowed,clip:(m,a,b)=>b});
const id4=guarded.arm(map,dir,0);assert(guarded.impact(map,id4,{x:20,y:8.5,z:4.25},dir,map.camera,100));
guarded.tick(map,100+RIFT_OPEN_MS);guarded.markReady(map,800);guarded.keys.add('forward');
let now=800;while(guarded.phase==='preview'&&now<2000){now+=50;guarded.markReady(map,now);guarded.tick(map,now);}
assert.equal(guarded.phase,'crossing');guarded.markReady(map,now+RIFT_CROSS_MS,false);
assert.deepEqual(guarded.tick(map,now+RIFT_CROSS_MS),{cancelled:true});
assert(!guarded.active);

// Real Three camera/projection and render target objects, mock GPU only.
const camera=new T.PerspectiveCamera(75,16/9,.05,180);camera.position.set(5.5,4.25,8.5);camera.rotation.set(0,-Math.PI/2,0,'YXZ');camera.updateMatrixWorld(true);
const remote=new T.Scene(),excluded=new T.Group();remote.add(excluded);
let clock=0,target=null,draws=0,copies=0,fail=false;
const gpu={autoClear:false,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},info:{autoReset:true},getDrawingBufferSize(v){v.set(1280,720)},getRenderTarget(){return target},setRenderTarget(v){target=v},render(scene,c){draws++;if(scene===remote){assert(!excluded.visible);assert(c!==camera);assert(c.position.x>14);if(fail)throw Error('capture failed');}assert(c.projectionMatrix.elements.every(Number.isFinite));},copyFramebufferToTexture(){copies++;}};
const visual=createRiftVisual({clock:()=>clock}),opts={map,mode:'mj',building:true,localVideo:{portalQuality:'high'}};
assert(visual.update(aperture,1));const mesh=visual.group.children[0],uniforms=mesh.material.uniforms;
assert.equal(mesh.castShadow,false);assert.equal(mesh.material.depthWrite,false);
const request=()=>({map,scene:remote,ready:true,handoffReady:true,revision:'1',epoch:1,exclude:[excluded]});
assert(visual.capture(gpu,camera,opts,request));assert.equal(draws,1);assert(uniforms.destination.value?.isTexture);
assert.equal(uniforms.hasView.value,1);assert(excluded.visible);assert.equal(target,null);assert(gpu.shadowMap.enabled&&gpu.shadowMap.autoUpdate&&gpu.info.autoReset&&!gpu.autoClear);
clock=10;assert(visual.capture(gpu,camera,opts,request));assert.equal(draws,1,'capture rate is bounded');
clock=50;visual.update({...aperture,warp:.7},2);assert(visual.capture(gpu,camera,opts,request));visual.renderWarp(gpu);assert.equal(copies,1);assert.equal(draws,3);
clock=90;fail=true;assert(!visual.capture(gpu,camera,opts,request));assert.equal(uniforms.hasView.value,0);assert.equal(target,null);assert(excluded.visible);
visual.update(null,3);assert(!visual.group.visible);assert.equal(uniforms.destination.value,null);visual.dispose();assert.equal(visual.group.children.length,0);
const {r}=fixture(),renderOpts={map,mode:'mj',building:true,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[]};
// Arrival vortex is integrated in the normal scene with no extra world draw.
r.render({...renderOpts,riftTransferVisual:{id:99,center:opening.center,pose:opening.pose,progress:.5,arrival:true,warp:0}});
const group=r.debug().scene.getObjectByName('Faille de translation');assert(group?.visible);assert.equal(group.children.length,1);
r.render(renderOpts);assert(!group.visible);r.dispose();
console.log('PASS: real fixed rift aperture and optical capture, traversal-only commit, reciprocal return, exact expiry, lost capture rejection, bounded rendering and screen-space spiral.');
