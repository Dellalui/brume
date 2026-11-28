import * as T from './vendor/three.module.min.js';
import {foliageGeometry,foliageMaterial,treeFoliage} from './tree-foliage.mjs';
import {foliageTextureKind} from './foliage-cards.mjs';
import {normalizeLOD} from './render-detail.mjs';
const MAX_TRIANGLES=700000;
export function horizonFoliageBands(o,level,nearRadius=80){
 const lod=normalizeLOD(level),factor=lod==='max'?3:Number(lod);
 const forced=o.treeConfig?.foliageDetail==='high'||lod==='max',low=o.treeConfig?.foliageDetail==='low';
 const start=low?0:forced?Math.max(nearRadius+32,140):35*factor;
 return {start,end:low?0:start+Math.max(18,24*factor),factor:Math.max(.5,factor),mid:Math.max(nearRadius+48,240*factor),far:Math.max(nearRadius+128,500*factor)};
}
export function horizonFoliageQuality(distance,bands){
 // Reserve enough detail for movement within the resident sector. The
 // shader fades the discarded cards before a later sector rebuild omits them.
 if(distance<bands.end+32)return 'horizon-high';
 if(distance<bands.mid+100*bands.factor+32)return 'horizon-low';
 if(distance<bands.far+180*bands.factor+32)return 'horizon-mid';
 return 'horizon-far';
}
const vertexDecl=`
attribute float horizonRank;
attribute vec3 horizonLowPosition;
attribute vec3 horizonTreeCenter;
attribute vec4 horizonBands;
uniform vec3 horizonViewer;
uniform float horizonFactor;
varying float horizonOpacity;
`;
const vertexBody=`
#include <begin_vertex>
float hd=distance(horizonTreeCenter,horizonViewer);
float hb=horizonBands.y>0.0?1.0-smoothstep(horizonBands.x,horizonBands.y,hd):0.0;
transformed=mix(horizonLowPosition,position,hb);
float hm=1.0-smoothstep(horizonBands.z,horizonBands.z+100.0*horizonFactor,hd);
float hf=1.0-smoothstep(horizonBands.w,horizonBands.w+180.0*horizonFactor,hd);
horizonOpacity=horizonRank>2.5?hb:horizonRank>1.5?hm:horizonRank>0.5?hf:1.0;
`;
export function applyHorizonFoliageFade(material,uniforms){
 const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  compile.call(this,shader,renderer);Object.assign(shader.uniforms,uniforms);
  shader.vertexShader=vertexDecl+shader.vertexShader.replace('#include <begin_vertex>',vertexBody);
  // Raise the effective alpha threshold continuously until each discarded
  // card vanishes; the exact same test runs in directional and point shadows.
  shader.fragmentShader='varying float horizonOpacity;\n'+shader.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a *= horizonOpacity;\n#include <alphatest_fragment>');
 };
 material.customProgramCacheKey=()=>key+'|brume-horizon-leaf-fade-v1';material.needsUpdate=true;
}
function bin(){
 return {position:[],normal:[],uv:[],color:[],horizonRank:[],horizonLowPosition:[],horizonTreeCenter:[],horizonBands:[],index:[]};
}
function append(b,g,o,p,z,origin,bands){
 const co=Math.cos(o.facing||0),si=Math.sin(o.facing||0),offset=b.position.length/3,
  tx=p.x-origin.x,ty=z,tz=p.y-origin.y;
 const a=g.attributes;
 for(let i=0;i<a.position.count;i++){
  for(const [name,out]of [['position',b.position],['horizonLowPosition',b.horizonLowPosition]]){
   const v=a[name],x=v.getX(i),y=v.getY(i),z=v.getZ(i);
   out.push(tx+x*co-z*si,ty+y,tz+x*si+z*co);
  }
  const n=a.normal,nx=n.getX(i),nz=n.getZ(i);b.normal.push(nx*co-nz*si,n.getY(i),nx*si+nz*co);
  b.uv.push(a.uv.getX(i),a.uv.getY(i));b.color.push(a.color.getX(i),a.color.getY(i),a.color.getZ(i));
  b.horizonRank.push(a.horizonRank.getX(i));b.horizonTreeCenter.push(tx,ty,tz);b.horizonBands.push(bands.start,bands.end,bands.mid,bands.far);
 }
 for(let i=0;i<g.index.count;i++)b.index.push(offset+g.index.getX(i));
}
export function createHorizonFoliage(group){
 const materials=new Map(),uniforms={horizonViewer:{value:new T.Vector3()},horizonFactor:{value:1}};
 let meshes=[],triangles=0,origin={x:0,y:0},lastShadowViewer=new T.Vector3(Infinity,0,Infinity);
 function clear(){for(const m of meshes){group.remove(m);m.geometry.dispose()}meshes=[];triangles=0;}
 function material(config){
  const kind=foliageTextureKind(config);if(materials.has(kind))return materials.get(kind);
  const color=foliageMaterial(T,config);
  const depth=new T.MeshDepthMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
  const distance=new T.MeshDistanceMaterial({map:color.map,alphaTest:color.alphaTest,side:T.DoubleSide});
  for(const m of [color,depth,distance]){m.shadowSide=T.DoubleSide;applyHorizonFoliageFade(m,uniforms);}
  const entry={color,depth,distance};materials.set(kind,entry);return entry;
 }
 function rebuild(trees,opts,region){
  clear();origin={...region.origin};
  const bins=new Map(),near=opts.map.renderSettings?.far??80,level=opts.localVideo?.lod;
  uniforms.horizonFactor.value=horizonFoliageBands({},level,near).factor;
  for(const {o,p,z,dist}of trees){
   if(triangles>=MAX_TRIANGLES)break;
   const clusters=treeFoliage(o);if(!clusters.length)continue;
   const bands=horizonFoliageBands(o,level,near),config=o.treeConfig;
   let quality=horizonFoliageQuality(dist,bands),g=foliageGeometry(T,clusters,config,quality);
   while(triangles+g.index.count/3>MAX_TRIANGLES&&quality!=='horizon-far'){
    g.dispose();quality=quality==='horizon-high'?'horizon-low':quality==='horizon-low'?'horizon-mid':'horizon-far';g=foliageGeometry(T,clusters,config,quality);
   }
   if(triangles+g.index.count/3>MAX_TRIANGLES){g.dispose();break;}
   const casts=o.shadow!==false&&config.foliageShadow!=='off',key=foliageTextureKind(config)+'|'+Number(casts);
   if(!bins.has(key))bins.set(key,{data:bin(),config,casts});
   append(bins.get(key).data,g,o,p,z,origin,bands);triangles+=g.index.count/3;g.dispose();
  }
  for(const {data,config,casts}of bins.values()){
   const g=new T.BufferGeometry();
   for(const [k,n]of [['position',3],['normal',3],['uv',2],['color',3],['horizonRank',1],['horizonLowPosition',3],['horizonTreeCenter',3],['horizonBands',4]])g.setAttribute(k,new T.Float32BufferAttribute(data[k],n));
   g.setIndex(data.index);g.computeBoundingBox();
   // The enlarged target cards can extend beyond the base bounding box.
   for(let i=0;i<g.attributes.horizonLowPosition.count;i++){const a=g.attributes.horizonLowPosition;g.boundingBox.expandByPoint(new T.Vector3(a.getX(i),a.getY(i),a.getZ(i)));}
   g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
   const m=material(config),mesh=new T.Mesh(g,m.color);mesh.position.set(origin.x,0,origin.y);
   mesh.customDepthMaterial=m.depth;mesh.customDistanceMaterial=m.distance;mesh.castShadow=casts;mesh.receiveShadow=true;
   mesh.userData.horizonProxy=true;mesh.userData.horizonFoliage=true;mesh.raycast=()=>{};group.add(mesh);meshes.push(mesh);
  }
  lastShadowViewer.set(Infinity,0,Infinity);
 }
 function updateViewer(camera){
  if(!camera||!meshes.length)return false;
  uniforms.horizonViewer.value.set(camera.position.x-origin.x,camera.position.y,camera.position.z-origin.y);
  // The color pass follows every movement; refresh the cached shadows
  // at a bounded spatial interval, not on every pointer movement.
  if(lastShadowViewer.distanceToSquared(uniforms.horizonViewer.value)<16)return false;
  lastShadowViewer.copy(uniforms.horizonViewer.value);return true;
 }
 return {rebuild,clear,updateViewer,stats:()=>({horizonFoliageTriangles:triangles,horizonFoliageBatches:meshes.length}),dispose(){clear();for(const m of materials.values())for(const a of Object.values(m))a.dispose();materials.clear();}};
}
