import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {blastVariation,blastFront} from '../dist/blast-variation.mjs';
import {createSpellBodies} from '../dist/spell-bodies.mjs';
import {createThrowVisuals} from '../dist/throw-visuals.mjs';
import {packLiveImpacts} from '../dist/play-presentation.mjs';
import {throwConfig} from '../dist/throw-effects.mjs';
const a=blastVariation('impact-A'),b=blastVariation('impact-B');
assert.deepEqual(a,blastVariation('impact-A'));assert.notDeepEqual(a,b);
assert.equal(new Set(Array.from({length:256},(_,i)=>blastVariation('impact-'+i).seed)).size,256);
assert(blastFront(.3,a).width>blastFront(.05,a).width);
assert.equal(blastFront(1.4,a).opacity,0);assert.equal(blastFront(.8,a).opticalAlpha,0);
const pack=createSpellBodies();
for(const q of ['minimal','low','balanced','high','ultra']){
 const body=pack.create('blast',q),core=body.group.getObjectByName('Noyau turbulent 3D'),ring=body.group.getObjectByName('Front de pression 3D');
 body.setSeed('impact-A');body.update(.35,4);const original=core.instanceMatrix.array.slice(),u=core.material.uniforms.blastStyle.value.toArray();
 for(let i=0;i<core.count;i++){const m=new T.Matrix4();core.getMatrixAt(i,m);const pos=new T.Vector3(),rot=new T.Quaternion(),scale=new T.Vector3();m.decompose(pos,rot,scale);assert(scale.y<scale.x,'low fireball rather than column');assert(pos.y<4);}
 body.setSeed('impact-B');body.update(.35,4);assert.notDeepEqual(core.instanceMatrix.array,original);assert.notDeepEqual(core.material.uniforms.blastStyle.value.toArray(),u);
 body.setSeed('impact-A');body.update(.35,4);assert.deepEqual(core.instanceMatrix.array,original);
 assert(ring.visible);body.update(1.5,4);assert(!ring.visible);
 body.dispose();
}
pack.dispose();
const factory={burst(){assert.fail('blast should not allocate legacy generic plume');}},v=createThrowVisuals(factory),w=createThrowVisuals(factory),camera=new T.PerspectiveCamera(60,1,.1,200);
camera.position.set(0,6,25);camera.lookAt(0,1,0);
const event={id:'blast-a',phase:'impact',position:{x:0,y:0,z:0},tail:{x:0,y:0,z:0},config:throwConfig({preset:'blast',power:2}),age:.12,level:0};
v.update([event],.12,camera,'balanced');const root=v.group.children[0],core=root.getObjectByName('Noyau turbulent 3D'),storage=core.instanceMatrix,first=storage.array.slice();
const packed=packLiveImpacts([event])[0];assert.equal(packed.id,event.id);w.update([packed],.12,camera,'balanced');assert.deepEqual(w.group.children[0].getObjectByName('Noyau turbulent 3D').instanceMatrix.array,first);
assert(v.optical.scene.children.some(m=>m.visible));
v.update([],3,camera,'balanced');assert(v.optical.scene.children.every(m=>!m.visible));
v.update([{...event,id:'blast-b'}],.12,camera,'balanced');assert.equal(v.group.children[0],root);assert.equal(core.instanceMatrix,storage);assert.notDeepEqual(storage.array,first);
v.update([],3,camera,'balanced');v.update([event],.12,camera,'balanced');assert.deepEqual(storage.array,first);
v.update(Array.from({length:7},(_,i)=>({...event,id:'many'+i})),.12,camera,'balanced');assert(v.optical.scene.children.filter(m=>m.visible).length<=2);
v.dispose();w.dispose();assert.equal(v.optical.scene.children.length,0);
console.log('PASS: reproducible distinct conventional blast silhouettes, red radial front, low fireball, wire ID parity, pooled re-seeding, bounded optical pass and disposal.');
