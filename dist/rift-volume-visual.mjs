import * as T from './vendor/three.module.min.js';
import {riftSpatialSize,riftSpatialDue} from './rift-capture-policy.mjs';
import {sphereHorizon,sphereCaptureFar} from './rift-view-distance.mjs';
import {createRiftBoundaryMask} from './rift-boundary-mask.mjs';
import {renderRiftSphereClip} from './rift-sphere-clip.mjs';
import {portalRegionCoversExit} from './portal-visuals.mjs';
import {sphereRotate} from './rift-shared-sphere.mjs';
import {portalObservationKey} from './portals.mjs';
// A fixed source-to-destination translation, applied to the observer only.
// Real destination geometry is clipped at the translated spherical boundary.
// Each moving frame uses its own perspective, never a stale panorama.
export function createRiftVolumeVisual({clock=()=>performance.now()}={}){
 const group=new T.Group();group.name='Portail sphérique immersif';group.visible=false;
 let mesh=null,inner=null,halo=null,view=null,current=null,last=-Infinity,identity=null,revision=null,epoch=null,captures=0,cached=0,cpuMs=0,cpuTotal=0,cpuMax=0,lastQuality=null,valid=false,lastInside=null,lastRemoteFar=0,lastHorizon=0,lastCaptureKey='',lastEffectsKey='',effectEvents=0,effectDrawn=0,captureStatus='inactive',captureError='',boundary=null,boundaryKey=null,boundaryMap=null,boundaryBuilds=0,boundaryBlocked=0,boundaryCpuTotal=0,boundaryCpuMax=0,grantMap=null,grantVisibility=null;
 const virtual=new T.PerspectiveCamera(),size=new T.Vector2(),skyPosition=new T.Vector3(),center=new T.Vector3(),remoteAnchor=new T.Vector3(),delta=new T.Vector3(),lastWorld=new T.Matrix4(),lastProjection=new T.Matrix4(),inverseEyeRotation=new T.Quaternion(),rotationMatrix=new T.Matrix4(),rotationQuat=new T.Quaternion(),axisX=new T.Vector3(),axisY=new T.Vector3(),axisZ=new T.Vector3();
 function releaseBoundary(){boundary?.texture.dispose();boundary=null;boundaryKey=null;boundaryMap=null;boundaryBlocked=0;if(mesh){mesh.material.uniforms.boundaryMap.value=null;mesh.material.uniforms.hasBoundary.value=0;}}
 function syncBoundary(map,target,radius,epoch){
  if(!Array.isArray(map?.chunks))return;
  const key=[current.id,target.x,target.y,target.z,radius,epoch,map.blockRevision,map.buildRevision,map.forestRevision,map.editLevel,map.chunks.length].join(':');
  if(boundaryMap===map&&boundaryKey===key)return;
  releaseBoundary();const started=clock();boundary=createRiftBoundaryMask(map,target,radius);const cost=Math.max(0,clock()-started);boundaryCpuTotal+=cost;boundaryCpuMax=Math.max(boundaryCpuMax,cost);boundaryMap=map;boundaryKey=key;boundaryBuilds++;boundaryBlocked=boundary.blocked;mesh.material.uniforms.boundaryMap.value=boundary.texture;mesh.material.uniforms.hasBoundary.value=1;
 }
 function publish(show=valid){if(mesh){const u=mesh.material.uniforms;u.hasView.value=Number(show);u.remote.value=view?.texture||null;u.remoteDepth.value=view?.depthTexture||null;}}
 // Curved travelling bands anchored in sphere coordinates, not screen UV.
 // Continuous trig fields avoid meridian seams and hard grid intersections.
 const membrane=`float membrane(vec3 n,float t){n=normalize(n);float a=dot(n,normalize(vec3(.71,.61,.35)));float b=dot(n,normalize(vec3(-.32,.82,.47)));float p=a*15.+sin(b*5.+t*.65)*1.5-t*.85;float q=b*11.+sin(n.z*5.-t*.45)*1.2+t*.55;float w=clamp(fwidth(p)*.85,.04,.65);float w2=clamp(fwidth(q)*.8,.04,.65);float l=1.-smoothstep(w,w*2.7,abs(sin(p)));float k=1.-smoothstep(w2,w2*2.5,abs(sin(q)));return clamp(l*.8+k*.24,0.,1.);}
 bool blockedBoundary(vec3 n){if(hasBoundary<.5)return false;n=normalize(sphereRotation*n);vec2 uv=vec2(atan(n.z,n.x)/6.28318530718+.5,asin(clamp(n.y,-1.,1.))/3.14159265359+.5);return texture2D(boundaryMap,uv).r>=.5;}
 bool remoteSurfaceAtSeam(vec2 uv,float seam){if(hasView<.5||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return false;float d=texture2D(remoteDepth,uv).r;if(d>=1.)return false;float z=depthCoefficients.y/(2.*d-1.+depthCoefficients.x);return z>0.&&z<=seam+.19;}
 float remoteEyeDepth(vec2 uv){if(hasView<.5)return 1.e20;float d=texture2D(remoteDepth,uv).r;return d>=1.?1.e20:depthCoefficients.y/(2.*d-1.+depthCoefficients.x);}
 vec3 obstacleColor(vec3 n){if(darkObstacles<.5)return vec3(0.);float f=membrane(n,time);return pow(f,3.)*vec3(.12,.025,.27);}
 float sphereWarpWeight(float rim){return .4+.6*smoothstep(0.,.8,rim);}
 vec2 warpedUV(vec2 uv,vec3 eyeN,float rim,float flow){
  if(distortion<=0.||hasView<.5)return uv;
  vec2 shift=eyeN.xy*(.018*distortion*sphereWarpWeight(rim)*(.8+.2*sin(time*1.7+flow*3.)));
  vec2 sampleUV=uv+shift;if(any(lessThanEqual(sampleUV,vec2(0.)))||any(greaterThanEqual(sampleUV,vec2(1.))))return uv;
  // Do not bend across a depth discontinuity: an opaque voxel silhouette
  // must not sample the sky or reveal a different slice of the terrain.
  float a=remoteEyeDepth(uv),b=remoteEyeDepth(sampleUV);
  if((a>1.e19)!=(b>1.e19))return uv;
  if(a<1.e19&&abs(a-b)>max(.20,a*.025))return uv;
  return sampleUV;
 }
 vec3 portalImage(vec2 uv,float flow,vec3 fallback){if(hasView<.5||any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))){return mix(vec3(.045,.018,.09),fallback,flow);}return texture2D(remote,uv).rgb;}`;
 function make(){
  const material=new T.ShaderMaterial({side:T.FrontSide,forceSinglePass:true,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:{value:null},remoteDepth:{value:null},depthCoefficients:{value:new T.Vector2()},hasView:{value:0},boundaryMap:{value:null},hasBoundary:{value:0},darkObstacles:{value:0},time:{value:0},proximity:{value:0},sphereRadius:{value:1},sharedExterior:{value:0},distortion:{value:0},openPending:{value:0},sphereRotation:{value:new T.Matrix3()}},
   vertexShader:`varying vec3 worldPoint;varying vec3 worldNormal;varying vec4 screenClip;varying vec3 eyePoint;void main(){vec4 p=modelMatrix*vec4(position,1.);worldPoint=p.xyz;worldNormal=normalize(mat3(modelMatrix)*normal);vec4 e=modelViewMatrix*vec4(position,1.);eyePoint=e.xyz;gl_Position=projectionMatrix*e;screenClip=gl_Position;}`,
   fragmentShader:`uniform sampler2D remote,remoteDepth,boundaryMap;uniform vec2 depthCoefficients;uniform mat3 sphereRotation;uniform float hasView,hasBoundary,darkObstacles,time,proximity,sphereRadius,sharedExterior,distortion,openPending;varying vec3 worldPoint,worldNormal,eyePoint;varying vec4 screenClip;\n    ${membrane}\n    void main(){
    vec2 screenUV=screenClip.xy/max(.00001,screenClip.w)*.5+.5;
    vec3 n=normalize(worldNormal),eyeRay=normalize(eyePoint),ray=transpose(mat3(viewMatrix))*eyeRay;
    float incidence=max(0.,-dot(n,ray));
    if(openPending>.5&&hasView<.5){float f=membrane(n,time);float r=pow(1.-abs(dot(n,ray)),2.);if(f<.72&&r<.82)discard;gl_FragColor=vec4(vec3(.24,.09,.46)*(max(f,r)),1.);return;}
    // If a ray enters air but exits into solid terrain, close the missing
    // back section instead of displaying the sky below a sliced map.
    vec3 farNormal=normalize(n+2.*incidence*ray);
    float farDepth=screenClip.w+2.*sphereRadius*incidence*(-eyeRay.z);
    bool nearBlocked=blockedBoundary(n)&&!remoteSurfaceAtSeam(screenUV,screenClip.w);
    bool farBlocked=sharedExterior>.5&&blockedBoundary(farNormal)&&remoteEyeDepth(screenUV)>farDepth+.19;
    if(nearBlocked||farBlocked){gl_FragColor=vec4(obstacleColor(nearBlocked?n:farNormal),1.);return;}
    float rim=pow(1.-abs(dot(n,ray)),2.);
    vec3 col=vec3(.045,.022,.09)+.035*sin(time*3.+worldPoint.y*.7);
    float flow=membrane(worldNormal,time);col=portalImage(warpedUV(screenUV,mat3(viewMatrix)*n,rim,flow),flow,col);col=col*(1.-.20*rim-.16*flow)+flow*vec3(.11,.025,.22);col=mix(col,vec3(.67,.28,1.),clamp(rim*.65,0.,.8));
    col*=1.-.65*smoothstep(.20,.65,rim)*(1.-smoothstep(.72,.98,rim));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  mesh=new T.Mesh(new T.SphereGeometry(1,48,32),material);mesh.name='Surface dimensionnelle sphérique';mesh.castShadow=false;mesh.receiveShadow=false;mesh.raycast=()=>{};group.add(mesh);
  // A thin, depth-tested gravitational-looking corona outside the aperture.
  // One shared geometry, no extra scene capture or framebuffer.
  const haloMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,uniforms:{time:material.uniforms.time},
   vertexShader:`varying vec3 eyePoint,eyeCenter,eyeNormal;void main(){vec4 p=modelViewMatrix*vec4(position,1.);eyePoint=p.xyz;eyeCenter=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz;eyeNormal=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
   fragmentShader:`uniform float time;varying vec3 eyePoint,eyeCenter,eyeNormal;void main(){
    vec3 ray=normalize(eyePoint);float shellRadius=length(eyePoint-eyeCenter);float r=length(cross(eyeCenter,ray))/max(.0001,shellRadius/1.16);
    if(dot(eyeCenter,ray)<=0.||r<=1.||r>=1.155)discard;
    if((length(eyeCenter)>shellRadius)!=gl_FrontFacing)discard;
    float x=(r-1.)/.155;vec3 n=normalize(eyeNormal);
    float bands=.5+.5*sin(x*24.-time*2.+5.*sin(n.x*5.+n.y*4.+time*.35));
    float glow=pow(bands,7.)*(1.-smoothstep(.25,1.,x));
    float alpha=(.62*(1.-smoothstep(0.,1.,x))+.22*glow)*smoothstep(1.,1.012,r);
    gl_FragColor=vec4(mix(vec3(.006,.002,.014),vec3(.48,.12,.95),glow),alpha);
    #include <colorspace_fragment>
   }`});
  halo=new T.Mesh(mesh.geometry,haloMaterial);halo.name='Halo gravitationnel sphérique';halo.renderOrder=13;halo.raycast=()=>{};halo.visible=false;group.add(halo);
  // Analytic ray/sphere surface: write the true boundary depth. Opaque
  // source geometry nearer than the boundary wins; farther geometry is hidden.
  // Unlike the old overlay, this also preserves ordinary transparent depth tests.
  const u=material.uniforms,insideMaterial=new T.ShaderMaterial({transparent:false,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:u.remote,remoteDepth:u.remoteDepth,depthCoefficients:u.depthCoefficients,hasView:u.hasView,boundaryMap:u.boundaryMap,hasBoundary:u.hasBoundary,darkObstacles:u.darkObstacles,time:u.time,proximity:u.proximity,sharedExterior:u.sharedExterior,distortion:u.distortion,openPending:u.openPending,sphereRotation:u.sphereRotation,outsideNear:{value:0},sourceProjection:{value:new T.Matrix4()},viewCenter:{value:new T.Vector3()},radius:{value:1},cameraWorld:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()}},
   vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`uniform sampler2D remote,remoteDepth,boundaryMap;uniform vec2 depthCoefficients;uniform mat3 sphereRotation;uniform float hasView,hasBoundary,darkObstacles,time,radius,proximity,outsideNear,sharedExterior,distortion,openPending;uniform vec3 viewCenter;uniform mat4 cameraWorld,inverseProjection,sourceProjection;varying vec2 vUv;
   ${membrane}
   void main(){vec4 v=inverseProjection*vec4(vUv*2.-1.,1.,1.);vec3 dir=normalize(v.xyz/max(.00001,v.w));vec3 a=-viewCenter;float b=dot(a,dir),c=dot(a,a)-radius*radius,disc=b*b-c;if(disc<0.)discard;float root=sqrt(max(0.,disc));float t=-b+(outsideNear>.5?-root:root);if(t<0.)discard;
    // Compute in eye coordinates to avoid cancellation at large world positions.
    // Prefer local surfaces in the millimetric seam band instead of competing
    // with them for the same depth. This does not change the collision radius.
    float bias=max(.006,radius*.001);vec4 depthClip=sourceProjection*vec4(dir*(t+bias),1.);if(depthClip.w<=0.)discard;gl_FragDepth=clamp(.5+.5*depthClip.z/depthClip.w,0.,1.);
    vec3 n=normalize(mat3(cameraWorld)*(a+dir*t));float seam=-dir.z*t;
    if(openPending>.5&&hasView<.5){float f=membrane(n,time);float r=pow(1.-abs(dot(n,normalize(mat3(cameraWorld)*dir))),2.);if(f<.72&&r<.82)discard;gl_FragColor=vec4(vec3(.24,.09,.46)*max(f,r),1.);return;}
    bool nearBlocked=blockedBoundary(n)&&!remoteSurfaceAtSeam(vUv,seam);
    vec3 opposite=normalize(mat3(cameraWorld)*(a+dir*(t+2.*root)));
    bool farBlocked=outsideNear>.5&&sharedExterior>.5&&blockedBoundary(opposite)&&remoteEyeDepth(vUv)>(t+2.*root)*-dir.z+.19;
    if(nearBlocked||farBlocked){gl_FragColor=vec4(obstacleColor(nearBlocked?n:opposite),1.);return;}float flow=membrane(n,time);
    float rim=pow(1.-abs(dot(n,normalize(mat3(cameraWorld)*dir))),2.);
    vec3 col=portalImage(warpedUV(vUv,transpose(mat3(cameraWorld))*n,rim,flow),flow,vec3(.12,.055,.25));if(outsideNear>.5){col=col*(1.-.20*rim-.16*flow)+flow*vec3(.11,.025,.22);col=mix(col,vec3(.67,.28,1.),clamp(rim*.65,0.,.8));col*=1.-.65*smoothstep(.20,.65,rim)*(1.-smoothstep(.72,.98,rim));}else col=mix(col,vec3(.61,.36,.91),clamp(.012+rim*(.12+.32*proximity)+flow*(.12+.25*proximity),0.,.8));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  inner=new T.Mesh(new T.PlaneGeometry(2,2),insideMaterial);inner.name='Vue intérieure sphérique';inner.frustumCulled=false;inner.renderOrder=12;inner.visible=false;inner.raycast=()=>{};group.add(inner);
 }
 function releaseView(){view?.dispose();view=null;identity=revision=epoch=null;last=-Infinity;lastQuality=null;cpuMs=0;valid=false;lastInside=null;lastCaptureKey='';lastEffectsKey='';effectEvents=effectDrawn=0;publish();}
 function update(value,time){
  if(!value?.spherical||!value.target){current=null;captureStatus='inactive';captureError='';group.visible=false;releaseView();releaseBoundary();grantMap=null;grantVisibility=null;return false;}
  current=value;group.visible=true;if(!mesh)make();if(identity!==null&&identity!==value.id){releaseView();releaseBoundary();}
  mesh.position.set(value.center.x,value.center.y,value.center.z);mesh.scale.setScalar(value.radius);mesh.updateMatrixWorld(true);halo.position.copy(mesh.position);halo.scale.setScalar(value.radius*1.16);halo.updateMatrixWorld(true);mesh.material.uniforms.sphereRadius.value=value.radius;mesh.material.uniforms.sharedExterior.value=Number(!!value.shared);mesh.material.uniforms.distortion.value=Number.isFinite(value.distortion)?Math.max(0,Math.min(1.5,value.distortion)):0;mesh.material.uniforms.time.value=time;return true;
 }
 function capture(gpu,camera,opts,request,events=[]){
  if(!current||!mesh)return false;
  if((opts.mode!=='mj'?!current.shared||!current.grant||opts.portalViews?.get(current.id)!==current.grant:!opts.building&&!current.shared)||!camera.isPerspectiveCamera){group.visible=false;releaseView();releaseBoundary();return false;}
  const u=mesh.material.uniforms,target=current.target.fly,captureMap=opts.mode==='mj'?(current.targetMap||opts.map):current.grant.map;
  const visibility=captureMap.portalViewVisibilityVersion||0;
  const setAxis=(axis,v)=>{const a=sphereRotate(current,v);axis.set(a.x,a.y,a.z);};
  setAxis(axisX,{x:1,y:0,z:0});setAxis(axisY,{x:0,y:1,z:0});setAxis(axisZ,{x:0,y:0,z:1});rotationMatrix.makeBasis(axisX,axisY,axisZ);rotationQuat.setFromRotationMatrix(rotationMatrix);u.sphereRotation.value.setFromMatrix4(rotationMatrix);
  if(grantMap!==captureMap||grantVisibility!==visibility){releaseView();releaseBoundary();grantMap=captureMap;grantVisibility=visibility;}
  u.darkObstacles.value=Number(current.obstacles==='dark');u.openPending.value=Number(!!current.permanent);
  center.set(current.center.x,current.center.y,current.center.z);const distance2=camera.position.distanceToSquared(center),inside=distance2<current.radius**2;const outsideNear=!inside&&Math.sqrt(distance2)-current.radius<camera.near*2;mesh.visible=!inside&&!outsideNear;inner.visible=inside||outsideNear;halo.visible=!inside;
  // A persistent sphere may be left far behind the player. There is no
  // optical work to submit beyond the camera's far plane.
  if(!inside&&distance2>(camera.far+current.radius)**2){mesh.visible=false;halo.visible=false;publish(false);return false;}
  u.proximity.value=inside?Math.max(0,Math.min(1,(camera.position.distanceTo(center)/current.radius-.55)/.45)):0;
  const horizon=sphereHorizon(captureMap,opts),remoteFar=sphereCaptureFar(camera.far,Math.sqrt(distance2),horizon);
  if(inside||outsideNear){const v=inner.material.uniforms;v.outsideNear.value=Number(outsideNear);v.viewCenter.value.copy(center).sub(camera.position).applyQuaternion(inverseEyeRotation.copy(camera.quaternion).invert());v.radius.value=current.radius;v.cameraWorld.value.copy(camera.matrixWorld);v.inverseProjection.value.copy(camera.projectionMatrixInverse);v.sourceProjection.value.copy(camera.projectionMatrix);}
  // An intentionally non-teleporting side shows the local chart through a sparse membrane.
  if(current.permanent&&!current.observation&&(inside?current.internal===false:current.external===false)){captureStatus='local-side';publish(false);return false;}
  const targetMoved=remoteAnchor.x!==target.x||remoteAnchor.y!==target.y||remoteAnchor.z!==target.z;
  const quality=opts.localVideo?.portalQuality||opts.map.renderSettings?.portalQuality||'high';
  const captureKey=JSON.stringify([current.id,current.center,current.radius,target,current.sourceHeading||0,current.sourcePitch||0,current.targetHeading||0,current.targetPitch||0,captureMap.id,opts.portalTerrainEpoch?.(captureMap)??opts.terrainEpoch,captureMap.blockRevision,captureMap.buildRevision,captureMap.forestRevision,captureMap.editLevel,visibility,quality,!!current.shared,!!current.permanent,portalObservationKey(current.observation)]);
  const samePose=valid&&!targetMoved&&lastCaptureKey===captureKey&&lastInside===inside&&lastRemoteFar===remoteFar&&lastWorld.equals(camera.matrixWorld)&&lastProjection.equals(camera.projectionMatrix);
  // Never project a stale image onto a new view. If the pool cannot supply
  // a capture yet, the source remains visible through the pending membrane.
  if(current.permanent)publish(samePose);else if(!samePose)publish(false);
  if(!request||!gpu.getDrawingBufferSize||!gpu.setRenderTarget){captureStatus=samePose&&current.permanent?'held':'waiting';return false;}
  gpu.getDrawingBufferSize(size);if(!size.x||!size.y)return false;
  const {width:w,height:h}=riftSpatialSize(size.x,size.y,quality,gpu.capabilities?.maxTextureSize||Infinity);
  if(view&&(view.width!==w||view.height!==h||lastQuality!==quality))releaseView();
  virtual.copy(camera,false);virtual.matrixAutoUpdate=true;virtual.position.copy(camera.position).sub(center).applyQuaternion(rotationQuat).add(delta.set(target.x,target.y,target.z));virtual.quaternion.copy(camera.quaternion).premultiply(rotationQuat);
  // Observation is a window, not a cut through the watched actor's body.
  // At the centre of a source sphere there is no useful third-person offset.
  if(current.observation&&inside&&distance2<3.5**2){virtual.position.set(target.x,target.y,target.z).add(delta.set(0,0,3.5).applyQuaternion(virtual.quaternion));}
  virtual.scale.setScalar(1);virtual.updateMatrixWorld(true);
  virtual.projectionMatrix.copy(camera.projectionMatrix);virtual.far=remoteFar;
  if(remoteFar!==camera.far){virtual.projectionMatrix.elements[10]=-(remoteFar+camera.near)/(remoteFar-camera.near);virtual.projectionMatrix.elements[14]=-2*remoteFar*camera.near/(remoteFar-camera.near);}
  virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
  const state=request({map:captureMap,eye:virtual.clone(),exit:target,opts,quality,sphereRadius:current.radius,observation:current.observation||null});
  if(!state||state.map!==captureMap||(state.observationKey||'')!==portalObservationKey(current.observation)||!(state.ready||state.captureAvailable)||!portalRegionCoversExit(state.region,captureMap,target.x,target.z,Math.max(16,current.radius))){captureStatus=samePose&&current.permanent?'held':'waiting';return false;}
  if(identity!==current.id||revision!==state.revision||epoch!==state.epoch){releaseView();identity=current.id;revision=state.revision;epoch=state.epoch;}
  if(current.observation)releaseBoundary();else syncBoundary(captureMap,target,current.radius,state.epoch);
  const ready=state.ready===true&&state.handoffReady!==false,now=clock(),captureEvents=opts.mode==='mj'&&(captureMap===opts.map||current.permanent&&captureMap===current.targetMap)?events:[],effectsKey=captureEvents.map(e=>e.id+':'+e.phase).join('|');
  if(view&&valid&&effectsKey===lastEffectsKey&&!riftSpatialDue({samePose,age:now-last,quality,cpuMs,adaptive:opts.localVideo?.portalAdaptive!==false})){cached++;captureStatus='cached';publish();return ready;}
  const prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,enabled=shadow?.enabled,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset,hidden=[];
  if(state.sky)skyPosition.copy(state.sky.position);
  try{
   if(!view){const depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);depthTexture.minFilter=depthTexture.magFilter=T.NearestFilter;view=new T.WebGLRenderTarget(w,h,{depthBuffer:true,depthTexture,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});view.texture.generateMipmaps=false;lastQuality=quality;remoteAnchor.set(target.x,target.y,target.z);}
   for(const node of [...(state.exclude||[]),...(state.portalEntries||[...(state.cache?.values()||[])]).map(e=>e.root).filter(r=>r?.userData.portalSurface)])if(node?.visible&&!(current.permanent&&opts.mode==='mj'&&state.portalAmbientNodes?.includes(node))){node.visible=false;hidden.push(node);}
   if(current.observation){const actor=captureMap.objects?.find(o=>o.id===current.observation.actorId);if(actor)state.updateObservation?.(virtual,current.observation,{x:target.x,y:target.z,z:target.y-.9,facing:actor.facing||0},actor);}
   if(state.sky)state.sky.position.copy(virtual.position);
   if(shadow){shadow.enabled=state.retained===true&&state.shadowsEnabled===true;shadow.autoUpdate=false;shadow.needsUpdate=false;}
   if(gpu.info)gpu.info.autoReset=false;gpu.autoClear=true;gpu.setRenderTarget(view);
   remoteAnchor.set(target.x,target.y,target.z);
   const renderScene=(renderer,scene,eye)=>current.observation&&inside?renderer.render(scene,eye):renderRiftSphereClip(renderer,scene,eye,remoteAnchor,current.radius,inside,w,h,!!current.shared,state.sky);
   effectEvents=captureEvents.length;effectDrawn=0;
   if(state.renderPortalCapture){const drawn=state.renderPortalCapture(gpu,virtual,captureEvents,quality,{lightweight:true,spherical:!!current.permanent,renderScene});effectDrawn=Number.isFinite(drawn)?drawn:0;}else renderScene(gpu,state.scene,virtual);
   u.depthCoefficients.value.set(virtual.projectionMatrix.elements[10],virtual.projectionMatrix.elements[14]);valid=true;lastCaptureKey=captureKey;lastEffectsKey=effectsKey;captureStatus=ready?'ready':'near-ready';captureError='';lastInside=inside;lastRemoteFar=remoteFar;lastHorizon=horizon;lastWorld.copy(camera.matrixWorld);lastProjection.copy(camera.projectionMatrix);publish();last=now;
   const cost=Math.max(0,clock()-now);cpuMs=captures?cpuMs*.8+cost*.2:cost;cpuTotal+=cost;cpuMax=Math.max(cpuMax,cost);captures++;return ready;
  }catch(error){valid=false;captureStatus='error';const message=String(error?.message||error);if(captureError!==message)console.warn('[Brume] Capture sphérique : '+message);captureError=message;publish();last=now;return false;}
  finally{gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.enabled=enabled;shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;if(state.sky)state.sky.position.copy(skyPosition);for(const n of hidden)n.visible=true;}
 }
 function dispose(){releaseView();releaseBoundary();if(halo){halo.material.dispose();group.remove(halo);halo=null;}if(mesh){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);mesh=null;}if(inner){inner.geometry.dispose();inner.material.dispose();group.remove(inner);inner=null;}current=null;group.visible=false;}
 return {group,update,capture,dispose,stats:()=>({riftVolumeCaptures:captures,riftVolumeCaptureStatus:captureStatus,riftVolumeEffectEvents:valid?effectEvents:0,riftVolumeEffectEntries:valid?effectDrawn:0,riftVolumeCaptureError:captureError,riftVolumeActive:Number(group.visible),riftVolumeSpatialReady:Number(valid&&mesh?.material.uniforms.hasView.value===1),riftVolumePixels:view?view.width*view.height:0,riftVolumeHorizon:valid?lastHorizon:0,riftVolumeRemoteFar:valid?lastRemoteFar:0,riftVolumeBoundaryBuilds:boundaryBuilds,riftVolumeBoundaryBlocked:boundaryBlocked,riftVolumeBoundaryCpuMs:boundaryCpuTotal,riftVolumeBoundaryCpuMaxMs:boundaryCpuMax,riftVolumeCached:cached,riftVolumeCaptureCpuMs:cpuTotal,riftVolumeCaptureCpuMaxMs:cpuMax})};
}
