import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createPortalGpuWarmup} from '../dist/portal-gpu-warmup.mjs';
const scene=new T.Scene(),eye=new T.PerspectiveCamera(),light=new T.DirectionalLight(),exclude=new T.Group();
light.castShadow=true;light.shadow.autoUpdate=false;scene.add(light,exclude);
const geo=new T.BoxGeometry(),mat=new T.MeshStandardMaterial(),mesh=new T.InstancedMesh(geo,mat,20),extra=new T.Mesh(geo,mat),secret=new T.Mesh(geo,mat);scene.add(mesh,extra);exclude.add(secret);
let current={label:'foreground'},ready=false,compile=0,draw=0,now=0;
const original=current,program={isReady:()=>ready};
const gpu={isWebGLRenderer:true,autoClear:false,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},info:{autoReset:true},properties:{get:()=>({programs:new Map([['p',program]]),currentProgram:program})},
 getRenderTarget:()=>current,setRenderTarget:t=>{current=t;},
 compile(subset,camera,targetScene){assert.equal(targetScene,scene);assert.equal(camera,eye);let n=0;subset.traverse(o=>{assert(o===mesh||o===extra||o===secret);n++;});assert.equal(n,1);compile++;now+=.5;return new Set([mat]);},
 render(targetScene,camera){assert.equal(targetScene,scene);assert.notEqual(current,original);assert.equal(current.width,32);assert(!gpu.shadowMap.autoUpdate&&!gpu.shadowMap.needsUpdate);assert(light.layers.test(camera.layers));assert(mesh.count<=1||!mesh.layers.test(camera.layers));assert(geo.drawRange.count<=3);draw++;now+=1;}};
const warm=createPortalGpuWarmup(gpu,{clock:()=>now,maxUpload:1,reusePlan:true}),state={map:{id:'b'},scene,epoch:1,revision:'1',region:{key:'r'},cache:new Map(),exclude:[exclude],wantsShadows:true};
const restored=()=>{assert.equal(current,original);assert(gpu.shadowMap.enabled&&gpu.shadowMap.autoUpdate&&gpu.shadowMap.needsUpdate);assert(gpu.info.autoReset&&!gpu.autoClear);assert(exclude.visible);assert.equal(mesh.count,20);assert.equal(geo.drawRange.count,Infinity);assert.equal(mesh.layers.mask,1);assert.equal(light.layers.mask,1);assert.equal(light.shadow.intensity,1);};
let status=warm.step(state,eye);restored();assert(!status.captureReady);assert.equal(compile,1);assert.equal(draw,0);
for(let i=0;i<5;i++){status=warm.step(state,eye);restored();assert(!status.captureReady);assert.equal(compile,1);assert.equal(draw,0);}
ready=true;let sawCapture=false;
for(let i=0;i<100&&!status.handoffReady;i++){const calls=compile+draw;status=warm.step(state,eye);restored();assert(compile+draw<=calls+1);if(status.captureReady&&!status.handoffReady)sawCapture=true;}
assert(sawCapture&&status.captureReady&&status.handoffReady);assert(warm.stats().portalGpuUploadBatches>=2);assert.equal(warm.stats().portalGpuWarmFailures,0);
let calls=compile+draw;warm.step(state,eye);assert.equal(compile+draw,calls,'finished job performs no additional GPU work');
status=warm.step({...state,map:{id:'b'}},eye);assert(!status.captureReady,'a replaced public projection cannot reuse the old readiness');restored();
status=warm.step({...state,epoch:2},eye);assert(!status.captureReady,'new map revision invalidates the warmup');restored();
warm.beginFrame();assert.equal(warm.stats().portalGpuWarmMs,0);assert.equal(warm.stats().portalGpuCaptureReady,0);assert.equal(warm.stats().portalGpuWarmProgress,0);
warm.dispose();geo.dispose();mat.dispose();console.log('PASS: staged GPU compile, readiness polling, bounded upload, state restoration and revision invalidation.');
