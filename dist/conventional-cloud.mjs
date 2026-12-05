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
 // Normalized animation curves, deliberately not a physical explosion solver.
 const burst=1-Math.exp(-age*14),spread=1-Math.exp(-age*4.4),lift=(1-Math.exp(-age*2.1));
 return {ballRadius:(.15+.78*burst)*v.stretch,ballHeight:(.085+.39*burst)*v.rise,ballLift:(.12+.55*lift)*v.rise,
  dustRadius:(.24+1.69*spread)*v.spread,dustHeight:(.07+.45*spread)*v.rise,smokeRise:(.06+1.02*lift)*v.rise,
  dustAmount:(.025+.975*smooth(.035,.25,age))*(1-smooth(1.35,2.96,age))*v.dust,
  smokeAmount:smooth(.09,.46,age)*(1-smooth(1.72,2.96,age)),
  heat:(1-smooth(.085,fire?.90:.47,age))*v.heat,flash:1-smooth(0,.065,age),
  fireAmount:(1-smooth(.28,.92,age)),fade:1-smooth(2.35,2.98,age)};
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
 uniform float ballRadius;uniform float formation;uniform float capDepth;uniform float ballLift;uniform float dustRadius;uniform float smokeAmount;
 uniform float dustHeight;uniform float dustAmount;uniform float heat;uniform float flash;
 uniform vec3 hotColor;
 uniform vec4 blastStyle;uniform float dustTint;
 uniform vec4 lobeCenter[12];uniform vec4 lobeShape[12];uniform float lobeMix[12];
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
  // A world-stable density field, with a non-periodic screen sampling offset.
  float phase=.29+.42*hash3(vec3(floor(gl_FragCoord.xy),blastStyle.x));
  for(int i=0;i<32;i++){
   if(float(i)>=steps||opacity>.985)break;
   float t=start+(float(i)+phase)*ds;vec3 p=vOrigin+ray*t;

   // Game VFX: dense, connected turbulent billows with an illuminated
   // orange core and dark occluded folds; not independent translucent sprites.
   vec3 q=p;
   if(q.y<-.12)continue;
   float radial=length(q.xz),angle=atan(q.z,q.x);
   float scallop=.58*sin(angle*5.+blastStyle.x)+.29*sin(angle*9.-blastStyle.x*.7)+.13*sin(angle*13.+elapsed);
   float ballW=max(.06,ballRadius*(1.+.17*scallop)),ballH=max(.06,capDepth);
   vec3 ballCoord=vec3((q.x-.13*sin(blastStyle.x)*ballLift)/ballW,(q.y-ballH*.65-ballLift)/ballH,(q.z+.11*cos(blastStyle.x)*ballLift)/(ballW*blastStyle.w));
   float ballField=dot(ballCoord,ballCoord);
   if(ballField>2.&&radial>dustRadius*1.65+.35)continue;
   vec3 lightDir=normalize(vec3(-.57,.79,.23));
   // Reverse-map two visual flow regions: outward near the ground, rising
   // and curling above it. This is analytic advection, not fluid physics.
   float elevated=smoothstep(.15,.80,q.y);
   vec2 radialDir=q.xz/max(.12,radial);
   float curlAngle=sin(angle*3.+elapsed*4.+blastStyle.x)*.13*elevated;
   vec3 flow=vec3(q.x,q.y-elapsed*(.10+.56*elevated),q.z);
   flow.xz-=radialDir*(1.-exp(-elapsed*3.))* .24*(1.-elevated);
   flow.xz+=vec2(-radialDir.y,radialDir.x)*curlAngle;
   flow.xz/=1.+elapsed*.18;
   vec3 offset=vec3(blastStyle.x,blastStyle.x*.37,blastStyle.x*.71);
   // Warped, multiscale ridges carve sharp folds into the envelope.
   vec4 broad=noiseGradient(flow*(6.8*blastStyle.z)+offset);
   vec4 grain=noiseGradient(flow*18.6+offset*.67+broad.yzw*.43);
   float fine=detail>2.5?noise3(flow*42.+offset+grain.yzw*.23):.5;
   float ridge=1.-abs(2.*grain.x-1.);
   float structure=broad.x*.52+grain.x*.29+fine*.10+ridge*.09;
   float erosion=(.5-broad.x)*.86+(.5-grain.x)*.36+(.5-fine)*.16;
   float clumps=smoothstep(.22,.68,structure);
   float gas=formation*(1.-smoothstep(.59,1.15,ballField+erosion*.76))*mix(.48,1.,clumps);
   float sum=0.,smokeSum=0.,shadowNear=0.,shadowFar=0.,tint=0.;vec3 normalSum=vec3(0.);
   // Sample only the inexpensive geometric envelopes along the light
   // direction. The same noise field supplies local small-scale extinction.
   for(int j=0;j<12;j++){
    vec4 c=lobeCenter[j],s=lobeShape[j];
    if(c.w<.002)continue;
    vec3 d=(q-c.xyz)*s.xyz;
    float field=dot(d,d);
    float m=c.w*(1.-smoothstep(.54,1.16,field+erosion));
    // Continuous material transition: entrained dust in rising wakes,
    // faint soot in the outward billows. No hard color boundary.
    float sootPart=lobeMix[j],earthPart=1.-sootPart;
    float weight=earthPart*dustAmount+sootPart*smokeAmount;
    sum+=m*earthPart;tint+=m*earthPart*s.w;smokeSum+=m*sootPart;
    normalSum+=m*weight*d*s.xyz;
    if(detail>1.5){
     vec3 nearD=d+lightDir*s.xyz*.17;
     shadowNear+=weight*c.w*(1.-smoothstep(.48,1.06,dot(nearD,nearD)));
     if(detail>2.5){
      vec3 farD=d+lightDir*s.xyz*.42;
      shadowFar+=weight*c.w*(1.-smoothstep(.48,1.06,dot(farD,farD)));
     }
    }
   }
   float dust=dustAmount*min(1.75,sum)*mix(.53,1.15,clumps);
   float smoke=smokeAmount*min(1.55,smokeSum)*mix(.32,1.10,clumps);
   float mass=gas+dust+smoke;
   if(mass<.002)continue;
   float extinction=gas*8.6+dust*11.4+smoke*8.1;
   float stepAlpha=1.-exp(-extinction*ds);
   if(first<0.&&stepAlpha>.002)first=t;
   vec3 grad=normalize(normalSum-vec3(broad.yzw*.72+grain.yzw*.31)*max(.15,sum+smokeSum)+vec3(.001,.08,.001));
   float facing=max(0.,dot(grad,lightDir));
   float heightLight=mix(.50,1.,smoothstep(.015,max(.18,dustHeight),q.y));
   float shadow=detail>1.5?exp(-(shadowNear*1.4+shadowFar*.85)):mix(.28,1.,facing);
   float scattering=(.15+.85*shadow)*(.37+.63*facing)*heightLight;
   float folds=mix(.46,1.0,smoothstep(.20,.80,structure));
   float shade=clamp(scattering*folds*1.45,0.,1.);
   vec3 shadowEarth=vec3(.018,.008,.006);
   vec3 litEarth=mix(vec3(.33,.105,.055),vec3(.43,.23,.145),clamp(tint/max(.01,sum),0.,1.));
   vec3 earth=mix(shadowEarth,litEarth,clamp(shade*dustTint,0.,1.));
   vec3 soot=mix(vec3(.016,.012,.010),vec3(.14,.11,.09),shade);
   // Keep orange/red incandescent folds; near-white confined to a tiny
   // early central region rather than a white screen-facing ball.
   float hot=clamp(heat*(.48+.85*clumps),0.,1.);
   vec3 coal=mix(vec3(.68,.021,.0015),vec3(1.,.39,.018),clumps);
   coal=mix(coal,hotColor,.08);
   coal=mix(coal,vec3(1.,.77,.25),smoothstep(.68,1.,hot)*.70);
   float white=flash*exp(-ballField*4.5)*smoothstep(.58,.93,structure);
   vec3 flame=mix(soot,coal,hot);flame=mix(flame,vec3(1.,.94,.76),white);
   float illumination=heat*exp(-radial*radial/max(.08,ballW*ballW*.80))*.46;
   earth+=vec3(.62,.16,.022)*illumination*(.30+.70*shadow);
   // Soot cools toward charcoal gray; the earth below retains its red tint.
   vec3 smokeColor=mix(vec3(.019,.015,.013),vec3(.25,.22,.19),shade);
   // Warm lower folds blend gradually into neutral upper soot.
   smokeColor=mix(smokeColor,earth*.86,1.-smoothstep(.20,1.10,q.y));
   smokeColor+=vec3(.25,.075,.012)*heat*exp(-ballField*.9);
   vec3 color=(flame*gas*8.6+earth*dust*11.4+smokeColor*smoke*8.1)/max(.001,extinction);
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
 const uniforms={boundsCenter:{value:new T.Vector3()},boundsSize:{value:new T.Vector3(1,1,1)},volumeToClip:{value:new T.Matrix4()},clipToView:{value:new T.Matrix4()},viewToVolume:{value:new T.Matrix4()},screenRect:{value:new T.Vector4(-1,-1,1,1)},elapsed:{value:0},fade:{value:0},steps:{value:STEPS[level]},detail:{value:level+1},ballRadius:{value:.1},formation:{value:0},capDepth:{value:.1},ballLift:{value:0},smokeAmount:{value:0},dustRadius:{value:.3},dustHeight:{value:.12},dustAmount:{value:0},heat:{value:1},flash:{value:1},hotColor:{value:new T.Color(color)},blastStyle:{value:new T.Vector4(1,1,1,1)},dustTint:{value:1},lobeCenter:{value:Array.from({length:BLAST_LOBES},()=>new T.Vector4())},lobeShape:{value:Array.from({length:BLAST_LOBES},()=>new T.Vector4(1,1,1,0))},lobeMix:{value:new Float32Array(BLAST_LOBES)},gasVolume:{value:1}};
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:T.FrontSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false});
 const mesh=new T.Mesh(geometry,material);mesh.name='Noyau turbulent 3D';mesh.userData.signature='Détonation conventionnelle V6 — volutes entraînées et transition continue';mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;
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
  let extent=f.ballRadius*1.45+.32,top=f.ballHeight*1.85+f.ballLift+.28;
  for(let i=0;i<BLAST_LOBES;i++){
   const l=blastLobeFrame(lobes[i],age,f,frameLobes[i]);
   uniforms.lobeCenter.value[i].set(l.x,l.y,l.z,l.density);
   uniforms.lobeShape.value[i].set(1/l.rx,1/l.ry,1/l.rz,l.tint);
   uniforms.lobeMix.value[i]=l.mix;
   if(l.density*((1-l.mix)*f.dustAmount+l.mix*f.smokeAmount)>.005){extent=Math.max(extent,Math.abs(l.x)+l.rx*1.35,Math.abs(l.z)+l.rz*1.35);top=Math.max(top,l.y+l.ry*1.35);}
  }
  const bottom=-.14;top+=.12;
  uniforms.boundsCenter.value.set(0,(top+bottom)*.5,0);uniforms.boundsSize.value.set(extent*2,top-bottom,extent*2);
  mesh.position.set(0,(top+bottom)*.5*radius,0);mesh.scale.set(extent*2*radius,(top-bottom)*radius,extent*2*radius);
  mesh.visible=f.fade>.004;
  uniforms.elapsed.value=age;uniforms.fade.value=f.fade;uniforms.steps.value=(close?CLOSE:STEPS)[level];
  uniforms.ballRadius.value=f.ballRadius;uniforms.capDepth.value=f.ballHeight;uniforms.ballLift.value=f.ballLift;uniforms.smokeAmount.value=f.smokeAmount;uniforms.formation.value=f.fireAmount;
  uniforms.dustRadius.value=f.dustRadius;uniforms.dustHeight.value=f.dustHeight;uniforms.dustAmount.value=f.dustAmount;uniforms.heat.value=f.heat;uniforms.flash.value=f.flash;
 }
 return {mesh,update,setSeed,dispose(){material.dispose();}};
}
