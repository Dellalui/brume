// Bounded owner-scoped LRU for detached, fully prepared meshes. No stale
// entry can publish: the caller supplies the complete visual signature.
export function createDetachedMeshCache({maxBytes=16*1024*1024,maxEntries=512}={}){
 let owner=null,bytes=0,hits=0,reuses=0,evictions=0,misses=0;const entries=new Map();
 function remove(key,dispose=true){const e=entries.get(key);if(!e)return null;entries.delete(key);bytes-=e.bytes;if(dispose)e.mesh.dispose();return e;}
 function clear(){for(const k of entries.keys())remove(k);owner=null;}
 function select(map){if(owner!==map){clear();owner=map;}}
 function matches(key,signature){const e=entries.get(key);if(!e||e.signature!==signature)return false;entries.delete(key);entries.set(key,e);hits++;return true;}
 function put(key,signature,mesh){
  if(mesh.parent)throw Error('Only detached meshes may be cached');
  remove(key);const cost=(mesh.instanceMatrix?.array?.byteLength||0)+(mesh.instanceColor?.array?.byteLength||0)+signature.length*2;
  entries.set(key,{signature,mesh,bytes:cost});bytes+=cost;
  while(entries.size>maxEntries||bytes>maxBytes){remove(entries.keys().next().value);evictions++;}
  return entries.has(key);
 }
 function take(key,signature){const e=entries.get(key);if(!e||e.signature!==signature){misses++;return null;}reuses++;return remove(key,false).mesh;}
 return {select,matches,put,take,clear,stats:()=>({earthMeshCacheEntries:entries.size,earthMeshCacheBytes:bytes,earthMeshCacheHits:hits,earthMeshCacheReuses:reuses,earthMeshCacheEvictions:evictions,earthMeshCacheMisses:misses})};
}
