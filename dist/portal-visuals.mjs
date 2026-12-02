import * as T from './vendor/three.module.min.js';
import {normalizePortalConfig,createPortalQualityController,PORTAL_PROFILES,resolvePortalDestination,portalDestinationFrame} from './portals.mjs';

export const portalVertex=`
 uniform mat4 captureViewProjection;
 uniform float nearClip;
 varying vec2 vUv;varying vec4 vCaptureClip;
 void main(){
  vUv=uv;vec4 p=vec4(position,1.);
  // Same-frame captures use the camera-relative model-view matrix. Avoid
  // cancellation of large world coordinates in 32-bit shader arithmetic.
  gl_Position=projectionMatrix*modelViewMatrix*p;
  vCaptureClip=gl_Position;
  // Do not let the ordinary camera near plane erase the opening just
  // before the eye crosses it. Preserve normal depth testing elsewhere.
  if(nearClip>.5&&gl_Position.w>0.)gl_Position.z=max(gl_Position.z,-gl_Position.w+gl_Position.w*.00002);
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
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 vec3 linearize(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
 void main(){
  vec2 p=vUv*2.-1.;float r=aperture(p),a=length(p)>.00001?atan(p.y,p.x):0.;
  float aa=max(fwidth(r),.001),t=elapsed;
  float ragged=shape>2.5?.036*sin(a*13.+sin(a*7.+t*.4)*2.):.009*sin(a*9.+t*.6);
  float edge=.90909+ragged;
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
   float lens=exp(-band2*band2)*(.003+.007*n)*distortion*(1.-proximity);
   vec2 delta=radial*lens*vec2(1./max(.1,captureAspect),1.);
   delta+=vec2(-radial.y,radial.x)*lens*.16*sin(a*5.+t);
   vec2 sourceUV=(uv+delta-captureRect.xy)/max(captureRect.zw,vec2(.0001));
   vec3 through=texture2D(destination,clamp(sourceUV,vec2(.001),vec2(.999))).rgb;
   // At the threshold the opening is an unobstructed view, not a screen
   // covered with fog or a flash. The edge reforms naturally on exit.
   field=mix(through,hot,clamp((halo*.10+fine*.008*intensity)*(1.-proximity),0.,.20));
  }
  // "active" is reserved by GLSL ES, even when used as a local variable.
  float portalPower=mix(.16,1.,enabled);
  float edgePower=1.-proximity;
  vec3 col=field*inner*portalPower+hot*(rim*.72+halo*.17)*(0.65+.35*fine)*intensity*portalPower*edgePower;
  float alpha=max(inner,halo*.34*edgePower)*opacity;
  // A missing capture must not reveal the unrelated world behind the seam.
  if(hasView<.5)col=mix(col,cold*inner*portalPower,proximity);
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
 const material=new T.ShaderMaterial({vertexShader:portalVertex,fragmentShader:portalFragment,uniforms:{elapsed:{value:0},opacity:{value:1},enabled:{value:Number(c.enabled)},distortion:{value:c.distortion},intensity:{value:c.intensity},detail:{value:2},shape:{value:shapes[c.shape]},hasView:{value:0},tint:{value:new T.Color(c.color)},destination:{value:null},captureViewProjection:{value:new T.Matrix4()},captureAspect:{value:1},captureRect:{value:new T.Vector4(0,0,1,1)},proximity:{value:0},nearClip:{value:0}},transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
 // The common inspector material handling expects a color on model materials.
 material.color=new T.Color(c.color);material.userData.portalSurface=true;
 const surface=new T.Mesh(createApertureGeometry(w*1.10,h*1.10),material);surface.position.y=h/2;surface.rotation.x=c.pitch;surface.name='Ouverture du portail';surface.userData.ownedGeometry=true;surface.userData.noShadow=true;
 const path=new T.CurvePath(),pts=[];
 for(let i=0;i<64;i++){const [x,y]=contour(c.shape,i/64*Math.PI*2);pts.push(new T.Vector3(x*w*.55,y*h*.55,0));}
 for(let i=0;i<pts.length;i++)path.add(new T.LineCurve3(pts[i],pts[(i+1)%pts.length]));
 const rim=new T.Mesh(new T.TubeGeometry(path,64,Math.max(.018,Math.min(w,h)*.014,d*.20),5,true),new T.MeshBasicMaterial({color:new T.Color(c.color).lerp(new T.Color('#ffffff'),.58),toneMapped:false}));
 rim.position.y=h/2;rim.rotation.x=c.pitch;rim.name='Bordure spatiale';rim.userData.ownedGeometry=true;rim.userData.noShadow=true;
 group.add(surface,rim);
 group.userData.portalSurface=surface;group.userData.portalRim=rim;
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
// Clip in homogeneous screen space while retaining local coordinates.
// Triangles cannot span the eye plane. Split at the regular near plane
// so only the near portion gets clamped, without a fragment-depth write.
const apertureQuad=(w,h)=>[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
function clipPolygon(poly,side){
 const clipped=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=side(a),db=side(b);
  if(da>=0)clipped.push(a);
  if((da>=0)!==(db>=0)){
   const t=da/(da-db);
   clipped.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,cx:a.cx+(b.cx-a.cx)*t,cy:a.cy+(b.cy-a.cy)*t,cz:a.cz+(b.cz-a.cz)*t,cw:a.cw+(b.cw-a.cw)*t});
  }
 }
 return clipped;
}
export function clipAperturePolygon(width,height,e,padding=.012){
 let poly=apertureQuad(width,height).map(([x,y])=>({x,y,cx:e[0]*x+e[4]*y+e[12],cy:e[1]*x+e[5]*y+e[13],cz:e[2]*x+e[6]*y+e[14],cw:e[3]*x+e[7]*y+e[15]}));
 const near=poly.some(p=>p.cz+p.cw<0);
 for(const side of [p=>p.cw-1e-5,p=>p.cx+p.cw,p=>p.cw-p.cx,p=>p.cy+p.cw,p=>p.cw-p.cy]){
  poly=clipPolygon(poly,side);if(!poly.length)return {poly,near,rect:null};
 }
 const xs=poly.map(p=>p.cx/p.cw*.5+.5),ys=poly.map(p=>p.cy/p.cw*.5+.5);
 const x=Math.max(0,Math.min(...xs)-padding),y=Math.max(0,Math.min(...ys)-padding),right=Math.min(1,Math.max(...xs)+padding),top=Math.min(1,Math.max(...ys)+padding);
 return {poly,near,rect:right-x>1e-5&&top-y>1e-5?{x,y,w:right-x,h:top-y}:null};
}
function apertureProjection(surface,camera,padding=.012){
 const {width,height}=surface.geometry.parameters;
 // Form the relative view before projecting, especially on infinite maps.
 const transform=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,surface.matrixWorld).premultiply(camera.projectionMatrix);
 return clipAperturePolygon(width,height,transform.elements,padding);
}
export function portalScreenRect(surface,camera,padding=.012){return apertureProjection(surface,camera,padding).rect;}
function createApertureGeometry(width,height){
 // Fixed allocation for both pieces of the clipped convex polygon.
 const g=new T.PlaneGeometry(width,height);g.computeBoundingBox();g.computeBoundingSphere();g.setIndex(null);
 for(const [name,size] of [['position',3],['uv',2],['normal',3]])g.setAttribute(name,new T.BufferAttribute(new Float32Array(48*size),size).setUsage(T.DynamicDrawUsage));
 writeAperture(g,[apertureQuad(width,height).map(([x,y])=>({x,y}))]);g.userData.near=false;return g;
}
function writeAperture(g,polys){
 const {width,height}=g.parameters,p=g.attributes.position,uv=g.attributes.uv,n=g.attributes.normal;let i=0;
 for(const poly of polys)for(let j=1;j+1<poly.length;j++)for(const a of [poly[0],poly[j],poly[j+1]]){
  p.setXYZ(i,a.x,a.y,0);uv.setXY(i,a.x/width+.5,a.y/height+.5);n.setXYZ(i,0,0,1);i++;
 }
 p.needsUpdate=uv.needsUpdate=n.needsUpdate=true;g.setDrawRange(0,i);
}
export function updatePortalAperture(surface,projection){
 const g=surface.geometry,near=!!projection?.near&&!!projection.rect;
 if(near){
  const poly=projection.poly,d=p=>p.cz+p.cw;
  writeAperture(g,[clipPolygon(poly,d),clipPolygon(poly,p=>-d(p))]);
 }else if(g.userData.near)writeAperture(g,[apertureQuad(g.parameters.width,g.parameters.height).map(([x,y])=>({x,y}))]);
 g.userData.near=near;surface.frustumCulled=!near;surface.material.uniforms.nearClip.value=Number(near);
 return near;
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
 const views=new Map();
 let activeMap=null,viewRenders=0,viewPixels=0,costMs=0,preloadMs=0,budgetStops=0,quality='high',visibleCount=0,active=false,viewFailures=0,liveRoots=[],readyCount=0,frameRenders=0,drawCalls=0,triangles=0,closest=Infinity,primaryId=null;
 function forget(id){const v=views.get(id);if(v){v.texture?.dispose();views.delete(id);}}
 function release(){for(const id of views.keys())forget(id);liveRoots=[];readyCount=0;primaryId=null;}
 function prepare(gpu,world,camera,opts,cache,region,W,{exclude=[],previousCpu=0,priority=false,sky=null,prepareDestination=null}={}){
  const now=clock(),map=opts.map;costMs=preloadMs=budgetStops=0;viewPixels=0;visibleCount=0;active=false;liveRoots=[];readyCount=0;frameRenders=drawCalls=triangles=0;closest=Infinity;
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
   const rim=root.userData.portalRim;
   if(rim){rim.visible=true;rim.material.transparent=true;rim.material.depthWrite=false;rim.material.opacity=root.userData.alpha??1;}
   if(!root.visible||!o){updatePortalAperture(surface,null);continue;}
   root.updateWorldMatrix(true,true);
   const eye=camera.position.clone().applyMatrix4(surface.matrixWorld.clone().invert());
   const approach=c.enabled&&c.automatic&&opts.mode==='mj'&&camera.isPerspectiveCamera&&o.target?portalApproach(eye,o.w||1,o.height||1,c.shape):0;
   u.proximity.value=approach;
   if(rim){rim.material.opacity=(root.userData.alpha??1)*(1-approach);rim.visible=rim.material.opacity>.005;}
   const projection=camera.isPerspectiveCamera?apertureProjection(surface,camera):null,rect=projection?.rect||null,visible=!!rect||frustum.intersectsObject(surface);
   updatePortalAperture(surface,projection);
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
  const warm=preloads.find(c=>c.o.id===opts.portalCrossingId)||preloads.sort((a,b)=>a.dist-b.dist)[0]||chosen.find(c=>c.remote);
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
  if(!chosen.length){if(views.size)release();return active;}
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
    if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;if(remote)shadow.enabled=state?.retained===true&&state.shadowsEnabled===true;}if(gpu.info)gpu.info.autoReset=false;
    const callsBefore=gpu.info?.render?.calls||0,trianglesBefore=gpu.info?.render?.triangles||0;
    gpu.autoClear=true;gpu.setRenderTarget(v.texture);gpu.render(drawScene,virtual);
    drawCalls+=Math.max(0,(gpu.info?.render?.calls||0)-callsBefore);triangles+=Math.max(0,(gpu.info?.render?.triangles||0)-trianglesBefore);
    viewRenders++;frameRenders++;viewPixels+=v.texture.width*v.texture.height;
    // Publish only the view rendered from THIS frame's eye. There is no
    // temporal cache of an old camera pose, even when quality is reduced.
    const u=surface.material.uniforms;u.hasView.value=1;u.destination.value=v.texture.texture;u.captureViewProjection.value.copy(pv);u.captureAspect.value=screen.x/screen.y;u.captureRect.value.set(rect.x,rect.y,rect.w,rect.h);liveRoots.push(root);readyCount++;
   }catch{viewFailures++;v.retryAt=now+1000;
   }finally{
    gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;shadow.enabled=shadowEnabled;}if(gpu.info)gpu.info.autoReset=infoAuto;if(drawSky&&skyPosition)drawSky.position.copy(skyPosition);for(const obj of hidden)obj.visible=true;costMs+=clock()-before;
   }
  }
  return active;
 }
 return {prepare,reflectionExclude:()=>liveRoots,stats:()=>({portalQuality:quality,portalVisible:visibleCount,portalViewsReady:readyCount,portalViewRenders:viewRenders,portalFrameRenders:frameRenders,portalViewPixels:viewPixels,portalDrawCalls:drawCalls,portalTriangles:triangles,portalViewFailures:viewFailures,portalCpuMs:costMs,portalPreloadMs:preloadMs,portalBudgetStops:budgetStops,portalClosest:Number.isFinite(closest)?closest:null}),dispose:release};
}
