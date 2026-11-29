import * as T from './vendor/three.module.min.js';
import * as W from './world.mjs';
import {normalizeWorldTime} from './world-clock.mjs';
export const MAX_MOONS=4;
export const DEFAULT_MOONS=[{name:'Sélène',color:'#dae8ff',size:1.25,phase:.86,orbitOffset:0,ring:false,ringWidth:.65,ringTilt:24,ringColor:'#c3ae91'}];
export const ENV_DEFAULTS={enabled:false,hour:14,day:1,clockRunning:false,clockRate:60,zenith:'#5286b5',horizon:'#d9e3e0',cloudColor:'#f1f1e9',clouds:.45,cloudHeight:42,cloudSize:1,cloudSoftness:.5,wind:.25,quality:'balanced',weather:'clear',intensity:.55,weatherFog:0,season:'summer',syncLight:true,cloudShadows:true,cloudShadowStrength:.42,stars:true,starDensity:.72,moons:DEFAULT_MOONS};
export function environmentSettings(map){return {...ENV_DEFAULTS,...map.environment,...normalizeWorldTime(map.environment),weatherFog:Math.max(0,Math.min(1,Number(map.environment?.weatherFog)||0)),moons:Array.isArray(map.environment?.moons)?map.environment.moons.slice(0,MAX_MOONS):DEFAULT_MOONS};}
export function environmentLight(e){const altitude=Math.sin((e.hour-6)/12*Math.PI),day=Math.max(0,altitude),dawn=Math.max(0,1-Math.abs(altitude)*5),wet=e.weather==='clear'?1:1-(e.weather==='rain'?.50:.32)*Math.max(0,Math.min(1,e.intensity??.55)),overcast=Math.max(0,Math.min(1,((e.clouds??.45)-.55)/.45)),haze=e.weatherFog||0;return{day,sun:Math.max(0,(altitude-.07)/.93)*wet*(1-overcast*.55)*(1-haze*.55),ambient:(.10+day*.45)*(1-(e.clouds??.45)*.15)*(1-overcast*.16),color:new T.Color(day<.30?'#ffb47a':'#fff2d8'),angle:(e.hour-6)/12*Math.PI,dawn};}
export function seasonColor(color,season){const c=new T.Color(color);if(season==='winter')c.lerp(new T.Color('#dce6e5'),.72);if(season==='autumn')c.lerp(new T.Color('#a7763d'),.35);if(season==='spring')c.lerp(new T.Color('#67944c'),.2);return c}
// Split the advected noise origin in CPU double precision. The lattice
// identity stays global; only small fractional coordinates reach filtering.
export const CLOUD_NOISE_SCALE=.008,CLOUD_LAYER_THICKNESS=32,CLOUD_MAX_DISTANCE=480;
export const MIN_CLOUD_ALTITUDE=20,MAX_CLOUD_ALTITUDE=1200;
// Weather profiles store the same relative height as before. V4 worlds
// place their atmospheric layer above the configured natural mountain cap.
// The inspector displays and edits the absolute altitude, not this offset.
// No camera-dependent altitude: clouds must never follow the player's climb.
export function cloudAltitudeOffset(map){
 if(!W.hasTallTerrain(map))return 0;
 const peak=Number(map.terrainGenerator.mountainHeight);
 return T.MathUtils.clamp(Number.isFinite(peak)?peak:256,24,256)+32;
}
export function cloudAltitude(map,e=environmentSettings(map)){
 const height=Number(e.cloudHeight);
 return T.MathUtils.clamp((Number.isFinite(height)?height:ENV_DEFAULTS.cloudHeight)+cloudAltitudeOffset(map),MIN_CLOUD_ALTITUDE,MAX_CLOUD_ALTITUDE);
}
export function cloudHeightSetting(map,altitude){
 const value=Number(altitude);
 return T.MathUtils.clamp(Number.isFinite(value)?value:cloudAltitude(map),MIN_CLOUD_ALTITUDE,MAX_CLOUD_ALTITUDE)-cloudAltitudeOffset(map);
}
export function cloudRayDistance(altitude){
 return Math.max(CLOUD_MAX_DISTANCE,altitude*5);
}
export function cloudProfile(e){
 const size=T.MathUtils.clamp(Number(e.cloudSize)||1,.5,3),softness=T.MathUtils.clamp(Number.isFinite(e.cloudSoftness)?e.cloudSoftness:.5,0,1);
 const wet=e.weather==='clear'?0:T.MathUtils.clamp(Number(e.intensity)||0,0,1);
 return {scale:CLOUD_NOISE_SCALE/size,softness,thickness:18+20*T.MathUtils.clamp(e.clouds??.45,0,1)+24*wet};
}
export function cloudSamplingOrigin(position,time,wind,scale=CLOUD_NOISE_SCALE){
 // Advect in world units so changing cloud size doesn't change wind speed.
 const q=[(position.x+time*wind*.24)*scale,position.y*scale,(position.z+time*wind*.11)*scale];
 const cell=q.map(Math.floor);return {cell,fraction:q.map((v,i)=>v-cell[i])};
}
export function createEnvironment(scene){
 const moonDirs=Array.from({length:MAX_MOONS},()=>new T.Vector3(0,-1,0)),moonColors=Array.from({length:MAX_MOONS},()=>new T.Color('#ffffff')),moonRingColors=Array.from({length:MAX_MOONS},()=>new T.Color('#ffffff')),moonParams=Array.from({length:MAX_MOONS},()=>new T.Vector4());
 const atmosphericFog=new T.FogExp2('#b5c4c5',0),fogTint=new T.Color(),stormTint=new T.Color('#687887');
 const uniforms={weatherFog:{value:0},fogTint:{value:fogTint},zenith:{value:new T.Color()},horizon:{value:new T.Color()},cloudColor:{value:new T.Color()},time:{value:0},coverage:{value:.4},cloudHeight:{value:42},cloudMaxDistance:{value:CLOUD_MAX_DISTANCE},cloudScale:{value:CLOUD_NOISE_SCALE},cloudThickness:{value:CLOUD_LAYER_THICKNESS},cloudSoftness:{value:.5},cloudOriginCell:{value:new T.Vector3()},cloudOriginFraction:{value:new T.Vector3()},steps:{value:12},day:{value:1},night:{value:0},sunDirection:{value:new T.Vector3()},wind:{value:.25},starDensity:{value:.7},starEnabled:{value:1},moonCount:{value:1},moonDirections:{value:moonDirs},moonColors:{value:moonColors},moonParams:{value:moonParams},moonRingColors:{value:moonRingColors}};
 const material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms,vertexShader:`varying vec3 vDirection;void main(){vDirection=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,fragmentShader:`precision highp float;
varying vec3 vDirection;
uniform vec3 zenith,horizon,cloudColor,sunDirection,fogTint;
uniform float weatherFog;
uniform vec3 moonDirections[4],moonColors[4],moonRingColors[4];
uniform vec4 moonParams[4];
uniform float time,coverage,cloudHeight,cloudMaxDistance,cloudScale,cloudThickness,cloudSoftness,day,night,wind,starDensity,starEnabled;
uniform int steps,moonCount;
uniform vec3 cloudOriginCell,cloudOriginFraction;
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1)),f.x),f.y),f.z);}
// Integer hashing avoids the loss of entropy of fract(sin(largeDot)*K).
// The existing celestial noise is left unchanged for stars and moons.
float cloudHash(ivec3 p){
 uint h=uint(p.x)*0x8da6b343u^uint(p.y)*0xd8163841u^uint(p.z)*0xcb1ab31fu^0x9e3779b9u;
 h=(h^(h>>16u))*0x7feb352du;h=(h^(h>>15u))*0x846ca68bu;
 return float((h^(h>>16u))&65535u)/65535.0;
}
float cloudNoise(vec3 local,int frequency,vec3 shift){
 vec3 q=local*float(frequency)+shift;
 ivec3 i=ivec3(cloudOriginCell)*frequency+ivec3(floor(q));
 vec3 f=fract(q);
 // Quintic interpolation has continuous second derivatives.
 f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(cloudHash(i),cloudHash(i+ivec3(1,0,0)),f.x),mix(cloudHash(i+ivec3(0,1,0)),cloudHash(i+ivec3(1,1,0)),f.x),f.y),mix(mix(cloudHash(i+ivec3(0,0,1)),cloudHash(i+ivec3(1,0,1)),f.x),mix(cloudHash(i+ivec3(0,1,1)),cloudHash(i+ivec3(1)),f.x),f.y),f.z);
}
// Horizontal weather banks use a separate, much coarser 2D field. This
// avoids a uniform, perforated slab and keeps clear regions vertically clear.
float cloudBank(vec2 local){
 vec2 q=local+vec2(31.4,17.8),f=fract(q);
 ivec2 i=ivec2(cloudOriginCell.xz)+ivec2(floor(q));
 f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(cloudHash(ivec3(i.x,0,i.y)),cloudHash(ivec3(i.x+1,0,i.y)),f.x),
            mix(cloudHash(ivec3(i.x,0,i.y+1)),cloudHash(ivec3(i.x+1,0,i.y+1)),f.x),f.y);
}
float cloudDensity(vec3 offset,float footprint){
 float y=(cameraPosition.y+offset.y-cloudHeight)/cloudThickness;
 vec3 q=cloudOriginFraction+offset*cloudScale;
 float effective=coverage*(1.-weatherFog*.58);
 float bankNoise=cloudBank(q.xz);
 float threshold=mix(.91,.15,effective);
 float softness=mix(.035,.13,cloudSoftness);
 float bank=smoothstep(threshold-softness,threshold+softness,bankNoise);
 if(bank<.004)return 0.;
 // Independent volumetric shape and fine erosion sculpt each large bank.
 float w1=1.-smoothstep(.30,1.1,footprint*2.);
 float w2=1.-smoothstep(.18,.8,footprint*4.);
 float shape=.5+.68*w1*(cloudNoise(q,2,vec3(17.,9.,23.))-.5);
 shape+=.32*w2*(cloudNoise(q,4,vec3(41.,29.,13.))-.5);
 float top=mix(.45,.85,bankNoise);
 float edge=smoothstep(0.,.16,y)*(1.-smoothstep(top,1.,y));
 float body=smoothstep(.32,.72,shape+.12*bank);
 // Filtering may remove detail, but never replaces separated banks by
 // an opaque average-density ceiling near the horizon.
 return bank*body*edge*(.72+.28*bankNoise);
}
void main(){
 vec3 d=normalize(vDirection);float up=clamp(d.y,0.,1.);
 float h=pow(up,.48);
 vec3 base=mix(horizon,zenith,h);
 vec3 nightSky=mix(vec3(.025,.045,.085),vec3(.003,.009,.029),pow(up,.65));
 vec3 col=mix(nightSky,base,day)*mix(.65,1.,day);
 float sunAltitude=sunDirection.y;
 float sunGate=smoothstep(.15,.30,sunAltitude);
 float sunDot=dot(d,sunDirection);
 float sunDisk=(1.-smoothstep(.001,.006,1.-sunDot))*sunGate;
 float sunHalo=pow(max(sunDot,0.),110.)*.20*sunGate;
 col+=vec3(1.,.82,.52)*(sunDisk*1.1+sunHalo);
 float starsGate=night*starEnabled*smoothstep(-.03,.19,d.y);
 if(starsGate>.001){
   vec3 cells=floor(d*365.);
   float seed=hash(cells);
   float bright=smoothstep(1.-starDensity*.022,1.,seed);
   vec3 point=fract(d*365.)-.5;
   float star=(1.-smoothstep(.015,.16,length(point)))*bright;
   float twinkle=.87+.13*sin(time*(.7+seed*1.5)+seed*76.);
   col+=vec3(.78,.86,1.)*star*twinkle*starsGate*1.5;
 }
 for(int i=0;i<4;i++){
  if(i>=moonCount)break;
  vec3 m=normalize(moonDirections[i]);
  float celestialGate=smoothstep(-.08,.09,m.y);
  if(celestialGate<.001)continue;
  float angularRadius=moonParams[i].x;
  float cosA=dot(d,m);
  float discAngle=acos(clamp(cosA,-1.,1.));
  float inDisc=1.-smoothstep(angularRadius*.91,angularRadius,discAngle);
  vec3 east=normalize(cross(vec3(0.,1.,.0001),m));
  vec3 north=normalize(cross(m,east));
  vec2 uv=vec2(dot(d,east),dot(d,north))/max(.0001,sin(angularRadius));
  float phase=moonParams[i].y;
  float terminator=uv.x+cos(phase*6.28318)*sqrt(max(.0,1.-uv.y*uv.y));
  float lit=smoothstep(-.06,.08,terminator)*(phase<.5?1.:1.);
  float crater=noise(uv.xyx*10.+vec3(float(i)*19.))*0.10;
  float rim=(1.-smoothstep(.5,1.,length(uv)))*.06;
  col=mix(col,moonColors[i]*(.10+.9*lit-crater+rim),inDisc*celestialGate);
  if(moonParams[i].z>.001){
   float roll=moonParams[i].w;
   vec2 spun=vec2(uv.x*cos(roll)-uv.y*sin(roll),uv.x*sin(roll)+uv.y*cos(roll));
   float ringDistance=length(vec2(spun.x,spun.y*2.6));
   float outer=1.3+moonParams[i].z;
   float ring=(smoothstep(1.08,1.18,ringDistance)-smoothstep(outer-.08,outer,ringDistance));
   ring*=.72+.28*sin(ringDistance*23.);
   float front=step(0.,spun.y);
   col=mix(col,moonRingColors[i],ring*celestialGate*(.37+.37*front)*(1.-inDisc*.65));
  }
 }
 // Derivatives are evaluated before divergent ray traversal.
 float angularFootprint=max(length(dFdx(d)),length(dFdy(d)));
 if(coverage>.01){
  // Slab intersection works below, within and above the cloud layer.
  float a=0.,b=cloudMaxDistance;
  if(abs(d.y)<.00001){
   if(cameraPosition.y<cloudHeight||cameraPosition.y>cloudHeight+cloudThickness)b=0.;
  }else{
   float t0=(cloudHeight-cameraPosition.y)/d.y,t1=(cloudHeight+cloudThickness-cameraPosition.y)/d.y;
   a=max(0.,min(t0,t1));b=min(cloudMaxDistance,max(t0,t1));
  }
  if(b>a){
   float span=b-a;
   // Extra steps only for long oblique rays, bounded by the quality preset.
   int samples=int(clamp(ceil(span*float(steps)/28.),float(steps),float(steps*2)));
   float stepSize=span/float(samples);
   // Stable interleaved gradient noise: decorrelate the sampling planes
   // without introducing a different random pattern on each frame.
   float jitter=.12+.76*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
   vec3 cloud=vec3(0.);float cloudOpacity=0.;
   for(int i=0;i<48;i++){
    if(i>=samples||cloudOpacity>.985)break;
    float t=a+(float(i)+jitter)*stepSize;
    vec3 offset=d*t;
    float footprint=max(stepSize,angularFootprint*t)*cloudScale;
    float den=cloudDensity(offset,footprint)*(1.-smoothstep(cloudMaxDistance*.625,cloudMaxDistance,t));
    float alpha=1.-exp(-den*stepSize*mix(.045,.095,coverage));
    float height01=clamp((cameraPosition.y+offset.y-cloudHeight)/cloudThickness,0.,1.);
    float lit=.57+.43*smoothstep(.12,.9,height01);
    cloud+=(1.-cloudOpacity)*alpha*cloudColor*lit*(.14+day*.86);
    cloudOpacity+=(1.-cloudOpacity)*alpha;
   }
   col=col*(1.-cloudOpacity)+cloud;
  }
 }
 // Match the distant terrain fog to the lower sky and obscure celestial
 // objects naturally in thick haze, without changing the custom sky colors.
 float hazeMix=weatherFog*mix(.98,.32,smoothstep(.0,.9,up));
 col=mix(col,fogTint,hazeMix);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`});
 const sky=new T.Mesh(new T.SphereGeometry(120,32,20),material);sky.frustumCulled=false;sky.renderOrder=-1000;sky.name='Ciel astral et nuages volumétriques';scene.add(sky);
 const count=900,geo=new T.BufferGeometry(),positions=new Float32Array(count*3),seeds=new Float32Array(count),floors=new Float32Array(count);let seed=991;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};for(let i=0;i<count;i++){positions[i*3]=(random()-.5)*36;positions[i*3+1]=random()*18;positions[i*3+2]=(random()-.5)*36;seeds[i]=random()}
 geo.setAttribute('position',new T.BufferAttribute(positions,3));geo.setAttribute('seed',new T.BufferAttribute(seeds,1));geo.setAttribute('floorHeight',new T.BufferAttribute(floors,1));
 const weatherUniforms={time:{value:0},snow:{value:0},strength:{value:.5},origin:{value:new T.Vector3()},wind:{value:.25}};
 const rainMat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:weatherUniforms,vertexShader:`attribute float seed,floorHeight;uniform float time,snow,strength,wind;uniform vec3 origin;varying float vVisible;void main(){vec3 p=position+origin;p.y=origin.y+18.-mod(position.y+time*mix(13.,1.2,snow),18.);p.x+=sin(time*.7+seed*20.)*snow*(.25+wind*.55)+wind*.4;vVisible=step(floorHeight+.08,p.y)*step(seed,strength);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(mix(110.,75.,snow)/max(1.,-mv.z),mix(2.,3.,snow),mix(10.,7.,snow));}`,fragmentShader:`uniform float snow,wind;varying float vVisible;void main(){vec2 p=gl_PointCoord-.5;p.x-=p.y*wind*.32*(1.-snow);float a=snow>.5?1.-smoothstep(.18,.48,length(p)):(1.-smoothstep(.03,.13,abs(p.x)))*(1.-smoothstep(.2,.5,abs(p.y)));gl_FragColor=vec4(mix(vec3(.62,.78,.9),vec3(.95,.98,1.),snow),a*vVisible*.6);}`});
 const weather=new T.Points(geo,rainMat);weather.frustumCulled=false;weather.name='Météo locale GPU';scene.add(weather);let weatherKey='';
 return{sky,weather,uniforms,update(map,camera,time,horizonDistance=0){
 const e=environmentSettings(map),l=environmentLight(e);
 sky.visible=e.enabled;sky.position.copy(camera.position);
 const wet=e.weather==='clear'?0:Math.max(0,Math.min(1,e.intensity)),overcast=Math.max(0,(e.clouds-.55)/.45),darkness=Math.min(.78,wet*.42+overcast*.26);
 uniforms.zenith.value.set(e.zenith).lerp(stormTint,darkness*.65);
 uniforms.horizon.value.set(e.horizon).lerp(stormTint,darkness*.48);
 uniforms.cloudColor.value.set(e.cloudColor).lerp(stormTint,darkness);
 const haze=e.enabled?e.weatherFog:0;
 fogTint.copy(uniforms.horizon.value).multiplyScalar(.18+.82*l.day);
 uniforms.weatherFog.value=haze;
 const aerialHaze=e.enabled&&horizonDistance>0?Math.min(.003,1.05/Math.max(320,horizonDistance)):0;
 atmosphericFog.color.copy(fogTint);atmosphericFog.density=Math.max(aerialHaze,haze*haze*.065);
 if(haze>0||aerialHaze>0)scene.fog=atmosphericFog;else if(scene.fog===atmosphericFog)scene.fog=null;
 uniforms.time.value=time;uniforms.coverage.value=e.quality==='off'?0:e.clouds;
 uniforms.steps.value=e.quality==='high'?24:e.quality==='low'?8:12;
 uniforms.cloudHeight.value=cloudAltitude(map,e);uniforms.cloudMaxDistance.value=cloudRayDistance(uniforms.cloudHeight.value);uniforms.wind.value=e.wind;uniforms.day.value=l.day;
 const profile=cloudProfile(e);uniforms.cloudScale.value=profile.scale;uniforms.cloudThickness.value=profile.thickness;uniforms.cloudSoftness.value=profile.softness;
 const cloudOrigin=cloudSamplingOrigin(camera.position,time,e.wind,profile.scale);
 uniforms.cloudOriginCell.value.fromArray(cloudOrigin.cell);uniforms.cloudOriginFraction.value.fromArray(cloudOrigin.fraction);
 uniforms.night.value=1-T.MathUtils.smoothstep(l.day,.02,.23);
 uniforms.starEnabled.value=e.stars===false?0:1;uniforms.starDensity.value=T.MathUtils.clamp(Number(e.starDensity)||0,.0,1.);
 const solarAngle=(e.hour-6)/12*Math.PI;
 uniforms.sunDirection.value.set(Math.cos(solarAngle),Math.sin(solarAngle),-.25).normalize();
 const moons=e.moons.slice(0,MAX_MOONS);uniforms.moonCount.value=moons.length;
 for(let i=0;i<MAX_MOONS;i++){
  const moon=moons[i];if(!moon){moonDirs[i].set(0,-1,0);moonParams[i].set(0,0,0,0);continue}
  const orbit=solarAngle+Math.PI+Number(moon.orbitOffset||0)*Math.PI/180;
  moonDirs[i].set(Math.cos(orbit),Math.sin(orbit),-.20-i*.055).normalize();
  moonColors[i].set(moon.color||'#dae8ff');moonRingColors[i].set(moon.ringColor||'#c3ae91');
  const size=T.MathUtils.clamp(Number(moon.size)||1,0.3,6),phase=T.MathUtils.clamp(Number(moon.phase??.86),0,1);
  moonParams[i].set(size*Math.PI/180,phase,moon.ring?T.MathUtils.clamp(Number(moon.ringWidth)||.65,.1,2):0,(Number(moon.ringTilt)||0)*Math.PI/180);
 }
 weather.visible=e.enabled&&e.weather!=='clear'&&e.intensity>0;
 if(weather.visible){geo.setDrawRange(0,map.renderSettings?.effects==='low'?300:map.renderSettings?.effects==='high'?900:600);let x=Math.floor(camera.position.x/8)*8,z=Math.floor(camera.position.z/8)*8,y=Math.floor(camera.position.y/4)*4-4;weatherUniforms.origin.value.set(x,y,z);weatherUniforms.time.value=time;weatherUniforms.snow.value=e.weather==='snow'?1:0;weatherUniforms.strength.value=e.intensity;weatherUniforms.wind.value=e.wind;let key=[map.id,x,y,z,map.blockRevision,map.buildRevision].join('|');if(key!==weatherKey){weatherKey=key;for(let i=0;i<count;i++){let px=x+positions[i*3],py=z+positions[i*3+2];floors[i]=W.activeCell(map,px,py)?W.terrainHeight(map,px,py):-100;}geo.attributes.floorHeight.needsUpdate=true;}}
 return e.enabled&&(e.clouds>0&&e.wind>0&&e.quality!=='off'||weather.visible||e.stars!==false&&uniforms.night.value>.02);
 },dispose(){if(scene.fog===atmosphericFog)scene.fog=null;scene.remove(sky,weather);sky.geometry.dispose();material.dispose();geo.dispose();rainMat.dispose()}};
}
