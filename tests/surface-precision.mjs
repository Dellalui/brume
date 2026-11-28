import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.min.js';
import {createSurfaceLibrary,surfaceDefinition,surfaceHash,SURFACE_ORIGIN_STEP} from '../dist/surface-textures.mjs';
import {BLOCKS} from '../dist/blocks.mjs';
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
for(const options of [{kind:'grass',projection:'ground',terrain:true},{kind:'grass',face:'side',projection:'box'},{kind:'birchwood',face:'side',projection:'uv'},{kind:'gold',face:'side',projection:'box'}]){
 const m=new T.MeshStandardMaterial();lib.apply(m,options);const s=shader();m.onBeforeCompile(s);
 assert(s.vertexShader.includes('brumesSurfaceMatrix[3].xyz-brumesSurfaceOrigin'));
 assert(s.vertexShader.includes('flat varying vec3 brumesSurfaceOrigin'));
 assert(s.fragmentShader.includes('tileOrigin+ivec2(floor(uv))'));
 assert(s.fragmentShader.includes('brumesQuarterTurn(fract(uv),turn)'));
 assert(m.customProgramCacheKey().includes('brumes-surfaces-v2'));
 if(options.terrain)assert(s.fragmentShader.includes('brumesTileOrigin(brumesSurfaceOrigin.xz,0.7)'));
 if(options.projection==='uv')assert(s.fragmentShader.includes('brumesUVAnchor=vec2(0.0)'));
 m.dispose();
}
lib.dispose();
console.log('PASS: world-space texture precision, stable global tile identity, material projections and local shader coordinates.');
