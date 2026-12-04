import * as T from './vendor/three.module.min.js';
// One reusable world-space quad. No screen readback, extra renderer,
// shadow pass, noise texture or persistent portal object.
export function createRiftVisual(){
 const group=new T.Group();group.name='Faille de translation';group.visible=false;
 let mesh=null;
 function make(){
  const geometry=new T.PlaneGeometry(2.65,2.65),material=new T.ShaderMaterial({
   uniforms:{time:{value:0},progress:{value:0},arrival:{value:0}},
   transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,toneMapped:false,
   vertexShader:`
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
   `,
   fragmentShader:`
    uniform float time,progress,arrival;
    varying vec2 vUv;
    void main(){
     vec2 p=vUv*2.0-1.0;float r=length(p);
     float open=mix(smoothstep(0.0,0.82,progress),1.0-smoothstep(0.18,1.0,progress),arrival);
     if(open<0.003)discard;
     float q=r/max(0.015,open),a=atan(p.y,p.x);
     float spin=mix(-1.0,1.0,arrival);
     float theta=a*5.0+q*12.0-time*8.0*spin;
     float spiral=pow(0.5+0.5*sin(theta+0.55*sin(a*3.0-q*15.0)),3.0);
     float strand=pow(0.5+0.5*sin(a*9.0+q*22.0-time*11.0*spin),8.0);
     float body=1.0-smoothstep(0.84,1.0,q);
     float rim=smoothstep(0.72,0.90,q)*(1.0-smoothstep(0.92,1.0,q));
     float core=(1.0-smoothstep(0.03,0.43,q));
     vec3 col=vec3(0.035,0.018,0.080)+spiral*vec3(0.33,0.18,0.62)*(0.35+0.65*q);
     col+=rim*vec3(0.55,0.39,0.92)+strand*rim*vec3(0.28,0.34,0.48);
     col*=1.0-0.8*core;
     float alpha=body*(0.78+0.20*spiral)+0.20*rim;
     gl_FragColor=vec4(col,clamp(alpha,0.0,1.0));
    }
   `});
  mesh=new T.Mesh(geometry,material);mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=12;mesh.raycast=()=>{};group.add(mesh);
 }
 function update(value,time){
  group.visible=!!value;if(!value)return false;
  if(!mesh)make();
  mesh.position.set(value.center.x,value.center.y,value.center.z);
  mesh.lookAt(value.eye.x,value.eye.y,value.eye.z);
  mesh.material.uniforms.time.value=time;
  mesh.material.uniforms.progress.value=value.progress;
  mesh.material.uniforms.arrival.value=value.arrival?1:0;
  return true;
 }
 function dispose(){if(mesh){mesh.geometry.dispose();mesh.material.dispose();group.remove(mesh);mesh=null;}group.visible=false;}
 return {group,update,dispose};
}
