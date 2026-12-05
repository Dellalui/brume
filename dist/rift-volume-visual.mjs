import * as T from './vendor/three.module.min.js';
import {riftCaptureSize,riftCaptureDecision} from './rift-capture-policy.mjs';
import {portalRegionCoversExit} from './portal-visuals.mjs';
// One live projective destination image for the actual observer, not six
// cube faces or an equirectangular panorama. The same translation is used
// by riftVolumeExit/translateRiftVolume in the movement controller.
export function createRiftVolumeVisual({clock=()=>performance.now()}={}){
 const group=new T.Group();group.name='Portail sphérique immersif';group.visible=false;
 let mesh=null,inner=null,view=null,current=null,last=-Infinity,identity=null,revision=null,epoch=null,captures=0,cached=0,cpuMs=0,cpuTotal=0,cpuMax=0,lastQuality=null;
 const virtual=new T.PerspectiveCamera(),size=new T.Vector2(),matrix=new T.Matrix4(),delta=new T.Vector3(),translation=new T.Matrix4(),skyPosition=new T.Vector3(),center=new T.Vector3(),lastEye=new T.Vector3(),lastRotation=new T.Quaternion(),lastProjection=new T.Matrix4();
 // Curved travelling bands anchored in sphere coordinates, not screen UV.
 // Continuous trig fields avoid meridian seams and hard grid intersections.
 const membrane=`float membrane(vec3 n,float t){n=normalize(n);float a=dot(n,normalize(vec3(.71,.61,.35)));float b=dot(n,normalize(vec3(-.32,.82,.47)));float p=a*15.+sin(b*5.+t*.65)*1.5-t*.85;float q=b*11.+sin(n.z*5.-t*.45)*1.2+t*.55;float w=clamp(fwidth(p)*.85,.04,.65);float w2=clamp(fwidth(q)*.8,.04,.65);float l=1.-smoothstep(w,w*2.7,abs(sin(p)));float k=1.-smoothstep(w2,w2*2.5,abs(sin(q)));return clamp(l*.8+k*.24,0.,1.);}
 vec3 portalImage(vec4 clip,vec3 fallback){if(hasView<.5||clip.w<=.00001)return fallback;vec2 uv=clip.xy/clip.w*.5+.5;float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));if(edge<=0.)return fallback;return mix(fallback,texture2D(remote,uv).rgb,smoothstep(0.,.025,edge));}`;
 function make(){
  const material=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:{value:null},hasView:{value:0},captureMatrix:{value:new T.Matrix4()},time:{value:0},proximity:{value:0}},
   vertexShader:`varying vec3 worldPoint;varying vec3 worldNormal;void main(){vec4 p=modelMatrix*vec4(position,1.);worldPoint=p.xyz;worldNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:`uniform sampler2D remote;uniform float hasView,time,proximity;uniform mat4 captureMatrix;varying vec3 worldPoint,worldNormal;\n    ${membrane}\n    void main(){
    vec4 clip=captureMatrix*vec4(worldPoint,1.);vec2 uv=clip.xy/max(.00001,clip.w)*.5+.5;
    float rim=pow(1.-abs(dot(normalize(worldNormal),normalize(cameraPosition-worldPoint))),3.);
    vec3 col=vec3(.045,.022,.09)+.035*sin(time*3.+worldPoint.y*.7);
    col=portalImage(clip,col);
    float flow=membrane(worldNormal,time);col=mix(col,vec3(.61,.36,.91),clamp(rim*.48+flow*.19,0.,.8));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  mesh=new T.Mesh(new T.SphereGeometry(1,48,32),material);mesh.name='Surface dimensionnelle sphérique';mesh.castShadow=false;mesh.receiveShadow=false;mesh.raycast=()=>{};group.add(mesh);
  // Analytic ray/sphere surface: write the true boundary depth. Opaque
  // source geometry nearer than the boundary wins; farther geometry is hidden.
  // Unlike the old overlay, this also preserves ordinary transparent depth tests.
  const u=material.uniforms,insideMaterial=new T.ShaderMaterial({transparent:false,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:u.remote,hasView:u.hasView,captureMatrix:u.captureMatrix,time:u.time,proximity:u.proximity,sourceViewProjection:{value:new T.Matrix4()},center:{value:new T.Vector3()},radius:{value:1},eye:{value:new T.Vector3()},cameraWorld:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()}},
   vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`uniform sampler2D remote;uniform float hasView,time,radius,proximity;uniform vec3 center,eye;uniform mat4 captureMatrix,cameraWorld,inverseProjection,sourceViewProjection;varying vec2 vUv;
   ${membrane}
   void main(){vec4 v=inverseProjection*vec4(vUv*2.-1.,1.,1.);vec3 dir=normalize(mat3(cameraWorld)*(v.xyz/max(.00001,v.w)));vec3 a=eye-center;float b=dot(a,dir),c=dot(a,a)-radius*radius,t=-b+sqrt(max(0.,b*b-c));vec3 surface=eye+dir*t;vec4 depthClip=sourceViewProjection*vec4(surface,1.);if(depthClip.w<=0.)discard;gl_FragDepth=clamp(.5+.5*depthClip.z/depthClip.w,0.,1.);vec4 clip=captureMatrix*vec4(surface,1.);vec2 uv=clip.xy/max(.00001,clip.w)*.5+.5;
    vec3 col=vec3(.045,.022,.09)+.035*sin(time*3.+vUv.y*5.);col=portalImage(clip,col);
    vec3 n=normalize(a+dir*t);float rim=pow(1.-abs(dot(n,dir)),2.);float flow=membrane(n,time);col=mix(col,vec3(.61,.36,.91),clamp(.012+rim*(.12+.32*proximity)+flow*(.12+.25*proximity),0.,.8));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  inner=new T.Mesh(new T.PlaneGeometry(2,2),insideMaterial);inner.name='Vue intérieure sphérique';inner.frustumCulled=false;inner.renderOrder=12;inner.visible=false;inner.raycast=()=>{};group.add(inner);
 }
 function releaseView(){view?.dispose();view=null;identity=revision=epoch=null;last=-Infinity;lastQuality=null;cpuMs=0;if(mesh){mesh.material.uniforms.remote.value=null;mesh.material.uniforms.hasView.value=0;}}
 function update(value,time){
  if(!value?.spherical||!value.target){current=null;group.visible=false;releaseView();return false;}
  current=value;group.visible=true;if(!mesh)make();if(identity!==null&&identity!==value.id)releaseView();
  mesh.position.set(value.center.x,value.center.y,value.center.z);mesh.scale.setScalar(value.radius);mesh.updateMatrixWorld(true);mesh.material.uniforms.time.value=time;return true;
 }
 function capture(gpu,camera,opts,request,events=[]){
  if(!current||!mesh||opts.mode!=='mj'||!opts.building||!camera.isPerspectiveCamera)return false;
  const u=mesh.material.uniforms,target=current.target.fly;
  center.set(current.center.x,current.center.y,current.center.z);const inside=camera.position.distanceToSquared(center)<current.radius**2;mesh.visible=!inside;inner.visible=inside;
  u.proximity.value=inside?Math.max(0,Math.min(1,(camera.position.distanceTo(center)/current.radius-.55)/.45)):0;
  if(inside){const v=inner.material.uniforms;v.center.value.copy(center);v.radius.value=current.radius;v.eye.value.copy(camera.position);v.cameraWorld.value.copy(camera.matrixWorld);v.inverseProjection.value.copy(camera.projectionMatrixInverse);v.sourceViewProjection.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);}
  if(!request){u.hasView.value=0;return false;}
  delta.set(target.x-current.center.x,target.y-current.center.y,target.z-current.center.z);
  virtual.copy(camera,false);virtual.matrixAutoUpdate=true;virtual.position.copy(camera.position).add(delta);virtual.quaternion.copy(camera.quaternion);virtual.scale.setScalar(1);virtual.updateMatrixWorld(true);
  virtual.projectionMatrix.copy(camera.projectionMatrix);virtual.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  const quality=opts.localVideo?.portalQuality||opts.map.renderSettings?.portalQuality||'high';
  if(!gpu.getDrawingBufferSize||!gpu.setRenderTarget)return false;
  gpu.getDrawingBufferSize(size);if(!size.x||!size.y)return false;
  const plan=riftCaptureSize(size.x,size.y,quality,gpu.capabilities?.maxTextureSize||Infinity),w=plan.width,h=plan.height;
  // A guard band around the current projection covers small rotations between captures.
  virtual.projectionMatrix.elements[0]/=plan.overscan;virtual.projectionMatrix.elements[5]/=plan.overscan;virtual.projectionMatrix.elements[8]/=plan.overscan;virtual.projectionMatrix.elements[9]/=plan.overscan;virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
  const state=request({map:opts.map,eye:virtual.clone(),exit:target,opts,quality});
  if(!state||state.map!==opts.map||!(state.ready||state.captureAvailable)||!portalRegionCoversExit(state.region,opts.map,target.x,target.z)){u.hasView.value=0;return false;}
  if(identity!==current.id||revision!==state.revision||epoch!==state.epoch){releaseView();identity=current.id;revision=state.revision;epoch=state.epoch;}
  const ready=state.ready===true&&state.handoffReady!==false,now=clock();
  const changed=!!view&&(view.width!==w||view.height!==h||lastQuality!==quality||!lastProjection.equals(virtual.projectionMatrix));
  const decision=riftCaptureDecision({hasView:!!view,age:now-last,distance:virtual.position.distanceTo(lastEye),angle:virtual.quaternion.angleTo(lastRotation),changed,quality,adaptive:opts.localVideo?.portalAdaptive!==false,cpuMs});
  if(!decision.capture){u.hasView.value=1;cached++;return ready;}
  const prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,enabled=shadow?.enabled,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset,hidden=[];
  if(state.sky)skyPosition.copy(state.sky.position);
  try{
   if(!view){view=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});view.texture.generateMipmaps=false;}
   else if(view.width!==w||view.height!==h)view.setSize(w,h);
   for(const node of [...(state.exclude||[]),...(state.portalEntries||[...(state.cache?.values()||[])]).map(e=>e.root).filter(r=>r?.userData.portalSurface)])if(node?.visible){node.visible=false;hidden.push(node);}
   if(state.sky)state.sky.position.copy(virtual.position);
   if(shadow){shadow.enabled=state.retained===true&&state.shadowsEnabled===true;shadow.autoUpdate=false;shadow.needsUpdate=false;}
   if(gpu.info)gpu.info.autoReset=false;gpu.autoClear=true;gpu.setRenderTarget(view);
   if(state.renderPortalCapture)state.renderPortalCapture(gpu,virtual,events,quality,{lightweight:true});else gpu.render(state.scene,virtual);
   // Project source surface points through the same translated destination eye.
   translation.makeTranslation(delta.x,delta.y,delta.z);matrix.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse).multiply(translation);
   u.captureMatrix.value.copy(matrix);u.remote.value=view.texture;u.hasView.value=1;last=now;lastEye.copy(virtual.position);lastRotation.copy(virtual.quaternion);lastProjection.copy(virtual.projectionMatrix);lastQuality=quality;const cost=Math.max(0,clock()-now);cpuMs=captures?cpuMs*.8+cost*.2:cost;cpuTotal+=cost;cpuMax=Math.max(cpuMax,cost);captures++;return ready;
  }catch{releaseView();return false;}
  finally{gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.enabled=enabled;shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;if(state.sky)state.sky.position.copy(skyPosition);for(const n of hidden)n.visible=true;}
 }
 function dispose(){releaseView();if(mesh){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);mesh=null;}if(inner){inner.geometry.dispose();inner.material.dispose();group.remove(inner);inner=null;}current=null;group.visible=false;}
 return {group,update,capture,dispose,stats:()=>({riftVolumeCaptures:captures,riftVolumeActive:Number(group.visible),riftVolumePixels:view?view.width*view.height:0,riftVolumeCached:cached,riftVolumeCaptureCpuMs:cpuTotal,riftVolumeCaptureCpuMaxMs:cpuMax})};
}
