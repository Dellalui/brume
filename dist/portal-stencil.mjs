import * as T from './vendor/three.module.min.js';

// Native geometry pass for a single ready remote aperture on the main dry
// framebuffer. The water/optical path keeps the projected colour target.
export function portalStencilSupported(gpu){
 try{return !!(gpu?.isWebGLRenderer&&!gpu.getRenderTarget?.()&&gpu.getContext?.().getContextAttributes()?.stencil&&!gpu.capabilities?.reverseDepthBuffer&&!gpu.capabilities?.logarithmicDepthBuffer);}catch{return false;}
}
const stencilFields=['stencilWrite','stencilRef','stencilFunc','stencilFuncMask','stencilWriteMask','stencilFail','stencilZFail','stencilZPass'];
function materials(scene){
 const result=new Set();scene.traverseVisible(o=>{if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.visible)result.add(m);});return [...result];
}
function stencilRead(m){m.stencilWrite=true;m.stencilRef=1;m.stencilFunc=T.EqualStencilFunc;m.stencilFuncMask=255;m.stencilWriteMask=0;m.stencilFail=m.stencilZFail=m.stencilZPass=T.KeepStencilOp;}
export function createPortalStencilComposer(vertexShader,fragmentShader){
 const maskScene=new T.Scene(),fillScene=new T.Scene(),screenCamera=new T.Camera();
 const mask=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{},side:T.DoubleSide,colorWrite:false,depthTest:true,depthWrite:false,stencilWrite:true,stencilRef:1,stencilFuncMask:255,stencilWriteMask:255,stencilFail:T.KeepStencilOp,stencilZFail:T.KeepStencilOp,stencilZPass:T.ReplaceStencilOp,toneMapped:false});
 const plane=new T.Mesh(new T.BufferGeometry(),mask);const empty=plane.geometry;plane.frustumCulled=false;plane.matrixAutoUpdate=false;maskScene.add(plane);
 const fill=new T.ShaderMaterial({uniforms:{fillColor:{value:new T.Color()}},vertexShader:'void main(){gl_Position=vec4(position.xy,1.,1.);}',fragmentShader:'uniform vec3 fillColor;void main(){gl_FragColor=vec4(fillColor,1.);\n#include <colorspace_fragment>\n}',depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,toneMapped:false});
 stencilRead(fill);
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));const screen=new T.Mesh(geo,fill);screen.frustumCulled=false;fillScene.add(screen);
 function render(gpu,world,main,view){
  if(!portalStencilSupported(gpu)||view.scene===world||!view.surface?.visible||!view.root.visible)return false;
  // Do not interfere with an existing stencil consumer or material that
  // needs Three's internal transmission render target.
  const sourceMaterials=materials(world),destMaterials=materials(view.scene);
  if([...sourceMaterials,...destMaterials].some(m=>m.stencilWrite||m.transmission>0))return false;
  const {scene:destination,camera,sky,surface}=view,oldBackground=world.background,destBackground=destination.background;
  if(destBackground&&!destBackground.isColor)return false;
  const oldSky=sky?.position.clone(),hidden=[],stenciled=[],shadow=gpu.shadowMap;
  const oldAuto=gpu.autoClear,oldColor=gpu.autoClearColor,oldDepth=gpu.autoClearDepth,oldStencil=gpu.autoClearStencil;
  const oldShadow=shadow?.enabled,oldShadowAuto=shadow?.autoUpdate;let restoreShadowNeeds=shadow?.needsUpdate;
  const oldSurface=surface.visible;
  const visible=(predicate)=>{for(const m of sourceMaterials)m.visible=predicate(m);};
  try{
   surface.updateWorldMatrix(true,false);plane.geometry=surface.geometry;plane.matrix.copy(surface.matrixWorld);plane.matrixWorldNeedsUpdate=true;mask.uniforms=surface.material.uniforms;mask.uniformsNeedUpdate=true;
   // First draw source opaque depth. The actual aperture is tested against
   // that depth, so walls in front of it are never overwritten.
   surface.visible=false;visible(m=>!m.transparent);
   gpu.autoClear=gpu.autoClearColor=gpu.autoClearDepth=gpu.autoClearStencil=true;gpu.render(world,main);
   restoreShadowNeeds=shadow?.needsUpdate;
   gpu.autoClear=false;if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;}
   mask.depthWrite=false;mask.depthFunc=T.LessEqualDepth;mask.stencilFunc=T.AlwaysStencilFunc;mask.stencilZPass=T.ReplaceStencilOp;
   gpu.render(maskScene,main);
   fill.uniforms.fillColor.value.set(destBackground||0);
   gpu.render(fillScene,screenCamera);
   // Destination opaque, sky and transparencies obey the same aperture.
   visible(()=>true);
   for(const obj of view.exclude||[])if(obj?.visible){obj.visible=false;hidden.push(obj);}
   if(sky)sky.position.copy(camera.position);
   destination.background=null;
   for(const m of materials(destination)){stenciled.push([m,stencilFields.map(k=>m[k])]);stencilRead(m);}
   if(shadow)shadow.enabled=false;
   gpu.render(destination,camera);
   for(const [m,values]of stenciled)stencilFields.forEach((k,i)=>m[k]=values[i]);stenciled.length=0;
   destination.background=destBackground;for(const obj of hidden)obj.visible=true;hidden.length=0;if(sky&&oldSky)sky.position.copy(oldSky);
   if(shadow)shadow.enabled=oldShadow;
   // Restore depth to the source portal plane (not unrelated remote
   // depth), and clear its stencil. Source transparencies in front can
   // then blend normally; source objects behind the doorway cannot leak.
   mask.depthWrite=true;mask.depthFunc=T.AlwaysDepth;mask.stencilFunc=T.EqualStencilFunc;mask.stencilZPass=T.ZeroStencilOp;
   gpu.render(maskScene,main);
   world.background=null;visible(m=>m.transparent);gpu.render(world,main);
   return true;
  }catch{return false;}
  finally{
   for(const m of sourceMaterials)m.visible=true;surface.visible=oldSurface;world.background=oldBackground;destination.background=destBackground;
   for(const [m,values]of stenciled)stencilFields.forEach((k,i)=>m[k]=values[i]);
   for(const obj of hidden)obj.visible=true;if(sky&&oldSky)sky.position.copy(oldSky);
   if(shadow){shadow.enabled=oldShadow;shadow.autoUpdate=oldShadowAuto;shadow.needsUpdate=restoreShadowNeeds;}
   gpu.autoClear=oldAuto;gpu.autoClearColor=oldColor;gpu.autoClearDepth=oldDepth;gpu.autoClearStencil=oldStencil;
   plane.geometry=empty;
  }
 }
 return {render,dispose(){empty.dispose();mask.dispose();geo.dispose();fill.dispose();}};
}
