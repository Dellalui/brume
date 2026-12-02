import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {throwConfig,planImpact,applyImpact,createThrowQueue,THROW_ITEMS,impactRemovalLimit} from '../dist/throw-effects.mjs';
import {excavationDepth} from '../dist/impact-terrain-style.mjs';
import {createLightning,impactLightningPulse} from '../dist/lightning.mjs';
import {createThrowVisuals} from '../dist/throw-visuals.mjs';
import {createNuclearFrontFactory} from '../dist/nuclear-front.mjs';
import {createOpticalEffects} from '../dist/optical-effects.mjs';
import {createCameraShake,nuclearWaveSpec,nuclearFlash} from '../dist/impact-feedback.mjs';
import {packLiveImpacts} from '../dist/play-presentation.mjs';
import {chooseActivationRecipe} from '../dist/block-activation.mjs';

const map=W.newMap('profiles','Profiles',64,64);W.prepareBlocks(map);const at={x:32.5,y:32.5,z:0};
const plan=preset=>planImpact(map,at,{preset,power:8,damageStrength:2,destroy:true},W);
const classic=plan('blast'),fire=plan('fire'),storm=plan('storm'),ice=plan('ice'),voidPlan=plan('void'),heavy=plan('meteor'),toxic=plan('toxic');
assert(classic.ground.length>fire.ground.length&&fire.ground.length>0);
assert(storm.ground.length>0&&storm.ground.every(v=>Math.hypot(Math.max(0,Math.abs(v.x+.5-at.x)-.5),Math.max(0,Math.abs(v.y+.5-at.y)-.5))<=8*.34));
assert.equal(toxic.ground.length,0);assert(ice.ground.length>0&&voidPlan.ground.length>0&&heavy.ground.length>0);
assert.equal(new Set([classic,fire,storm,ice,voidPlan,heavy].map(p=>JSON.stringify(p.ground))).size,6);
assert.deepEqual(planImpact(map,at,{preset:'fire',power:8,damageStrength:2,terrainProfile:'classic'},W),classic);
assert.equal(throwConfig({preset:'toxic'}).destroy,false);assert.equal(throwConfig({preset:'toxic',destroy:true}).destroy,true);assert.equal(THROW_ITEMS.find(i=>i.preset==='holy').destroy,false);
assert.equal(chooseActivationRecipe('builtin:storm',{}).recipe.terrainProfile,'strike');
const q=createThrowQueue();assert(q.launch(map,true,{x:30,y:32,z:0},at,{preset:'fire',terrainProfile:'collapse',speed:100},W,0));let hit;q.advance(map,true,1000,(_,i)=>hit=i);assert.equal(hit.terrainProfile,'collapse');
const protectedMap=structuredClone(map);protectedMap.groups.push({id:'protected',locked:true});W.setBlock(protectedMap,32,32,0,'stone');protectedMap.blockGroups={'32,32,0':'protected'};
for(const terrainProfile of ['classic','heavy','wide','scorch','strike','fracture','arcane','collapse','surface']){
 const p=planImpact(protectedMap,at,{power:8,damageStrength:8,terrainProfile},W);
 assert(!p.voxels.some(v=>v.key==='32,32,0'));assert(!p.ground.some(v=>v.x===32&&v.y===32));assert(p.voxels.length+p.ground.length+p.objects.length+p.trees.length<=impactRemovalLimit(8));
}
const edited=structuredClone(map);applyImpact(edited,fire,W);assert(W.groundAt(edited,32,32)>=-1.5);assert.equal(W.groundAt(edited,0,0),0);
assert.equal(excavationDepth('surface',8,0,0,0,0),0);
for(const quality of ['minimal','low','balanced','high','ultra']){
 const a=createLightning({mode:'impact',seed:42,quality});a.update(0);assert(a.group.visible);a.update(.30);assert(a.group.visible);a.update(.65);assert(!a.group.visible);a.dispose();
}
assert(impactLightningPulse(.2)>0);assert.equal(impactLightningPulse(.65),0);
const visuals=createThrowVisuals({burst(){return{group:new T.Group(),update(){},dispose(){}}}}),scene=new T.Scene(),camera=new T.PerspectiveCamera();scene.add(visuals.group);camera.position.set(32,12,52);camera.lookAt(32,1,32);
const stormCfg=throwConfig({preset:'storm',power:3}),strikes=Array.from({length:12},(_,i)=>({id:'strike'+i,phase:'impact',position:{...at,x:at.x+i*.15},config:stormCfg,age:.12}));
visuals.update(strikes,.12,camera,'minimal');const fallback=visuals.group.getObjectByName('Éclairs simplifiés');assert(fallback&&fallback.count===32);assert.equal(visuals.stats().active,8);for(const root of visuals.group.children)if(root.getObjectByName('Décharges ramifiées'))assert(root.getObjectByName('Décharges ramifiées').visible);
visuals.update([],1,camera,'minimal');assert.equal(visuals.group.children.length,0);
const cfg=throwConfig({preset:'nuclear',shakeTravel:1.2,shakeRange:100,shakeEnabled:true}),event={id:'nuclear',phase:'impact',position:at,config:cfg,age:.3},spec=nuclearWaveSpec(cfg);
const optical=createOpticalEffects(),pack=createNuclearFrontFactory(optical),front=pack.create('minimal');front.update(.3,cfg,1,at);assert(front.group.visible);assert.equal(front.group.children.length,1,'no colored pressure dome in the world scene');const wave=front.pressure.mesh;assert.equal(wave.scale.x,spec.radius*.3/spec.duration);assert.deepEqual(wave.position.toArray(),[at.x,at.z,at.y]);assert(wave.visible&&wave.parent===optical.scene);const first=wave.scale.x;front.update(.6,cfg,1,at);assert(wave.scale.x>first);front.update(2,cfg,1,at);assert(!front.group.visible&&!wave.visible);front.dispose();pack.dispose();optical.dispose();
visuals.update([event],.3,camera,'minimal');assert(visuals.group.getObjectByName('Souffle nucléaire indépendant').visible);const liveWave=visuals.optical.scene.getObjectByName('Réfraction de pression');assert(liveWave.visible);
visuals.update([],1,camera,'minimal');assert(!liveWave.visible,'pooled impact cannot leave a lens active');
visuals.update([event],.3,camera,'minimal');assert(liveWave.visible,'pooled refraction can be reused');
visuals.update([{...event,age:3}],3,camera,'minimal');assert(!visuals.group.getObjectByName('Souffle nucléaire indépendant').visible);assert(!liveWave.visible);assert(visuals.group.getObjectByName('Corps 3D procédural').visible);visuals.dispose();
assert.equal(nuclearWaveSpec({...cfg,visualScale:8}).radius,100,'user camera-feedback range remains authoritative');
const listener={x:at.x+spec.radius*.5,y:at.y,z:at.z},shake=createCameraShake(),wire=packLiveImpacts([{...event,age:0}])[0];
shake.receive([wire],listener,0);assert.equal(Math.hypot(...Object.values(shake.sample(listener,599))),0);assert(Math.hypot(...Object.values(shake.sample(listener,650)))>.01);shake.receive([{...wire,age:.65}],listener,650);assert.equal(shake.size,1);assert(nuclearFlash([wire],listener)>0);assert.equal(nuclearFlash([{...wire,age:.5}],listener),0);
console.log('PASS: differentiated artistic terrain brushes, protected edits, every lightning impact including overflow, independent nuclear front, flash and synchronized camera cue.');
