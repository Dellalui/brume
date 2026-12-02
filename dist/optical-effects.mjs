import * as T from './vendor/three.module.min.js';
// Copy the already rendered framebuffer, retaining its original color, AA and depth.
// Only local lenses render afterwards; the world and its shadows are drawn once.
export const lensFragment=`
uniform sampler2D sceneColor;
uniform vec2 resolution;
uniform float elapsed;
uniform float opacity;
uniform float strength;
uniform float blackHole;
uniform vec3 tint;
varying vec2 vUv;
vec3 linearize(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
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
 if(blackHole>.5)delta=(radial*.030/(.13+r)+tangent*.006*(1.-r))*strength*fringe;
 vec2 at=clamp(uv+delta,vec2(.001),vec2(.999));
 vec3 col=texture2D(sceneColor,at).rgb;
 // Weak chromatic separation along the pressure front.
 col.r=texture2D(sceneColor,clamp(at+delta*.15,vec2(.001),vec2(.999))).r;
 col.b=texture2D(sceneColor,clamp(at-delta*.15,vec2(.001),vec2(.999))).b;
 col=linearize(col);
 if(blackHole>.5){
  float horizon=1.-smoothstep(.22,.25,r);
  col=mix(col,vec3(.001,.001,.003),horizon);
  // Stylized lensed upper/lower arcs and an asymmetric, thin hot disc.
  // This is an artistic screen-space approximation, not ray-traced GR.
  float photon=exp(-pow((r-.267)*86.,2.));
  float diskRadius=length(vec2(p.x,p.y*3.4));
  float band=exp(-pow((diskRadius-.48)*9.,2.))*(1.-horizon);
  float lane=.48+.52*pow(.5+.5*sin(diskRadius*55.+sin(angle*5.-elapsed*1.4)*2.5),2.);
  float arc=exp(-pow((r-.35)*27.,2.))*pow(abs(sin(angle)),5.);
  float bright=.55+.45*cos(angle-.45);
  vec3 heat=mix(tint,vec3(1.,.88,.62),.65*photon+.20*lane);
  col+=heat*(photon*.75+arc*.58+band*lane*.8)*bright*strength;
 }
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
 vec3 linearize(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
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
export function createOpticalEffects(){
 const scene=new T.Scene(),geometry=new T.PlaneGeometry(2,2),pressureGeometry=new T.SphereGeometry(1,48,24,0,Math.PI*2,0,Math.PI/2),size=new T.Vector2(),entries=new Set(),frustum=new T.Frustum(),projection=new T.Matrix4();let target=null;
 function create(kind,color){const material=new T.ShaderMaterial({uniforms:{sceneColor:{value:null},resolution:{value:size},elapsed:{value:0},opacity:{value:0},strength:{value:1},blackHole:{value:kind==='blackhole'?1:0},tint:{value:new T.Color(color||'#ffb97a')}},vertexShader:vertex,fragmentShader:lensFragment,toneMapped:false,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);mesh.name=kind==='blackhole'?'Lentille gravitationnelle':'Distorsion du décor';mesh.visible=false;scene.add(mesh);entries.add(mesh);
  return {mesh,update(position,radius,age,duration,strength,camera,dimensions={widthScale:1,heightScale:1}){mesh.position.set(position.x,position.z+radius*(kind==='blackhole'?.64:.6)*dimensions.heightScale,position.y);mesh.quaternion.copy(camera.quaternion);mesh.scale.set(radius*1.7*dimensions.widthScale,radius*1.7*dimensions.heightScale,1);const t=Math.max(0,Math.min(1,age/duration)),fade=Math.max(0,Math.min(1,.32+t*8,(1-t)*5));mesh.visible=fade>.001&&strength>0;material.uniforms.elapsed.value=age;material.uniforms.opacity.value=fade;material.uniforms.strength.value=strength;},dispose(){entries.delete(mesh);scene.remove(mesh);material.dispose()}};
 }
 function createPressureFront(){
  const material=new T.ShaderMaterial({uniforms:{sceneColor:{value:null},resolution:{value:size},elapsed:{value:0},opacity:{value:0},inside:{value:0}},vertexShader:pressureVertex,fragmentShader:pressureFragment,toneMapped:false,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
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
 function render(gpu,world,camera,drawWorld=()=>gpu.render(world,camera)){
  let active=false;for(const m of entries)if(m.visible){active=true;break}
  const infoAuto=gpu.info?.autoReset;
  if(!active||!gpu.copyFramebufferToTexture||!gpu.getDrawingBufferSize){drawWorld();if(target)releaseTarget();return}
  // Avoid a full-frame copy for a lens Three would frustum-cull anyway.
  // Keep its allocation while it is alive to avoid churn during camera turns.
  camera.updateWorldMatrix(true,false);scene.updateMatrixWorld(true);frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  let inView=false;for(const m of entries)if(m.visible&&m.layers.test(camera.layers)&&(!m.frustumCulled||frustum.intersectsObject(m))){inView=true;break}
  if(!inView){drawWorld();return}
  gpu.getDrawingBufferSize(size);
  if(target&&(target.image.width!==size.x||target.image.height!==size.y))releaseTarget();
  if(!target){target=new T.FramebufferTexture(size.x,size.y);target.colorSpace=T.NoColorSpace;target.minFilter=target.magFilter=T.LinearFilter}
  const auto=gpu.autoClear,shadowAuto=gpu.shadowMap?.autoUpdate;
  try{
   if(gpu.info){gpu.info.autoReset=false;gpu.info.reset?.()}
   drawWorld();gpu.copyFramebufferToTexture(target);
   for(const mesh of entries)mesh.material.uniforms.sceneColor.value=target;
   gpu.autoClear=false;if(gpu.shadowMap)gpu.shadowMap.autoUpdate=false;gpu.render(scene,camera);
  }finally{gpu.autoClear=auto;if(gpu.info)gpu.info.autoReset=infoAuto;if(gpu.shadowMap)gpu.shadowMap.autoUpdate=shadowAuto}
 }
 return{create,createPressureFront,render,scene,dispose(){for(const m of entries)m.material.dispose();entries.clear();scene.clear();releaseTarget();geometry.dispose();pressureGeometry.dispose()}};
}
