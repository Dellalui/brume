import * as T from './vendor/three.module.min.js';
import {seasonColor} from './environment.mjs';
import {naturalWaterMesh,mergeNaturalWaterRects} from './natural-water.mjs';
import {naturalWaterOccupancy,clipNaturalWaterRects} from './natural-water-occupancy.mjs';
import {acceleratePlanePicking} from './instance-picking.mjs';
import {createSectorPublication} from './sector-publication.mjs';
import {mergeTerrainRects,mergeTerrainWalls,terrainOccluderPlates} from './terrain-mesh-optimization.mjs';
export const NEAR_SURFACE_SIZE=64,FAR_SURFACE_SIZE=128;
function binFor(bins,x,y,size){
 const ox=Math.floor(x/size)*size,oy=Math.floor(y/size)*size,key=ox+','+oy;
 let s=bins.get(key);if(!s)bins.set(key,s={key,ox,oy,rects:[],pickRects:[],walls:[],tokens:[]});return s;
}
const ordered=bins=>[...bins.values()].sort((a,b)=>a.ox-b.ox||a.oy-b.oy);
export function nearSurfaceSpecs(map,entries,region){
 const bins=new Map(),waterMask=naturalWaterOccupancy(map);
 for(const [id,e]of entries){
  if(!e)continue;const [cx,cy]=id.split(',').map(Number),b=binFor(bins,cx*16,cy*16,NEAR_SURFACE_SIZE);
  const pickOnly=!!region?.terrainView&&!region.terrainView.chunks.has(id);
  (pickOnly?b.pickRects:b.rects).push(...e.rects);const edge=[];if(!pickOnly&&e.rects.some(r=>Number.isFinite(r.water)))for(let i=-1;i<16;i++)for(const k of [(cx*16-1)+','+(cy*16+i),(cx*16+i)+','+(cy*16-1)])if(map.ground?.[k]!==undefined)edge.push([k,map.ground[k]]);b.tokens.push([id,pickOnly,e.signature,edge]);
 }
 return ordered(bins).map(b=>{
  const edge=[];
  if(b.rects.some(r=>Number.isFinite(r.water)))for(let i=-1;i<=NEAR_SURFACE_SIZE;i++)for(const k of [(b.ox-1)+','+(b.oy+i),(b.ox+i)+','+(b.oy-1)])if(map.ground?.[k]!==undefined)edge.push([k,map.ground[k]]);
  const waterRects=clipNaturalWaterRects(b.rects,waterMask);
  const cut=waterRects!==b.rects?waterRects.filter(r=>Number.isFinite(r.water)).map(r=>[r.x,r.y,r.w,r.d,r.water,r.waterPolygon||null]):null;
  if(cut)b.waterRects=waterRects;
  b.signature=JSON.stringify([b.tokens.sort((a,c)=>a[0].localeCompare(c[0])),edge,cut]);delete b.tokens;return b;
 });
}
export const surfaceSetKey=specs=>specs.map(s=>s.key+':'+s.signature).join(';');
export function horizonSurfaceSpecs(plan,season,radius=512,greedy=false){
 // Keep the draw-call count bounded when the user extends the horizon.
 const size=Math.max(FAR_SURFACE_SIZE,2**Math.ceil(Math.log2(Math.max(1,radius)/3))),bins=new Map();
 for(const p of plan.rects)binFor(bins,p.x,p.y,size).rects.push(p);
 for(const p of plan.walls)binFor(bins,p.x,p.y,size).walls.push(p);
 return ordered(bins).map(b=>{
  b.sectorSize=size;
  if(greedy){b.rects=mergeTerrainRects(b.rects);b.walls=mergeTerrainWalls(b.walls);}
  b.signature=JSON.stringify([season,b.rects.map(p=>[p.x,p.y,p.w,p.d,p.height,p.type,p.paint,p.tint,p.biome,p.water]),b.walls.map(p=>[p.x,p.y,p.z,p.h,p.w,p.dx,p.dy])]);delete b.tokens;return b;
 });
}
const arrayMatrix=(a,i,x,y,z,w,h,d)=>{const k=i*16;a[k]=w;a[k+5]=h;a[k+10]=d;a[k+12]=x;a[k+13]=y;a[k+14]=z;a[k+15]=1};
function boundsFor(rects,ox,oy,wall=false){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const p of rects){
  const x=wall?p.x:p.x+p.w/2,y=wall?p.z:p.height,z=wall?p.y:p.y+p.d/2;
  const half=wall?[p.dy?p.w/2:0,p.h/2,p.dx?p.w/2:0]:[p.w/2,0,p.d/2];
  const c=[x-ox,y,z-oy];for(let j=0;j<3;j++){min[j]=Math.min(min[j],c[j]-half[j]);max[j]=Math.max(max[j],c[j]+half[j])}
 }
 const center=min.map((v,i)=>(v+max[i])/2);return [...center,Math.hypot(...max.map((v,i)=>v-center[i]))];
}
export function packGround(list,ox,oy,season,pickOnly=false,wire=false){
 if(!list.length)return null;
 const transforms=wire?new Float32Array(list.length*5):null,matrices=wire?null:new Float32Array(list.length*16),types=new Float32Array(list.length),colors=pickOnly?null:new Float32Array(list.length*3),palette=new Map(),white=new T.Color('#ffffff'),base=seasonColor('#ffffff',season);
 for(let i=0;i<list.length;i++){
  const p=list[i],x=p.x+p.w/2-ox,y=p.height,z=p.y+p.d/2-oy;
  if(wire){const k=i*5;transforms[k]=x;transforms[k+1]=y;transforms[k+2]=z;transforms[k+3]=p.w;transforms[k+4]=p.d;}else arrayMatrix(matrices,i,x,y,z,p.w,1,p.d);types[i]=p.type;
  if(colors){
   const tint=p.biome?p.tint:p.type===1?p.paint:null;let c=tint?palette.get(tint):p.type>=2?white:base;
   if(tint&&!c){c=new T.Color(tint);palette.set(tint,c)}
   colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;
  }
 }
 return {...(wire?{transforms,stride:5}:{matrices}),types,colors,sphere:boundsFor(list,ox,oy)};
}
export function packHorizonSector(spec,season,compact=false,wire=false){
 const ground=packGround(spec.rects,spec.ox,spec.oy,season,false,wire),walls=[];
 // A single oriented plane batch replaces four directional draw calls.
 if(spec.walls.length){
  const transforms=wire?new Float32Array(spec.walls.length*6):null,matrices=wire?null:new Float32Array(spec.walls.length*16);
  for(let i=0;i<spec.walls.length;i++){
   const p=spec.walls[i],k=i*16;
   if(wire){const j=i*6;transforms[j]=p.x-spec.ox;transforms[j+1]=p.z;transforms[j+2]=p.y-spec.oy;transforms[j+3]=p.w;transforms[j+4]=p.h;transforms[j+5]=p.dx===1?1:p.dx===-1?2:p.dy===1?3:0;continue;}
   matrices[k]=-p.dy*p.w;matrices[k+2]=p.dx*p.w;matrices[k+5]=p.h;
   matrices[k+8]=-p.dx;matrices[k+10]=-p.dy;
   matrices[k+12]=p.x-spec.ox;matrices[k+13]=p.z;matrices[k+14]=p.y-spec.oy;matrices[k+15]=1;
  }
  walls.push({key:'0,-1',...(wire?{transforms,stride:6}:{matrices}),sphere:boundsFor(spec.walls,spec.ox,spec.oy,true)});
 }
 return {key:spec.key,ox:spec.ox,oy:spec.oy,signature:spec.signature,occluders:terrainOccluderPlates(spec.rects,spec.walls,spec.ox,spec.oy,spec.sectorSize||FAR_SURFACE_SIZE),rects:compact?mergeNaturalWaterRects(spec.rects).map(r=>({...r,height:r.water-1})):spec.rects,ground,walls};
}
// Wire format preserves the exact Float32 values of the old matrices.
 // Expand only when the staged sector is built, directly into its final
 // Three.js instance buffer. The cache retains the compact representation.
export function packedSurfaceCount(p){return p.matrices?p.matrices.length/16:p.transforms.length/p.stride;}
export function unpackSurfaceMatrices(p,out=new Float32Array(packedSurfaceCount(p)*16)){
 if(p.matrices){out.set(p.matrices);return out;}
 const a=p.transforms,stride=p.stride;
 if((stride!==5&&stride!==6)||a.length%stride!==0||out.length!==a.length/stride*16)throw Error('Invalid packed surface transform');
 out.fill(0);
 for(let i=0,j=0;j<a.length;i++,j+=stride){
  if(stride===5){arrayMatrix(out,i,a[j],a[j+1],a[j+2],a[j+3],1,a[j+4]);continue;}
  const d=a[j+5],dx=d===1?1:d===2?-1:0,dy=d===3?1:d===0?-1:0,k=i*16;
  out[k]=-dy*a[j+3];out[k+2]=dx*a[j+3];out[k+5]=a[j+4];out[k+8]=-dx;out[k+10]=-dy;
  out[k+12]=a[j];out[k+13]=a[j+1];out[k+14]=a[j+2];out[k+15]=1;
 }
 return out;
}
function applyPacked(mesh,p,ox,oy){
 mesh.position.set(ox,0,oy);
 if(p.matrices)mesh.instanceMatrix=new T.InstancedBufferAttribute(p.matrices,16);
 else unpackSurfaceMatrices(p,mesh.instanceMatrix.array);
 mesh.instanceMatrix.needsUpdate=true;
 if(p.colors){mesh.instanceColor=new T.InstancedBufferAttribute(p.colors,3);mesh.instanceColor.needsUpdate=true}
 mesh.boundingSphere=new T.Sphere(new T.Vector3(...p.sphere.slice(0,3)),p.sphere[3]+.001);return mesh;
}
export function createSurfaceSectors(parent,{floorMaterial,wallMaterial,waterMaterial,wallGeometries,depthAt=null,far=false,preflight=null,retainPrepared=0}){
 const plane=new T.PlaneGeometry(1,1);plane.rotateX(-Math.PI/2);
 const cache=createSectorPublication({
  retainPrepared,
  sizeOf(entry){const arrays=new Set();for(const m of entry.meshes)for(const a of [...Object.values(m.geometry.attributes),m.geometry.index,m.instanceMatrix,m.instanceColor])if(a?.array)arrays.add(a.array);let bytes=0;for(const a of arrays)bytes+=a.byteLength;return bytes;},
  preflight:preflight?entry=>preflight.warm(entry.meshes):null,
  build(spec,map){
   const meshes=[],owned=[],season=map.environment?.season;
   function ground(p,pickOnly=false){
    if(!p)return;
    const geo=plane.clone(),types=new T.InstancedBufferAttribute(p.types,1);geo.setAttribute('surfaceGroundType',types);owned.push(geo);
    const m=applyPacked(new T.InstancedMesh(geo,floorMaterial,packedSurfaceCount(p)),p,spec.ox,spec.oy);
    m.userData[far?'horizonGround':'groundChunk']=true;m.userData.surfaceSector=spec.key;m.userData.aerialPick=pickOnly;m.layers.set(pickOnly?1:0);m.receiveShadow=!pickOnly;m.castShadow=!pickOnly;
    if(far)m.raycast=()=>{};else acceleratePlanePicking(m);meshes.push(m);
   }
   const packed=far?(spec.ground!==undefined?spec:packHorizonSector(spec,season)):null;
   ground(far?packed.ground:packGround(spec.rects,spec.ox,spec.oy,season));
   if(!far)ground(packGround(spec.pickRects,spec.ox,spec.oy,season,true),true);
   if(waterMaterial){const water=naturalWaterMesh(spec.waterRects||spec.rects,spec.ox,spec.oy,waterMaterial,[],[],depthAt?(x,y)=>depthAt(map,x,y):null);if(water){water.userData.surfaceSector=spec.key;meshes.push(water);owned.push(water.geometry)}}
   if(far)for(const p of packed.walls){
    const m=applyPacked(new T.InstancedMesh(wallGeometries.get(p.key),wallMaterial,packedSurfaceCount(p)),p,spec.ox,spec.oy);
    m.userData.horizonWall=true;m.userData.surfaceSector=spec.key;m.castShadow=m.receiveShadow=true;m.raycast=()=>{};meshes.push(m);
   }
   const occluder=meshes.find(m=>!m.userData.aerialPick&&(m.userData.horizonGround||m.userData.groundChunk||m.userData.horizonWall));
   if(occluder)occluder.userData.terrainOccluders=far?packed.occluders||[]:terrainOccluderPlates(spec.rects,[],spec.ox,spec.oy,NEAR_SURFACE_SIZE);
   return {meshes,owned};
  },attach:e=>{for(const m of e.meshes)parent.add(m)},detach:e=>{for(const m of e.meshes)parent.remove(m)},dispose:e=>{for(const m of e.meshes)m.dispose?.();for(const g of e.owned)g.dispose()}
 });
 return {...cache,dispose(){cache.clear();plane.dispose()}};
}
