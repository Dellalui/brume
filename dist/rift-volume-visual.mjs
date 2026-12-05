import * as T from './vendor/three.module.min.js';
import {RIFT_CUBE_FACES,riftPanoramaSize,riftPanoramaDue} from './rift-capture-policy.mjs';
import {portalRegionCoversExit} from './portal-visuals.mjs';
// The destination panorama is fixed in world coordinates. Local movement
// changes only which part of the spherical surface is seen, never the
// remote eye or its six capture directions. One face is rendered per frame.
export function createRiftVolumeVisual({clock=()=>performance.now()}={}){
 const group=new T.Group();group.name='Portail sphérique immersif';group.visible=false;
 let mesh=null,inner=null,view=null,current=null,last=-Infinity,identity=null,revision=null,epoch=null,captures=0,cached=0,cpuMs=0,cpuTotal=0,cpuMax=0,lastQuality=null,mask=0,nextFace=0;
 const virtual=new T.PerspectiveCamera(90,1,.05,180),size=new T.Vector2(),skyPosition=new T.Vector3(),center=new T.Vector3(),look=new T.Vector3(),remoteAnchor=new T.Vector3();
 function publish(){if(mesh){const u=mesh.material.uniforms;u.faceMask.value=mask;u.hasView.value=Number(mask!==0);u.remote.value=view?.texture||null;}}
 function setFace(face,target,camera){const [direction,up]=RIFT_CUBE_FACES[face];virtual.position.set(target.x,target.y,target.z);virtual.up.fromArray(up);look.fromArray(direction).add(virtual.position);virtual.lookAt(look);virtual.near=Math.max(.025,camera.near);virtual.far=camera.far;virtual.updateProjectionMatrix();virtual.updateMatrixWorld(true);}
 // Curved travelling bands anchored in sphere coordinates, not screen UV.
 // Continuous trig fields avoid meridian seams and hard grid intersections.
 const membrane=`float membrane(vec3 n,float t){n=normalize(n);float a=dot(n,normalize(vec3(.71,.61,.35)));float b=dot(n,normalize(vec3(-.32,.82,.47)));float p=a*15.+sin(b*5.+t*.65)*1.5-t*.85;float q=b*11.+sin(n.z*5.-t*.45)*1.2+t*.55;float w=clamp(fwidth(p)*.85,.04,.65);float w2=clamp(fwidth(q)*.8,.04,.65);float l=1.-smoothstep(w,w*2.7,abs(sin(p)));float k=1.-smoothstep(w2,w2*2.5,abs(sin(q)));return clamp(l*.8+k*.24,0.,1.);}
 float faceIndex(vec3 n){vec3 a=abs(n);if(a.x>=a.y&&a.x>=a.z)return n.x>=0.?0.:1.;if(a.y>=a.z)return n.y>=0.?2.:3.;return n.z>=0.?4.:5.;}
 bool faceReady(vec3 n){return hasView>.5&&mod(floor(faceMask/exp2(faceIndex(n))),2.)>.5;}
 vec3 portalImage(vec3 n,float flow,vec3 fallback){if(!faceReady(n)){if(flow<.58)discard;return fallback;}return textureCube(remote,n).rgb;}`;
 function make(){
  const material=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:{value:null},hasView:{value:0},faceMask:{value:0},time:{value:0},proximity:{value:0}},
   vertexShader:`varying vec3 worldPoint;varying vec3 worldNormal;void main(){vec4 p=modelMatrix*vec4(position,1.);worldPoint=p.xyz;worldNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:`uniform samplerCube remote;uniform float hasView,faceMask,time,proximity;varying vec3 worldPoint,worldNormal;\n    ${membrane}\n    void main(){
    float rim=pow(1.-abs(dot(normalize(worldNormal),normalize(cameraPosition-worldPoint))),3.);
    vec3 col=vec3(.045,.022,.09)+.035*sin(time*3.+worldPoint.y*.7);
    float flow=membrane(worldNormal,time);col=portalImage(normalize(worldNormal),flow,col);col=mix(col,vec3(.61,.36,.91),clamp(rim*.48+flow*.19,0.,.8));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  mesh=new T.Mesh(new T.SphereGeometry(1,48,32),material);mesh.name='Surface dimensionnelle sphérique';mesh.castShadow=false;mesh.receiveShadow=false;mesh.raycast=()=>{};group.add(mesh);
  // Analytic ray/sphere surface: write the true boundary depth. Opaque
  // source geometry nearer than the boundary wins; farther geometry is hidden.
  // Unlike the old overlay, this also preserves ordinary transparent depth tests.
  const u=material.uniforms,insideMaterial=new T.ShaderMaterial({transparent:false,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:u.remote,hasView:u.hasView,faceMask:u.faceMask,time:u.time,proximity:u.proximity,sourceViewProjection:{value:new T.Matrix4()},center:{value:new T.Vector3()},radius:{value:1},eye:{value:new T.Vector3()},cameraWorld:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()}},
   vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`uniform samplerCube remote;uniform float hasView,faceMask,time,radius,proximity;uniform vec3 center,eye;uniform mat4 cameraWorld,inverseProjection,sourceViewProjection;varying vec2 vUv;
   ${membrane}
   void main(){vec4 v=inverseProjection*vec4(vUv*2.-1.,1.,1.);vec3 dir=normalize(mat3(cameraWorld)*(v.xyz/max(.00001,v.w)));vec3 a=eye-center;float b=dot(a,dir),c=dot(a,a)-radius*radius,t=-b+sqrt(max(0.,b*b-c));vec3 surface=eye+dir*t;vec4 depthClip=sourceViewProjection*vec4(surface,1.);if(depthClip.w<=0.)discard;gl_FragDepth=clamp(.5+.5*depthClip.z/depthClip.w,0.,1.);vec3 n=normalize(a+dir*t);float flow=membrane(n,time);
    vec3 col=portalImage(n,flow,vec3(.12,.055,.25));
    float rim=pow(1.-abs(dot(n,dir)),2.);col=mix(col,vec3(.61,.36,.91),clamp(.012+rim*(.12+.32*proximity)+flow*(.12+.25*proximity),0.,.8));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  inner=new T.Mesh(new T.PlaneGeometry(2,2),insideMaterial);inner.name='Vue intérieure sphérique';inner.frustumCulled=false;inner.renderOrder=12;inner.visible=false;inner.raycast=()=>{};group.add(inner);
 }
 function releaseView(){view?.dispose();view=null;identity=revision=epoch=null;last=-Infinity;lastQuality=null;cpuMs=0;mask=0;nextFace=0;publish();}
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
  if(!request||!gpu.getDrawingBufferSize||!gpu.setRenderTarget)return false;
  const quality=opts.localVideo?.portalQuality||opts.map.renderSettings?.portalQuality||'high';
  gpu.getDrawingBufferSize(size);if(!size.x||!size.y)return false;
  const edge=riftPanoramaSize(size.x,size.y,quality,gpu.capabilities?.maxCubemapSize||Infinity);
  if(view&&(view.width!==edge||lastQuality!==quality||remoteAnchor.x!==target.x||remoteAnchor.y!==target.y||remoteAnchor.z!==target.z))releaseView();
  setFace(nextFace,target,camera);
  const state=request({map:opts.map,eye:virtual.clone(),exit:target,opts,quality});
  if(!state||state.map!==opts.map||!(state.ready||state.captureAvailable)||!portalRegionCoversExit(state.region,opts.map,target.x,target.z))return false;
  if(identity!==current.id||revision!==state.revision||epoch!==state.epoch){releaseView();identity=current.id;revision=state.revision;epoch=state.epoch;setFace(nextFace,target,camera);}
  const ready=state.ready===true&&state.handoffReady!==false,now=clock();
  if(view&&!riftPanoramaDue({mask,age:now-last,quality,cpuMs,adaptive:opts.localVideo?.portalAdaptive!==false})){cached++;return ready&&mask===63;}
  const captureFace=nextFace;
  const prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,enabled=shadow?.enabled,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset,hidden=[];
  if(state.sky)skyPosition.copy(state.sky.position);
  try{
   if(!view){view=new T.WebGLCubeRenderTarget(edge,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});view.texture.generateMipmaps=false;lastQuality=quality;remoteAnchor.set(target.x,target.y,target.z);}
   for(const node of [...(state.exclude||[]),...(state.portalEntries||[...(state.cache?.values()||[])]).map(e=>e.root).filter(r=>r?.userData.portalSurface)])if(node?.visible){node.visible=false;hidden.push(node);}
   if(state.sky)state.sky.position.copy(virtual.position);
   if(shadow){shadow.enabled=state.retained===true&&state.shadowsEnabled===true;shadow.autoUpdate=false;shadow.needsUpdate=false;}
   if(gpu.info)gpu.info.autoReset=false;gpu.autoClear=true;gpu.setRenderTarget(view,captureFace,0);
   if(state.renderPortalCapture)state.renderPortalCapture(gpu,virtual,events,quality,{lightweight:true});else gpu.render(state.scene,virtual);
   mask|=1<<captureFace;nextFace=(captureFace+1)%6;publish();last=now;
   const cost=Math.max(0,clock()-now);cpuMs=captures?cpuMs*.8+cost*.2:cost;cpuTotal+=cost;cpuMax=Math.max(cpuMax,cost);captures++;return ready&&mask===63;
  }catch{mask&=~(1<<captureFace);publish();last=now;return false;}
  finally{gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.enabled=enabled;shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;if(state.sky)state.sky.position.copy(skyPosition);for(const n of hidden)n.visible=true;}
 }
 function dispose(){releaseView();if(mesh){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);mesh=null;}if(inner){inner.geometry.dispose();inner.material.dispose();group.remove(inner);inner=null;}current=null;group.visible=false;}
 return {group,update,capture,dispose,stats:()=>({riftVolumeCaptures:captures,riftVolumeActive:Number(group.visible),riftVolumeFaces:(mask&1)+((mask>>1)&1)+((mask>>2)&1)+((mask>>3)&1)+((mask>>4)&1)+((mask>>5)&1),riftVolumePixels:view?6*view.width*view.height:0,riftVolumeCached:cached,riftVolumeCaptureCpuMs:cpuTotal,riftVolumeCaptureCpuMaxMs:cpuMax})};
}
