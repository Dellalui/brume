import * as T from './vendor/three.module.min.js';
import {seasonColor} from './environment.mjs';
import {naturalWaterMesh,mergeNaturalWaterRects} from './natural-water.mjs';
import {naturalWaterOccupancy,clipNaturalWaterRects} from './natural-water-occupancy.mjs';
import {acceleratePlanePicking} from './instance-picking.mjs';
import {createSectorPublication} from './sector-publication.mjs';
import {finishPlan} from './cooperative-plan.mjs';
import {mergeTerrainRects,mergeTerrainWalls,terrainOccluderPlates} from './terrain-mesh-optimization.mjs';
import {wallCoverColor} from './terrain-wall-cover.mjs';
export const NEAR_SURFACE_SIZE=64,FAR_SURFACE_SIZE=128;
function binFor(bins,x,y,size){
 const ox=Math.floor(x/size)*size,oy=Math.floor(y/size)*size,key=ox+','+oy;
 let s=bins.get(key);if(!s)bins.set(key,s={key,ox,oy,rects:[],pickRects:[],walls:[],tokens:[]});return s;
}
const ordered=bins=>[...bins.values()].sort((a,b)=>a.ox-b.ox||a.oy-b.oy);
// Exact dry-sector plans share immutable chunk descriptors. Water keeps
// the original clipping and edge-depth checks on every invalidated window.
const dryChunks=new WeakMap();
function dryChunk(entry){let dry=dryChunks.get(entry);if(dry===undefined){dry=!entry.rects.some(r=>Number.isFinite(r.water));dryChunks.set(entry,dry);}return dry;}
export function nearSurfaceSpecs(map,entries,region,cache=null,waterMask=naturalWaterOccupancy(map)){return finishPlan(nearSurfaceSpecSteps(map,entries,region,cache,waterMask));}
// Identical plans, but a background caller can stop between spatial bins.
export function* nearSurfaceSpecSteps(map,entries,region,cache=null,waterMask=naturalWaterOccupancy(map)){
 const bins=new Map(),season=map.environment?.season,result=[];let visited=0;
 for(const [id,e]of entries){
  if(++visited%16===0)yield;
  if(!e)continue;const [cx,cy]=id.split(',').map(Number),b=binFor(bins,cx*16,cy*16,NEAR_SURFACE_SIZE);
  const pickOnly=!!region?.terrainView&&!region.terrainView.chunks.has(id);
  (b.chunks??=[]).push({id,entry:e,pickOnly});
 }
 for(const b of ordered(bins)){
  yield;
  const dry=b.chunks.every(c=>c.pickOnly||dryChunk(c.entry)),old=cache?.get(b.key);
  const sameChunks=old&&old.dry===dry&&old.season===season&&old.chunks.length===b.chunks.length&&b.chunks.every((c,i)=>c.id===old.chunks[i].id&&c.entry===old.chunks[i].entry&&c.pickOnly===old.chunks[i].pickOnly);
  if(dry&&sameChunks){cache.delete(b.key);cache.set(b.key,old);result.push(old);continue;}
  for(const {id,entry:e,pickOnly}of b.chunks){
   const edge=[];
   if(!pickOnly&&!dryChunk(e)){const [cx,cy]=id.split(',').map(Number);for(let i=-1;i<16;i++)for(const k of [(cx*16-1)+','+(cy*16+i),(cx*16+i)+','+(cy*16-1)])if(map.ground?.[k]!==undefined)edge.push([k,map.ground[k]]);}
   b.tokens.push([id,pickOnly,e.signature,edge]);
  }
  const edge=[];
  if(!dry)for(let i=-1;i<=NEAR_SURFACE_SIZE;i++)for(const k of [(b.ox-1)+','+(b.oy+i),(b.ox+i)+','+(b.oy-1)])if(map.ground?.[k]!==undefined)edge.push([k,map.ground[k]]);
  // Wet sectors can reuse the exact plan too, but only when the mask and
  // all bathymetry edge dependencies match the previous chunk descriptors.
  const edgeKey=dry?'':JSON.stringify([b.tokens.map(t=>t[3]),edge]);
  if(!dry&&sameChunks&&old.edgeKey===edgeKey&&old.maskKey===waterMask.key){cache.delete(b.key);cache.set(b.key,old);result.push(old);continue;}
  for(const {entry:e,pickOnly}of b.chunks)(pickOnly?b.pickRects:b.rects).push(...e.rects);
  const waterRects=dry?b.rects:clipNaturalWaterRects(b.rects,waterMask);
  const cut=waterRects!==b.rects?waterRects.filter(r=>Number.isFinite(r.water)).map(r=>[r.x,r.y,r.w,r.d,r.water,r.waterPolygon||null]):null;
  if(cut)b.waterRects=waterRects;
  b.signature=JSON.stringify([season,b.tokens.sort((a,c)=>a[0].localeCompare(c[0])),edge,cut]);delete b.tokens;
  b.dry=dry;b.season=season;b.edgeKey=edgeKey;b.maskKey=dry?'':waterMask.key;
  if(cache){cache.delete(b.key);cache.set(b.key,b);while(cache.size>32)cache.delete(cache.keys().next().value);}
  result.push(b);
 }
 return result;
}
export function createNearSurfacePlanner(){
 let owner=null;const cache=new Map();let planHits=0;
 function* steps(map,entries,region,mask=naturalWaterOccupancy(map)){
  if(owner!==map){cache.clear();owner=map;}
  const previous=new Set(cache.values()),specs=yield* nearSurfaceSpecSteps(map,entries,region,cache,mask);
  for(const s of specs)if(previous.has(s))planHits++;
  return specs;
 }
 return {steps,specs:(...args)=>finishPlan(steps(...args)),stats:()=>({nearSurfacePlanHits:planHits}),clear(){owner=null;cache.clear();}};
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
  b.signature=JSON.stringify([season,b.rects.map(p=>[p.x,p.y,p.w,p.d,p.height,p.type,p.paint,p.tint,p.biome,p.water]),b.walls.map(p=>[p.x,p.y,p.z,p.h,p.w,p.dx,p.dy,p.cover||''])]);delete b.tokens;return b;
 });
}
const arrayMatrix=(a,i,x,y,z,w,h,d)=>{const k=i*16;a[k]=w;a[k+5]=h;a[k+10]=d;a[k+12]=x;a[k+13]=y;a[k+14]=z;a[k+15]=1};
function boundsFor(rects,ox,oy,wall=false){
 let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
 for(const p of rects){
  const x=(wall?p.x:p.x+p.w/2)-ox,y=wall?p.z:p.height,z=(wall?p.y:p.y+p.d/2)-oy;
  const hx=wall?(p.dy?p.w/2:0):p.w/2,hy=wall?p.h/2:0,hz=wall?(p.dx?p.w/2:0):p.d/2;
  minX=Math.min(minX,x-hx);minY=Math.min(minY,y-hy);minZ=Math.min(minZ,z-hz);
  maxX=Math.max(maxX,x+hx);maxY=Math.max(maxY,y+hy);maxZ=Math.max(maxZ,z+hz);
 }
 const x=(minX+maxX)/2,y=(minY+maxY)/2,z=(minZ+maxZ)/2;
 return [x,y,z,Math.hypot(maxX-x,maxY-y,maxZ-z)];
}
// Exact RGB palette for worker transport. The existing per-sector Color
// objects are stable identities, so no hashing or quantization is needed.
// Fall back to RGB if the palette grows beyond 256 or saves no bytes.
function colorWriter(count,compact){
 let raw=compact&&count>1?null:new Float32Array(count*3),indices=raw?null:new Uint8Array(count),palette=[],keys=new Map();
 function expand(n){raw=new Float32Array(count*3);for(let i=0;i<n;i++){const c=palette[indices[i]];raw.set(c,i*3);}indices=null;palette=[];keys.clear();}
 return {write(i,c){if(raw){c.toArray(raw,i*3);return;}let k=keys.get(c);if(k===undefined){if(palette.length===256){expand(i);c.toArray(raw,i*3);return;}k=palette.length;keys.set(c,k);palette.push([c.r,c.g,c.b]);}indices[i]=k;},finish(){if(!raw&&indices.byteLength+palette.length*12>=count*12)expand(count);if(raw)return {colors:raw};const colorPalette=new Float32Array(palette.length*3);for(let i=0;i<palette.length;i++)colorPalette.set(palette[i],i*3);return {colors:null,colorIndices:indices,colorPalette};}};
}
export function unpackSurfaceColors(p){
 if(p.colors)return p.colors;
 if(!p.colorIndices&&!p.colorPalette)return null;
 const ids=p.colorIndices,palette=p.colorPalette;
 if(!(ids instanceof Uint8Array)||!(palette instanceof Float32Array)||palette.length%3||ids.length!==packedSurfaceCount(p))throw Error('Invalid surface color palette');
 const out=new Float32Array(ids.length*3);for(let i=0;i<ids.length;i++){const k=ids[i]*3;if(k+2>=palette.length)throw Error('Invalid surface color index');out[i*3]=palette[k];out[i*3+1]=palette[k+1];out[i*3+2]=palette[k+2];}return out;
}
export function packGround(list,ox,oy,season,pickOnly=false,wire=false,paletteWire=false){
 if(!list.length)return null;
 const transforms=wire?new Float32Array(list.length*5):null,matrices=wire?null:new Float32Array(list.length*16),types=new Float32Array(list.length),colors=pickOnly?null:wire&&paletteWire?colorWriter(list.length,true):new Float32Array(list.length*3),palette=new Map(),white=new T.Color('#ffffff'),base=seasonColor('#ffffff',season);
 for(let i=0;i<list.length;i++){
  const p=list[i],x=p.x+p.w/2-ox,y=p.height,z=p.y+p.d/2-oy;
  if(wire){const k=i*5;transforms[k]=x;transforms[k+1]=y;transforms[k+2]=z;transforms[k+3]=p.w;transforms[k+4]=p.d;}else arrayMatrix(matrices,i,x,y,z,p.w,1,p.d);types[i]=p.type;
  if(colors){
   const tint=p.biome?p.tint:p.type===1?p.paint:null;let c=tint?palette.get(tint):p.type>=2?white:base;
   if(tint&&!c){c=new T.Color(tint);palette.set(tint,c)}
   if(wire&&paletteWire)colors.write(i,c);else{colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b;}
  }
 }
 return {...(wire?{transforms,stride:5}:{matrices}),types,...(wire&&paletteWire&&colors?colors.finish():{colors}),sphere:boundsFor(list,ox,oy)};
}
export function packHorizonSector(spec,season,compact=false,wire=false,paletteWire=false){
 const ground=packGround(spec.rects,spec.ox,spec.oy,season,false,wire,paletteWire),walls=[];
 // A single oriented plane batch replaces four directional draw calls.
 if(spec.walls.length){
  const transforms=wire?new Float32Array(spec.walls.length*6):null,matrices=wire?null:new Float32Array(spec.walls.length*16),colors=wire&&paletteWire?colorWriter(spec.walls.length,true):new Float32Array(spec.walls.length*3),palette=new Map();
  for(let i=0;i<spec.walls.length;i++){
   const p=spec.walls[i],k=i*16,key=p.cover||'';let color=palette.get(key);if(!color){color=wallCoverColor(key);palette.set(key,color);}if(wire&&paletteWire)colors.write(i,color);else color.toArray(colors,i*3);
   if(wire){const j=i*6;transforms[j]=p.x-spec.ox;transforms[j+1]=p.z;transforms[j+2]=p.y-spec.oy;transforms[j+3]=p.w;transforms[j+4]=p.h;transforms[j+5]=p.dx===1?1:p.dx===-1?2:p.dy===1?3:0;continue;}
   matrices[k]=-p.dy*p.w;matrices[k+2]=p.dx*p.w;matrices[k+5]=p.h;
   matrices[k+8]=-p.dx;matrices[k+10]=-p.dy;
   matrices[k+12]=p.x-spec.ox;matrices[k+13]=p.z;matrices[k+14]=p.y-spec.oy;matrices[k+15]=1;
  }
  walls.push({key:'0,-1',...(wire?{transforms,stride:6}:{matrices}),...(wire&&paletteWire?colors.finish():{colors}),sphere:boundsFor(spec.walls,spec.ox,spec.oy,true)});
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
 const colors=unpackSurfaceColors(p);if(colors){mesh.instanceColor=new T.InstancedBufferAttribute(colors,3);mesh.instanceColor.needsUpdate=true}
 mesh.boundingSphere=new T.Sphere(new T.Vector3(...p.sphere.slice(0,3)),p.sphere[3]+.001);return mesh;
}
export function createSurfaceSectors(parent,{floorMaterial,wallMaterial,waterMaterial,wallGeometries,depthAt=null,far=false,preflight=null,retainPrepared=0,patchLive=false}){
 const plane=new T.PlaneGeometry(1,1);plane.rotateX(-Math.PI/2);
 const packs=new WeakMap();let chunkPacks=0,chunkPackHits=0,partialInstances=0,partialBytes=0;
 function parts(spec,pickOnly){
  const result=[];let count=0;
  for(const c of spec.chunks){if(c.pickOnly!==pickOnly||!c.entry.rects.length)continue;
   const key=JSON.stringify([spec.ox,spec.oy,spec.season,pickOnly]);let prior=packs.get(c.entry);if(!prior)packs.set(c.entry,prior=new Map());
   let p=prior.get(key);if(p){chunkPackHits++;}else{p=packGround(c.entry.rects,spec.ox,spec.oy,spec.season,pickOnly);prior.set(key,p);chunkPacks++;if(prior.size>4)prior.delete(prior.keys().next().value);}
   const n=packedSurfaceCount(p);result.push({id:c.id,p,start:count,n});count+=n;
  }
  return {parts:result,count};
 }
 function range(attr,start,count){
  // A culled mesh may not upload this frame. Accumulate pending ranges;
  // never discard a prior dirty range until Three has consumed it.
  if(count<=0)return;
  if(attr.updateRanges.length>=32){attr.clearUpdateRanges();attr.addUpdateRange(0,attr.array.length);}
  else attr.addUpdateRange(start,count);
  attr.needsUpdate=true;partialBytes+=count*attr.array.BYTES_PER_ELEMENT;
 }
 function writeParts(mesh,plan,previous=null){
  const matrix=mesh.instanceMatrix,types=mesh.geometry.attributes.surfaceGroundType,colors=mesh.instanceColor;
  const old=new Map((previous?.parts||[]).map(p=>[p.id,p]));
  for(const {id,p,start,n}of plan.parts){const before=old.get(id);if(before?.p===p&&before.start===start)continue;
   matrix.array.set(p.matrices,start*16);types.array.set(p.types,start);if(colors)colors.array.set(p.colors,start*3);
   if(previous){range(matrix,start*16,n*16);range(types,start,n);if(colors)range(colors,start*3,n*3);partialInstances+=n;}
  }
  if(!previous){matrix.needsUpdate=types.needsUpdate=true;if(colors)colors.needsUpdate=true;}
  mesh.count=plan.count;mesh.boundingBox=null;
 }
 function patch(entry,spec){
  if(!patchLive||!entry.dry||!spec.dry||entry.season!==spec.season)return false;
  const plans=[parts(spec,false),parts(spec,true)];
  for(let i=0;i<2;i++){const mesh=entry.ground[i],n=plans[i].count;if(!!mesh!==!!n||mesh&&n>mesh.instanceMatrix.count)return false;}
  for(let i=0;i<2;i++){
   const mesh=entry.ground[i];if(!mesh)continue;
   writeParts(mesh,plans[i],entry.parts[i]);const s=boundsFor(i?spec.pickRects:spec.rects,spec.ox,spec.oy);mesh.boundingSphere.center.set(s[0],s[1],s[2]);mesh.boundingSphere.radius=s[3]+.001;
   if(!i)mesh.userData.terrainOccluders=terrainOccluderPlates(spec.rects,[],spec.ox,spec.oy,NEAR_SURFACE_SIZE);
  }
  entry.parts=plans;return true;
 }
 const cache=createSectorPublication({
  updateLive:patchLive?patch:null,deferDisposal:patchLive,
  retainPrepared,
  sizeOf(entry){const arrays=new Set();for(const m of entry.meshes)for(const a of [...Object.values(m.geometry.attributes),m.geometry.index,m.instanceMatrix,m.instanceColor])if(a?.array)arrays.add(a.array);let bytes=0;for(const a of arrays)bytes+=a.byteLength;return bytes;},
  preflight:preflight?entry=>preflight.warm(entry.meshes):null,
  build(spec,map){
   const meshes=[],owned=[],season=map.environment?.season,dry=patchLive&&spec.dry,groundMeshes=[null,null],plans=dry?[parts(spec,false),parts(spec,true)]:null;
   function ground(p,pickOnly=false){
    if(!p)return;
    const geo=plane.clone(),types=new T.InstancedBufferAttribute(p.types,1);geo.setAttribute('surfaceGroundType',types);owned.push(geo);
    const m=applyPacked(new T.InstancedMesh(geo,floorMaterial,packedSurfaceCount(p)),p,spec.ox,spec.oy);
    m.userData[far?'horizonGround':'groundChunk']=true;m.userData.surfaceSector=spec.key;m.userData.aerialPick=pickOnly;m.layers.set(pickOnly?1:0);m.receiveShadow=!pickOnly;m.castShadow=!pickOnly;
    if(far)m.raycast=()=>{};else acceleratePlanePicking(m);meshes.push(m);
   }
   const packed=far?(spec.ground!==undefined?spec:packHorizonSector(spec,season)):null;
   if(dry){
    for(let i=0;i<2;i++){
     const plan=plans[i];if(!plan.count)continue;
     // Geometric growth leaves headroom for craters without drawing unused slots.
     const capacity=Math.max(plan.count,Math.min(4096,2**Math.ceil(Math.log2(plan.count*1.25))));
     const geo=plane.clone();owned.push(geo);geo.setAttribute('surfaceGroundType',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
     const m=new T.InstancedMesh(geo,floorMaterial,capacity);m.position.set(spec.ox,0,spec.oy);m.instanceMatrix.setUsage(T.DynamicDrawUsage);
     if(!i)m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
     writeParts(m,plan);const s=boundsFor(i?spec.pickRects:spec.rects,spec.ox,spec.oy);m.boundingSphere=new T.Sphere(new T.Vector3(s[0],s[1],s[2]),s[3]+.001);
     m.userData.groundChunk=true;m.userData.surfaceSector=spec.key;m.userData.aerialPick=!!i;m.layers.set(i?1:0);m.receiveShadow=m.castShadow=!i;acceleratePlanePicking(m);meshes.push(m);groundMeshes[i]=m;
    }
   }else{ground(far?packed.ground:packGround(spec.rects,spec.ox,spec.oy,season));if(!far)ground(packGround(spec.pickRects,spec.ox,spec.oy,season,true),true);}
   if(waterMaterial&&!dry){const water=naturalWaterMesh(spec.waterRects||spec.rects,spec.ox,spec.oy,waterMaterial,[],[],depthAt?(x,y)=>depthAt(map,x,y):null);if(water){water.userData.surfaceSector=spec.key;meshes.push(water);owned.push(water.geometry)}}
   if(far)for(const p of packed.walls){
    const m=applyPacked(new T.InstancedMesh(wallGeometries.get(p.key),wallMaterial,packedSurfaceCount(p)),p,spec.ox,spec.oy);
    m.userData.horizonWall=true;m.userData.surfaceSector=spec.key;m.castShadow=m.receiveShadow=true;m.raycast=()=>{};meshes.push(m);
   }
   const occluder=meshes.find(m=>!m.userData.aerialPick&&(m.userData.horizonGround||m.userData.groundChunk||m.userData.horizonWall));
   if(occluder)occluder.userData.terrainOccluders=far?packed.occluders||[]:terrainOccluderPlates(spec.rects,[],spec.ox,spec.oy,NEAR_SURFACE_SIZE);
   return {meshes,owned,dry,season,ground:groundMeshes,parts:plans};
  },attach:e=>{for(const m of e.meshes)parent.add(m)},detach:e=>{for(const m of e.meshes)parent.remove(m)},dispose:e=>{for(const m of e.meshes)m.dispose?.();for(const g of e.owned)g.dispose()}
 });
 return {...cache,occluderMeshes:()=>{const out=[];for(const e of cache.entries().values())for(const m of e.value.meshes)if(m.userData.terrainOccluders?.length)out.push(m);return out;},stats:()=>({...cache.stats(),surfaceChunkPacks:chunkPacks,surfaceChunkPackHits:chunkPackHits,surfacePartialInstances:partialInstances,surfacePartialBytes:partialBytes}),dispose(){cache.clear();plane.dispose()}};
}
