import * as T from './vendor/three.module.min.js';
import {liquidVertexStyle,normalizeLiquidStyle} from './liquid-style.mjs';
// Natural water shares the editable water block's shader and vertex style.
// Oceans are implicit surfaces rather than millions of flowing sources.
export function naturalWaterMesh(rects,originX,originY,material,clipped=[]){
 const positions=Array.from(clipped),rows=new Map(),merged=[];
 for(const r of rects){
  if(!Number.isFinite(r.water)||r.water<=r.height)continue;
  for(let y=r.y;y<r.y+r.d;y++){const k=y+'|'+r.water;let list=rows.get(k);if(!list)rows.set(k,list=[]);list.push([r.x,r.x+r.w]);}
 }
 const previous=new Map();
 for(const [key,intervals] of [...rows].sort((a,b)=>Number(a[0].split('|')[0])-Number(b[0].split('|')[0]))){
  const [y,level]=key.split('|').map(Number);intervals.sort((a,b)=>a[0]-b[0]);let span=null;
  function emit(){if(!span)return;const k=span.join(',')+'|'+level,prior=previous.get(k);if(prior&&prior.y+prior.d===y)prior.d++;else{const r={x:span[0],y,w:span[1]-span[0],d:1,water:level};merged.push(r);previous.set(k,r)}}
  for(const pair of intervals){if(span&&pair[0]<=span[1])span[1]=Math.max(span[1],pair[1]);else{emit();span=pair.slice()}}emit();
 }
 for(const r of merged){const x=r.x-originX,z=r.y-originY,a=x+r.w,b=z+r.d,h=r.water+.002;positions.push(x,h,z,x,h,b,a,h,b,x,h,z,a,h,b,a,h,z);}
 if(!positions.length)return null;
 const geometry=new T.BufferGeometry(),count=positions.length/3,normals=new Float32Array(positions.length),style=liquidVertexStyle('water');
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const fill=values=>{const a=new Float32Array(count*3);for(let i=0;i<count;i++)a.set(values,i*3);return new T.BufferAttribute(a,3)};
 for(let i=0;i<count;i++)normals[i*3+1]=1;
 geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
 if(!material.userData.naturalOcean){geometry.setAttribute('liquidColorA',fill(style.a));geometry.setAttribute('liquidColorB',fill(style.b));geometry.setAttribute('liquidStyleParams',fill(style.params));}
 geometry.computeBoundingSphere();
 const mesh=new T.Mesh(geometry,material);mesh.position.set(originX,0,originY);mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData.naturalWater=true;mesh.raycast=()=>{};
 return mesh;
}

/** Large bodies share the block palette, but write depth and use filtered
 * inexpensive waves instead of transparent multi-octave noise. */
export function createNaturalOceanMaterial(time={value:0},tactical=null){
 const style=normalizeLiquidStyle('water'),m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.58,metalness:0,side:T.DoubleSide,transparent:false,depthWrite:true});
 m.userData.naturalOcean=true;
 m.onBeforeCompile=shader=>{
  tactical?.(shader,false);
  shader.uniforms.oceanTime=time;shader.uniforms.oceanA={value:new T.Color(style.colorA)};shader.uniforms.oceanB={value:new T.Color(style.colorB)};
  shader.vertexShader='varying vec2 oceanLocal; flat varying vec2 oceanAnchor;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
   oceanAnchor=floor(modelMatrix[3].xz/1000.)*1000.;
   oceanLocal=(modelMatrix[3].xz-oceanAnchor)+(mat3(modelMatrix)*transformed).xz;
  `);
  shader.fragmentShader='varying vec2 oceanLocal; flat varying vec2 oceanAnchor; uniform float oceanTime; uniform vec3 oceanA,oceanB;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   const float tau=6.28318530718;
   vec2 a=vec2(.48,.19),b=vec2(-.23,.53),c=vec2(1.3,.84);
   float footprint=max(length(dFdx(oceanLocal)),length(dFdy(oceanLocal)));
   float low=sin(dot(oceanLocal,a)+mod(dot(oceanAnchor,a),tau)+oceanTime*.42);
   float mid=sin(dot(oceanLocal,b)+mod(dot(oceanAnchor,b),tau)-oceanTime*.31);
   float high=sin(dot(oceanLocal,c)+mod(dot(oceanAnchor,c),tau)+oceanTime*.75+low*.7);
   low*=1.-smoothstep(1.4,4.0,footprint);mid*=1.-smoothstep(1.1,3.0,footprint);high*=1.-smoothstep(.35,1.2,footprint);
   diffuseColor.rgb=mix(oceanB,oceanA,.39+low*.10+mid*.08+high*.035);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('gridLine*tacticalGrid*0.35','0.0');
 };
 m.customProgramCacheKey=()=> 'brumes-ocean-opaque-v1';return m;
}
