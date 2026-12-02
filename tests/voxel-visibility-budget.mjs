import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createVoxelVisibility} from '../dist/voxel-visibility.mjs';
const cam=new T.PerspectiveCamera(60,1,.1,1000),root=new T.Group(),geo=new T.BoxGeometry(1,1,1),mat=new T.MeshBasicMaterial();geo.computeBoundingSphere();geo.computeBoundingBox();
for(let i=0;i<128;i++){const m=new T.Mesh(geo,mat);m.position.z=-20;m.userData.packedVoxelSector=true;root.add(m);}
let n=0;const visibility=createVoxelVisibility({clock:()=>++n*3,budgetMs:5});
visibility.begin(cam,[root]);assert.equal(visibility.stats().voxelVisibilityBudgetStops,1);visibility.begin(cam,[root]);cam.position.x+=10;visibility.begin(cam,[root]);assert.equal(visibility.stats().voxelVisibilitySkipped,1,'camera motion must not cancel an unproductive culling cooldown');assert(root.children.every(m=>m.visible));visibility.dispose();geo.dispose();mat.dispose();
console.log('PASS: visibility gathering obeys a budget and failed occlusion probes cool down across movement.');
