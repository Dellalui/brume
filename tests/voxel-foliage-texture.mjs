import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {voxelFoliagePixels,voxelFoliageTexture,VOXEL_LEAF_ALPHA_TEST,VOXEL_LEAF_TEXTURE_SIZE,voxelLeafUV,applyVoxelFoliage,createVoxelFoliageShadows} from '../dist/voxel-foliage-texture.mjs';
import {createSurfaceLibrary} from '../dist/surface-textures.mjs';
import {createPackedVoxelLayer} from '../dist/voxel-sector-renderer.mjs';
import {BLOCKS} from '../dist/blocks.mjs';
const a=voxelFoliagePixels(),b=voxelFoliagePixels();assert.deepEqual(a,b,'stable texture after reload');
const coverage=a.filter((v,i)=>i%4===3&&v>=VOXEL_LEAF_ALPHA_TEST*255).length/(a.length/4);
assert(coverage>.58&&coverage<.70,'irregular open leaf sprays: '+coverage);
const patches=[];for(let y=0;y<8;y++)for(let x=0;x<8;x++){
 let n=0,s=VOXEL_LEAF_TEXTURE_SIZE/8;for(let j=y*s;j<(y+1)*s;j++)for(let i=x*s;i<(x+1)*s;i++)n+=Number(a[(j*VOXEL_LEAF_TEXTURE_SIZE+i)*4+3]>=VOXEL_LEAF_ALPHA_TEST*255);patches.push(n/(s*s));
}
assert(Math.max(...patches)-Math.min(...patches)>.35,'sprays need irregular density, not a uniform perforation grid');
const fract=v=>v-Math.floor(v),uv=(...p)=>voxelLeafUV(...p).map(fract);
const pos=[.37,12.15,27.18],u=uv(...pos);
for(let axis=0;axis<3;axis++){
 const shifted=pos.slice();shifted[axis]+=64*2048;assert(uv(...shifted).every((v,i)=>Math.abs(v-u[i])<1e-8),'sector-independent periodic anchor');
 const adjacent=pos.slice();adjacent[axis]+=1;assert(uv(...adjacent).some((v,i)=>Math.abs(v-u[i])>.05),'no one-block repeat');
}
const tex=voxelFoliageTexture(T);assert.strictEqual(tex,voxelFoliageTexture(T));assert.equal(tex.wrapS,T.RepeatWrapping);assert(!tex.generateMipmaps);assert.equal(tex.mipmaps.length,10);
assert(tex.mipmaps.at(-1).data[3]>=VOXEL_LEAF_ALPHA_TEST*255,'distant crowns must not vanish');
const lib=createSurfaceLibrary({createCanvas:()=>null}),material=new T.MeshStandardMaterial(),prior=()=>{};material.onBeforeCompile=prior;
lib.apply(material,{kind:'treeleaves'});assert.equal(material.alphaTest,VOXEL_LEAF_ALPHA_TEST);assert(!material.transparent&&material.depthWrite);
assert.equal(material.map,tex);assert(BLOCKS.treeleaves.solid&&BLOCKS.treeleaves.opaque,'voxel collision and shell merging remain unchanged');
const shader=()=>({uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <alphatest_fragment>\n#include <lights_fragment_end>'});
const shadows=createVoxelFoliageShadows(T);
for(const mat of [material,shadows.depth,shadows.distance]){
 const s=shader();mat.onBeforeCompile(s);assert(s.vertexShader.includes('brumesLeafPosition=mat3(modelMatrix)'));assert(s.vertexShader.includes('USE_INSTANCING'));assert(s.fragmentShader.includes('diffuseColor*=texture2D(map,leafUV)'));assert(s.fragmentShader.includes('#include <alphatest_fragment>'));assert(s.fragmentShader.includes('(p.x-p.z)*0.3125'));assert(!s.fragmentShader.includes('cross(dFdx'));assert.equal(s.fragmentShader.includes('reflectedLight.indirectDiffuse+='),mat===material,'sky transmission only affects lit materials');assert.equal(mat.map,tex);
}
const root=new T.Group(),map={},layer=createPackedVoxelLayer(root,(m,spec)=>lib.apply(m,spec),()=>null,{workerFactory:()=>null});
const blocks=[{x:0,y:0,z:0,height:1,material:'treeleaves'},{x:0,y:0,z:1,height:1,material:'darktreeleaves'},{x:2,y:0,z:0,height:1,material:'oak'}];
assert(layer.prepare(map,'a',[],blocks,true,false));assert(layer.commit(map,'a'));
for(const m of root.children){
 if(m.material.userData.voxelFoliageCutout){
  assert.equal(m.material.map,tex);assert.equal(m.customDepthMaterial.map,tex);assert.equal(m.customDistanceMaterial.map,tex);
  for(const mat of [m.material,m.customDepthMaterial,m.customDistanceMaterial]){
   const s=shader();mat.onBeforeCompile(s);assert(s.vertexShader.includes('vec3 transformed=voxelPosition(position.xy);'));assert(s.vertexShader.includes('brumesLeafPosition=mat3(modelMatrix)'));assert.equal(s.vertexShader.split('varying vec3 brumesLeafPosition;').length,2,'one shader patch only');
  }
 }else assert(!m.material.alphaTest);
}
assert.equal(root.children.filter(m=>m.material.userData.voxelFoliageCutout).length,2);
layer.dispose();shadows.dispose();material.dispose();lib.dispose();
console.log('PASS: repeatable leaf atlas, cutout coverage and mipmaps, unchanged voxel occupancy, shared colour/depth/distance masks and packed shader ordering.');
