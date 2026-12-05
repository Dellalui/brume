import * as T from './vendor/three.module.min.js';
import {portalRegionCoversExit} from './portal-visuals.mjs';
// One live projective destination image for the actual observer, not six
// cube faces or an equirectangular panorama. The same translation is used
// by riftVolumeExit/translateRiftVolume in the movement controller.
export function createRiftVolumeVisual({clock=()=>performance.now()}={}){
 const group=new T.Group();group.name='Portail sphérique immersif';group.visible=false;
 let mesh=null,inner=null,view=null,current=null,last=-Infinity,identity=null,revision=null,epoch=null,captures=0;
 const virtual=new T.PerspectiveCamera(),size=new T.Vector2(),matrix=new T.Matrix4(),delta=new T.Vector3(),translation=new T.Matrix4(),skyPosition=new T.Vector3(),center=new T.Vector3();
 // World-anchored curved meridians and parallels, independent of screen size.
 const membrane=`float membrane(vec3 n){n=normalize(n);float latitude=asin(clamp(n.y,-1.,1.));float longitude=atan(n.z,n.x);vec2 p=vec2(longitude*6./3.14159265,latitude*6./3.14159265);vec2 d=abs(fract(p+.5)-.5);vec2 w=clamp(fwidth(p)*1.25,vec2(.004),vec2(.12));vec2 line=1.-smoothstep(w,w*2.,d);return max(line.x*smoothstep(.04,.22,1.-abs(n.y)),line.y);}`;
 function make(){
  const material=new T.ShaderMaterial({side:T.DoubleSide,forceSinglePass:true,depthTest:true,depthWrite:true,toneMapped:false,uniforms:{remote:{value:null},hasView:{value:0},captureMatrix:{value:new T.Matrix4()},time:{value:0},proximity:{value:0}},
   vertexShader:`varying vec3 worldPoint;varying vec3 worldNormal;void main(){vec4 p=modelMatrix*vec4(position,1.);worldPoint=p.xyz;worldNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`,
   fragmentShader:`uniform sampler2D remote;uniform float hasView,time,proximity;uniform mat4 captureMatrix;varying vec3 worldPoint,worldNormal;\n    ${membrane}\n    void main(){
    vec4 clip=captureMatrix*vec4(worldPoint,1.);vec2 uv=clip.xy/max(.00001,clip.w)*.5+.5;
    float rim=pow(1.-abs(dot(normalize(worldNormal),normalize(cameraPosition-worldPoint))),3.);
    vec3 col=vec3(.045,.022,.09)+.035*sin(time*3.+worldPoint.y*.7);
    if(hasView>.5&&clip.w>0.&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.))))col=texture2D(remote,uv).rgb;
    float grid=membrane(worldNormal);float pulse=.8+.2*sin(time*2.);col=mix(col,vec3(.65,.39,.96),clamp(rim*.45+grid*.28*pulse,0.,.8));gl_FragColor=vec4(col,1.);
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
    vec3 col=vec3(.045,.022,.09)+.035*sin(time*3.+vUv.y*5.);if(hasView>.5&&clip.w>0.)col=texture2D(remote,clamp(uv,vec2(.001),vec2(.999))).rgb;
    vec3 n=normalize(a+dir*t);float rim=proximity*pow(1.-abs(dot(n,dir)),2.);float grid=membrane(n);float pulse=.8+.2*sin(time*2.);col=mix(col,vec3(.66,.40,.96),clamp(.035+rim*.43+grid*(.23+.40*proximity)*pulse,0.,.85));gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
   }`});
  inner=new T.Mesh(new T.PlaneGeometry(2,2),insideMaterial);inner.name='Vue intérieure sphérique';inner.frustumCulled=false;inner.renderOrder=12;inner.visible=false;inner.raycast=()=>{};group.add(inner);
 }
 function releaseView(){view?.dispose();view=null;identity=revision=epoch=null;last=-Infinity;if(mesh){mesh.material.uniforms.remote.value=null;mesh.material.uniforms.hasView.value=0;}}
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
  const state=request({map:opts.map,eye:virtual.clone(),exit:target,opts,quality});
  if(!state||state.map!==opts.map||!(state.ready||state.captureAvailable)||!portalRegionCoversExit(state.region,opts.map,target.x,target.z)){u.hasView.value=0;return false;}
  if(identity!==current.id||revision!==state.revision||epoch!==state.epoch){releaseView();identity=current.id;revision=state.revision;epoch=state.epoch;}
  const ready=state.ready===true&&state.handoffReady!==false,now=clock();
  if(view&&now-last<33){u.hasView.value=1;return ready;}
  if(!gpu.getDrawingBufferSize||!gpu.setRenderTarget)return false;
  gpu.getDrawingBufferSize(size);if(!size.x||!size.y)return false;
  const cap=quality==='ultra'?1280:quality==='high'?1024:quality==='minimal'?384:quality==='low'?512:768;
  const ratio=Math.min(1,cap/Math.max(size.x,size.y)),w=Math.max(32,Math.round(size.x*ratio)),h=Math.max(32,Math.round(size.y*ratio));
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
   u.captureMatrix.value.copy(matrix);u.remote.value=view.texture;u.hasView.value=1;last=now;captures++;return ready;
  }catch{releaseView();return false;}
  finally{gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.enabled=enabled;shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;if(state.sky)state.sky.position.copy(skyPosition);for(const n of hidden)n.visible=true;}
 }
 function dispose(){releaseView();if(mesh){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);mesh=null;}if(inner){inner.geometry.dispose();inner.material.dispose();group.remove(inner);inner=null;}current=null;group.visible=false;}
 return {group,update,capture,dispose,stats:()=>({riftVolumeCaptures:captures,riftVolumeActive:Number(group.visible),riftVolumePixels:view?view.width*view.height:0})};
}
