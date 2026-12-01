import assert from 'node:assert/strict';
import * as W from '../dist/world.mjs';
import * as T from '../dist/vendor/three.module.min.js';
import {MAX_RADIUS,MAX_REMOVALS,impactRemovalLimit,throwConfig,THROW_ITEMS,planImpact,applyImpact,createThrowQueue} from '../dist/throw-effects.mjs';
import {chooseActivationRecipe} from '../dist/block-activation.mjs';
import {packLiveImpacts} from '../dist/play-presentation.mjs';
import {impactVisualRadius} from '../dist/vfx-dimensions.mjs';
import {createSpellBodies} from '../dist/spell-bodies.mjs';
import {createThrowVisuals} from '../dist/throw-visuals.mjs';

const cfg=throwConfig({preset:'nuclear'});
assert.equal(cfg.power,18);assert.equal(cfg.damageStrength,2.5);assert.equal(cfg.visualScale,1.75);assert.equal(cfg.duration,16);
assert.equal(THROW_ITEMS.find(i=>i.preset==='nuclear').power,18);
assert.equal(chooseActivationRecipe('builtin:nuclear',{}).recipe.damageStrength,2.5);
assert.equal(throwConfig({power:999,damageStrength:999,visualScale:999}).power,MAX_RADIUS);
assert.equal(throwConfig({damageStrength:999}).damageStrength,8);
assert.equal(throwConfig({visualScale:999}).visualScale,8);
assert.equal(impactRemovalLimit(6),512);assert.equal(impactRemovalLimit(MAX_RADIUS),MAX_REMOVALS);
assert.equal(impactVisualRadius({radius:480,visualScale:8}),256);
const protectedMap=W.newMap('resistance','Resistance',48,48);W.prepareBlocks(protectedMap);
protectedMap.groups.push({id:'protected',locked:true});
W.setBlock(protectedMap,24,24,0,'obsidian');W.setBlock(protectedMap,25,24,0,'obsidian');
protectedMap.blockGroups={'25,24,0':'protected'};
const at={x:24.5,y:24.5,z:.5};
const weak=planImpact(protectedMap,at,{power:3,damageStrength:.25},W),strong=planImpact(protectedMap,at,{power:3,damageStrength:8},W);
assert(!weak.voxels.some(v=>v.key==='24,24,0'));assert(strong.voxels.some(v=>v.key==='24,24,0'));
assert(!strong.voxels.some(v=>v.key==='25,24,0'));
assert.deepEqual(strong,planImpact(protectedMap,at,{power:3,damageStrength:8,visualScale:8},W),'visual scale does not alter damage');
applyImpact(protectedMap,strong,W);assert.equal(W.blockAt(protectedMap,25,24,0),'obsidian');

const map=W.newMap('massive','Large crater',80,80);W.prepareBlocks(map);
const origin={x:40.5,y:40.5,z:0};
map.objects.push(W.newObject('hero',40,40,'hero'));
const count=p=>p.voxels.length+p.objects.length+p.ground.length+p.trees.length;
const start=performance.now(),large=planImpact(map,origin,{power:24,damageStrength:3},W),elapsed=performance.now()-start;
assert(count(large)>512&&count(large)<=MAX_REMOVALS,'large craters exceed the old editing budget without exceeding the new cap');
assert(large.limited);assert(applyImpact(map,large,W)>512);assert(W.groundAt(map,40,40)<0);
assert.equal(W.groundAt(map,0,0),0);assert(map.objects.some(o=>o.id==='hero'),'explosive terrain edits do not change player HP or remove actors');
// Explicit obstacles take the lazy shielding route. Locked ground and block
// protections must still hold for a large effect, not just for small ones.
const guarded=W.newMap('guarded','Guarded crater',64,64);W.prepareBlocks(guarded);guarded.groups.push({id:'safe',protected:true});
W.setBlock(guarded,33,32,0,'stone');guarded.blockGroups={'33,32,0':'safe'};W.setBlock(guarded,34,32,0,'glass');
const bigPlan=planImpact(guarded,{x:32.5,y:32.5,z:.5},{power:18,damageStrength:8},W);
assert(count(bigPlan)>512&&count(bigPlan)<=impactRemovalLimit(18));assert(!bigPlan.voxels.some(v=>v.key==='33,32,0'));assert(!bigPlan.ground.some(v=>v.x===33&&v.y===32));
applyImpact(guarded,bigPlan,W);assert.equal(W.blockAt(guarded,33,32,0),'stone');assert.equal(W.groundAt(guarded,33,32),0);

const q=createThrowQueue();let hit=null;
assert(q.launch(map,true,{x:10,y:10,z:2},{x:12,y:12,z:2},{preset:'nuclear',damageStrength:7,visualScale:8,destroy:false,impactDelay:0},W,0));
const events=q.advance(map,true,1000,(_p,item)=>hit=item);assert.equal(hit.damageStrength,7);assert.equal(hit.power,18);assert.equal(hit.destroy,false);
assert.equal(events[0].config.id,'nuclear');
const received=packLiveImpacts(events);assert.equal(received[0].config.visualScale,8);assert.equal(received[0].config.radius,18);assert(!('damageStrength' in received[0].config));
assert.equal(received[0].config.duration,16);

const pack=createSpellBodies();let last=0;
for(const quality of ['minimal','low','balanced','high','ultra']){
 const spell=pack.create('nuclear',quality,'sphere','#ffb76a');const core=spell.group.getObjectByName('Noyau turbulent 3D'),ring=spell.group.getObjectByName('Front de pression 3D'),u=core.material.uniforms,geometry=core.geometry;
 spell.update(0,12);assert(core.visible);assert(!core.isInstancedMesh,'one continuous density field, not isolated balls');assert.equal(core.geometry.type,'PlaneGeometry','screen proxy cannot be clipped at the rear face of the volume');assert.equal(spell.group.children.length,2);
 assert(u.steps.value>last&&u.steps.value<=44);last=u.steps.value;const firstHeight=u.capHeight.value;
 spell.update(.38,12);assert(ring.visible);assert(u.formation.value>0);
 spell.update(1.5,12);assert(u.capHeight.value>firstHeight+1.5,'the mushroom rises');assert(!ring.visible);assert(core.visible);
 assert(u.boundsCenter.value.y-u.boundsSize.value.y*.5<0,'volume spans the impact plane');
 assert(u.dustAmount.value>0&&u.dustRadius.value>u.capRadius.value,'connected low dust blanket spreads beyond crown');
 assert(u.dustHeight.value<u.capHeight.value*.25);assert(u.capDepth.value>.5,'the crown has a thick rolling rim');assert(core.material.fragmentShader.includes('noiseGradient')&&core.material.fragmentShader.includes('rollWeight'),'volumetric relief and circulation are present');assert(u.flash.value===0&&u.heat.value<.1,'incandescence cools into smoke');
 const detail=u.detail.value;spell.update(1.5,12,true);assert(u.steps.value>=20&&u.detail.value===detail,'close views retain turbulence detail');
 const before=[...core.position.toArray(),...core.scale.toArray()];assert(before.every(Number.isFinite));
 spell.update(.2,12);spell.update(1.5,12);assert.deepEqual([...core.position.toArray(),...core.scale.toArray()],before,'late/replayed frames remain deterministic');
 assert.equal(core.geometry,geometry);assert(!core.castShadow&&!core.material.depthWrite&&core.material.depthTest);assert(u.clipToView.value.isMatrix4&&u.viewToVolume.value.isMatrix4&&u.screenRect.value.isVector4);
 spell.update(2.5,12);assert(core.visible,'residual cloud persists');assert.equal(u.heat.value,0);
 spell.update(3,12);assert(!core.visible);spell.dispose();
}
pack.dispose();

const factory={burst(){assert.fail('nuclear must not allocate a generic Quarks burst')}},v=createThrowVisuals(factory),scene=new T.Scene(),camera=new T.PerspectiveCamera();
scene.add(v.group);camera.position.set(80,45,95);camera.lookAt(12,20,12);
const nuclear={...received[0],id:'nuclear-visible',age:8};
const ordinary=Array.from({length:12},(_,i)=>({...nuclear,id:'small'+i,config:throwConfig({preset:'shockwave',power:1}),position:{x:12+i*.1,y:12,z:2},age:.2}));
v.update([...ordinary,nuclear],8,camera,'minimal');
assert(v.group.children.some(root=>root.getObjectByName('Corps 3D procédural')?.userData.spellSignature==='nuclear'),'large signature remains detailed under load');
v.dispose();
console.log('PASS: massive fictional explosion budgets, material resistance, protected edits, independent VFX dimensions, launch/activation/network roundtrip and five mushroom-cloud LODs.',{emptyCraterPlanningMs:Math.round(elapsed),plannedEdits:count(large)});
