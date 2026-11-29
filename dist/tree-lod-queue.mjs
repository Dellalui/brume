// The renderer keeps drawing the previous foliage until a bounded job
// is ready. Requests describe this frame's live objects, not a FIFO of
// obsolete camera positions. Only inactive geometries belong to this cache.
export function geometryBytes(g){
 const arrays=new Set();
 for(const a of [...Object.values(g.attributes||{}),g.index])if(a?.array)arrays.add(a.array);
 let bytes=0;for(const a of arrays)bytes+=a.byteLength;return bytes;
}
export function createTreeLODQueue({clock=()=>performance.now(),maxBuilds=1,maxSwaps=2,budgetMs=1.5,maxBytes=32*1024*1024,maxEntries=128}={}){
 const jobs=new Map(),cache=new Map();
 let bytes=0,sequence=0,waiting=0,builds=0,swaps=0,hits=0,evictions=0,frameMs=0;
 function remove(entry,dispose){
  cache.delete(entry);bytes-=entry.bytes;entry.state.lodCache.delete(entry.quality);
  if(dispose)entry.geometry.dispose();
 }
 function stash(state,quality,geometry){
  const size=geometryBytes(geometry);
  if(size>maxBytes||maxEntries<1){geometry.dispose();return}
  state.lodCache??=new Map();
  const prior=state.lodCache.get(quality);if(prior)remove(prior,true);
  const entry={state,quality,geometry,bytes:size};
  state.lodCache.set(quality,entry);cache.set(entry,true);bytes+=size;
  while(bytes>maxBytes||cache.size>maxEntries){remove(cache.keys().next().value,true);evictions++}
 }
 function beginFrame(){jobs.clear();waiting=0;builds=swaps=hits=0;frameMs=0;sequence++}
 function request(state,quality,build,onSwap,priority=0){
  if(state.quality===quality){jobs.delete(state);state.lodRequestedAt=undefined;return}
  state.lodRequestedAt??=sequence;
  jobs.set(state,{state,quality,build,onSwap,priority});
 }
 function drain(){
  const start=clock();
  // Older requests eventually outrank closer trees, even while moving.
  const ordered=[...jobs.values()].sort((a,b)=>(a.state.lodRequestedAt-b.state.lodRequestedAt)*8+a.priority-b.priority);
  for(const job of ordered){
   if(swaps>=maxSwaps||swaps>0&&clock()-start>=budgetMs)break;
   const {state,quality,build,onSwap}=job;
   if(state.quality===quality){jobs.delete(state);state.lodRequestedAt=undefined;continue}
   const entry=state.lodCache?.get(quality);
   if(!entry&&builds>=maxBuilds)continue;
   let geometry;
   if(entry){geometry=entry.geometry;remove(entry,false);hits++}
   else{geometry=build(quality);builds++}
   const old=state.mesh.geometry,oldQuality=state.quality;
   state.mesh.geometry=geometry;state.quality=quality;
   stash(state,oldQuality,old);swaps++;jobs.delete(state);state.lodRequestedAt=undefined;
   onSwap?.();
  }
  waiting=jobs.size;frameMs=clock()-start;return waiting;
 }
 function release(state){
  jobs.delete(state);state.lodRequestedAt=undefined;
  for(const entry of [...(state.lodCache?.values()||[])])remove(entry,true);
  waiting=jobs.size;
 }
 return {beginFrame,request,drain,release,pending:()=>waiting>0,stats:()=>({treeLODWaiting:waiting,treeLODBuilds:builds,treeLODSwaps:swaps,treeLODCacheHits:hits,treeLODCacheBytes:bytes,treeLODCacheEntries:cache.size,treeLODCacheEvictions:evictions,treeLODFrameMs:frameMs})};
}
