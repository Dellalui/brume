import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {withWaterForegroundGroups} from '../dist/water-render-order.mjs';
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
