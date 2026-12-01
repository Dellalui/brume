// Continuous density field for the fictional nuclear VFX. The box is
// only a ray integration proxy: its faces are never shaded as smoke.
// No billboard sorting, detached spherical instances, depth capture or lights.
import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const STEPS=[18,24,30,36,44],CLOSE_STEPS=[18,22,26,30,32];
const vertex=`
 varying vec3 vPoint;varying vec3 vOrigin;
 uniform vec3 boundsCenter;uniform vec3 boundsSize;
 vec3 localVector(mat3 b,vec3 v){
  vec3 a=cross(b[1],b[2]),c=cross(b[2],b[0]),d=cross(b[0],b[1]);
  return vec3(dot(a,v),dot(c,v),dot(d,v))/max(1e-18,dot(b[0],a));
 }
 void main(){
  vec4 mv=modelViewMatrix*vec4(position,1.);
  vPoint=position*boundsSize+boundsCenter;
  vec3 toOrigin=isOrthographic?vec3(0.,0.,-mv.z):-mv.xyz;
  vOrigin=vPoint+localVector(mat3(modelViewMatrix),toOrigin)*boundsSize;
  gl_Position=projectionMatrix*mv;
 }`;
const fragment=`
 varying vec3 vPoint;varying vec3 vOrigin;
 uniform vec3 boundsCenter;uniform vec3 boundsSize;uniform mat4 volumeToClip;
 uniform float elapsed;uniform float fade;uniform float steps;uniform float detail;
 uniform float ballRadius;uniform float formation;uniform float capHeight;
 uniform float capRadius;uniform float capDepth;uniform float dustRadius;
 uniform float dustHeight;uniform float dustAmount;uniform float heat;uniform float flash;
 uniform float shapeMode;uniform vec3 hotColor;
 float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise3(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
   mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);
 }
 float smoothMin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
 float roundNorm(vec3 p){return mix(length(p),max(max(abs(p.x),abs(p.y)),abs(p.z)),shapeMode==3.? .65:0.);}
 void main(){
  // Integrate from the nearest point of the proxy (or the camera when inside).
  // Back faces also work when the near clipping plane cuts through the cloud.
  vec3 ray=normalize(vPoint-vOrigin);
  vec3 invRay=1./(mix(vec3(-1.),vec3(1.),step(vec3(0.),ray))*max(abs(ray),vec3(.00001)));
  vec3 a=(boundsCenter-boundsSize*.5-vOrigin)*invRay;
  vec3 b=(boundsCenter+boundsSize*.5-vOrigin)*invRay;
  vec3 lo=min(a,b),hi=max(a,b);
  float start=max(0.,max(lo.x,max(lo.y,lo.z))),end=min(hi.x,min(hi.y,hi.z));
  if(end<=start||fade<=.001)discard;
  float ds=(end-start)/steps,opacity=0.,first=-1.;vec3 accum=vec3(0.);
  for(int i=0;i<44;i++){
   if(float(i)>=steps||opacity>.985)break;
   float t=start+(float(i)+.5)*ds;vec3 p=vOrigin+ray*t;
   vec3 q=p;
   if(shapeMode==2.)q.xz/=1.-.55*clamp(q.y,0.,1.);
   float h=clamp(q.y/max(.1,capHeight),0.,1.);
   vec2 axis=vec2(sin(h*4.8+elapsed*.9),cos(h*5.2-elapsed*.65))*.11*h;
   vec2 xz=q.xz-axis;float radial=length(q.xz);
   float ball=(roundNorm((q-vec3(0.,ballRadius*.82,0.))/ballRadius)-1.)*ballRadius;
   // Widened foot extends below the impact plane; taper into the stem,
   // then blend the upper end into an ellipsoidal crown and rolling rim.
   float stemWidth=(.27+.20*(1.-smoothstep(.0,.30,h))+.12*smoothstep(.70,1.,h))*(.5+.5*formation);
   float stem=max(length(xz)-stemWidth,max(-.20-q.y,q.y-capHeight));
   float crown=(roundNorm(vec3(xz.x/capRadius,(q.y-capHeight)/capDepth,xz.y/capRadius))-1.)*capDepth;
   float rim=length(vec2(length(xz)-capRadius*.67,(q.y-capHeight+.08)*1.12))-capDepth*.70;
   float body=smoothMin(stem,smoothMin(crown,rim,.15),.19);
   float ridge=(radial-dustRadius*.72)/max(.15,dustRadius*.47);
   float dustTop=dustHeight*(.42+.58*exp(-ridge*ridge));
   float dustField=max(radial-dustRadius,max(-.065-q.y,q.y-dustTop));
   float envelope=min(formation<.99?ball:100.,min(formation>.01?body:100.,dustAmount>.005?dustField:100.));
   if(envelope>.24)continue;
   // Shared coordinates prevent visible seams. The domain rises and twists.
   float twist=elapsed*.35+h*.82;
   vec3 adv=vec3(q.x*cos(twist)-q.z*sin(twist),q.y-elapsed*.53,q.x*sin(twist)+q.z*cos(twist));
   float n=noise3(adv*4.7);
   float fine=noise3(adv*11.3+vec3(9.,3.,5.));
   if(detail>3.)fine=.72*fine+.28*noise3(adv*23.1+vec3(2.,7.,1.));
   float rough=(n-.5)*.24+(fine-.5)*.095;
   float initial=(1.-formation)*(1.-smoothstep(-.075,.095,ball+rough));
   float mature=formation*(1.-smoothstep(-.09,.12,body+rough));
   float smoke=(1.-(1.-initial)*(1.-mature))*mix(.48,1.,n);
   // A connected dust blanket, rather than a necklace of floating balls.
   float dust=dustAmount*(1.-smoothstep(-.065,.13,dustField+rough*.70))*mix(.30,.85,fine);
   if(shapeMode==1.){float hollow=smoothstep(.12,.48,radial);smoke*=hollow;dust*=hollow;}
   float mass=smoke+dust*.70;
   if(mass<.002)continue;
   float stepAlpha=1.-exp(-mass*ds*6.2);
   if(first<0.&&stepAlpha>.002)first=t;
   float lighting=clamp(.15+.65*n+.23*fine+.13*h+.10*clamp(q.x,-1.,1.),0.,1.);
   vec3 ash=mix(vec3(.018,.017,.016),vec3(.23,.20,.17),lighting);
   vec3 earth=mix(vec3(.045,.037,.030),vec3(.32,.25,.18),lighting);
   vec3 coal=mix(vec3(.46,.036,.006),vec3(1.,.34,.035),clamp(n*.65+fine*.35,0.,1.));
   coal=mix(coal,hotColor,.20);
   float hot=heat*smoothstep(.28,.80,n*.72+fine*.28+.15*(1.-h));
   vec3 fire=mix(ash,coal,hot);fire=mix(fire,vec3(1.,.91,.73),flash*.92);
   vec3 color=mix(earth,fire,smoke/max(.001,mass));
   accum+=(1.-opacity)*stepAlpha*color;opacity+=(1.-opacity)*stepAlpha;
  }
  if(opacity*fade<.006||first<0.)discard;
  // Test against opaque geometry at the first visible density, not at a
  // fictitious box face. The transparent volume never writes depth.
  vec3 hit=vOrigin+ray*first;
  vec4 clip=volumeToClip*vec4((hit-boundsCenter)/boundsSize,1.);
  gl_FragDepth=clamp(clip.z/max(clip.w,.00001)*.5+.5,0.,1.);
  gl_FragColor=vec4(accum/max(opacity,.001),opacity*fade);
  #include <colorspace_fragment>
 }`;

export function createNuclearCloud(geometry,quality,shape,color,continuous=false){
 const level=vfxProfile(quality).layers-1;
 const uniforms={boundsCenter:{value:new T.Vector3()},boundsSize:{value:new T.Vector3(1,1,1)},volumeToClip:{value:new T.Matrix4()},elapsed:{value:0},fade:{value:0},steps:{value:STEPS[level]},detail:{value:level+1},ballRadius:{value:.1},formation:{value:0},capHeight:{value:.4},capRadius:{value:.3},capDepth:{value:.3},dustRadius:{value:.3},dustHeight:{value:.12},dustAmount:{value:0},heat:{value:1},flash:{value:1},shapeMode:{value:shape==='ring'?1:shape==='cone'?2:shape==='cube'?3:0},hotColor:{value:new T.Color(color)}};
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:T.BackSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false});
 const mesh=new T.Mesh(geometry,material);mesh.name='Noyau turbulent 3D';mesh.userData.signature='Champignon nucléaire volumétrique';
 mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;
 mesh.onBeforeRender=(_renderer,_scene,camera)=>uniforms.volumeToClip.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
 const width=shape==='column'?.48:shape==='ring'?1.12:1,height=shape==='ring'||shape==='disc'?.23:shape==='column'?1.48:1;
 function update(age,radius,close=false){
  age=Math.max(0,age);radius=Math.max(.001,radius);
  const form=smooth(.08,.65,age),rise=smooth(.20,2.7,age),spread=smooth(.09,1.6,age);
  const ball=.10+.55*smooth(0,.17,age),capHeight=.40+1.88*form+.54*rise,capRadius=.30+1.05*smooth(.14,1.55,age),capDepth=.26+.27*form+.07*rise;
  const dustRadius=.32+1.60*spread,dustHeight=.12+.21*spread,dustAmount=smooth(.08,.32,age)*(1-smooth(2.05,3,age))*.88;
  const fade=continuous?.66:1-smooth(1.86,3,age);
  const extent=Math.max(ball+.25,form>.01?capRadius+.38:0,dustAmount>.005?dustRadius+.25:0);
  const bottom=form>.01?-.29:-.25,top=Math.max(ball*1.82+.25,form>.01?capHeight+capDepth+.25:0,dustAmount>.005?dustHeight+.25:0);
  uniforms.boundsCenter.value.set(0,(top+bottom)*.5,0);uniforms.boundsSize.value.set(extent*2,top-bottom,extent*2);
  mesh.position.set(0,uniforms.boundsCenter.value.y*radius*height,0);mesh.scale.set(extent*2*radius*width,(top-bottom)*radius*height,extent*2*radius*width);
  mesh.visible=fade>.004;
  uniforms.elapsed.value=age;uniforms.fade.value=fade;uniforms.steps.value=(close?CLOSE_STEPS:STEPS)[level];
  uniforms.ballRadius.value=ball;uniforms.formation.value=form;uniforms.capHeight.value=capHeight;uniforms.capRadius.value=capRadius;uniforms.capDepth.value=capDepth;
  uniforms.dustRadius.value=dustRadius;uniforms.dustHeight.value=dustHeight;uniforms.dustAmount.value=dustAmount;
  uniforms.heat.value=1-smooth(.24,1.60,age);uniforms.flash.value=1-smooth(.025,.17,age);
 }
 return {mesh,update,dispose(){material.dispose();}};
}
