// Cinematic game VFX only. No blast physics or gameplay changes.
// A single connected volume replaces overlapping vertical flame cards.
import * as T from './vendor/three.module.min.js';
import {projectNuclearBounds} from './nuclear-cloud.mjs';
import {vfxProfile} from './vfx-quality.mjs';
import {blastVariation,blastLobes,blastLobeFrame,BLAST_LOBES} from './blast-variation.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const STEPS=[12,16,20,26,32],CLOSE=[10,12,16,20,24];
export function conventionalImpact(kind,shape='sphere',continuous=false){return !continuous&&['blast','fire'].includes(kind)&&['sphere','dome'].includes(shape);}
export function conventionalFrame(age,v,fire=false){
 age=Math.max(0,age);
 const burst=1-Math.exp(-age*7),spread=1-Math.exp(-age*2.7);
 return {ballRadius:(.15+.78*burst)*v.stretch,ballHeight:(.085+.39*burst)*v.rise,
  dustRadius:(.24+1.69*spread)*v.spread,dustHeight:(.07+.65*spread)*v.rise,
  dustAmount:(.04+.96*smooth(.06,.34,age))*(1-smooth(1.25,2.96,age))*v.dust,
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
 uniform float ballRadius;uniform float formation;uniform float capDepth;uniform float dustRadius;
 uniform float dustHeight;uniform float dustAmount;uniform float heat;uniform float flash;
 uniform vec3 hotColor;
 uniform vec4 blastStyle;uniform float dustTint;
 uniform vec4 lobeCenter[12];uniform vec4 lobeShape[12];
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

   // A compact hot core, independent rolling dust lobes and sparse wisps.
   // No filled cylindrical skirt: each lobe moves and fades separately.
   vec3 q=p;float angle=atan(q.z,q.x),radial=length(q.xz);
   if(q.y<-.12)continue;
   float lobes=.53*sin(angle*5.+blastStyle.x)+.31*sin(angle*9.-blastStyle.x*.7)+.16*sin(angle*13.+elapsed);
   float ballW=max(.06,ballRadius*(1.+.13*lobes)),ballH=max(.06,capDepth);
   float ball=(length(vec3(q.x/ballW,(q.y-ballH*.75)/ballH,q.z/(ballW*blastStyle.w)))-1.)*ballH;
   if(ball>.25&&radial>dustRadius*1.65+.35)continue;
   vec3 flow=vec3(q.x,q.y-elapsed*.29,q.z);
   flow.xz/=1.+elapsed*.27;
   vec3 offset=vec3(blastStyle.x,blastStyle.x*.37,blastStyle.x*.71);
   vec4 broad=noiseGradient(flow*(5.2*blastStyle.z)+offset);
   vec4 grain=noiseGradient(flow*13.4+offset*.67+broad.yzw*.15);
   float micro=detail>2.5?noise3(flow*27.+offset):.5;
   float rough=(broad.x-.5)*.24+(grain.x-.5)*.125+(micro-.5)*.048;
   float breakup=smoothstep(.22,.80,broad.x*.57+grain.x*.35+micro*.08);
   float gas=formation*(1.-smoothstep(-.095,.055,ball+rough*.72))*mix(.18,1.,breakup);
   float dust=0.;vec3 dustNormal=vec3(0.,1.,0.);float dustShade=0.;
   // The lobe envelopes are updated on the CPU in twelve reused uniforms.
   // Evaluate cheap squared distances; no noise octaves per lobe.
   for(int j=0;j<12;j++){
    vec4 c=lobeCenter[j],s=lobeShape[j];
    vec3 d=(q-c.xyz)*s.xyz;
    float field=dot(d,d)+rough*(2.5+1.5*s.w);
    float mass=c.w*(1.-smoothstep(.42,1.10,field));
    mass*=mix(.12,1.,breakup);
    if(mass>dust){dustNormal=normalize(d*s.xyz+vec3(.001));dustShade=s.w;}
    dust=max(dust,mass);
   }
   dust*=dustAmount;
   float mass=gas+dust;
   if(mass<.002)continue;
   float stepAlpha=1.-exp(-mass*ds*4.6);
   if(first<0.&&stepAlpha>.002)first=t;
   // Analytic local density gradient plus envelope normals gives dark folds
   // and sunlit shoulders. Approximate self extinction, no secondary ray.
   vec3 lightDir=normalize(vec3(-.57,.79,.23));
   vec3 grad=broad.yzw*.62+grain.yzw*.38;
   float facing=.5+.5*dot(dustNormal,lightDir);
   float curl=clamp(.48+.48*dot(grad,lightDir),0.,1.);
   float occlusion=clamp(.27+.73*smoothstep(.02,max(.10,dustHeight*1.15),q.y),.16,1.);
   float lighting=clamp((.06+.60*facing+.34*curl)*occlusion*(.35+.65*breakup),0.,1.);
   float shade=pow(lighting,1.18);
   vec3 shadowEarth=vec3(.018,.007,.005);
   vec3 litEarth=mix(vec3(.29,.095,.044),vec3(.48,.25,.135),dustShade);
   vec3 earth=mix(shadowEarth,litEarth,clamp(shade*dustTint*1.4,0.,1.));
   vec3 soot=mix(vec3(.015,.012,.011),vec3(.18,.12,.09),shade);
   float coreHeat=clamp(heat*(.48+.85*breakup),0.,1.);
   vec3 coal=mix(vec3(.72,.035,.002),vec3(1.,.51,.045),breakup);
   coal=mix(coal,hotColor,.11);
   coal=mix(coal,vec3(1.,.94,.72),pow(coreHeat,2.)*.88);
   vec3 flame=mix(soot,coal,coreHeat);flame=mix(flame,vec3(1.,.97,.87),flash*.76);
   float illumination=heat*exp(-radial*radial/max(.08,ballW*ballW*1.25))*.60;
   earth+=vec3(.62,.19,.035)*illumination*(.4+.6*breakup);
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
 const uniforms={boundsCenter:{value:new T.Vector3()},boundsSize:{value:new T.Vector3(1,1,1)},volumeToClip:{value:new T.Matrix4()},clipToView:{value:new T.Matrix4()},viewToVolume:{value:new T.Matrix4()},screenRect:{value:new T.Vector4(-1,-1,1,1)},elapsed:{value:0},fade:{value:0},steps:{value:STEPS[level]},detail:{value:level+1},ballRadius:{value:.1},formation:{value:0},capDepth:{value:.1},dustRadius:{value:.3},dustHeight:{value:.12},dustAmount:{value:0},heat:{value:1},flash:{value:1},hotColor:{value:new T.Color(color)},blastStyle:{value:new T.Vector4(1,1,1,1)},dustTint:{value:1},lobeCenter:{value:Array.from({length:BLAST_LOBES},()=>new T.Vector4())},lobeShape:{value:Array.from({length:BLAST_LOBES},()=>new T.Vector4(1,1,1,0))},gasVolume:{value:1}};
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:T.FrontSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false});
 const mesh=new T.Mesh(geometry,material);mesh.name='Noyau turbulent 3D';mesh.userData.signature='Détonation conventionnelle V3 — volutes divergentes';mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;
 const volumeToView=new T.Matrix4(),projected=Array.from({length:8},()=>new T.Vector4()),hit=new T.Vector4();
 mesh.onBeforeRender=(_renderer,_scene,camera)=>{
  volumeToView.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
  uniforms.volumeToClip.value.multiplyMatrices(camera.projectionMatrix,volumeToView);
  uniforms.viewToVolume.value.copy(volumeToView).invert();
  uniforms.clipToView.value.copy(camera.projectionMatrix).invert();
  projectNuclearBounds(uniforms.volumeToClip.value,uniforms.screenRect.value,projected,hit);
  material.uniformsNeedUpdate=true;
 };
 let variation,lobes;
 const frameLobes=Array.from({length:BLAST_LOBES},()=>({}));
 function setSeed(id){variation=blastVariation(id);lobes=blastLobes(variation);uniforms.blastStyle.value.set(variation.noise,variation.heat,variation.turbulence,.87+.26*variation.stretch);uniforms.dustTint.value=variation.dust;}
 setSeed(kind+'-preview');
 function update(age,radius,close=false){
  const f=conventionalFrame(age,variation,kind==='fire');
  let extent=f.ballRadius*1.45+.32,top=f.ballHeight*1.85+.28;
  for(let i=0;i<BLAST_LOBES;i++){
   const l=blastLobeFrame(lobes[i],age,f,frameLobes[i]);
   uniforms.lobeCenter.value[i].set(l.x,l.y,l.z,l.density);
   uniforms.lobeShape.value[i].set(1/l.rx,1/l.ry,1/l.rz,l.tint);
   if(l.density*f.dustAmount>.005){extent=Math.max(extent,Math.abs(l.x)+l.rx*1.2,Math.abs(l.z)+l.rz*1.2);top=Math.max(top,l.y+l.ry*1.2);}
  }
  const bottom=-.14;top+=.12;
  uniforms.boundsCenter.value.set(0,(top+bottom)*.5,0);uniforms.boundsSize.value.set(extent*2,top-bottom,extent*2);
  mesh.position.set(0,(top+bottom)*.5*radius,0);mesh.scale.set(extent*2*radius,(top-bottom)*radius,extent*2*radius);
  mesh.visible=f.fade>.004;
  uniforms.elapsed.value=age;uniforms.fade.value=f.fade;uniforms.steps.value=(close?CLOSE:STEPS)[level];
  uniforms.ballRadius.value=f.ballRadius;uniforms.capDepth.value=f.ballHeight;uniforms.formation.value=f.fireAmount;
  uniforms.dustRadius.value=f.dustRadius;uniforms.dustHeight.value=f.dustHeight;uniforms.dustAmount.value=f.dustAmount;uniforms.heat.value=f.heat;uniforms.flash.value=f.flash;
 }
 return {mesh,update,setSeed,dispose(){material.dispose();}};
}
