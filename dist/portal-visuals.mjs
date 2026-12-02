import * as T from './vendor/three.module.min.js';
import {normalizePortalConfig,createPortalQualityController,PORTAL_PROFILES,resolvePortalDestination,portalDestinationFrame} from './portals.mjs';

export const portalVertex=`
 uniform mat4 captureViewProjection;
 varying vec2 vUv;varying vec4 vCaptureClip;
 void main(){
  vUv=uv;vec4 p=vec4(position,1.);
  vCaptureClip=captureViewProjection*modelMatrix*p;
  gl_Position=projectionMatrix*modelViewMatrix*p;
 }
`;
export const portalFragment=`
 uniform float elapsed,opacity,enabled,distortion,intensity,detail,shape,hasView;
 uniform vec3 tint;uniform sampler2D destination;
 uniform float captureAspect;
 varying vec2 vUv;varying vec4 vCaptureClip;
 float aperture(vec2 p){
  if(shape>1.5&&shape<2.5)return max(abs(p.x),abs(p.y));
  if(shape>.5&&shape<1.5)return p.y<0.?max(abs(p.x),abs(p.y)):length(p);
  return length(p);
 }
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 vec3 linearize(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
 void main(){
  vec2 p=vUv*2.-1.;float r=aperture(p),a=length(p)>.00001?atan(p.y,p.x):0.;
  float aa=max(fwidth(r),.001),t=elapsed;
  float ragged=shape>2.5?.036*sin(a*13.+sin(a*7.+t*.4)*2.):.009*sin(a*9.+t*.6);
  float edge=.92+ragged;
  if(r>1.05)discard;
  float inner=1.-smoothstep(edge-aa,edge+aa,r);
  float band=(r-edge)/.023;
  float rim=exp(-band*band);
  float halo=exp(-abs(r-edge)*15.);
  float n=noise(vec2(a*4.+t*.15,r*9.-t*.72));
  float fine=.5,filament=0.;
  float flow=pow(.5+.5*sin(r*30.-t*2.7+n*5.),4.);
  if(detail>.5)fine=noise(vec2(a*13.-t*.45,r*29.-t*1.6));
  if(detail>1.5)filament=pow(.5+.5*sin(a*17.+r*13.-t*.8+n*4.),10.);
  if(detail>2.5)fine=mix(fine,noise(vec2(a*23.+t*.3,r*39.-t*2.1)),.27);
  if(detail>3.5)filament+=.25*pow(.5+.5*sin(a*31.-r*27.-t*1.2),12.);
  vec3 cold=mix(tint*.24,vec3(.11,.18,.28),.45);
  vec3 hot=mix(tint,vec3(1.,.98,.91),.68);
  vec3 field=mix(cold,hot,clamp(.24+.32*n+.21*flow+.12*filament,0.,1.));
  float center=pow(max(0.,1.-r),2.);
  field=mix(field,hot,center*.62);
  if(hasView>.5&&enabled>.5&&vCaptureClip.w>.00001){
   // Project the plane using the source camera that produced this cached
   // view. This is resolution-independent and prevents texture swimming
   // between refreshes, including in the water compositor.
   vec2 uv=vCaptureClip.xy/vCaptureClip.w*.5+.5;
   vec2 radial=p/max(length(p),.001);
   float band2=(r-.78)/.21;
   float lens=exp(-band2*band2)*(.006+.012*n)*distortion;
   vec2 delta=radial*lens*vec2(1./max(.1,captureAspect),1.);
   delta+=vec2(-radial.y,radial.x)*lens*.16*sin(a*5.+t);
   vec2 sourceUV=uv+delta;
   vec2 margins=min(sourceUV,1.-sourceUV);
   float valid=smoothstep(0.,.015,min(margins.x,margins.y));
   vec3 through=texture2D(destination,clamp(sourceUV,vec2(.001),vec2(.999))).rgb;
   field=mix(field,mix(through,hot,clamp(halo*.17+fine*.018*intensity,0.,.32)),valid);
  }
  // "active" is reserved by GLSL ES, even when used as a local variable.
  float portalPower=mix(.16,1.,enabled);
  vec3 col=field*inner*portalPower+hot*(rim*.88+halo*.24)*(0.65+.35*fine)*intensity*portalPower;
  float alpha=max(inner,halo*.40)*opacity;
  if(alpha<.005)discard;
  gl_FragColor=vec4(col,alpha);
  #include <colorspace_fragment>
 }
`;
const shapes={circle:0,arch:1,gate:2,rift:3};
function contour(shape,t){
 const x=Math.cos(t),y=Math.sin(t);
 if(shape==='gate')return [x/Math.max(Math.abs(x),Math.abs(y))*.94,y/Math.max(Math.abs(x),Math.abs(y))*.94];
 if(shape==='arch'&&y<0)return [x/Math.max(Math.abs(x),Math.abs(y))*.94,y/Math.max(Math.abs(x),Math.abs(y))*.94];
 const r=shape==='rift'?.94+.023*Math.sin(t*13+Math.sin(t*7)*2):.94;return [x*r,y*r];
}
export function createPortalModel(o){
 const c=normalizePortalConfig(o.portalConfig),w=Math.max(.2,o.w||1),h=Math.max(.1,o.height||1),d=Math.max(.06,Math.min(.5,o.d||.24)),group=new T.Group();
 group.name='Portail · faille lumineuse';
 const material=new T.ShaderMaterial({vertexShader:portalVertex,fragmentShader:portalFragment,uniforms:{elapsed:{value:0},opacity:{value:1},enabled:{value:Number(c.enabled)},distortion:{value:c.distortion},intensity:{value:c.intensity},detail:{value:2},shape:{value:shapes[c.shape]},hasView:{value:0},tint:{value:new T.Color(c.color)},destination:{value:null},captureViewProjection:{value:new T.Matrix4()},captureAspect:{value:1}},transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
 // The common inspector material handling expects a color on model materials.
 material.color=new T.Color(c.color);material.userData.portalSurface=true;
 const surface=new T.Mesh(new T.PlaneGeometry(w*1.10,h*1.10),material);surface.position.y=h/2;surface.name='Ouverture du portail';surface.userData.ownedGeometry=true;surface.userData.noShadow=true;
 const path=new T.CurvePath(),pts=[];
 for(let i=0;i<64;i++){const [x,y]=contour(c.shape,i/64*Math.PI*2);pts.push(new T.Vector3(x*w*.55,y*h*.55+h/2,0));}
 for(let i=0;i<pts.length;i++)path.add(new T.LineCurve3(pts[i],pts[(i+1)%pts.length]));
 const rim=new T.Mesh(new T.TubeGeometry(path,64,Math.max(.018,Math.min(w,h)*.014,d*.20),5,true),new T.MeshBasicMaterial({color:new T.Color(c.color).lerp(new T.Color('#ffffff'),.58),toneMapped:false}));
 rim.name='Bordure spatiale';rim.userData.ownedGeometry=true;rim.userData.noShadow=true;
 group.add(surface,rim);
 group.userData.portalSurface=surface;
 return group;
}
export function portalViewMatrix(source,destination,cameraWorld,out=new T.Matrix4()){
 const flip=new T.Matrix4().makeRotationY(Math.PI);
 return out.copy(destination).multiply(flip).multiply(source.clone().invert()).multiply(cameraWorld);
}
// Adapt the near plane to the destination aperture. The clip plane points
// into the half-space beyond the destination (away from virtual camera).
export function clipPortalProjection(camera,dest){
 const p=new T.Vector3().setFromMatrixPosition(dest),n=new T.Vector3(0,0,1).transformDirection(dest);
 if(n.dot(camera.position.clone().sub(p))>0)n.negate();
 p.addScaledVector(n,.025);
 const plane=new T.Plane().setFromNormalAndCoplanarPoint(n,p).applyMatrix4(camera.matrixWorldInverse);
 const clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),e=camera.projectionMatrix.elements;
 const q=new T.Vector4((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
 const d=clip.dot(q);if(!Number.isFinite(d)||d<1e-5)return false;
 clip.multiplyScalar(2/d);e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();return true;
}
export function createPortalRenderer({clock=()=>performance.now()}={}){
 const adaptive=createPortalQualityController(),frustum=new T.Frustum(),pv=new T.Matrix4(),screen=new T.Vector2(),center=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3(1,1,1),matrix=new T.Matrix4(),virtual=new T.PerspectiveCamera();
 const views=new Map();
 let activeMap=null,lastCapture=-Infinity,viewRenders=0,viewPixels=0,costMs=0,quality='high',visibleCount=0,active=false,viewFailures=0,liveRoots=[],readyCount=0;
 function forget(id){const v=views.get(id);if(v){v.texture?.dispose();views.delete(id);}}
 function release(){for(const id of views.keys())forget(id);lastCapture=-Infinity;liveRoots=[];readyCount=0;}
 function prepare(gpu,world,camera,opts,cache,region,W,{exclude=[],previousCpu=0,priority=false,sky=null}={}){
  const now=clock(),map=opts.map;costMs=0;viewPixels=0;visibleCount=0;active=false;liveRoots=[];readyCount=0;
  if(activeMap!==map){release();activeMap=map;}
  if(!camera)return false;
  camera.updateMatrixWorld(true);pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  const candidates=[],all=[];
  if(gpu.getDrawingBufferSize)gpu.getDrawingBufferSize(screen);else screen.set(1,1);
  const resident=(x,z)=>!region||Math.max(map.width,map.height)<=64||region.cell(x,z);
  for(const {root}of cache.values()){
   const surface=root.userData.portalSurface;if(!surface)continue;
   all.push(root);const u=surface.material.uniforms,o=root.userData.object,c=normalizePortalConfig(o?.portalConfig);
   u.hasView.value=0;u.destination.value=null;u.enabled.value=Number(c.enabled);u.opacity.value=root.userData.alpha??1;u.elapsed.value=now/1000*c.animation;
   if(!root.visible||!o)continue;
   root.updateWorldMatrix(true,true);
   if(!frustum.intersectsObject(surface))continue;
   visibleCount++;if(c.enabled&&c.animation>0)active=true;
   // Same resident, non-secret MJ scene only; no second world streamer.
   if(!c.enabled||!c.liveView||opts.mode!=='mj'||!camera.isPerspectiveCamera||!gpu.isWebGLRenderer||!o.target||o.target!==map.id)continue;
   const dest=resolvePortalDestination({maps:[map]},map,o,W);if(!dest)continue;
   const dst=portalDestinationFrame(dest,o,W);
   if(!resident(dst.x,dst.z))continue;
   surface.getWorldPosition(center);const dist=Math.max(.1,center.distanceTo(camera.position));
   const weight=(o.w||1)*(o.height||1)/(dist*dist);
   if(weight*screen.y*screen.y<16)continue;
   candidates.push({root,surface,o,dest,dst,weight});
  }
  quality=adaptive.select(opts.localVideo,now,previousCpu,visibleCount>0);
  const profile=PORTAL_PROFILES[quality];for(const root of all)root.userData.portalSurface.material.uniforms.detail.value=profile.detail;
  candidates.sort((a,b)=>b.weight-a.weight);
  // Cache both ends of a pair, but never render more than one extra view
  // in a frame. Shared capture cadence keeps the GPU budget bounded.
  const limit=quality==='ultra'?3:2;
  const chosen=profile.pixels&&screen.x>0&&screen.y>0?candidates.slice(0,limit):[];
  if(!chosen.length){if(views.size)release();return active;}
  active=true;
  const keep=new Set(chosen.map(c=>c.o.id));for(const id of views.keys())if(!keep.has(id))forget(id);
  const longest=Math.max(screen.x,screen.y),ratio=Math.min(1,profile.pixels/longest),w=Math.max(16,Math.round(screen.x*ratio)),h=Math.max(16,Math.round(screen.y*ratio));
  const jobs=[];
  for(const c of chosen){
   const {surface,o,dst,dest}=c;
   const key=JSON.stringify([map.id,o.id,dest.linked?.id,surface.matrixWorld.elements,dst.x,dst.y,dst.z,dst.heading,w,h]);
   let v=views.get(o.id);
   if(v?.key!==key){forget(o.id);v={key,texture:null,projection:new T.Matrix4(),ready:false,lastRender:-Infinity,lastAttempt:-Infinity,retryAt:-Infinity};views.set(o.id,v);}
   if(now>=v.retryAt&&now-v.lastRender>=profile.interval)jobs.push({...c,v});
  }
  // Missing/stale windows first, then projected area. Failed captures back
  // off per portal rather than starving the other endpoint.
  jobs.sort((a,b)=>a.v.lastAttempt-b.v.lastAttempt||b.weight-a.weight);
  if(!priority&&now-lastCapture>=profile.interval){
   for(const {root,surface,o,dst,v}of jobs){
    const source=surface.matrixWorld,target=new T.Matrix4();
    rotation.setFromAxisAngle(T.Object3D.DEFAULT_UP,-dst.heading);target.compose(center.set(dst.x,dst.y,dst.z),rotation,scale);
    // Near the plane, hold the previous valid view instead of constructing
    // a singular oblique projection while the camera crosses it.
    const localEye=camera.position.clone().applyMatrix4(source.clone().invert());if(Math.abs(localEye.z)<.06)continue;
    virtual.copy(camera,false);virtual.matrixAutoUpdate=true;portalViewMatrix(source,target,camera.matrixWorld,matrix);matrix.decompose(virtual.position,virtual.quaternion,virtual.scale);virtual.scale.setScalar(1);
    virtual.updateMatrixWorld(true);virtual.projectionMatrix.copy(camera.projectionMatrix);virtual.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    if(!resident(virtual.position.x,virtual.position.z)||!clipPortalProjection(virtual,target))continue;
    lastCapture=now;v.lastAttempt=now;
    const before=clock(),hidden=[],prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset,skyPosition=sky?.position.clone();
    try{
     if(!v.texture){v.texture=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});v.texture.texture.generateMipmaps=false;v.texture.texture.name='Portal destination '+o.id;}
     for(const obj of [...all,...exclude])if(obj?.visible){obj.visible=false;hidden.push(obj);}
     if(sky)sky.position.copy(virtual.position);
     if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;}if(gpu.info)gpu.info.autoReset=false;
     gpu.autoClear=true;gpu.setRenderTarget(v.texture);gpu.render(world,virtual);
     v.projection.copy(pv);v.ready=true;v.lastRender=now;viewRenders++;viewPixels=w*h;
    }catch{v.ready=false;viewFailures++;v.retryAt=now+1000;
    }finally{
     gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;if(sky&&skyPosition)sky.position.copy(skyPosition);for(const obj of hidden)obj.visible=true;costMs=clock()-before;
    }
    break;
   }
  }
  for(const {root,surface,o}of chosen){
   const v=views.get(o.id);if(!v?.ready)continue;
   const u=surface.material.uniforms;u.hasView.value=1;u.destination.value=v.texture.texture;u.captureViewProjection.value.copy(v.projection);u.captureAspect.value=w/h;liveRoots.push(root);readyCount++;
  }
  return active;
 }
 return {prepare,reflectionExclude:()=>liveRoots,stats:()=>({portalQuality:quality,portalVisible:visibleCount,portalViewsReady:readyCount,portalViewRenders:viewRenders,portalViewPixels:viewPixels,portalViewFailures:viewFailures,portalCpuMs:costMs}),dispose:release};
}
