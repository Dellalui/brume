import * as T from './vendor/three.module.min.js';
// Three uploads BufferAttributes lazily during render, not when allocating
// an InstancedMesh. Submit the staged buffers to a tiny offscreen target
// before the sector becomes visible. No readback or gl.finish: neither would
// be safe on the frame thread. Keep the actual mesh/attribute identities.
export function createSurfacePreflight(gpu){
 const supported=typeof gpu?.setRenderTarget==='function'&&typeof gpu?.getRenderTarget==='function'&&typeof gpu?.render==='function';
 let disabled=!supported,target=null,material=null,scene=null,camera=null;
 let sectors=0,bytes=0,failures=0,frameSectors=0,frameBytes=0,frameMs=0;
 function warm(meshes){
  if(disabled||!meshes.length)return false;
  const start=performance.now(),arrays=new Set(),states=[],ranges=new Map();
  let previous=null,face=0,mip=0,oldShadow=gpu.shadowMap?.needsUpdate,oldXR=gpu.xr?.enabled,changedTarget=false;
  try{
   if(!target){
    target=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false});
    material=new T.MeshBasicMaterial({toneMapped:false,depthTest:false,depthWrite:false});
    scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,.01,4);camera.position.z=2;camera.updateMatrixWorld(true);
   }
   previous=gpu.getRenderTarget();face=gpu.getActiveCubeFace?.()??0;mip=gpu.getActiveMipmapLevel?.()??0;
   if(gpu.shadowMap){oldShadow=gpu.shadowMap.needsUpdate;gpu.shadowMap.needsUpdate=false}
   if(gpu.xr){oldXR=gpu.xr.enabled;gpu.xr.enabled=false}
   for(const mesh of meshes){
    if(mesh.parent)throw Error('Only unpublished surface meshes can be preflighted');
    const g=mesh.geometry;
    for(const a of [...Object.values(g.attributes),g.index,mesh.instanceMatrix,mesh.instanceColor])if(a?.array)arrays.add(a.array);
    states.push({mesh,material:mesh.material,count:mesh.count,visible:mesh.visible,frustumCulled:mesh.frustumCulled,layers:mesh.layers.mask,instanceCount:g.isInstancedBufferGeometry?g.instanceCount:null,before:mesh.onBeforeRender,after:mesh.onAfterRender});
    if(!ranges.has(g))ranges.set(g,{...g.drawRange});
    // Attribute uploads still use the complete arrays; execute just one
    // triangle and one instance to avoid drawing the whole sector twice.
    g.setDrawRange(0,3);if(mesh.isInstancedMesh)mesh.count=Math.min(1,mesh.count);if(g.isInstancedBufferGeometry)g.instanceCount=Math.min(1,g.instanceCount);
    mesh.onBeforeRender=mesh.onAfterRender=()=>{};
    mesh.material=material;mesh.visible=true;mesh.frustumCulled=false;mesh.layers.set(0);scene.add(mesh);
   }
   changedTarget=true;gpu.setRenderTarget(target);gpu.render(scene,camera);
   let size=0;for(const a of arrays)size+=a.byteLength;
   sectors++;bytes+=size;frameSectors++;frameBytes+=size;return true;
  }catch(error){failures++;disabled=true;return false}
  finally{
   for(const {mesh,material,count,visible,frustumCulled,layers,instanceCount,before,after}of states){
    scene.remove(mesh);mesh.material=material;if(mesh.isInstancedMesh)mesh.count=count;if(instanceCount!==null)mesh.geometry.instanceCount=instanceCount;mesh.onBeforeRender=before;mesh.onAfterRender=after;mesh.visible=visible;mesh.frustumCulled=frustumCulled;mesh.layers.mask=layers;
   }
   for(const [g,r]of ranges)g.setDrawRange(r.start,r.count);
   if(changedTarget)try{gpu.setRenderTarget(previous,face,mip)}catch{disabled=true;failures++}
   if(gpu.shadowMap)gpu.shadowMap.needsUpdate=oldShadow;
   if(gpu.xr&&oldXR!==undefined)gpu.xr.enabled=oldXR;
   frameMs+=performance.now()-start;
  }
 }
 return {warm,beginFrame(){frameSectors=frameBytes=frameMs=0},stats:()=>({surfacePreflightSectors:sectors,surfacePreflightEstimatedBytes:bytes,surfacePreflightFrameSectors:frameSectors,surfacePreflightFrameEstimatedBytes:frameBytes,surfacePreflightFrameMs:frameMs,surfacePreflightFailures:failures}),dispose(){target?.dispose();material?.dispose();disabled=true}};
}
