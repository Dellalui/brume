// The list is immutable except for append. Membership is shared by all systems.
const chunkSets=new WeakMap();
export function chunkMembership(chunks){
 let entry=chunkSets.get(chunks);
 if(!entry||entry.size!==chunks.length){entry={size:chunks.length,set:new Set(chunks)};chunkSets.set(chunks,entry)}
 return entry.set;
}
// Flat streaming worlds have no explicit list of virgin chunks. A large
// positive coordinate envelope preserves existing collision/voxel APIs.
// The logical origin is in its center; a floating-origin renderer can
// lift this engineering limit later without changing the sparse format.
export const INFINITE_MAP_SIZE=262144;
export const isInfiniteMap=map=>map?.worldType==='infinite';
export function activeCell(map,x,y){return x>=0&&y>=0&&x<map.width&&y<map.height&&(isInfiniteMap(map)||chunkMembership(map.chunks).has(Math.floor(x/16)+','+Math.floor(y/16)))}

