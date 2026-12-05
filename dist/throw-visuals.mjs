import * as T from './vendor/three.module.min.js';
import {createLightning,impactLightningPulse,lightningStrands} from './lightning.mjs';
import {billowFrame,billowParticle,fragmentLife,fragmentParticle,flashFrame,impactProxy} from './vfx-motion.mjs';
import {createNuclearFrontFactory} from './nuclear-front.mjs';
import {nuclearWaveSpec} from './impact-feedback.mjs';
import {debrisMotion} from './impact-terrain-style.mjs';
import {IMPACT_MS,flightTrail} from './throw-effects.mjs';
import {createOpticalEffects} from './optical-effects.mjs';
import {BLACK_HOLE,blackHoleFrame,blackHoleDiscQuaternion} from './black-hole.mjs';
import {createSpellBodies} from './spell-bodies.mjs';
import {blastVariation,blastFront} from './blast-variation.mjs';
import {vfxDimensions,vfxVisualRadius,impactVisualRadius} from './vfx-dimensions.mjs';

// Shared, procedural sprite textures: no downloads, no post-processing pass.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const hash=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)};
// The same deterministic lattice is sampled for all procedural sprites.
// Cache the exact double-precision hash values and reuse the noise field.
const GRID_MIN=-18,GRID_SIZE=55;let lattice=null,noiseField=null;
function latticeHash(x,y){if(!lattice){lattice=new Float64Array(GRID_SIZE*GRID_SIZE);for(let j=0;j<GRID_SIZE;j++)for(let i=0;i<GRID_SIZE;i++)lattice[j*GRID_SIZE+i]=hash(i+GRID_MIN,j+GRID_MIN)}return lattice[(y-GRID_MIN)*GRID_SIZE+x-GRID_MIN]}
function noise(x,y){const a=Math.floor(x),b=Math.floor(y),u=smooth(0,1,x-a),v=smooth(0,1,y-b);return (latticeHash(a,b)*(1-u)+latticeHash(a+1,b)*u)*(1-v)+(latticeHash(a,b+1)*(1-u)+latticeHash(a+1,b+1)*u)*v}
export function impactTexturePixels(kind){
 const n=128,data=new Uint8Array(n*n*4);
 if(kind!=='halo'&&!noiseField){noiseField=new Float64Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1;noiseField[y*n+x]=.55*noise(u*3.6+14,v*3.6+8)+.30*noise(u*8+4,v*8+19)+.15*noise(u*17,v*17)}}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1,r=Math.hypot(u,v),i=(y*n+x)*4;
  const f=kind==='halo'?0:noiseField[y*n+x];
  let red=255,green=255,blue=255,alpha=0;
  if(kind==='fire'){
   const heat=clamp(1-r*.8+(f-.5)*.68),edge=r+(f-.5)*.46;
   red=255;green=48+170*smooth(.15,.95,heat);blue=6+138*smooth(.68,1,heat);
   alpha=(1-smooth(.53,1,edge))*(.7+.3*f);
  }else if(kind==='smoke'){
   const edge=r+(f-.5)*.48,g=90+165*smooth(.12,.92,f);red=green=blue=g;
   alpha=(1-smooth(.24,1,edge))*(.38+.62*f);
  }else if(kind==='ring')alpha=smooth(.57,.79,r)*(1-smooth(.82,1,r))*(.62+.38*f);
  else alpha=Math.pow(Math.max(0,1-r),2.6);
  data[i]=red;data[i+1]=green;data[i+2]=blue;data[i+3]=Math.round(255*clamp(alpha));
 }
 return data;
}
function makeTexture(kind){const n=128,data=impactTexturePixels(kind);
 const t=new T.DataTexture(data,n,n);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;
}
const PROFILE={
 blast:{cloud:'#a54b30',smoke:1,fire:1,shards:'#80604a',flash:'#ffdf9a'},
 fire:{cloud:'#40312c',smoke:1.1,fire:1.4,shards:'#ff8c38',flash:'#fff0b2'},
 ice:{cloud:'#c5e8ff',smoke:.65,shards:'#9cddff',flash:'#c8f3ff'},
 storm:{cloud:'#a9afb9',smoke:.35,shards:'#e2efff',flash:'#e0f4ff'},
 arcane:{cloud:'#724398',smoke:0,shards:'#d88dff',flash:'#eed1ff'},
 toxic:{cloud:'#76913d',smoke:.65,shards:null,flash:'#dfff8d'},
 holy:{cloud:'#d0b481',smoke:0,shards:'#ffe5a1',flash:'#fff5d4'},
 void:{cloud:'#342449',smoke:.6,shards:'#a88cdb',flash:'#c6a4ff'},
 dust:{cloud:'#ad9273',smoke:1.2,shards:'#947b60',flash:'#ddc9a9'},
 distortion:{smoke:0,shards:null,flash:'#c7e4ef'},blackhole:{smoke:0,shards:null,flash:'#ffd9b5'},shockwave:{smoke:0,shards:null,flash:'#c7e4ef'}
};
// Upload only the live prefix of a retained instance buffer.
export function uploadLiveAttribute(attribute,count){
 if(!attribute||count<=0)return;
 attribute.clearUpdateRanges();attribute.addUpdateRange(0,count*attribute.itemSize);attribute.needsUpdate=true;
}
export function impactQuality(config,quality,count=1,coverage=0,honorOverride=true){
 if(quality==='minimal')return 'minimal';
 const wanted=honorOverride&&config.visualQuality==='high'&&quality!=='ultra'?'high':quality;
 if(count>8)return 'minimal';
 // A single continuous nuclear volume uses its own bounded near-camera
 // step budget. Do not remove its fine smoke octave just for filling the view.
 if(config.id==='nuclear'&&count<3&&coverage>=.45&&['balanced','high','ultra'].includes(wanted))return 'balanced';
 if(count>=3||coverage>=.65)return 'low';
 if((count===2||coverage>=.45)&&['high','ultra'].includes(wanted))return 'balanced';
 return ['low','balanced','high','ultra'].includes(wanted)?wanted:'balanced';
}
export const MAX_IMPACT_BURSTS=2;
const BUDGET={minimal:[2,1,3],low:[8,4,10],balanced:[14,7,20],high:[20,10,30],ultra:[28,14,42]};
function seeds(n,seed){let s=seed>>>0;const random=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};return Array.from({length:n},()=>({a:random()*Math.PI*2,r:.35+random()*.65,up:random(),size:.55+random()*.65,spin:random()*6.28,phase:random()}))}

// Analytic motion, fixed-size instance buffers and one-shot Quarks accents.
// The impact effects never change world state or add dynamic shadow maps.
export function createThrowVisuals(factory){
 const group=new T.Group(),entries=new Map(),plane=new T.PlaneGeometry(1,1),orbGeo=new T.SphereGeometry(1,12,8),beamGeo=new T.CylinderGeometry(1,1,1,8,1,true),shardGeo=new T.OctahedronGeometry(1,0),debrisGeo=new T.BoxGeometry(1,1,1),tex={};let bodies=null;const optical=createOpticalEffects(),nuclearFronts=createNuclearFrontFactory(optical),impactPool=[];const MAX_POOLED_IMPACTS=6;let impactBuilds=0,impactReuses=0,impactPoolEvictions=0;const proxyGeo=new T.IcosahedronGeometry(1,0),proxyMat=new T.MeshBasicMaterial({transparent:true,opacity:.35,depthWrite:false});let proxy=null,softProxy=null,fallbackBolts=null,flightCount=0,gravityProxy=null;
 const gravityCoreGeo=new T.SphereGeometry(BLACK_HOLE.core,16,12),gravityDiskGeo=new T.RingGeometry(.39,1,32);
 gravityDiskGeo.rotateX(-Math.PI/2);
 const gravityCoreMat=new T.MeshBasicMaterial({color:'#000000',toneMapped:false,depthTest:true,depthWrite:true,side:T.DoubleSide});
 const gravityDiskMat=new T.MeshBasicMaterial({color:'#ffbb73',transparent:true,opacity:.67,depthWrite:false,side:T.DoubleSide,toneMapped:false});
 const gravityDiskTransform=new T.Matrix4().makeRotationFromQuaternion(blackHoleDiscQuaternion()).scale(new T.Vector3(BLACK_HOLE.disc,BLACK_HOLE.disc,BLACK_HOLE.disc)),gravityDiskMatrix=new T.Matrix4();const fallbackChannels=new Map(),fallbackA=new T.Vector3(),fallbackB=new T.Vector3();const fallbackBoltMat=new T.MeshBasicMaterial({color:'#d6edff',transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending});
 function texture(kind){return tex[kind]??=makeTexture(kind)}
 // The nuclear overflow path remains unchanged. Ordinary effects have a
 // bounded soft, family-aware proxy rather than a colored geometric ball.
 const softProxyMaterial=new T.ShaderMaterial({
  uniforms:{cloud:{value:null},halo:{value:null}},
  vertexShader:`
   attribute vec2 effectData;varying vec2 vUv;varying vec2 vData;varying vec3 vTint;
   void main(){vUv=uv;vData=effectData;vTint=vec3(1.);
   #ifdef USE_INSTANCING_COLOR
    vTint=instanceColor;
   #endif
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}
  `,
  fragmentShader:`
   uniform sampler2D cloud;uniform sampler2D halo;varying vec2 vUv;varying vec2 vData;varying vec3 vTint;
   void main(){vec2 p=vUv*2.-1.;float r=length(p);float alpha;vec3 c=vTint;
    if(vData.x>1.5){float a=atan(p.y,p.x);float q=.78+.023*sin(a*13.)+.025*sin(a*7.+1.);alpha=exp(-pow((r-q)/.075,2.))*.65;}
    else if(vData.x>.5){vec4 sampleCloud=texture2D(cloud,vUv);alpha=sampleCloud.a;c*=.5+.5*sampleCloud.r;}
    else {alpha=texture2D(halo,vUv).a;c=mix(c,vec3(1.),pow(max(0.,1.-r),4.)*.65);}
    gl_FragColor=vec4(c,alpha*vData.y);
    #include <colorspace_fragment>
   }`,
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false
 });
 // Generate shared assets outside the first impact's frame where idle time is available.
 let warmRequest=typeof globalThis.requestIdleCallback==='function'?globalThis.requestIdleCallback(()=>{warmRequest=null;for(const kind of ['halo','ring','fire','smoke'])texture(kind);factory.warmBurstTextures?.();bodies??=createSpellBodies();}):null;
 // Baked facet colors make crystal and stone fragments visibly three-dimensional
 // even at night, without adding lights or material programs for each effect.
 const normals=shardGeo.attributes.normal,facet=new Float32Array(normals.count*3);
 for(let i=0;i<normals.count;i++){const shade=.42+.58*clamp(normals.getX(i)*.24+normals.getY(i)*.75+normals.getZ(i)*.45);facet.set([shade,shade,shade],i*3)}
 shardGeo.setAttribute('color',new T.BufferAttribute(facet,3));
 const dummy=new T.Object3D(),beamDirection=new T.Vector3(),beamUp=new T.Vector3(0,1,0),cameraLocal=new T.Vector3(),cameraWorld=new T.Vector3(),proxyColor=new T.Color(),cameraQ=new T.Quaternion(),frustum=new T.Frustum(),projection=new T.Matrix4(),bounds=new T.Sphere();
 group.name='Impacts cinematiques';
 function basic(color,map=null,add=false){return new T.MeshBasicMaterial({color,map,transparent:true,opacity:1,depthWrite:false,alphaTest:map?.001:0,side:T.DoubleSide,forceSinglePass:true,toneMapped:false,blending:add?T.AdditiveBlending:T.NormalBlending})}
 function sprite(color,map,add=false){return new T.Mesh(plane,basic(color,map,add))}
 function batch(n,geometry,material){const m=new T.InstancedMesh(geometry,material,n);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;m.count=0;return m}
 // Only reuse ordinary detached impact meshes. Optical effects and lightning
 // own additional live state and retain their original disposal path.
 function disposeEntry(e){e.fx?.dispose();e.bolt?.dispose();e.body?.dispose();e.nuclearFront?.dispose();e.lens?.dispose();e.pressure?.dispose();for(const m of e.materials)m.dispose();for(const b of [e.trail,e.smoke,e.fire,e.shards])b?.dispose();}
 function poolKey(p,quality){return JSON.stringify([p.config.id,quality,p.config.shape||'sphere',p.config.color,p.config.radius,p.config.visualScale,p.config.widthScale??1,p.config.heightScale??1,p.config.lift??0]);}
 function remove(id,e,retain=true){e.nuclearFront?.hide();e.pressure?.hide();group.remove(e.root);entries.delete(id);
  if(retain&&e.body&&!e.lens&&(!e.pressure||e.blast)&&!e.bolt&&e.poolKey){
   if(e.fx){e.root.remove(e.fx.group);e.fx.dispose();e.fx=null;}
   e.fxStarted=false;e.root.visible=false;impactPool.push(e);
   if(impactPool.length>MAX_POOLED_IMPACTS){disposeEntry(impactPool.shift());impactPoolEvictions++;}
  }else disposeEntry(e);
 }
 function build(p,quality){
  if(p.phase==='impact'){
   const key=poolKey(p,quality),i=impactPool.findIndex(e=>e.poolKey===key);
   if(i>=0){const e=impactPool.splice(i,1)[0];seedImpact(e,p);group.add(e.root);impactReuses++;return e;}
  }
  const root=new T.Group(),profile=PROFILE[p.config.id]||PROFILE.blast,materials=new Set();
  const e={root,profile,quality,materials,fx:null,fxStarted:false,smokeSeeds:[],fireSeeds:[],shardSeeds:[]};group.add(root);return e;
 }
 function attach(e,o){e.root.add(o);e.materials.add(o.material);return o}
 function prepareCharge(e,p,radius){
  if(!e.chargeRing){e.chargeRing=attach(e,sprite('#ffc66c',texture('ring'),true));e.chargeRing.name='Zone de charge';e.chargeRing.rotation.x=-Math.PI/2;e.chargeRing.position.y=.12;e.chargeCore=attach(e,sprite('#ffe1a0',texture('halo'),true));e.chargeCore.name='Charge lumineuse';}
  const t=clamp(p.age/p.config.duration),pulse=.5+.5*Math.sin(p.age*(5+8*t));e.chargeRing.scale.set(radius*2.35,radius*2.35,1);e.chargeRing.material.opacity=.35+.55*pulse;e.chargeCore.position.y=.25;billboard(e.chargeCore,Math.min(4,.65+radius*.12)*(.6+.4*pulse));e.chargeCore.material.opacity=.4+.45*t;
 }
 function debris(e,p,radius){
  if(!e.shards){const n=Math.min(p.config.debrisCount||1,{minimal:10,low:20,balanced:36,high:52,ultra:64}[e.quality]||36);e.shards=attach(e,batch(n,debrisGeo,basic(p.config.color)));e.shards.name='Débris de blocs';e.shardSeeds=seeds(n,[...p.id].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),11));}
  const motion=debrisMotion(p.config.debrisStyle);let count=0;for(const s of e.shardSeeds){const t=p.age-.32*s.r;if(t<0||t>1.45)continue;const spread=radius*motion.spread*(.12*s.r+(1-Math.exp(-t*3))*.82*s.r),h=Math.max(.02,Math.min(9,radius*.32+1.1)*motion.lift*(s.up*2*t-1.1*t*t)+.06),size=Math.min(.65,Math.max(.12,radius*.035))*s.size*(1-.45*t/1.45);dummy.position.set(Math.cos(s.a)*spread,h,Math.sin(s.a)*spread);dummy.rotation.set(s.spin+t*5,s.a+t*3,s.phase*6+t*4);dummy.scale.set(size,size*.85,size*1.1);dummy.updateMatrix();e.shards.setMatrixAt(count++,dummy.matrix);}
  e.shards.count=count;e.shards.visible=count>0;e.shards.material.opacity=1-smooth(1.05,1.65,p.age);uploadLiveAttribute(e.shards.instanceMatrix,count);
 }
 function prepareFlight(e,p){
  if(e.core)return;
  const color=p.config.flightColor||p.config.color,style=p.config.flightStyle||'orb';
  e.halo=attach(e,sprite(color,texture('halo'),true));e.halo.name='Projectile glow';
  e.core=attach(e,new T.Mesh(orbGeo,basic(color,null,true)));e.core.name='Projectile core';
  if(style!=='bare'&&(p.config.trailLength??5)>0){e.trail=attach(e,batch(style==='ribbon'?1:24,style==='ribbon'?beamGeo:orbGeo,basic(color,null,true)));e.trail.name='Projectile trail'}
 }
 function prepareImpact(e,p){
  if(e.body)return;
  // Real queue IDs separate a flying projectile from each recipe layer.
  // A direct caller reusing an ID keeps its root, but flight-only resources
  // are no longer needed at impact.
  for(const o of [e.halo,e.core,e.trail])if(o){e.root.remove(o);e.materials.delete(o.material);o.material.dispose();if(o.isInstancedMesh)o.dispose()}
  e.halo=e.core=e.trail=null;e.trailPoints=null;
  const profile=e.profile,quality=e.quality,[smokeCount,fireCount,shardCount]=BUDGET[quality]||BUDGET.balanced,add=o=>attach(e,o);
  bodies??=createSpellBodies();
  e.body=bodies.create(p.config.id,quality,p.config.shape,p.config.color);e.root.add(e.body.group);
  // The mushroom cloud owns its fire, smoke and pressure front. Never add
  // generic secondary bursts or rubble to this dedicated animation.
  if(p.config.id==='nuclear'){e.nuclearFront=nuclearFronts.create(quality);e.root.add(e.nuclearFront.group);e.poolKey=poolKey(p,quality);impactBuilds++;return;}
  e.flash=add(sprite(profile.flash,texture('halo'),true));
  // The connected volume owns both smoke and flame. Do not overlay legacy cards.
  e.smoke=!e.body.conventional&&profile.smoke?add(batch(smokeCount,plane,basic(profile.cloud,texture('smoke')))):null;e.fire=!e.body.conventional&&profile.fire?add(batch(fireCount,plane,basic('#ffffff',texture('fire')))):null;
  e.shards=profile.shards?add(batch(shardCount,shardGeo,basic(profile.shards,null,['arcane','holy','storm','void'].includes(p.config.id)))):null;if(e.shards)e.shards.material.vertexColors=true;
  e.flash.name='Impact flash';if(e.smoke)e.smoke.name='Residual smoke';if(e.shards)e.shards.name='3D fragments';if(e.fire)e.fire.name='Fireball';
  e.bolt=p.config.id==='storm'?createLightning({color:'#70bbff',size:impactVisualRadius(p.config)*1.6,height:Math.max(4,impactVisualRadius(p.config)*2.4),quality,mode:'impact',seed:[...p.id].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),11)}):null;if(e.bolt){e.root.add(e.bolt.group);e.bolt.group.visible=false}
  e.lens=(p.config.id==='blackhole'||quality!=='minimal'&&p.config.id==='distortion')?optical.create(p.config.id,p.config.color):null;
  if(p.config.id==='blackhole')e.lens?.setBody(e.body);
  e.pressure=quality!=='minimal'&&p.config.id==='shockwave'||(p.config.id==='blast'||e.body.conventional)&&['balanced','high','ultra'].includes(quality)?optical.createPressureFront():null;
  e.poolKey=poolKey(p,quality);impactBuilds++;seedImpact(e,p);
  for(const o of [e.flash,e.smoke,e.fire,e.shards])if(o)o.visible=false;
 }
 function seedImpact(e,p){
  if(p.config.id==='nuclear')return;
  e.blast=p.config.id==='blast'||e.body?.conventional?blastVariation(p.id):null;
  if(e.blast)e.body?.setSeed(p.id);
  const [smokeCount,fireCount,shardCount]=BUDGET[e.quality]||BUDGET.balanced,seed=[...p.id].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),17);
  e.smokeSeeds=e.smoke?seeds(smokeCount,seed):[];e.fireSeeds=e.fire?seeds(fireCount,seed+97):[];e.shardSeeds=e.shards?seeds(shardCount,seed+197):[];
  e.smokeOrder=e.smokeSeeds.map((_,i)=>({i}));e.fireOrder=e.fireSeeds.map((_,i)=>({i}));
 }
 function billboard(o,size){o.quaternion.copy(cameraQ);o.scale.set(size,size,1)}
 function billows(mesh,list,order,age,radius,style,kind,variation=null){
  if(!mesh)return;
  const f=billowFrame(kind,style,age);
  if(variation){f.spread*=variation.spread;f.rise*=variation.rise;f.flatten*=variation.stretch;f.opacity*=style==='smoke'?variation.dust:variation.heat;}
  mesh.visible=f.opacity>.005;if(!mesh.visible)return;mesh.material.opacity=f.opacity;
  for(let i=0;i<list.length;i++){
   const b=order[i];billowParticle(list[b.i],f,radius,b);b.depth=(b.x-cameraLocal.x)**2+(b.y-cameraLocal.y)**2+(b.z-cameraLocal.z)**2;
  }
  order.sort((a,b)=>b.depth-a.depth);mesh.count=order.length;
  for(let i=0;i<order.length;i++){const b=order[i];dummy.position.set(b.x,b.y,b.z);dummy.quaternion.copy(cameraQ);dummy.rotateZ(b.rotation);dummy.scale.set(b.size,b.height,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
  uploadLiveAttribute(mesh.instanceMatrix,mesh.count);
 }
 const fragmentPose={};
 function fragments(e,age,radius,kind){
  if(!e.shards)return;
  const life=fragmentLife(kind),t=clamp(age/life);e.shards.visible=age<life;if(!e.shards.visible)return;
  e.shards.material.opacity=1-smooth(.53,1,t);e.shards.count=e.shardSeeds.length;
  for(let i=0;i<e.shardSeeds.length;i++){
   const s=e.shardSeeds[i],p=fragmentParticle(s,kind,age,radius,fragmentPose);
   dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(s.spin+age*4,p.angle+age*3,s.phase*6+age*2);dummy.scale.set(p.size,p.height,p.size);dummy.updateMatrix();e.shards.setMatrixAt(i,dummy.matrix);
  }
  uploadLiveAttribute(e.shards.instanceMatrix,e.shards.count);
 }
 function update(list,time,camera,quality,adaptive=false){
  flightCount=0;if(!list.length&&!entries.size)return false;
  list=list.filter(p=>p.phase==='flight'||(p.config.strength??1)>0&&Number.isFinite(p.age)&&p.age<(p.config.duration??IMPACT_MS/1000));
  const active=new Set();camera.updateMatrixWorld();camera.getWorldQuaternion(cameraQ);camera.getWorldPosition(cameraWorld);frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const visible=[],distances=new Map();
  for(const p of list){const d=p.phase==='flight'?vfxDimensions(null):vfxDimensions(p.config);bounds.center.set(p.position.x,p.position.z+d.lift,p.position.y);bounds.radius=p.phase==='flight'?Math.max(6,(p.config.trailLength??5)+3):Math.max(vfxVisualRadius(p.config)*(p.config.id==='nuclear'?4.5:4)+2,p.config.id==='nuclear'?nuclearWaveSpec(p.config).radius+2:0);if(frustum.intersectsSphere(bounds)){visible.push(p);distances.set(p,Math.hypot(p.position.x-camera.position.x,p.position.z-camera.position.y,p.position.y-camera.position.z))}}
  flightCount=visible.filter(p=>p.phase==='flight').length;const priority=p=>p.phase==='flight'&&p.config.id==='rift-transfer'?4:p.phase==='impact'&&p.config.id==='nuclear'?3:p.phase==='impact'&&p.config.id==='storm'&&p.age<.65?2:p.phase==='charge'||p.phase==='impact'&&p.config.id==='blackhole'?1:0;visible.sort((a,b)=>priority(b)-priority(a)||((b.phase==='impact'&&b.config.id!=='nuclear'&&b.age<.12?1:0)-(a.phase==='impact'&&a.config.id!=='nuclear'&&a.age<.12?1:0))||distances.get(a)-distances.get(b));
  const detailLimit=quality==='minimal'?8:quality==='low'?16:quality==='high'?32:quality==='ultra'?40:24,fallback=visible.slice(detailLimit),legacyFallback=fallback.filter(p=>p.phase!=='impact'||p.config.id==='nuclear'),ordinaryFallback=fallback.filter(p=>p.phase==='impact'&&!['nuclear','blackhole'].includes(p.config.id)),gravityFallback=fallback.filter(p=>p.phase==='impact'&&p.config.id==='blackhole');
  if(legacyFallback.length){if(!proxy||proxy.instanceMatrix.count<legacyFallback.length){if(proxy){group.remove(proxy);proxy.dispose()}proxy=new T.InstancedMesh(proxyGeo,proxyMat,2**Math.ceil(Math.log2(legacyFallback.length)));proxy.name='Projectiles et impacts nucléaires simplifiés';proxy.instanceMatrix.setUsage(T.DynamicDrawUsage);proxy.frustumCulled=false}if(proxy.parent!==group)group.add(proxy);proxy.visible=true;proxy.count=legacyFallback.length;
   for(let i=0;i<legacyFallback.length;i++){const p=legacyFallback[i],progress=p.phase==='flight'?0:p.age/(p.config.duration||3),r=impactVisualRadius(p.config),fade=Math.max(.01,Math.sin(progress*Math.PI));const d=p.phase==='flight'?vfxDimensions(null):vfxDimensions(p.config),s=p.phase==='flight'?.13*(p.config.flightSize??1):r*fade*.65;dummy.position.set(p.position.x,p.position.z+d.lift+(p.phase==='flight'?0:r*.35*d.heightScale),p.position.y);dummy.rotation.set(0,0,0);dummy.scale.set(s*d.widthScale,s*d.heightScale,s*d.widthScale);dummy.updateMatrix();proxy.setMatrixAt(i,dummy.matrix);proxy.setColorAt(i,proxyColor.set(p.phase==='flight'?(p.config.flightColor||p.config.color):p.config.id==='blackhole'?'#151024':p.config.color))}uploadLiveAttribute(proxy.instanceMatrix,proxy.count);proxy.instanceColor.setUsage(T.DynamicDrawUsage);uploadLiveAttribute(proxy.instanceColor,proxy.count);
  }else if(proxy){group.remove(proxy);proxy.count=0;if(proxy.instanceMatrix.count>256){proxy.dispose();proxy=null}}
  if(ordinaryFallback.length){
   if(!softProxy||softProxy.instanceMatrix.count<ordinaryFallback.length){
    if(softProxy){group.remove(softProxy);softProxy.geometry.dispose();softProxy.dispose();}
    const capacity=2**Math.ceil(Math.log2(ordinaryFallback.length)),geometry=plane.clone();
    geometry.setAttribute('effectData',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2).setUsage(T.DynamicDrawUsage));
    softProxyMaterial.uniforms.cloud.value=texture('smoke');softProxyMaterial.uniforms.halo.value=texture('halo');
    softProxy=batch(capacity,geometry,softProxyMaterial);softProxy.name='Impacts simplifiés';
   }
   if(softProxy.parent!==group)group.add(softProxy);
   softProxy.count=ordinaryFallback.length;const data=softProxy.geometry.attributes.effectData;
   for(let i=0;i<ordinaryFallback.length;i++){
    const p=ordinaryFallback[i],d=vfxDimensions(p.config),r=impactVisualRadius(p.config),f=impactProxy(p.config.id,p.age,p.config.duration||3,r,impactLightningPulse(p.age));
    dummy.position.set(p.position.x,p.position.z+d.lift+f.lift*d.heightScale,p.position.y);
    if(f.flat)dummy.rotation.set(-Math.PI/2,0,0);else dummy.quaternion.copy(cameraQ);
    dummy.scale.set(Math.max(.001,f.width*2*d.widthScale),Math.max(.001,f.height*2*(f.flat?d.widthScale:d.heightScale)),1);
    dummy.updateMatrix();softProxy.setMatrixAt(i,dummy.matrix);softProxy.setColorAt(i,proxyColor.set(p.config.color));
    data.setXY(i,f.mode,f.opacity*Math.min(1,p.config.strength??1));
   }
   uploadLiveAttribute(softProxy.instanceMatrix,softProxy.count);uploadLiveAttribute(softProxy.instanceColor,softProxy.count);uploadLiveAttribute(data,softProxy.count);
  }else if(softProxy){group.remove(softProxy);softProxy.count=0;if(softProxy.instanceMatrix.count>256){softProxy.geometry.dispose();softProxy.dispose();softProxy=null;}}
  // Over-budget black holes still have a real opaque sphere and a tilted
  // world-space disc. Two shared draw calls, no camera-facing black sprite.
  if(gravityFallback.length){
   const capacity=2**Math.ceil(Math.log2(gravityFallback.length));
   if(!gravityProxy||gravityProxy.core.instanceMatrix.count<gravityFallback.length){
    if(gravityProxy){group.remove(gravityProxy.core,gravityProxy.disc);gravityProxy.core.dispose();gravityProxy.disc.dispose();}
    gravityProxy={core:batch(capacity,gravityCoreGeo,gravityCoreMat),disc:batch(capacity,gravityDiskGeo,gravityDiskMat)};
    gravityProxy.core.name='Horizons 3D simplifiés';gravityProxy.disc.name='Disques 3D simplifiés';gravityProxy.disc.renderOrder=10;
   }
   if(gravityProxy.core.parent!==group)group.add(gravityProxy.core,gravityProxy.disc);
   let count=0;
   for(const p of gravityFallback){
    const d=vfxDimensions(p.config),r=impactVisualRadius(p.config),f=blackHoleFrame(p.age*3/Math.max(.001,p.config.duration||3));
    if(!f.visible)continue;
    const s=r*f.size;
    dummy.position.set(p.position.x,p.position.z+d.lift+r*BLACK_HOLE.height*d.heightScale,p.position.y);dummy.quaternion.identity();dummy.scale.set(s*d.widthScale,s*d.heightScale,s*d.widthScale);dummy.updateMatrix();
    gravityProxy.core.setMatrixAt(count,dummy.matrix);gravityDiskMatrix.multiplyMatrices(dummy.matrix,gravityDiskTransform);gravityProxy.disc.setMatrixAt(count,gravityDiskMatrix);count++;
   }
   gravityProxy.core.count=gravityProxy.disc.count=count;uploadLiveAttribute(gravityProxy.core.instanceMatrix,count);uploadLiveAttribute(gravityProxy.disc.instanceMatrix,count);
   gravityProxy.core.visible=gravityProxy.disc.visible=count>0;
  }else if(gravityProxy){group.remove(gravityProxy.core,gravityProxy.disc);gravityProxy.core.count=gravityProxy.disc.count=0;if(gravityProxy.core.instanceMatrix.count>256){gravityProxy.core.dispose();gravityProxy.disc.dispose();gravityProxy=null;}}
  // Over-budget lightning retains a cheap jagged primary arc instead of
  // degenerating into a generic orb. One shared buffer, bounded per frame.
  const strikes=fallback.filter(p=>p.phase==='impact'&&p.config.id==='storm'&&impactLightningPulse(p.age)>0).slice(0,128);
  const strikeIds=new Set(strikes.map(p=>p.id));for(const id of fallbackChannels.keys())if(!strikeIds.has(id))fallbackChannels.delete(id);
  if(strikes.length){
   if(!fallbackBolts){fallbackBolts=new T.InstancedMesh(beamGeo,fallbackBoltMat,128*8);fallbackBolts.name='Éclairs simplifiés';fallbackBolts.frustumCulled=false;fallbackBolts.instanceMatrix.setUsage(T.DynamicDrawUsage);}
   if(fallbackBolts.parent!==group)group.add(fallbackBolts);
   let n=0;
   for(const p of strikes){
    const r=Math.max(1,impactVisualRadius(p.config)),d=vfxDimensions(p.config);let channel=fallbackChannels.get(p.id);
    if(!channel||channel.radius!==r){const seed=[...p.id].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),11);channel={radius:r,points:lightningStrands(r*1.6,Math.max(4,r*2.4),'minimal',false,seed)[0].points};fallbackChannels.set(p.id,channel);}
    const points=channel.points;
    const w=Math.max(.012,r*.009)*d.widthScale*Math.sqrt(impactLightningPulse(p.age)),baseY=p.position.z+d.lift;
    for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i],previous=fallbackA.set(p.position.x+a[0]*d.widthScale,baseY+a[1]*d.heightScale,p.position.y+a[2]*d.widthScale),next=fallbackB.set(p.position.x+b[0]*d.widthScale,baseY+b[1]*d.heightScale,p.position.y+b[2]*d.widthScale);
     beamDirection.copy(next).sub(previous);const length=beamDirection.length();
     dummy.position.copy(previous).add(next).multiplyScalar(.5);dummy.quaternion.setFromUnitVectors(beamUp,beamDirection.normalize());dummy.scale.set(w,length,w);dummy.updateMatrix();fallbackBolts.setMatrixAt(n++,dummy.matrix);
    }
   }
   fallbackBolts.count=n;uploadLiveAttribute(fallbackBolts.instanceMatrix,n);
  }else if(fallbackBolts){fallbackBolts.count=0;group.remove(fallbackBolts);}
  let burstSlots=Math.max(0,MAX_IMPACT_BURSTS-[...entries.values()].filter(e=>e.fx).length),opticalSlots=2;
  for(const p of visible.slice(0,detailLimit)){
   const coverage=vfxVisualRadius(p.config)/Math.max(.01,distances.get(p)),close=coverage>=.65;
   active.add(p.id);let e=entries.get(p.id);if(!e){e=build(p,impactQuality(p.config,quality,visible.length,coverage,!adaptive));entries.set(p.id,e)}e.root.visible=true;
   const at=p.position,r=p.phase==='flight'?Math.min(12,impactVisualRadius(p.config)):impactVisualRadius(p.config),kind=p.config.id,life=p.config.duration??3,a=p.age*3/life;const dims=p.phase==='flight'?vfxDimensions(null):vfxDimensions(p.config);e.root.position.set(at.x,at.z+dims.lift,at.y);e.root.scale.set(dims.widthScale,dims.heightScale,dims.widthScale);cameraLocal.copy(cameraWorld).sub(e.root.position).divide(e.root.scale);
   const strength=p.config.strength??1;
   if(p.phase==='charge'){prepareCharge(e,p,r);continue;}
   if(kind==='debris'){debris(e,p,r);continue;}
   if(p.phase==='flight'){
    if(kind==='rift-transfer'){
     // A real moving 3D horizon and accretion disc, using the same
     // bounded optical pass as the existing black-hole effect. No impact
     // body survives after the projectile leaves the flight queue.
     const radius=.55*(p.config.flightSize??1),color=p.config.flightColor||p.config.color;
     if(!e.body){bodies??=createSpellBodies();e.body=bodies.create('blackhole',e.quality,'sphere',color,true);e.root.add(e.body.group);e.lens=optical.create('blackhole',color,true);e.lens.setBody(e.body);}
     const pos={x:at.x,y:at.y,z:at.z-radius*BLACK_HOLE.height};e.root.position.y=pos.z;e.body.update(time,radius,close);
     if(opticalSlots>0){e.lens.update(pos,radius,time,3,1,camera);opticalSlots--;}else e.lens.mesh.visible=false;
     continue;
    }
    prepareFlight(e,p);const size=p.config.flightSize??1,style=p.config.flightStyle||'orb';e.core.visible=e.halo.visible=true;e.core.scale.setScalar((.085+r*.035)*size);billboard(e.halo,(.5+r*.19)*size);
    if(e.trail){
     e.trail.visible=true;
     if(style==='ribbon'){
      beamDirection.set(at.x-p.tail.x,at.z-p.tail.z,at.y-p.tail.y);const length=beamDirection.length();e.trail.count=length>1e-5?1:0;
      if(e.trail.count){dummy.position.copy(beamDirection).multiplyScalar(-.5);dummy.quaternion.setFromUnitVectors(beamUp,beamDirection.normalize());const width=(.035+r*.012)*size;dummy.scale.set(width,length,width);dummy.updateMatrix();e.trail.setMatrixAt(0,dummy.matrix)}
     }else{
      const points=p.flightFrom?flightTrail(p.flightFrom,p.flightTo,p.flightProgress,e.trailPoints??=[],{linear:!!p.flightLinear,length:p.config.trailLength??5}):p.trail;e.trail.count=style==='beads'?Math.min(8,points?.length??7):points?.length??7;
      for(let i=0;i<e.trail.count;i++){const t=(i+1)/e.trail.count,q=points?.[style==='beads'?Math.min(points.length-1,Math.ceil(t*points.length)-1):i];dummy.position.set(q?q.x-at.x:(p.tail.x-at.x)*t,q?q.z-at.z:(p.tail.z-at.z)*t,q?q.y-at.y:(p.tail.y-at.y)*t);dummy.rotation.set(0,0,0);dummy.scale.setScalar((.12+r*.025)*size*(style==='beads'?.85:1-t*.85));dummy.updateMatrix();e.trail.setMatrixAt(i,dummy.matrix)}
     }
     uploadLiveAttribute(e.trail.instanceMatrix,e.trail.count);
    }
    continue;
   }
   prepareImpact(e,p);
   // Limit nonnuclear refraction to two simultaneously visible lenses. All
   // use the existing shared framebuffer copy. The nuclear front is exempt.
   if(e.lens){if(opticalSlots>0){e.lens.update({...at,z:at.z+dims.lift},r,p.age,life,strength,camera,dims);if(e.lens.mesh.visible)opticalSlots--;}else e.lens.mesh.visible=false;}
   if(e.pressure){
    const t=clamp(p.age/Math.max(.1,life)),front=e.blast?blastFront(a,e.blast):null,alpha=Math.min(1,strength)*(front?front.opticalAlpha:(1-smooth(.08,.70,t))*.72);
    if(opticalSlots>0&&alpha>.001){e.pressure.update({...at,z:at.z+dims.lift},Math.max(.001,r*(front?front.width*.81:.12+2.55*(1-Math.exp(-t*5)))*dims.widthScale),p.age,alpha);e.pressure.mesh.scale.y*=dims.heightScale/dims.widthScale*(front ? .26 : 1);opticalSlots--;}else e.pressure.hide();
   }
   e.body.update(a,r,close);
   if(kind==='nuclear'){e.nuclearFront.update(p.age,p.config,strength,at);e.body.group.getObjectByName('Front de pression 3D').visible=false;e.body.group.traverse(o=>{if(o.material?.uniforms?.fade)o.material.uniforms.fade.value*=Math.min(1,strength)});continue;}
   if(!e.fxStarted){e.fxStarted=true;if(a<.18&&!e.lens&&!e.body.conventional&&['fire','ice','arcane','toxic','holy','void','dust'].includes(kind)&&e.quality!=='minimal'&&burstSlots>0&&!close&&r<=24){burstSlots--;e.fx=factory.burst({kind:'blast_'+kind,color:p.config.color,size:r*.8,speed:3/life,density:['high','ultra'].includes(e.quality)?.8:.5,quality:e.quality,shape:p.config.shape});e.root.add(e.fx.group)}}
   const flash=flashFrame(kind,kind==='storm'?p.age:a,impactLightningPulse(p.age));if(e.body.conventional){flash.opacity*=.32;flash.size*=.42;}e.flash.visible=!e.lens&&flash.opacity>.005;e.flash.material.opacity=flash.opacity;billboard(e.flash,r*flash.size);e.flash.position.y=kind==='storm'?.07*r:.12*r;
   if(!e.lens&&!['shockwave','distortion','blackhole'].includes(kind)){billows(e.fire,e.fireSeeds,e.fireOrder,a,r,'fire',kind,e.blast);billows(e.smoke,e.smokeSeeds,e.smokeOrder,a,r,'smoke',kind,e.blast);fragments(e,a,r,kind)}else{if(e.smoke)e.smoke.visible=false;if(e.shards)e.shards.visible=false;if(e.fire)e.fire.visible=false}
   if(e.bolt)e.bolt.update(p.age,Math.min(1,strength));
   for(const material of e.materials){material.opacity*=Math.min(1,strength);if(material.color){material.userData.baseColor??=material.color.clone();material.color.copy(material.userData.baseColor).multiplyScalar(Math.min(1.2,Math.max(1,strength)))}}
   e.body.group.traverse(o=>{if(o.material?.uniforms?.fade){o.material.uniforms.fade.value*=Math.min(1,strength);for(const key of ['hotColor','highlightColor']){const u=o.material.uniforms[key];if(u){o.material.userData[key]??=u.value.clone();u.value.copy(o.material.userData[key]).multiplyScalar(Math.min(1.2,Math.max(1,strength)))}}}});
   if(e.fx){if(a<1.8)e.fx.update(time,camera,(1-smooth(1.45,1.8,a))*Math.min(1,strength));else{e.root.remove(e.fx.group);e.fx.dispose();e.fx=null}}
  }
  for(const [id,e]of entries)if(!active.has(id))remove(id,e);
  return list.length>0;
 }
 return{group,update,render:optical.render,optical,poolStats:()=>({impactMeshBuilds:impactBuilds,impactMeshReuses:impactReuses,impactMeshPoolEvictions:impactPoolEvictions,impactMeshPoolSize:impactPool.length}),stats:()=>({active:entries.size,flights:flightCount,simplified:(proxy?.count||0)+(softProxy?.count||0)+(gravityProxy?.core.count||0),instances:[...entries.values()].reduce((n,e)=>n+e.smokeSeeds.length+e.fireSeeds.length+e.shardSeeds.length+(e.trail?.instanceMatrix.count??0),0)}),dispose(){if(warmRequest!==null){globalThis.cancelIdleCallback?.(warmRequest);warmRequest=null;}for(const [id,e]of entries)remove(id,e,false);for(const e of impactPool)disposeEntry(e);impactPool.length=0;if(proxy){group.remove(proxy);proxy.dispose()}proxyGeo.dispose();proxyMat.dispose();if(softProxy){group.remove(softProxy);softProxy.geometry.dispose();softProxy.dispose()}softProxyMaterial.dispose();if(gravityProxy){group.remove(gravityProxy.core,gravityProxy.disc);gravityProxy.core.dispose();gravityProxy.disc.dispose();}gravityCoreGeo.dispose();gravityDiskGeo.dispose();gravityCoreMat.dispose();gravityDiskMat.dispose();if(fallbackBolts){group.remove(fallbackBolts);fallbackBolts.dispose();}fallbackBoltMat.dispose();fallbackChannels.clear();nuclearFronts.dispose();optical.dispose();for(const t of Object.values(tex))t.dispose();plane.dispose();orbGeo.dispose();beamGeo.dispose();shardGeo.dispose();debrisGeo.dispose();bodies?.dispose()}};
}
