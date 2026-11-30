// Full-detail diagnostic for materialized trees. Use precisely the same
// growth graph and leaf cards as the close renderer. Instancing shares
// repeated species/variants, without baking a forest into duplicate buffers.
import * as T from './vendor/three.module.min.js';
import {unifiedTreeGeometry} from './unified-trees.mjs';
import {blockTreeGeometry,treeLeafMaterialKind} from './voxel-tree.mjs';
import {treeFoliage,foliageGeometry,foliageMaterial} from './tree-foliage.mjs';
const triangles=g=>g?.index?g.index.count/3:g?g.attributes.position.count/3:0;
export function createFullTreeProxies(parent,setupMaterial=null){
 const models=new Map(),woodMaterials=new Map(),leafMaterials=new Map();
 let meshes=[],trees=0,leafTriangles=0,woodTriangles=0,leafBatches=0;
 function model(o,blocks=false){
  const key=JSON.stringify([blocks,o.treeGraph,o.treeConfig,o.treeVariantSeed,o.foliageMask,o.material]);
  if(models.has(key))return models.get(key);
  const clusters=treeFoliage(o),voxel=blocks?blockTreeGeometry(T,o.treeGraph,clusters,o.treeConfig,o.treeVariantSeed??o.treeConfig?.seed??0):null,wood=voxel?.wood||unifiedTreeGeometry(T,o.treeGraph,'high'),leaf=voxel?voxel.leaves:clusters.length?foliageGeometry(T,clusters,o.treeConfig,'high'):null,kind=o.material||'oak';
  if(!woodMaterials.has(kind)){
   const ms=['side','top'].map(face=>{
    const m=new T.MeshStandardMaterial({color:setupMaterial?'#ffffff':'#76563c',roughness:.92});
    setupMaterial?.(m,{kind,face,projection:'uv'});return m;
   });
   woodMaterials.set(kind,ms);
  }
  const leafKey=JSON.stringify([blocks,o.treeConfig]);
  if(leaf&&!leafMaterials.has(leafKey)){
   const color=blocks?new T.MeshStandardMaterial({color:o.treeConfig?.foliageColor||'#52763a',roughness:1}):foliageMaterial(T,o.treeConfig);setupMaterial?.(color,blocks?{kind:treeLeafMaterialKind(o.treeConfig),face:'side',projection:'box'}:undefined);
   const depth=new T.MeshDepthMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
   const distance=new T.MeshDistanceMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide});
   leafMaterials.set(leafKey,{color,depth,distance});
  }
  const result={key,wood,leaf,woodMaterial:blocks?woodMaterials.get(kind)[0]:woodMaterials.get(kind),leafMaterial:leafMaterials.get(leafKey)};
  models.set(key,result);return result;
 }
 function clearInstances(){
  for(const m of meshes){parent.remove(m);m.dispose();}
  meshes=[];trees=leafTriangles=woodTriangles=leafBatches=0;
 }
 function clear(){
  clearInstances();
  for(const m of models.values()){m.wood.dispose();m.leaf?.dispose();}models.clear();
  for(const ms of woodMaterials.values())for(const m of ms)m.dispose();woodMaterials.clear();
  for(const ms of leafMaterials.values())for(const m of Object.values(ms))m.dispose();leafMaterials.clear();
 }
 function rebuild(entries){
  clearInstances();
  const bins=new Map(),used=new Set(),dummy=new T.Object3D();
  // Spatial batches retain frustum culling, independent of camera distance.
  for(const t of entries){
   const m=model(t.o,t.blocks),sx=Math.floor(t.p.x/128),sy=Math.floor(t.p.y/128),casts=t.o.shadow!==false,leafCasts=casts&&t.o.treeConfig?.foliageShadow!=='off';
   const key=JSON.stringify([m.key,sx,sy,casts,leafCasts]);used.add(m.key);
   if(!bins.has(key))bins.set(key,{m,x:sx*128,y:sy*128,casts,leafCasts,entries:[]});
   bins.get(key).entries.push(t);trees++;
  }
  for(const [k,m]of models)if(!used.has(k)){m.wood.dispose();m.leaf?.dispose();models.delete(k);}
  for(const {m,x,y,casts,leafCasts,entries}of bins.values()){
   const n=entries.length,wood=new T.InstancedMesh(m.wood,m.woodMaterial,n),leaf=m.leaf?.index?.count?new T.InstancedMesh(m.leaf,m.leafMaterial.color,n):null;
   for(let i=0;i<n;i++){
    const {o,p,z}=entries[i];dummy.position.set(p.x-x,z,p.y-y);dummy.rotation.set(0,-(o.facing||0),0);dummy.scale.setScalar(1);dummy.updateMatrix();
    wood.setMatrixAt(i,dummy.matrix);leaf?.setMatrixAt(i,dummy.matrix);
   }
   function publish(mesh,shadow,foliage=false){
    mesh.position.set(x,0,y);mesh.castShadow=shadow;mesh.receiveShadow=true;
    mesh.userData.horizonProxy=true;mesh.userData.horizonFullTree=true;mesh.userData.horizonFoliage=foliage;mesh.userData.horizonFullTreeIds=entries.map(t=>t.o.id);
    mesh.raycast=()=>{};mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();parent.add(mesh);meshes.push(mesh);
   }
   publish(wood,casts);woodTriangles+=triangles(m.wood)*n;
   if(leaf){leaf.customDepthMaterial=m.leafMaterial.depth;leaf.customDistanceMaterial=m.leafMaterial.distance;publish(leaf,leafCasts,true);leafTriangles+=triangles(m.leaf)*n;leafBatches++;}
  }
 }
 return {rebuild,clear,dispose:clear,stats:()=>({trees,leafTriangles,woodTriangles,leafBatches,models:models.size})};
}
