import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import * as W from '../dist/world.mjs';
import {createSurfaceLibrary} from '../dist/surface-textures.mjs';
import {packVoxelSectors,decodePackedFace} from '../dist/voxel-sector-meshing.mjs';
import {greedyTreeFaces} from '../dist/voxel-tree.mjs';
import {buildBlockOcclusion,createChunkOcclusionCache} from '../dist/block-occlusion.mjs';
import {reliefPlan,reliefSlabPlans} from '../dist/relief-batches.mjs';
import {buildReliefWorkerResult} from '../dist/relief-worker.mjs';
const lib=createSurfaceLibrary({createCanvas:()=>null});
for(const kind of ['oak','pinewood','birchwood'])for(const face of ['top','bottom','side']){
 const material=new T.MeshStandardMaterial();lib.apply(material,{kind,face,projection:'box'});
 const shader={uniforms:{},vertexShader:'#include <worldpos_vertex>',fragmentShader:'#include <map_fragment>'};material.onBeforeCompile(shader);
 assert.equal(shader.fragmentShader.includes('brumesGrainTone'),face!=='side');
 if(face!=='side'){assert(shader.fragmentShader.includes('fract(brumesGrainCoord)-0.5'));assert(shader.fragmentShader.includes('dFdx(brumesGrainCoord)'));assert(shader.fragmentShader.indexOf('brumesAlbedo*=mix(vec3(0.96)')>shader.fragmentShader.indexOf('vec3 brumesAlbedo='));}
 material.dispose();
}
lib.dispose();
const blocks=[{x:31,y:0,z:0,height:1,material:'oak'},{x:32,y:0,z:0,height:.5,material:'treeleaves'},{x:31,y:0,z:1,height:1,material:'darktreeleaves'},{x:31,y:0,z:2,height:1,material:'treeleaves'}];
for(const size of [32,128]){
 const packed=packVoxelSectors([],()=>null,blocks,{size});
 const faces=packed.flatMap(p=>p.groups.flatMap(g=>Array.from({length:g.data.length/4},(_,i)=>({...decodePackedFace(g.data,i*4,p),kind:g.kind}))));
 assert(faces.some(f=>f.kind==='oak'&&f.dir===1&&f.x===32&&f.z===0&&f.h===2),'solid side retained at a half-leaf and sector boundary');
 assert(faces.some(f=>f.kind==='oak'&&f.dir===5&&f.z===2),'solid top retained under cutout');
 assert(!faces.some(f=>f.kind==='darktreeleaves'&&f.dir===4&&f.z===2),'no opposing coplanar leaf against wood');
 assert(!faces.some(f=>f.kind==='darktreeleaves'&&f.dir===5&&f.z===4),'no internal leaf-to-leaf face');
 assert.equal(packed.reduce((n,p)=>n+p.bytes,0),packed.reduce((n,p)=>n+p.faces*8,0));
}
const tree=new Map([['0,0,0',{x:0,y:0,z:0,m:0}],['0,0,1',{x:0,y:0,z:1,m:1}]]);
const faces=greedyTreeFaces(tree);assert(faces.some(f=>f.m===0&&f.axis===2&&f.sign===1));assert(!faces.some(f=>f.m===1&&f.axis===2&&f.sign===-1));
const map=W.newMap('cutout','Cutout',64,64);W.prepareBlocks(map);
for(const [x,y,z,kind] of [[15,16,1,'oak'],[16,16,1,'treeleaves'],[15,16,2,'darktreeleaves'],[15,16,0,'oak'],[14,16,1,'stone'],[15,15,1,'stone'],[15,17,1,'stone'],[16,16,2,'treeleaves']])W.setBlock(map,x,y,z,kind);
const reference=buildBlockOcclusion(map),cache=createChunkOcclusionCache(),cached=cache.collect(map);
assert.deepEqual(cached,reference);assert(!reference.hiddenVoxels.has('15,16,1'),'wood surrounded by leaf cutouts is not hidden');
assert(!reference.fullUnits.has('16,16,1')&&reference.cutoutUnits.has('16,16,1'));
const groups=new Map([['oak',[{x:15,y:16,z:1,h:1}]],['treeleaves',[{x:16,y:16,z:1,h:1}]]]);
const plans=reliefPlan(groups,reference.fullUnits,false,()=>true,true,false,false,reference.cutoutUnits);
assert(plans.some(p=>p.kind==='oak'&&p.face===0));assert(plans.some(p=>p.kind==='oak'&&p.face===2));assert(!plans.some(p=>p.kind==='treeleaves'&&p.face===1));assert(!plans.some(p=>p.kind==='treeleaves'&&p.face===2));
const slab=reliefSlabPlans(groups,reference.fullUnits,false,()=>true,false,new Map(),reference.cutoutUnits);
assert(slab.plans.some(p=>p.kind==='oak'&&p.face===2));
const worker=buildReliefWorkerResult({map,origin:{x:0,y:0},size:{x:64,y:64},cut:false,slice:32,mode:'mj',large:true,greedy:false,imageIds:[],tasks:[{key:'0,1',src:{columns:[['15,16',{'1':'oak'}]],objects:[],earth:[]},hiddenObjects:[],hiddenVoxels:[],fullUnits:[...reference.fullUnits],cutoutUnits:[...reference.cutoutUnits]}]});
assert(worker.results[0].entry.plans.some(p=>p.kind==='oak'&&p.face===2));
assert(W.BLOCKS.treeleaves.solid&&W.BLOCKS.treeleaves.opaque);
console.log('PASS: end grain per cell, solid faces behind alpha foliage in packed, legacy and classic relief including worker, no extra internal leaf shell, unchanged physical occupancy.');
