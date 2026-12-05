import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createSpellBodies} from '../dist/spell-bodies.mjs';
import {createEffects} from '../dist/effects.mjs';
import {createThrowVisuals} from '../dist/throw-visuals.mjs';
import {normalizeLayer,EFFECT_TYPES} from '../dist/effect-recipes.mjs';
import {createThrowQueue,planImpact} from '../dist/throw-effects.mjs';
import {packLiveImpacts,packLiveEffects} from '../dist/play-presentation.mjs';
import {launchEffect} from '../dist/effect-layer.mjs';
import {canvasStub} from '../test-support/three-fixture.mjs';

const map=W.newMap('vfx2','VFX2',32,24);W.prepareBlocks(map);
assert.equal(normalizeLayer({}).widthScale,1);assert.equal(normalizeLayer({}).heightScale,1);assert.equal(normalizeLayer({}).lift,0);
const malformed=normalizeLayer({widthScale:Infinity,heightScale:-5,lift:1000});assert.equal(malformed.widthScale,1);assert.equal(malformed.heightScale,.1);assert.equal(malformed.lift,32);
const point={x:12,y:12,z:2},a={kind:'throw',power:3,destroy:true,layers:[{kind:'holy',shape:'column',duration:6,widthScale:3,heightScale:5,lift:2}]};
W.setBlock(map,12,12,2,'stone');assert.deepEqual(planImpact(map,point,a,W),planImpact(map,point,{...a,layers:[{...a.layers[0],widthScale:1,heightScale:1,lift:0}]},W),'visual dimensions cannot modify destructive volume');
const q=createThrowQueue();assert(q.impact(map,point,a,W,0));const event=q.advance(map,true,500,()=>{})[0];assert.equal(event.config.widthScale,3);assert.equal(event.config.heightScale,5);assert.equal(event.config.lift,2);
assert.equal(packLiveImpacts([event])[0].config.heightScale,5);assert.equal(packLiveImpacts([{...event,age:72,config:{...event.config,duration:120}}])[0].age,72);
const effect=launchEffect(map,{kind:'fire',size:1,widthScale:4,heightScale:.25,lift:3,permanent:true},point,'fire',1000).effect;
assert.equal(packLiveEffects([effect],1000,1000)[0].widthScale,4);
const factory=createEffects(()=>canvasStub(),{shared:true}),scene=new T.Scene(),camera=new T.PerspectiveCamera();
factory.mount(scene);camera.position.set(20,10,20);camera.lookAt(12,5,12);
const fx=factory.build(effect,null,null,'balanced');scene.add(fx.group);const particles=fx.group.getObjectByName('Quarks · fire');assert.deepEqual(particles.scale.toArray(),[4,.25,4]);assert.equal(particles.position.y,3);
const visuals=createThrowVisuals(factory);scene.add(visuals.group);factory.beginFrame('balanced');visuals.update([event],.5,camera,'balanced');factory.endFrame();const root=visuals.group.children[0];assert.deepEqual(root.scale.toArray(),[3,5,3]);assert.equal(root.position.y,4);assert.equal(root.getObjectByName('Corps 3D procédural').userData.spellSignature,'holy');
const body=root.getObjectByName('Noyau turbulent 3D');assert(body.visible&&body.isInstancedMesh&&body.userData.signature.includes('Piliers'));
visuals.dispose();fx.dispose();factory.dispose();
const pack=createSpellBodies(),matrices=new Set();
for(const kind of EFFECT_TYPES.map(t=>t.id)){
 for(const quality of ['minimal','low','balanced','high','ultra']){
  const spell=pack.create(kind,quality,'sphere','#ffbb77');
  spell.update(.38,2);
  if(kind==='blackhole'){
   const core=spell.core,disc=spell.disc,storage=core.geometry;
   assert(core.visible&&disc.visible);assert.equal(core.geometry.type,'SphereGeometry');assert.equal(disc.geometry.type,'CylinderGeometry');assert(core.material.depthWrite);
   assert(disc.quaternion.toArray().some((v,i)=>i<3&&Math.abs(v)>.001));
   if(quality==='balanced')matrices.add('blackhole3D:'+disc.quaternion.toArray().join(','));
   spell.update(.6,2);assert.equal(core.geometry,storage);spell.update(3,2);assert(!core.visible&&!disc.visible);spell.dispose();continue;
  }
  const core=spell.group.getObjectByName('Noyau turbulent 3D'),ring=spell.group.getObjectByName('Front de pression 3D');
  const solidBody=!['storm','distortion','shockwave','blackhole'].includes(kind);assert.equal(core.visible,solidBody);assert.equal(core.material.uniforms.fade.value>0,solidBody);assert.equal(ring.visible,!['toxic','dust','storm'].includes(kind));
  if(kind==='nuclear'){
   assert(!core.isInstancedMesh,'continuous nuclear volume replaces the spherical instances');
   const u=core.material.uniforms,storage=core.geometry,center=u.boundsCenter.value,size=u.boundsSize.value;
   const values=[...core.position.toArray(),...core.scale.toArray(),...center.toArray(),...size.toArray(),u.formation.value,u.capHeight.value,u.dustRadius.value];
   assert(values.every(Number.isFinite));
   if(quality==='balanced')matrices.add('volume:'+values.map(n=>n.toFixed(3)).join(','));
   spell.update(.6,2);assert.equal(core.geometry,storage,'no per-frame GPU allocation');assert.equal(u.boundsCenter.value,center);assert.equal(u.boundsSize.value,size);
  }else if(['blast','fire'].includes(kind)){
   assert(!core.isInstancedMesh);const u=core.material.uniforms,storage=core.geometry,center=u.boundsCenter.value,size=u.boundsSize.value;
   const values=[...center.toArray(),...size.toArray(),u.heat.value,u.dustRadius.value,u.ballRadius.value];assert(values.every(Number.isFinite));
   if(quality==='balanced')matrices.add('conventional:'+values.map(n=>n.toFixed(5)).join(','));
   spell.update(.6,2);assert.equal(core.geometry,storage);assert.equal(u.boundsCenter.value,center);assert.equal(u.boundsSize.value,size);
  }else{
   assert(core.instanceMatrix.array.every(Number.isFinite));
   if(quality==='balanced')matrices.add(Array.from(core.instanceMatrix.array).map(n=>n.toFixed(3)).join(','));
   const storage=core.instanceMatrix;spell.update(.6,2);assert.equal(core.instanceMatrix,storage,'no per-frame GPU allocation');
  }
  spell.update(3,2);assert(!core.visible);spell.dispose();
 }
}
assert.equal(matrices.size,EFFECT_TYPES.length,'distinct animated transformations, not just colors');pack.dispose();
console.log('PASS: visual axes and elevation persist from recipes to world and guest, damage unchanged, 13 distinct spell signatures at five quality levels.');
