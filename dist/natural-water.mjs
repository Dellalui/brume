import * as T from './vendor/three.module.min.js';
import {liquidVertexStyle,normalizeLiquidStyle} from './liquid-style.mjs';
// Natural water shares the editable water block's shader and vertex style.
// Oceans are implicit surfaces rather than millions of flowing sources.
export function naturalWaterMesh(rects,originX,originY,material,clipped=[],clippedDepths=[],depthAt=null){
 const positions=Array.from(clipped),depths=clippedDepths.length===positions.length/3?Array.from(clippedDepths):new Array(positions.length/3).fill(4),rows=new Map(),merged=[];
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
 for(const r of merged){const x=r.x-originX,z=r.y-originY,a=x+r.w,b=z+r.d,h=r.water+.002;positions.push(x,h,z,x,h,b,a,h,b,x,h,z,a,h,b,a,h,z);for(const [u,v]of [[x,z],[x,b],[a,b],[x,z],[a,b],[a,z]])depths.push(depthAt?Math.max(-1,Math.min(12,r.water+depthAt(u+originX,v+originY))):4);}
 if(!positions.length)return null;
 const geometry=new T.BufferGeometry(),count=positions.length/3,normals=new Float32Array(positions.length),style=liquidVertexStyle('water');
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const fill=values=>{const a=new Float32Array(count*3);for(let i=0;i<count;i++)a.set(values,i*3);return new T.BufferAttribute(a,3)};
 for(let i=0;i<count;i++)normals[i*3+1]=1;
 geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
 if(material.userData.naturalOcean)geometry.setAttribute('oceanDepth',new T.Float32BufferAttribute(depths,1));
 if(!material.userData.naturalOcean){geometry.setAttribute('liquidColorA',fill(style.a));geometry.setAttribute('liquidColorB',fill(style.b));geometry.setAttribute('liquidStyleParams',fill(style.params));}
 geometry.computeBoundingSphere();
 const mesh=new T.Mesh(geometry,material);mesh.position.set(originX,0,originY);mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData.naturalWater=true;mesh.raycast=()=>{};
 return mesh;
}

/** Opaque ocean: physical-inspired Fresnel sky reflection, animated normal
 * slopes and depth-dependent absorption. No transparent seabed overdraw,
 * reflection render target or additional scene pass. */
export function createNaturalOceanMaterial(time={value:0},tactical=null){
 const style=normalizeLiquidStyle('water'),m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.26,metalness:0,side:T.DoubleSide,transparent:false,depthWrite:true});
 const uniforms={oceanTime:time,oceanDeep:{value:new T.Color('#163d53')},oceanShallow:{value:new T.Color('#64aca1')},oceanZenith:{value:new T.Color('#5286b5')},oceanHorizon:{value:new T.Color('#d9e3e0')},oceanWind:{value:.25},oceanDay:{value:1}};
 m.userData.naturalOcean=true;m.userData.oceanUniforms=uniforms;
 m.onBeforeCompile=shader=>{
  tactical?.(shader,false);Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='attribute float oceanDepth; varying float oceanBathymetry; varying vec2 oceanLocal; flat varying vec2 oceanAnchor;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
   oceanAnchor=floor(modelMatrix[3].xz/1000.)*1000.;
   oceanLocal=(modelMatrix[3].xz-oceanAnchor)+(mat3(modelMatrix)*transformed).xz;
   oceanBathymetry=oceanDepth;
  `);
  shader.fragmentShader=`varying vec2 oceanLocal; flat varying vec2 oceanAnchor; varying float oceanBathymetry;
   uniform float oceanTime,oceanWind,oceanDay; uniform vec3 oceanDeep,oceanShallow,oceanZenith,oceanHorizon;
   vec2 oceanSlope(vec2 k,float speed,float amplitude,float footprint){
    float phase=dot(oceanLocal,k)+mod(dot(oceanAnchor,k),6.28318530718)+oceanTime*speed;
    float oceanAttenuation=1.-smoothstep(.45,1.8,length(k)*footprint);
    return k*amplitude*cos(phase)*oceanAttenuation;
   }
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float oceanD=max(0.,oceanBathymetry);
   float footprint=max(length(dFdx(oceanLocal)),length(dFdy(oceanLocal)));
   float windFactor=.55+clamp(oceanWind,0.,1.)*1.3;
   vec2 slope=windFactor*(oceanSlope(vec2(.83,.29),1.15,.048,footprint)+oceanSlope(vec2(-.64,1.12),-1.47,.038,footprint)+oceanSlope(vec2(2.31,-1.37),2.07,.022,footprint)+oceanSlope(vec2(-3.7,-2.41),-2.79,.010,footprint)+oceanSlope(vec2(7.8,4.3),3.9,.0038,footprint));
   float absorption=1.-exp(-oceanD*.60);
   diffuseColor.rgb=mix(oceanShallow,oceanDeep,absorption);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   normal=normalize(mat3(viewMatrix)*normalize(vec3(-slope.x,1.,-slope.y)))*faceDirection;
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 oceanView=normalize(vViewPosition);
   float oceanFresnel=.025+.90*pow(1.-clamp(dot(normal,oceanView),0.,1.),5.);
   vec3 reflected=inverseTransformDirection(reflect(-oceanView,normal),viewMatrix);
   vec3 reflectedSky=mix(oceanHorizon,oceanZenith,smoothstep(0.,.85,max(0.,reflected.y)));
   reflectedSky*=.12+.88*oceanDay;
   outgoingLight=mix(outgoingLight,reflectedSky,oceanFresnel);
   #include <opaque_fragment>
  `);
  shader.fragmentShader=shader.fragmentShader.replace('gridLine*tacticalGrid*0.35','0.0');
 };
 m.customProgramCacheKey=()=> 'brumes-ocean-fresnel-v2';return m;
}
