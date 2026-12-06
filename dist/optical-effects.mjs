import * as T from './vendor/three.module.min.js';
import {BLACK_HOLE,blackHoleFrame,blackHoleDiscQuaternion,accretionRadiance} from './black-hole.mjs';
// Copy the already rendered framebuffer, retaining its original color, AA and depth.
// Only local lenses render afterwards; the world and its shadows are drawn once.
export const lensFragment=`
uniform sampler2D sceneColor;
uniform vec2 resolution;
uniform float elapsed;
uniform float opacity;
uniform float strength;
varying vec2 vUv;
uniform float sceneLinear;
 vec3 linearize(vec3 c){return mix(mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c)),c,sceneLinear);}
void main(){
 vec2 p=(vUv-.5)*2.;float r=length(p);if(r>1.)discard;
 vec2 uv=gl_FragCoord.xy/resolution;
 float angle=atan(p.y,p.x);
 vec2 radial=p/max(r,.001),tangent=vec2(-radial.y,radial.x);
 float fringe=1.-smoothstep(.72,1.,r);
 // Refraction depends on local turbulent gradients, not a regular sinusoidal
 // plastic shell. The accreting object bends the background towards itself.
 float turbulence=sin(p.x*19.+sin(p.y*11.+elapsed*1.7)*1.8-elapsed*3.)*cos(p.y*14.-elapsed*2.1);
 float wave=sin(r*21.-elapsed*5.+turbulence*.75);
 vec2 delta=(radial*wave*.0045+tangent*turbulence*.0018)*strength*fringe;
 vec2 at=clamp(uv+delta,vec2(.001),vec2(.999));
 vec3 col=texture2D(sceneColor,at).rgb;
 // Weak chromatic separation along the pressure front.
 col.r=texture2D(sceneColor,clamp(at+delta*.15,vec2(.001),vec2(.999))).r;
 col.b=texture2D(sceneColor,clamp(at-delta*.15,vec2(.001),vec2(.999))).b;
 col=linearize(col);
 gl_FragColor=vec4(col,fringe*opacity);
 #include <colorspace_fragment>
}`;
const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// The hemisphere is only a depth-tested refraction proxy. It emits no color:
// a flat background remains flat, unlike a translucent force-field mesh.
const pressureVertex=`
 varying vec3 vLocal;varying vec3 vEye;varying vec3 vNormal;
 void main(){vLocal=position;vec4 p=modelViewMatrix*vec4(position,1.);
 vEye=isOrthographic?vec3(0.,0.,1.):-p.xyz;vNormal=normalMatrix*normal;
 gl_Position=projectionMatrix*p;}`;
export const pressureFragment=`
 uniform sampler2D sceneColor;uniform vec2 resolution;uniform float elapsed;
 uniform float opacity;uniform float inside;
 varying vec3 vLocal;varying vec3 vEye;varying vec3 vNormal;
 uniform float sceneLinear;
 vec3 linearize(vec3 c){return mix(mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c)),c,sceneLinear);}
 void main(){
  // One interface per ray, including when the expanding front surrounds the camera.
  if((inside>.5&&gl_FrontFacing)||(inside<.5&&!gl_FrontFacing))discard;
  vec3 n=normalize(vNormal);float incidence=abs(dot(n,normalize(vEye)));
  float edge=smoothstep(.015,.20,incidence)*smoothstep(0.,.09,vLocal.y);
  float grazing=1.-smoothstep(.26,.92,incidence);
  float wave=sin(dot(vLocal,vec3(6.,9.,5.))-elapsed*6.+sin(vLocal.x*9.+elapsed*2.));
  vec2 flow=vec2(sin(dot(vLocal,vec3(4.,8.,3.))-elapsed*5.),
                 cos(dot(vLocal,vec3(7.,3.,5.))+elapsed*4.));
  float envelope=edge*(.36+.64*max(grazing,inside*.55));
  float pixels=clamp(resolution.y*.011,2.5,13.);
  vec2 delta=(n.xy*(.72+.28*wave)+flow*.23)*pixels*envelope*opacity/resolution;
  vec2 uv=gl_FragCoord.xy/resolution,halfPixel=.5/resolution;
  vec3 col=texture2D(sceneColor,clamp(uv+delta,halfPixel,1.-halfPixel)).rgb;
  gl_FragColor=vec4(linearize(col),envelope*opacity);
  #include <colorspace_fragment>
 }`;

// The sphere is only a rasterization bound. Rays and the disc are evaluated
// in the same local 3D coordinates, never in billboard UV coordinates.
const gravityVertex=`
 varying vec3 vView;
 void main(){vec4 p=modelViewMatrix*vec4(position,1.);vView=p.xyz;gl_Position=projectionMatrix*p;}
`;
export const gravityFragment=`
 uniform sampler2D sceneColor;
 uniform highp sampler2D sceneDepth;
 uniform vec2 resolution;
 uniform mat4 localToView,viewToLocal,lensProjection,inverseProjection;
 uniform vec3 discNormal,discX,discZ,tint;
 uniform float elapsed,opacity,strength,inside,hasDepth,coreRatio,discRatio,depthEpsilon;
 varying vec3 vView;
 uniform float sceneLinear;
 vec3 linearize(vec3 c){return mix(mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c)),c,sceneLinear);}
 ${accretionRadiance}
 vec2 projectedUV(vec3 p){
  vec4 c=lensProjection*localToView*vec4(p,1.);
  return c.xy/max(c.w,.00001)*.5+.5;
 }
 float viewDepthAt(vec2 uv){
  float d=texture2D(sceneDepth,uv).r;
  vec4 p=inverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);
  return -p.z/max(abs(p.w),.0000001);
 }
 void main(){
  if((inside>.5&&gl_FrontFacing)||(inside<.5&&!gl_FrontFacing))discard;
  vec3 rayView=isOrthographic?vec3(0.,0.,-1.):normalize(vView);
  vec3 originView=isOrthographic?vec3(vView.xy,0.):vec3(0.);
  vec3 ro=(viewToLocal*vec4(originView,1.)).xyz;
  vec3 rd=normalize((viewToLocal*vec4(rayView,0.)).xyz);
  float closest=-dot(ro,rd);
  if(closest<=0.)discard;
  vec3 q=ro+rd*closest;
  float b=length(q);
  // The actual opaque sphere owns the horizon. Never paint a second
  // black disk or sample the sphere from the copied background.
  if(b<=coreRatio*1.005||b>=1.)discard;
  vec3 radial=q/max(b,.00001);
  float envelope=1.-smoothstep(.66,1.,b);
  float power=clamp(strength,0.,1.35);
  vec4 planeView=localToView*vec4(q,1.);
  vec4 clip=lensProjection*planeView;
  if(clip.w<=0.)discard;
  float planeDepth=clip.z/clip.w*.5+.5;
  if(planeDepth<0.||planeDepth>1.)discard;
  gl_FragDepth=planeDepth;
  vec2 uv=gl_FragCoord.xy/resolution,halfPixel=.5/resolution;
  float z=-planeView.z;
  if(hasDepth>.5&&viewDepthAt(uv)<z-depthEpsilon)discard;
  // Approximate lens equation beta = theta - theta_E^2/theta.
  // Its displacement is measured relative to the projected 3D volume,
  // not in constant screen pixels. All wavelengths follow the same ray.
  float shift=min(.42,.075/max(b,.14))*envelope*power;
  vec2 source=projectedUV(q-radial*shift);
  vec2 border=min(source,1.-source);
  float valid=smoothstep(0.,.025,min(border.x,border.y));
  source=clamp(mix(uv,source,valid),halfPixel,1.-halfPixel);
  if(hasDepth>.5&&viewDepthAt(source)<z-depthEpsilon)source=uv;
  vec3 col=linearize(texture2D(sceneColor,source).rgb);
  // A bounded second ray segment bends toward the center and intersects
  // the inclined far accretion disc. Its image therefore changes with
  // the camera direction, including the upper and lower lensed arcs.
  vec3 bent=normalize(rd-radial*min(.90,.20/max(b,.16))*envelope*power);
  float den=dot(bent,discNormal);
  if(abs(den)>.0005){
   float t=-dot(q,discNormal)/den;
   if(t>.006&&t<2.){
    vec3 hit=q+bent*t;float x=dot(hit,discX)/discRatio,z0=dot(hit,discZ)/discRatio;
    float rr=length(vec2(x,z0));
    if(rr>.31&&rr<1.){
     float hitDepth=-(localToView*vec4(hit,1.)).z;
     if(hasDepth<.5||viewDepthAt(uv)>=hitDepth-depthEpsilon){
      vec3 tangent=cross(discNormal,hit);
      float beam=dot(tangent/max(length(tangent),.0001),-bent);
      vec4 emission=accretion(rr,atan(z0,x),beam,elapsed,tint);
      col=mix(col,emission.rgb,emission.a*.92*smoothstep(.006,.035,t));
     }
    }
   }
  }
  float ringWidth=clamp(fwidth(b)*1.15,.0018,.009);
  float ring=exp(-pow((b-coreRatio*1.055)/ringWidth,2.));
  col+=mix(tint,vec3(1.,.88,.70),.75)*ring*.19*power;
  gl_FragColor=vec4(col,envelope*opacity);
  #include <colorspace_fragment>
 }
`;
export function createOpticalEffects(){
 const scene=new T.Scene(),geometry=new T.PlaneGeometry(2,2),gravityGeometry=new T.SphereGeometry(1,40,28),gravityEntries=new Map(),pressureGeometry=new T.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI/2),size=new T.Vector2(),entries=new Set(),frustum=new T.Frustum(),projection=new T.Matrix4();let target=null;
 function create(kind,color,continuous=false){if(kind==='blackhole')return createGravityLens(color,continuous);const material=new T.ShaderMaterial({uniforms:{sceneColor:{value:null},sceneLinear:{value:0},resolution:{value:size},elapsed:{value:0},opacity:{value:0},strength:{value:1}},vertexShader:vertex,fragmentShader:lensFragment,toneMapped:false,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);mesh.name='Distorsion du décor';mesh.visible=false;scene.add(mesh);entries.add(mesh);
  return {mesh,update(position,radius,age,duration,strength,camera,dimensions={widthScale:1,heightScale:1}){mesh.position.set(position.x,position.z+radius*.6*dimensions.heightScale,position.y);mesh.quaternion.copy(camera.quaternion);mesh.scale.set(radius*1.7*dimensions.widthScale,radius*1.7*dimensions.heightScale,1);const t=Math.max(0,Math.min(1,age/duration)),fade=Math.max(0,Math.min(1,.32+t*8,(1-t)*5));mesh.visible=fade>.001&&strength>0;material.uniforms.elapsed.value=age;material.uniforms.opacity.value=fade;material.uniforms.strength.value=strength;},dispose(){entries.delete(mesh);scene.remove(mesh);material.dispose()}};
 }
 function createGravityLens(color,continuous=false){
  const orientation=blackHoleDiscQuaternion();
  const u={sceneColor:{value:null},sceneLinear:{value:0},sceneDepth:{value:null},resolution:{value:size},localToView:{value:new T.Matrix4()},viewToLocal:{value:new T.Matrix4()},lensProjection:{value:new T.Matrix4()},inverseProjection:{value:new T.Matrix4()},
   discNormal:{value:new T.Vector3(0,1,0).applyQuaternion(orientation)},discX:{value:new T.Vector3(1,0,0).applyQuaternion(orientation)},discZ:{value:new T.Vector3(0,0,1).applyQuaternion(orientation)},tint:{value:new T.Color(color||'#ffbc78')},
   elapsed:{value:0},opacity:{value:0},strength:{value:1},inside:{value:0},hasDepth:{value:0},coreRatio:{value:BLACK_HOLE.core/BLACK_HOLE.lens},discRatio:{value:BLACK_HOLE.disc/BLACK_HOLE.lens},depthEpsilon:{value:.01}};
  const material=new T.ShaderMaterial({uniforms:u,vertexShader:gravityVertex,fragmentShader:gravityFragment,toneMapped:false,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
  const mesh=new T.Mesh(gravityGeometry,material),wrapper=new T.Group(),eye=new T.Vector3();
  mesh.name='Lentille gravitationnelle 3D';mesh.visible=false;mesh.castShadow=mesh.receiveShadow=false;
  wrapper.matrixAutoUpdate=false;const entry={mesh,wrapper,body:null};
  scene.add(mesh);entries.add(mesh);gravityEntries.set(mesh,entry);
  mesh.onBeforeRender=(_gpu,_scene,camera)=>{
   u.localToView.value.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
   u.viewToLocal.value.copy(u.localToView.value).invert();
   u.lensProjection.value.copy(camera.projectionMatrix);u.inverseProjection.value.copy(camera.projectionMatrixInverse);
   eye.set(0,0,0).applyMatrix4(u.viewToLocal.value);
   u.inside.value=camera.isPerspectiveCamera&&eye.lengthSq()<1?1:0;
  };
  return {mesh,setBody(body){entry.body=body;},update(position,radius,age,duration,strength,_camera,dimensions={widthScale:1,heightScale:1}){
   const a=continuous?age:age*3/Math.max(.001,duration),f=blackHoleFrame(a,continuous),scale=Math.max(.001,radius*f.size*BLACK_HOLE.lens);
   mesh.position.set(position.x,position.z+radius*BLACK_HOLE.height*dimensions.heightScale,position.y);
   mesh.scale.set(scale*dimensions.widthScale,scale*dimensions.heightScale,scale*dimensions.widthScale);
   mesh.visible=f.visible&&strength>0;u.elapsed.value=a;u.opacity.value=f.opacity;u.strength.value=strength;
   u.depthEpsilon.value=Math.max(.01,Math.min(mesh.scale.x,mesh.scale.y)*.0015);
  },dispose(){entries.delete(mesh);gravityEntries.delete(mesh);scene.remove(mesh,wrapper);material.dispose();}};
 }
 function createPressureFront(){
  const material=new T.ShaderMaterial({uniforms:{sceneColor:{value:null},sceneLinear:{value:0},resolution:{value:size},elapsed:{value:0},opacity:{value:0},inside:{value:0}},vertexShader:pressureVertex,fragmentShader:pressureFragment,toneMapped:false,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
  const mesh=new T.Mesh(pressureGeometry,material),eye=new T.Vector3();mesh.name='Réfraction de pression';mesh.visible=false;mesh.castShadow=false;mesh.receiveShadow=false;scene.add(mesh);entries.add(mesh);
  mesh.onBeforeRender=(_gpu,_scene,camera)=>{
   camera.getWorldPosition(eye);eye.sub(mesh.position);
   const inside=mesh.scale.x===mesh.scale.y&&mesh.scale.x===mesh.scale.z?eye.lengthSq()<mesh.scale.x*mesh.scale.x:eye.x*eye.x/(mesh.scale.x*mesh.scale.x)+eye.y*eye.y/(mesh.scale.y*mesh.scale.y)+eye.z*eye.z/(mesh.scale.z*mesh.scale.z)<1;
   material.uniforms.inside.value=camera.isPerspectiveCamera&&eye.y>=0&&inside?1:0;
  };
  return {mesh,update(position,radius,age,alpha){
   mesh.position.set(position.x,position.z,position.y);mesh.scale.setScalar(Math.max(.001,radius));
   material.uniforms.elapsed.value=age;material.uniforms.opacity.value=Math.max(0,Math.min(1,alpha));mesh.visible=material.uniforms.opacity.value>.001;
  },hide(){mesh.visible=false;},dispose(){entries.delete(mesh);scene.remove(mesh);material.dispose();}};
 }
 function releaseTarget(){target?.dispose();target=null}
 function render(gpu,world,camera,drawWorld=()=>gpu.render(world,camera),drawOptical=(r,s,c)=>r.render(s,c)){
  let active=false;for(const m of entries)if(m.visible){active=true;break}
  const infoAuto=gpu.info?.autoReset;
  if(!active||!gpu.copyFramebufferToTexture||!gpu.getDrawingBufferSize){drawWorld();if(target)releaseTarget();return}
  // Avoid a full-frame copy for a lens Three would frustum-cull anyway.
  // Keep its allocation while it is alive to avoid churn during camera turns.
  camera.updateWorldMatrix(true,false);scene.updateMatrixWorld(true);frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const visible=[...entries].filter(m=>m.visible&&m.layers.test(camera.layers)&&(!m.frustumCulled||frustum.intersectsObject(m)));
  if(!visible.length){drawWorld();return}
  const gravity=visible.map(m=>gravityEntries.get(m)).filter(Boolean);
  const framebuffer=gpu.getRenderTarget?.();
  if(framebuffer)size.set(framebuffer.width,framebuffer.height);else gpu.getDrawingBufferSize(size);
  if(target&&(target.image.width!==size.x||target.image.height!==size.y))releaseTarget();
  if(!target){target=new T.FramebufferTexture(size.x,size.y);target.colorSpace=T.NoColorSpace;target.minFilter=target.magFilter=T.LinearFilter}
  const auto=gpu.autoClear,shadowAuto=gpu.shadowMap?.autoUpdate,moved=[];
  try{
   if(gpu.info){gpu.info.autoReset=false;if(!framebuffer)gpu.info.reset?.()}
   // Exclude the black hole itself from the sampled background, without a
   // second world render. Preserve its exact parent transform, including
   // non-uniform visual axes, and restore the graph even if rendering fails.
   for(const entry of gravity){
    const body=entry.body,group=body?.group,parent=group?.parent;
    if(!parent||!group.visible)continue;
    group.updateWorldMatrix(true,false);const index=parent.children.indexOf(group);
    entry.wrapper.matrix.copy(parent.matrixWorld);scene.add(entry.wrapper);entry.wrapper.add(group);
    moved.push({entry,body,group,parent,index});body.setLensed(true);
   }
   const depth=gravity.length?drawWorld({needSceneDepth:true}):drawWorld();
   gpu.copyFramebufferToTexture(target);
   for(const mesh of entries){mesh.material.uniforms.sceneColor.value=target;mesh.material.uniforms.sceneLinear.value=framebuffer?1:0;}
   for(const {mesh} of gravity){const u=mesh.material.uniforms;u.sceneDepth.value=depth?.isDepthTexture?depth:null;u.hasDepth.value=depth?.isDepthTexture?1:0;}
   gpu.autoClear=false;if(gpu.shadowMap)gpu.shadowMap.autoUpdate=false;drawOptical(gpu,scene,camera);
  }finally{
   for(const {entry,body,group,parent,index} of moved){body.setLensed(false);parent.add(group);const at=parent.children.indexOf(group);if(at!==index){parent.children.splice(at,1);parent.children.splice(index,0,group);}scene.remove(entry.wrapper);}
   gpu.autoClear=auto;if(gpu.info)gpu.info.autoReset=infoAuto;if(gpu.shadowMap)gpu.shadowMap.autoUpdate=shadowAuto
  }
 }
 return{create,createPressureFront,render,scene,dispose(){for(const m of entries)m.material.dispose();entries.clear();gravityEntries.clear();scene.clear();releaseTarget();geometry.dispose();gravityGeometry.dispose();pressureGeometry.dispose()}};
}
