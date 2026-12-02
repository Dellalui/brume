// Continuous density field for the fictional nuclear VFX. A conservative
// screen rectangle covers the analytic volume, not its rasterized back faces.
// Near/far clipping of a proxy box must never cut holes in visible smoke.
import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const STEPS=[20,26,34,40,44],CLOSE_STEPS=[20,24,30,34,36];
// Project the vertices of the box clipped against the homogeneous near
// plane. A convex polytope reaches its projected extrema at its vertices
// while w is positive; edge intersections are vertices of the clipped box.
// Never use a tighter rectangle when the projection is singular.
const corners=Array.from({length:8},(_,i)=>new T.Vector4(i&1?.5:-.5,i&2?.5:-.5,i&4?.5:-.5,1));
const edges=[];for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))edges.push([i,i|bit]);
export function projectNuclearBounds(matrix,rect,projected=corners.map(()=>new T.Vector4()),hit=new T.Vector4()){
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity;
 function include(p){
  if(!(p.w>1e-8))return false;
  const x=p.x/p.w,y=p.y/p.w;
  if(!Number.isFinite(x)||!Number.isFinite(y))return false;
  left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);return true;
 }
 for(let i=0;i<8;i++){
  const p=projected[i].copy(corners[i]).applyMatrix4(matrix);
  if(p.z+p.w>=0&&!include(p)){rect.set(-1,-1,1,1);return rect;}
 }
 for(const [a,b]of edges){
  const p=projected[a],q=projected[b],dp=p.z+p.w,dq=q.z+q.w;
  if((dp<0)===(dq<0))continue;
  hit.copy(p).lerp(q,dp/(dp-dq));
  if(!include(hit)){rect.set(-1,-1,1,1);return rect;}
 }
 if(left===Infinity){rect.set(0,0,0,0);return rect;}
 // Keep a small numerical guard around the projected boundary; do not
 // clip to the far plane here because a ray can meet visible density first.
 const limit=x=>Math.max(-1,Math.min(1,x)),pad=.0001;
 rect.set(limit(left-pad),limit(bottom-pad),limit(right+pad),limit(top+pad));return rect;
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
  for(int i=0;i<44;i++){
   if(float(i)>=steps||opacity>.985)break;
   float t=start+(float(i)+phase)*ds;vec3 p=vOrigin+ray*t;
   vec3 q=p;
   if(shapeMode==2.)q.xz/=1.-.55*clamp(q.y,0.,1.);
   float h=clamp(q.y/max(.1,capHeight),0.,1.);
   vec2 axis=vec2(sin(h*4.8+elapsed*.9)+.32*sin(h*12.-elapsed*.7),cos(h*5.2-elapsed*.65))*.14*h;
   vec2 xz=q.xz-axis;float radial=length(q.xz),r=length(xz);
   vec2 radialDir=xz/max(r,.001);
   float ball=(roundNorm((q-vec3(0.,ballRadius*.82,0.))/ballRadius)-1.)*ballRadius;
   // Uneven shoulders, a broadened foot and a continuous, crooked stem.
   // The rolling rim sits just underneath the crown, never as separate spheres.
   float lobes=.53*sin(radialDir.x*5.+radialDir.y*3.+elapsed*.55)+.47*sin(radialDir.y*8.-radialDir.x*4.-elapsed*.41);
   float capY=capHeight+.09*lobes*formation;
   float capW=capRadius*(1.+.085*lobes*formation);
   float stemWidth=(.245+.235*(1.-smoothstep(.0,.32,h))+.145*smoothstep(.66,1.,h)+.045*sin(h*15.-elapsed*2.2))*(.5+.5*formation);
   float stem=max(r-stemWidth,max(-.20-q.y,q.y-capHeight));
   float crown=(roundNorm(vec3(xz.x/capW,(q.y-capY)/capDepth,xz.y/capW))-1.)*capDepth;
   float rim=length(vec2(r-capW*.72,(q.y-capY+.14)*1.20))-capDepth*.66;
   float body=smoothMin(stem,smoothMin(crown,rim,.14),.15);
   float dustEdge=dustRadius*(1.+.065*lobes);
   float ridge=(radial-dustEdge*.72)/max(.15,dustEdge*.47);
   float dustTop=dustHeight*(.42+.58*exp(-ridge*ridge))*(1.+.22*lobes);
   float dustField=max(radial-dustEdge,max(-.065-q.y,q.y-dustTop));
   float envelope=min(formation<.99?ball:100.,min(formation>.01?body:100.,dustAmount>.005?dustField:100.));
   if(envelope>.33)continue;
   // Rising flow along the stem, rolling circulation around the crown.
   // Warp the sampling coordinates, not the geometry, for connected detail.
   float twist=elapsed*.29+h*.76;
   vec3 adv=vec3(q.x*cos(twist)-q.z*sin(twist),q.y-elapsed*.53,q.x*sin(twist)+q.z*cos(twist));
   float rollWeight=formation*smoothstep(.63,.98,h)*smoothstep(.18,.65,r);
   vec2 crossSection=vec2(r-capW*.67,q.y-capY+.11);
   float rollAngle=elapsed*1.35+.35*lobes;
   vec2 rolled=vec2(cos(rollAngle)*crossSection.x-sin(rollAngle)*crossSection.y,sin(rollAngle)*crossSection.x+cos(rollAngle)*crossSection.y);
   adv.xz+=(rolled.x-crossSection.x)*radialDir*rollWeight;
   adv.y=mix(adv.y,capY-.11+rolled.y-elapsed*.12,rollWeight);
   // Three scales: billows, ridges and wispy erosion. Fine structure remains
   // even at low settings, while the third octave is reserved for higher LODs.
   vec4 broad=noiseGradient(adv*4.3);
   vec4 grain=noiseGradient(adv*10.8+vec3(9.,3.,5.)+broad.yzw*.15);
   float n=broad.x,fine=grain.x,micro=.5;
   if(detail>2.5)micro=noise3(adv*23.4+vec3(2.,7.,1.));
   float rough=(n-.5)*.37+(fine-.5)*.155+(micro-.5)*.052;
   float initial=(1.-formation)*(1.-smoothstep(-.060,.064,ball+rough*.70));
   float mature=formation*(1.-smoothstep(-.075,.062,body+rough));
   float structure=clamp(.24+.87*smoothstep(.12,.86,n*.68+fine*.26+micro*.06),.24,1.);
   float smoke=(1.-(1.-initial)*(1.-mature))*structure;
   // Ragged low blanket with a rolling outer skirt and thin trailing tendrils.
   float dust=dustAmount*(1.-smoothstep(-.048,.10,dustField+rough*.60))*mix(.24,.91,smoothstep(.12,.88,fine*.65+n*.35));
   if(shapeMode==1.){float hollow=smoothstep(.12,.48,radial);smoke*=hollow;dust*=hollow;}
   float mass=smoke+dust*.70;
   if(mass<.002)continue;
   float stepAlpha=1.-exp(-mass*ds*6.2);
   if(first<0.&&stepAlpha>.002)first=t;
   // Local extinction and a directional derivative give the billows lit
   // shoulders and dark folds. A warm underside survives the initial flash.
   vec3 grad=broad.yzw*.67+grain.yzw*.33;
   vec3 lightDir=normalize(vec3(-.64,.72,.28));
   vec3 outerNormal=normalize(vec3(xz.x,max(.08,q.y-capY+.17)*1.35,xz.y)+vec3(.001));
   float facing=.5+.5*dot(outerNormal,lightDir);
   float relief=clamp(.52+.28*dot(grad,lightDir),0.,1.);
   float pocket=smoothstep(.25,.78,n*.62+fine*.30+micro*.08);
   float lighting=clamp(.10+.43*relief+.29*facing+.17*pocket+.09*h,0.,1.);
   float shade=pow(lighting,1.35)*(1.-.24*smoothstep(.58,.98,mass));
   vec3 ash=mix(vec3(.012,.013,.014),vec3(.29,.275,.25),shade);
   vec3 earth=mix(vec3(.035,.027,.021),vec3(.31,.245,.18),lighting);
   float crownCool=mix(1.,.51,smoothstep(.52,.98,h)*formation);
   float ember=heat*crownCool*smoothstep(.32,.82,pocket+.14*(1.-h));
   vec3 coal=mix(vec3(.29,.018,.003),vec3(1.,.34,.035),smoothstep(.18,.90,pocket));
   coal=mix(coal,hotColor,.12);
   coal=mix(coal,vec3(1.,.73,.30),pow(pocket,3.)*heat*.58);
   vec3 fire=mix(ash,coal,ember);fire=mix(fire,vec3(1.,.91,.73),flash*.92);
   vec3 color=mix(earth,fire,smoke/max(.001,mass));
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

export function createNuclearCloud(geometry,quality,shape,color,continuous=false){
 const level=vfxProfile(quality).layers-1;
 const uniforms={boundsCenter:{value:new T.Vector3()},boundsSize:{value:new T.Vector3(1,1,1)},volumeToClip:{value:new T.Matrix4()},clipToView:{value:new T.Matrix4()},viewToVolume:{value:new T.Matrix4()},screenRect:{value:new T.Vector4(-1,-1,1,1)},elapsed:{value:0},fade:{value:0},steps:{value:STEPS[level]},detail:{value:level+1},ballRadius:{value:.1},formation:{value:0},capHeight:{value:.4},capRadius:{value:.3},capDepth:{value:.3},dustRadius:{value:.3},dustHeight:{value:.12},dustAmount:{value:0},heat:{value:1},flash:{value:1},shapeMode:{value:shape==='ring'?1:shape==='cone'?2:shape==='cube'?3:0},hotColor:{value:new T.Color(color)}};
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,side:T.FrontSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false});
 const mesh=new T.Mesh(geometry,material);mesh.name='Noyau turbulent 3D';mesh.userData.signature='Champignon nucléaire volumétrique';
 mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;
 const volumeToView=new T.Matrix4(),projected=corners.map(()=>new T.Vector4()),hit=new T.Vector4();
 mesh.onBeforeRender=(_renderer,_scene,camera)=>{
  volumeToView.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
  uniforms.volumeToClip.value.multiplyMatrices(camera.projectionMatrix,volumeToView);
  uniforms.viewToVolume.value.copy(volumeToView).invert();
  uniforms.clipToView.value.copy(camera.projectionMatrix).invert();
  projectNuclearBounds(uniforms.volumeToClip.value,uniforms.screenRect.value,projected,hit);
  material.uniformsNeedUpdate=true;
 };
 const width=shape==='column'?.48:shape==='ring'?1.12:1,height=shape==='ring'||shape==='disc'?.23:shape==='column'?1.48:1;
 function update(age,radius,close=false){
  age=Math.max(0,age);radius=Math.max(.001,radius);
  const form=smooth(.08,.65,age),rise=smooth(.20,2.7,age),spread=smooth(.09,1.6,age);
  const ball=.10+.55*smooth(0,.17,age),capHeight=.40+1.88*form+.54*rise,capRadius=.30+1.18*smooth(.14,1.55,age),capDepth=.26+.33*form+.08*rise;
  const dustRadius=.32+1.70*spread,dustHeight=.10+.22*spread,dustAmount=smooth(.08,.32,age)*(1-smooth(2.05,3,age))*.88;
  const fade=continuous?.66:1-smooth(1.86,3,age);
  const extent=Math.max(ball+.34,form>.01?capRadius*1.09+.44:0,dustAmount>.005?dustRadius*1.07+.30:0);
  const bottom=form>.01?-.40:-.32,top=Math.max(ball*1.82+.34,form>.01?capHeight+capDepth+.44:0,dustAmount>.005?dustHeight*1.22+.30:0);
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
