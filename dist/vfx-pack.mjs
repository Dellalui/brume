// Original procedural Brume assets, inspired by layered real-time spell
// effects. No external asset downloads or additional runtime dependency.
import * as T from './vendor/three.module.min.js';
import {vfxProfile} from './vfx-quality.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
function hash(x,y){let v=Math.imul(x,374761393)+Math.imul(y,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
function noise(x,y){const a=Math.floor(x),b=Math.floor(y),u=smooth(0,1,x-a),v=smooth(0,1,y-b);return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v;}
export function vfxSpritePixels(kind,n=128){
 const data=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1,r=Math.hypot(u,v),i=(y*n+x)*4;
  const turbulence=.55*noise(u*4.3+10,v*4.8+20)+.30*noise(u*9+40,v*8+9)+.15*noise(u*19+5,v*18+40);
  let alpha=0,shade=1;
  if(kind==='flame'){
   const h=(v+1)*.5,w=.18+.49*Math.sin(Math.PI*h)*Math.pow(1-h,.34),shift=(noise(h*8,3)-.5)*.24;
   const body=Math.abs(u-shift)/Math.max(.06,w)+(turbulence-.5)*.48;
   alpha=(1-smooth(.25,1.05,body))*smooth(0,.15,h)*(1-smooth(.70,1,h));shade=.68+.32*(1-smooth(.15,.95,body));
  }else if(kind==='cloud'){
   const edge=r+(turbulence-.50)*.56;alpha=(1-smooth(.08,1,edge))*(.28+.72*turbulence);shade=.65+.35*turbulence;
  }else if(kind==='spark'){
   const core=Math.pow(Math.max(0,1-r),4),ray=Math.exp(-Math.abs(u)*45)*Math.pow(Math.max(0,1-Math.abs(v)),2)+Math.exp(-Math.abs(v)*45)*Math.pow(Math.max(0,1-Math.abs(u)),3);
   alpha=clamp(core+.60*ray)*(1-smooth(.85,1,r));
  }else if(kind==='rune'){
   const a=Math.atan2(v,u),ring=(1-smooth(.012,.065,Math.abs(r-.72))),marks=(1-smooth(.015,.06,Math.abs(Math.sin(a*8))))*smooth(.49,.58,r)*(1-smooth(.77,.85,r));
   alpha=clamp(ring+marks);
  }else alpha=Math.pow(Math.max(0,1-r),2.6);
  data[i]=data[i+1]=data[i+2]=Math.round(255*shade);data[i+3]=Math.round(255*clamp(alpha));
 }
 return data;
}
export function makeVfxSprite(kind){const texture=new T.DataTexture(vfxSpritePixels(kind),128,128);texture.colorSpace=T.SRGBColorSpace;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearFilter;texture.needsUpdate=true;return texture;}

// A single unlit plane replaces a dozen separate animated glyph meshes.
// Shader detail increases only with quality. No shadow or depth pass.
export function createArcaneSeal(a,quality){
 const profile=vfxProfile(quality),geometry=new T.PlaneGeometry(2,2);
 geometry.rotateX(-Math.PI/2);
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false,
 uniforms:{time:{value:0},tint:{value:new T.Color(a.color||'#a4a0ff')},alpha:{value:0},detail:{value:profile.layers}},
 vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec2 vUv;uniform float time;uniform vec3 tint;uniform float alpha;uniform float detail;
 float band(float r,float c,float w){return 1.-smoothstep(w,w*2.,abs(r-c));}
 void main(){vec2 p=vUv*2.-1.;float r=length(p),a=atan(p.y,p.x);float q=band(r,.83,.008)+band(r,.67,.011)*.8;
 float glyph=pow(max(0.,cos(a*12.+time*.8)),12.)*smoothstep(.68,.72,r)*(1.-smoothstep(.8,.83,r));q+=glyph*.9;
 if(detail>3.){q+=band(r,.46+.03*sin(a*6.-time*2.),.012)*.8;float spokes=pow(max(0.,cos(a*6.-time*.6)),32.);q+=spokes*smoothstep(.22,.38,r)*(1.-smoothstep(.6,.64,r))*.5;}
 float glow=exp(-abs(r-.77)*20.)*.23;float opacity=clamp(q+glow,0.,1.)*alpha*(1.-smoothstep(.9,1.,r));
 gl_FragColor=vec4(mix(tint,vec3(1.),min(.55,q*.35)),opacity);}`});
 const mesh=new T.Mesh(geometry,material);mesh.name='Sceau arcanique animé';mesh.position.y=.045;mesh.scale.setScalar(Math.max(.2,a.radius||1.2)*1.25);mesh.castShadow=false;mesh.receiveShadow=false;
 return {mesh,update(time,opacity){material.uniforms.time.value=time*(a.speed||1);material.uniforms.alpha.value=opacity*(a.intensity??.7);},dispose(){geometry.dispose();material.dispose();}};
}
