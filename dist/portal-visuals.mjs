import * as T from './vendor/three.module.min.js';
import {normalizePortalConfig,createPortalQualityController,PORTAL_PROFILES,resolvePortalDestination,portalDestinationFrame} from './portals.mjs';

export const portalVertex=`
 uniform mat4 captureViewProjection;
 uniform float proximity;
 varying vec2 vUv;varying vec4 vCaptureClip;
 void main(){
  vUv=uv;vec4 p=vec4(position,1.);
  vCaptureClip=captureViewProjection*modelMatrix*p;
  gl_Position=projectionMatrix*modelViewMatrix*p;
  // Do not let the ordinary camera near plane erase the opening just
  // before the eye crosses it. Preserve normal depth testing elsewhere.
  if(proximity>0.&&gl_Position.w>0.)gl_Position.z=max(gl_Position.z,-gl_Position.w+gl_Position.w*.00002);
 }
`;
export const portalFragment=`
 uniform float elapsed,opacity,enabled,distortion,intensity,detail,shape,hasView;
 uniform vec3 tint;uniform sampler2D destination;
 uniform float captureAspect,proximity;
 uniform vec4 captureRect;
 varying vec2 vUv;varying vec4 vCaptureClip;
 float aperture(vec2 p){
  if(shape>1.5&&shape<2.5)return max(abs(p.x),abs(p.y));
  if(shape>.5&&shape<1.5)return p.y<0.?max(abs(p.x),abs(p.y)):length(p);
  return length(p);
 }
 void main(){
  vec2 p=vUv*2.-1.;
  float r=aperture(p);
  float edge=.90909;
  if(shape>2.5)edge+=.025*sin(13.*atan(p.y,p.x+.00001));
  float aa=max(fwidth(r),.001);
  float inner=1.-smoothstep(edge-aa,edge+aa,r);
  if(inner<.005)discard;
  float dome=sqrt(max(0.,1.-dot(p,p)/(edge*edge)));
  float fresnel=pow(1.-dome,3.);
  float sheen=.5+.5*sin(elapsed+2.*p.x-p.y);
  vec3 pearl=mix(tint,vec3(1.),.78);
  vec3 col=mix(tint*.16,pearl,.12+(.42+.08*sheen)*fresnel);
  if(hasView>.5&&enabled>.5&&vCaptureClip.w>.00001){
   vec2 uv=(vCaptureClip.xy/vCaptureClip.w*.5+.5-captureRect.xy)/captureRect.zw;
   // Refraction grows on approach and relaxes to the exact view at crossing.
   float pulse=4.*proximity*(1.-proximity);
   vec2 refraction=p*dome*.10*pulse*distortion;
   vec3 through=texture2D(destination,clamp(uv-refraction,vec2(.001),vec2(.999))).rgb;
   col=mix(through,pearl,clamp(fresnel*(.20+.50*pulse)*intensity*(1.-proximity),0.,.85));
  }
  gl_FragColor=vec4(col*mix(.45,1.,enabled),inner*opacity*(1.-(1.-hasView)*proximity*.85));
  #include <colorspace_fragment>
 }
`;
const shapes={circle:0,arch:1,gate:2,rift:3};
export function createPortalModel(o){
 const c=normalizePortalConfig(o.portalConfig),w=Math.max(.2,o.w||1),h=Math.max(.1,o.height||1),d=Math.max(.06,Math.min(.5,o.d||.24)),group=new T.Group();
 group.name='Portail · faille lumineuse';
 const material=new T.ShaderMaterial({vertexShader:portalVertex,fragmentShader:portalFragment,uniforms:{elapsed:{value:0},opacity:{value:1},enabled:{value:Number(c.enabled)},distortion:{value:c.distortion},intensity:{value:c.intensity},detail:{value:2},shape:{value:shapes[c.shape]},hasView:{value:0},tint:{value:new T.Color(c.color)},destination:{value:null},captureViewProjection:{value:new T.Matrix4()},captureAspect:{value:1},captureRect:{value:new T.Vector4(0,0,1,1)},proximity:{value:0}},transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
 // The common inspector material handling expects a color on model materials.
 material.color=new T.Color(c.color);material.userData.portalSurface=true;
 const surface=new T.Mesh(new T.PlaneGeometry(w*1.10,h*1.10),material);surface.position.y=h/2;surface.rotation.x=c.pitch;surface.name='Ouverture du portail';surface.userData.ownedGeometry=true;surface.userData.noShadow=true;
 group.add(surface);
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
 p.addScaledVector(n,.0001);
 const plane=new T.Plane().setFromNormalAndCoplanarPoint(n,p).applyMatrix4(camera.matrixWorldInverse);
 const clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),e=camera.projectionMatrix.elements;
 const q=new T.Vector4((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
 const d=clip.dot(q);if(!Number.isFinite(d)||d<1e-5)return false;
 clip.multiplyScalar(2/d);e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();return true;
}
// Homogeneous clipping of the aperture against the screen and eye plane.
// Unlike a frustum-sphere test, this still covers the screen as the eye
// approaches the aperture more closely than the regular near clip.
export function portalScreenRect(surface,camera,padding=.012){
 const {width,height}=surface.geometry.parameters;
 const transform=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(surface.matrixWorld);
 let poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>new T.Vector4(x*width/2,y*height/2,0,1).applyMatrix4(transform));
 for(const side of [p=>p.w-1e-5,p=>p.x+p.w,p=>p.w-p.x,p=>p.y+p.w,p=>p.w-p.y]){
  const clipped=[];
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],da=side(a),db=side(b);
   if(da>=0)clipped.push(a);
   if((da>=0)!==(db>=0))clipped.push(a.clone().lerp(b,da/(da-db)));
  }
  poly=clipped;if(!poly.length)return null;
 }
 const xs=poly.map(p=>p.x/p.w*.5+.5),ys=poly.map(p=>p.y/p.w*.5+.5);
 const x=Math.max(0,Math.min(...xs)-padding),y=Math.max(0,Math.min(...ys)-padding),right=Math.min(1,Math.max(...xs)+padding),top=Math.min(1,Math.max(...ys)+padding);
 return right-x>1e-5&&top-y>1e-5?{x,y,w:right-x,h:top-y}:null;
}
export function cropPortalProjection(camera,rect){
 const crop=new T.Matrix4().set(1/rect.w,0,0,(1-2*rect.x-rect.w)/rect.w,0,1/rect.h,0,(1-2*rect.y-rect.h)/rect.h,0,0,1,0,0,0,0,1);
 camera.projectionMatrix.premultiply(crop);camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();return camera;
}
export function portalApproach(localEye,width,height,shape){
 const x=Math.abs(localEye.x)/Math.max(.1,width/2),y=localEye.y/Math.max(.1,height/2);
 const r=shape==='gate'||shape==='arch'&&y<0?Math.max(x,Math.abs(y)):Math.hypot(x,y);
 const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
 return (1-smooth(.06,1.05,Math.abs(localEye.z)))*(1-smooth(.83,1.08,r));
}
export function createPortalRenderer({clock=()=>performance.now()}={}){
 const adaptive=createPortalQualityController(),frustum=new T.Frustum(),pv=new T.Matrix4(),screen=new T.Vector2(),center=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3(1,1,1),matrix=new T.Matrix4(),virtual=new T.PerspectiveCamera();
 const views=new Map(),interactionWindows=new Map();
 const selectionBox=new T.Box3(),selectionHelper=new T.Box3Helper(selectionBox,0xffd681);selectionHelper.material.depthWrite=false;selectionHelper.material.toneMapped=false;
 let activeMap=null,viewRenders=0,viewPixels=0,costMs=0,preloadMs=0,budgetStops=0,quality='high',visibleCount=0,active=false,viewFailures=0,liveRoots=[],readyCount=0,frameRenders=0,drawCalls=0,triangles=0,closest=Infinity,primaryId=null;
 function forget(id){const v=views.get(id);if(v){v.texture?.dispose();views.delete(id);}}
 function release(){for(const id of views.keys())forget(id);interactionWindows.clear();liveRoots=[];readyCount=0;primaryId=null;}
 function prepare(gpu,world,camera,opts,cache,region,W,{exclude=[],previousCpu=0,priority=false,sky=null,prepareDestination=null,renderCapture=null,effectsFor=null}={}){
  interactionWindows.clear();const now=clock(),map=opts.map;costMs=preloadMs=budgetStops=0;viewPixels=0;visibleCount=0;active=false;liveRoots=[];readyCount=0;frameRenders=drawCalls=triangles=0;closest=Infinity;
  if(activeMap!==map){release();activeMap=map;}
  if(!camera)return false;
  camera.updateMatrixWorld(true);pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  const candidates=[],preloads=[],all=[];const universe={maps:opts.portalWorldMaps||[map]};
  if(gpu.getDrawingBufferSize)gpu.getDrawingBufferSize(screen);else screen.set(1,1);
  const resident=(x,z)=>!region||Math.max(map.width,map.height)<=64||(region.terrainView||region).cell(x,z);
  for(const {root}of cache.values()){
   const surface=root.userData.portalSurface;if(!surface)continue;
   all.push(root);const u=surface.material.uniforms,o=root.userData.object,c=normalizePortalConfig(o?.portalConfig);
   u.hasView.value=0;u.destination.value=null;u.enabled.value=Number(c.enabled);u.opacity.value=root.userData.alpha??1;u.elapsed.value=now/1000*c.animation;u.proximity.value=0;
   if(!root.visible||!o)continue;
   root.updateWorldMatrix(true,true);
   const eye=camera.position.clone().applyMatrix4(surface.matrixWorld.clone().invert());
   const approach=c.enabled&&c.automatic&&opts.mode==='mj'&&camera.isPerspectiveCamera&&o.target?portalApproach(eye,o.w||1,o.height||1,c.shape):0;
   u.proximity.value=approach;
   const rect=camera.isPerspectiveCamera?portalScreenRect(surface,camera):null,visible=!!rect||frustum.intersectsObject(surface);
   if(visible){visibleCount++;if(c.enabled&&c.animation>0)active=true;}
   // The live geometry on the far side can come from the current region
   // or one bounded secondary scene, including another campaign map.
   // Guests never get this MJ-only visibility/streaming path.
   if(!c.enabled||opts.mode!=='mj'||!camera.isPerspectiveCamera||!gpu.isWebGLRenderer||!o.target)continue;
   const dest=resolvePortalDestination(universe,map,o,W);if(!dest)continue;
   const dst=portalDestinationFrame(dest,o,W),remote=dest.target!==map||!resident(dst.x,dst.z);
   surface.getWorldPosition(center);const dist=Math.max(.001,center.distanceTo(camera.position));
   if(dist>camera.far+Math.hypot(o.w||1,o.height||1))continue;
   const area=rect?rect.w*rect.h*Math.max(1,screen.x)*Math.max(1,screen.y):0;
   const candidate={root,surface,o,dst,dest,remote,rect,area,approach,dist};
   if(rect&&c.liveView)interactionWindows.set(o.id,{map:dest.target,remote,ready:false});
   // Preload before the eye reaches the plane, including when the opening
   // is just offscreen or its optical surface is disabled by the user.
   if(remote&&prepareDestination&&c.automatic&&dist<24)preloads.push(candidate);
   if(!rect||!c.liveView||area<16||Math.abs(eye.z)<1e-6||remote&&!prepareDestination)continue;
   closest=Math.min(closest,dist);candidates.push(candidate);
  }
  quality=adaptive.select(opts.localVideo,now,previousCpu,visibleCount>0);
  const settings=opts.localVideo||{},profile=PORTAL_PROFILES[quality];
  // Automatic mode must never turn a valid aperture into a solid screen.
  // Manual minimal remains a deliberate procedural-only choice.
  const pixels=profile.pixels||(settings.portalAdaptive!==false&&settings.portalQuality!=='minimal'?128:0);
  for(const root of all)root.userData.portalSurface.material.uniforms.detail.value=profile.detail;
  // At low automatic quality keep the main opening live, rather than
  // paying for two scene traversals at lower resolution. A small sticky
  // area preference prevents nearly equal secondary portals oscillating.
  const weighted=c=>c.area*(c.o.id===primaryId?1.18:1);
  candidates.sort((a,b)=>b.approach-a.approach||weighted(b)-weighted(a));
  const limit=settings.portalAdaptive!==false&&['low','minimal'].includes(quality)?1:quality==='ultra'?3:2;
  const chosen=pixels&&screen.x>0&&screen.y>0?candidates.slice(0,limit):[];
  primaryId=chosen[0]?.o.id??null;
  // Compute one destination's camera transform before any GPU capture.
  // Keep the closest impending traversal warm ahead of distant windows.
  const warm=preloads.find(c=>c.o.id===opts.portalCrossingId)||chosen.find(c=>c.remote)||preloads.sort((a,b)=>a.dist-b.dist)[0];
  let warmState=null;
  function transformed(c){
   const target=new T.Matrix4();rotation.setFromEuler(new T.Euler(c.dst.pitch||0,-c.dst.heading,0,'YXZ'));
   target.compose(center.set(c.dst.x,c.dst.y,c.dst.z),rotation,scale);
   virtual.copy(camera,false);virtual.matrixAutoUpdate=true;portalViewMatrix(c.surface.matrixWorld,target,camera.matrixWorld,matrix);
   matrix.decompose(virtual.position,virtual.quaternion,virtual.scale);virtual.scale.setScalar(1);
   virtual.updateMatrixWorld(true);virtual.projectionMatrix.copy(camera.projectionMatrix);virtual.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   return target;
  }
  if(warm&&prepareDestination){
   const before=clock();transformed(warm);warmState=prepareDestination({map:warm.dest.target,eye:virtual.clone(),exit:warm.dst,opts,quality});preloadMs=clock()-before;
   active=true;
  }
  if(!chosen.length){for(const id of views.keys())forget(id);return active;}
  active=true;
  const keep=new Set(chosen.map(c=>c.o.id));for(const id of views.keys())if(!keep.has(id))forget(id);
  const ratioByQuality={minimal:.32,low:.48,balanced:.65,high:.82,ultra:1};
  const ratio=ratioByQuality[quality]*(priority&&settings.portalAdaptive!==false?.72:1);
  const captureBudget=Math.max(2,250/(Number(settings.portalTargetFps)||60));
  for(const candidate of chosen){
   // The closest aperture always remains live. Under automatic quality
   // do not submit more views after the first has exhausted the budget.
   // Manual quality preserves its explicit multi-view behavior.
   if(frameRenders>0&&settings.portalAdaptive!==false&&costMs+preloadMs>=captureBudget){budgetStops++;break;}
   const {root,surface,o,dst,dest,remote,rect}=candidate;
   const state=remote?warmState:null;
   if(remote&&(!state||state.map!==dest.target||!(state.region?.terrainView||state.region)?.cell(dst.x,dst.z)))continue;
   const drawScene=state?.scene||world,drawSky=state?.sky||sky;
   const drawPortals=state?[...state.cache.values()].map(e=>e.root).filter(r=>r.userData.portalSurface):all;
   const drawExclude=state?.exclude||exclude;
   const target=transformed(candidate);
   if(!clipPortalProjection(virtual,target))continue;
   cropPortalProjection(virtual,rect);
   let v=views.get(o.id);if(!v){v={texture:null,retryAt:-Infinity};views.set(o.id,v);}
   if(now<v.retryAt)continue;
   // Size the actual visible rectangle, not the whole display. Quantized
   // allocations and a shrink hysteresis prevent target reallocations
   // every time the player moves a few pixels.
   const rw=screen.x*rect.w,rh=screen.y*rect.h,renderScale=Math.min(ratio,pixels/Math.max(rw,rh));
   const bucket=x=>Math.max(16,Math.min(pixels,Math.ceil(x/32)*32));
   const w=bucket(rw*renderScale),h=bucket(rh*renderScale);
   const before=clock(),hidden=[],prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,shadowEnabled=shadow?.enabled,infoAuto=gpu.info?.autoReset,skyPosition=drawSky?.position.clone();
   try{
    if(!v.texture){v.texture=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});v.texture.texture.generateMipmaps=false;v.texture.texture.name='Portal opening '+o.id;}
    else if(v.texture.width>pixels||v.texture.height>pixels||w>v.texture.width*1.25||h>v.texture.height*1.25||w<v.texture.width*.50||h<v.texture.height*.50)v.texture.setSize(w,h);
    for(const obj of [...drawPortals,...drawExclude])if(obj?.visible){obj.visible=false;hidden.push(obj);}
    if(drawSky)drawSky.position.copy(virtual.position);
    const selected=opts.portalBrush?.map===dest.target?opts.portalBrush:opts.portalSelection;
    if(selected?.map===dest.target){
     const root=(state?.cache||cache).get(selected.id)?.root;
     selectionBox.makeEmpty();
     selectionHelper.material.color.set(selected.valid===false?0xff6464:selected.valid===true?0x9be5ad:0xffd681);
     if(selected.bounds){const b=selected.bounds;selectionBox.set(new T.Vector3(b.x,b.z,b.y),new T.Vector3(b.x+b.w,b.z+b.h,b.y+b.d));}
     else if(root?.visible)selectionBox.setFromObject(root);
     else if(selected.block){
      const b=selected.block,base=W.blockBase(dest.target,b.x,b.y,b.z);
      if(base!==null){const h=W.blockSize(dest.target,b.x,b.y,base);selectionBox.set(new T.Vector3(b.x,base,b.y),new T.Vector3(b.x+1,base+h,b.y+1));}
     }
     if(!selectionBox.isEmpty())drawScene.add(selectionHelper);
    }
    if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;if(remote)shadow.enabled=state?.retained===true&&state.shadowsEnabled===true;}if(gpu.info)gpu.info.autoReset=false;
    const callsBefore=gpu.info?.render?.calls||0,trianglesBefore=gpu.info?.render?.triangles||0;
    gpu.autoClear=true;gpu.setRenderTarget(v.texture);
    const capture=state?.renderPortalCapture||(!remote?renderCapture:null),events=effectsFor?.(dest.target);
    if(capture)capture(gpu,virtual,events||[],quality);else gpu.render(drawScene,virtual);
    drawCalls+=Math.max(0,(gpu.info?.render?.calls||0)-callsBefore);triangles+=Math.max(0,(gpu.info?.render?.triangles||0)-trianglesBefore);
    viewRenders++;frameRenders++;viewPixels+=v.texture.width*v.texture.height;
    // Publish only the view rendered from THIS frame's eye. There is no
    // temporal cache of an old camera pose, even when quality is reduced.
    const u=surface.material.uniforms;u.hasView.value=1;u.destination.value=v.texture.texture;u.captureViewProjection.value.copy(pv);u.captureAspect.value=screen.x/screen.y;u.captureRect.value.set(rect.x,rect.y,rect.w,rect.h);liveRoots.push(root);readyCount++;
    const pickCamera=v.pickCamera??=new T.PerspectiveCamera();pickCamera.copy(virtual,false);pickCamera.updateMatrixWorld(true);
    interactionWindows.set(o.id,{map:dest.target,remote,ready:remote?state?.ready===true:true,revision:state?.revision,aimRay:state?.aimRay,camera:pickCamera});
   }catch{viewFailures++;v.retryAt=now+1000;
   }finally{
    selectionHelper.removeFromParent();gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;shadow.enabled=shadowEnabled;}if(gpu.info)gpu.info.autoReset=infoAuto;if(drawSky&&skyPosition)drawSky.position.copy(skyPosition);for(const obj of hidden)obj.visible=true;costMs+=clock()-before;
   }
  }
  return active;
 }
 return {prepare,hasInteractionWindows:()=>interactionWindows.size>0,interactionWindow:id=>interactionWindows.get(id),reflectionExclude:()=>liveRoots,stats:()=>({portalQuality:quality,portalVisible:visibleCount,portalViewsReady:readyCount,portalViewRenders:viewRenders,portalFrameRenders:frameRenders,portalViewPixels:viewPixels,portalDrawCalls:drawCalls,portalTriangles:triangles,portalViewFailures:viewFailures,portalCpuMs:costMs,portalPreloadMs:preloadMs,portalBudgetStops:budgetStops,portalClosest:Number.isFinite(closest)?closest:null}),dispose(){release();selectionHelper.geometry.dispose();selectionHelper.material.dispose();}};
}
