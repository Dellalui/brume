import {isVoxelFoliage} from './voxel-foliage-texture.mjs';
// Face order follows Three.BoxGeometry: +X,-X,+Y,-Y,+Z,-Z in
// render coordinates (world x, height z, world y).
const FACE_DIRS=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]];
// Only ordinary opaque, world-projected voxel materials. Keep materials
// with per-block texture features (grass caps, log ends), emissive blocks,
// placed objects, fractional blocks, transparent blocks and cutaway exact.
const EXCLUDED=new Set(['grass','oak','pinewood','birchwood','cactus','magma','glowstone','lava','water','glass','ice','leaves','darkleaves']);
const unit=b=>b.h===1&&(b.w??1)===1&&(b.d??1)===1&&Math.abs(b.angle||0)<=1e-7&&[b.x,b.y,b.z].every(Number.isInteger);
const eligible=(kind,b)=>b.id===undefined&&!b.object&&unit(b)&&!EXCLUDED.has(kind);
// Group visible faces by plane. In each plane greedily grow a rectangle
// over existing face cells; holes are never filled and planes never cross
// material/sector boundaries. Output uses the existing box-face instance
// geometry, scaled only in the two tangential dimensions.
export function mergeReliefFaces(cells,face){
 const axis=face<2?'x':face<4?'z':'y',u=axis==='x'?'y':'x',v=axis==='z'?'y':'z',planes=new Map();
 for(const b of cells){
  const plane=b[axis],key=b[u]+','+b[v];
  if(!planes.has(plane))planes.set(plane,new Map());
  const grid=planes.get(plane);
  if(grid.has(key))return cells; // malformed duplicate: preserve original
  grid.set(key,b);
 }
 const out=[];
 for(const [plane,grid]of [...planes].sort((a,b)=>a[0]-b[0])){
  const ordered=[...grid.values()].sort((a,b)=>a[v]-b[v]||a[u]-b[u]);
  for(const b of ordered){
   const a=b[u],c=b[v];if(!grid.has(a+','+c))continue;
   let w=1,h=1;
   while(grid.has((a+w)+','+c))w++;
   outer:while(true){for(let i=0;i<w;i++)if(!grid.has((a+i)+','+(c+h)))break outer;h++;}
   for(let j=0;j<h;j++)for(let i=0;i<w;i++)grid.delete((a+i)+','+(c+j));
   if(w*h===1){out.push(b);continue;}
   const min={x:b.x,y:b.y,z:b.z},size={x:1,y:1,z:1};
   min[axis]=plane;min[u]=a;min[v]=c;size[u]=w;size[v]=h;
   out.push({x:min.x+(size.x-1)/2,y:min.y+(size.y-1)/2,z:min.z,w:size.x,d:size.y,h:size.z,greedy:true,face,minX:min.x,minY:min.y,minZ:min.z});
  }
 }
 return out;
}
const planCost=p=>p.cells.length*(p.face===null?12:2);
// CPU-only cache of exact, ordinary voxel face plans. A sector's ordered
// source cells AND its current six-face masks must match, including
// coverage from neighboring sectors. Placed objects are never retained.
export function createReliefPlanCache({budget=12*1024*1024,limit=256}={}){
 const entries=new Map();let mapId=null,bytes=0,hits=0,misses=0,evictions=0;
 const eligible=cells=>cells.length>0&&cells.every(c=>Object.keys(c).length===4&&
  Object.hasOwn(c,'x')&&Object.hasOwn(c,'y')&&Object.hasOwn(c,'z')&&Object.hasOwn(c,'h')&&
  Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.z)&&Number.isFinite(c.h));
 function remove(k){const e=entries.get(k);if(e){bytes-=e.bytes;entries.delete(k)}}
 function get(k,cells,masks){
  const e=entries.get(k);
  if(!e||e.cells.length!==cells.length){misses++;return null;}
  for(let i=0;i<cells.length;i++){const a=e.cells[i],b=cells[i];if(a.x!==b.x||a.y!==b.y||a.z!==b.z||a.h!==b.h||e.masks[i]!==masks[i]){misses++;return null;}}
  entries.delete(k);entries.set(k,e);hits++;return e.plans;
 }
 function remember(k,cells,masks,plans){
  // Signatures are already required for instance publication. Keep the
  // same plans and signatures instead of serializing every face again.
  const signed=plans.map(p=>({...p,signature:p.signature??reliefSignature(p.cells)}));
  const size=256+k.length*2+cells.length*128+masks.length*8+signed.reduce((n,p)=>n+256+p.key.length*2+p.signature.length*2+p.cells.length*128,0);
  remove(k);if(size>budget||limit<1)return signed;
  while(entries.size&&(entries.size>=limit||bytes+size>budget)){remove(entries.keys().next().value);evictions++;}
  entries.set(k,{cells,masks,plans:signed,bytes:size});bytes+=size;return signed;
 }
 function clear(){entries.clear();bytes=0;}
 return {eligible,get,remember,select(id){if(mapId!==id){clear();mapId=id;}},clear,
  stats:()=>({reliefFaceCacheHits:hits,reliefFaceCacheMisses:misses,reliefFaceCacheEvictions:evictions,reliefFaceCacheEntries:entries.size,reliefFaceCacheBytes:bytes})};
}
export function reliefPlan(groups,fullUnits,cutaway,opaque,chunked=false,greedy=false,vertical=false,cutoutUnits=new Set(),cache=null){
 const out=[];
 for(const [kind,cells] of groups){
  const bins=new Map(),split=chunked||cells.length>=96;
  for(const b of cells){
   const k=split?Math.floor((b.x+.5)/16)+','+Math.floor((b.y+.5)/16)+(vertical?','+Math.floor(b.z/16):''):'all';
   if(!bins.has(k))bins.set(k,[]);bins.get(k).push(b);
  }
  for(const [chunk,list]of bins){
   const prefix=kind+'|'+chunk+'|'+(cutaway?'cut':'solid');
   const solid=opaque(kind),cutout=isVoxelFoliage(kind),covered=k=>fullUnits.has(k)||cutout&&cutoutUnits.has(k);
   const mask=b=>{
    if(cutaway||!solid||!unit(b))return 63;
    let m=0;
    for(let i=0;i<6;i++){const [dx,dy,dz]=FACE_DIRS[i];if(!covered((b.x+dx)+','+(b.y+dy)+','+(b.z+dz)))m|=1<<i}
    return m;
   };
   const masks=list.map(mask),classic=[],cacheKey=cache?.eligible(list)?JSON.stringify([prefix,greedy,solid,cutout]):null;
   if(cacheKey!==null){const prior=cache.get(cacheKey,list,masks);if(prior){out.push(...prior);continue;}}
   const emit=plans=>out.push(...(cacheKey===null?plans:cache.remember(cacheKey,list,masks,plans)));
   if(masks.every(m=>m===63))classic.push({key:prefix+'|box',kind,face:null,cells:list});
   else for(let face=0;face<6;face++){const visible=list.filter((_,i)=>masks[i]&(1<<face));if(visible.length)classic.push({key:prefix+'|'+face,kind,face,cells:visible})}
   if(!greedy||cutaway||!solid||EXCLUDED.has(kind)||classic[0]?.face===null){emit(classic);continue;}
   // Keep irregular and placed blocks on their original faces. Sharing
   // the same face batch avoids extra draw calls for mixed geometry.
   const optimized=classic.map(p=>{
    const candidates=[],other=[];for(const b of p.cells)(eligible(kind,b)?candidates:other).push(b);
    const merged=mergeReliefFaces(candidates,p.face);
    return {...p,cells:[...other,...merged],sourceFaces:p.cells.length};
   });
   if(optimized.reduce((n,p)=>n+planCost(p),0)<classic.reduce((n,p)=>n+planCost(p),0))emit(optimized);
   else emit(classic);
  }
 }
 return out;
}
// Independently reusable 16^3 plans; include dependencies across slab boundaries.
export function reliefSlabPlans(groups,fullUnits,cutaway,opaque,greedy,previous=new Map(),cutoutUnits=new Set()){
 const bins=new Map(),slabs=new Map(),plans=[];let builds=0,hits=0;
 for(const [kind,cells]of groups)for(const b of cells){
  const k=Math.floor((b.x+.5)/16)+','+Math.floor((b.y+.5)/16)+','+Math.floor(b.z/16);
  if(!bins.has(k))bins.set(k,new Map());
  const g=bins.get(k);if(!g.has(kind))g.set(kind,[]);g.get(kind).push(b);
 }
 for(const [k,g]of bins){
  const sig=JSON.stringify([cutaway,greedy,[...g].map(([kind,cells])=>[kind,reliefSignature(cells),!cutaway&&opaque(kind)?cells.map(b=>unit(b)?FACE_DIRS.reduce((m,[dx,dy,dz],i)=>m|(Number(fullUnits.has((b.x+dx)+','+(b.y+dy)+','+(b.z+dz))||isVoxelFoliage(kind)&&cutoutUnits.has((b.x+dx)+','+(b.y+dy)+','+(b.z+dz)))<<i),0):0):null])]);
  let entry=previous.get(k);
  if(entry?.signature===sig)hits++;
  else{entry={signature:sig,plans:reliefPlan(g,fullUnits,cutaway,opaque,true,greedy,true,cutoutUnits).map(plan=>({...plan,signature:reliefSignature(plan.cells)}))};builds++;}
  slabs.set(k,entry);plans.push(...entry.plans);
 }
 return {plans,slabs,builds,hits};
}
// A merged GPU face is only a rendering representation. Resolve the hit
// back to its original unit voxel, even at an outer edge or chunk boundary.
export function reliefHitCell(hit){
 const b=hit.object.userData.blocks?.[hit.instanceId];
 if(!b?.greedy)return b;
 const p=hit.point,[nx,ny,nz]=FACE_DIRS[b.face],clamp=(n,min,size)=>Math.max(min,Math.min(min+size-1,Math.floor(n)));
 return {x:clamp(p.x-nx*1e-6,b.minX,b.w),y:clamp(p.z-ny*1e-6,b.minY,b.d),z:clamp(p.y-nz*1e-6,b.minZ,b.h),h:1};
}
export function reliefSignature(cells){
 return JSON.stringify(cells.map(b=>[b.id??null,b.x,b.y,b.z,b.h,b.w??1,b.d??1,b.angle??0,b.greedy?b.face:null]));
}
