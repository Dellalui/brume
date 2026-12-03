import {naturalEarthDescriptor} from './chunk-worker-data.mjs';
import {structuralBuildRevision} from './stream-revisions.mjs';
import {hasGeneratedTerrain} from './terrain-generator.mjs';
// CPU-only descriptors for sparse 16-cell sectors. A camera turn should not
// scan the entire world or invalidate a mesh merely because empty sectors enter.
const chunk=(x,y)=>Math.floor(x/16)+','+Math.floor(y/16);
const indexKey=(map,epoch)=>JSON.stringify([map.blockRevision,structuralBuildRevision(map),epoch,map.width,map.height,map.chunks.length]);
export function createReliefStream(){
 let index=null,scope=null,staged=null;const preparedWalls=new WeakMap();
 const matches=(state,map,key)=>state?.map===map&&state.key===key&&state.chunks===map.chunks&&state.ground===map.ground&&state.generator===map.terrainGenerator;
 function store(state,k,list,walls){
  if(!state.naturalEarth.has(k)){if(Array.isArray(walls))preparedWalls.set(list,walls);state.naturalEarth.set(k,list);if(state.naturalEarth.size>512)state.naturalEarth.delete(state.naturalEarth.keys().next().value);}
 }
 function naturalSector(map,k,W){
  let list=index.naturalEarth.get(k);
  if(list)return list;
  const descriptor=naturalEarthDescriptor(map,k,W);list=descriptor.earth;preparedWalls.set(list,descriptor.walls);
  index.naturalEarth.set(k,list);
  if(index.naturalEarth.size>512)index.naturalEarth.delete(index.naturalEarth.keys().next().value);
  return list;
 }
 const stream=(map,region,epoch,window,W,liquids,edit=null)=>{
  const key=indexKey(map,epoch),generated=hasGeneratedTerrain(map);
  if(staged&&!matches(staged,map,key))staged=null;
  if(index&&edit?.placementOnly&&edit.map===map&&edit.from===index.epoch&&edit.to===epoch&&index.map===map&&index.chunks===map.chunks&&index.blocks===map.blocks&&index.ground===map.ground&&index.objects===map.objects&&index.generator===map.terrainGenerator){
   index.key=key;index.epoch=epoch;index.placed.push(...edit.addedObjects);scope=null;
  }
  // The manual edit was checked against the occlusion revision before
  // publication. Retain the column index on a pure voxel/object removal.
  // Ground cuts use the normal index path until their ground data is patched.
  if(index&&(edit?.manualRemoval||edit?.impactOnly)&&(!edit.changes.ground||edit.changes.groundColumns?.length===edit.changes.ground)&&edit.map===map&&edit.from===index.epoch&&edit.to===epoch&&index.map===map&&index.chunks===map.chunks&&index.blocks===map.blocks&&index.ground===map.ground&&index.generator===map.terrainGenerator){
   const removed=new Set(edit.changes.objects);
   if(removed.size)index.placed=index.placed.filter(o=>!removed.has(o.id));
   const changedColumns=new Set([...edit.changes.voxels,...(edit.changes.addedVoxels||[])].map(id=>id.split(',').slice(0,2).join(',')));
   for(const k of changedColumns){
    const [x,y]=k.split(',').map(Number),id=chunk(x,y),list=index.columns.get(id)||[];
    const at=list.findIndex(e=>e[0]===k);
    if(map.blocks[k]){if(at>=0)list[at]=[k,map.blocks[k]];else list.push([k,map.blocks[k]]);index.columns.set(id,list);}
    else if(at>=0){list.splice(at,1);if(!list.length)index.columns.delete(id)}
   }
   // Verified surface cuts touch just the named columns and their wall halo.
   const dirtyEarth=new Set();
   for(const k of edit.changes.groundColumns||[]){
    const [x,y]=k.split(',').map(Number),id=chunk(x,y),low=map.ground?.[k];
    if(!generated){
     const list=index.earth.get(id)||[],at=list.findIndex(e=>e[0]===k);
     if(Number.isFinite(low)){if(at>=0)list[at]=[k,low];else list.push([k,low]);index.earth.set(id,list);}
     else if(at>=0){list.splice(at,1);if(!list.length)index.earth.delete(id);}
    }
    if(Number.isFinite(low))index.groundSnapshot.set(k,low);else index.groundSnapshot.delete(k);
    for(const [dx,dy]of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])dirtyEarth.add(chunk(x+dx,y+dy));
   }
   for(const id of dirtyEarth)index.naturalEarth.delete(id);
   index.objects=map.objects;index.key=key;index.epoch=epoch;scope=null;
  }
  if(!matches(index,map,key)||index.blocks!==map.blocks||index.objects!==map.objects){
   const columns=new Map(),ground=new Map();
   for(const [k,column]of Object.entries(map.blocks||{})){
    const [x,y]=k.split(',').map(Number),id=chunk(x,y);
    if(!columns.has(id))columns.set(id,[]);columns.get(id).push([k,column]);
   }
   // Generated worlds derive resident walls from the exact height stencil;
   // their finite-map edit buckets are never read. Keep only the snapshot
   // used for invalidation, without duplicate arrays or coordinate parsing.
   const snapshot=new Map(Object.entries(map.ground||{}));
   if(!generated)for(const [k,low]of snapshot){
    const [x,y]=k.split(',').map(Number),id=chunk(x,y);
    if(!ground.has(id))ground.set(id,[]);ground.get(id).push([k,low]);
   }
   const retain=index?.map===map&&index.chunks===map.chunks&&index.generator===map.terrainGenerator&&index.width===map.width&&index.height===map.height;
   const naturalEarth=retain?index.naturalEarth:new Map();
   if(retain){
    const keys=new Set([...index.groundSnapshot.keys(),...snapshot.keys()]);
    for(const k of keys)if(index.groundSnapshot.get(k)!==snapshot.get(k)){
     const [x,y]=k.split(',').map(Number);
     for(const [dx,dy]of [[0,0],[1,0],[-1,0],[0,1],[0,-1]])naturalEarth.delete(chunk(x+dx,y+dy));
    }
   }
   index={map,key,epoch,chunks:map.chunks,blocks:map.blocks,ground:map.ground,objects:map.objects,columns,earth:ground,naturalEarth,groundSnapshot:snapshot,generator:map.terrainGenerator,width:map.width,height:map.height,placed:map.objects.filter(o=>o.type==='block')};scope=null;
  }
  // Workers can finish before the first relief index exists. Adopt their
  // exact descriptors only after journal invalidation and identity checks.
  if(staged){for(const [k,list]of staged.naturalEarth)store(index,k,list,preparedWalls.get(list));staged=null;scope=null;}
  const [x0,y0,x1,y1]=window,windowKey=window.join(',');
  if(scope?.region===region&&scope.windowKey===windowKey&&scope.liquids===liquids)return scope;
  const inWindow=(x,y)=>x>=x0&&x<x1&&y>=y0&&y<y1;
  const sectorIds=region?[...region.chunks].filter(id=>index.columns.has(id)).sort():[...index.columns.keys()].sort();
  const columns=sectorIds.flatMap(id=>index.columns.get(id));
  const blockInRegion=o=>{
   if(!region)return true;const b=W.bounds(o);
   for(let y=Math.floor(b.y/16);y<=Math.floor((b.y+b.h)/16);y++)for(let x=Math.floor(b.x/16);x<=Math.floor((b.x+b.w)/16);x++)if(region.chunks.has(x+','+y))return true;
   return false;
  };
  const objects=index.placed.filter(blockInRegion);
  const visibleColumns=columns.filter(([k])=>{const [x,y]=k.split(',').map(Number);return inWindow(x,y)});
  const visibleObjects=objects.filter(o=>{const b=W.bounds(o);return !(b.x+b.w<x0||b.y+b.h<y0||b.x>x1||b.y>y1)});
  const earth=[],earthTokens=new Map(),earthWalls=new Map(),earthBySector=new Map();
  if(generated){
   // Only resident columns are visited. Natural walls are not saved edits.
   for(let cy=Math.floor(y0/16);cy<Math.ceil(y1/16);cy++)for(let cx=Math.floor(x0/16);cx<Math.ceil(x1/16);cx++){
    if(region&&!region.chunks.has(cx+','+cy))continue;
    const k=cx+','+cy,list=naturalSector(map,k,W);
    earthTokens.set(k,list);if(preparedWalls.has(list))earthWalls.set(k,preparedWalls.get(list));
    const whole=cx*16>=x0&&cy*16>=y0&&(cx+1)*16<=x1&&(cy+1)*16<=y1;
    const included=whole?list:list.filter(e=>{const [x,y]=e[0].split(',').map(Number);return inWindow(x,y)});
    if(included.length){earthBySector.set(k,included);earth.push(...included);}
   }
  }else for(let cy=Math.floor(y0/16);cy<Math.ceil(y1/16);cy++)for(let cx=Math.floor(x0/16);cx<Math.ceil(x1/16);cx++)for(const e of index.earth.get(cx+','+cy)||[]){const [x,y]=e[0].split(',').map(Number);if(inWindow(x,y)&&(!region||region.cell(x,y)))earth.push(e)}
  // Liquid profiles use the complete source result, but only included cells
  // are meshed. An empty sector changing residency cannot affect that mesh.
  const includeLiquid=b=>b.object?(!region||region.object(b.object)):(!region||region.cell(b.x,b.y))&&inWindow(b.x,b.y);
  const liquidIds=[];
  if(liquids){let i=0;for(const b of liquids.cells){if(includeLiquid(b))liquidIds.push(i);i++}for(const b of liquids.irregular||[]){if(includeLiquid(b))liquidIds.push(i);i++}}
  const occlusionKey=JSON.stringify([sectorIds,objects.map(o=>o.id)]);
  const solidKeys=[visibleColumns.length===columns.length?'all':visibleColumns.map(e=>e[0]),visibleObjects.map(o=>o.id),generated?earth:earth.map(e=>e[0])],solidReliefKey=JSON.stringify(solidKeys),reliefKey=JSON.stringify([...solidKeys,liquidIds]);
  return scope={region,windowKey,liquids,columns,objects,visibleColumns,visibleObjects,earth,earthTokens,earthWalls,earthBySector:generated?earthBySector:null,includeLiquid,liquidKey:JSON.stringify(liquidIds),occlusionKey,reliefKey,solidReliefKey};
 };
 // One detached, bounded staging cache for the upcoming exact revision.
 // Never make staged results live before the regular stream publication.
 stream.acceptPrewarm=(map,epoch,k,list,walls)=>{
  if(!hasGeneratedTerrain(map))return false;
  const key=indexKey(map,epoch);
  if(matches(index,map,key)){store(index,k,list,walls);return true;}
  if(!matches(staged,map,key))staged={map,key,chunks:map.chunks,ground:map.ground,generator:map.terrainGenerator,naturalEarth:new Map()};
  store(staged,k,list,walls);return true;
 };
 stream.prewarm=(map,epoch,k,W)=>{
  if(!hasGeneratedTerrain(map))return null;
  const key=indexKey(map,epoch);
  if(matches(index,map,key))return naturalSector(map,k,W);
  return matches(staged,map,key)?staged.naturalEarth.get(k)||null:null;
 };
 stream.prewarmWalls=(map,epoch,k,W)=>{const list=stream.prewarm(map,epoch,k,W);return list?preparedWalls.get(list)||null:null;};
 return stream;
}
