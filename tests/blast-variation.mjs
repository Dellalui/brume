import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {blastVariation,blastFront,blastLobes,blastLobeFrame,BLAST_LOBES} from '../dist/blast-variation.mjs';
import {conventionalFrame,conventionalImpact} from '../dist/conventional-cloud.mjs';
import {createSpellBodies} from '../dist/spell-bodies.mjs';
import {createThrowVisuals} from '../dist/throw-visuals.mjs';
import {packLiveImpacts} from '../dist/play-presentation.mjs';
import {throwConfig} from '../dist/throw-effects.mjs';
const a=blastVariation('impact-A'),b=blastVariation('impact-B');
assert.deepEqual(a,blastVariation('impact-A'));assert.notDeepEqual(a,b);
assert.equal(new Set(Array.from({length:256},(_,i)=>blastVariation('impact-'+i).seed)).size,256);
assert(blastFront(.3,a).width>blastFront(.05,a).width);
assert.equal(blastFront(1.4,a).opacity,0);assert.equal(blastFront(.8,a).opticalAlpha,0);
for(let i=0;i<256;i++){const v=blastVariation('blast'+i);for(const age of [0,.03,.2,.6,1.4,2.99]){const f=conventionalFrame(age,v);assert(f.ballHeight<f.ballRadius&&f.dustHeight<f.dustRadius);assert(Object.values(f).every(Number.isFinite));}}
assert(conventionalImpact('fire'));assert(!conventionalImpact('fire','column'));assert(!conventionalImpact('fire','sphere',true));
const signature=core=>{const u=core.material.uniforms;return [...u.boundsCenter.value.toArray(),...u.boundsSize.value.toArray(),...u.blastStyle.value.toArray(),u.heat.value,u.dustRadius.value,u.dustAmount.value];};
const pack=createSpellBodies();
for(const q of ['minimal','low','balanced','high','ultra'])for(const kind of ['blast','fire']){
 const body=pack.create(kind,q),core=body.group.getObjectByName('Noyau turbulent 3D'),ring=body.group.getObjectByName('Front de pression 3D');
 body.setSeed('impact-A');body.update(.35,4);const original=signature(core),storage=core.geometry;assert(!core.isInstancedMesh);assert(core.scale.y<core.scale.x);
 body.setSeed('impact-B');body.update(.35,4);assert.notDeepEqual(signature(core),original);
 body.setSeed('impact-A');body.update(.35,4);assert.deepEqual(signature(core),original);assert.equal(core.geometry,storage);
 assert(ring.visible);body.update(1.5,4);assert(!ring.visible&&core.visible&&core.material.uniforms.heat.value===0&&core.material.uniforms.dustAmount.value>0);
 body.update(3,4);assert(!core.visible);body.dispose();
}
const column=pack.create('fire','balanced','column');column.update(.4,2);assert(column.group.getObjectByName('Noyau turbulent 3D').isInstancedMesh);column.dispose();
pack.dispose();
const factory={burst(){assert.fail('conventional blast should not allocate legacy generic plume');}},v=createThrowVisuals(factory),w=createThrowVisuals(factory),camera=new T.PerspectiveCamera(60,1,.1,200);
camera.position.set(0,6,25);camera.lookAt(0,1,0);
const event={id:'blast-a',phase:'impact',position:{x:0,y:0,z:0},tail:{x:0,y:0,z:0},config:throwConfig({preset:'blast',power:2}),age:.12,level:0};
v.update([event],.12,camera,'balanced');const root=v.group.children[0],core=root.getObjectByName('Noyau turbulent 3D'),storage=core.geometry,first=signature(core);
const packed=packLiveImpacts([event])[0];assert.equal(packed.id,event.id);w.update([packed],.12,camera,'balanced');assert.deepEqual(signature(w.group.children[0].getObjectByName('Noyau turbulent 3D')),first);
assert(!root.getObjectByName('Residual smoke')&&!root.getObjectByName('Fireball'));assert(v.optical.scene.children.some(m=>m.visible));
v.update([],3,camera,'balanced');assert(v.optical.scene.children.every(m=>!m.visible));
v.update([{...event,id:'blast-b'}],.12,camera,'balanced');assert.equal(v.group.children[0],root);assert.equal(core.geometry,storage);assert.notDeepEqual(signature(core),first);
v.update([],3,camera,'balanced');v.update([event],.12,camera,'balanced');assert.deepEqual(signature(core),first);
v.update(Array.from({length:7},(_,i)=>({...event,id:'many'+i})),.12,camera,'balanced');assert(v.optical.scene.children.filter(m=>m.visible).length<=2);
v.dispose();w.dispose();assert.equal(v.optical.scene.children.length,0);
console.log('PASS: connected low blast and fire volumes, 256 variations, cooling, dust persistence, wire parity, pooling, legacy custom column and optical cap.');

for(let i=0;i<256;i++){
 const v=blastVariation('rolling-'+i),lobes=blastLobes(v);
 assert.equal(lobes.length,BLAST_LOBES);assert.deepEqual(lobes,blastLobes(v));
 const f1=conventionalFrame(.2,v),f2=conventionalFrame(.9,v),f3=conventionalFrame(2.99,v);
 const a=lobes.map(l=>blastLobeFrame(l,.2,f1)),b=lobes.map(l=>blastLobeFrame(l,.9,f2)),c=lobes.map(l=>blastLobeFrame(l,2.99,f3));
 assert(a.every(l=>Object.values(l).every(Number.isFinite)&&l.rx>0&&l.ry>0&&l.rz>0));
 assert(b.slice(0,8).every((l,j)=>Math.hypot(l.x,l.z)>Math.hypot(a[j].x,a[j].z)));
 assert(new Set(b.map(l=>l.y.toFixed(5))).size>6,'independent heights');
 assert(c.every(l=>l.density===0),'all lobes expire');
 const near=lobes.map(l=>blastLobeFrame(l,.38,conventionalFrame(.38,v)));
 // At the expanding phase at least half the outer billows intersect a neighbor.
 const connected=near.slice(0,8).filter((l,j)=>near.some((o,k)=>k!==j&&Math.hypot(l.x-o.x,l.z-o.z)<l.rx+o.rx)).length;
 assert(connected>=4,'dust envelope is connected instead of eight isolated puffs');
}
console.log('PASS: independent divergent dust trajectories, reproducible seeds, finite ellipsoids and individual dissipation.');

for(let i=0;i<256;i++){
 const v=blastVariation('buoyant-'+i),lobes=blastLobes(v);
 const f0=conventionalFrame(0,v),f1=conventionalFrame(.12,v),f2=conventionalFrame(.38,v),f3=conventionalFrame(1.4,v);
 assert(f1.ballRadius-f0.ballRadius>f2.ballRadius-f1.ballRadius,'front-loaded visual expansion');
 assert(f3.ballLift>f1.ballLift&&f3.heat===0&&f3.smokeAmount>0);
 const a=lobes.map(l=>blastLobeFrame(l,.38,f2)),b=lobes.map(l=>blastLobeFrame(l,1.4,f3));
 assert(b.slice(8).every((l,j)=>l.y>a[j+8].y),'all hot soot wakes rise');
 assert(Math.min(...b.slice(8).map(l=>l.y))>Math.max(...b.slice(0,8).map(l=>l.y)),'hot wake centers rise above heavy dust');
 const lower=Math.min(...b.slice(8).map(l=>l.y-l.ry));
 const upper=Math.max(...b.slice(0,8).map(l=>l.y+l.ry));
 assert(lower<upper+.18,'transition envelopes remain vertically connected');
 assert(b.slice(8).every(l=>l.mix>0&&l.mix<1),'rising wakes retain entrained dust');
 assert(b.slice(0,8).every(l=>l.mix>=0&&l.mix<.13),'ground wakes retain mostly dust');
 assert(Math.max(...b.slice(8).map(l=>l.y))-Math.min(...b.slice(8).map(l=>l.y))>.08,'no uniform floating cap');
 assert(blastFront(.12,v).width>f1.dustRadius,'pressure cue leads dust');
}
console.log('PASS: front-loaded expansion, rising soot, separate ground dust and cooling.');
