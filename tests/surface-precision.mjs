import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createSurfaceLibrary,surfaceDefinition,surfaceHash,SURFACE_ORIGIN_STEP} from '../dist/surface-textures.mjs';
import {BLOCKS} from '../dist/blocks.mjs';
import {farFogGLSL} from '../dist/far-manual-fog.mjs';
const f=Math.fround;
const origin=a=>Math.floor(a/SURFACE_ORIGIN_STEP)*SURFACE_ORIGIN_STEP;
function split(world,anchor,scale){
 const base=origin(anchor),local=f(f(anchor-base)+f(world-anchor));
 const uv=f(local*f(scale)),tile=Math.round(f(f(base)*f(scale))),index=tile+Math.floor(uv);
 return {uv,phase:uv-Math.floor(uv),index};
}
for(const scale of new Set(Object.keys(BLOCKS).flatMap(k=>['top','side','bottom'].map(face=>surfaceDefinition(k,face).scale)).concat([.5,.6,.7,.56]))){
 assert(Math.abs(scale*SURFACE_ORIGIN_STEP-Math.round(scale*SURFACE_ORIGIN_STEP))<1e-8);
 for(const x of [31.25,131072,131099.9375,131100.0625,262130.625]){
  const a=split(x,Math.floor(x/16)*16+8,scale);
  const b=split(x,Math.floor(x/100)*100-1,scale);
  const expected=x*scale,global=expected-Math.floor(expected);
  assert(Math.abs((a.index+a.phase)-expected)<.00002,'local precision '+x+' scale '+scale);
  assert(Math.abs((a.index+a.phase)-(b.index+b.phase))<.00003,'anchor-independent phase');
  if(Math.abs(global)>1e-4&&Math.abs(global-1)>1e-4)assert.equal(a.index,Math.floor(expected));
 }
}
const fine=split(131072+.001,131080,.52),coarse=split(131072,131080,.52);
assert(Math.abs(fine.uv-coarse.uv)>.0004,'sub-texel detail survives far from origin');
assert.equal(f(131072+.001),f(131072),'old absolute coordinate loses this detail');
const lib=createSurfaceLibrary({createCanvas:()=>null});
const shader=()=>({uniforms:{},vertexShader:'#include <worldpos_vertex>',fragmentShader:'#include <map_fragment>'});
for(const options of [{kind:'grass',projection:'ground',terrain:true},{kind:'grass',face:'side',projection:'box'},{kind:'birchwood',face:'side',projection:'uv'},{kind:'gold',face:'side',projection:'box'},{kind:'grass',projection:'ground',terrain:true,farTexture:true},{kind:'birchwood',projection:'uv',farTexture:true}]){
 const m=new T.MeshStandardMaterial();lib.apply(m,options);const s=shader();m.onBeforeCompile(s);
 assert(s.vertexShader.includes('brumesLocalCenter-brumesAnchorDelta'));
 assert(s.vertexShader.includes('flat varying vec3 brumesSurfaceOrigin'));
 assert(s.fragmentShader.includes('tileOrigin+ivec2(floor(uv))'));
 const sample=s.fragmentShader.split('vec4 brumesSurfaceSample(')[1].split('vec2 brumesProjectedUv(')[0];
 assert(sample.includes('vec4 sampleColor=vec4(0.0);'));
 assert.equal((sample.replace(/\/\/[^\n]*/g,'').match(/\breturn\b/g)||[]).length,1,'single initialized GLSL return');
 assert(s.fragmentShader.includes('brumesQuarterTurn(fract(uv),turn)'));
 assert.equal(s.fragmentShader.startsWith('#define BRUMES_FAR_TEXTURE'),!!options.farTexture);
 if(options.farTexture)assert(sample.includes('sampleColor=texture2D(image,uv,2.5);'));
 if(options.kind==='birchwood'){
  assert(s.fragmentShader.includes('#define BRUMES_TREE_TEXTURE_LOD'));
  assert(sample.includes('if(blend>=1.0)')&&sample.includes('if(blend>0.0)'));
 }
 assert(m.customProgramCacheKey().includes('brumes-surfaces-v3'));
 if(options.terrain)assert(s.fragmentShader.includes('brumesTileOrigin(brumesSurfaceOrigin.xz,0.7)'));
 if(options.projection==='uv')assert(s.fragmentShader.includes('brumesUVAnchor=vec2(0.0)'));
 m.dispose();
}
lib.dispose();
assert(farFogGLSL.includes('float fog=0.0;')&&farFogGLSL.includes('if(tacticalFarFogCount<0)')&&farFogGLSL.includes('fog=1.0;break;'));
assert.equal((farFogGLSL.replace(/\/\/[^\n]*/g,'').match(/\breturn\b/g)||[]).length,1);
console.log('PASS: world-space texture precision, stable global tile identity, material projections and local shader coordinates.');

import {fixture} from '../test-support/three-fixture.mjs';
import * as W from '../dist/world.mjs';
const map=W.newInfiniteMap('local-projection','Local');W.prepareBlocks(map);const {x,y}=W.mapSpawn(map);
W.digGround(map,x,y);W.setBlock(map,x+2,y,0,'dirt');
map.camera.mode='fly';map.camera.fly={x:x+.123,y:1.6,z:y+.531};
const {r}=fixture(),opts={map,mode:'mj',building:true,selection:null,images:new Map(),lights:W.buildLights(map),vision:new Set(),explored:new Set(),terrainEpoch:1,path:[],localVideo:{horizon:'32',shadowDistance:'visible'}};
r.render(opts);
const m=r.debug().groundBatch,mat=new T.Matrix4(),p=new T.Vector3();
assert(m.position.x>100000&&m.position.z>100000);
let found=false;
for(let i=0;i<m.count;i++){
 m.getMatrixAt(i,mat);assert(Math.abs(mat.elements[12])<256&&Math.abs(mat.elements[14])<256);
 p.setFromMatrixPosition(mat).applyMatrix4(m.matrixWorld);
 if(p.x===x+.5&&p.z===y+.5){assert.equal(p.y,-1);found=true;}
}
assert(found,'world-space crater floor preserved');
const distant=r.debug().horizon.children.find(m=>m.userData.horizonGround);
assert(distant.position.x>100000);
for(let i=0;i<distant.count;i++){distant.getMatrixAt(i,mat);assert(Math.abs(mat.elements[12])<600&&Math.abs(mat.elements[14])<600);}
for(const mesh of r.debug().reliefGroup.children.filter(m=>m.userData.reliefBatch&&!m.userData.cutOverlay)){
 assert(mesh.position.x>100000);for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,mat);const b=mesh.userData.blocks[i];p.setFromMatrixPosition(mat).applyMatrix4(mesh.matrixWorld);assert(Math.abs(p.x-b.x-.5)<1e-5&&Math.abs(p.z-b.y-.5)<1e-5);}
}
const ray=new T.Raycaster(new T.Vector3(x+.5,4,y+.5),new T.Vector3(0,-1,0));
assert(Math.abs(ray.intersectObject(m)[0].point.y+1)<1e-6,'picking still uses world coordinates');
const prev=m.instanceMatrix.version;map.camera.fly.x+=.01;r.render(opts);assert.equal(r.debug().groundBatch,m);assert.equal(m.instanceMatrix.version,prev);
r.dispose();
console.log('PASS: local ground, horizon and relief matrices preserve world coordinates and picking.');
