import {NATURAL_WATER_LEVEL,NATURAL_WATER_LEVELS} from './water-reflection.mjs';
import * as T from './vendor/three.module.min.js';
import {liquidVertexStyle} from './liquid-style.mjs';
// Natural and standard editable water share the same material. Oceans
// are implicit surfaces; custom liquid variants keep their own shaders.
export function mergeNaturalWaterRects(rects){
 const rows=new Map(),merged=[];
 for(const r of rects){
  if(!Number.isFinite(r.water)||r.water<=r.height)continue;
  if(r.waterPolygon){merged.push(r);continue;}
  for(let y=r.y;y<r.y+r.d;y++){const k=y+'|'+r.water;let list=rows.get(k);if(!list)rows.set(k,list=[]);list.push([r.x,r.x+r.w]);}
 }
 const previous=new Map();
 for(const [key,intervals] of [...rows].sort((a,b)=>Number(a[0].split('|')[0])-Number(b[0].split('|')[0]))){
  const [y,level]=key.split('|').map(Number);intervals.sort((a,b)=>a[0]-b[0]);let span=null;
  function emit(){if(!span)return;const k=span.join(',')+'|'+level,prior=previous.get(k);if(prior&&prior.y+prior.d===y)prior.d++;else{const r={x:span[0],y,w:span[1]-span[0],d:1,water:level};merged.push(r);previous.set(k,r)}}
  for(const pair of intervals){if(span&&pair[0]<=span[1])span[1]=Math.max(span[1],pair[1]);else{emit();span=pair.slice()}}emit();
 }
 return merged;
}
// Sample bathymetry on a bounded world-aligned lattice in the detailed
// window. A single huge merged quad otherwise interpolates its four corner
// samples across an entire river. Distant water keeps the original merging.
const OCEAN_DEPTH_STEP=8;
function* depthRects(rects){
 for(const r of rects){
  if(r.waterPolygon){yield r;continue;}
  const endX=r.x+r.w,endY=r.y+r.d;
  for(let y=r.y;y<endY;){
   const b=Math.min(endY,(Math.floor(y/OCEAN_DEPTH_STEP)+1)*OCEAN_DEPTH_STEP);
   for(let x=r.x;x<endX;){
    const a=Math.min(endX,(Math.floor(x/OCEAN_DEPTH_STEP)+1)*OCEAN_DEPTH_STEP);
    yield {x,y,w:a-x,d:b-y,water:r.water};x=a;
   }
   y=b;
  }
 }
}
export function registerWaterSurfaces(mesh){
 const p=mesh.geometry.attributes.position,planes=new Map(),point=new T.Vector3(),surfaceClass=new Float32Array(p.count);
 let sloped=false;
 for(let i=0;i+2<p.count;i+=3){
  // Classify actual non-indexed triangles, not interpolated normals.
  const ux=p.getX(i+1)-p.getX(i),uy=p.getY(i+1)-p.getY(i),uz=p.getZ(i+1)-p.getZ(i);
  const vx=p.getX(i+2)-p.getX(i),vy=p.getY(i+2)-p.getY(i),vz=p.getZ(i+2)-p.getZ(i);
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const length=Math.hypot(nx,ny,nz);
  if(length<1e-9||ny/length<=.25)continue;
  const a=p.getY(i),b=p.getY(i+1),c=p.getY(i+2);
  if(Math.max(a,b,c)-Math.min(a,b,c)>.001){sloped=true;surfaceClass.fill(1,i,i+3);continue;}
  surfaceClass.fill(2,i,i+3);
  const level=Math.round((a+mesh.position.y)*1000)/1000;
  if(!planes.has(level))planes.set(level,new T.Box3());
  const bounds=planes.get(level);for(let j=i;j<i+3;j++)bounds.expandByPoint(point.set(p.getX(j),p.getY(j),p.getZ(j)));
 }
 mesh.geometry.setAttribute('oceanSurfaceClass',new T.BufferAttribute(surfaceClass,1));
 mesh.renderOrder=40;mesh.userData.naturalWater=true;mesh.userData.waterPlanes=[...planes].map(([level,bounds])=>({level,bounds}));mesh.userData.slopedWater=sloped;
 mesh.userData.waterPlaneBounds=NATURAL_WATER_LEVELS.map(level=>planes.get(level)||null);
 return mesh;
}
export function naturalWaterMesh(rects,originX,originY,material,clipped=[],clippedDepths=[],depthAt=null){
 const positions=Array.from(clipped),depths=clippedDepths.length===positions.length/3?Array.from(clippedDepths):new Array(positions.length/3).fill(4),merged=mergeNaturalWaterRects(rects);
 const detailed=!!depthAt&&!!material.userData.naturalOcean,depthCache=new Map();
 function depth(x,y,level){
  if(!depthAt)return 4;
  const key=x+','+y+','+level;
  if(!depthCache.has(key)){
   const d=level+depthAt(x,y);depthCache.set(key,Number.isFinite(d)?Math.max(-1,Math.min(12,d)):4);
  }
  return depthCache.get(key);
 }
 for(const r of detailed?depthRects(merged):merged){
  if(r.waterPolygon){
   const p=r.waterPolygon,h=r.water+NATURAL_WATER_LEVEL;
   for(let i=1;i+1<p.length;i++)for(const [x,y]of [p[0],p[i+1],p[i]]){positions.push(x-originX,h,y-originY);if(material.userData.naturalOcean)depths.push(depth(x,y,r.water));}
   continue;
  }
  const x=r.x-originX,z=r.y-originY,a=x+r.w,b=z+r.d,h=r.water+NATURAL_WATER_LEVEL;
  positions.push(x,h,z,x,h,b,a,h,b,x,h,z,a,h,b,a,h,z);
  if(material.userData.naturalOcean)for(const [u,v]of [[x,z],[x,b],[a,b],[x,z],[a,b],[a,z]])depths.push(depth(u+originX,v+originY,r.water));
 }
 if(!positions.length)return null;
 const geometry=new T.BufferGeometry(),count=positions.length/3,normals=new Float32Array(positions.length),style=liquidVertexStyle('water');
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 const fill=values=>{const a=new Float32Array(count*3);for(let i=0;i<count;i++)a.set(values,i*3);return new T.BufferAttribute(a,3)};
 for(let i=0;i<count;i++)normals[i*3+1]=1;
 geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
 if(material.userData.naturalOcean)geometry.setAttribute('oceanDepth',new T.Float32BufferAttribute(depths,1));
 if(!material.userData.naturalOcean){geometry.setAttribute('liquidColorA',fill(style.a));geometry.setAttribute('liquidColorB',fill(style.b));geometry.setAttribute('liquidStyleParams',fill(style.params));}
 geometry.computeBoundingSphere();
 const mesh=new T.Mesh(geometry,material);mesh.position.set(originX,0,originY);mesh.receiveShadow=true;mesh.castShadow=false;mesh.raycast=()=>{};
 return registerWaterSurfaces(mesh);
}

// A small periodic normal texture, generated once, not a world-size
// repeating color pattern. Two moving scales break up the repetition.
export function oceanNormalTexture(){
 const n=64,data=new Uint8Array(n*n*4),waves=[[2,3,.8],[-3,1,1],[5,-2,.65],[1,7,.45],[-6,5,.36],[9,4,.23],[4,-11,.16],[-13,7,.11],[17,-3,.07]];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let sx=0,sy=0;
  for(let k=0;k<waves.length;k++){const [a,b,w]=waves[k],c=Math.cos((a*x+b*y)*Math.PI*2/n+k*2.39996)*w*.017;sx+=a*c;sy+=b*c;}
  const l=Math.hypot(sx,sy,1),i=(y*n+x)*4;data[i]=Math.round(127.5*(1+sx/l));data[i+1]=Math.round(127.5*(1+sy/l));data[i+2]=Math.round(127.5*(1+1/l));data[i+3]=255;
 }
 const t=new T.DataTexture(data,n,n,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
export function createNaturalOceanMaterial(time={value:0},tactical=null){
 const normalTexture=oceanNormalTexture(),m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.49,metalness:0,side:T.DoubleSide,transparent:false,depthWrite:true,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:2});
 const uniforms={oceanTime:time,oceanDeep:{value:new T.Color('#27586b')},oceanShallow:{value:new T.Color('#5d9b8b')},oceanFoam:{value:new T.Color('#c6ded3')},oceanZenith:{value:new T.Color('#5286b5')},oceanHorizon:{value:new T.Color('#d9e3e0')},oceanWind:{value:.25},oceanDay:{value:1},oceanReflection:{value:1},oceanSSRMask:{value:0},oceanSceneColor:{value:null},oceanSceneSize:{value:new T.Vector2(1,1)},oceanSceneReady:{value:0},oceanTransmissionMode:{value:0},oceanImmersed:{value:0},oceanSSRPlanes:{value:new T.Vector2(-1e6,-1e6)},oceanNormals:{value:normalTexture}};
 m.userData.naturalOcean=true;m.userData.oceanUniforms=uniforms;m.userData.oceanNormalTexture=normalTexture;
 m.addEventListener('dispose',()=>normalTexture.dispose());
 m.onBeforeCompile=shader=>{
  tactical?.(shader,false);Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='attribute float oceanDepth; attribute float oceanSurfaceClass; varying float oceanBathymetry; varying vec2 oceanLocal; varying float oceanSurfaceLevel; flat varying float oceanFaceClass;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
   vec2 anchor=floor(modelMatrix[3].xz/1000.)*1000.;
   oceanLocal=(modelMatrix[3].xz-anchor)+(mat3(modelMatrix)*transformed).xz;
   oceanBathymetry=oceanDepth; oceanFaceClass=oceanSurfaceClass;
   oceanSurfaceLevel=(modelMatrix*vec4(transformed,1.)).y;
  `);
  shader.fragmentShader=`varying vec2 oceanLocal; varying float oceanBathymetry; varying float oceanSurfaceLevel; flat varying float oceanFaceClass;
   uniform float oceanTime,oceanWind,oceanDay,oceanReflection,oceanSSRMask,oceanSceneReady,oceanTransmissionMode,oceanImmersed; uniform sampler2D oceanSceneColor; uniform vec2 oceanSceneSize; uniform vec2 oceanSSRPlanes; uniform vec3 oceanDeep,oceanShallow,oceanFoam,oceanZenith,oceanHorizon; uniform sampler2D oceanNormals;
  `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   float oceanD=max(0.,oceanBathymetry);
   // Absorption is evaluated in linear color space. The capture pass
   // can also supply the scene already drawn behind the interface.
   float transmission=exp(-.9*oceanD);
   diffuseColor.rgb=mix(oceanDeep,oceanShallow,transmission);
   vec2 oceanDx=dFdx(oceanLocal),oceanDy=dFdy(oceanLocal);
   float footprint=max(length(oceanDx),length(oceanDy));
   float detailFade=1.-smoothstep(.35,3.,footprint);
   float distantWater=smoothstep(65.,240.,length(vViewPosition));
   float waterLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(waterLuma),distantWater*.32);
   float wind=clamp(oceanWind,0.,2.);
   float waveSpeed=.25+wind*.45;
   float shore=1.-smoothstep(.04,.85,oceanD);
   vec2 slope=vec2(0.);
   if(footprint<3.){
    // Explicit gradients keep mip selection stable inside the LOD branch.
    // Both scales have an integer number of repeats per 1000-unit anchor.
    vec2 n1=textureGrad(oceanNormals,oceanLocal*.19+vec2(.021,.009)*oceanTime*waveSpeed,oceanDx*.19,oceanDy*.19).xy*2.-1.;
    vec2 n2=textureGrad(oceanNormals,oceanLocal*.37+vec2(-.016,.027)*oceanTime*waveSpeed,oceanDx*.37,oceanDy*.37).yx*2.-1.;
    slope=(n1*.75+n2*.45)*(.32+wind*.12)*detailFade;
    float ripples=n1.x+n2.y*.6;
    diffuseColor.rgb*=1.+ripples*.12*detailFade;
    // Interrupted, low-contrast shore foam rather than a continuous white rim.
    float foam=shore*shore*smoothstep(.025,.24,abs(ripples))*detailFade*.24;
    diffuseColor.rgb=mix(diffuseColor.rgb,oceanFoam,foam);
   }
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   roughnessFactor=clamp(.46+wind*.07+shore*.08,.46,.68);
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   float oceanUpFacing=dot(normal,normalize(mat3(viewMatrix)*vec3(0.,1.,0.)));
   float wallFacing=1.-smoothstep(.05,.75,abs(oceanUpFacing));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),wallFacing*distantWater*.48);
   normal=normalize(mix(normal,normalize(mat3(viewMatrix)*normalize(vec3(-slope.x,1.,-slope.y))),smoothstep(.3,.98,oceanUpFacing)));
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 oceanView=normalize(vViewPosition);
   float oceanFresnel=clamp((.02+.58*pow(1.-clamp(dot(normal,oceanView),0.,1.),5.))*oceanReflection,0.,.98);
   vec3 reflected=inverseTransformDirection(reflect(-oceanView,normal),viewMatrix);
   vec3 reflectedSky=mix(oceanHorizon,oceanZenith,smoothstep(0.,.85,max(0.,reflected.y)))*(.10+.90*clamp(oceanDay,0.,1.));
   float opticalPath=mix(oceanD,min(oceanD,.55),wallFacing)/max(.30,abs(dot(normal,oceanView)));
   float clarity=exp(-.32*opticalPath);
   float interfaceReflect=oceanFresnel*smoothstep(.0,.5,oceanUpFacing)*(1.-.30*distantWater)*(1.-oceanImmersed)*(oceanFaceClass>.5&&gl_FrontFacing?1.:0.);
   // Late water draw: read the opaque landscape already rendered at this
   // pixel. No mirrored camera, raymarch through world geometry or CPU readback.
   if(oceanSceneReady>.5){
    vec3 background=texture2D(oceanSceneColor,gl_FragCoord.xy/oceanSceneSize).rgb;
    vec3 attenuated=background*exp(-vec3(.34,.13,.075)*min(opticalPath,10.));
    float through=mix(.78*clarity*(1.-interfaceReflect),.88,oceanImmersed);
    outgoingLight=mix(outgoingLight,mix(attenuated,background,oceanImmersed*.8),through);
   }else if(oceanTransmissionMode>1.5){
    diffuseColor.a=clamp(.14+.72*(1.-clarity)+.35*interfaceReflect,.12,.96);
    diffuseColor.a=mix(diffuseColor.a,.16,oceanImmersed);
   }
   outgoingLight=mix(outgoingLight,reflectedSky,interfaceReflect);
   if(oceanUpFacing<-.5&&oceanImmersed<.5&&oceanSceneReady<.5)outgoingLight=mix(outgoingLight,oceanDeep*.52,.55);
   #include <opaque_fragment>
  `);
  // The opaque water writes a private coverage tag only into the SSR source target.
  // The final display pass always restores opaque alpha.
  shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`#include <colorspace_fragment>\n   if(oceanSSRMask>.5){gl_FragColor.a=.4375; if(oceanFaceClass>.5&&gl_FrontFacing&&oceanUpFacing>.25){gl_FragColor.a=oceanFaceClass>1.5&&abs(oceanSurfaceLevel-oceanSSRPlanes.x)<.002?.0625:oceanFaceClass>1.5&&abs(oceanSurfaceLevel-oceanSSRPlanes.y)<.002?.25:.375;}}`);
  shader.fragmentShader=shader.fragmentShader.replace('gridLine*tacticalGrid*0.35','0.0');
 };
 m.customProgramCacheKey=()=> 'brumes-ocean-calm-v4-screen-reflection-v10';return m;
}

export function configureNaturalWaterRendering(water,mode,immersed=false){
 const u=water.userData.oceanUniforms;
 const capture=mode==='capture',blend=mode==='blend';
 const transparent=capture||blend,depthWrite=!blend,blending=capture?T.NoBlending:T.NormalBlending;
 if(water.transparent!==transparent||water.depthWrite!==depthWrite||water.blending!==blending){
  water.transparent=transparent;water.depthWrite=depthWrite;water.blending=blending;water.forceSinglePass=true;water.needsUpdate=true;
 }
 u.oceanTransmissionMode.value=capture?1:blend?2:0;
 u.oceanImmersed.value=immersed?1:0;
}
