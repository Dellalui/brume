import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createThrowVisuals,impactQuality,uploadLiveAttribute} from '../dist/throw-visuals.mjs';
import {createEffects} from '../dist/effects.mjs';
import {throwConfig} from '../dist/throw-effects.mjs';
import {canvasStub} from '../test-support/three-fixture.mjs';
import {impactEnvelope} from '../dist/impact-bodies.mjs';
const fx=createEffects(()=>canvasStub()),v=createThrowVisuals(fx),scene=new T.Scene(),camera=new T.PerspectiveCamera();scene.add(v.group);camera.position.set(8,6,12);camera.lookAt(0,1,0);
const impact=(id,x=0)=>({id,phase:'impact',age:0,position:{x,y:0,z:0},tail:{x,y:0,z:0},config:{...throwConfig({preset:'fire',visualQuality:'high'}),shape:'column'}});
assert.equal(impactQuality({visualQuality:'high'},'low',3),'low');assert.equal(impactQuality({visualQuality:'high'},'low',2),'balanced');
const ps=[impact('a'),impact('b'),impact('c'),impact('overflow')];v.update(ps,0,camera,'high');assert.equal(v.stats().active,4);assert.equal(v.stats().instances,4*22,'no flight buffers allocated for direct impacts');
let disposed=0;v.group.traverse(o=>{if(o.material)o.material.addEventListener('dispose',()=>disposed++)});
v.update(ps.map(p=>({...p,age:.8})),.8,camera,'high');const root=v.group.children[0];assert(root.getObjectByName('Quarks · blast_fire'));
v.update(ps.map(p=>({...p,age:1.9})),1.9,camera,'high');assert(!root.getObjectByName('Quarks · blast_fire'),'expired particle batches are released while smoke remains');
v.update(ps.map(p=>({...p,age:3})),3,camera,'high');assert.equal(v.stats().active,0);assert(disposed>0);
v.update([impact('far',10000)],4,camera,'balanced');assert.equal(v.stats().active,0,'offscreen impacts allocate no meshes or particles');
v.update([{...impact('late'),age:.8}],4.8,camera,'balanced');assert.equal(v.stats().active,1);assert(!v.group.children[0].getObjectByName('Quarks · blast_fire'),'reentering view does not restart an old burst');
assert(impactEnvelope('void',.8,3).width<impactEnvelope('void',.1,3).width);
assert(impactEnvelope('blast',.8,3).width>impactEnvelope('blast',.1,3).width);
v.update(Array.from({length:100},(_,i)=>({...impact('many'+i),age:.1})),6,camera,'balanced');assert.equal(v.stats().active,24);assert.equal(v.stats().simplified,76,'overflow remains visible as instanced proxies');const proxy=v.group.getObjectByName('Impacts simplifiés');v.update([],7,camera,'balanced');assert.equal(v.stats().active+v.stats().simplified,0);assert.equal(proxy.parent,null);
v.update(Array.from({length:100},(_,i)=>({...impact('next'+i),age:.1})),8,camera,'balanced');assert.equal(v.group.getObjectByName('Impacts simplifiés'),proxy,'bounded overflow buffer reused after idle');v.update([],9,camera,'balanced');
const attribute=new T.InstancedBufferAttribute(new Float32Array(128*16),16);uploadLiveAttribute(attribute,7);assert.deepEqual(attribute.updateRanges,[{start:0,count:112}]);uploadLiveAttribute(attribute,3);assert.deepEqual(attribute.updateRanges,[{start:0,count:48}]);assert.equal(attribute.version,2);
// Repeated identical impacts use the same mesh/attribute storage but a
// fresh deterministic particle seed, and cannot leave the old burst live.
const fresh=impact('pool-first');v.update([fresh],0,camera,'high');const pooledRoot=v.group.children[0],matrix=pooledRoot.getObjectByName('Residual smoke').instanceMatrix;v.update([],4,camera,'high');const priorPool=v.poolStats();
const newer={...impact('pool-second'),age:.5};v.update([newer],5,camera,'high');assert.equal(v.group.children[0],pooledRoot);assert.equal(pooledRoot.getObjectByName('Residual smoke').instanceMatrix,matrix);assert.equal(v.poolStats().impactMeshReuses,priorPool.impactMeshReuses+1);assert(!pooledRoot.getObjectByName('Quarks · blast_fire'),'old burst must not replay');
const reference=createThrowVisuals(fx);reference.update([newer],5,camera,'high');assert.deepEqual(matrix.array,reference.group.children[0].getObjectByName('Residual smoke').instanceMatrix.array,'pooled smoke uses the new impact seed');reference.dispose();v.update([],9,camera,'high');assert(v.poolStats().impactMeshPoolSize<=6);
v.dispose();assert.equal(v.poolStats().impactMeshPoolSize,0);fx.dispose();console.log('PASS: concurrent impact budget, no offscreen allocation, early particle disposal, late reentry and inward implosion.');
