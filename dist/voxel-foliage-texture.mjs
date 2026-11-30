// A single tileable RGBA atlas for the voxel forest. No new geometry, no
// translucent sorting, and exactly the same cutout in colour and shadows.
import {foliageMipmaps} from './foliage-cards.mjs';
export const VOXEL_LEAF_ALPHA_TEST=.40,VOXEL_LEAF_TEXTURE_SIZE=256;
export const isVoxelFoliage=kind=>kind==='treeleaves'||kind==='darktreeleaves';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function voxelFoliagePixels(size=VOXEL_LEAF_TEXTURE_SIZE){
 const pixels=new Uint8Array(size*size*4);
 for(let i=0;i<pixels.length;i+=4)pixels[i]=pixels[i+1]=pixels[i+2]=225;
 let seed=0x68de21f;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const aa=1.2/size,wrap=n=>(n%size+size)%size;
 function leaf(cx,cy,angle,length,width){
  const co=Math.cos(angle),si=Math.sin(angle),radius=length+width,shade=.78+random()*.22,phase=random()*Math.PI*2;
  for(let y=Math.floor((cy-radius-aa)*size);y<Math.ceil((cy+radius+aa)*size);y++)for(let x=Math.floor((cx-radius-aa)*size);x<Math.ceil((cx+radius+aa)*size);x++){
   const px=(x+.5)/size-cx,py=(y+.5)/size-cy,u=(px*co+py*si)/length,v=(-px*si+py*co)/width;
   if(Math.abs(u)>1+aa/length)continue;
   const edge=Math.pow(Math.max(0,1-u*u),.72)*(1+.07*Math.sin(u*18+phase));
   const distance=Math.min((1-Math.abs(u))*length,(edge-Math.abs(v))*width);
   const a=Math.round(clamp(distance/aa+.5,0,1)*255),i=(wrap(y)*size+wrap(x))*4;
   if(!a||a<pixels[i+3])continue;
   const midrib=1-.07*Math.exp(-Math.abs(v)*27),veins=1-.035*Math.exp(-Math.abs(Math.sin(u*19+Math.abs(v)*5))*18);
   const value=Math.round(clamp(shade*midrib*veins*(.92+.08*(1-clamp(Math.abs(v),0,1))),.55,1)*255);
   pixels[i]=pixels[i+1]=pixels[i+2]=value;pixels[i+3]=a;
  }
 }
 // Jittered layered leaf sprays; stamp across the tile boundary instead of
 // cropping, so greedy faces and adjacent sectors never expose a seam.
 for(let y=0;y<7;y++)for(let x=0;x<7;x++)leaf((x+.5+(random()-.5)*.85)/7,(y+.5+(random()-.5)*.85)/7,random()*Math.PI*2,.11+random()*.035,.045+random()*.022);
 for(let i=0;i<16;i++)leaf(random(),random(),random()*Math.PI*2,.08+random()*.045,.04+random()*.025);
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
export function patchVoxelFoliageShader(shader){
 shader.vertexShader='varying vec3 brumesLeafPosition;\n'+shader.vertexShader;
 shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec3 leafLocal=transformed,leafTranslation=modelMatrix[3].xyz;
 #ifdef USE_INSTANCING
 leafLocal=mat3(instanceMatrix)*leafLocal;
 leafTranslation+=mat3(modelMatrix)*instanceMatrix[3].xyz;
 #endif
 // Preserve precision in large worlds; the repeat period is one block.
 brumesLeafPosition=mat3(modelMatrix)*leafLocal+mod(leafTranslation,1.0);
 `);
 shader.fragmentShader='varying vec3 brumesLeafPosition;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
 #ifdef USE_MAP
 vec3 leafNormal=abs(cross(dFdx(brumesLeafPosition),dFdy(brumesLeafPosition)));
 vec2 leafUV=leafNormal.y>=leafNormal.x&&leafNormal.y>=leafNormal.z?brumesLeafPosition.xz:leafNormal.x>=leafNormal.z?brumesLeafPosition.zy:brumesLeafPosition.xy;
 diffuseColor*=texture2D(map,leafUV);
 #endif
 `);
}
export function applyVoxelFoliage(T,material){
 material.map=voxelFoliageTexture(T);material.alphaTest=VOXEL_LEAF_ALPHA_TEST;
 material.userData.voxelFoliageCutout=true;
 if(patched.has(material))return material;
 patched.add(material);
 const before=material.onBeforeCompile,key=material.customProgramCacheKey.call(material);
 material.onBeforeCompile=function(shader,renderer){before?.call(this,shader,renderer);patchVoxelFoliageShader(shader);};
 material.customProgramCacheKey=()=>key+'|voxel-foliage-cutout-v1';material.needsUpdate=true;
 return material;
}
export function createVoxelFoliageShadows(T){
 const depth=applyVoxelFoliage(T,new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}));
 const distance=applyVoxelFoliage(T,new T.MeshDistanceMaterial({side:T.DoubleSide}));
 return {depth,distance,attach(mesh){mesh.customDepthMaterial=depth;mesh.customDistanceMaterial=distance;},dispose(){depth.dispose();distance.dispose();}};
}
