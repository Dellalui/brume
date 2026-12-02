import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {BLACK_HOLE,blackHoleFrame,createBlackHoleBodies} from '../dist/black-hole.mjs';
import {createOpticalEffects,gravityFragment} from '../dist/optical-effects.mjs';
import {createScreenWaterPass} from '../dist/water-screen-reflection.mjs';
import {createNaturalOceanMaterial} from '../dist/natural-water.mjs';

const factory=createBlackHoleBodies(),body=factory.create('high','#ffa964'),world=new T.Scene(),parent=new T.Group();
world.add(parent);parent.position.set(6,2,-3);parent.scale.set(2,.8,2);parent.add(body.group);body.update(.5,4);
assert(body.core.material.depthWrite&&!body.core.material.transparent);
assert.equal(body.core.material.color.getHex(),0);
assert.equal(body.disc.geometry.type,'CylinderGeometry');
assert(body.disc.geometry.parameters.height>0);
const tilt=body.disc.quaternion.toArray(),geometry=body.core.geometry;
assert(blackHoleFrame(0).visible&&!blackHoleFrame(3).visible);
assert.equal(body.core.geometry.parameters.radius,BLACK_HOLE.core);
const optical=createOpticalEffects(),lens=optical.create('blackhole','#ffa964');
lens.setBody(body);
const camera=new T.PerspectiveCamera(60,1.5,.1,200);
camera.position.set(6,7,18);camera.lookAt(6,4,-3);camera.updateMatrixWorld(true);
lens.update({x:6,y:-3,z:2},4,.5,3,1,camera,{widthScale:2,heightScale:.8});
assert.equal(lens.mesh.geometry.type,'SphereGeometry');
assert.deepEqual(lens.mesh.quaternion.toArray(),[0,0,0,1]);
const center=lens.mesh.position.toArray();
assert(Math.abs(center[1]-(2+4*BLACK_HOLE.height*.8))<1e-8);
const depth=new T.DepthTexture(800,600,T.UnsignedIntType);
body.core.updateWorldMatrix(true,false);const original=body.core.matrixWorld.elements.slice();
let copies=0,worldDraws=0,opticalDraws=0,needDepth=false,insideView=false;
const gpu={autoClear:true,shadowMap:{autoUpdate:true},info:{autoReset:true,reset(){}},getDrawingBufferSize(v){v.set(800,600)},copyFramebufferToTexture(){copies++;},
 render(s,c){
  if(s===world){worldDraws++;assert(!world.getObjectByName('Horizon des événements 3D'),'capture excludes the core and disc');}
  else{
   opticalDraws++;s.updateMatrixWorld(true);assert(s.getObjectByName('Horizon des événements 3D'));
   assert(body.core.matrixWorld.elements.every((v,i)=>Math.abs(v-original[i])<1e-8),'exact parent scale preserved');
   assert.equal(body.disc.material.uniforms.lensed.value,1);
   lens.mesh.onBeforeRender(this,s,c);
   assert.equal(lens.mesh.material.uniforms.hasDepth.value,1);assert.equal(lens.mesh.material.uniforms.sceneDepth.value,depth);
   insideView=lens.mesh.material.uniforms.inside.value===1;
  }
 }};
const draw=opts=>{needDepth=opts.needSceneDepth;gpu.render(world,camera);return depth;};
optical.render(gpu,world,camera,draw);
assert(needDepth);assert.equal(copies,1);assert.equal(worldDraws,1);assert.equal(opticalDraws,1);
assert.equal(body.group.parent,parent);assert.equal(body.disc.material.uniforms.lensed.value,0);assert(!insideView);
assert(gpu.autoClear&&gpu.info.autoReset&&gpu.shadowMap.autoUpdate);
camera.position.set(20,9,-3);camera.lookAt(6,4,-3);camera.updateMatrixWorld(true);
lens.update({x:6,y:-3,z:2},4,.5,3,1,camera,{widthScale:2,heightScale:.8});
assert.deepEqual(lens.mesh.quaternion.toArray(),[0,0,0,1]);assert.deepEqual(body.disc.quaternion.toArray(),tilt);
optical.render(gpu,world,camera,draw);
assert.equal(body.core.geometry,geometry);
assert.throws(()=>optical.render(gpu,world,camera,()=>{throw Error('capture failed');}),/capture failed/);
assert.equal(body.group.parent,parent);assert.equal(body.disc.material.uniforms.lensed.value,0);
// The portal framebuffer is smaller than the canvas. Its already-linear
// color and its own depth must be sampled in that framebuffer's pixels.
gpu.getRenderTarget=()=>({width:320,height:192});
gpu.copyFramebufferToTexture=texture=>{assert.equal(texture.image.width,320);assert.equal(texture.image.height,192);};
optical.render(gpu,world,camera,draw);
assert.equal(lens.mesh.material.uniforms.resolution.value.x,320);
assert.equal(lens.mesh.material.uniforms.resolution.value.y,192);
assert.equal(lens.mesh.material.uniforms.sceneLinear.value,1);
delete gpu.getRenderTarget;
assert(gravityFragment.includes('gl_FragDepth=planeDepth'));
assert(gravityFragment.includes('viewDepthAt(source)<z-depthEpsilon'));
assert(gravityFragment.includes('if(b<=coreRatio*1.005'));
assert(!gravityFragment.includes('col.r=texture2D'));
lens.dispose();optical.dispose();body.dispose();factory.dispose();depth.dispose();

// Dry terrain only captures depth while a visible gravitational lens
// requests it. World geometry is rendered once, then color/depth resolved.
const water=createNaturalOceanMaterial(),pass=createScreenWaterPass(water);
const dryWorld=new T.Scene(),dryCamera=new T.PerspectiveCamera(),calls=[];
let target=null,clear=new T.Color(),alpha=1;
const renderer={isWebGLRenderer:true,autoClear:true,info:{autoReset:true,reset(){}},capabilities:{maxTextureSize:4096},extensions:{has(){return true}},
 getDrawingBufferSize(v){v.set(800,600);},copyFramebufferToTexture(){},getRenderTarget(){return target;},setRenderTarget(v){target=v;},
 getClearAlpha(){return alpha;},getClearColor(v){return v.copy(clear);},setClearColor(c,a){clear.set(c);alpha=a;},
 render(s){calls.push(s);}};
pass.render(renderer,dryWorld,dryCamera,{mode:'off'});
assert.equal(calls.length,1);assert.equal(pass.sceneDepth(),null);calls.length=0;
pass.render(renderer,dryWorld,dryCamera,{mode:'off',needSceneDepth:true});
assert.equal(calls.filter(s=>s===dryWorld).length,1);assert.equal(calls.length,2);
assert(pass.sceneDepth()?.isDepthTexture);assert.equal(target,null);assert(renderer.autoClear);
calls.length=0;pass.render(renderer,dryWorld,dryCamera,{mode:'off'});assert.equal(calls.length,1);assert.equal(pass.sceneDepth(),null);
pass.dispose();water.dispose();
console.log('PASS: 3D horizon and tilted disc, camera-independent orientation, depth-aware gravity pass, clean graph restoration, single dry-scene render and depth cleanup.');
