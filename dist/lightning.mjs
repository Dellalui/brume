import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';

// Visual time is deliberately stretched enough to read at ordinary game
// frame rates. Real return strokes are much shorter. Keep the same channel
// through the flash and decay the successive pulses, not a random new zigzag.
export function impactLightningPulse(age){
 if(!Number.isFinite(age)||age<0||age>=.65)return 0;
 const stroke=(at,width)=>Math.exp(-Math.pow((age-at)/width,2));
 const peak=Math.max(stroke(0,.038),.76*stroke(.105,.025),.51*stroke(.22,.036),.29*stroke(.37,.042));
 return (.045+.955*peak)*Math.sqrt(1-age/.65);
}
export function lightningStrands(size,height,quality='balanced',wrapped=false,seed=0){
 let state=((seed|0)+1)*7919>>>0;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const midpoint=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 function path(a,b,displace,passes){
  let points=[a,b];
  for(let pass=0;pass<passes;pass++){
   const next=[points[0]];
   for(let i=1;i<points.length;i++){
    const m=midpoint(points[i-1],points[i],.5);
    m[0]+=(random()-.5)*displace;m[2]+=(random()-.5)*displace;
    m[1]+=(random()-.5)*Math.min(displace*.24,Math.abs(points[i-1][1]-points[i][1])*.45);
    next.push(m,points[i]);
   }
   points=next;displace*=.53;
  }
  return points;
 }
 const passes=quality==='minimal'?3:quality==='low'?4:5;
 const start=wrapped?[size*.65,height*.12,-size*.3]:[(random()-.5)*size*.9,height,(random()-.5)*size*.9];
 const end=wrapped?[-size*.45,height*.94,size*.3]:[0,.045,0];
 const points=path(start,end,size*(wrapped?.48:.93),passes),strands=[{points,width:1,gain:1}];
 const count=vfxProfile(quality).bolts;
 for(let i=0;i<count;i++){
  // Descending leaders fork higher on the channel. The single connected
  // channel is the brightest; offshoots taper rather than reach the ground.
  const at=Math.max(1,Math.min(points.length-2,Math.round((points.length-1)*(.12+.46*(i+.5)/Math.max(1,count)))));
  const a=points[at],angle=random()*Math.PI*2,length=size*(.35+.60*random());
  const b=[a[0]+Math.cos(angle)*length,Math.max(.09,a[1]+height*(wrapped?.14:-.15-.18*random())),a[2]+Math.sin(angle)*length];
  const branch=path(a,b,size*.33,3);
  strands.push({points:branch,width:.43-.16*i/Math.max(1,count),gain:.52});
  if(quality==='ultra'&&i<2){
   const q=branch[3];strands.push({points:path(q,[q[0]+Math.cos(angle+.8)*length*.5,Math.max(.09,q[1]-height*.10),q[2]+Math.sin(angle+.8)*length*.5],size*.13,2),width:.22,gain:.27});
  }
 }
 return strands;
}
const vertex=`
 attribute vec2 channel;
 varying vec2 vChannel;
 void main(){vChannel=channel;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const fragment=`
 uniform vec3 tint;uniform float pulse;
 varying vec2 vChannel;
 void main(){
  float x=abs(vChannel.x),edge=1.-smoothstep(.72,1.,x);
  float core=exp(-x*x*57.),halo=exp(-x*x*5.5);
  vec3 c=mix(tint,vec3(.94,.98,1.),core);
  gl_FragColor=vec4(c,clamp((core*.96+halo*.32)*edge*vChannel.y*pulse,0.,1.));
  #include <colorspace_fragment>
 }
`;
export function createLightning({color='#a5dcff',size=1,height=3,wrapped=false,quality='high',mode='ambient',seed=0}={}){
 const group=new T.Group();group.name='Décharges ramifiées';let cycle=null;
 const geometry=new T.BufferGeometry(),positions=new Float32Array(128*12*3),channels=new Float32Array(128*12*2);
 geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
 geometry.setAttribute('channel',new T.BufferAttribute(channels,2).setUsage(T.DynamicDrawUsage));
 geometry.setDrawRange(0,0);
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{tint:{value:new T.Color(color)},pulse:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,toneMapped:false});
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;group.add(mesh);
 function rebuild(s){
  const paths=lightningStrands(size,height,quality,wrapped,s),width=size*(mode==='impact'?.045:.025);
  let offset=0;
  for(const strand of paths)for(let i=1;i<strand.points.length;i++){
   const a=new T.Vector3(...strand.points[i-1]),b=new T.Vector3(...strand.points[i]),direction=b.clone().sub(a).normalize();
   if(direction.lengthSq()<.5)continue;
   const side=new T.Vector3().crossVectors(direction,Math.abs(direction.y)<.95?new T.Vector3(0,1,0):new T.Vector3(1,0,0)).normalize(),other=new T.Vector3().crossVectors(direction,side).normalize();
   const taper=t=>strand.gain===1?1:Math.max(.055,Math.pow(1-t,.72));
   const ta=taper((i-1)/(strand.points.length-1)),tb=taper(i/(strand.points.length-1));
   for(const axis of [side,other]){
    const wa=axis.clone().multiplyScalar(width*strand.width*ta),wb=axis.clone().multiplyScalar(width*strand.width*tb),corners=[a.clone().sub(wa),a.clone().add(wa),b.clone().add(wb),b.clone().sub(wb)];
    for(const j of [0,1,2,0,2,3]){
     if(offset>=positions.length/3)throw Error('Lightning ribbon capacity exceeded');
     corners[j].toArray(positions,offset*3);channels[offset*2]=j===0||j===3?-1:1;channels[offset*2+1]=strand.gain*(j<2?ta:tb);offset++;
    }
   }
  }
  geometry.setDrawRange(0,offset);
  for(const attr of [geometry.attributes.position,geometry.attributes.channel]){attr.clearUpdateRanges();attr.addUpdateRange(0,offset*attr.itemSize);attr.needsUpdate=true;}
 }
 return {group,update(time,opacity=1){
  const impact=mode==='impact',frame=impact?0:Math.floor(time/1.2);
  if(frame!==cycle){cycle=frame;rebuild((seed+frame)|0);}
  const phase=impact?time:time-frame*1.2,pulse=impactLightningPulse(phase);
  group.visible=pulse>.01&&opacity>0;material.uniforms.pulse.value=pulse*Math.max(0,Math.min(1,opacity));
 },dispose(){geometry.dispose();material.dispose();}};
}
