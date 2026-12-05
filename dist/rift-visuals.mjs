import * as T from './vendor/three.module.min.js';
import {portalScreenRect,cropPortalProjection,clipPortalProjection,portalRegionCoversExit} from './portal-visuals.mjs';
import {createRiftVolumeVisual} from './rift-volume-visual.mjs';
import {RIFT_RADIUS,riftAxes} from './rift-transfer.mjs';
const poseQuaternion=c=>new T.Quaternion().setFromEuler(new T.Euler(-Math.asin(Math.max(-.995,Math.min(.995,c.tilt||0))), (c.angle||0)+Math.PI/4,c.roll||0,'YXZ'));
const vector=p=>new T.Vector3(p.x,p.y,p.z);
// A real optical window in the source world, not a second canvas or a
// camera cut. The spare portal core supplies the actual destination.
export function createRiftVisual({clock=()=>performance.now()}={}){
 const group=new T.Group();group.name='Faille de translation';group.visible=false;const volume=createRiftVolumeVisual({clock});
 let mesh=null,view=null,framebuffer=null,screen=null,current=null,lastCapture=-Infinity,captureId=null,captureRevision=null,captureEpoch=null;
 const size=new T.Vector2(),virtual=new T.PerspectiveCamera(),projection=new T.Matrix4(),dest=new T.Matrix4(),rotation=new T.Quaternion(),offset=new T.Vector3();
 function make(){
  const geometry=new T.PlaneGeometry(RIFT_RADIUS*2.24,RIFT_RADIUS*2.24),material=new T.ShaderMaterial({
   uniforms:{time:{value:0},progress:{value:0},warp:{value:0},hasView:{value:0},destination:{value:null},captureMatrix:{value:new T.Matrix4()},captureRect:{value:new T.Vector4(0,0,1,1)}},
   transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false,forceSinglePass:true,
   vertexShader:`
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
   `,
   fragmentShader:`
    uniform float time,progress,warp,hasView;
    uniform sampler2D destination;
    uniform mat4 captureMatrix;
    uniform vec4 captureRect;
    varying vec2 vUv;
    void main(){
     vec2 p=vUv*2.0-1.0;float r=length(p);
     float opened=smoothstep(0.0,0.87,progress);
     if(opened<0.003)discard;
     float a=atan(p.y,p.x),q=r/(.89*opened);
     // A moving, torn, spiral aperture rather than a coloured static disc.
     float edge=1.0+0.045*sin(a*7.0-time*5.0)+0.026*sin(a*13.0+time*8.0);
     if(q>edge+.09)discard;
     float rim=smoothstep(.70,.96,q)*(1.0-smoothstep(edge-.025,edge+.09,q));
     float spin=a*5.0+q*15.0-time*9.0;
     float strands=pow(.5+.5*sin(spin+.6*sin(a*3.0-q*12.0)),4.0);
     float pull=(1.0-opened)*2.8+warp*5.5;
     float theta=a+pull*(1.0-q)*(1.0-q)+.55*rim*sin(spin);
     float radius=r*(1.0-.17*rim*strands-.15*warp);
     vec2 warped=vec2(cos(theta),sin(theta))*radius;
     // Project the distorted local point into the actual captured view.
     vec4 clip=captureMatrix*vec4(warped*1.3216,0.0,1.0);
     vec2 uv=(clip.xy/max(.00001,clip.w)*.5+.5-captureRect.xy)/captureRect.zw;
     vec3 col=vec3(.025,.018,.036)+strands*vec3(.15,.12,.19);
     if(hasView>.5&&clip.w>0.0){
      vec3 remote=texture2D(destination,clamp(uv,vec2(.001),vec2(.999))).rgb;
      float border=min(min(uv.x,uv.y),min(1.0-uv.x,1.0-uv.y));
      col=mix(col,remote,smoothstep(-.02,.04,border)*(1.0-.44*rim));
     }
     col=mix(col,vec3(.015,.009,.025),rim*.70);
     col+=rim*strands*vec3(.47,.40,.65)+rim*.12;
     float alpha=1.0-smoothstep(edge-.025,edge+.09,q);
     gl_FragColor=vec4(col,alpha);
     #include <colorspace_fragment>
    }
   `});
  mesh=new T.Mesh(geometry,material);mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=12;mesh.raycast=()=>{};group.add(mesh);
 }
 function releaseView(){view?.dispose();view=null;captureId=captureRevision=captureEpoch=null;lastCapture=-Infinity;if(mesh){mesh.material.uniforms.destination.value=null;mesh.material.uniforms.hasView.value=0;}}
 function releaseFrame(){framebuffer?.dispose();framebuffer=null;if(screen)screen.material.uniforms.source.value=null;}
 function update(value,time){
  current=value;group.visible=!!value?.center;
  if(value?.spherical){if(volume.group.parent!==group)group.add(volume.group);if(mesh)mesh.visible=false;releaseView();if(!value.warp)releaseFrame();return volume.update(value,time);}
  volume.update(null,time);volume.group.removeFromParent();if(mesh)mesh.visible=true;
  if(!group.visible){releaseView();if(!value?.warp)releaseFrame();return !!value?.warp;}
  if(!mesh)make();
  if(!value.target||captureId!==value.id)releaseView();
  mesh.position.copy(vector(value.center));mesh.quaternion.copy(poseQuaternion(value.pose));mesh.updateMatrixWorld(true);
  const u=mesh.material.uniforms;u.time.value=time;u.progress.value=value.progress;u.warp.value=value.warp||0;
  if(!value.warp)releaseFrame();
  return true;
 }
 function capture(gpu,camera,opts,request,events=[]){
  if(current?.spherical)return volume.capture(gpu,camera,opts,request,events);
  if(!current?.target||!mesh||!request||opts.mode!=='mj'||!opts.building){if(mesh)mesh.material.uniforms.hasView.value=0;return false;}
  const u=mesh.material.uniforms,rect=portalScreenRect(mesh,camera,.045);
  if(!rect){u.hasView.value=0;return false;}
  const target=current.target,p=vector(target.fly).addScaledVector(vector(riftAxes(target).forward),-.35),q=poseQuaternion(target),from=poseQuaternion(current.pose);
  rotation.copy(q).multiply(from.invert());
  virtual.copy(camera,false);virtual.matrixAutoUpdate=true;
  virtual.position.copy(offset.copy(camera.position).sub(mesh.position).applyQuaternion(rotation).add(p));
  virtual.quaternion.copy(rotation).multiply(camera.quaternion);virtual.scale.setScalar(1);virtual.updateMatrixWorld(true);
  virtual.projectionMatrix.copy(camera.projectionMatrix);
  dest.compose(p,q,new T.Vector3(1,1,1));
  if(!clipPortalProjection(virtual,dest)){u.hasView.value=0;return false;}
  const quality=opts.localVideo?.portalQuality||opts.map.renderSettings?.portalQuality||'high';
  const state=request({map:opts.map,eye:virtual.clone(),exit:target.fly,opts,quality});
  if(!state||state.map!==opts.map||!(state.ready||state.captureAvailable)||!portalRegionCoversExit(state.region,opts.map,target.fly.x,target.fly.z)){u.hasView.value=0;return false;}
  const now=clock(),revision=state.revision,epoch=state.epoch;
  if(captureId!==current.id||captureRevision!==revision||captureEpoch!==epoch){releaseView();captureId=current.id;captureRevision=revision;captureEpoch=epoch;}
  const ready=state.ready===true&&state.handoffReady!==false;
  // Bound the extra optical pass to 30 Hz, with exact saved projection
  // for intervening frames. The source camera continues at full rate.
  if(view&&now-lastCapture<33){u.hasView.value=1;return ready;}
  if(!gpu.getDrawingBufferSize||!gpu.setRenderTarget)return false;
  gpu.getDrawingBufferSize(size);
  const cap=quality==='ultra'?1280:quality==='high'?1024:quality==='minimal'?384:quality==='low'?512:768;
  const w=Math.max(32,size.x*rect.w),h=Math.max(32,size.y*rect.h),ratio=Math.min(1,cap/Math.max(w,h)),bucket=v=>Math.max(32,Math.ceil(v*ratio/32)*32);
  const width=bucket(w),height=bucket(h),prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,enabled=shadow?.enabled,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset,hidden=[],sky=state.sky?.position.clone();
  try{
   if(!view){view=new T.WebGLRenderTarget(width,height,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});view.texture.generateMipmaps=false;}
   else if(width>view.width*1.25||height>view.height*1.25||width<view.width*.5||height<view.height*.5)view.setSize(width,height);
   for(const node of [...(state.exclude||[]),...(state.portalEntries||[...(state.cache?.values()||[])]).map(e=>e.root).filter(r=>r?.userData.portalSurface)])if(node?.visible){node.visible=false;hidden.push(node);}
   if(state.sky)state.sky.position.copy(virtual.position);
   if(shadow){shadow.enabled=state.retained===true&&state.shadowsEnabled===true;shadow.autoUpdate=false;shadow.needsUpdate=false;}
   if(gpu.info)gpu.info.autoReset=false;gpu.autoClear=true;
   cropPortalProjection(virtual,rect);gpu.setRenderTarget(view);
   if(state.renderPortalCapture)state.renderPortalCapture(gpu,virtual,events,quality,{lightweight:true});else gpu.render(state.scene,virtual);
   projection.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).premultiply(camera.projectionMatrix);
   u.captureMatrix.value.copy(projection);u.captureRect.value.set(rect.x,rect.y,rect.w,rect.h);
   u.destination.value=view.texture;u.hasView.value=1;lastCapture=now;return ready;
  }catch(error){releaseView();return false;}
  finally{
   gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;
   if(shadow){shadow.enabled=enabled;shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}
   if(gpu.info)gpu.info.autoReset=infoAuto;if(sky)state.sky.position.copy(sky);for(const n of hidden)n.visible=true;
  }
 }
 // The dramatic traversal is a real spiral distortion of the image
 // already drawn, not a purple overlay. One framebuffer copy + one quad,
 // only during the two short transition phases. No second world draw.
 function renderWarp(gpu){
  const strength=current?.warp||0;
  if(strength<.005||!gpu.copyFramebufferToTexture||!gpu.getDrawingBufferSize){releaseFrame();return;}
  gpu.getDrawingBufferSize(size);if(!size.x||!size.y)return;
  if(framebuffer&&(framebuffer.image.width!==size.x||framebuffer.image.height!==size.y))releaseFrame();
  if(!framebuffer){framebuffer=new T.FramebufferTexture(size.x,size.y);framebuffer.colorSpace=T.NoColorSpace;framebuffer.minFilter=framebuffer.magFilter=T.LinearFilter;}
  if(!screen){
   const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{source:{value:null},strength:{value:0},spinDirection:{value:1},aspect:{value:1}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`,
    fragmentShader:`varying vec2 vUv;uniform sampler2D source;uniform float strength,spinDirection,aspect;
     void main(){vec2 p=vUv-.5;p.x*=aspect;float r=length(p),a=atan(p.y,p.x),s=smoothstep(0.0,1.0,strength);
      float falloff=exp(-r*r*5.0),twist=spinDirection*s*(10.0*falloff+2.5*(1.0-r));
      float nr=r*(1.0+.95*s*falloff);vec2 uv=vec2(cos(a+twist),sin(a+twist))*nr;uv.x/=aspect;uv+=.5;
      vec2 chroma=(uv-.5)*.021*s;
      vec3 c=vec3(texture2D(source,clamp(uv+chroma,vec2(0.),vec2(1.))).r,texture2D(source,clamp(uv,vec2(0.),vec2(1.))).g,texture2D(source,clamp(uv-chroma,vec2(0.),vec2(1.))).b);
      float core=(1.0-smoothstep(.04,.40,r))*s;float seam=pow(.5+.5*sin(a*5.0+r*18.0+twist),6.0)*falloff*s;
      c*=1.0-.24*core;c+=vec3(.07,.045,.12)*seam;gl_FragColor=vec4(c,1.0);}
    `});
   const scene=new T.Scene(),camera=new T.Camera(),quad=new T.Mesh(new T.PlaneGeometry(2,2),material);quad.frustumCulled=false;scene.add(quad);screen={scene,camera,quad,material};
  }
  const auto=gpu.autoClear,shadow=gpu.shadowMap,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset;
  try{
   gpu.copyFramebufferToTexture(framebuffer);const u=screen.material.uniforms;u.source.value=framebuffer;u.strength.value=strength;u.spinDirection.value=current.arrival?-1:1;u.aspect.value=size.x/size.y;
   gpu.autoClear=false;if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;}if(gpu.info)gpu.info.autoReset=false;
   gpu.render(screen.scene,screen.camera);
  }finally{gpu.autoClear=auto;if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;}
 }
 function dispose(){volume.dispose();releaseView();releaseFrame();if(mesh){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);mesh=null;}if(screen){screen.quad.geometry.dispose();screen.material.dispose();screen=null;}group.visible=false;}
 return {group,update,capture,renderWarp,dispose,stats:volume.stats};
}
