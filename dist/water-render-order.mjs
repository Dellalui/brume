import * as T from './vendor/three.module.min.js';
// Three sorts transparent objects by the innermost Group's renderOrder
// before each mesh's renderOrder. Draw the complete nested VFX subtree
// after the water capture, without changing its depth state.
export function withWaterForegroundGroups(groups,draw){
 if(!groups.some(root=>root?.children.length))return draw();
 const saved=new Map();
 try{
  for(const root of groups)root?.traverse(o=>{
   if(!o.isGroup||saved.has(o))return;
   saved.set(o,o.renderOrder);o.renderOrder=41;
  });
  return draw();
 }finally{
  for(const [o,order]of saved)o.renderOrder=order;
 }
}

// Auras are drawn after the water composite, but depth-tested against the
// solids captured just BEFORE the water. Never remove terrain occlusion.
const auraUniforms=new WeakMap(),LAYER=30,MASK=1<<LAYER;
const MAIN=/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/;
function depthUniforms(material){
 let u=auraUniforms.get(material);if(u)return u;
 u={brumeAuraSolidDepth:{value:null},brumeAuraDepthSize:{value:new T.Vector2(1,1)},brumeAuraDepthOn:{value:0}};
 const oldCompile=material.onBeforeCompile,oldKey=material.customProgramCacheKey?.()||'';
 material.onBeforeCompile=function(shader,renderer){
  oldCompile?.call(this,shader,renderer);Object.assign(shader.uniforms,u);
  if(!MAIN.test(shader.fragmentShader))throw Error('Missing aura fragment main');
  shader.fragmentShader=shader.fragmentShader.replace(MAIN,head=>'uniform sampler2D brumeAuraSolidDepth;uniform vec2 brumeAuraDepthSize;uniform float brumeAuraDepthOn;\n'+head+'\n if(brumeAuraDepthOn>.5 && gl_FragCoord.z>texture2D(brumeAuraSolidDepth,gl_FragCoord.xy/brumeAuraDepthSize).r+.000002)discard;\n');
 };
 material.customProgramCacheKey=()=>oldKey+'|brume-aura-solid-depth-v1';material.needsUpdate=true;
 auraUniforms.set(material,u);return u;
}
export function visibleAuraGroups(groups){
 return [...new Set(groups.filter(root=>{if(!root)return false;for(let p=root;p;p=p.parent)if(!p.visible)return false;return true;}))];
}
export function createWaterAuraDepth(width,height){
 const depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType);
 depthTexture.minFilter=depthTexture.magFilter=T.NearestFilter;
 const target=new T.WebGLRenderTarget(width,height,{format:T.RedFormat,type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,stencilBuffer:false,depthTexture});
 target.texture.name='Aura - profondeur solide avant eau';return target;
}
export function copyWaterOpaqueDepth(gpu,source,destination){
 // Three's vendored WebGL2 renderer handles DepthTexture via depth blit.
 // Rebind the current framebuffer because the copy unbinds read/draw FBOs.
 try{gpu.copyTextureToTexture(source.depthTexture,destination.depthTexture);return true;}
 finally{gpu.setRenderTarget(source);}
}
export function drawWaterAuraOverlay(gpu,world,camera,groups,depth=null,width=1,height=1){
 const nodes=new Map(),materials=new Map(),mask=camera.layers.mask,background=world.background,auto=gpu.autoClear,shadow=gpu.shadowMap,shadowAuto=shadow?.autoUpdate,shadowNeeds=shadow?.needsUpdate;
 try{
  for(const root of visibleAuraGroups(groups))root.traverseVisible(node=>{
   if(!node.material||nodes.has(node)||!(node.layers.mask&mask))return;
   nodes.set(node,node.layers.mask);node.layers.mask=MASK;
   for(const material of Array.isArray(node.material)?node.material:[node.material]){
    if(!material||materials.has(material))continue;
    const u=depth?depthUniforms(material):null;
    materials.set(material,{test:material.depthTest,write:material.depthWrite,u});
    if(u){u.brumeAuraSolidDepth.value=depth;u.brumeAuraDepthSize.value.set(width,height);u.brumeAuraDepthOn.value=1;material.depthTest=false;}
    material.depthWrite=false;
   }
  });
  if(!nodes.size)return false;
  camera.layers.mask=MASK;world.background=null;gpu.autoClear=false;
  if(shadow){shadow.autoUpdate=false;shadow.needsUpdate=false;}
  gpu.render(world,camera);return true;
 }finally{
  for(const [node,old]of nodes)node.layers.mask=old;
  for(const [m,old]of materials){m.depthTest=old.test;m.depthWrite=old.write;if(old.u){old.u.brumeAuraDepthOn.value=0;old.u.brumeAuraSolidDepth.value=null;}}
  camera.layers.mask=mask;world.background=background;gpu.autoClear=auto;
  if(shadow){shadow.autoUpdate=shadowAuto;shadow.needsUpdate=shadowNeeds;}
 }
}
