import * as T from './vendor/three.module.min.js';
// Shared uniforms are enabled exclusively during a destination draw.
// Reconstruct the fragment position in view space from the raster depth,
// so instancing, skinning, displaced terrain and custom shaders retain their
// existing vertex path. WebGL2 standard depth is required (Brume's renderer).
const uniforms={
 riftClipMode:{value:0},riftClipCenter:{value:new T.Vector3()},
 riftClipRadius2:{value:0},riftClipViewport:{value:new T.Vector2()},
 riftClipInverse:{value:new T.Matrix4()}
};
const installed=new WeakSet();
const main=/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/;
const declarations=`
uniform highp float riftClipMode,riftClipRadius2;
uniform highp vec3 riftClipCenter;
uniform highp vec2 riftClipViewport;
uniform highp mat4 riftClipInverse;
`;
const body=`
 if(riftClipMode!=0.0){
  highp vec3 ndc=vec3(gl_FragCoord.xy/riftClipViewport*2.0-1.0,gl_FragCoord.z*2.0-1.0);
  highp vec4 pos=riftClipInverse*vec4(ndc,1.0);
  highp vec3 relative=pos.xyz/pos.w-riftClipCenter;
  highp float d2=dot(relative,relative);
  if(riftClipMode==2.0){
   highp vec3 p=pos.xyz/pos.w,dir=normalize(p);highp float along=dot(dir,riftClipCenter),disc=along*along-dot(riftClipCenter,riftClipCenter)+riftClipRadius2;
   if(disc<0.0||length(p)<along-sqrt(max(0.0,disc)))discard;
  }else if((d2-riftClipRadius2)*riftClipMode<0.0)discard;
 }
`;
export function injectRiftSphereClip(source){
 if(!main.test(source))return null;
 return source.replace(main,match=>declarations+match+body);
}
export function installRiftSphereClip(material){
 if(!material||installed.has(material))return;
 const original=material.onBeforeCompile,originalKey=material.customProgramCacheKey;
 const defaultKey=T.Material.prototype.customProgramCacheKey;
 const base=originalKey===defaultKey?original?.toString()||'':null;
 material.onBeforeCompile=function(shader,renderer){
  original?.call(this,shader,renderer);
  const fragment=injectRiftSphereClip(shader.fragmentShader);
  if(fragment===null)throw Error('Rift clip: missing fragment entry point');
  Object.assign(shader.uniforms,uniforms);shader.fragmentShader=fragment;
 };
 material.customProgramCacheKey=function(){return (base??originalKey?.call(this)??'')+'|rift-sphere-clip-v1';};
 installed.add(material);material.needsUpdate=true;
}
export function renderRiftSphereClip(renderer,scene,camera,center,radius,inside,width,height,throughExterior=false,sky=null){
 if(uniforms.riftClipMode.value!==0)throw Error('Nested spherical clip');
 // The renderer's automatically generated background is intentionally not
 // patched. It supplies the sky where no destination geometry is present.
 scene.traverseVisible(node=>{
  if(node===sky||!node.material)return;
  for(const material of Array.isArray(node.material)?node.material:[node.material])installRiftSphereClip(material);
 });
 uniforms.riftClipCenter.value.copy(center).applyMatrix4(camera.matrixWorldInverse);
 uniforms.riftClipRadius2.value=radius*radius;
 uniforms.riftClipViewport.value.set(width,height);
 uniforms.riftClipInverse.value.copy(camera.projectionMatrixInverse);
 uniforms.riftClipMode.value=inside?1:throughExterior?2:-1;
 try{renderer.render(scene,camera);}
 finally{uniforms.riftClipMode.value=0;}
}
