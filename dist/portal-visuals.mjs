import * as T from './vendor/three.module.min.js';
import {normalizePortalConfig,createPortalQualityController,PORTAL_PROFILES,resolvePortalDestination,resolvePortalObservation,portalObservationKey,portalDestinationFrame,portalBodyContact,portalPassageAllowed} from './portals.mjs';
import {actorRenderPose} from './play-presentation.mjs';
import {routeMarkers,routeMarkerGeometry} from './path-markers.mjs';
import {PORTAL_APERTURE_PAD,portalShapeIndex,portalShapeRadius,portalShapeContains,portalShapeGLSL,portalHalfWidth,portalHalfHeight} from './portal-shapes.mjs';

export const portalVertex=`
 uniform mat4 captureViewProjection;
 uniform float nearClip,captureCached;
 varying vec2 vUv;varying vec4 vCaptureClip;
 void main(){
  vUv=uv;vec4 p=vec4(position,1.);
  // Same-frame captures use the camera-relative model-view matrix. Avoid
  // cancellation of large world coordinates in 32-bit shader arithmetic.
  gl_Position=projectionMatrix*modelViewMatrix*p;
  vCaptureClip=captureCached>.5?captureViewProjection*p:gl_Position;
  // Do not let the ordinary camera near plane erase the opening just
  // before the eye crosses it. Preserve normal depth testing elsewhere.
  if(nearClip>.5&&gl_Position.w>0.)gl_Position.z=max(gl_Position.z,-gl_Position.w+gl_Position.w*.00002);
 }
`;
export const portalFragment=`
 uniform float elapsed,opacity,enabled,distortion,intensity,detail,shape,hasView,frameWidth,viewBlend,loading,captureCached;
 uniform vec3 tint;uniform sampler2D destination;
 uniform float captureAspect,proximity,highlight,bodyOverlap,riftStyle,riftProgress;
 uniform mat4 captureViewProjection;
 uniform vec4 captureRect;
 varying vec2 vUv;varying vec4 vCaptureClip;
 ${portalShapeGLSL}
 void main(){
  vec2 p=(vUv*2.-1.)*${PORTAL_APERTURE_PAD.toFixed(2)};
  float r=portalRadius(shape,p);
  // Translation rifts use the original torn spiral, not the standard
  // pearlescent bubble. The live capture still uses the shared projection.
  if(riftStyle>.5){
   float opened=smoothstep(0.,1.,riftProgress);
   if(opened<.003||r>1.)discard;
   float a=atan(p.y,p.x+.000011),q=r/(.96*opened);
   float edge=1.+.045*sin(a*7.-elapsed*5.)+.026*sin(a*13.+elapsed*8.);
   if(q>edge+.09)discard;
   // The aperture writes its real plane depth. Fully transparent edge
   // fragments must never write an invisible disk into the depth buffer.
   float alpha=(1.-smoothstep(edge-.025,edge+.09,q))*(1.-smoothstep(.985,1.,r));
   if(alpha<.005)discard;
   float rim=smoothstep(.70,.96,q)*(1.-smoothstep(edge-.025,edge+.09,q));
   float spin=a*5.+q*15.-elapsed*9.;
   float strands=pow(.5+.5*sin(spin+.6*sin(a*3.-q*12.)),4.);
   float theta=a+(1.-opened)*2.8*(1.-q)*(1.-q)+.55*rim*sin(spin);
   float radius=r*(1.-.17*rim*strands);
   vec2 warped=vec2(cos(theta),sin(theta))*radius;
   // The two-block aperture has one world unit per normalized axis.
   // Adjust its homogeneous capture coordinate, including perspective
   // and cached capture, rather than stretching an arbitrary UV crop.
   vec2 delta=warped-p;
   vec4 clip=vCaptureClip+captureViewProjection[0]*delta.x+captureViewProjection[1]*delta.y;
   vec3 col=vec3(.025,.018,.036)+strands*vec3(.15,.12,.19);
   if(hasView>.5&&enabled>.5&&clip.w>.00001){
    vec2 uv=(clip.xy/clip.w*.5+.5-captureRect.xy)/captureRect.zw;
    vec3 remote=texture2D(destination,clamp(uv,vec2(.001),vec2(.999))).rgb;
    float border=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
    col=mix(col,remote,smoothstep(0.,.04,border)*(1.-.44*rim)*viewBlend);
   }
   col=mix(col,vec3(.015,.009,.025),rim*.70);
   col+=rim*strands*vec3(.47,.40,.65)+rim*.12;
   gl_FragColor=vec4(col,alpha*opacity*mix(1.,.35,bodyOverlap));
   #include <colorspace_fragment>
   return;
  }
  // One continuous membrane. Antialias only the silhouette; the halo
  // is inside it, and follows precisely the same radius even at corners.
  float aa=clamp(fwidth(r)*.65,.001,.04);
  float inner=1.-smoothstep(1.-aa,1.+aa,r);
  if(inner<.005)discard;
  float dome=sqrt(max(0.,1.-r*r));
  float fresnel=pow(1.-dome,3.);
  float rim=smoothstep(1.-frameWidth,1.,r);
  float sheen=.5+.5*sin(elapsed+2.*p.x-p.y);
  vec3 pearl=mix(tint,vec3(1.),.78);
  vec3 col=mix(tint*.16,pearl,.12+(.28+.05*sheen)*fresnel+.22*rim);
  float pending=loading;
  if(hasView>.5&&captureCached>.5&&vCaptureClip.w<=.00001)pending=1.;
  if(hasView>.5&&enabled>.5&&vCaptureClip.w>.00001){
   vec2 uv=(vCaptureClip.xy/vCaptureClip.w*.5+.5-captureRect.xy)/captureRect.zw;
   // Refraction grows on approach and relaxes to the exact view at crossing.
   float pulse=4.*proximity*(1.-proximity);
   vec2 refraction=(p/${PORTAL_APERTURE_PAD.toFixed(2)})*dome*.075*pulse*distortion;
   vec2 edgeRoom=max(vec2(0.),min(uv,1.-uv));
   refraction=clamp(refraction,-edgeRoom*.85,edgeRoom*.85);
   vec3 through=texture2D(destination,clamp(uv-refraction,vec2(.001),vec2(.999))).rgb;
   // A previous crop may not contain newly exposed portions of the aperture.
   // Never stretch the last texel into a large stripe at the screen edge.
   float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
   // A deferred crop may expose new pixels during shake or a turn. Fade
   // its coverage instead of cutting the portal along a hard diagonal.
   float coverage=captureCached>.5?smoothstep(0.,.065,edge):step(0.,edge);
   col=mix(col,mix(through,pearl,clamp((fresnel*(.18+.26*pulse)+rim*.26)*intensity*(1.-proximity),0.,.75)),viewBlend*coverage);
   if(captureCached>.5)pending=max(pending,1.-coverage);
  }
  // A pending live capture is a translucent, flowing pearl membrane.
  // Keep the exact aperture mask and bright rim; no extra texture or pass.
  float membraneAlpha=1.;
  if(pending>.001&&enabled>.5){
   float t=elapsed*.9;
   vec2 flow=p+vec2(.15*sin(3.*p.y-t),.12*sin(3.2*p.x+t*.7));
   float wave=.5+.5*sin(6.*flow.y+2.*flow.x-2.*t);
   float eddy=.5+.5*sin(4.*flow.x-3.*flow.y+t);
   float mist=smoothstep(.15,.85,wave*.7+eddy*.3);
   float shimmer=.5+.5*sin(t*1.6);
   vec3 vapor=mix(tint*.24,pearl,.18+.48*mist+.24*rim);
   col=mix(col,vapor,pending*.78);
   membraneAlpha=mix(1.,mix(.30+.30*mist+.04*shimmer,.94,rim),pending);
  }
  // Tactical readability: only the membrane yields to an intersecting
  // character. The true parallax capture and the shaped rim stay intact.
  float emphasis=max(highlight,bodyOverlap);
  float selectedRim=smoothstep(.87,.98,r);
  float gold=smoothstep(.70,.91,r)*emphasis;
  col=mix(col,vec3(1.,.64,.12),gold*.97);
  membraneAlpha=mix(membraneAlpha,max(.12,selectedRim*.96),bodyOverlap);
  gl_FragColor=vec4(col*mix(.45,1.,enabled),inner*opacity*membraneAlpha);
  #include <colorspace_fragment>
 }
`;
export function createPortalModel(o){
 if(o.portalConfig?.sphereRadius){const g=new T.Group(),r=o.portalConfig.sphereRadius;
  const m=new T.Mesh(new T.SphereGeometry(r,32,20),new T.MeshBasicMaterial({color:0x9b58e8,transparent:true,opacity:.35,wireframe:true,depthWrite:false}));m.position.y=portalHalfHeight(o.height);m.userData.ownedGeometry=true;m.userData.noShadow=true;g.add(m);g.userData.spherePreview=m;return g;}
 if(o.portalConfig?.riftSphere)return new T.Group(); // drawn by the shared spatial sphere renderer
 const c=normalizePortalConfig(o.portalConfig),w=portalHalfWidth(o.w)*2,h=portalHalfHeight(o.height)*2,group=new T.Group();
 group.name='Portail · faille lumineuse';
 const material=new T.ShaderMaterial({vertexShader:portalVertex,fragmentShader:portalFragment,uniforms:{elapsed:{value:0},opacity:{value:1},enabled:{value:Number(c.enabled)},distortion:{value:c.distortion},intensity:{value:c.intensity},detail:{value:2},shape:{value:portalShapeIndex(c.shape)},frameWidth:{value:c.frameWidth},hasView:{value:0},viewBlend:{value:1},loading:{value:0},tint:{value:new T.Color(c.color)},destination:{value:null},captureViewProjection:{value:new T.Matrix4()},captureCached:{value:0},captureAspect:{value:1},captureRect:{value:new T.Vector4(0,0,1,1)},proximity:{value:0},nearClip:{value:0},highlight:{value:0},bodyOverlap:{value:0},riftStyle:{value:Number(!!c.riftUntil)},riftProgress:{value:1}},transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
 // The common inspector material handling expects a color on model materials.
 material.color=new T.Color(c.color);material.userData.portalSurface=true;
 const surface=new T.Mesh(createApertureGeometry(w*PORTAL_APERTURE_PAD,h*PORTAL_APERTURE_PAD),material);surface.position.y=h/2;surface.rotation.x=c.pitch;surface.name='Ouverture du portail';surface.userData.ownedGeometry=true;surface.userData.noShadow=true;
 // The quad is intentionally larger than the silhouette for antialiasing.
 // Filter raycast results with the same shape equation as traversal.
 surface.raycast=function(raycaster,intersects){
  const first=intersects.length;
  T.Mesh.prototype.raycast.call(this,raycaster,intersects);
  for(let j=intersects.length-1;j>=first;j--){
   const uv=intersects[j].uv;
   if(!uv||!(raycaster.portalEditPick?Math.abs(uv.x*2-1)<=1&&Math.abs(uv.y*2-1)<=1:portalShapeContains(c.shape,(uv.x*2-1)*PORTAL_APERTURE_PAD,(uv.y*2-1)*PORTAL_APERTURE_PAD)))intersects.splice(j,1);
  }
 };
 group.add(surface);
 group.userData.portalSurface=surface;
 return group;
}
// The camera and the watched character use the same presentation pose.
 // Fixed azimuth avoids swinging the whole world whenever the actor turns.
 // Smoothing is time-based, never a simulation update, and snaps on teleports.
export function sampleObservationPose(previous,raw,now){
 const jump=!previous||now-previous.at>500||Math.hypot(raw.x-previous.x,raw.y-previous.y,raw.z-previous.z)>4;
 const heading=previous?.heading??-raw.facing;
 if(jump)return {...raw,heading,at:now};
 const a=1-Math.exp(-Math.max(0,now-previous.at)/65),turn=Math.atan2(Math.sin(raw.facing-previous.facing),Math.cos(raw.facing-previous.facing));
 return {...raw,x:previous.x+(raw.x-previous.x)*a,y:previous.y+(raw.y-previous.y)*a,z:previous.z+(raw.z-previous.z)*a,facing:previous.facing+turn*a,heading,at:now};
}
// A real, tilted destination plane follows the target. Its normal is
// the third-person viewing axis. The target lies 3.5 cells behind it;
// the source eye's real offset is carried through the plane unchanged.
export function observationPlane(pose,out=new T.Matrix4()){
 const q=new T.Quaternion().setFromEuler(new T.Euler(-Math.asin(.82),pose.heading,0,'YXZ'));
 const position=new T.Vector3(pose.x,pose.z+pose.eyeHeight,pose.y).add(new T.Vector3(0,0,3.5).applyQuaternion(q));
 q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI));
 return out.compose(position,q,new T.Vector3(1,1,1));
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
function apertureProjection(surface,camera,padding=.045){
 const {width,height}=surface.geometry.parameters;
 // Form the relative view before projecting, especially on infinite maps.
 const transform=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,surface.matrixWorld).premultiply(camera.projectionMatrix);
 return clipAperturePolygon(width,height,transform.elements,padding);
}
export function portalScreenRect(surface,camera,padding=.045){return apertureProjection(surface,camera,padding).rect;}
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
 const x=localEye.x/portalHalfWidth(width),y=localEye.y/portalHalfHeight(height);
 const r=portalShapeRadius(shape,x,y);
 const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
 return (1-smooth(.06,1.05,Math.abs(localEye.z)))*(1-smooth(.83,1.08,r));
}
// The destination must have a guard band of actual detailed terrain,
// not just its central exit cell at the edge of a resident region.
export function portalRegionCoversExit(region,map,x,z,margin=16){
 if(!region||Math.max(map.width,map.height)<=64)return true;
 const view=region.terrainView||region;
 for(const dx of [-margin,0,margin])for(const dz of [-margin,0,margin]){
  const a=x+dx,b=z+dz;
  if(a<0||b<0||a>=map.width||b>=map.height)continue;
  if(!view.cell(a,b))return false;
 }
 return true;
}
export function createPortalRenderer({clock=()=>performance.now()}={}){
 const adaptive=createPortalQualityController(),frustum=new T.Frustum(),pv=new T.Matrix4(),screen=new T.Vector2(),center=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3(1,1,1),matrix=new T.Matrix4(),virtual=new T.PerspectiveCamera();
 const views=new Map(),interactionWindows=new Map(),warmAttempts=new Map(),followPoses=new Map();
 const MAX_VIEWS=4,WARM_DWELL=4000,WARM_TIMEOUT=12000,EYE_EPSILON2=1e-6;
 const ease=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 const previousEye=new T.Vector3();let eyeKnown=false;
 let warmChoice=null,cachedCount=0;
 const selectionBox=new T.Box3(),selectionHelper=new T.Box3Helper(selectionBox,0xffd681);selectionHelper.material.depthWrite=false;selectionHelper.material.toneMapped=false;
 const routeGroup=new T.Group();routeGroup.name='Trajet visible à travers le portail';let routeKey='';
 function updateRoute(points){const key=JSON.stringify(points||[]);if(key===routeKey)return;routeKey=key;for(const child of [...routeGroup.children]){child.removeFromParent();child.geometry.dispose();child.material.dispose();}if(!points?.length)return;
  const {border,ink}=routeMarkerGeometry(routeMarkers(points));for(const [positions,color,order] of [[border,'#182820',11],[ink,'#efd39b',12]]){if(!positions.length)continue;const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color,transparent:true,opacity:.96,depthTest:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));mesh.renderOrder=order;mesh.raycast=()=>{};routeGroup.add(mesh);}
 }
 let portalRootVisits=0,activeMap=null,viewRenders=0,viewPixels=0,costMs=0,preloadMs=0,budgetStops=0,quality='high',visibleCount=0,active=false,viewFailures=0,liveRoots=[],readyCount=0,frameRenders=0,drawCalls=0,triangles=0,closest=Infinity,primaryId=null;
 function forget(id){const v=views.get(id);if(v){v.texture?.dispose();views.delete(id);}}
 function release(){for(const id of views.keys())forget(id);interactionWindows.clear();warmAttempts.clear();followPoses.clear();warmChoice=null;liveRoots=[];readyCount=0;primaryId=null;cachedCount=0;eyeKnown=false;}
 function prepare(gpu,world,camera,opts,cache,region,W,{portalEntries=null,exclude=[],previousCpu=0,priority=false,sky=null,prepareDestination=null,renderCapture=null,effectsFor=null}={}){
  interactionWindows.clear();portalRootVisits=0;const now=clock(),map=opts.map;costMs=preloadMs=budgetStops=0;viewPixels=0;visibleCount=0;active=false;liveRoots=[];readyCount=cachedCount=0;frameRenders=drawCalls=triangles=0;closest=Infinity;
  if(activeMap!==map){release();activeMap=map;}
  if(!camera)return false;
  camera.updateMatrixWorld(true);pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  const moving=eyeKnown&&previousEye.distanceToSquared(camera.position)>EYE_EPSILON2;
  previousEye.copy(camera.position);eyeKnown=true;
  const candidates=[],preloads=[],all=[],cacheEligible=new Map();const universe={maps:opts.portalWorldMaps||[map]},player=opts.mode!=='mj';
  const followed=map.camera?.mode==='third'?(map.objects||[]).find(o=>W.character(o)&&o.id===(map.camera.followId||opts.selection)):null;
  const liveQuality=opts.localVideo?.portalAdaptive!==false||opts.localVideo?.portalQuality!=='minimal';
  if(gpu.getDrawingBufferSize)gpu.getDrawingBufferSize(screen);else screen.set(1,1);
  const resident=(x,z)=>portalRegionCoversExit(region,map,x,z),wallTime=Date.now();
  // The scene already prunes its cache each frame. Reuse that ordered portal-only list.
  for(const {root}of portalEntries??cache.values()){
   portalRootVisits++;
   const surface=root.userData.portalSurface;if(!surface)continue;
   all.push(root);const u=surface.material.uniforms,o=root.userData.object,c=normalizePortalConfig(o?.portalConfig);
   u.riftStyle.value=Number(!!c.riftUntil);u.riftProgress.value=1;
   if(c.riftUntil){surface.visible=c.riftUntil>wallTime;if(!surface.visible){updatePortalAperture(surface,null);continue;}const remaining=c.riftUntil-wallTime;u.riftProgress.value=Math.max(0,Math.min(1,(c.riftDuration*1000-remaining)/220,remaining/250));}
   u.hasView.value=0;u.captureCached.value=0;u.viewBlend.value=1;u.loading.value=0;u.destination.value=null;u.enabled.value=Number(c.enabled);u.opacity.value=root.userData.alpha??1;u.elapsed.value=now/1000*c.animation;u.proximity.value=0;
   const nearby=!!(o&&root.visible&&followed&&W.levelOf(followed)===W.levelOf(o)&&portalPassageAllowed(o,'character')&&portalBodyContact(map,followed,o,W,{reach:.85,margin:.15,pose:opts.remotePoses?.get(followed.id)}));
   u.highlight.value=Number(!!o&&(nearby||o.id===opts.portalHighlightId||opts.portalHighlightIds?.includes(o.id)||o.id===opts.portalRoute?.portalId||o.id===opts.portalCrossingId||opts.mode==='mj'&&o.id===opts.selection));
   const overlap=!!(o&&root.visible&&followed&&W.levelOf(followed)===W.levelOf(o)&&Math.abs(Math.sin(c.pitch))>=.5&&portalBodyContact(map,followed,o,W,{reach:.28,margin:.26,pose:opts.remotePoses?.get(followed.id)}));
   u.bodyOverlap.value=Number(overlap);
   // No opaque-depth disk can cover the tracked character. Ordinary
   // terrain/actor depth tests still apply; the portal resumes depth
   // writing on the very next frame after the overlap ends.
   // The natural ocean capture is drawn later (renderOrder 40).
   // Its depth test must see the aperture, exactly like a normal portal.
   // Keep ghost/fog fades and character-overlap exceptions unchanged.
   surface.material.depthWrite=(root.userData.alpha??1)>.55&&!overlap;
   if(!root.visible||!o){updatePortalAperture(surface,null);continue;}
   root.updateWorldMatrix(true,true);
   const eye=camera.position.clone().applyMatrix4(surface.matrixWorld.clone().invert());
   const grant=player?opts.portalViews?.get(o.id):null;
   const approach=c.viewMode!=='observe'&&c.enabled&&c.automatic&&(!player&&o.target||grant)&&camera.isPerspectiveCamera?portalApproach(eye,o.w||1,o.height||1,c.shape):0;
   u.proximity.value=approach;
   const projection=camera.isPerspectiveCamera?apertureProjection(surface,camera):null,rect=projection?.rect||null,visible=!!rect||frustum.intersectsObject(surface);
   updatePortalAperture(surface,projection);
   if(visible){visibleCount++;if(c.enabled&&(c.animation>0||u.highlight.value))active=true;}
   // The live geometry on the far side can come from the current region
   // or one bounded secondary scene, including another campaign map.
   // A controlled character only receives an explicitly authorized,
   // filtered destination snapshot, never the original MJ map.
   if(!c.enabled||!camera.isPerspectiveCamera||!gpu.isWebGLRenderer||player&&!grant||!player&&!o.target&&c.viewMode!=='observe')continue;
   const observed=!player&&c.viewMode==='observe'?resolvePortalObservation(universe,map,o,W):null;
   const dest=player?{target:grant.map}:observed||resolvePortalDestination(universe,map,o,W);if(!dest)continue;
   const dst=player?grant.frame:observed?observed.frame:portalDestinationFrame(dest,o,W);
   const observation=dst?.observation||null,observationKey=portalObservationKey(observation),observedActor=observation?(observed?.actor||dest.target.objects.find(a=>a.id===observation.actorId&&W.character(a))):null;
   if((c.viewMode==='observe')!==!!observation||observation&&!observedActor)continue;
   // An observation has its own camera and cut uniforms, even on the
   // source map. The secondary core cannot alter the foreground view.
   const remote=!!observation||player||dest.target!==map||!resident(dst.x,dst.z);
   surface.getWorldPosition(center);const dist=Math.max(.001,center.distanceTo(camera.position));
   if(dist>camera.far+Math.hypot(o.w||1,o.height||1))continue;
   const area=rect?rect.w*rect.h*Math.max(1,screen.x)*Math.max(1,screen.y):0;
   const revision=[dest.target.blockRevision||0,dest.target.buildRevision||0,dest.target.forestRevision||0,dest.target.editLevel||0,dest.target.portalViewVisibilityVersion||0,dest.target.width,dest.target.height];
   const side=Math.sign(eye.z)||1;
   let followPose=null;
   if(observation){
    const previous=followPoses.get(o.id),visual=dest.target===map?opts.remotePoses?.get(observedActor.id):null;
    const raw={...(visual||actorRenderPose(observedActor,dest.target)),eyeHeight:Math.min(3.5,Math.max(1.3,W.eyeHeight(observedActor)*.85))};
    const compatible=previous?.map===dest.target&&previous.key===observationKey;
    followPose=sampleObservationPose(compatible?previous.pose:null,raw,now);
    followPoses.set(o.id,{map:dest.target,key:observationKey,pose:followPose});
   }
   const key=JSON.stringify([opts.mode,revision,observation?observationKey:[dst.x,dst.y,dst.z,dst.heading,dst.pitch],side,c.shape,o.w,o.height,grant?.version]);
   const candidate={root,surface,o,dst,dest,remote,rect,area,approach,dist,key,poly:projection?.poly,observation,observationKey,observedActor,followPose,side};
   if(rect&&c.liveView&&!observation)interactionWindows.set(o.id,{map:dest.target,remote,ready:false});
   // The actual crossing wait remains mist even in procedural-only mode.
   if(visible&&o.id===opts.portalCrossingId){u.loading.value=1;active=true;}
   // Preload before the eye reaches the plane, including when the opening
   // is just offscreen or its optical surface is disabled by the user.
   // A per-portal teleport-only setting must not spend any preview budget.
   if(c.liveView&&remote&&prepareDestination&&shouldPreloadPortal(dist,visible,o.id===opts.portalCrossingId||o.id===opts.portalRoute?.portalId||approach>.2)&&(!player&&c.automatic&&!observation||liveQuality))preloads.push(candidate);
   if(!c.liveView||Math.abs(eye.z)<1e-6||remote&&!prepareDestination)continue;
   // Frustum visibility controls rendering, not the lifetime of an authorized capture.
   cacheEligible.set(o.id,candidate);
   if(!rect||area<16)continue;
   closest=Math.min(closest,dist);candidates.push(candidate);
  }
  for(const id of followPoses.keys())if(!cacheEligible.get(id)?.observation)followPoses.delete(id);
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
  // Separate visible textures from the number of GPU captures submitted.
  // A budget stop reduces update frequency, not the number of openings.
  const visible=pixels&&screen.x>0&&screen.y>0?candidates.slice(0,MAX_VIEWS):[];
  // Only eligible live apertures can be pending. Disabled, private and
  // intentionally procedural-only portals retain their original look.
  for(const c of visible)c.surface.material.uniforms.loading.value=1;
  primaryId=visible[0]?.o.id??(cacheEligible.has(primaryId)?primaryId:null);
  const visibleIds=new Set(visible.map(c=>c.o.id));
  for(const [id,v]of views){
   const c=cacheEligible.get(id);
   if(!pixels||!c||v.map!==c.dest.target||v.key!==c.key||!v.sourceMatrix.equals(c.surface.matrixWorld))forget(id);
   else if(visibleIds.has(id))v.seenAt=now;
  }
  // Keep the most recent offscreen captures in the existing four-target
  // budget. Reserve slots for the current openings before allocating.
  const parkedViews=[...views].filter(([id])=>!visibleIds.has(id)).sort((a,b)=>b[1].seenAt-a[1].seenAt);
  for(const [id]of parkedViews.slice(Math.max(0,MAX_VIEWS-visible.length)))forget(id);
  const lastCapture=c=>views.get(c.o.id)?.lastReady??-Infinity;
  const urgent=c=>c.o.id===opts.portalCrossingId||c.o.id===opts.portalRoute?.portalId||c.approach>.2;
  const movingPrimary=c=>moving&&c.o.id===primaryId;
  const chosen=visible.slice().sort((a,b)=>Number(urgent(b))-Number(urgent(a))||Number(movingPrimary(b))-Number(movingPrimary(a))||lastCapture(a)-lastCapture(b)||weighted(b)-weighted(a));
  // One secondary scene remains the memory bound. Keep preparing the
  // selected destination across frames, then give other windows a turn.
  // Never oscillate the resident scene on every change in projected area.
  const remoteVisible=visible.filter(c=>c.remote);
  const warmCandidates=portalWarmCandidates(remoteVisible,preloads,opts.portalCrossingId,opts.portalRoute?.portalId);
  const eligible=new Map(warmCandidates.map(c=>[c.o.id,c]));
  for(const id of warmAttempts.keys())if(!eligible.has(id))warmAttempts.delete(id);
  const crossing=eligible.get(opts.portalCrossingId);
  const imminent=remoteVisible.find(c=>c.approach>.2);
  // Movement needs real parallax in the main window, not a time-sliced
  // photograph while another destination owns the only spare scene.
  const parked=eligible.get(warmChoice?.id);
  const pendingChoice=parked&&parked.dest.target===warmChoice.map&&parked.key===warmChoice.key&&warmChoice.readyAt===null&&now-warmChoice.started<WARM_TIMEOUT?parked:null;
  // Do not throw away a half-built scene on small changes in projected
  // area during ordinary movement. Actual approach/crossing/route still
  // takes priority, and revoked or changed views cannot keep the slot.
  let warm=crossing||eligible.get(opts.portalRoute?.portalId)||imminent||pendingChoice||(moving?remoteVisible[0]:null)||null;
  if(!warm&&parked&&parked.dest.target===warmChoice.map&&parked.key===warmChoice.key&&
      (!remoteVisible.length||warmCandidates.length===1||(warmChoice.readyAt===null?now-warmChoice.started<WARM_TIMEOUT:now-warmChoice.readyAt<WARM_DWELL)))warm=parked;
  if(!warm&&warmCandidates.length){
   warm=warmCandidates.slice().sort((a,b)=>(warmAttempts.get(a.o.id)??-Infinity)-(warmAttempts.get(b.o.id)??-Infinity)||lastCapture(a)-lastCapture(b)||a.dist-b.dist)[0];
  }
  if(warm&&(!warmChoice||warmChoice.id!==warm.o.id||warmChoice.map!==warm.dest.target||warmChoice.key!==warm.key)){
   warmChoice={id:warm.o.id,map:warm.dest.target,key:warm.key,started:now,readyAt:null};warmAttempts.set(warm.o.id,now);
  }else if(!warm)warmChoice=null;
  let warmState=null;
  function transformed(c){
   const target=new T.Matrix4();let source=c.surface.matrixWorld;
   if(c.observation){
    observationPlane(c.followPose,target);
    // Observation shows the same side of the watched subject from either
    // side of the source opening, with genuine perspective on each side.
    if(c.side<0)source=source.clone().multiply(new T.Matrix4().makeRotationY(Math.PI));
   }else{
    rotation.setFromEuler(new T.Euler(c.dst.pitch||0,-c.dst.heading,0,'YXZ'));
    target.compose(center.set(c.dst.x,c.dst.y,c.dst.z),rotation,scale);
   }
   virtual.copy(camera,false);virtual.matrixAutoUpdate=true;portalViewMatrix(source,target,camera.matrixWorld,matrix);
   matrix.decompose(virtual.position,virtual.quaternion,virtual.scale);virtual.scale.setScalar(1);
   virtual.updateMatrixWorld(true);virtual.projectionMatrix.copy(camera.projectionMatrix);
   const far=player?Math.min(camera.far,64):W.hasTallTerrain?.(c.dest.target)?Math.max(camera.far,180+Math.abs(virtual.position.y)+128):camera.far;
   if(far!==camera.far){const n=camera.near,e=virtual.projectionMatrix.elements;e[10]=-(far+n)/(far-n);e[14]=-2*far*n/(far-n);virtual.far=far;}
   virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
   return target;
  }
  if(warm&&prepareDestination){
   const before=clock();transformed(warm);warmState=prepareDestination({map:warm.dest.target,eye:virtual.clone(),exit:warm.dst,opts,quality,observation:warm.observation,urgent:urgent(warm)});preloadMs=clock()-before;
   if(warmState?.ready&&(warmState.handoffReady!==false||player)&&warmChoice.readyAt===null)warmChoice.readyAt=now;
   active=true;
  }
  if(!chosen.length)return active;
  active=true;
  const ratioByQuality={minimal:.32,low:.48,balanced:.65,high:.82,ultra:1};
  const ratio=ratioByQuality[quality]*(priority&&settings.portalAdaptive!==false?.72:1);
  const captureBudget=Math.max(2,250/(Number(settings.portalTargetFps)||60));
  const fresh=new Set();
  for(const candidate of chosen){
   if(frameRenders>=limit)break;
   // At least one successful capture per frame, even when preparation
   // is expensive. Other windows retain their independent last image.
   if(frameRenders>0&&settings.portalAdaptive!==false&&costMs+preloadMs>=captureBudget){budgetStops++;break;}
   const {root,surface,o,dst,dest,remote,rect}=candidate;
   const state=remote?warmState:null;
   // An already validated resident scene can still be drawn from the
   // current eye while background maintenance runs; this is a new 3D
   // capture, not a photograph and not permission to traverse/edit.
   const fullyReady=state?.ready===true&&state.handoffReady!==false;
   // Capture readiness already includes CPU geometry and the GPU upload
   // for this view. Foreground-only shader variants may warm afterwards.
   if(remote&&(!state||state.map!==dest.target||(state.observationKey||'')!==candidate.observationKey||!(state.ready===true||state.captureAvailable===true)||!portalRegionCoversExit(state.region,dest.target,dst.x,dst.z)))continue;
   const drawScene=state?.scene||world,drawSky=state?.sky||sky;
   const drawPortals=state?(state.portalEntries??[...state.cache.values()]).map(e=>e.root).filter(r=>r.userData.portalSurface):all;
   const drawExclude=state?.exclude||exclude;
   const target=transformed(candidate);
   if(!clipPortalProjection(virtual,target))continue;
   cropPortalProjection(virtual,rect);
   let v=views.get(o.id);if(!v){v={texture:null,retryAt:-Infinity,map:dest.target,key:candidate.key,sourceMatrix:surface.matrixWorld.clone(),projection:new T.Matrix4(),rect:new T.Vector4(),eye:new T.Vector3(),seenAt:now};views.set(o.id,v);}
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
    if(candidate.observation)state.updateObservation?.(virtual,candidate.observation,candidate.followPose,candidate.observedActor);
    for(const obj of [...drawPortals,...drawExclude])if(obj?.visible){obj.visible=false;hidden.push(obj);}
    if(drawSky)drawSky.position.copy(virtual.position);
    const selected=candidate.observation?null:opts.portalBrush?.map===dest.target?opts.portalBrush:opts.portalSelection;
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
    const route=opts.portalRoute;
    if(!candidate.observation&&route?.source===map&&route.portalId===o.id&&(!player?route.target===dest.target:!!opts.portalViews?.get(o.id))){updateRoute(route.points);if(routeGroup.children.length)drawScene.add(routeGroup);}
    if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;if(remote)shadow.enabled=state?.retained===true&&state.shadowsEnabled===true;}if(gpu.info)gpu.info.autoReset=false;
    const callsBefore=gpu.info?.render?.calls||0,trianglesBefore=gpu.info?.render?.triangles||0;
    gpu.autoClear=true;gpu.setRenderTarget(v.texture);
    const capture=state?.renderPortalCapture||(!remote?renderCapture:null),events=effectsFor?.(dest.target);
    const lightweight=settings.portalAdaptive!==false&&(priority||previousCpu>1.5*1000/(Number(settings.portalTargetFps)||60));
    if(capture)capture(gpu,virtual,events||[],lightweight?'low':quality,{lightweight});else gpu.render(drawScene,virtual);
    drawCalls+=Math.max(0,(gpu.info?.render?.calls||0)-callsBefore);triangles+=Math.max(0,(gpu.info?.render?.triangles||0)-trianglesBefore);
    viewRenders++;frameRenders++;viewPixels+=v.texture.width*v.texture.height;
    // Preserve the projection in aperture-local coordinates. When a
    // refresh is deferred the image remains attached to its own opening,
    // not to the current screen or a different portal.
    if(v.lastReady===undefined)v.readyAt=now;
    v.lastReady=now;v.staleSince=undefined;v.followPose=candidate.followPose;v.eye.copy(camera.position);v.projection.multiplyMatrices(camera.matrixWorldInverse,surface.matrixWorld).premultiply(camera.projectionMatrix);
    v.rect.set(rect.x,rect.y,rect.w,rect.h);v.aspect=screen.x/screen.y;fresh.add(o.id);
    const pickCamera=v.pickCamera??=new T.PerspectiveCamera();pickCamera.copy(virtual,false);pickCamera.updateMatrixWorld(true);
    if(!candidate.observation)interactionWindows.set(o.id,{map:dest.target,remote,ready:remote?fullyReady:true,revision:state?.revision,aimRay:state?.aimRay,camera:pickCamera});
   }catch{viewFailures++;v.retryAt=now+1000;v.lastReady=undefined;v.texture?.dispose();v.texture=null;
   }finally{
    routeGroup.removeFromParent();selectionHelper.removeFromParent();gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;shadow.enabled=shadowEnabled;}if(gpu.info)gpu.info.autoReset=infoAuto;if(drawSky&&skyPosition)drawSky.position.copy(skyPosition);for(const obj of hidden)obj.visible=true;costMs+=clock()-before;
   }
  }
  // Publish only still-authorized textures belonging to this exact
  // destination, source transform and viewing side. Cached captures
  // are display-only: interactionWindows.ready stays false until a
  // real current-frame render of the target succeeds.
  for(const c of visible){
   const v=views.get(c.o.id);if(!v?.texture||v.lastReady===undefined)continue;
   const isFresh=fresh.has(c.o.id),u=c.surface.material.uniforms;
   // While the camera waits at the plane, never show an old projection
   // (or a one-frame preview just before the actual scene exchange).
   if(c.o.id===opts.portalCrossingId)continue;
   let blend=c.remote?Math.min(1,Math.max(0,(v.lastReady-v.readyAt)/180)):1;
   // A missing frame is not a new loading event. Keep an established
   // authorized image for a brief, bounded gap, then soften into mist
   // only if real rendering is still unavailable. Never expose a cold
   // half-revealed capture from the wrong eye or hold a photograph
   // indefinitely during translation.
   const drift=v.eye.distanceTo(camera.position);
   if(!isFresh&&c.observation&&v.followPose){
    // A previous capture cannot reproduce motion of the observation
    // chart either. Give missed draws the same bounded grace period.
    const targetDrift=Math.hypot(c.followPose.x-v.followPose.x,c.followPose.y-v.followPose.y,c.followPose.z-v.followPose.z);
    // A stationary observed subject can retain the same valid frame
    // while another opening renders. Age alone is not a loading event.
    if(targetDrift>.04){blend*= (1-ease(250,650,now-v.lastReady))*(1-ease(.25,1.0,targetDrift));if(blend<=.001)continue;}
   }
   if(!isFresh&&drift*drift>EYE_EPSILON2){
    if(blend<1)continue;
    v.staleSince??=now;
    const maxDrift=Math.min(.65,Math.max(.18,c.dist*.1));
    blend*= (1-ease(120,280,now-v.staleSince))*(1-ease(maxDrift*.5,maxDrift,drift));
    if(blend<=.001)continue;
   }else v.staleSince=undefined;
   if(!isFresh&&c.poly?.length){
    // Reject a substantially incomplete cached crop as a whole; never
    // publish a sheet with half its triangles showing the destination.
    const e=v.projection.elements,r=v.rect;let edge=Infinity;
    for(const p of c.poly){const w=e[3]*p.x+e[7]*p.y+e[15];if(w<=1e-5){edge=-Infinity;break;}const x=((e[0]*p.x+e[4]*p.y+e[12])/w*.5+.5-r.x)/r.z,y=((e[1]*p.x+e[5]*p.y+e[13])/w*.5+.5-r.y)/r.w;edge=Math.min(edge,x,1-x,y,1-y);}
    blend*=ease(-.12,-.015,edge);if(blend<=.001)continue;
   }
   u.hasView.value=1;u.captureCached.value=Number(!isFresh);u.destination.value=v.texture.texture;
   u.captureViewProjection.value.copy(v.projection);u.captureRect.value.copy(v.rect);u.captureAspect.value=v.aspect;
   u.viewBlend.value=blend;
   // Only a new valid capture advances the initial fade. Brief deferred
   // captures retain continuity without authorizing stale interactions.
   u.loading.value=1-blend;
   liveRoots.push(c.root);readyCount++;if(!isFresh)cachedCount++;
  }
  return active;
 }
 return {prepare,hasInteractionWindows:()=>interactionWindows.size>0,interactionWindow:id=>interactionWindows.get(id),reflectionExclude:()=>liveRoots,stats:()=>({portalRootVisits,portalQuality:quality,portalVisible:visibleCount,portalViewsReady:readyCount,portalCachedViews:cachedCount,portalResidentViewTargets:views.size,portalViewRenders:viewRenders,portalFrameRenders:frameRenders,portalViewPixels:viewPixels,portalDrawCalls:drawCalls,portalTriangles:triangles,portalViewFailures:viewFailures,portalCpuMs:costMs,portalPreloadMs:preloadMs,portalBudgetStops:budgetStops,portalClosest:Number.isFinite(closest)?closest:null}),dispose(){release();updateRoute(null);selectionHelper.geometry.dispose();selectionHelper.material.dispose();}};
}

export function shouldPreloadPortal(distance,visible,priority=false){return Number.isFinite(distance)&&distance>=0&&distance<64&&(visible||priority||distance<16);}

// A visible secondary aperture cannot starve the explicitly routed or crossing gate.
export function portalWarmCandidates(visible,preloads,crossingId,routeId){
 const chosen=new Map((visible.length?visible:preloads).map(c=>[c.o.id,c]));
 for(const c of preloads)if(c.o.id===crossingId||c.o.id===routeId)chosen.set(c.o.id,c);
 return [...chosen.values()];
}
