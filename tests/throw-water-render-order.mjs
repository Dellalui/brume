import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {withWaterForegroundGroups,drawWaterAuraOverlay,visibleAuraGroups} from '../dist/water-render-order.mjs';
const root=new T.Group(),nested=new T.Group(),particles=new T.Group(),waterGroup=new T.Group();
nested.renderOrder=7;particles.renderOrder=-2;root.add(nested);nested.add(particles);
const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,depthTest:true,depthWrite:false}));mesh.renderOrder=3;particles.add(mesh);
const draw=()=>{
 assert.equal(root.renderOrder,41);assert.equal(nested.renderOrder,41);assert.equal(particles.renderOrder,41);
 assert.equal(waterGroup.renderOrder,0);assert.equal(mesh.renderOrder,3);
 assert.equal(mesh.material.depthTest,true);assert.equal(mesh.material.depthWrite,false);
 return 123;
};
assert.equal(withWaterForegroundGroups([root,nested],draw),123);
const restored=()=>assert.deepEqual([root.renderOrder,nested.renderOrder,particles.renderOrder],[0,7,-2]);
restored();
assert.throws(()=>withWaterForegroundGroups([root],()=>{draw();throw Error('draw failure')}),/draw failure/);
restored();
mesh.geometry.dispose();mesh.material.dispose();
console.log('PASS: nested impact VFX sort after water; depth state and draw order are restored.');

const world=new T.Scene(),eye=new T.PerspectiveCamera(),aura=new T.Group(),hidden=new T.Group(),part=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({transparent:true,depthWrite:false}));aura.add(part);world.add(aura,hidden);hidden.visible=false;
assert.deepEqual(visibleAuraGroups([aura,hidden,aura]),[aura]);
const renderer={autoClear:true,shadowMap:{autoUpdate:true,needsUpdate:true},render(){assert.equal(eye.layers.mask,1<<30);assert.equal(part.layers.mask,1<<30);assert.equal(part.material.depthTest,false);assert.equal(part.material.depthWrite,false);assert.equal(this.shadowMap.autoUpdate,false);const shader={uniforms:{},fragmentShader:'void main(){gl_FragColor=vec4(1.); }'};part.material.onBeforeCompile(shader);assert(shader.fragmentShader.includes('brumeAuraSolidDepth'));assert.equal(shader.uniforms.brumeAuraDepthOn.value,1);}};
assert(drawWaterAuraOverlay(renderer,world,eye,[aura],{},16,16));assert.equal(eye.layers.mask,1);assert.equal(part.layers.mask,1);assert(part.material.depthTest);assert(!part.material.depthWrite);assert(renderer.autoClear&&renderer.shadowMap.autoUpdate&&renderer.shadowMap.needsUpdate);
part.geometry.dispose();part.material.dispose();
console.log('PASS: isolated aura overlay samples solid depth and restores materials, layers and shadow state.');
