import {withWaterForegroundGroups,visibleAuraGroups,createWaterAuraDepth,copyWaterOpaqueDepth,drawWaterAuraOverlay} from './water-render-order.mjs';
import {reflectedWaterCamera,reflectionViewTransform} from './water-planar-reflection.mjs';
import {configureNaturalWaterRendering} from './natural-water.mjs';
import * as T from './vendor/three.module.min.js';
import {normalizeWaterDecor,normalizeWaterReflectionSharpness,normalizeWaterReflectionMethod} from './render-detail.mjs';
import {WATER_REFLECTION_PROFILES,reflectionSurface,reflectionPixelBudget,NATURAL_WATER_LEVELS} from './water-reflection.mjs';

// SSR and SSPR use only the main color/depth capture. The separate
// planar technique adds bounded reflected views for off-screen geometry.
export const SSR_STEPS=Object.freeze({soft:16,balanced:24,mirror:40,extreme:64});
export const SSR_DISTANCE=Object.freeze({soft:48,balanced:96,mirror:160,extreme:256});
// Stable numeric counters are retained by the existing performance trace.
export const SCREEN_WATER_STATUS=Object.freeze({off:0,active:1,camera:2,noWater:3,depthMode:4,size:5,intensity:6,renderer:7,immersed:8});
export function screenWaterStatusLabel(code,method='sspr'){
 return ['désactivés',method==='planar'?'Miroir hors champ actif':method==='ssr-ray'?'SSR actif':'SSPR actif','caméra incompatible','eau hors champ','profondeur incompatible','tampon incompatible','intensité nulle','WebGL indisponible','immersion'][code]||'non initialisés';
}
const vertex=`varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
// Forward projection of visible pixels onto their virtual position below
// the water plane. Raster depth selects the nearest reflected sample.
// Instancing a single point avoids a CPU pixel grid and compute shaders.
export const projectionVertex=`
uniform highp sampler2D sceneColor,sceneDepth;
uniform mat4 sceneProjection,sceneInverseProjection;
uniform vec3 waterUp;
uniform float planeOffset;
uniform vec2 projectionSize;
varying vec4 sampleColor;
void main(){
 int i=gl_InstanceID,cols=int(projectionSize.x);
 ivec2 cell=ivec2(i%cols,i/cols);
 vec2 uv=(vec2(cell)+.5)/projectionSize;
 ivec2 source=clamp(ivec2(uv*vec2(textureSize(sceneDepth,0))),ivec2(0),textureSize(sceneDepth,0)-1);
 uv=(vec2(source)+.5)/vec2(textureSize(sceneDepth,0));
 float depth=texelFetch(sceneDepth,source,0).r;
 gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;sampleColor=vec4(0.);
 if(depth>=.9999999)return;
 vec4 p=sceneInverseProjection*vec4(uv*2.-1.,depth*2.-1.,1.);
 vec3 positionVS=p.xyz/p.w;
 float height=dot(positionVS,waterUp)+planeOffset;
 if(height<.045)return;
 vec4 projected=sceneProjection*vec4(positionVS-2.*height*waterUp,1.);
 if(projected.w<=0.||abs(projected.z)>projected.w)return;
 vec2 xy=projected.xy/projected.w;
 if(any(greaterThan(abs(xy),vec2(1.015))))return;
 vec4 color=texelFetch(sceneColor,source,0);
 // Both sea and inland water carry an alpha tag below .5.
 if(color.a<.5)return;
 float edge=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
 float confidence=smoothstep(.002,.065,edge)*smoothstep(.045,.16,height)*color.a;
 if(confidence<.005)return;
 sampleColor=vec4(color.rgb*confidence,confidence);
 gl_Position=projected;gl_PointSize=2.5;
}`;
const projectionFragment=`varying vec4 sampleColor;void main(){gl_FragColor=sampleColor;}`;
export const screenWaterFragment=`
varying vec2 vUv;
uniform highp sampler2D sceneColor,sceneDepth;
uniform sampler2D oceanNormals,projectedColor,projectedInlandColor,mirrorColor0,mirrorColor1;
uniform vec2 projectedTexel,projectedPlanes,planeOffsets,mirrorPlanes,mirrorTexel;
uniform mat4 mirrorMatrix0,mirrorMatrix1;
uniform int useProjection,genericSteps;
uniform mat4 sceneProjection,sceneInverseProjection;
uniform mat3 viewToWorld;
uniform vec3 waterUp;
uniform vec2 resolution,worldAnchor;
uniform float nearClip,farClip,time,wind,intensity,reflectionMix,reflectionFloor,distortion,blur,maxDistance;
uniform int steps;
uniform float mediumDensity,mediumTop,mediumBottom;
uniform vec3 mediumColor;
uniform vec4 mediumBounds;
vec3 unprojectDepth(vec2 uv,float d){
 vec4 p=sceneInverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;
}
// Analytic intersection with the water plane, rather than reconstructing
// water height from a quantized depth value near the far end of the frustum.
// This is accurate even with near=.05, far=3000 and distant horizontal water.
bool waterPoint(vec2 uv,float d,float planeOffset,out vec3 point){
 vec3 ray=unprojectDepth(uv,0.);
 float vertical=dot(ray,waterUp);
 if(vertical>=-1e-8)return false;
 point=ray*(-planeOffset/vertical);
 vec4 clip=sceneProjection*vec4(point,1.);
 if(clip.w<=0.)return false;
 float expected=clip.z/clip.w*.5+.5;
 // Keep the established close-range test as well. The raw-depth
 // comparison is particularly useful for the quantized distant surface.
 if(abs(expected-d)<.00000065)return true;
 vec3 reconstructed=unprojectDepth(uv,d);
 if(abs(dot(reconstructed,waterUp)+planeOffset)<max(.025,-reconstructed.z*.00012)){
  point=reconstructed;return true;
 }
 return false;
}
float linearDepth(float d){return nearClip*farClip/(farClip-(farClip-nearClip)*d);}
vec2 projectPoint(vec4 p){return p.xy/p.w*.5+.5;}
float screenEdge(vec2 uv){return min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));}
vec3 rayPoint(vec3 q0,vec3 q1,float k0,float k1,float t){return mix(q0,q1,t)/mix(k0,k1,t);}
bool validHit(vec2 uv,float depth,vec3 origin){
 if(depth>=.9999999||screenEdge(uv)<=.001)return false;
 // Water coverage is categorical, never interpolate tags across edges.
 ivec2 cell=clamp(ivec2(uv*resolution),ivec2(0),ivec2(resolution)-1);
 if(texelFetch(sceneColor,cell,0).a<.5)return false;
 // Reject water itself, submerged geometry, and the sky. World height
 // is relative to the ray origin, avoiding large map-coordinate errors.
 return dot(unprojectDepth(uv,depth)-origin,waterUp)>.045;
}
vec4 traceReflection(vec3 origin,vec3 direction,int raySteps){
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
 float count=min(float(raySteps),max(1.,ceil(max(span.x,span.y))));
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
vec4 sampleProjected(vec2 uv,bool inland){return inland?texture2D(projectedInlandColor,uv):texture2D(projectedColor,uv);}
vec4 projectedReflection(vec2 uv,vec2 slope,bool inland){
 if((inland?projectedPlanes.y:projectedPlanes.x)<.5)return vec4(0.);
 vec2 at=uv+slope*distortion*.65;
 float edge=screenEdge(at);
 if(edge<=0.)return vec4(0.);
 vec4 result=sampleProjected(at,inland);
 // Premultiplied confidence prevents black halos. Fill small holes
 // from neighbouring valid samples, never from an unrelated scene.
 if(result.a<.92||blur>.01){
  vec2 stepUV=projectedTexel*max(1.,blur);
  vec4 neighbors=(sampleProjected(clamp(at+vec2(stepUV.x,0.),vec2(0.),vec2(1.)),inland)+
   sampleProjected(clamp(at-vec2(stepUV.x,0.),vec2(0.),vec2(1.)),inland)+
   sampleProjected(clamp(at+vec2(0.,stepUV.y),vec2(0.),vec2(1.)),inland)+
   sampleProjected(clamp(at-vec2(0.,stepUV.y),vec2(0.),vec2(1.)),inland))*.25;
  result=mix(result,neighbors,blur>.01?.5:1.-smoothstep(.05,.8,result.a));
 }
 if(result.a<.008)return vec4(0.);
 return vec4(result.rgb/max(result.a,.008),result.a*smoothstep(.0,.04,edge));
}
vec3 sampleMirror(vec2 uv,bool inland){return inland?texture2D(mirrorColor1,uv).rgb:texture2D(mirrorColor0,uv).rgb;}
vec4 planarReflection(vec3 p,vec2 slope,bool inland){
 vec4 clip=(inland?mirrorMatrix1:mirrorMatrix0)*vec4(p,1.);
 if(clip.w<=0.)return vec4(0.);
 vec2 uv=clip.xy/clip.w*.5+.5+slope*distortion*.65;
 float edge=screenEdge(uv);if(edge<=0.)return vec4(0.);
 vec3 col=sampleMirror(uv,inland);
 if(blur>.01){
  vec2 b=mirrorTexel*max(.5,blur);
  col=(col*2.+sampleMirror(clamp(uv+vec2(b.x,0.),0.,1.),inland)+sampleMirror(clamp(uv-vec2(b.x,0.),0.,1.),inland)+sampleMirror(clamp(uv+vec2(0.,b.y),0.,1.),inland)+sampleMirror(clamp(uv-vec2(0.,b.y),0.,1.),inland))/6.;
 }
 return vec4(col,smoothstep(0.,.018,edge));
}
// Recover the local tangent plane from neighbouring depth samples for
// sloping water. Do not cross shorelines or unrelated depth discontinuities.
bool waterNeighbour(ivec2 cell,vec3 p,float footprint,out vec3 q){
 if(any(lessThan(cell,ivec2(0)))||any(greaterThanEqual(cell,ivec2(resolution))))return false;
 float tag=texelFetch(sceneColor,cell,0).a;
 if(abs(tag-.0625)>.015&&abs(tag-.25)>.015&&abs(tag-.375)>.015)return false;
 float d=texelFetch(sceneDepth,cell,0).r;
 if(d>=.9999999)return false;
 q=unprojectDepth((vec2(cell)+.5)/resolution,d);
 return length(q-p)<max(.06,footprint*12.);
}
vec3 slopeNormal(vec2 uv,vec3 p,float footprint){
 ivec2 cell=ivec2(uv*resolution);
 vec3 q,dx,dy;
 if(waterNeighbour(cell+ivec2(1,0),p,footprint,q))dx=q-p;
 else if(waterNeighbour(cell-ivec2(1,0),p,footprint,q))dx=p-q;
 else return waterUp;
 if(waterNeighbour(cell+ivec2(0,1),p,footprint,q))dy=q-p;
 else if(waterNeighbour(cell-ivec2(0,1),p,footprint,q))dy=p-q;
 else return waterUp;
 vec3 raw=cross(dx,dy);float len=length(raw);
 if(len<1e-8)return waterUp;
 vec3 n=raw/len;
 if(dot(n,waterUp)<0.)n=-n;
 // Reject near-vertical disocclusion edges rather than reflecting terrain
 // as if a water pixel belonged to the neighbouring bank.
 return dot(n,waterUp)>.25?n:waterUp;
}
void main(){
 vec4 base=texture2D(sceneColor,vUv);
 float d=texture2D(sceneDepth,vUv).r;
 vec3 col=base.rgb;
 // The material tags the actual water plane in the source alpha.
 // Keep full reflection strength at both elevations.
 float tag=texelFetch(sceneColor,clamp(ivec2(vUv*resolution),ivec2(0),ivec2(resolution)-1),0).a;
 bool generic=abs(tag-.375)<.015;
 bool inland=abs(tag-.25)<.015;
 bool tagged=abs(tag-.0625)<.015||inland||generic;
 float planeOffset=inland?planeOffsets.y:planeOffsets.x;
 if(reflectionMix>0.&&mediumDensity<=0.&&tagged&&d<.9999999){
  vec3 p=unprojectDepth(vUv,d);
  bool accepted=generic?dot(p,waterUp)<-.05:planeOffset>.05&&waterPoint(vUv,d,planeOffset,p);
  if(accepted){
   vec3 worldRelative=viewToWorld*p;
   vec2 local=worldAnchor+worldRelative.xz;
   float waveSpeed=.25+clamp(wind,0.,2.)*.45;
   float footprint=max(.001,2.*(-p.z)/(sceneProjection[1][1]*resolution.y));
   float lod=clamp(log2(max(1.,footprint*24.)),0.,6.);
   float detailFade=1.-smoothstep(.35,3.,footprint);
   float reflectionLOD=(1.-smoothstep(.8,3.,footprint))*(1.-smoothstep(240.,800.,-p.z));
   vec2 n1=textureLod(oceanNormals,local*.19+vec2(.021,.009)*time*waveSpeed,lod).xy*2.-1.;
   vec2 n2=textureLod(oceanNormals,local*.37+vec2(-.016,.027)*time*waveSpeed,lod).yx*2.-1.;
   vec2 slope=(n1*.75+n2*.45)*(.32+clamp(wind,0.,2.)*.12)*clamp(distortion/.025,0.,1.5)*detailFade;
   vec3 surfaceUp=generic?slopeNormal(vUv,p,footprint):waterUp;
   vec3 wave=transpose(viewToWorld)*vec3(-slope.x,0.,-slope.y);
   vec3 n=normalize(surfaceUp+wave-surfaceUp*dot(wave,surfaceUp));
   vec3 direction=reflect(normalize(p),n);
   float fresnel=clamp(max(.02+.58*pow(1.-clamp(dot(n,normalize(-p)),0.,1.),5.),reflectionFloor)*intensity,0.,.98);
   // Use fewer samples for small/distant water pixels and fade smoothly
   // to the base water shader instead of drawing noisy distant mirrors.
   if(fresnel*reflectionLOD>.005){
    int budget=generic&&useProjection==1?genericSteps:steps;
    int rayBudget=max(8,int(ceil(float(budget)*mix(.45,1.,reflectionLOD))));
    bool mirror=!generic&&(inland?mirrorPlanes.y:mirrorPlanes.x)>.5;
    vec4 hit=mirror?planarReflection(p,slope,inland):useProjection==1&&!generic?projectedReflection(vUv,slope,inland):traceReflection(p,direction,rayBudget);
    col=mix(col,hit.rgb,clamp(hit.a*reflectionMix*fresnel*reflectionLOD,0.,1.));
   }
  }
 }
 if(mediumDensity>0.){
  vec3 p=unprojectDepth(vUv,min(d,.9999999));
  vec3 ray=normalize(p),dir=viewToWorld*ray;
  float path=min(length(p),96.);
  if(dir.y>.0001)path=min(path,mediumTop/dir.y);
  else if(dir.y<-.0001)path=min(path,mediumBottom/-dir.y);
  if(dir.x>.0001)path=min(path,mediumBounds.z/dir.x);
  else if(dir.x<-.0001)path=min(path,mediumBounds.x/dir.x);
  if(dir.z>.0001)path=min(path,mediumBounds.w/dir.z);
  else if(dir.z<-.0001)path=min(path,mediumBounds.y/dir.z);
  float tr=exp(-mediumDensity*max(0.,path));
  col=mix(mediumColor,col*vec3(.72,.94,1.),tr);
 }
 gl_FragColor=vec4(col,1.);
 gl_FragDepth=d;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
// In transmission-only mode, both dynamic branches in the reflection
// composite are false. Use their exact color/depth result as a separate
// small GPU program instead of running the SSR shader on every pixel.
// Keep HDR conversion, sampled depth, alpha and water capture unchanged.
export const transmissionFragment=`
varying vec2 vUv;
uniform highp sampler2D sceneColor,sceneDepth;
void main(){
 gl_FragColor=vec4(texture2D(sceneColor,vUv).rgb,1.);
 gl_FragDepth=texture2D(sceneDepth,vUv).r;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function canReusePlanarMirror(entry,{key,level,now,maxAge,pose,projection,layers}){
 return !!entry&&key!==null&&maxAge>0&&entry.key===key&&entry.level===level&&entry.layers===layers&&now>=entry.now&&now-entry.now<maxAge&&pose.every((x,i)=>x===entry.pose[i])&&projection.every((x,i)=>x===entry.projection[i]);
}
export function createScreenWaterPass(water){
 const ocean=water.userData.oceanUniforms,frustum=new T.Frustum(),pv=new T.Matrix4(),size=new T.Vector2(),worldBox=new T.Box3(),eye=new T.Vector3(),camera=new T.Camera(),scene=new T.Scene();
 const uniforms={mirrorColor0:{value:null},mirrorColor1:{value:null},mirrorMatrix0:{value:new T.Matrix4()},mirrorMatrix1:{value:new T.Matrix4()},mirrorPlanes:{value:new T.Vector2()},mirrorTexel:{value:new T.Vector2(1,1)},mediumDensity:{value:0},mediumTop:{value:0},mediumBottom:{value:0},mediumColor:{value:new T.Color()},mediumBounds:{value:new T.Vector4(-80,-80,80,80)},useProjection:{value:1},genericSteps:{value:16},projectedColor:{value:null},projectedInlandColor:{value:null},projectedTexel:{value:new T.Vector2(1,1)},projectedPlanes:{value:new T.Vector2()},sceneColor:{value:null},sceneDepth:{value:null},oceanNormals:ocean.oceanNormals,sceneProjection:{value:new T.Matrix4()},sceneInverseProjection:{value:new T.Matrix4()},viewToWorld:{value:new T.Matrix3()},waterUp:{value:new T.Vector3()},resolution:{value:new T.Vector2(1,1)},worldAnchor:{value:new T.Vector2()},nearClip:{value:.1},farClip:{value:100},planeOffsets:{value:new T.Vector2()},time:ocean.oceanTime,wind:ocean.oceanWind,intensity:ocean.oceanReflection,reflectionMix:{value:0},reflectionFloor:{value:0},distortion:{value:0},blur:{value:0},maxDistance:{value:48},steps:{value:16}};
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const material=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:screenWaterFragment,depthTest:true,depthFunc:T.AlwaysDepth,depthWrite:true,transparent:false,toneMapped:true});
 const transmissionMaterial=new T.ShaderMaterial({uniforms:{sceneColor:uniforms.sceneColor,sceneDepth:uniforms.sceneDepth},vertexShader:vertex,fragmentShader:transmissionFragment,depthTest:true,depthFunc:T.AlwaysDepth,depthWrite:true,transparent:false,toneMapped:true});
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
 const projectionScene=new T.Scene(),pointGeometry=new T.InstancedBufferGeometry();
 pointGeometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0],3));
 pointGeometry.instanceCount=0;
 const pointUniforms={sceneColor:uniforms.sceneColor,sceneDepth:uniforms.sceneDepth,sceneProjection:uniforms.sceneProjection,sceneInverseProjection:uniforms.sceneInverseProjection,waterUp:uniforms.waterUp,planeOffset:{value:0},projectionSize:{value:new T.Vector2()}};
 const pointMaterial=new T.ShaderMaterial({uniforms:pointUniforms,vertexShader:projectionVertex,fragmentShader:projectionFragment,toneMapped:false,depthTest:true,depthWrite:true,transparent:false,blending:T.NoBlending});
 const points=new T.Points(pointGeometry,pointMaterial);points.frustumCulled=false;projectionScene.add(points);
 const savedClear=new T.Color();
 const projectionTargets=[null,null],projectionMaps=[uniforms.projectedColor,uniforms.projectedInlandColor];
 const mirrorCache=[null,null];let mirrorReuses=0;
 const mirrorTargets=[null,null],mirrorMaps=[uniforms.mirrorColor0,uniforms.mirrorColor1],mirrorMatrices=[uniforms.mirrorMatrix0,uniforms.mirrorMatrix1],mirrorCamera=new T.PerspectiveCamera();
 let target=null,backgroundCopy=null,auraDepth=null,mirrorPasses=0,mirrorPixels=0,transmissionCopies=0,mediumActive=0,worldRenders=0,composites=0,steps=0,width=0,height=0,unsupported=0,projectedSamples=0,projectionPasses=0,projectedWidth=0,projectedHeight=0,status=0,hdr=0,planeMask=0,visiblePlanes=0,genericWater=0;const levels=[null,null];let transmissionComposite=0;
 function releasePlane(i){projectionTargets[i]?.dispose();projectionTargets[i]=null;projectionMaps[i].value=null;}
 function releaseProjection(){releasePlane(0);releasePlane(1);uniforms.projectedPlanes.value.set(0,0);pointGeometry.instanceCount=0;}
 function releaseMirror(i){mirrorCache[i]=null;mirrorTargets[i]?.dispose();mirrorTargets[i]=null;mirrorMaps[i].value=null;}
 function releaseMirrors(){releaseMirror(0);releaseMirror(1);uniforms.mirrorPlanes.value.set(0,0);}
 function release(){releaseProjection();releaseMirrors();auraDepth?.dispose();auraDepth=null;backgroundCopy?.dispose();backgroundCopy=null;target?.dispose();target=null;uniforms.sceneColor.value=uniforms.sceneDepth.value=null;ocean.oceanSSRMask.value=0;ocean.oceanSceneColor.value=null;ocean.oceanSceneReady.value=0;}
 function render(gpu,world,main,{mode='off',method='ssr-ray',sharpness='auto',waterGroups=[],medium=null,reflectionExclude=[],beforeMirror=null,prepareMirror=null,afterMirror=null,mirrorCacheKey=null,mirrorRefreshMs=0,foregroundEffects=[],auraGroups=[],needSceneDepth=false}={}){
  worldRenders=composites=steps=width=height=unsupported=projectedSamples=projectionPasses=projectedWidth=projectedHeight=hdr=planeMask=visiblePlanes=genericWater=transmissionCopies=mediumActive=mirrorPasses=mirrorPixels=0;levels.fill(null);mirrorReuses=0;status=SCREEN_WATER_STATUS.off;transmissionComposite=0;
  mode=normalizeWaterDecor(mode);const immersed=!!medium&&medium.density>0;
  let transmissionOnly=!immersed&&(mode==='off'||ocean.oceanReflection.value<=0);
  let transmissionStatus=mode==='off'?SCREEN_WATER_STATUS.off:SCREEN_WATER_STATUS.intensity;
  if(immersed&&mode==='off')mode='soft';
  // Alpha-blended closed liquid shells are order-dependent: their bottom,
  // top and side faces all mix against one another with no depth writes.
  // Use the same single opaque-background capture as the reflection path,
  // but omit every reflection pass. Unsupported GPUs get stable opaque
  // water rather than the broken stacked transparency.
  const fallback=reason=>{status=reason;if(target)release();ocean.oceanSSRMask.value=0;ocean.oceanSceneReady.value=0;configureNaturalWaterRendering(water,'opaque',immersed);if(auraGroups.length&&waterGroups.some(g=>g?.visible&&g.children.some(m=>m.visible&&m.userData.liquidKind==='water'&&!m.userData.naturalWater)))withWaterForegroundGroups(auraGroups,()=>gpu.render(world,main));else gpu.render(world,main);worldRenders=1;return false;};
  if(!gpu?.isWebGLRenderer)return fallback(transmissionOnly?transmissionStatus:SCREEN_WATER_STATUS.renderer);
  if(!main?.isPerspectiveCamera&&!(transmissionOnly&&main?.isOrthographicCamera))return fallback(transmissionOnly?transmissionStatus:SCREEN_WATER_STATUS.camera);
  if(transmissionOnly&&typeof gpu.copyFramebufferToTexture!=='function')return fallback(transmissionStatus);
  if(gpu.capabilities?.logarithmicDepthBuffer||gpu.capabilities?.reverseDepthBuffer){unsupported=1;return fallback(SCREEN_WATER_STATUS.depthMode);}
  main.updateMatrixWorld(true);pv.multiplyMatrices(main.projectionMatrix,main.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  main.getWorldPosition(eye);
  // Surface levels and their bounds were computed once at mesh creation.
  // Rank the visible horizontal planes by approximate projected area.
  // At most two use SSPR, the rest use bounded SSR rather than another camera.
  const candidates=new Map(),center=new T.Vector3(),extent=new T.Vector3();let waterVisible=false;
  waterSearch:if(!immersed)for(const g of waterGroups){
   if(!g?.visible)continue;
   g.updateWorldMatrix(true,false);
   for(const m of g.children){
    if(!m.visible||!m.userData.naturalWater||!m.layers.test(main.layers))continue;
    m.updateWorldMatrix(false,false);
    const intersects=frustum.intersectsObject(m);
    if(intersects){waterVisible=true;if(transmissionOnly)break waterSearch;}
    if(transmissionOnly)continue;
    if(m.userData.slopedWater&&intersects)genericWater=1;
    for(const {level,bounds}of m.userData.waterPlanes||[]){
     if(eye.y<=level+.05||!frustum.intersectsBox(worldBox.copy(bounds).applyMatrix4(m.matrixWorld)))continue;
     worldBox.getCenter(center);worldBox.getSize(extent);
     const weight=Math.max(.01,extent.x*extent.z)/Math.max(1,center.distanceToSquared(eye));
     candidates.set(level,(candidates.get(level)||0)+weight);
    }
   }
  }
  visiblePlanes=candidates.size;
  const selected=[...candidates].sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,2).map(([level])=>level);
  for(const level of selected){const slot=NATURAL_WATER_LEVELS.indexOf(level);if(slot>=0)levels[slot]=level;}
  for(const level of selected)if(!levels.includes(level))levels[levels.indexOf(null)]=level;
  planeMask=(levels[0]!==null?1:0)|(levels[1]!==null?2:0);
  if(visiblePlanes>2)genericWater=1;
  if(!immersed&&!waterVisible&&!planeMask&&!genericWater){
   if(!needSceneDepth)return fallback(transmissionOnly?transmissionStatus:SCREEN_WATER_STATUS.noWater);
   // A visible gravitational lens needs the same color/depth pair even
   // over dry terrain. Reuse the existing single world render/composite.
   transmissionOnly=true;transmissionStatus=mode==='off'?SCREEN_WATER_STATUS.off:SCREEN_WATER_STATUS.noWater;
  }
  if(!immersed&&!transmissionOnly&&!planeMask&&!genericWater){transmissionOnly=true;transmissionStatus=SCREEN_WATER_STATUS.noWater;}
  if(transmissionOnly&&typeof gpu.copyFramebufferToTexture!=='function')return fallback(transmissionStatus);
  const quality=transmissionOnly?'soft':mode;
  const profile=WATER_REFLECTION_PROFILES[quality],technique=normalizeWaterReflectionMethod(method),project=!transmissionOnly&&!immersed&&technique==='sspr',planar=!transmissionOnly&&!immersed&&technique==='planar';
  const prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0;
  if(prior)size.set(prior.width,prior.height);else gpu.getDrawingBufferSize(size);
  const w=Math.floor(size.x),h=Math.floor(size.y);
  if(w<1||h<1||w>gpu.capabilities.maxTextureSize||h>gpu.capabilities.maxTextureSize){unsupported=1;return fallback(SCREEN_WATER_STATUS.size);}
  // A single-sample source keeps color, alpha coverage and sampled depth
  // from the exact same fragment. Resolving MSAA into a sampleable depth
  // texture is driver-dependent, and mixes the private water coverage tag.
  // Also support GPUs without a renderable floating-point color buffer.
  const type=gpu.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
  hdr=Number(type===T.HalfFloatType);
  if(!target||target.width!==w||target.height!==h||target.texture.type!==type){
   release();
   const depth=new T.DepthTexture(w,h,T.UnsignedIntType);depth.minFilter=depth.magFilter=T.NearestFilter;
   target=new T.WebGLRenderTarget(w,h,{type,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthTexture:depth,depthBuffer:true,stencilBuffer:false,samples:0});
   target.texture.name='SSR - image principale';target.texture.generateMipmaps=false;
  }
  const capture=typeof gpu.copyFramebufferToTexture==='function'&&(waterVisible||immersed||!!planeMask||!!genericWater);
  if(capture&&!backgroundCopy){backgroundCopy=new T.FramebufferTexture(w,h);backgroundCopy.type=type;backgroundCopy.colorSpace=T.NoColorSpace;backgroundCopy.minFilter=T.NearestFilter;backgroundCopy.magFilter=T.NearestFilter;backgroundCopy.generateMipmaps=false;}
  const style=reflectionSurface(profile,normalizeWaterReflectionSharpness(sharpness));
  const u=uniforms;u.sceneColor.value=target.texture;u.sceneDepth.value=target.depthTexture;u.sceneProjection.value.copy(main.projectionMatrix);u.sceneInverseProjection.value.copy(main.projectionMatrixInverse);
  u.viewToWorld.value.setFromMatrix4(main.matrixWorld);u.waterUp.value.set(0,1,0).transformDirection(main.matrixWorldInverse);
  u.worldAnchor.value.set(eye.x-Math.floor(eye.x/1000)*1000,eye.z-Math.floor(eye.z/1000)*1000);
  u.nearClip.value=main.near;u.farClip.value=main.far;u.planeOffsets.value.set(levels[0]===null?-1:eye.y-levels[0],levels[1]===null?-1:eye.y-levels[1]);ocean.oceanSSRPlanes.value.set(levels[0]??-1e6,levels[1]??-1e6);u.resolution.value.set(w,h);
  u.reflectionMix.value=transmissionOnly?0:profile.mix;u.reflectionFloor.value=profile.floor;u.distortion.value=style.distortion;u.blur.value=style.blur;u.maxDistance.value=SSR_DISTANCE[quality];u.steps.value=transmissionOnly?0:SSR_STEPS[quality];
  u.useProjection.value=project?1:0;
  u.mediumDensity.value=immersed?medium.density:0;u.mediumTop.value=immersed?Math.max(0,medium.surface-eye.y):0;u.mediumBottom.value=immersed?Math.max(0,eye.y-medium.bottom):0;
  if(immersed){u.mediumColor.value.set(medium.color||'#3e7582');u.mediumBounds.value.fromArray(medium.bounds||[-80,-80,80,80]);mediumActive=medium.kind==='lava'?2:1;}
  const planeCount=Number(!!(planeMask&1))+Number(!!(planeMask&2));
  // Soft/balanced draw only the dominant plane; mirror/extreme allow
  // both sea and inland water within the same bounded pixel budget.
  const mirrorLevels=planar?selected.slice(0,mode==='mirror'||mode==='extreme'?2:1):[];
  const mirrorBudget=mirrorLevels.length?reflectionPixelBudget(w,h,mode,gpu.capabilities.maxTextureSize,mirrorLevels.length):null;
  u.mirrorPlanes.value.set(0,0);
  for(let i=0;i<2;i++)if(!mirrorLevels.includes(levels[i]))releaseMirror(i);
  const budget=project?reflectionPixelBudget(w,h,mode,gpu.capabilities.maxTextureSize,planeCount):null;
  if(!project)releaseProjection();
  else for(let i=0;i<2;i++){
   if(!(planeMask&(1<<i))){releasePlane(i);continue;}
   const current=projectionTargets[i];
   if(!current||current.width!==budget.w||current.height!==budget.h||current.texture.type!==type){
    releasePlane(i);
    const rt=new T.WebGLRenderTarget(budget.w,budget.h,{type,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false});
    rt.texture.name='SSPR - visible pixels / slot '+i;rt.texture.generateMipmaps=false;projectionTargets[i]=rt;
   }
  }
  const auraRoots=capture&&typeof gpu.copyTextureToTexture==='function'&&typeof gpu.initRenderTarget==='function'?visibleAuraGroups(auraGroups):[];
  let auraDepthReady=false;
  if(auraRoots.length){if(!auraDepth)auraDepth=createWaterAuraDepth(w,h);gpu.initRenderTarget(auraDepth);}
  const auto=gpu.autoClear,infoAuto=gpu.info.autoReset,oldAlpha=gpu.getClearAlpha(),oldWaterHook=water.onBeforeRender;gpu.getClearColor(savedClear);
  try{
   if(infoAuto)gpu.info.reset();gpu.info.autoReset=false;
   // The main scene is shaded exactly once, in linear HDR. The private
   // alpha coverage tag identifies natural water in the resolved image.
   configureNaturalWaterRendering(water,capture?'capture':'opaque',immersed);
   ocean.oceanSceneReady.value=0;ocean.oceanSceneColor.value=backgroundCopy;ocean.oceanSceneSize.value.set(w,h);
   // The first visible water surface executes after opaque geometry. Copy
   // its existing framebuffer once, before any water writes to that image.
   if(capture)water.onBeforeRender=function(renderer,...args){
    oldWaterHook?.call(this,renderer,...args);
    if(!transmissionCopies&&renderer.getRenderTarget()===target){
     renderer.copyFramebufferToTexture(backgroundCopy);transmissionCopies=1;ocean.oceanSceneReady.value=1;
     if(auraRoots.length)auraDepthReady=copyWaterOpaqueDepth(renderer,target,auraDepth);
    }
   };
   ocean.oceanSSRMask.value=immersed||transmissionOnly?0:1;gpu.autoClear=true;gpu.setRenderTarget(target);
   // Water writes the surface depth. Draw thrown VFX afterwards so only
   // fragments actually in front can blend; never disable depth testing.
   // Exclude only aura emitters from the tagged water source; ordinary
   // spell impacts retain their original ordering and water occlusion.
   try{for(const root of auraRoots)root.visible=false;if(capture&&foregroundEffects.length)withWaterForegroundGroups(foregroundEffects,()=>gpu.render(world,main));else gpu.render(world,main);}finally{for(const root of auraRoots)root.visible=true;}
   worldRenders=1;
   water.onBeforeRender=oldWaterHook;ocean.oceanSceneReady.value=0;ocean.oceanSSRMask.value=0;
   if(project){
    pointGeometry.instanceCount=budget.count;pointUniforms.projectionSize.value.set(budget.w,budget.h);
    gpu.setClearColor(0x000000,0);gpu.autoClear=false;
    for(let i=0;i<2;i++)if(planeMask&(1<<i)){
     const rt=projectionTargets[i];
     pointUniforms.planeOffset.value=eye.y-levels[i];
     gpu.setRenderTarget(rt);gpu.clear(true,true,false);gpu.render(projectionScene,camera);
     projectionMaps[i].value=rt.texture;projectedSamples+=budget.count;projectionPasses++;
    }
    gpu.setClearColor(savedClear,oldAlpha);
    u.projectedPlanes.value.set(planeMask&1?1:0,planeMask&2?1:0);
    u.projectedTexel.value.set(1/budget.w,1/budget.h);projectedWidth=budget.w;projectedHeight=budget.h;
   }
   if(mirrorBudget){
    const now=performance.now(),pose=main.matrixWorld.elements,projection=main.projectionMatrix.elements;
    const wanted=[];for(let i=0;i<2;i++)if(mirrorLevels.includes(levels[i])){
     const rt=mirrorTargets[i],entry=mirrorCache[i];
     if(rt&&rt.width===mirrorBudget.w&&rt.height===mirrorBudget.h&&rt.texture.type===type&&canReusePlanarMirror(entry,{key:mirrorCacheKey,level:levels[i],now,maxAge:mirrorRefreshMs,pose,projection,layers:main.layers.mask})){
      mirrorMaps[i].value=rt.texture;u.mirrorPlanes.value.setComponent(i,1);mirrorReuses++;
     }else wanted.push(i);
    }
    u.mirrorTexel.value.set(1/mirrorBudget.w,1/mirrorBudget.h);
    if(wanted.length){
    // Main-camera occlusion culling is not valid for a reflected view.
    // Restore its temporary visibility flags before drawing the mirror.
    beforeMirror?.();
    const hidden=[],hide=m=>{if(m?.visible){m.visible=false;hidden.push(m);}};
    const shadow=gpu.shadowMap,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate;
    try{
     for(const m of reflectionExclude)hide(m);
     for(const g of waterGroups)for(const m of g?.children||[])if(m.userData.naturalWater||m.userData.liquidKind==='water'||m.userData.liquidSource)hide(m);
     if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;}
     gpu.autoClear=true;
     for(const i of wanted){
      mirrorCache[i]=null;
      const reflected=reflectedWaterCamera(main,levels[i],mirrorCamera);if(!reflected)continue;
      let rt=mirrorTargets[i];
      if(!rt||rt.width!==mirrorBudget.w||rt.height!==mirrorBudget.h||rt.texture.type!==type){
       releaseMirror(i);
       rt=mirrorTargets[i]=new T.WebGLRenderTarget(mirrorBudget.w,mirrorBudget.h,{type,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,stencilBuffer:false,samples:0});
       rt.texture.name='Planar reflection - slot '+i;rt.texture.generateMipmaps=false;
      }
      reflectionViewTransform(main,reflected,mirrorMatrices[i].value);
      gpu.setRenderTarget(rt);try{prepareMirror?.(reflected);gpu.render(world,reflected);}finally{afterMirror?.();}
      mirrorCache[i]=mirrorCacheKey!==null?{key:mirrorCacheKey,level:levels[i],now,pose:pose.slice(),projection:projection.slice(),layers:main.layers.mask}:null;
      mirrorMaps[i].value=rt.texture;u.mirrorPlanes.value.setComponent(i,1);
      mirrorPasses++;mirrorPixels+=mirrorBudget.count;
     }
     u.mirrorTexel.value.set(1/mirrorBudget.w,1/mirrorBudget.h);
    }finally{
     for(const m of hidden)m.visible=true;
     if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}
    }
    }
   }
   gpu.setRenderTarget(prior,face,mip);gpu.autoClear=false;
   mesh.material=transmissionOnly?transmissionMaterial:material;gpu.render(scene,camera);composites=1;transmissionComposite=Number(transmissionOnly);
   if(auraRoots.length)drawWaterAuraOverlay(gpu,world,main,auraRoots,auraDepthReady?auraDepth.depthTexture:null,w,h);
   steps=immersed||transmissionOnly?0:project?(genericWater?u.genericSteps.value:0):planar&&mirrorPasses+mirrorReuses===planeCount&&!genericWater?0:u.steps.value;width=w;height=h;status=immersed?SCREEN_WATER_STATUS.immersed:transmissionOnly?transmissionStatus:SCREEN_WATER_STATUS.active;return !transmissionOnly;
  }finally{
   water.onBeforeRender=oldWaterHook;ocean.oceanSceneReady.value=0;ocean.oceanSSRMask.value=0;gpu.setRenderTarget(prior,face,mip);gpu.setClearColor(savedClear,oldAlpha);gpu.autoClear=auto;gpu.info.autoReset=infoAuto;
  }
 }
 return {render,sceneDepth:()=>composites===1?target?.depthTexture??null:null,dispose(){release();geometry.dispose();material.dispose();transmissionMaterial.dispose();pointGeometry.dispose();pointMaterial.dispose();},stats:()=>({waterSSRWorldRenders:worldRenders,waterSSRComposites:composites,waterSSRSteps:steps,waterSSRWidth:width,waterSSRHeight:height,waterSSRUnsupported:unsupported,waterSSRStatus:status,waterSSRHDR:hdr,waterMedium:mediumActive,waterTransmissionCopies:transmissionCopies,waterTransmissionComposite:transmissionComposite,waterMirrorPasses:mirrorPasses,waterMirrorReuses:mirrorReuses,waterMirrorPixels:mirrorPixels,waterSSRPlaneMask:planeMask,waterSSRVisiblePlanes:visiblePlanes,waterSSRGeneric:genericWater,waterSSRLevel0:levels[0]??null,waterSSRLevel1:levels[1]??null,waterSSPRSamples:projectedSamples,waterSSPRPasses:projectionPasses,waterSSPRWidth:projectedWidth,waterSSPRHeight:projectedHeight})};
}
