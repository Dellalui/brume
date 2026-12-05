import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';
import {createNuclearCloud} from './nuclear-cloud.mjs';
import {createBlackHoleBodies} from './black-hole.mjs';
import {blastVariation,blastFront} from './blast-variation.mjs';
import {createConventionalCloud,conventionalImpact} from './conventional-cloud.mjs';

// Each family has a distinct silhouette and time curve. Geometry and GPU
// programs are shared; a spell owns only its instance matrices/uniforms.
// The essential signature is never dependent on a one-shot particle burst.
const TAU=Math.PI*2,sat=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
const fract=x=>x-Math.floor(x);
const seeded=(i,k)=>fract(Math.sin((i+1)*127.1+k*73.9)*43758.5453);
const modes={blast:0,fire:1,ice:2,storm:3,arcane:4,toxic:5,holy:6,void:7,dust:8,distortion:9,blackhole:10,shockwave:11,nuclear:12};
const names={blast:'Boule de feu basse et poussière rouge',fire:'Jets de flammes incandescents',ice:'Cristaux de givre ascendants',storm:'Éclairs radiaux',arcane:'Spirales et glyphes arcaniques',toxic:'Poches de gaz toxique',holy:'Piliers de lumière sacrée',void:'Spirale du néant',dust:'Rouleaux de poussière',distortion:'Ondes de réfraction',blackhole:'Disque d’accrétion',shockwave:'Anneaux de pression',nuclear:'Champignon nucléaire cinématique'};
const vertex=`
 varying vec2 vUv;varying vec3 vNormal;varying vec3 vLocal;varying vec3 vEye;
 varying vec3 vCloudRay;varying vec3 vCloudEye;varying vec3 vCloudSeed;
 uniform float elapsed;uniform float mode;uniform float ringPass;uniform float gasVolume;
 vec3 cloudLocal(mat3 b,vec3 v){vec3 a=cross(b[1],b[2]),c=cross(b[2],b[0]),d=cross(b[0],b[1]);return vec3(dot(a,v),dot(c,v),dot(d,v))/max(1e-12,abs(dot(b[0],a)));}
 void main(){
  vUv=uv;vec3 p=position;vLocal=p;
  if(ringPass<.5&&gasVolume<.5&&(mode<1.5||mode==8.)){
   float wobble=sin(p.x*11.+p.y*9.+elapsed*8.)*cos(p.z*8.-p.y*7.-elapsed*5.);
   p*=1.+wobble*.085;
  }
  vec4 q=vec4(p,1.);vec3 n=normal;
  #ifdef USE_INSTANCING
   q=instanceMatrix*q;mat3 basis=mat3(instanceMatrix);n/=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));n=basis*n;
  #endif
  vec4 mv=modelViewMatrix*q;vEye=normalize(-mv.xyz);vNormal=normalize(normalMatrix*n);
  vCloudRay=vec3(0.,0.,-1.);vCloudEye=vec3(1e5);vCloudSeed=vec3(0.);
  if(ringPass<.5&&gasVolume>.5){
   mat3 worldBasis=mat3(modelViewMatrix);
   #ifdef USE_INSTANCING
    worldBasis=worldBasis*mat3(instanceMatrix);vCloudSeed=instanceMatrix[3].xyz*.037;
   #endif
   vCloudRay=normalize(cloudLocal(worldBasis,isOrthographic?vec3(0.,0.,-1.):mv.xyz));
   if(!isOrthographic)vCloudEye=p+cloudLocal(worldBasis,-mv.xyz);
  }
  gl_Position=projectionMatrix*mv;
 }`;
const fragment=`
 varying vec2 vUv;varying vec3 vNormal;varying vec3 vLocal;varying vec3 vEye;
 varying vec3 vCloudRay;varying vec3 vCloudEye;varying vec3 vCloudSeed;
 uniform vec3 hotColor;uniform vec3 highlightColor;
 uniform float elapsed;uniform float mode;uniform float ringPass;uniform float fade;uniform float detail;uniform float gasVolume;
 uniform vec4 blastStyle;
 float band(float r,float at,float w){return 1.-smoothstep(w,w*2.,abs(r-at));}
 float rnd(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(rnd(i),rnd(i+vec3(1,0,0)),f.x),mix(rnd(i+vec3(0,1,0)),rnd(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(rnd(i+vec3(0,0,1)),rnd(i+vec3(1,0,1)),f.x),mix(rnd(i+vec3(0,1,1)),rnd(i+vec3(1,1,1)),f.x),f.y),f.z);}
 void main(){
  vec3 c=hotColor;float a=0.;
  if(ringPass>.5){
   vec2 p=vUv*2.-1.;float r=length(p),angle=atan(p.y,p.x);
   float rim=band(r,.77,.017)+band(r,.63,.009)*.48;
   if(mode==12.){
    // Preserve the dedicated nuclear ground pass exactly.
    float edge=.83+.016*sin(angle*17.+elapsed*5.);rim=band(r,edge,.035)*.52+band(r,edge-.09,.06)*.15;
    c=vec3(.62,.42,.25);a=(rim+exp(-abs(r-.76)*20.)*.06)*fade;
   }else if(mode==0.){
    // Uneven red earthen wake, never a solid luminous disc.
    float n=noise(vec3(p*8.2,blastStyle.x+elapsed*.6));
    float edge=.81+(n-.5)*.11+.018*sin(angle*11.+blastStyle.x);
    float front=exp(-pow((r-edge)/.013,2.));
    float wake=exp(-pow((r-edge+.047)/.052,2.));
    c=mix(vec3(.23,.044,.020),vec3(.62,.19,.075),n)*blastStyle.z;
    c=mix(c,vec3(.78,.68,.52),front*.72*(1.-smoothstep(.18,.62,elapsed)));
    a=(front*.79+wake*.29)*(.44+.56*n)*fade*(1.-smoothstep(.92,1.,r));
   }else if(mode==10.){
    // A turbulent, differentially rotating accretion disc, not a rune.
    float inner=smoothstep(.22,.31,r),outer=1.-smoothstep(.72,.98,r);
    float shear=noise(vec3(cos(angle)*3.,sin(angle)*3.,r*21.-elapsed*1.7/max(.18,r)));
    float bands=.35+.65*pow(.5+.5*sin(r*46.+shear*7.),2.);
    float beaming=.65+.35*cos(angle-.8);
    c=mix(hotColor*.28,highlightColor,pow(max(0.,1.-r),3.))*beaming;
    a=inner*outer*bands*(.45+.55*shear)*fade*.8;
   }else if(mode==4.||mode==6.||mode==7.){
    float glyph=pow(max(0.,cos(angle*12.+elapsed*1.4)),18.)*smoothstep(.66,.69,r)*(1.-smoothstep(.73,.76,r));
    float arc=band(r,.77,.007)*(.45+.55*pow(.5+.5*sin(angle*5.+elapsed*2.),3.));
    rim=arc+band(r,.63,.005)*.3+glyph*.7;
    c=mix(hotColor,highlightColor,clamp(rim*.6,0.,.75));
    a=(rim*.65+exp(-abs(r-.76)*26.)*.07)*fade;
   }else{
    // A thin uneven density front. No painted white concentric circles.
    float irregular=noise(vec3(p*5.8,elapsed*.85));
    float edge=.82+(irregular-.5)*.064;
    float front=exp(-pow((r-edge)/.037,2.));
    float wake=exp(-pow((r-edge+.065)/.09,2.))*.32;
    c=mix(hotColor,highlightColor,.12+.32*irregular);
    a=(front+wake)*(.18+.58*irregular)*fade*(mode==9.?.20:.48)*(1.-smoothstep(.91,1.,r));
   }
  }else{
   float facing=abs(dot(normalize(vNormal),normalize(vEye))),rim=pow(1.-facing,2.);
   float h=clamp(vUv.y,0.,1.);vec3 p=vLocal*5.+vec3(elapsed*.6,-elapsed*3.,elapsed*.9);
   if(gasVolume>.5){
    // Bounded density integration through each lobe, not a tinted polygon
    // shell. Hot turbulent gas cools as the cloud expands. Dust/poison are
    // non-emissive scattering media; two to four local samples only.
    bool inside=dot(vCloudEye,vCloudEye)<.998;
    if((!gl_FrontFacing&&!inside)||(gl_FrontFacing&&inside))discard;
    vec3 surface=normalize(vLocal),ray=normalize(vCloudRay);
    vec3 start=inside?vCloudEye:surface;
    float depth=inside?length(surface-start):max(0.,-2.*dot(surface,ray));
    float steps=detail>3.5?4.:detail>2.5?3.:2.;
    float mass=0.,light=0.;vec3 scatter=vec3(0.);
    for(int i=0;i<4;i++){
     if(float(i)>=steps)break;
     vec3 q=start+ray*depth*(float(i)+.5)/steps;
     vec3 drift=q*(mode==0.?4.4*blastStyle.w:3.5)+vCloudSeed+vec3(elapsed*.24,-elapsed*(mode<1.5?1.8:.37),elapsed*.16);
     if(mode==0.)drift+=vec3(blastStyle.x,blastStyle.x*.37,blastStyle.x*.73);
     float n=noise(drift);
     if(detail>2.5)n=.70*n+.30*noise(drift*2.45+5.);
     float edge=clamp((1.-length(q))*2.5,0.,1.);
     float d=edge*smoothstep(.16,.76,n+.16);
     float lighting=clamp(.24+.54*n+.23*q.y,0.,1.);
     vec3 shade=hotColor*(.23+.62*lighting);
     if(mode<1.5){
      float hot=smoothstep(.23,.82,n+.25*(1.-q.y)-elapsed*(mode==0.?.69/blastStyle.y:.29));
      vec3 cold=mode==0.?mix(vec3(.095,.023,.011),vec3(.24,.075,.028),n):mix(vec3(.035,.023,.018),hotColor*.22,.28);
      shade=mix(cold,hotColor,hot);
      shade=mix(shade,highlightColor,pow(hot,4.)*.83);
     }
     scatter+=d*shade;mass+=d;light+=d*lighting;
    }
    float optical=mass/steps*depth;
    c=scatter/max(.001,mass);
    a=(1.-exp(-optical*(mode<1.5?3.0:3.4)))*fade*.88;
   }else if(mode==11.||mode==9.){
    float fringe=pow(1.-facing,3.),wave=pow(max(0.,sin(h*15.-elapsed*10.)),6.);
    c=mix(hotColor,highlightColor,fringe*.7);a=fade*(.04+fringe*.50+wave*.15)*smoothstep(0.,.12,h);
   }else if(mode<1.5||mode==8.){
    float n=noise(p);if(detail>2.5)n=.67*n+.33*noise(p*2.7+6.);
    float soft=smoothstep(.04,.65,facing+(n-.5)*.24);
    if(mode<1.5){float heat=smoothstep(.22,.85,n+.23*(1.-h));c=mix(hotColor*.24,hotColor,heat);c=mix(c,highlightColor,pow(heat,3.)*.8);a=soft*(.42+.5*heat)*fade;}
    else{c=hotColor*(.5+.45*n);a=soft*(.3+.55*n)*fade;}
   }else if(mode==2.){
    float facet=.30+.70*abs(dot(normalize(vNormal),normalize(vec3(.4,.8,.5))));
    float frost=noise(vLocal*10.+vec3(elapsed*.2));
    float glint=pow(abs(dot(normalize(vNormal),normalize(vEye+vec3(.18,.48,.1)))),20.);
    c=mix(hotColor*facet*(.55+.45*frost),highlightColor,clamp(rim*.38+glint*.65,0.,1.));
    a=(.50+.32*rim+.18*glint)*fade;
   }else if(mode==6.||mode==3.){
    float flow=pow(max(0.,sin(vUv.x*29.+h*11.-elapsed*6.+noise(p)*3.)),5.);
    float taper=smoothstep(0.,.045,h)*(1.-smoothstep(.42,1.,h));
    c=mix(hotColor,highlightColor,.35+flow*.48);
    a=(.045+.15*facing+flow*.45)*taper*fade;
   }else{
    float streak=pow(max(0.,cos(vUv.x*31.+h*21.-elapsed*(mode==7.?-8.:6.)+noise(p)*4.)),10.);
    c=mix(hotColor,highlightColor,clamp(rim*.35+streak*.60,0.,1.));a=(.035+.22*rim+streak*.55)*fade;
   }
  }
  gl_FragColor=vec4(c,clamp(a,0.,1.));
  #include <colorspace_fragment>
 }`;

export function createSpellBodies(){
 const assets=new Map(),dummy=new T.Object3D(),blackHoles=createBlackHoleBodies();
 function geo(type,quality){
  const key=type+':'+quality;if(assets.has(key))return assets.get(key);
  const n=vfxProfile(quality).segments;
  let g;
  if(type==='crystal'){
   g=new T.CylinderGeometry(0,.27,1,5,1,false);g.translate(0,.5,0);
  }else if(type==='shaft'){
   g=new T.CylinderGeometry(.025,.55,1,Math.max(6,Math.floor(n/3)),1,true);g.translate(0,.5,0);
  }else if(type==='blade'){
   g=new T.OctahedronGeometry(1,0);g.scale(.23,1,.23);
  }else if(type==='cloud'){
   g=new T.SphereGeometry(1,Math.max(16,Math.floor(n/2)),Math.max(10,Math.floor(n/3)));
  }else if(type==='ring'){
   g=new T.PlaneGeometry(2,2);g.rotateX(-Math.PI/2);
  }else if(type==='screen')g=new T.PlaneGeometry(2,2);
  else if(type==='cube')g=new T.BoxGeometry(1,1,1);
  else if(type==='dome')g=new T.SphereGeometry(1,n,Math.max(6,n/4),0,TAU,0,Math.PI/2);
  else g=new T.SphereGeometry(1,Math.max(8,Math.floor(n/2)),Math.max(5,Math.floor(n/4)));
  assets.set(key,g);return g;
 }
 function create(kind,quality,shape='sphere',color='#ffb05b',continuous=false){
  kind=Object.hasOwn(modes,kind)?kind:'blast';if(kind==='blackhole')return blackHoles.create(quality,color,continuous);const mode=modes[kind],profile=vfxProfile(quality),group=new T.Group();
  group.name='Corps 3D procédural';group.userData.spellSignature=kind;
  const isGas=['blast','fire','dust','toxic'].includes(kind),isRay=kind==='holy';
  const count=kind==='toxic'?[6,10,14,18,24][profile.layers-1]:isGas?[2,3,5,7,9][profile.layers-1]:['distortion','shockwave'].includes(kind)?1:[2,4,7,10,14][profile.layers-1];
  const type=kind==='toxic'||isGas&&shape!=='cube'?'cloud':kind==='ice'?'crystal':['distortion','shockwave'].includes(kind)?'dome':isRay?'shaft':isGas?'cube':'blade';
  const gasVolume=type==='cloud'?1:0;
  function material(ringPass){return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{elapsed:{value:0},mode:{value:mode},ringPass:{value:ringPass},gasVolume:{value:gasVolume},blastStyle:{value:new T.Vector4(1,1,1,1)},fade:{value:0},detail:{value:profile.layers},hotColor:{value:new T.Color(color)},highlightColor:{value:new T.Color(kind==='ice'||kind==='storm'?'#e8faff':kind==='holy'?'#fff5cd':kind==='fire'||kind==='blast'||kind==='nuclear'?'#fff1a0':'#e0cfff')}},side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false,blending:isGas&&!ringPass||ringPass&&['blast','fire','dust'].includes(kind)?T.NormalBlending:T.AdditiveBlending});}
  const ground=new T.Mesh(geo('ring',quality),material(1));ground.name='Front de pression 3D';ground.position.y=.045;ground.frustumCulled=false;ground.castShadow=false;
  if(conventionalImpact(kind,shape,continuous)){
   const cloud=createConventionalCloud(geo('screen','minimal'),quality,kind,color);ground.material.uniforms.mode.value=0;group.add(cloud.mesh,ground);let variation=blastVariation(kind+'-preview');
   function setSeed(id){variation=blastVariation(id);cloud.setSeed(id);ground.material.uniforms.blastStyle.value.set(variation.noise,variation.heat,variation.dust,variation.turbulence);}
   setSeed(kind+'-preview');
   return {group,conventional:true,setSeed,update(age,radius,close=false){cloud.update(age,radius,close);const front=blastFront(age,variation);ground.visible=front.opacity>.004;ground.scale.set(radius*front.width,1,radius*front.width);ground.rotation.y=front.rotation;ground.material.uniforms.fade.value=front.opacity;ground.material.uniforms.elapsed.value=age;},dispose(){cloud.dispose();ground.material.dispose();}};
  }
  if(kind==='nuclear'){
   const cloud=createNuclearCloud(geo('screen','minimal'),quality,shape,color,continuous);group.add(cloud.mesh,ground);
   return {group,update(age,radius,close=false){cloud.update(age,radius,close);const ringFade=continuous?.43:smooth(0,.025,age)*(1-smooth(.38,.85,age)),width=radius*(.08+2.7*smooth(0,.85,age));ground.visible=ringFade>.004;ground.scale.set(width,1,width);ground.rotation.y=age*.4;ground.material.uniforms.fade.value=ringFade;ground.material.uniforms.elapsed.value=age;},dispose(){cloud.dispose();ground.material.dispose();}};
  }
  const main=new T.InstancedMesh(geo(type,quality),material(0),count);
  main.name='Noyau turbulent 3D';main.userData.signature=names[kind];main.frustumCulled=false;main.instanceMatrix.setUsage(T.DynamicDrawUsage);main.castShadow=false;main.receiveShadow=false;

  const second=profile.layers>=3&&['holy','arcane','void'].includes(kind)?new T.Mesh(geo('ring',quality),material(1)):null;
  if(second){second.name='Anneau secondaire animé';second.frustumCulled=false;group.add(second);}
  group.add(main,ground);
  // A black hole remains recognisable even without the costly optical pass.
  const hole=kind==='blackhole'||kind==='void'?new T.Mesh(geo('sphere',quality),new T.MeshBasicMaterial({color:kind==='blackhole'?'#010104':'#0b0615',transparent:kind!=='blackhole',depthWrite:kind==='blackhole'})):null;
  if(hole){hole.name='Cœur du néant';group.add(hole);}
  let variation=blastVariation('blast-preview');
  function setSeed(id){if(kind!=='blast')return;variation=blastVariation(id);for(const mesh of [main,ground])mesh.material.uniforms.blastStyle.value.set(variation.noise,variation.heat,variation.dust,variation.turbulence);}
  if(kind==='blast')setSeed('blast-preview');
  const life={blast:1.55,fire:1.95,ice:2.55,storm:1.45,arcane:2.6,toxic:2.9,holy:2.35,void:2.5,dust:2.8,distortion:2.75,blackhole:2.95,shockwave:1.35}[kind];
  function update(age,radius,close=false){
   const t=continuous?.18:sat(age/life),intro=continuous?1:smooth(0,.12,age),expand=continuous?.85:1-Math.exp(-age*5),fade=continuous?.66:(.32+.68*intro)*(1-smooth(.62,1,t));
   group.visible=true;main.visible=fade>.004&&!['storm','distortion','shockwave','blackhole'].includes(kind);main.material.uniforms.fade.value=main.visible?fade:0;main.material.uniforms.elapsed.value=age;main.material.uniforms.detail.value=close?Math.min(2,profile.layers):profile.layers;
   // Position and shape are deterministic functions of the recipe age.
   // No loss of pillars/crystals/glyphs on late reception or a slow frame.
   for(let i=0;i<count;i++){
    const s=seeded(i,1+(kind==='blast'?variation.noise:0)),k=seeded(i,2+(kind==='blast'?variation.noise:0)),angle=TAU*(i/count)+s*.5+(kind==='blast'?variation.phase:0),spread=.55+.45*k;
    let x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=angle,rz=0;
    if(kind==='toxic'){
     // Fill the center as well as the outer lobes. Distribute volumes over
     // a low disc, not a hollow ring, while preserving the original color.
     const spreadRadius=.22+.94*expand,radial=i===0?0:Math.sqrt(i/(count-1))*spreadRadius,angle=i*2.399963+age*.16;
     x=Math.cos(angle)*radial;z=Math.sin(angle)*radial;y=.16+.18*k+.06*Math.sin(age*.7+i);
     sx=sz=(i===0?.73:.34+.20*s)*(.45+.55*expand);sy=(i===0?.40:.22+.12*k)*(.55+.45*expand);ry=angle;rx=.03;rz=.06*Math.sin(angle);
    }else if(kind==='holy'){
     const r=(i===0?0:.58+.20*s)*expand;x=Math.cos(angle)*r;z=Math.sin(angle)*r;
     y=.015;sy=(i===0?2.45:1.2+1.15*k)*(.35+.65*intro)*(1-.18*t);sx=sz=(i===0?.34:.105+.09*s)*(1+.18*Math.sin(age*7+i));
    }else if(kind==='ice'){
     const r=(i===0?0:.75*spread)*expand;x=Math.cos(angle)*r;z=Math.sin(angle)*r;sy=(.65+1.15*k)*smooth(0,.48,age)*(1-.15*t);sx=sz=.36+.23*s;rz=(i===0?0:.12+.40*s);rx=.14*Math.sin(angle);
    }else if(kind==='storm'){
     const a=angle+age*.25,r=.18+.88*expand*spread;x=Math.cos(a)*r;z=Math.sin(a)*r;y=.22+.55*k*expand;
     sy=(.35+.70*k)*(.65+.35*Math.abs(Math.sin(age*23+i)));sx=sz=.12+.06*s;ry=-a;rz=1.05;rx=.25*Math.sin(a);
    }else if(kind==='arcane'||kind==='void'||kind==='blackhole'){
     const inward=kind==='void'?1.15-.95*expand:kind==='blackhole'?.8+.1*Math.sin(age*3):.35+.63*expand;
     const a=angle+age*(kind==='void'?-5:kind==='blackhole'?4.2:3.1);x=Math.cos(a)*inward*spread;z=Math.sin(a)*inward*spread;y=kind==='blackhole'?.65+.10*Math.sin(i+age*4):.25+(.35+.75*k)*expand;sy=.22+.24*s;sx=.44+.28*k;sz=.45;ry=-a;rz=.75;
    }else if(kind==='blast'){
     // Broad ground-level lobes, not a rising pillar or mushroom cap.
     const radial=(i===0?0:(.24+.47*k))*expand*variation.spread;
     x=Math.cos(angle)*radial;z=Math.sin(angle)*radial;
     sx=(i===0?.12+.61*expand:(.25+.23*s)*(.48+.92*expand))*variation.stretch;
     sz=sx*(.82+.24*k);sy=sx*(.56+.19*k)*variation.rise;
     y=sy*(.83+.08*k)+.035*expand;rx=.10*Math.cos(angle);rz=.12*Math.sin(angle);
    }else if(kind==='distortion'||kind==='shockwave'){
     const wave=.18+2.25*smooth(0,life,age);sx=sz=wave;sy=wave*(kind==='shockwave'?.28:.65);y=.035;ry=0;
    }else{
     const r=(kind==='dust'?1.40:kind==='toxic'?1.0:.63)*spread*expand;x=Math.cos(angle)*r;z=Math.sin(angle)*r;y=kind==='dust'?.10+.18*k*expand:kind==='toxic'?.13+.20*k+.12*t:.14+(.42+.62*k)*expand+(kind==='fire'?.36*t:0);
     sx=sz=(.25+.24*s)*(.4+.9*expand);sy=sx*(kind==='fire'?2.15:kind==='blast'?1.12:kind==='dust'?.55:.75);rz=.2*Math.sin(angle+age);rx=.18*Math.cos(angle);
     if(i===0&&(kind==='blast'||kind==='fire')){x=z=0;sx=sz=.12+.60*expand;sy=sx*(kind==='fire'?1.65:1);y=sy*.82;}
    }
    // Preserve the selected silhouette without changing the gameplay volume.
    if(shape==='ring'||shape==='disc'){y*=.18;sy*=.26;if(shape==='ring'){x+=Math.cos(angle)*.55;z+=Math.sin(angle)*.55;}}
    else if(shape==='column'){x*=.45;z*=.45;sy*=1.6;y*=1.25;}
    else if(shape==='cone'){const taper=1-.55*sat(y);x*=taper;z*=taper;sy*=1.2;}
    else if(shape==='cube'){x=Math.sign(x)*Math.max(Math.abs(x),.22);z=Math.sign(z)*Math.max(Math.abs(z),.22);}
    dummy.position.set(x*radius,y*radius,z*radius);dummy.rotation.set(rx,ry,rz);dummy.scale.set(Math.max(.001,sx*radius),Math.max(.001,sy*radius),Math.max(.001,sz*radius));dummy.updateMatrix();main.setMatrixAt(i,dummy.matrix);
   }
   main.count=count;main.instanceMatrix.clearUpdateRanges();main.instanceMatrix.addUpdateRange(0,count*16);main.instanceMatrix.needsUpdate=true;
   const sacred=['holy','arcane','void'].includes(kind),ringFade=['dust','toxic','storm','fire'].includes(kind)?0:kind==='blackhole'?fade:continuous?fade*.65:sacred?fade*(.6+.4*intro):(.45+.55*smooth(0,.04,age))*(1-smooth(.21,kind==='shockwave'?1.35:.8,age));
   const width=radius*(kind==='blackhole'?1.22:kind==='void'?1.4-1.1*expand:.18+(kind==='shockwave'?2.5:1.35)*expand);
   const blast=kind==='blast'&&!continuous?blastFront(age,variation):null;
   const frontWidth=blast?radius*blast.width:width,frontFade=blast?blast.opacity:ringFade;
   ground.visible=frontFade>.004;ground.scale.set(frontWidth,1,frontWidth);ground.position.y=kind==='blackhole'?radius*.64:.045;ground.rotation.y=blast?blast.rotation:age*(kind==='void'?-1.4:.4);ground.material.uniforms.fade.value=frontFade;ground.material.uniforms.elapsed.value=age;
   if(second){second.visible=fade>.01;second.scale.set(width*.72,1,width*.72);second.rotation.set(kind==='arcane'?Math.PI/2:0,-age*.8,kind==='blackhole'?.24:0);second.position.y=radius*(kind==='blackhole'?.65:kind==='arcane'?.65:.12);second.material.uniforms.fade.value=fade*.6;second.material.uniforms.elapsed.value=age;}
   if(hole){hole.visible=fade>.01;hole.material.opacity=kind==='blackhole'?1:fade;hole.position.y=radius*.64;hole.scale.setScalar(radius*(kind==='blackhole'?.31*(.5+.5*intro)*(1-smooth(.85,1,t)):.30*(1-.65*expand)));}
  }
  return {group,update,setSeed,dispose(){main.dispose();main.material.dispose();ground.material.dispose();second?.material.dispose();hole?.material.dispose();}};
 }
 return {create,dispose(){blackHoles.dispose();for(const g of assets.values())g.dispose();assets.clear();}};
}
