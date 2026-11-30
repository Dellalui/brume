// A single tileable RGBA atlas for the voxel forest. No new geometry, no
// translucent sorting, and exactly the same cutout in colour and shadows.
import {foliageMipmaps} from './foliage-cards.mjs';
export const VOXEL_LEAF_ALPHA_TEST=.40,VOXEL_LEAF_TEXTURE_SIZE=512;
export const isVoxelFoliage=kind=>kind==='treeleaves'||kind==='darktreeleaves';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function voxelFoliagePixels(size=VOXEL_LEAF_TEXTURE_SIZE){
 const pixels=new Uint8Array(size*size*4);
 for(let i=0;i<pixels.length;i+=4)pixels[i]=pixels[i+1]=pixels[i+2]=225;
 let seed=0x79abde31;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const aa=1.2/size,wrap=n=>(n%size+size)%size;
 function leaf(cx,cy,angle,length,width){
  const co=Math.cos(angle),si=Math.sin(angle),radius=length+width,shade=.82+random()*.18,phase=random()*Math.PI*2;
  for(let y=Math.floor((cy-radius-aa)*size);y<Math.ceil((cy+radius+aa)*size);y++)for(let x=Math.floor((cx-radius-aa)*size);x<Math.ceil((cx+radius+aa)*size);x++){
   const px=(x+.5)/size-cx,py=(y+.5)/size-cy,u=(px*co+py*si)/length,v=(-px*si+py*co)/width;
   if(Math.abs(u)>1+aa/length)continue;
   const edge=Math.pow(Math.max(0,1-u*u),.72)*(1+.07*Math.sin(u*18+phase));
   const distance=Math.min((1-Math.abs(u))*length,(edge-Math.abs(v))*width);
   const a=Math.round(clamp(distance/aa+.5,0,1)*255),i=(wrap(y)*size+wrap(x))*4;
   if(!a||a<pixels[i+3])continue;
   const midrib=1-.045*Math.exp(-Math.abs(v)*27),veins=1-.025*Math.exp(-Math.abs(Math.sin(u*19+Math.abs(v)*5))*18);
   const value=Math.round(clamp(shade*midrib*veins*(.92+.08*(1-clamp(Math.abs(v),0,1))),.55,1)*255);
   pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=a;
  }
 }
 // Overlapping asymmetric sprays, not a regular lattice of individual
 // leaves. Broader gaps break up the outline of the voxel crown.
 for(let i=0;i<50;i++){
  const cx=random(),cy=random(),angle=random()*Math.PI*2,spread=.045+random()*.045;
  const count=7+Math.floor(random()*6);
  for(let j=0;j<count;j++){
   const a=angle+j*2.399963+(random()-.5)*.8,r=spread*Math.sqrt((j+.6)/count);
   leaf(cx+Math.cos(a)*r,cy+Math.sin(a)*r,a+(random()-.5)*1.6,.035+random()*.027,.013+random()*.012);
  }
 }
 for(let i=0;i<110;i++)leaf(random(),random(),random()*Math.PI*2,.021+random()*.025,.011+random()*.01);
 return pixels;
}
const textures=new WeakMap(),patched=new WeakSet();
export function voxelFoliageTexture(T){
 if(textures.has(T))return textures.get(T);
 const size=VOXEL_LEAF_TEXTURE_SIZE,data=voxelFoliagePixels(size),tex=new T.DataTexture(data,size,size,T.RGBAFormat);
 tex.name='Brume / voxel leaf cutout';tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
 tex.mipmaps=foliageMipmaps(data,size,VOXEL_LEAF_ALPHA_TEST);tex.generateMipmaps=false;tex.needsUpdate=true;
 textures.set(T,tex);return tex;
}
// The same oblique projection is used on all six faces. There is no
// axis switch or one-block restart. These coefficients and the warp are
// periodic over 64 blocks so local origins are interchangeable.
export function voxelLeafUV(x,y,z){
 const t=Math.PI/8;
 return [(x-z)*.3125+Math.sin((x+2*y-z)*t)*.085,(x+z-2*y)*.1875+Math.sin((-2*x+y+z)*t)*.085];
}
export function patchVoxelFoliageShader(shader,lit=false){
 shader.vertexShader='varying vec3 brumesLeafPosition;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec3 leafLocal=transformed,leafTranslation=mod(modelMatrix[3].xyz,64.0);
 #ifdef USE_INSTANCING
 leafLocal=mat3(instanceMatrix)*leafLocal;
 leafTranslation+=mat3(modelMatrix)*instanceMatrix[3].xyz;
 #endif
 // Reduce the anchor before adding the local instance translation.
 // Periodic coefficients preserve texture continuity across sectors.
 brumesLeafPosition=mat3(modelMatrix)*leafLocal+mod(leafTranslation,64.0);
 `);
 shader.fragmentShader='varying vec3 brumesLeafPosition;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
 #ifdef USE_MAP
 vec3 p=brumesLeafPosition;
 vec2 leafUV=vec2((p.x-p.z)*0.3125,(p.x+p.z-2.0*p.y)*0.1875);
 leafUV+=0.085*sin(vec2(p.x+2.0*p.y-p.z,-2.0*p.x+p.y+p.z)*0.392699081698724);
 diffuseColor*=texture2D(map,leafUV);
 #endif
 `);
 // Soft transmitted sky light on the undersides of thin leaves. It follows
 // actual hemisphere intensity, including night, and never changes depth,
 // cutout coverage or the shadow map. Do not make the canopy emissive.
 if(lit)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 #if NUM_HEMI_LIGHTS > 0
 vec3 brumesLeafUp=normalize(mat3(viewMatrix)*vec3(0.0,1.0,0.0));
 float brumesLeafUnder=1.0-smoothstep(-0.85,0.5,dot(normal,brumesLeafUp));
 for(int leafLight=0;leafLight<NUM_HEMI_LIGHTS;leafLight++){
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*hemisphereLights[leafLight].skyColor*(0.36*brumesLeafUnder*RECIPROCAL_PI);
 }
 #endif
 `);
}
export function applyVoxelFoliage(T,material){
 material.map=voxelFoliageTexture(T);material.alphaTest=VOXEL_LEAF_ALPHA_TEST;
 material.userData.voxelFoliageCutout=true;
 if(patched.has(material))return material;
 patched.add(material);
 const before=material.onBeforeCompile,key=material.customProgramCacheKey.call(material);
 material.onBeforeCompile=function(shader,renderer){before?.call(this,shader,renderer);patchVoxelFoliageShader(shader,material.isMeshStandardMaterial===true);};
 material.customProgramCacheKey=()=>key+'|voxel-foliage-cutout-v2';material.needsUpdate=true;
 return material;
}
export function createVoxelFoliageShadows(T){
 const depth=applyVoxelFoliage(T,new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}));
 const distance=applyVoxelFoliage(T,new T.MeshDistanceMaterial({side:T.DoubleSide}));
 return {depth,distance,attach(mesh){mesh.customDepthMaterial=depth;mesh.customDistanceMaterial=distance;},dispose(){depth.dispose();distance.dispose();}};
}
