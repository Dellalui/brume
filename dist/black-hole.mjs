import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';

// World-space visual proportions only; not a mass or a damage radius.
export const BLACK_HOLE=Object.freeze({core:.30,disc:1.10,lens:1.75,height:.66,tilt:Object.freeze([.24,.15,-.34])});
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
export function blackHoleFrame(age,continuous=false){
 const size=continuous?1:(.52+.48*smooth(0,.24,age))*(1-smooth(2.35,2.95,age));
 const opacity=continuous?1:(.65+.35*smooth(0,.14,age))*(1-smooth(2.18,2.95,age));
 return {size,opacity,visible:size>.002&&opacity>.002};
}
export function blackHoleDiscQuaternion(){return new T.Quaternion().setFromEuler(new T.Euler(...BLACK_HOLE.tilt));}

// Shared emissivity for the physical disc and its bent image.
export const accretionRadiance=`
 vec4 accretion(float r,float angle,float beam,float age,vec3 tint){
  float edges=smoothstep(.33,.43,r)*(1.-smoothstep(.76,1.,r));
  float shear=angle*5.-age*1.9/pow(max(.34,r),1.5);
  float eddy=sin(shear+sin(angle*9.+r*23.)*1.5);
  float streak=.5+.5*sin(r*83.+eddy*3.+sin(angle*13.-age*2.)*1.2);
  float wisps=.5+.5*sin(shear*2.+r*41.+streak*2.);
  float density=.30+.70*pow(streak,.65)*(.60+.40*wisps);
  float heat=pow(1.-smoothstep(.37,.96,r),1.4);
  vec3 warm=mix(tint,vec3(.95,.28,.045),.58);
  vec3 color=mix(warm*.48,vec3(1.,.88,.67),heat)*(.65+.35*density);
  float doppler=clamp(1.+beam*.38,.55,1.4);
  color*=doppler*doppler;
  return vec4(color,edges*density*(.38+.53*heat));
 }
`;
const discVertex=`
 varying vec3 vLocal;varying float vBeam;varying float vSide;
 void main(){
  vLocal=position;vec4 mv=modelViewMatrix*vec4(position,1.);
  vec3 center=modelViewMatrix[3].xyz;
  vec3 toEye=isOrthographic?vec3(0.,0.,1.):-center/max(.0001,length(center));
  vec3 tangent=mat3(modelViewMatrix)*vec3(position.z,0.,-position.x);
  vec3 eye=isOrthographic?vec3(0.,0.,1.):-mv.xyz/max(.0001,length(mv.xyz));
  vBeam=dot(tangent/max(length(tangent),.0001),eye);
  vSide=dot(mv.xyz-center,toEye)/max(length(modelViewMatrix[0].xyz),.0001);
  gl_Position=projectionMatrix*mv;
 }
`;
const discFragment=`
 uniform float elapsed,fade,lensed;uniform vec3 tint;
 varying vec3 vLocal;varying float vBeam;varying float vSide;
 ${accretionRadiance}
 void main(){
  float r=length(vLocal.xz);
  vec4 light=accretion(r,atan(vLocal.z,vLocal.x),vBeam,elapsed,tint);
  float nearSide=mix(1.,smoothstep(-.045,.012,vSide),lensed);
  float alpha=light.a*fade*nearSide;
  if(alpha<.005)discard;
  gl_FragColor=vec4(light.rgb,alpha);
  #include <colorspace_fragment>
 }
`;
export function createBlackHoleBodies(){
 const assets=new Map();
 function geometry(quality){
  if(assets.has(quality))return assets.get(quality);
  const n=Math.max(16,vfxProfile(quality).segments),value={
   core:new T.SphereGeometry(BLACK_HOLE.core,n,Math.max(12,Math.floor(n/2))),
   disc:new T.CylinderGeometry(1,1,.028,n,1,false)
  };
  assets.set(quality,value);return value;
 }
 function create(quality,color,continuous=false){
  const g=geometry(quality),group=new T.Group(),assembly=new T.Group();
  group.name='Corps 3D procédural';group.userData.spellSignature='blackhole';
  const core=new T.Mesh(g.core,new T.MeshBasicMaterial({color:'#000000',toneMapped:false,depthTest:true,depthWrite:true,side:T.DoubleSide}));
  core.name='Horizon des événements 3D';
  const disc=new T.Mesh(g.disc,new T.ShaderMaterial({vertexShader:discVertex,fragmentShader:discFragment,
   uniforms:{elapsed:{value:0},fade:{value:0},lensed:{value:0},tint:{value:new T.Color(color||'#ffbc78')}},
   transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false}));
  disc.name='Disque d’accrétion 3D';disc.quaternion.copy(blackHoleDiscQuaternion());disc.scale.setScalar(BLACK_HOLE.disc);disc.renderOrder=10;
  core.castShadow=core.receiveShadow=disc.castShadow=disc.receiveShadow=false;
  assembly.add(core,disc);group.add(assembly);
  return {group,core,disc,setLensed(active){disc.material.uniforms.lensed.value=active?1:0;},
   update(age,radius){
    const f=blackHoleFrame(age,continuous);group.visible=f.visible;core.visible=disc.visible=f.visible;
    assembly.position.y=radius*BLACK_HOLE.height;assembly.scale.setScalar(Math.max(.001,radius*f.size));
    disc.material.uniforms.elapsed.value=age;disc.material.uniforms.fade.value=f.opacity;
   },
   dispose(){core.material.dispose();disc.material.dispose();}
  };
 }
 return {create,dispose(){for(const g of assets.values()){g.core.dispose();g.disc.dispose();}assets.clear();}};
}
