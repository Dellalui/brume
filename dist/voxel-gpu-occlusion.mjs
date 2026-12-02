import * as T from './vendor/three.module.min.js';
import {forestDrawTriangles} from './forest-clusters.mjs';
// Depth bands preserve explicit render order and favor front-to-back
// opaque drawing while retaining material locality inside each band.
function depthBand(item){
 if(item._brumeDepthZ!==item.z){item._brumeDepthZ=item.z;item._brumeDepthBand=Number.isFinite(item.z)?Math.floor(-Math.log2(Math.max(1e-7,1-item.z))):0;}
 return item._brumeDepthBand??0;
}
export function voxelOpaqueSort(a,b){
 return (a.groupOrder-b.groupOrder)||(a.renderOrder-b.renderOrder)||(depthBand(a)-depthBand(b))||(a.material.id-b.material.id)||(a.z-b.z)||(a.id-b.id);
}
const terrain=m=>m.isInstancedMesh&&(m.userData.horizonGround||m.userData.horizonWall||m.userData.groundChunk&&!m.userData.aerialPick);
const packed=m=>m.userData.packedVoxelSector&&m.geometry?.isInstancedBufferGeometry&&m.geometry.attributes.voxelFace;
const versionOf=m=>m.isInstancedMesh?m.instanceMatrix.version:packed(m)?.version;
const countOf=m=>m.isInstancedMesh?m.count:packed(m)?.count;
// Snapshot only ordinary depth-writing object nodes, with a hard admission
// limit. Moving actors or changed meshes/materials invalidate queries; a
// scene with a few static objects no longer disables terrain visibility.
export function createOcclusionObjectStamp(limit=512){
 const ids=new WeakMap();let serial=0;const id=o=>{if(!o)return 0;if(!ids.has(o))ids.set(o,++serial);return ids.get(o);};
 return root=>{
  const state=[];let visited=0;
  function visit(o){
   if(!o.visible)return true;if(++visited>limit)return false;
   state.push(id(o),o.layers?.mask,o.matrixAutoUpdate===false?o.matrix.elements.slice():[...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()]);
   const mats=(Array.isArray(o.material)?o.material:[o.material]).filter(m=>m?.visible&&m.depthWrite);
   if(mats.length){
    if(o.isSkinnedMesh||o.morphTargetInfluences?.length||mats.some(m=>m.isShaderMaterial||m.isRawShaderMaterial||m.displacementMap))return false;
    const g=o.geometry;
    state.push(id(g),g?.drawRange?.start,g?.drawRange?.count,g?Object.values(g.attributes).map(a=>[id(a),a.version,a.count]):null,g?.index?[id(g.index),g.index.version]:null,o.count,o.instanceMatrix?.version,o.renderOrder,
     mats.map(m=>[id(m),m.version,m.side,m.depthTest,m.depthFunc,m.colorWrite,m.transparent,m.opacity,m.alphaTest,m.alphaHash,m.polygonOffset,m.polygonOffsetFactor,m.polygonOffsetUnits,id(m.map),m.map?.version,id(m.alphaMap),m.alphaMap?.version,m.rotation]));
   }
   for(const child of o.children)if(!visit(child))return false;return true;
  }
  return visit(root)?JSON.stringify(state):null;
 };
}
const same=(a,b)=>!!a&&a.length===b.length&&b.every((x,i)=>x===a[i]);
// Hardware queries enclose existing opaque draws, not extra proxy passes.
// A zero sample count is valid only for the identical camera and scene.
// No synchronous QUERY_RESULT reads; a missing result always renders.
export function createVoxelGpuOcclusion({maxQueries=48,maxPending=96,settleFrames=2}={}){
 const entries=new Map(),hidden=[],hooks=[],frustum=new T.Frustum(),pv=new T.Matrix4(),sphere=new T.Sphere();
 let gl=null,target=null,active=null,view=null,stable=0,issued=0;
 const stats={voxelGpuOcclusionSupported:0,voxelGpuOcclusionQueries:0,voxelGpuOcclusionPending:0,voxelGpuOcclusionResults:0,voxelGpuOcclusionHidden:0,voxelGpuOcclusionTriangles:0,voxelGpuOcclusionTerrainHidden:0,voxelGpuOcclusionTerrainTriangles:0,voxelGpuOcclusionTerrainQueries:0,voxelGpuOcclusionStableFrames:0,voxelGpuOcclusionMs:0};
 function drop(e){if(e?.query&&gl){try{gl.deleteQuery(e.query);}catch{}e.query=null;}}
 function restore(){
  if(active){try{gl.endQuery(target);}catch{}drop(active);active.result=undefined;active=null;}
  for(const h of hooks){h.m.onBeforeRender=h.before;h.m.onAfterRender=h.after;}hooks.length=0;
  for(const m of hidden)m.visible=true;hidden.length=0;
 }
 function reset(){restore();for(const e of entries.values())drop(e);entries.clear();view=null;stable=0;}
 function begin(renderer,camera,roots,{key=null,map=null,width=0,height=0,enabled=true,terrainShadowSafe=false}={}){
  restore();for(const k in stats)stats[k]=0;issued=0;
  const start=performance.now();
  try{
   const context=renderer?.getContext?.();
   if(context!==gl){reset();gl=context||null;target=gl?.ANY_SAMPLES_PASSED_CONSERVATIVE;}
   if(!gl||target===undefined||target===null||!gl.createQuery||!gl.getQueryParameter||!gl.beginQuery||!gl.endQuery||gl.isContextLost?.()){reset();return;}
   stats.voxelGpuOcclusionSupported=1;
   if(!enabled||key===null||!camera?.isPerspectiveCamera){reset();return;}
   camera.updateMatrixWorld(true);
   const pose=camera.matrixWorld.elements,projection=camera.projectionMatrix.elements,layers=camera.layers.mask;
   if(!view||view.key!==key||view.map!==map||view.width!==width||view.height!==height||view.layers!==layers||!same(view.pose,pose)||!same(view.projection,projection)){
    reset();view={key,map,width,height,layers,pose:pose.slice(),projection:projection.slice()};
   }else stable++;
   stats.voxelGpuOcclusionStableFrames=stable;
   if(stable<settleFrames)return;
   let pending=0;
   for(const [m,e]of entries){
    if(!m.parent||e.geometry!==m.geometry||e.version!==versionOf(m)||e.count!==countOf(m)){drop(e);entries.delete(m);continue;}
    if(!e.query)continue;
    if(!gl.getQueryParameter(e.query,gl.QUERY_RESULT_AVAILABLE)){pending++;continue;}
    e.result=!!gl.getQueryParameter(e.query,gl.QUERY_RESULT);drop(e);stats.voxelGpuOcclusionResults++;
   }
   frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   const candidates=[];
   for(const root of roots){if(!root?.visible)continue;root.updateWorldMatrix(true,false);
    for(const m of root.children){
     const mat=m.material;
     const bound=m.isInstancedMesh?m.boundingSphere:m.geometry?.boundingSphere;
     const ground=!!terrain(m);
     if(!m.visible||!(m.userData.voxelForest&&m.isInstancedMesh||packed(m)||ground&&terrainShadowSafe)||!countOf(m)||m.castShadow&&!(ground&&terrainShadowSafe)||!m.layers.test(camera.layers)||!bound||Array.isArray(mat)||!mat||mat.transparent||!mat.depthWrite||!mat.depthTest||!mat.colorWrite||mat.wireframe||mat.side!==T.FrontSide||m.geometry.groups.length)continue;
     m.updateWorldMatrix(false,false);sphere.copy(bound).applyMatrix4(m.matrixWorld);if(!frustum.intersectsSphere(sphere))continue;
     const cost=forestDrawTriangles(m,m.geometry),e=entries.get(m);
     if(e?.result===false){m.visible=false;hidden.push(m);stats.voxelGpuOcclusionHidden++;stats.voxelGpuOcclusionTriangles+=cost;if(ground){stats.voxelGpuOcclusionTerrainHidden++;stats.voxelGpuOcclusionTerrainTriangles+=cost;}continue;}
     if(e?.result===true||e?.query||cost<512)continue;
     candidates.push({m,cost,ground});
    }
   }
   candidates.sort((a,b)=>b.cost-a.cost);
   const limit=Math.max(0,Math.min(maxQueries,maxPending-pending));
   // Reserve a small share for ground, which often loses the cost sort
   // to very large forest groups. No extra draws or blocking queries.
   const selected=candidates.filter(c=>c.ground).slice(0,Math.ceil(limit/4));const used=new Set(selected);for(const c of candidates){if(selected.length>=limit)break;if(!used.has(c))selected.push(c);}
   for(const {m,ground}of selected){
    const before=m.onBeforeRender,after=m.onAfterRender;
    hooks.push({m,before,after});
    m.onBeforeRender=function(...args){
     before?.apply(this,args);
     if(args[0]!==renderer||args[2]!==camera||active||issued>=limit||entries.has(m))return;
     let q=null;try{
      q=gl.createQuery();if(!q)return;
      gl.beginQuery(target,q);
      const e={query:q,geometry:m.geometry,version:versionOf(m),count:countOf(m),result:undefined};
      entries.set(m,e);active=e;issued++;stats.voxelGpuOcclusionQueries++;if(ground)stats.voxelGpuOcclusionTerrainQueries++;
     }catch{if(q)try{gl.deleteQuery(q);}catch{}}
    };
    m.onAfterRender=function(...args){
     if(args[0]===renderer&&args[2]===camera&&active&&entries.get(m)===active){
      const e=active;active=null;try{gl.endQuery(target);}catch{drop(e);entries.delete(m);}
     }
     after?.apply(this,args);
    };
   }
   stats.voxelGpuOcclusionPending=pending;
  }catch{reset();}
  finally{stats.voxelGpuOcclusionMs=performance.now()-start;}
 }
 return {begin,restore,dispose(){reset();gl=null;target=null;},stats:()=>({...stats,voxelGpuOcclusionPending:stats.voxelGpuOcclusionPending+issued})};
}
