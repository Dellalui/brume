// Cinematic game VFX only. No blast physics or gameplay changes.
// A single connected volume replaces overlapping vertical flame cards.
import * as T from './vendor/three.module.min.js';
import {projectNuclearBounds} from './nuclear-cloud.mjs';
import {vfxProfile} from './vfx-quality.mjs';
import {blastVariation} from './blast-variation.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const STEPS=[12,16,20,26,32],CLOSE=[10,12,16,20,24];
export function conventionalImpact(kind,shape='sphere',continuous=false){return !continuous&&['blast','fire'].includes(kind)&&['sphere','dome'].includes(shape);}
export function conventionalFrame(age,v,fire=false){
 age=Math.max(0,age);
 const burst=1-Math.exp(-age*7),spread=1-Math.exp(-age*2.7);
 return {ballRadius:(.15+.78*burst)*v.stretch,ballHeight:(.085+.39*burst)*v.rise,
  dustRadius:(.24+1.69*spread)*v.spread,dustHeight:(.07+.30*spread)*v.rise,
  dustAmount:(.10+.90*smooth(0,.19,age))*(1-smooth(1.65,2.96,age))*v.dust,
  heat:(1-smooth(.16,fire?1.06:.68,age))*v.heat,flash:1-smooth(0,.14,age),
  fireAmount:(1-smooth(.42,1.36,age)),fade:1-smooth(2.35,2.98,age)};
}
const vertex=`
 varying vec2 vNdc;uniform vec4 screenRect;
 void main(){
  vNdc=mix(screenRect.xy,screenRect.zw,uv);
  gl_Position=vec4(vNdc,0.,1.);
 }`;
const fragment=`
 varying vec2 vNdc;
 uniform vec3 boundsCenter;uniform vec3 boundsSize;uniform mat4 volumeToClip;
 uniform mat4 clipToView;uniform mat4 viewToVolume;
 uniform float elapsed;uniform float fade;uniform float steps;uniform float detail;
 uniform float ballRadius;uniform float formation;uniform float capHeight;
 uniform float capRadius;uniform float capDepth;uniform float dustRadius;
 uniform float dustHeight;uniform float dustAmount;uniform float heat;uniform float flash;
 uniform float shapeMode;uniform vec3 hotColor;
 uniform vec4 blastStyle;uniform float dustTint;
 float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 // Value noise and its analytic gradient: directional lighting without
 // extra shadow rays or another eight hash evaluations per sample.
 vec4 noiseGradient(vec3 p){
  vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);
  float a=hash3(i),b=hash3(i+vec3(1,0,0)),c=hash3(i+vec3(0,1,0)),d=hash3(i+vec3(1,1,0));
  float e=hash3(i+vec3(0,0,1)),g=hash3(i+vec3(1,0,1)),h=hash3(i+vec3(0,1,1)),j=hash3(i+vec3(1,1,1));
  float m=mix(a,b,u.x),n=mix(c,d,u.x),o=mix(e,g,u.x),r=mix(h,j,u.x);
  float l=mix(m,n,u.y),k=mix(o,r,u.y);
  vec3 grad=vec3(mix(mix(b-a,d-c,u.y),mix(g-e,j-h,u.y),u.z),
   mix(n-m,r-o,u.z),k-l)*du;
  return vec4(mix(l,k,u.z),grad);
 }
 float noise3(vec3 p){return noiseGradient(p).x;}
 float smoothMin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
 float roundNorm(vec3 p){return mix(length(p),max(max(abs(p.x),abs(p.y)),abs(p.z)),shapeMode==3.? .65:0.);}
 void main(){
  // Build the view ray independently of box triangles and clip it to the
  // camera's visible interval, including perspective, orthographic and
  // oblique reflection cameras. Start at the actual near plane.
  vec4 nearH=clipToView*vec4(vNdc,-1.,1.);
  vec4 midH=clipToView*vec4(vNdc,0.,1.);
  if(abs(nearH.w)<1e-8||abs(midH.w)<1e-8)discard;
  vec3 nearView=nearH.xyz/nearH.w,midView=midH.xyz/midH.w;
  vec3 vOrigin=(viewToVolume*vec4(nearView,1.)).xyz*boundsSize+boundsCenter;
  vec3 direction=(viewToVolume*vec4(midView-nearView,0.)).xyz*boundsSize;
  float rayLength=length(direction);
  if(rayLength<1e-9)discard;
  vec3 ray=direction/rayLength;
  vec3 invRay=1./(mix(vec3(-1.),vec3(1.),step(vec3(0.),ray))*max(abs(ray),vec3(.00001)));
  vec3 a=(boundsCenter-boundsSize*.5-vOrigin)*invRay;
  vec3 b=(boundsCenter+boundsSize*.5-vOrigin)*invRay;
  vec3 lo=min(a,b),hi=max(a,b);
  float start=max(0.,max(lo.x,max(lo.y,lo.z))),end=min(hi.x,min(hi.y,hi.z));
  vec4 farH=clipToView*vec4(vNdc,1.,1.);
  if(farH.w>1e-8){
   vec3 farDelta=(viewToVolume*vec4(farH.xyz/farH.w-nearView,0.)).xyz*boundsSize;
   end=min(end,dot(farDelta,ray));
  }
  if(end<=start||fade<=.001)discard;
  float ds=(end-start)/steps,opacity=0.,first=-1.;vec3 accum=vec3(0.);
  // Stable per-pixel substep offset breaks up regularly spaced density slices.
  float phase=.25+.5*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<32;i++){
   if(float(i)>=steps||opacity>.985)break;
   float t=start+(float(i)+phase)*ds;vec3 p=vOrigin+ray*t;

   // Broad connected fireball and independently expanding ground-hugging dust.
   vec3 q=p;float angle=atan(q.z,q.x);
   float lobes=.55*sin(angle*5.+blastStyle.x)+.30*sin(angle*9.-blastStyle.x*.7)+.15*sin(angle*13.+elapsed);
   float radial=length(q.xz);float asym=1.+.11*lobes;
   float ballW=max(.06,ballRadius*asym),ballH=max(.06,capDepth);
   float ball=(length(vec3(q.x/ballW,(q.y-ballH*.64)/ballH,q.z/(ballW*blastStyle.w)))-1.)*ballH;
   float dustEdge=dustRadius*(1.+.09*lobes);
   float ridge=(radial-dustEdge*.72)/max(.08,dustEdge*.32);
   float top=dustHeight*(.34+.66*exp(-ridge*ridge))*(1.+.27*lobes);
   float skirt=max(radial-dustEdge,max(-.055-q.y,q.y-top));
   if(min(ball,skirt)>.25||q.y<-.12)continue;
   vec3 flow=vec3(q.x,q.y-elapsed*.20,q.z);flow.xz*=1./(1.+elapsed*.34);
   vec3 offset=vec3(blastStyle.x,blastStyle.x*.37,blastStyle.x*.71);
   vec4 broad=noiseGradient(flow*(4.8*blastStyle.z)+offset);
   vec4 grain=noiseGradient(flow*12.1+offset*.67+broad.yzw*.13);
   float micro=detail>2.5?noise3(flow*23.5+offset):.5;
   float rough=(broad.x-.5)*.24+(grain.x-.5)*.105+(micro-.5)*.035;
   float breakup=smoothstep(.15,.87,broad.x*.65+grain.x*.29+micro*.06);
   float gas=formation*(1.-smoothstep(-.07,.07,ball+rough))*mix(.32,1.,breakup);
   float dust=dustAmount*(1.-smoothstep(-.045,.085,skirt+rough*.70))*mix(.24,1.,breakup);
   float mass=gas+dust;if(mass<.002)continue;
   float stepAlpha=1.-exp(-mass*ds*7.0);if(first<0.&&stepAlpha>.002)first=t;
   vec3 normal=normalize(vec3(q.x,max(.08,q.y-ballH*.35),q.z)+vec3(.001));
   vec3 lightDir=normalize(vec3(-.60,.76,.25));
   float shade=clamp(.19+.32*(.5+.5*dot(normal,lightDir))+.27*breakup+.17*dot(broad.yzw*.5+grain.yzw*.2,lightDir),0.,1.);
   vec3 earth=mix(vec3(.045,.009,.005),vec3(.49,.12,.038),clamp(shade*dustTint,0.,1.));
   vec3 soot=mix(vec3(.026,.015,.013),vec3(.29,.105,.047),shade);
   float hot=clamp(heat*smoothstep(.22,.80,breakup+.23*(1.-clamp(q.y/max(.1,ballH*1.6),0.,1.))),0.,1.);
   vec3 coal=mix(vec3(.43,.025,.002),vec3(1.,.34,.025),breakup);
   coal=mix(coal,hotColor,.17);coal=mix(coal,vec3(1.,.86,.48),pow(hot,3.)*.86);
   vec3 flame=mix(soot,coal,hot);flame=mix(flame,vec3(1.,.96,.79),flash*.8);
   earth=mix(earth,vec3(.72,.19,.038),hot*.26);
   vec3 color=(flame*gas+earth*dust)/max(.001,mass);
   accum+=(1.-opacity)*stepAlpha*color;opacity+=(1.-opacity)*stepAlpha;
  }
  if(opacity*fade<.006||first<0.)discard;
  // Test against opaque geometry at the first visible density, not at a
  // fictitious box face. The transparent volume never writes depth.
  vec3 hit=vOrigin+ray*first;
  vec4 clip=volumeToClip*vec4((hit-boundsCenter)/boundsSize,1.);
  if(clip.w<=0.)discard;
  float depth=clip.z/clip.w*.5+.5;
  if(depth>1.00001||depth<-.00001)discard;
  gl_FragDepth=clamp(depth,0.,1.);
  gl_FragColor=vec4(accum/max(opacity,.001),opacity*fade);
  #include <colorspace_fragment>
 }`;


export function createConventionalCloud(geometry,quality,kind,color){
 const level=vfxProfile(quality).layers-1;
 const uniforms={boundsCenter:{value:new T.Vector3()},boundsSize:{value:new T.Vector3(1,1,1)},volumeToClip:{value:new T.Matrix4()},clipToView:{value:new T.Matrix4()},viewToVolume:{value:new T.Matrix4()},screenRect:{value:new T.Vector4(-1,-1,1,1)},elapsed:{value:0},fade:{value:0},steps:{value:STEPS[level]},detail:{value:level+1},ballRadius:{value:.1},formation:{value:0},capHeight:{value:0},capRadius:{value:0},capDepth:{value:.1},dustRadius:{value:.3},dustHeight:{value:.12},dustAmount:{value:0},heat:{value:1},flash:{value:1},shapeMode:{value:0},hotColor:{value:new T.Color(color)},blastStyle:{value:new T.Vector4(1,1,1,1)},dustTint:{value:1},gasVolume:{value:1}};
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:T.FrontSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false});
 const mesh=new T.Mesh(geometry,material);mesh.name='Noyau turbulent 3D';mesh.userData.signature='Détonation conventionnelle volumétrique';mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;
 const volumeToView=new T.Matrix4(),projected=Array.from({length:8},()=>new T.Vector4()),hit=new T.Vector4();
 mesh.onBeforeRender=(_renderer,_scene,camera)=>{
  volumeToView.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
  uniforms.volumeToClip.value.multiplyMatrices(camera.projectionMatrix,volumeToView);
  uniforms.viewToVolume.value.copy(volumeToView).invert();
  uniforms.clipToView.value.copy(camera.projectionMatrix).invert();
  projectNuclearBounds(uniforms.volumeToClip.value,uniforms.screenRect.value,projected,hit);
  material.uniformsNeedUpdate=true;
 };
 let variation;
 function setSeed(id){variation=blastVariation(id);uniforms.blastStyle.value.set(variation.noise,variation.heat,variation.turbulence,.87+.26*variation.stretch);uniforms.dustTint.value=variation.dust;}
 setSeed(kind+'-preview');
 function update(age,radius,close=false){
  const f=conventionalFrame(age,variation,kind==='fire');
  const extent=Math.max(f.ballRadius*1.3+.28,f.dustAmount>.005?f.dustRadius*1.16+.25:0);
  const bottom=-.14,top=Math.max(f.ballHeight*1.7+.23,f.dustHeight*1.3+.23);
  uniforms.boundsCenter.value.set(0,(top+bottom)*.5,0);uniforms.boundsSize.value.set(extent*2,top-bottom,extent*2);
  mesh.position.set(0,(top+bottom)*.5*radius,0);mesh.scale.set(extent*2*radius,(top-bottom)*radius,extent*2*radius);
  mesh.visible=f.fade>.004;
  uniforms.elapsed.value=age;uniforms.fade.value=f.fade;uniforms.steps.value=(close?CLOSE:STEPS)[level];
  uniforms.ballRadius.value=f.ballRadius;uniforms.capDepth.value=f.ballHeight;uniforms.formation.value=f.fireAmount;
  uniforms.dustRadius.value=f.dustRadius;uniforms.dustHeight.value=f.dustHeight;uniforms.dustAmount.value=f.dustAmount;uniforms.heat.value=f.heat;uniforms.flash.value=f.flash;
 }
 return {mesh,update,setSeed,dispose(){material.dispose();}};
}
