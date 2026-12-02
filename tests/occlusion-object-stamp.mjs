import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createOcclusionObjectStamp} from '../dist/voxel-gpu-occlusion.mjs';
const root=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial()),stamp=createOcclusionObjectStamp();root.add(mesh);
const a=stamp(root);assert(a);assert.equal(stamp(root),a);mesh.position.x++;const b=stamp(root);assert.notEqual(b,a);assert.equal(stamp(root),b);mesh.material.alphaTest=.5;const c=stamp(root);assert.notEqual(c,b);mesh.geometry.attributes.position.needsUpdate=true;assert.notEqual(stamp(root),c);
mesh.visible=false;const hidden=stamp(root);mesh.position.y++;assert.equal(stamp(root),hidden);mesh.visible=true;mesh.material=new T.ShaderMaterial();assert.equal(stamp(root),null);assert.equal(createOcclusionObjectStamp(1)(root),null);
console.log('PASS: independent depth key tracks object motion, geometry and material changes; uncertain scenes fail open.');
