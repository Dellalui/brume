// Fictional cinematic pressure front. Refraction is handled by the shared
// optical pass; only the low dust skirt is drawn in the world scene.
import * as T from './vendor/three.module.min.js';
import {nuclearWaveSpec} from './impact-feedback.mjs';
import {vfxProfile} from './vfx-quality.mjs';
import {vfxDimensions} from './vfx-dimensions.mjs';
const vertex=`varying vec3 vLocal;varying vec2 vUv;
void main(){vLocal=position;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const fragment=`varying vec3 vLocal;varying vec2 vUv;
uniform float time;uniform float alpha;
void main(){float a=atan(vLocal.z,vLocal.x);
float vertical=smoothstep(0.,.12,vUv.y)*(1.-smoothstep(.38,1.,vUv.y));
// Broad irregular sheets roll across the low front, without periodic round lobes.
float bend=sin(a*5.+time*1.4)*.68+sin(a*11.-time*2.)*.37;
float roll=.5+.5*sin(a*7.+bend+vLocal.y*6.-time*4.);
float streak=.5+.5*sin(a*19.+vLocal.y*13.+bend*2.4-time*3.);
float wisp=.5+.5*sin(a*37.+vLocal.y*29.+bend*3.-time*6.);
float density=smoothstep(.12,.86,roll*.58+streak*.29+wisp*.13);
float opacity=alpha*vertical*(.08+.43*density);
vec3 color=mix(vec3(.19,.13,.08),vec3(.50,.37,.24),density);
gl_FragColor=vec4(color,clamp(opacity,0.,.82));
#include <colorspace_fragment>
}`;
export function createNuclearFrontFactory(optical){
 const geometries=new Map();
 function geometry(quality){
  if(geometries.has(quality))return geometries.get(quality);const n=vfxProfile(quality).segments;
  const g=new T.CylinderGeometry(.96,1,1,Math.max(16,n),1,true);
  geometries.set(quality,g);return g;
 }
 function create(quality){
  const group=new T.Group();group.name='Souffle nucléaire indépendant';group.visible=false;
  const dust=new T.Mesh(geometry(quality),new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{time:{value:0},alpha:{value:0}},transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,toneMapped:false}));
  dust.name='Front de poussière mobile';dust.frustumCulled=false;dust.castShadow=false;dust.receiveShadow=false;group.add(dust);
  const pressure=optical.createPressureFront();
  function hide(){group.visible=false;pressure.hide();}
  return {group,pressure,hide,update(age,config,strength=1,position={x:0,y:0,z:0}){
   const spec=nuclearWaveSpec(config),d=vfxDimensions(config),p=Math.max(0,Math.min(1,age/spec.duration)),fade=Math.max(0,Math.min(1,(spec.duration+.18-age)/.18))*Math.min(1,strength);
   group.visible=age>=0&&age<spec.duration+.18&&fade>.001;
   if(!group.visible){pressure.hide();return;}
   // Cancel the parent visual axes so the circular wave and camera cue
   // use the same presentation radius. Remain separate from the cloud.
   const radius=Math.max(.2,p*spec.radius),h=Math.max(.25,Math.min(8,Math.sqrt(radius)*.65));
   // The optical proxy is already in world space at the true impact point.
   const opticalFade=Math.min(1,Math.max(0,age/.045))*fade;
   pressure.update(position,radius,age,opticalFade);
   dust.scale.set(radius/d.widthScale,h/d.heightScale,radius/d.widthScale);dust.position.y=(h*.5-d.lift)/d.heightScale;
   dust.material.uniforms.time.value=age;
   dust.material.uniforms.alpha.value=fade*.86;
  },dispose(){pressure.dispose();dust.material.dispose();}};
 }
 return {create,dispose(){for(const g of geometries.values())g.dispose();geometries.clear();}};
}
