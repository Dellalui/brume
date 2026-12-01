import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';

// Each family has a distinct silhouette and time curve. Geometry and GPU
// programs are shared; a spell owns only its instance matrices/uniforms.
// The essential signature is never dependent on a one-shot particle burst.
const TAU=Math.PI*2,sat=x=>Math.max(0,Math.min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=sat((x-a)/(b-a));return t*t*(3-2*t);};
const fract=x=>x-Math.floor(x);
const seeded=(i,k)=>fract(Math.sin((i+1)*127.1+k*73.9)*43758.5453);
const modes={blast:0,fire:1,ice:2,storm:3,arcane:4,toxic:5,holy:6,void:7,dust:8,distortion:9,blackhole:10,shockwave:11,nuclear:12};
const names={blast:'Couronne de flammes et de débris',fire:'Jets de flammes incandescents',ice:'Cristaux de givre ascendants',storm:'Éclairs radiaux',arcane:'Spirales et glyphes arcaniques',toxic:'Poches de gaz toxique',holy:'Piliers de lumière sacrée',void:'Spirale du néant',dust:'Rouleaux de poussière',distortion:'Ondes de réfraction',blackhole:'Disque d’accrétion',shockwave:'Anneaux de pression',nuclear:'Champignon nucléaire cinématique'};
const vertex=`
 varying vec2 vUv;varying vec3 vNormal;varying vec3 vLocal;varying vec3 vEye;
 varying vec3 vCloudRay;varying vec3 vCloudEye;varying vec3 vCloudSeed;
 uniform float elapsed;uniform float mode;uniform float ringPass;
 vec3 cloudLocal(mat3 b,vec3 v){vec3 a=cross(b[1],b[2]),c=cross(b[2],b[0]),d=cross(b[0],b[1]);return vec3(dot(a,v),dot(c,v),dot(d,v))/max(1e-12,abs(dot(b[0],a)));}
 void main(){
  vUv=uv;vec3 p=position;vLocal=p;
  if(ringPass<.5&&(mode<1.5||mode==8.)){
   float wobble=sin(p.x*11.+p.y*9.+elapsed*8.)*cos(p.z*8.-p.y*7.-elapsed*5.);
   p*=1.+wobble*.085;
  }
  vec4 q=vec4(p,1.);vec3 n=normal;
  #ifdef USE_INSTANCING
   q=instanceMatrix*q;mat3 basis=mat3(instanceMatrix);n/=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));n=basis*n;
  #endif
  vec4 mv=modelViewMatrix*q;vEye=normalize(-mv.xyz);vNormal=normalize(normalMatrix*n);
  vCloudRay=vec3(0.,0.,-1.);vCloudEye=vec3(1e5);vCloudSeed=vec3(0.);
  if(ringPass<.5&&(mode==5.||mode==12.)){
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
 uniform float elapsed;uniform float mode;uniform float ringPass;uniform float fade;uniform float detail;uniform float cloudRole;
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
   if(mode==4.||mode==6.||mode==7.||mode==10.){
    float glyph=pow(max(0.,cos(angle*12.+elapsed*1.4)),14.)*smoothstep(.66,.69,r)*(1.-smoothstep(.73,.76,r));
    rim+=glyph*.8+band(r,.43+.025*sin(angle*6.-elapsed*4.),.01)*.6;
   }else if(mode==12.){float edge=.83+.016*sin(angle*17.+elapsed*5.);rim=band(r,edge,.035)*.52+band(r,edge-.09,.06)*.15;}
   else if(mode==11.||mode==9.){rim=band(r,.83,.021)+band(r,.67,.011)*.32;}
   else rim*=.55+.45*sin(angle*9.+elapsed*8.)*sin(angle*9.+elapsed*8.);
   c=mode==12.?vec3(.62,.42,.25):mix(hotColor,highlightColor,clamp(rim*.6,0.,.75));a=(rim+exp(-abs(r-.76)*20.)*(mode==12.?.06:.25))*fade;
  }else{
   float facing=abs(dot(normalize(vNormal),normalize(vEye))),rim=pow(1.-facing,2.);
   float h=clamp(vUv.y,0.,1.);vec3 p=vLocal*5.+vec3(elapsed*.6,-elapsed*3.,elapsed*.9);
   if(mode==12.||mode==5.){
    // Integrate density across the interior chord, rather than shade the
    // polygon shell. Two to four bounded samples; no screen-wide raymarch.
    bool inside=dot(vCloudEye,vCloudEye)<.998;
    if((!gl_FrontFacing&&!inside)||(gl_FrontFacing&&inside))discard;
    vec3 surface=normalize(vLocal),ray=normalize(vCloudRay);
    vec3 start=inside?vCloudEye:surface;
    float depth=inside?length(surface-start):max(0.,-2.*dot(surface,ray));
    float steps=detail>3.5?4.:detail>2.5?3.:2.;
    float mass=0.,light=0.,flicker=0.,embers=0.;
    for(int i=0;i<4;i++){
     if(float(i)>=steps)break;
     vec3 q=start+ray*depth*(float(i)+.5)/steps;
     vec3 drift=q*3.1+vCloudSeed+vec3(elapsed*.12,-elapsed*.36,elapsed*.09);
     float n=noise(drift);
     if(detail>3.5||(mode==12.&&detail>1.5))n=.67*n+.33*noise(drift*2.35+5.);
     float edge=mode==12.?clamp((1.-length(q)+(n-.5)*.24)*2.6,0.,1.):clamp((1.-length(q))*2.2,0.,1.);
     float d=edge*smoothstep(.04,.75,n+.24);
     mass+=d;light+=d*(.26+.54*n+.20*q.y);flicker+=d*n;
     // Embedded incandescent pockets, not a uniform orange tint.
     if(mode==12.&&cloudRole<.5)embers+=d*smoothstep(.40,.81,n+.16*(1.-length(q))-.12*q.y);
    }
    float optical=mass/steps*depth;
    float shade=light/max(.001,mass),n=flicker/max(.001,mass);
    if(mode==12.){
     float flash=1.-smoothstep(.025,.17,elapsed);
     float cooling=1.-smoothstep(.28,2.25,elapsed);
     float inner=embers/max(.001,mass),warmth=cooling*inner;
     vec3 ash=mix(vec3(.019,.017,.016),vec3(.19,.16,.13),clamp(shade,0.,1.));
     vec3 dust=mix(vec3(.047,.036,.027),vec3(.23,.18,.13),clamp(shade,0.,1.));
     vec3 smoke=mix(ash,dust,cloudRole);
     vec3 coal=mix(vec3(.44,.035,.004),vec3(1.,.34,.025),clamp(n*.8+warmth*.5,0.,1.));
     coal=mix(coal,highlightColor,flash*.62);
     float hot=(1.-cloudRole)*max(flash*.92,warmth*.93);
     c=mix(smoke,coal,hot);
     a=(1.-exp(-optical*(cloudRole>.5?3.7:4.9)))*fade;
    }else{
     c=mix(hotColor*.19,hotColor*.83,clamp(shade+.12,0.,1.));
     a=(1.-exp(-optical*3.8))*fade;
    }
   }else if(mode==11.||mode==9.){
    float fringe=pow(1.-facing,3.),wave=pow(max(0.,sin(h*15.-elapsed*10.)),6.);
    c=mix(hotColor,highlightColor,fringe*.7);a=fade*(.04+fringe*.50+wave*.15)*smoothstep(0.,.12,h);
   }else if(mode<1.5||mode==8.){
    float n=noise(p);if(detail>2.5)n=.67*n+.33*noise(p*2.7+6.);
    float soft=smoothstep(.04,.65,facing+(n-.5)*.24);
    if(mode<1.5){float heat=smoothstep(.22,.85,n+.23*(1.-h));c=mix(hotColor*.24,hotColor,heat);c=mix(c,highlightColor,pow(heat,3.)*.8);a=soft*(.42+.5*heat)*fade;}
    else{c=hotColor*(.5+.45*n);a=soft*(.3+.55*n)*fade;}
   }else if(mode==2.){
    float facet=.42+.58*abs(dot(normalize(vNormal),normalize(vec3(.4,.8,.5))));
    c=mix(hotColor*facet,highlightColor,rim*.7+.20*pow(abs(sin(h*18.)),12.));a=(.6+.35*rim)*fade;
   }else if(mode==6.||mode==3.){
    float flow=pow(max(0.,sin(vUv.x*37.+h*13.-elapsed*13.)),8.);
    float taper=smoothstep(0.,.1,h)*(1.-smoothstep(.65,1.,h));
    c=mix(hotColor,highlightColor,clamp(.24+flow*.7,0.,1.));a=(.22+.60*rim+flow*.45)*taper*fade;
   }else{
    float streak=pow(max(0.,cos(vUv.x*25.+h*18.-elapsed*9.)),7.);
    c=mix(hotColor,highlightColor,rim*.45+streak*.45);a=(.25+.5*rim+streak*.35)*fade;
   }
  }
  gl_FragColor=vec4(c,clamp(a,0.,1.));
  #include <colorspace_fragment>
 }`;

export function createSpellBodies(){
 const assets=new Map(),dummy=new T.Object3D();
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
  }else if(type==='cube')g=new T.BoxGeometry(1,1,1);
  else if(type==='dome')g=new T.SphereGeometry(1,n,Math.max(6,n/4),0,TAU,0,Math.PI/2);
  else g=new T.SphereGeometry(1,Math.max(8,Math.floor(n/2)),Math.max(5,Math.floor(n/4)));
  assets.set(key,g);return g;
 }
 function create(kind,quality,shape='sphere',color='#ffb05b',continuous=false){
  kind=Object.hasOwn(modes,kind)?kind:'blast';const mode=modes[kind],profile=vfxProfile(quality),group=new T.Group();
  group.name='Corps 3D procédural';group.userData.spellSignature=kind;
  const count=kind==='nuclear'?[10,16,24,32,40][profile.layers-1]:kind==='toxic'?[6,10,14,18,24][profile.layers-1]:['distortion','shockwave'].includes(kind)?1:[2,4,7,10,14][profile.layers-1],isGas=['blast','fire','dust','toxic','nuclear'].includes(kind),isRay=kind==='holy';
  const type=['nuclear','toxic'].includes(kind)?'cloud':kind==='ice'?'crystal':['distortion','shockwave'].includes(kind)?'dome':isRay?'shaft':isGas?(shape==='cube'?'cube':shape==='dome'?'dome':'sphere'):'blade';
  function material(ringPass,cloudRole=0){return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{elapsed:{value:0},mode:{value:mode},ringPass:{value:ringPass},cloudRole:{value:cloudRole},fade:{value:0},detail:{value:profile.layers},hotColor:{value:new T.Color(color)},highlightColor:{value:new T.Color(kind==='ice'||kind==='storm'?'#e8faff':kind==='holy'?'#fff5cd':kind==='fire'||kind==='blast'||kind==='nuclear'?'#fff1a0':'#e0cfff')}},side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false,blending:isGas&&!ringPass?T.NormalBlending:T.AdditiveBlending});}
  const main=new T.InstancedMesh(geo(type,quality),material(0),count);
  main.name='Noyau turbulent 3D';main.userData.signature=names[kind];main.frustumCulled=false;main.instanceMatrix.setUsage(T.DynamicDrawUsage);main.castShadow=false;main.receiveShadow=false;
  const ground=new T.Mesh(geo('ring',quality),material(1));ground.name='Front de pression 3D';ground.position.y=.045;ground.frustumCulled=false;ground.castShadow=false;
  const second=profile.layers>=3&&['holy','arcane','void','blackhole','shockwave','distortion'].includes(kind)?new T.Mesh(geo('ring',quality),material(1)):null;
  if(second){second.name='Anneau secondaire animé';second.frustumCulled=false;group.add(second);}
  group.add(main,ground);
  // Detached clusters of rounded lobes, never a flattened ring of dust.
  const puffCount=kind==='nuclear'?[8,12,16,20,24][profile.layers-1]:0;
  const dust=puffCount?new T.InstancedMesh(geo('cloud',quality),material(0,1),puffCount):null;
  if(dust){dust.name='Amas de fumée périphériques';dust.frustumCulled=false;dust.castShadow=false;dust.receiveShadow=false;dust.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(dust);}
  // A black hole remains recognisable even without the costly optical pass.
  const hole=kind==='blackhole'||kind==='void'?new T.Mesh(geo('sphere',quality),new T.MeshBasicMaterial({color:'#0b0615',transparent:true,depthWrite:false})):null;
  if(hole){hole.name='Cœur du néant';group.add(hole);}
  const life={blast:1.55,fire:1.95,ice:2.55,storm:1.45,arcane:2.6,toxic:2.9,holy:2.35,void:2.5,dust:2.8,distortion:2.75,blackhole:2.95,shockwave:1.35,nuclear:3}[kind];
  function update(age,radius,close=false){
   const t=continuous?.18:sat(age/life),intro=continuous?1:smooth(0,.12,age),expand=continuous?.85:1-Math.exp(-age*5),fade=continuous?.66:(kind==='nuclear'?1:(.32+.68*intro))*(1-smooth(.62,1,t));
   group.visible=true;main.visible=fade>.004;main.material.uniforms.fade.value=fade;main.material.uniforms.elapsed.value=age;main.material.uniforms.detail.value=close?Math.min(2,profile.layers):profile.layers;
   // Position and shape are deterministic functions of the recipe age.
   // No loss of pillars/crystals/glyphs on late reception or a slow frame.
   for(let i=0;i<count;i++){
    const s=seeded(i,1),k=seeded(i,2),angle=TAU*(i/count)+s*.5,spread=.55+.45*k;
    let x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=angle,rz=0;
    if(kind==='nuclear'){
     // A short incandescent ball becomes a connected stem and spreading cap.
     // All motion is a deterministic function of game-animation progress.
     const growth=smooth(0,.16,age),form=smooth(.09,.65,age),rise=smooth(.20,2.7,age);
     const ball=.09+.57*growth,capHeight=.44+2.30*form+.42*rise,capRadius=.27+1.12*smooth(.14,1.45,age);
     const stemCount=Math.max(3,Math.floor(count*.38));
     let bx=Math.cos(angle)*ball*.45*spread,by=ball*(.70+.50*k),bz=Math.sin(angle)*ball*.45*spread,bs=ball*(.37+.20*s);
     let px=0,py=0,pz=0,ps=.35,ph=.46;
     if(i===0){bx=bz=0;by=ball*.95;bs=ball*.88;py=capHeight+.12;ps=capRadius*.66;ph=.44+.16*rise;}
     else if(i<=stemCount){const f=i/(stemCount+1),curl=angle+age*.9;px=Math.cos(curl)*(.06+.12*f);pz=Math.sin(curl)*(.06+.12*f);py=.16+f*capHeight;ps=.20+.17*f+.07*Math.sin(age*3+i);ph=.34+.14*f;}
     else{const a=TAU*(i-stemCount-1)/Math.max(1,count-stemCount-1)+age*.32;px=Math.cos(a)*capRadius*(.65+.14*k);pz=Math.sin(a)*capRadius*(.65+.14*k);py=capHeight+.20*Math.sin(a*3+age*1.6)+.11*s;ps=.39+.23*s;ph=.38+.25*k;}
     x=mix(bx,px,form);y=mix(by,py,form);z=mix(bz,pz,form);sx=sz=mix(bs,ps,form);sy=mix(bs,ph,form);rx=.10*Math.sin(age+i);rz=.10*Math.cos(age+i);
    }else if(kind==='toxic'){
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
   if(dust){
    const dustFade=smooth(.08,.38,age)*(1-smooth(2.15,3,age))*.83;
    dust.visible=dustFade>.004;dust.material.uniforms.fade.value=dustFade;dust.material.uniforms.elapsed.value=age;dust.material.uniforms.detail.value=close?1:Math.min(3,profile.layers);
    if(dust.visible){
     const clusters=Math.max(3,Math.floor(puffCount/3)),spread=smooth(.08,1.65,age);
     for(let i=0;i<puffCount;i++){
      const g=i%clusters,k=seeded(g,17),s=seeded(i,23),u=seeded(i,31),a=g*2.399963+k*.63,local=(Math.floor(i/clusters)+1)*2.399963+s*.5;
      const radial=(.28+(1.15+.55*k)*spread)+.11*age,offset=(.08+.21*s)*spread,scale=(.15+.16*u)*(.4+.6*smooth(.08,1.2,age));
      const x=Math.cos(a)*radial+Math.cos(local)*offset,z=Math.sin(a)*radial+Math.sin(local)*offset,y=scale*(.86+.44*s)+.12*spread*u;
      dummy.position.set(x*radius,y*radius,z*radius);dummy.rotation.set(.16*Math.sin(local),a+age*.13,.14*Math.cos(local));dummy.scale.set(scale*radius*(.86+.25*s),scale*radius*(.85+.44*u),scale*radius*(.9+.20*k));dummy.updateMatrix();dust.setMatrixAt(i,dummy.matrix);
     }
     dust.count=puffCount;dust.instanceMatrix.clearUpdateRanges();dust.instanceMatrix.addUpdateRange(0,puffCount*16);dust.instanceMatrix.needsUpdate=true;
    }
   }
   const sacred=['holy','arcane','void','blackhole'].includes(kind),ringFade=['dust','toxic'].includes(kind)?0:continuous?fade*.65:sacred?fade*(.6+.4*intro):kind==='nuclear'?smooth(0,.025,age)*(1-smooth(.38,.85,age)):smooth(0,.04,age)*(1-smooth(.38,kind==='shockwave'?1.35:.95,age));
   const width=radius*(kind==='void'?1.4-1.1*expand:kind==='nuclear'?.08+2.7*smooth(0,.85,age):.2+(kind==='shockwave'?2.3:1.45)*expand);
   ground.visible=ringFade>.004;ground.scale.set(width,1,width);ground.rotation.y=age*(kind==='void'?-1.4:.4);ground.material.uniforms.fade.value=ringFade;ground.material.uniforms.elapsed.value=age;
   if(second){second.visible=fade>.01;second.scale.set(width*.72,1,width*.72);second.rotation.set(kind==='arcane'?Math.PI/2:0,-age*.8,kind==='blackhole'?.24:0);second.position.y=radius*(kind==='blackhole'?.65:kind==='arcane'?.65:.12);second.material.uniforms.fade.value=fade*.6;second.material.uniforms.elapsed.value=age;}
   if(hole){hole.visible=fade>.01;hole.material.opacity=fade;hole.position.y=radius*.64;hole.scale.setScalar(radius*(kind==='blackhole'?.35:.30*(1-.65*expand)));}
  }
  return {group,update,dispose(){main.dispose();main.material.dispose();if(dust){dust.dispose();dust.material.dispose();}ground.material.dispose();second?.material.dispose();hole?.material.dispose();}};
 }
 return {create,dispose(){for(const g of assets.values())g.dispose();assets.clear();}};
}
