import * as T from './vendor/three.module.min.js';
import {normalizePortalConfig,createPortalQualityController,PORTAL_PROFILES,resolvePortalDestination} from './portals.mjs';

const vertex=`
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
export const portalFragment=`
 uniform float elapsed,opacity,enabled,distortion,intensity,detail,shape,hasView;
 uniform vec3 tint;uniform sampler2D destination;
 uniform vec2 screenSize;
 varying vec2 vUv;
 float aperture(vec2 p){
  if(shape>1.5&&shape<2.5)return max(abs(p.x),abs(p.y));
  if(shape>.5&&shape<1.5)return p.y<0.?max(abs(p.x),abs(p.y)):length(p);
  return length(p);
 }
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
 vec3 linearize(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
 void main(){
  vec2 p=vUv*2.-1.;float r=aperture(p),a=atan(p.y,p.x);
  float aa=max(fwidth(r),.001),t=elapsed;
  float ragged=shape>2.5?.036*sin(a*13.+sin(a*7.+t*.4)*2.):.009*sin(a*9.+t*.6);
  float edge=.92+ragged;
  if(r>1.05)discard;
  float inner=1.-smoothstep(edge-aa,edge+aa,r);
  float rim=exp(-pow((r-edge)/.023,2.));
  float halo=exp(-abs(r-edge)*15.);
  float n=noise(vec2(a*4.+t*.15,r*9.-t*.72));
  float fine=.5,filament=0.;
  float flow=pow(.5+.5*sin(r*30.-t*2.7+n*5.),4.);
  if(detail>.5)fine=noise(vec2(a*13.-t*.45,r*29.-t*1.6));
  if(detail>1.5)filament=pow(.5+.5*sin(a*17.+r*13.-t*.8+n*4.),10.);
  if(detail>2.5)fine=mix(fine,noise(vec2(a*23.+t*.3,r*39.-t*2.1)),.27);
  if(detail>3.5)filament+=.25*pow(.5+.5*sin(a*31.-r*27.-t*1.2),12.);
  vec3 cold=mix(tint*.24,vec3(.11,.18,.28),.45);
  vec3 hot=mix(tint,vec3(1.,.98,.91),.68);
  vec3 field=mix(cold,hot,clamp(.24+.32*n+.21*flow+.12*filament,0.,1.));
  float center=pow(max(0.,1.-r),2.);
  field=mix(field,hot,center*.62);
  if(hasView>.5&&enabled>.5){
   // A screen-projected view from the transformed destination camera.
   // Bend the image close to the rim; do not introduce RGB separation.
   vec2 uv=gl_FragCoord.xy/max(screenSize,vec2(1.));
   vec2 radial=p/max(length(p),.001);
   float lens=exp(-pow((r-.78)/.21,2.))*(.006+.012*n)*distortion;
   vec2 delta=radial*lens*vec2(screenSize.y/max(1.,screenSize.x),1.);
   delta+=vec2(-radial.y,radial.x)*lens*.16*sin(a*5.+t);
   vec2 sampleUV=clamp(uv+delta,vec2(.001),vec2(.999));
   vec3 through=texture2D(destination,sampleUV).rgb;
   field=mix(through,hot,clamp(halo*.17+fine*.018*intensity,0.,.32));
  }
  float active=mix(.16,1.,enabled);
  vec3 col=field*inner*active+hot*(rim*.88+halo*.24)*(0.65+.35*fine)*intensity*active;
  float alpha=max(inner*.98,halo*.40)*opacity;
  if(alpha<.005)discard;
  gl_FragColor=vec4(col,alpha);
  #include <colorspace_fragment>
 }
`;
const shapes={circle:0,arch:1,gate:2,rift:3};
function contour(shape,t){
 const x=Math.cos(t),y=Math.sin(t);
 if(shape==='gate')return [x/Math.max(Math.abs(x),Math.abs(y))*.94,y/Math.max(Math.abs(x),Math.abs(y))*.94];
 if(shape==='arch'&&y<0)return [x/Math.max(Math.abs(x),Math.abs(y))*.94,y/Math.max(Math.abs(x),Math.abs(y))*.94];
 const r=shape==='rift'?.94+.023*Math.sin(t*13+Math.sin(t*7)*2):.94;return [x*r,y*r];
}
export function createPortalModel(o){
 const c=normalizePortalConfig(o.portalConfig),w=Math.max(.2,o.w||1),h=Math.max(.1,o.height||1),d=Math.max(.06,Math.min(.5,o.d||.24)),group=new T.Group();
 group.name='Portail · faille lumineuse';
 const material=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:portalFragment,uniforms:{elapsed:{value:0},opacity:{value:1},enabled:{value:Number(c.enabled)},distortion:{value:c.distortion},intensity:{value:c.intensity},detail:{value:2},shape:{value:shapes[c.shape]},hasView:{value:0},tint:{value:new T.Color(c.color)},destination:{value:null},screenSize:{value:new T.Vector2(1,1)}},transparent:true,depthWrite:true,depthTest:true,side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
 // The common inspector material handling expects a color on model materials.
 material.color=new T.Color(c.color);material.userData.portalSurface=true;
 const surface=new T.Mesh(new T.PlaneGeometry(w*1.10,h*1.10),material);surface.position.y=h/2;surface.name='Ouverture du portail';surface.userData.ownedGeometry=true;surface.userData.noShadow=true;
 const path=new T.CurvePath(),pts=[];
 for(let i=0;i<64;i++){const [x,y]=contour(c.shape,i/64*Math.PI*2);pts.push(new T.Vector3(x*w*.55,y*h*.55+h/2,0));}
 for(let i=0;i<pts.length;i++)path.add(new T.LineCurve3(pts[i],pts[(i+1)%pts.length]));
 const rim=new T.Mesh(new T.TubeGeometry(path,64,Math.max(.018,Math.min(w,h)*.014,d*.20),5,true),new T.MeshBasicMaterial({color:new T.Color(c.color).lerp(new T.Color('#ffffff'),.58),toneMapped:false}));
 rim.name='Bordure spatiale';rim.userData.ownedGeometry=true;rim.userData.noShadow=true;
 group.add(surface,rim);
 group.userData.portalSurface=surface;
 return group;
}
export function portalViewMatrix(source,destination,cameraWorld,out=new T.Matrix4()){
 const flip=new T.Matrix4().makeRotationY(Math.PI);
 return out.copy(destination).multiply(flip).multiply(source.clone().invert()).multiply(cameraWorld);
}
// Adapt the near plane to the destination aperture. The clip plane points
// into the half-space beyond the destination (away from virtual camera).
export function clipPortalProjection(camera,dest){
 const p=new T.Vector3().setFromMatrixPosition(dest),n=new T.Vector3(0,0,1).transformDirection(dest);
 if(n.dot(camera.position.clone().sub(p))>0)n.negate();
 p.addScaledVector(n,.025);
 const plane=new T.Plane().setFromNormalAndCoplanarPoint(n,p).applyMatrix4(camera.matrixWorldInverse);
 const clip=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant),e=camera.projectionMatrix.elements;
 const q=new T.Vector4((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);
 const d=clip.dot(q);if(!Number.isFinite(d)||Math.abs(d)<1e-5)return false;
 clip.multiplyScalar(2/d);e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();return true;
}
export function createPortalRenderer({clock=()=>performance.now()}={}){
 const adaptive=createPortalQualityController(),frustum=new T.Frustum(),pv=new T.Matrix4(),screen=new T.Vector2(),center=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3(1,1,1),matrix=new T.Matrix4(),virtual=new T.PerspectiveCamera();
 let texture=null,selected=null,lastKey='',lastRender=-Infinity,viewRenders=0,viewPixels=0,costMs=0,quality='high',visibleCount=0,active=false,viewFailures=0,retryAt=-Infinity,liveRoots=[];
 const release=()=>{texture?.dispose();texture=null;selected=null;lastKey='';lastRender=-Infinity;};
 function prepare(gpu,world,camera,opts,cache,region,W,{exclude=[],previousCpu=0,priority=false}={}){
  const now=clock(),map=opts.map;costMs=0;viewPixels=0;visibleCount=0;active=false;liveRoots=[];
  if(!camera)return false;
  camera.updateMatrixWorld(true);pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(pv);
  const candidates=[],all=[];
  if(gpu.getDrawingBufferSize)gpu.getDrawingBufferSize(screen);else screen.set(1,1);
  for(const {root}of cache.values()){
   const surface=root.userData.portalSurface;if(!surface)continue;
   all.push(root);const u=surface.material.uniforms,o=root.userData.object,c=normalizePortalConfig(o?.portalConfig);
   u.hasView.value=0;u.destination.value=null;u.enabled.value=Number(c.enabled);u.opacity.value=root.userData.alpha??1;u.elapsed.value=now/1000*c.animation;u.screenSize.value.copy(screen);
   if(!root.visible||!o)continue;
   root.updateWorldMatrix(true,true);
   if(!frustum.intersectsObject(surface))continue;
   visibleCount++;if(c.enabled&&c.animation>0)active=true;
   // Do not expose a hidden or unloaded destination through an offscreen
   // render. V1 uses the resident MJ scene only, never a guest/fog bypass.
   if(!c.enabled||!c.liveView||opts.mode!=='mj'||!camera.isPerspectiveCamera||!gpu.isWebGLRenderer||!o.target||o.target!==map.id)continue;
   const dest=resolvePortalDestination({maps:[map]},map,o,W);if(!dest)continue;
   if(region&&(!region.cell(dest.x,dest.y)||!region.cell(dest.x+4,dest.y)||!region.cell(dest.x-4,dest.y)||!region.cell(dest.x,dest.y+4)||!region.cell(dest.x,dest.y-4))&&Math.max(map.width,map.height)>64)continue;
   surface.getWorldPosition(center);const dist=Math.max(.1,center.distanceTo(camera.position));
   if(dist>36)continue;
   candidates.push({root,surface,o,dest,weight:(o.w||1)*(o.height||1)/(dist*dist)});
  }
  quality=adaptive.select(opts.localVideo,now,previousCpu,visibleCount>0);
  const profile=PORTAL_PROFILES[quality];for(const root of all)root.userData.portalSurface.material.uniforms.detail.value=profile.detail;
  candidates.sort((a,b)=>b.weight-a.weight);
  const best=profile.pixels&&screen.x>0&&screen.y>0?candidates[0]:null;
  if(!best){if(texture)release();return active;}
  active=true;const {root,surface,o,dest}=best;
  // A single shared view budget, independent of how many portals exist.
  const longest=Math.max(screen.x,screen.y),ratio=Math.min(1,profile.pixels/longest),w=Math.max(16,Math.round(screen.x*ratio)),h=Math.max(16,Math.round(screen.y*ratio));
  const key=JSON.stringify([map.id,o.id,dest.linked?.id,dest.x,dest.y,dest.z,dest.heading,o.w,o.height,opts.terrainEpoch,map.buildRevision,w,h]);
  if(!texture||texture.width!==w||texture.height!==h){release();texture=new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});texture.texture.generateMipmaps=false;texture.texture.name='Portal destination V1';}
  if(key!==lastKey){selected=null;lastRender=-Infinity;lastKey=key;}
  if(!priority&&now>=retryAt&&now-lastRender>=profile.interval){
   const source=new T.Matrix4().copy(surface.matrixWorld),target=new T.Matrix4();
   const linked=dest.linked,c=linked?W.center(linked):{x:dest.x+.5,y:dest.y+.5};
   const base=linked?W.elevation(linked,map):dest.z??W.blockHeight(map,dest.x,dest.y),height=linked?.height||o.height||1;
   rotation.setFromAxisAngle(T.Object3D.DEFAULT_UP,-dest.heading);target.compose(center.set(c.x,base+height/2,c.y),rotation,scale);
   virtual.copy(camera,false);virtual.matrixAutoUpdate=true;portalViewMatrix(source,target,camera.matrixWorld,matrix);matrix.decompose(virtual.position,virtual.quaternion,virtual.scale);virtual.scale.setScalar(1);
   virtual.updateMatrixWorld(true);virtual.projectionMatrix.copy(camera.projectionMatrix);virtual.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   if((!region||Math.max(map.width,map.height)<=64||region.cell(virtual.position.x,virtual.position.z))&&clipPortalProjection(virtual,target)){
    const before=clock(),hidden=[],prior=gpu.getRenderTarget(),face=gpu.getActiveCubeFace?.()??0,mip=gpu.getActiveMipmapLevel?.()??0,auto=gpu.autoClear,shadow=gpu.shadowMap,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate,infoAuto=gpu.info?.autoReset;
    try{
     for(const obj of [...all,...exclude])if(obj?.visible){obj.visible=false;hidden.push(obj);}
     if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;}if(gpu.info)gpu.info.autoReset=false;
     gpu.autoClear=true;gpu.setRenderTarget(texture);gpu.render(world,virtual);selected=o.id;lastRender=now;viewRenders++;viewPixels=w*h;
    }catch{selected=null;viewFailures++;retryAt=now+1000;
    }finally{
     gpu.setRenderTarget(prior,face,mip);gpu.autoClear=auto;if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}if(gpu.info)gpu.info.autoReset=infoAuto;for(const obj of hidden)obj.visible=true;costMs=clock()-before;
    }
   }
  }
  if(selected===o.id){surface.material.uniforms.hasView.value=1;surface.material.uniforms.destination.value=texture.texture;liveRoots=[root];}
  return active;
 }
 return {prepare,reflectionExclude:()=>liveRoots,stats:()=>({portalQuality:quality,portalVisible:visibleCount,portalViewRenders:viewRenders,portalViewPixels:viewPixels,portalViewFailures:viewFailures,portalCpuMs:costMs}),dispose:release};
}
