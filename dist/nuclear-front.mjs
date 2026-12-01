// Independent cinematic front, timed in game seconds rather than the
// mushroom's normalized lifetime. Two bounded meshes, no screen capture,
// extra light, shadow map, physics or real-world pressure simulation.
import * as T from './vendor/three.module.min.js';
import {nuclearWaveSpec} from './impact-feedback.mjs';
import {vfxProfile} from './vfx-quality.mjs';
import {vfxDimensions} from './vfx-dimensions.mjs';
const vertex=`varying vec3 vLocal;varying vec3 vEye;varying vec3 vN;varying vec2 vUv;
void main(){vLocal=position;vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vEye=normalize(-p.xyz);vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}`;
const fragment=`varying vec3 vLocal;varying vec3 vEye;varying vec3 vN;varying vec2 vUv;
uniform float time;uniform float alpha;uniform float dust;
void main(){float a=atan(vLocal.z,vLocal.x);
float rim=pow(clamp(1.-abs(dot(normalize(vEye),normalize(vN))),0.,1.),2.5);
float band=pow(.5+.5*sin(vLocal.y*62.-time*12.+a*7.),5.);
float vertical=smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.38,1.,vUv.y));
// Broad irregular sheets roll across the low front, without periodic round lobes.
float bend=sin(a*5.+time*1.4)*.68+sin(a*11.-time*2.)*.37;
float roll=.5+.5*sin(a*7.+bend+vLocal.y*6.-time*4.);
float streak=.5+.5*sin(a*19.+vLocal.y*13.+bend*2.4-time*3.);
float wisp=.5+.5*sin(a*37.+vLocal.y*29.+bend*3.-time*6.);
float density=smoothstep(.12,.86,roll*.58+streak*.29+wisp*.13);
float opacity=mix(alpha*(.045+rim*.65+band*.18),alpha*vertical*(.10+.56*density),dust);
vec3 color=mix(mix(vec3(.58,.65,.69),vec3(.91,.82,.62),band),mix(vec3(.19,.13,.08),vec3(.50,.37,.24),density),dust);
gl_FragColor=vec4(color,clamp(opacity,0.,.82));
#include <colorspace_fragment>
}`;
export function createNuclearFrontFactory(){
 const geometries=new Map();
 function geometry(quality,dust){
  const key=quality+':'+dust;if(geometries.has(key))return geometries.get(key);const n=vfxProfile(quality).segments;
  const g=dust?new T.CylinderGeometry(1,1,1,Math.max(16,n),1,true):new T.SphereGeometry(1,Math.max(16,n),Math.max(8,Math.floor(n/3)),0,Math.PI*2,0,Math.PI/2);
  geometries.set(key,g);return g;
 }
 function create(quality){
  const group=new T.Group();group.name='Souffle nucléaire indépendant';group.visible=false;
  const build=dust=>{const m=new T.Mesh(geometry(quality,dust),new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{time:{value:0},alpha:{value:0},dust:{value:dust?1:0}},transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,toneMapped:false}));m.name=dust?'Front de poussière mobile':'Dôme de pression';m.frustumCulled=false;m.castShadow=false;m.receiveShadow=false;group.add(m);return m;};
  const dome=build(false),dust=build(true);
  return {group,update(age,config,strength=1){
   const spec=nuclearWaveSpec(config),d=vfxDimensions(config),p=Math.max(0,Math.min(1,age/spec.duration)),fade=Math.max(0,Math.min(1,(spec.duration+.18-age)/.18))*Math.min(1,strength);
   group.visible=age>=0&&age<spec.duration+.18&&fade>.001;
   if(!group.visible)return;
   // Cancel the parent visual axes so the circular wave and camera cue
   // use the same presentation radius. Remain separate from the cloud.
   const radius=Math.max(.2,p*spec.radius),h=Math.max(.25,Math.min(8,Math.sqrt(radius)*.65));
   dome.scale.set(radius/d.widthScale,radius/d.heightScale,radius/d.widthScale);
   dome.position.y=-d.lift/d.heightScale;
   dust.scale.set(radius/d.widthScale,h/d.heightScale,radius/d.widthScale);dust.position.y=(h*.5-d.lift)/d.heightScale;
   dome.material.uniforms.time.value=dust.material.uniforms.time.value=age;
   dome.material.uniforms.alpha.value=fade*.88;dust.material.uniforms.alpha.value=fade*.86;
  },dispose(){dome.material.dispose();dust.material.dispose();}};
 }
 return {create,dispose(){for(const g of geometries.values())g.dispose();geometries.clear();}};
}
