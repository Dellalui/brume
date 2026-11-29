import * as T from './vendor/three.module.min.js';
import {normalizeWaterDecor,normalizeWaterReflectionSharpness} from './render-detail.mjs';
import {WATER_REFLECTION_PROFILES,reflectionSurface} from './water-reflection.mjs';

// One main-camera color/depth capture. No mirrored camera, no second
// geometry pass. Only tagged natural-water fragments search screen depth.
export const SSR_STEPS=Object.freeze({soft:16,balanced:24,mirror:40,extreme:64});
export const SSR_DISTANCE=Object.freeze({soft:48,balanced:96,mirror:160,extreme:256});
const vertex=`varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export const screenWaterFragment=`
varying vec2 vUv;
uniform sampler2D sceneColor,sceneDepth,oceanNormals;
uniform mat4 sceneProjection,sceneInverseProjection;
uniform mat3 viewToWorld;
uniform vec3 waterUp;
uniform vec2 resolution,worldAnchor;
uniform float nearClip,farClip,planeOffset,time,wind,intensity,reflectionMix,reflectionFloor,distortion,blur,maxDistance;
uniform int steps;
vec3 unprojectDepth(vec2 uv,float d){
 vec4 p=sceneInverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;
}
float linearDepth(float d){return nearClip*farClip/(farClip-(farClip-nearClip)*d);}
vec2 projectPoint(vec4 p){return p.xy/p.w*.5+.5;}
float screenEdge(vec2 uv){return min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));}
vec3 rayPoint(vec3 q0,vec3 q1,float k0,float k1,float t){return mix(q0,q1,t)/mix(k0,k1,t);}
bool validHit(vec2 uv,float depth,vec3 origin){
 if(depth>=.9999999||screenEdge(uv)<=.001)return false;
 // Reject water itself, submerged geometry, and the sky. World height
 // is relative to the ray origin, avoiding large map-coordinate errors.
 return dot(unprojectDepth(uv,depth)-origin,waterUp)>.045;
}
vec4 traceReflection(vec3 origin,vec3 direction){
 if(dot(direction,waterUp)<=.003)return vec4(0.);
 vec3 start=origin+waterUp*.055+direction*.045;
 float distanceLimit=maxDistance;
 if(direction.z>0.)distanceLimit=min(distanceLimit,(-nearClip*1.02-start.z)/direction.z);
 if(distanceLimit<.08)return vec4(0.);
 vec3 end=start+direction*distanceLimit;
 vec4 c0=sceneProjection*vec4(start,1.),c1=sceneProjection*vec4(end,1.);
 if(c0.w<=0.||c1.w<=0.)return vec4(0.);
 vec2 a=projectPoint(c0),b=projectPoint(c1),delta=b-a;
 // Clip the projected segment to the screen before distributing samples.
 float limit=1.;
 if(delta.x>0.)limit=min(limit,(.998-a.x)/delta.x);else if(delta.x<0.)limit=min(limit,(.002-a.x)/delta.x);
 if(delta.y>0.)limit=min(limit,(.998-a.y)/delta.y);else if(delta.y<0.)limit=min(limit,(.002-a.y)/delta.y);
 if(limit<=0.)return vec4(0.);
 vec2 span=abs(delta*limit*resolution);
 float count=min(float(steps),max(1.,ceil(max(span.x,span.y))));
 float k0=1./c0.w,k1=1./c1.w;
 vec3 q0=start*k0,q1=end*k1;
 float previous=0.;
 for(int i=0;i<64;i++){
  if(float(i)>=count)break;
  float t=limit*(float(i)+1.)/count;
  vec2 uv=a+delta*t;
  float d=texture2D(sceneDepth,uv).r;
  if(d<.9999999){
   vec3 point=rayPoint(q0,q1,k0,k1,t);
   float z=linearDepth(d),error=-point.z-z,thickness=clamp(z*.012,.12,1.8);
   float priorZ=-rayPoint(q0,q1,k0,k1,previous).z;
   // Refine a crossing instead of returning a whole coarse ray step.
   if(error>=-.025&&(error<=thickness||priorZ<z+thickness)&&validHit(uv,d,origin)){
    float lo=previous,hi=t;
    for(int j=0;j<4;j++){
     float mid=(lo+hi)*.5;vec2 at=a+delta*mid;float md=texture2D(sceneDepth,at).r;
     if(md>=.9999999||!validHit(at,md,origin)||-rayPoint(q0,q1,k0,k1,mid).z<linearDepth(md))lo=mid;else hi=mid;
    }
    vec2 hit=a+delta*hi;float hd=texture2D(sceneDepth,hit).r;
    vec3 hp=rayPoint(q0,q1,k0,k1,hi);float hz=linearDepth(hd);
    float he=-hp.z-hz,ht=clamp(hz*.012,.12,1.8);
    if(validHit(hit,hd,origin)&&he>=-.04&&he<=ht){
     float confidence=smoothstep(.005,.11,screenEdge(hit))*(1.-smoothstep(.55,1.,length(hp-origin)/maxDistance));
     confidence*=1.-smoothstep(ht*.55,ht,max(he,0.));
     vec3 col=texture2D(sceneColor,hit).rgb;
     if(blur>.01){
      vec2 stepUV=vec2(blur)/resolution;
      // Keep filter taps on the same depth surface to avoid bleeding sky
      // or water colors across the silhouette of a reflected object.
      vec3 total=col*2.;float weight=2.;
      for(int j=0;j<4;j++){
       vec2 offset=j==0?vec2(stepUV.x,0.):j==1?vec2(-stepUV.x,0.):j==2?vec2(0.,stepUV.y):vec2(0.,-stepUV.y);
       vec2 sampleUV=clamp(hit+offset,vec2(.001),vec2(.999));float sd=texture2D(sceneDepth,sampleUV).r;
       if(validHit(sampleUV,sd,origin)&&abs(linearDepth(sd)-hz)<max(.25,hz*.025)){total+=texture2D(sceneColor,sampleUV).rgb;weight+=1.;}
      }
      col=total/weight;
     }
     return vec4(col,confidence);
    }
   }
  }
  previous=t;
 }
 return vec4(0.);
}
void main(){
 vec4 base=texture2D(sceneColor,vUv);
 float d=texture2D(sceneDepth,vUv).r;
 vec3 col=base.rgb;
 float mask=clamp(1.-base.a,0.,1.);
 // Non-water pixels only perform the final copy. The height guard rejects
 // other translucent effects, including objects against a clear sky.
 if(mask>.01&&d<.9999999){
  vec3 p=unprojectDepth(vUv,d);
  float error=abs(dot(p,waterUp)+planeOffset);
  if(error<max(.025,-p.z*.00012)){
   vec3 worldRelative=viewToWorld*p;
   vec2 local=worldAnchor+worldRelative.xz;
   float waveSpeed=.25+clamp(wind,0.,2.)*.45;
   float footprint=max(.001,2.*(-p.z)/(sceneProjection[1][1]*resolution.y));
   float lod=clamp(log2(max(1.,footprint*24.)),0.,6.);
   vec2 n1=textureLod(oceanNormals,local*.19+vec2(.021,.009)*time*waveSpeed,lod).xy*2.-1.;
   vec2 n2=textureLod(oceanNormals,local*.37+vec2(-.016,.027)*time*waveSpeed,lod).yx*2.-1.;
   vec2 slope=(n1*.75+n2*.45)*(.32+clamp(wind,0.,2.)*.12)*clamp(distortion/.025,0.,1.5);
   vec3 n=normalize(transpose(viewToWorld)*normalize(vec3(-slope.x,1.,-slope.y)));
   vec3 direction=reflect(normalize(p),n);
   float fresnel=clamp(max(.02+.58*pow(1.-clamp(dot(n,normalize(-p)),0.,1.),5.),reflectionFloor)*intensity,0.,.98);
   if(fresnel>.005){
    vec4 hit=traceReflection(p,direction);
    col=mix(col,hit.rgb,clamp(mask*hit.a*reflectionMix*fresnel,0.,1.));
   }
  }
 }
 gl_FragColor=vec4(col,1.);
 gl_FragDepth=d;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function createScreenWaterPass(water){
 const ocean=water.userData.oceanUniforms,frustum=new T.Frustum(),pv=new T.Matrix4(),size=new T.Vector2(),camera=new T.Camera(),scene=new T.Scene();
 const uniforms={sceneColor:{value:null},sceneDepth:{value:null},oceanNormals:ocean.oceanNormals,sceneProjection:{value:new T.Matrix4()},sceneInverseProjection:{value:new T.Matrix4()},viewToWorld:{value:new T.Matrix3()},waterUp:{value:new T.Vector3()},resolution:{value:new T.Vector2(1,1)},worldAnchor:{value:new T.Vector2()},nearClip:{value:.1},farClip:{value:100},planeOffset:{value:0},time:ocean.oceanTime,wind:ocean.oceanWind,intensity:ocean.oceanReflection,reflectionMix:{value:0},reflectionFloor:{value:0},distortion:{value:0},blur:{value:0},maxDistance:{value:48},steps:{value:16}};
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:screenWaterFragment,depthTest:true,depthFunc:T.AlwaysDepth,depthWrite:true,transparent:false,toneMapped:true});
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
 let target=null,worldRenders=0,composites=0,steps=0,width=0,height=0,unsupported=0;
 function release(){target?.dispose();target=null;uniforms.sceneColor.value=uniforms.sceneDepth.value=null;ocean.oceanSSRMask.value=0;}
 function render(gpu,world,main,{mode='off',sharpness='auto',waterGroups=[]}={}){
  worldRenders=composites=steps=width=height=unsupported=0;
  const profile=WATER_REFLECTION_PROFILES[normalizeWaterDecor(mode)];
  const fallback=()=>{if(target)release();ocean.oceanSSRMask.value=0;gpu.render(world,main);worldRenders=1;return false;};
  if(!profile||!gpu?.isWebGLRenderer||!main?.isPerspectiveCamera||main.position.y<=.052||ocean.oceanReflection.value<=0)return fallback();
  if(gpu.capabilities?.logarithmicDepthBuffer||gpu.capabilities?.reverseDepthBuffer||!gpu.extensions.has('EXT_color_buffer_float')){unsupported=1;return fallback();}
  main.updateMatrixWorld(true);pv.multiplyMatrices(main.projectionMatrix,main.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  let visible=false;
  for(const g of waterGroups){if(!g?.visible)continue;for(const m of g.children){if(m.visible&&m.userData.naturalWater){m.updateWorldMatrix(true,false);if(frustum.intersectsObject(m)){visible=true;break}}}if(visible)break;}
  if(!visible)return fallback();
  const prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0;
  if(prior)size.set(prior.width,prior.height);else gpu.getDrawingBufferSize(size);
  const w=Math.floor(size.x),h=Math.floor(size.y);
  if(w<1||h<1||w>gpu.capabilities.maxTextureSize||h>gpu.capabilities.maxTextureSize){unsupported=1;return fallback();}
  const samples=gpu.getContext().getContextAttributes()?.antialias?Math.min(4,gpu.capabilities.maxSamples||0):0;
  if(!target||target.width!==w||target.height!==h||target.samples!==samples){
   release();
   const depth=new T.DepthTexture(w,h,T.UnsignedIntType);depth.minFilter=depth.magFilter=T.NearestFilter;
   target=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthTexture:depth,depthBuffer:true,stencilBuffer:false,samples});
   target.texture.name='SSR - image principale HDR';target.texture.generateMipmaps=false;
  }
  const style=reflectionSurface(profile,normalizeWaterReflectionSharpness(sharpness));
  const u=uniforms;u.sceneColor.value=target.texture;u.sceneDepth.value=target.depthTexture;u.sceneProjection.value.copy(main.projectionMatrix);u.sceneInverseProjection.value.copy(main.projectionMatrixInverse);
  u.viewToWorld.value.setFromMatrix4(main.matrixWorld);u.waterUp.value.set(0,1,0).transformDirection(main.matrixWorldInverse);
  const eye=main.getWorldPosition(new T.Vector3());u.worldAnchor.value.set(eye.x-Math.floor(eye.x/1000)*1000,eye.z-Math.floor(eye.z/1000)*1000);
  u.nearClip.value=main.near;u.farClip.value=main.far;u.planeOffset.value=eye.y-.002;u.resolution.value.set(w,h);
  u.reflectionMix.value=profile.mix;u.reflectionFloor.value=profile.floor;u.distortion.value=style.distortion;u.blur.value=style.blur;u.maxDistance.value=SSR_DISTANCE[mode];u.steps.value=SSR_STEPS[mode];
  const auto=gpu.autoClear,infoAuto=gpu.info.autoReset;
  try{
   if(infoAuto)gpu.info.reset();gpu.info.autoReset=false;
   // The main scene is shaded exactly once, in linear HDR. The private
   // alpha coverage tag identifies natural water in the resolved image.
   ocean.oceanSSRMask.value=1;gpu.autoClear=true;gpu.setRenderTarget(target);gpu.render(world,main);worldRenders=1;
   ocean.oceanSSRMask.value=0;gpu.setRenderTarget(prior,face,mip);gpu.autoClear=false;gpu.render(scene,camera);composites=1;
   steps=u.steps.value;width=w;height=h;return true;
  }finally{
   ocean.oceanSSRMask.value=0;gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;gpu.info.autoReset=infoAuto;
  }
 }
 return {render,dispose(){release();geometry.dispose();material.dispose();},stats:()=>({waterSSRWorldRenders:worldRenders,waterSSRComposites:composites,waterSSRSteps:steps,waterSSRWidth:width,waterSSRHeight:height,waterSSRUnsupported:unsupported})};
}
